import { useRef, useState } from "react";
import type {
  ContenuSceneLibre,
  Detourage,
  ElementLibre,
  ModeDetourage,
  Plan,
  PointMasque,
} from "../../src/projet";
import {
  appliquerMasqueRgba,
  contourDepuisMasque,
  masqueDepuisFondUni,
  masqueDepuisProbabilites,
  masqueLibreDepuisContours,
  nettoyerMasque,
  partSujet,
  redimensionnerMasque,
  type MasqueAlpha,
} from "../../src/rotoscopie";
import { Curseur } from "./Effets";
import { envoyerFichier } from "./stockage";

// Étape 27 : rotoscopie simple dans l'éditeur. On choisit une image ou
// une vidéo du téléphone, ou un lien, le sujet se pose comme élément de
// la scène, puis le détourage se lance ici, dans le navigateur :
// personne avec le modèle libre MediaPipe Selfie Segmentation, chargé
// à la demande depuis son hébergement public, sans compte ni clé, ou
// fond uni par distance de couleur pour un objet. Le contour calculé
// devient le masque libre de l'élément, images clés de contours pour
// une vidéo. Rien de lourd à stocker, le sujet se pose devant le fond,
// la carte ou les particules avec son ordre d'empilement. Le serveur
// ne décode ni image ni vidéo, comme pour le suivi de mouvement.

const VERSION_MEDIAPIPE = "0.10.14";
const URL_MEDIAPIPE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION_MEDIAPIPE}/vision_bundle.mjs`;
const URL_WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION_MEDIAPIPE}/wasm`;
const URL_MODELE =
  "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite";

const arrondi = (v: number, decimales = 2) => {
  const f = 10 ** decimales;
  return Math.round(v * f) / f;
};

type ContourDate = { t: number; points: PointMasque[] };
type Analyse = {
  contours: ContourDate[];
  masques: { t: number; masque: MasqueAlpha }[];
  partMoyenne: number;
  sansSujet: number;
};

// Charge le modèle personne une seule fois, à la demande. Délégué CPU
// pour rester stable sur iPhone, mode vidéo accepté aussi pour une
// image seule avec un moment croissant.
let segmenterPromesse: Promise<{
  segmenter: (canvas: HTMLCanvasElement, momentMs: number) => MasqueAlpha;
}> | null = null;

const chargerModelePersonne = () => {
  if (!segmenterPromesse) {
    segmenterPromesse = (async () => {
      const vision = await import(/* @vite-ignore */ URL_MEDIAPIPE);
      const fichiers = await vision.FilesetResolver.forVisionTasks(URL_WASM);
      const segmenter = await vision.ImageSegmenter.createFromOptions(fichiers, {
        baseOptions: { modelAssetPath: URL_MODELE, delegate: "CPU" },
        runningMode: "VIDEO",
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      });
      const etiquettes: string[] = segmenter.getLabels?.() ?? [];
      return {
        segmenter: (canvas: HTMLCanvasElement, momentMs: number): MasqueAlpha => {
          let sortie: MasqueAlpha | null = null;
          segmenter.segmentForVideo(canvas, momentMs, (resultat: {
            confidenceMasks?: {
              width: number;
              height: number;
              getAsFloat32Array: () => Float32Array;
            }[];
          }) => {
            const masques = resultat.confidenceMasks ?? [];
            if (!masques.length) return;
            const rangEtiquette = etiquettes.findIndex((e) =>
              /person|selfie|foreground/i.test(e),
            );
            const rang =
              rangEtiquette >= 0 && rangEtiquette < masques.length
                ? rangEtiquette
                : masques.length - 1;
            const masque = masques[rang];
            sortie = masqueDepuisProbabilites(
              new Float32Array(masque.getAsFloat32Array()),
              masque.width,
              masque.height,
            );
          });
          if (!sortie) throw new Error("modèle sans masque");
          return sortie;
        },
      };
    })().catch((e) => {
      segmenterPromesse = null;
      throw e;
    });
  }
  return segmenterPromesse;
};

const attendre = (video: HTMLVideoElement, moment: number) =>
  new Promise<void>((resolve) => {
    let fini = false;
    const terminer = () => {
      if (fini) return;
      fini = true;
      video.removeEventListener("seeked", terminer);
      resolve();
    };
    video.addEventListener("seeked", terminer);
    video.currentTime = moment;
    window.setTimeout(terminer, 1500);
  });

const chargerImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("image illisible"));
    image.src = src;
  });

const chargerVideo = (src: string) =>
  new Promise<HTMLVideoElement>((resolve, reject) => {
    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.onloadedmetadata = () => resolve(video);
    video.onerror = () => reject(new Error("vidéo illisible"));
    video.src = src;
  });

// Dessine la source dans un canvas d'analyse, proportions gardées,
// et rend les pixels. Lève si le site de la source bloque la lecture.
const capturer = (
  source: HTMLImageElement | HTMLVideoElement,
  largeurSource: number,
  hauteurSource: number,
  largeurMax: number,
) => {
  const echelle = Math.min(1, largeurMax / Math.max(1, largeurSource));
  const largeur = Math.max(2, Math.round(largeurSource * echelle));
  const hauteur = Math.max(2, Math.round(hauteurSource * echelle));
  const canvas = document.createElement("canvas");
  canvas.width = largeur;
  canvas.height = hauteur;
  const contexte = canvas.getContext("2d", { willReadFrequently: true });
  if (!contexte) throw new Error("canvas indisponible");
  contexte.drawImage(source, 0, 0, largeur, hauteur);
  const donnees = contexte.getImageData(0, 0, largeur, hauteur);
  return { canvas, rgba: donnees.data, largeur, hauteur };
};

export const Rotoscopie: React.FC<{
  contenu: ContenuSceneLibre;
  element?: ElementLibre;
  dureePlan: number;
  memoriser: () => void;
  modifier: (f: (p: Plan) => void) => void;
  choisirElement: (id: string) => void;
}> = ({ contenu: c, element, dureePlan, memoriser, modifier, choisirElement }) => {
  const sujet =
    element && (element.type === "image" || element.type === "video") ? element : undefined;
  const [mode, setMode] = useState<ModeDetourage>(sujet?.detourage?.mode ?? "personne");
  const [seuil, setSeuil] = useState(sujet?.detourage?.seuil ?? 0.5);
  const [douceur, setDouceur] = useState(sujet?.detourage?.douceurBord ?? 4);
  const [retrecir, setRetrecir] = useState(sujet?.detourage?.retrecir ?? 0);
  const [pas, setPas] = useState(sujet?.detourage?.pasAnalyse ?? 0.34);
  const [lien, setLien] = useState("");
  const [message, setMessage] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [progression, setProgression] = useState(0);
  const [apercu, setApercu] = useState("");
  const analyseRef = useRef<Analyse | null>(null);
  const localRef = useRef<{ src: string; url: string } | null>(null);
  const fichierRef = useRef<HTMLInputElement>(null);

  const ordreDevant = Math.max(0, ...c.elements.map((e) => e.ordre)) + 1;

  const poserSujet = (
    type: "image" | "video",
    src: string,
    nom: string,
    largeur: number,
    hauteur: number,
  ) => {
    const id = `sujet-${Math.random().toString(36).slice(2, 8)}`;
    memoriser();
    modifier((p) => {
      if (p.contenu.type !== "scene-libre") return;
      p.contenu.elements.push({
        id,
        type,
        x: 50,
        y: 54,
        largeur,
        hauteur,
        couleur: "#efeeea",
        texte: nom.slice(0, 60) || "Sujet détouré",
        tailleTexte: 64,
        gras: true,
        epaisseur: 8,
        rayon: 0,
        src,
        debutSource: 0,
        vitesse: 1,
        volume: 0,
        detourage: {
          mode,
          etat: "a-detourer",
          seuil,
          douceurBord: douceur,
          retrecir,
          pasAnalyse: pas,
          sourceNom: nom.slice(0, 200),
        },
        points: [],
        texteMode: "aucun",
        texteDebut: 0,
        textePas: 0.06,
        ordre: Math.max(0, ...p.contenu.elements.map((e) => e.ordre)) + 1,
        profondeur: 0,
        imagesCles: [],
        expressions: [],
        enfants: [],
      });
    });
    choisirElement(id);
    setMessage("Sujet posé devant la scène. Choisis le mode, puis lance le détourage.");
  };

  const choisirFichier = async (fichier: File) => {
    if (enCours) return;
    const type = fichier.type.startsWith("video") ? "video" : "image";
    setEnCours(true);
    setMessage("Envoi du fichier dans ton espace, pour le rendu.");
    try {
      const urlLocale = URL.createObjectURL(fichier);
      let largeur = 72;
      let hauteur = 72;
      if (type === "image") {
        const image = await chargerImage(urlLocale);
        const rapport = image.naturalWidth / Math.max(1, image.naturalHeight);
        hauteur = Math.min(88, Math.max(30, largeur / Math.max(0.2, rapport) / 1.4));
      } else {
        const video = await chargerVideo(urlLocale);
        const rapport = video.videoWidth / Math.max(1, video.videoHeight);
        hauteur = Math.min(88, Math.max(30, largeur / Math.max(0.2, rapport) / 1.4));
      }
      const src = await envoyerFichier(fichier, (part) =>
        setProgression(Math.round(part * 100)),
      );
      localRef.current = { src, url: urlLocale };
      poserSujet(type, src, fichier.name, largeur, Math.round(hauteur));
    } catch {
      setMessage(
        "Envoi impossible. Vérifie ta connexion, puis réessaie. Le fichier reste sur ton téléphone.",
      );
    } finally {
      setEnCours(false);
      setProgression(0);
    }
  };

  const poserLien = () => {
    const src = lien.trim();
    if (!/^https?:\/\//.test(src)) {
      setMessage("Colle un lien https direct vers une image ou une vidéo.");
      return;
    }
    const type = /\.(mp4|mov|webm|m4v)(\?|$)/i.test(src) ? "video" : "image";
    poserSujet(type, src, type === "video" ? "Vidéo à détourer" : "Image à détourer", 72, 72);
    setLien("");
  };

  // Contours recalculés depuis les masques gardés en mémoire, quand on
  // règle seuil ou bord sans relancer le modèle.
  const contoursDepuisAnalyse = (
    analyse: Analyse,
    seuilChoisi: number,
    retrecirChoisi: number,
  ): ContourDate[] => {
    const contours: ContourDate[] = [];
    let dernier: PointMasque[] | null = null;
    for (const { t, masque } of analyse.masques) {
      const points = contourDepuisMasque(masque, {
        seuil: seuilChoisi,
        retrecir: retrecirChoisi,
        maxPoints: 80,
      });
      if (points.length >= 3) dernier = points;
      if (dernier) contours.push({ t, points: dernier });
    }
    return contours;
  };

  const appliquer = (
    contours: ContourDate[],
    partMoyenne: number,
    modeChoisi: ModeDetourage,
  ) => {
    if (!sujet) return;
    const masqueLibre = masqueLibreDepuisContours(contours, douceur);
    if (!masqueLibre) {
      setMessage("Aucun sujet net trouvé. Baisse le seuil, ou change de mode.");
      return;
    }
    memoriser();
    const detourage: Detourage = {
      mode: modeChoisi,
      etat: "prete",
      seuil,
      douceurBord: douceur,
      retrecir,
      pasAnalyse: pas,
      confianceMoyenne: arrondi(partMoyenne, 3),
      sourceNom: sujet.detourage?.sourceNom,
    };
    modifier((p) => {
      if (p.contenu.type !== "scene-libre") return;
      const cible = p.contenu.elements.find((e) => e.id === sujet.id);
      // Le sujet peut vivre dans un groupe : on cherche partout.
      const chercher = (niveau: ElementLibre[]): ElementLibre | undefined => {
        for (const e of niveau) {
          if (e.id === sujet.id) return e;
          const dedans = chercher(e.enfants);
          if (dedans) return dedans;
        }
        return undefined;
      };
      const vrai = cible ?? chercher(p.contenu.elements);
      if (!vrai) return;
      vrai.masqueLibre = masqueLibre;
      vrai.detourage = detourage;
      vrai.ordre = Math.max(vrai.ordre, ordreDevant);
    });
    setMessage(
      contours.length > 1
        ? `Détourage posé : ${contours.length} contours animés, sujet devant la scène. Règle sa place et sa taille ci-dessus.`
        : "Détourage posé : le sujet est devant la scène. Règle sa place et sa taille ci-dessus.",
    );
  };

  const lancer = async () => {
    if (!sujet?.src || enCours) return;
    if (mode === "masque-anime") {
      memoriser();
      modifier((p) => {
        if (p.contenu.type !== "scene-libre") return;
        const chercher = (niveau: ElementLibre[]): ElementLibre | undefined => {
          for (const e of niveau) {
            if (e.id === sujet.id) return e;
            const dedans = chercher(e.enfants);
            if (dedans) return dedans;
          }
          return undefined;
        };
        const vrai = chercher(p.contenu.elements);
        if (!vrai) return;
        vrai.detourage = {
          mode,
          etat: "a-detourer",
          seuil,
          douceurBord: douceur,
          retrecir,
          pasAnalyse: pas,
          sourceNom: sujet.detourage?.sourceNom,
        };
        if (!vrai.masqueLibre)
          vrai.masqueLibre = {
            points: [
              { x: 30, y: 8 },
              { x: 70, y: 8 },
              { x: 78, y: 92 },
              { x: 22, y: 92 },
            ],
            inverser: false,
            douceur,
            imagesCles: [],
          };
      });
      setMessage(
        "Masque animé assisté posé. Règle ses points et ses images clés dans Masque libre, plus bas, à chaque moment où le sujet bouge.",
      );
      return;
    }
    setEnCours(true);
    setProgression(0);
    setMessage(
      mode === "personne"
        ? "Chargement du modèle libre, puis détourage sur ton téléphone."
        : "Détourage fond uni sur ton téléphone.",
    );
    try {
      const srcAnalyse =
        localRef.current && localRef.current.src === sujet.src
          ? localRef.current.url
          : sujet.src;
      const modele = mode === "personne" ? await chargerModelePersonne() : null;
      const masques: { t: number; masque: MasqueAlpha }[] = [];
      let apercuRgba: { rgba: Uint8ClampedArray; largeur: number; hauteur: number } | null =
        null;
      const analyserCanvas = (
        capture: ReturnType<typeof capturer>,
        t: number,
        momentMs: number,
      ) => {
        const masque = modele
          ? modele.segmenter(capture.canvas, momentMs)
          : masqueDepuisFondUni(capture.rgba, capture.largeur, capture.hauteur, {
              tolerance: 0.05 + seuil * 0.2,
            });
        masques.push({ t: arrondi(t, 3), masque });
        if (!apercuRgba)
          apercuRgba = { rgba: capture.rgba, largeur: capture.largeur, hauteur: capture.hauteur };
      };
      if (sujet.type === "image") {
        const image = await chargerImage(srcAnalyse);
        analyserCanvas(
          capturer(image, image.naturalWidth, image.naturalHeight, 512),
          0,
          1,
        );
      } else {
        const video = await chargerVideo(srcAnalyse);
        let pasReel = Math.max(0.1, pas);
        if (dureePlan / pasReel > 59) pasReel = dureePlan / 59;
        const temps: number[] = [];
        for (let t = 0; t < dureePlan - 1e-6; t += pasReel) temps.push(t);
        temps.push(dureePlan);
        let momentMs = 1;
        for (let i = 0; i < temps.length; i++) {
          const t = temps[i];
          await attendre(
            video,
            (sujet.debutSource ?? 0) + t * (sujet.vitesse ?? 1),
          );
          analyserCanvas(
            capturer(video, video.videoWidth, video.videoHeight, 384),
            t,
            momentMs,
          );
          momentMs += Math.max(1, Math.round(pasReel * 1000));
          setProgression(Math.round(((i + 1) / temps.length) * 100));
        }
      }
      const parts = masques.map(({ masque }) => partSujet(masque, seuil));
      const partMoyenne = parts.reduce((a, b) => a + b, 0) / Math.max(1, parts.length);
      const analyse: Analyse = {
        contours: [],
        masques,
        partMoyenne,
        sansSujet: parts.filter((part) => part < 0.005).length,
      };
      analyse.contours = contoursDepuisAnalyse(analyse, seuil, retrecir);
      analyseRef.current = analyse;
      // Aperçu détouré de la première image, damier derrière.
      if (apercuRgba && masques.length) {
        const cadre = apercuRgba as { rgba: Uint8ClampedArray; largeur: number; hauteur: number };
        const propre = nettoyerMasque(
          redimensionnerMasque(masques[0].masque, cadre.largeur, cadre.hauteur),
          { seuil, retrecir },
        );
        const canvas = document.createElement("canvas");
        canvas.width = cadre.largeur;
        canvas.height = cadre.hauteur;
        const contexte = canvas.getContext("2d");
        if (contexte) {
          contexte.putImageData(
            new ImageData(
              appliquerMasqueRgba(cadre.rgba, propre) as Uint8ClampedArray<ArrayBuffer>,
              cadre.largeur,
              cadre.hauteur,
            ),
            0,
            0,
          );
          setApercu(canvas.toDataURL("image/png"));
        }
      }
      if (!analyse.contours.length) {
        setMessage(
          "Aucun sujet net trouvé. Pour une personne, cadre le haut du corps bien visible. Pour un objet, mode Fond uni. Sinon masque animé à la main.",
        );
        return;
      }
      appliquer(analyse.contours, partMoyenne, mode);
      if (analyse.sansSujet)
        setMessage(
          `Détourage posé, mais ${analyse.sansSujet} moment(s) sans sujet net : le contour précédent y est gardé. Vérifie en lisant le plan.`,
        );
    } catch {
      setMessage(
        "Détourage impossible ici : le site qui héberge le fichier bloque la lecture des images, ou le modèle libre ne se charge pas. Importe le fichier depuis ton téléphone, ou passe en masque animé à la main.",
      );
    } finally {
      setEnCours(false);
      setProgression(0);
    }
  };

  const reglerBord = () => {
    const analyse = analyseRef.current;
    if (!analyse || !sujet) {
      setMessage("Lance d'abord le détourage, le bord se règle ensuite sans recalculer le modèle.");
      return;
    }
    const contours = contoursDepuisAnalyse(analyse, seuil, retrecir);
    appliquer(contours, analyse.partMoyenne, mode);
  };

  const retirerDetourage = () => {
    if (!sujet) return;
    memoriser();
    modifier((p) => {
      if (p.contenu.type !== "scene-libre") return;
      const chercher = (niveau: ElementLibre[]): ElementLibre | undefined => {
        for (const e of niveau) {
          if (e.id === sujet.id) return e;
          const dedans = chercher(e.enfants);
          if (dedans) return dedans;
        }
        return undefined;
      };
      const vrai = chercher(p.contenu.elements);
      if (!vrai) return;
      vrai.masqueLibre = undefined;
      vrai.detourage = undefined;
    });
    setApercu("");
    analyseRef.current = null;
    setMessage("Détourage retiré. L'image ou la vidéo reste dans la scène, entière.");
  };

  return (
    <>
      <label>Rotoscopie, détourage du sujet</label>
      <p className="discret">
        Détoure une personne ou un objet pour le poser devant un fond, une carte ou des
        particules. Le calcul tourne sur ton téléphone, gratuit, sans compte ni clé. Le
        contour gardé est léger, pas une image lourde.
      </p>
      <div className="puces">
        <button onClick={() => fichierRef.current?.click()} disabled={enCours}>
          Choisir une image ou une vidéo
        </button>
      </div>
      <input
        ref={fichierRef}
        type="file"
        accept="image/*,video/*"
        style={{ display: "none" }}
        onChange={(e) => {
          const fichier = e.target.files?.[0];
          e.target.value = "";
          if (fichier) void choisirFichier(fichier);
        }}
      />
      <input
        value={lien}
        onChange={(e) => setLien(e.target.value)}
        placeholder="Ou colle un lien https image ou vidéo"
      />
      <div className="puces">
        <button onClick={poserLien} disabled={enCours || !lien.trim()}>
          Poser ce lien comme sujet
        </button>
      </div>
      {sujet ? (
        <>
          <p className="discret">
            Sujet choisi : {sujet.texte || sujet.id} ({sujet.type === "video" ? "vidéo" : "image"})
            {sujet.detourage
              ? sujet.detourage.etat === "prete"
                ? ", détourage prêt."
                : ", détourage à lancer."
              : ", pas encore détouré."}
          </p>
          <div className="puces">
            <button
              className={mode === "personne" ? "actif" : ""}
              onClick={() => setMode("personne")}
            >
              Personne, modèle libre
            </button>
            <button
              className={mode === "fond-uni" ? "actif" : ""}
              onClick={() => setMode("fond-uni")}
            >
              Objet, fond uni
            </button>
            <button
              className={mode === "masque-anime" ? "actif" : ""}
              onClick={() => setMode("masque-anime")}
            >
              Masque animé à la main
            </button>
          </div>
          <Curseur
            libelle="Seuil du sujet"
            valeur={seuil}
            min={0.1}
            max={0.9}
            pas={0.05}
            memoriser={memoriser}
            changer={setSeuil}
          />
          <Curseur
            libelle="Bord doux"
            valeur={douceur}
            min={0}
            max={24}
            pas={1}
            memoriser={memoriser}
            changer={setDouceur}
          />
          <Curseur
            libelle="Contour, resserrer ou élargir"
            valeur={retrecir}
            min={-5}
            max={5}
            pas={1}
            memoriser={memoriser}
            changer={(v) => setRetrecir(Math.round(v))}
          />
          {sujet.type === "video" ? (
            <Curseur
              libelle="Un contour toutes les secondes"
              valeur={pas}
              min={0.15}
              max={1}
              pas={0.05}
              memoriser={memoriser}
              changer={(v) => setPas(arrondi(v))}
            />
          ) : null}
          <div className="puces">
            <button onClick={() => void lancer()} disabled={enCours}>
              {enCours
                ? `Détourage en cours ${progression} %`
                : mode === "masque-anime"
                  ? "Poser le masque à régler"
                  : "Lancer le détourage"}
            </button>
            <button onClick={reglerBord} disabled={enCours}>
              Appliquer ce bord
            </button>
          </div>
          {apercu ? (
            <img
              src={apercu}
              alt="Aperçu du sujet détouré"
              style={{
                width: "100%",
                maxHeight: 320,
                objectFit: "contain",
                borderRadius: 12,
                background:
                  "repeating-conic-gradient(#3a3f4a 0% 25%, #23262e 0% 50%) 0 0 / 24px 24px",
              }}
            />
          ) : null}
          <div className="puces">
            <button
              onClick={() => {
                memoriser();
                modifier((p) => {
                  if (p.contenu.type !== "scene-libre") return;
                  const chercher = (niveau: ElementLibre[]): ElementLibre | undefined => {
                    for (const e of niveau) {
                      if (e.id === sujet.id) return e;
                      const dedans = chercher(e.enfants);
                      if (dedans) return dedans;
                    }
                    return undefined;
                  };
                  const vrai = chercher(p.contenu.elements);
                  if (vrai) vrai.ordre = ordreDevant;
                });
                setMessage("Sujet posé devant tout le reste de la scène.");
              }}
            >
              Poser devant tout
            </button>
            {sujet.detourage || sujet.masqueLibre ? (
              <button className="danger" onClick={retirerDetourage}>
                Retirer le détourage
              </button>
            ) : null}
          </div>
          <p className="discret">
            Personne vise un portrait bien visible, un seul sujet. Objet demande un fond
            uni propre. Vidéo : un contour par pas choisi, interpolé entre les moments,
            donc un geste très rapide peut traîner un peu. Le bord se règle après le
            calcul, sans relancer le modèle.
          </p>
        </>
      ) : (
        <p className="discret">
          Choisis un fichier ci-dessus, ou touche une image ou une vidéo de la scène dans
          la liste des éléments.
        </p>
      )}
      {message ? <p className="discret">{message}</p> : null}
    </>
  );
};
