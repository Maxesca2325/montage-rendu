import { useRef, useState } from "react";
import type { ContenuSceneLibre, ElementLibre, PisteSuivi, Plan, PointSuivi } from "../../src/projet";
import { pointPisteA } from "../../src/sceneLibreLogique";
import {
  LARGEUR_ANALYSE,
  creerSuiveur,
  imagesClesDepuisPiste,
  lisserPiste,
  niveauxGris,
  pasSuivant,
  type ImageGrise,
} from "../../src/suiviMouvement";
import { Curseur } from "./Effets";

// Étape 26 : suivi de mouvement sur vidéo, retouche dans l'éditeur.
// La vidéo de fond joue derrière les éléments. On touche le point à
// suivre sur la vidéo, on lance le suivi, l'analyse par corrélation de
// motif tourne ici, dans le navigateur du téléphone, gratuite et sans
// compte ni clé. Les positions deviennent une piste réutilisable, et
// l'élément choisi s'y colle. La piste se voit sur la vidéo, se lisse,
// se corrige au doigt point par point, ou se convertit en images clés.
// Le serveur ne décode pas la vidéo : une piste désignée par l'IA via
// MCP arrive ici en etat a-analyser, prête à lancer.

const arrondi = (v: number, decimales = 2) => {
  const f = 10 ** decimales;
  return Math.round(v * f) / f;
};

export const SuiviMouvement: React.FC<{
  contenu: ContenuSceneLibre;
  element?: ElementLibre;
  format: "9:16" | "16:9";
  dureePlan: number;
  memoriser: () => void;
  modifier: (f: (p: Plan) => void) => void;
}> = ({ contenu: c, element, format, dureePlan, memoriser, modifier }) => {
  const pistes = c.pistesSuivi ?? [];
  const videoFond = c.videoFond;
  const rapport = format === "9:16" ? 9 / 16 : 16 / 9;
  const [pisteId, setPisteId] = useState<string | null>(
    element?.suivi?.piste ?? pistes[0]?.id ?? null,
  );
  const piste = pistes.find((pt) => pt.id === pisteId) ?? pistes[0];
  const [depart, setDepart] = useState(
    piste?.depart ?? { t: 0, x: element?.x ?? 50, y: element?.y ?? 50 },
  );
  const [moment, setMoment] = useState(depart.t);
  const [lien, setLien] = useState("");
  const [message, setMessage] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [progression, setProgression] = useState(0);
  const [correction, setCorrection] = useState(false);
  const [rayonMotif, setRayonMotif] = useState(piste?.rayonMotif ?? 8);
  const [rayonRecherche, setRayonRecherche] = useState(piste?.rayonRecherche ?? 18);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const eligible =
    !!element && c.elements.some((e) => e.id === element.id) && !element.parent;
  const momentSource = (tPlan: number) =>
    (videoFond?.debutSource ?? 0) + tPlan * (videoFond?.vitesse ?? 1);

  const allerA = (tPlan: number) => {
    setMoment(tPlan);
    const video = videoRef.current;
    if (video && videoFond) {
      video.pause();
      video.currentTime = momentSource(tPlan);
    }
  };

  const attendreImage = (video: HTMLVideoElement, tSource: number) =>
    new Promise<void>((resolve) => {
      let fini = false;
      const terminer = () => {
        if (fini) return;
        fini = true;
        video.removeEventListener("seeked", terminer);
        resolve();
      };
      video.addEventListener("seeked", terminer);
      video.currentTime = tSource;
      // Certains navigateurs ne disent rien si le moment ne change pas.
      window.setTimeout(terminer, 1500);
    });

  // Capture l'image vidéo exactement dans le cadre du projet, même
  // recadrage plein cadre que le rendu, réduite pour l'analyse.
  const capturer = (): ImageGrise => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !video.videoWidth) throw new Error("vidéo pas encore chargée");
    const largeur = LARGEUR_ANALYSE;
    const hauteur = Math.round(LARGEUR_ANALYSE / rapport);
    canvas.width = largeur;
    canvas.height = hauteur;
    const contexte = canvas.getContext("2d", { willReadFrequently: true });
    if (!contexte) throw new Error("canvas indisponible");
    const echelle = Math.max(largeur / video.videoWidth, hauteur / video.videoHeight);
    const visibleL = largeur / echelle;
    const visibleH = hauteur / echelle;
    const sx = ((video.videoWidth - visibleL) * (50 + (videoFond?.recadrageX ?? 0))) / 100;
    const sy = ((video.videoHeight - visibleH) * (50 + (videoFond?.recadrageY ?? 0))) / 100;
    contexte.drawImage(video, sx, sy, visibleL, visibleH, 0, 0, largeur, hauteur);
    // Si le site de la vidéo bloque la lecture des pixels, ceci lève une
    // erreur : le message plus bas explique la voie manuelle.
    const donnees = contexte.getImageData(0, 0, largeur, hauteur);
    return niveauxGris(donnees.data, largeur, hauteur);
  };

  const enregistrerPiste = (nouvelle: PisteSuivi, coller: boolean) => {
    modifier((p) => {
      if (p.contenu.type !== "scene-libre") return;
      const liste = p.contenu.pistesSuivi ?? [];
      const index = liste.findIndex((pt) => pt.id === nouvelle.id);
      if (index >= 0) liste[index] = nouvelle;
      else liste.push(nouvelle);
      p.contenu.pistesSuivi = liste;
      if (coller && element) {
        const cible = p.contenu.elements.find((e) => e.id === element.id);
        if (cible && !cible.parent) {
          cible.suivi = {
            piste: nouvelle.id,
            decalageX: cible.suivi?.decalageX ?? 0,
            decalageY: cible.suivi?.decalageY ?? 0,
            force: cible.suivi?.force ?? 1,
            suivreEchelle: cible.suivi?.suivreEchelle ?? false,
          };
        }
      }
    });
    setPisteId(nouvelle.id);
  };

  const lancerSuivi = async () => {
    const video = videoRef.current;
    if (!video || !videoFond || enCours) return;
    memoriser();
    setEnCours(true);
    setProgression(0);
    setMessage("Analyse en cours, image par image sur ton téléphone.");
    try {
      video.pause();
      let pas = piste?.pasAnalyse ?? 0.1;
      if (dureePlan / pas > 590) pas = dureePlan / 590;
      const options = { rayonMotif, rayonRecherche };
      const points = new Map<number, PointSuivi>();
      const poser = (t: number, x: number, y: number, confiance: number) =>
        points.set(arrondi(t, 3), {
          t: arrondi(t, 3),
          x: arrondi(x),
          y: arrondi(y),
          confiance: arrondi(confiance, 3),
        });
      // Image de départ, puis marche en avant, puis en arrière si le
      // départ n'est pas au début du plan.
      await attendreImage(video, momentSource(depart.t));
      const imageDepart = capturer();
      poser(depart.t, depart.x, depart.y, 1);
      const tempsAvant: number[] = [];
      for (let t = depart.t + pas; t < dureePlan - 1e-6; t += pas) tempsAvant.push(t);
      if (dureePlan > depart.t) tempsAvant.push(dureePlan);
      const tempsArriere: number[] = [];
      for (let t = depart.t - pas; t > 1e-6; t -= pas) tempsArriere.push(t);
      if (depart.t > 0) tempsArriere.push(0);
      const total = tempsAvant.length + tempsArriere.length;
      let faits = 0;
      const marcher = async (temps: number[]) => {
        const suiveur = creerSuiveur(imageDepart, depart, options);
        for (const t of temps) {
          await attendreImage(video, momentSource(t));
          const resultat = pasSuivant(suiveur, capturer());
          poser(t, resultat.x, resultat.y, resultat.confiance);
          faits++;
          setProgression(Math.round((faits / Math.max(1, total)) * 100));
        }
      };
      await marcher(tempsAvant);
      await marcher(tempsArriere);
      const liste = [...points.values()].sort((a, b) => a.t - b.t);
      const nouvelle: PisteSuivi = {
        id: piste?.id ?? `suivi-${element?.id ?? "point"}`.slice(0, 60),
        nom: piste?.nom || `Suivi de ${element?.id ?? "point"}`,
        source: "correlation",
        etat: "prete",
        depart: { t: arrondi(depart.t, 3), x: arrondi(depart.x), y: arrondi(depart.y) },
        rayonMotif,
        rayonRecherche,
        pasAnalyse: pas,
        points: liste,
      };
      enregistrerPiste(nouvelle, eligible);
      const perdus = liste.filter((pt) => (pt.confiance ?? 1) < 0.35).length;
      const moyenne =
        liste.reduce((somme, pt) => somme + (pt.confiance ?? 1), 0) / Math.max(1, liste.length);
      setMessage(
        `Suivi terminé : ${liste.length} points, confiance moyenne ${String(arrondi(moyenne)).replace(".", ",")}` +
          (perdus ? `, ${perdus} point(s) perdu(s) à corriger au doigt.` : ", aucun point perdu.") +
          (eligible ? " L'élément choisi est collé à la piste." : ""),
      );
    } catch {
      setMessage(
        "Analyse impossible ici : le site qui héberge la vidéo bloque la lecture des images, ou la vidéo ne se charge pas. " +
          "Importe la vidéo dans l'outil pour l'héberger chez toi, ou pose les points à la main avec le bouton Point manuel.",
      );
    } finally {
      setEnCours(false);
      setProgression(0);
    }
  };

  const toucherVideo = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = arrondi(((e.clientX - rect.left) / rect.width) * 100);
    const y = arrondi(((e.clientY - rect.top) / rect.height) * 100);
    if (correction && piste) {
      memoriser();
      const points = piste.points.map((pt) => ({ ...pt }));
      let proche = 0;
      for (let i = 1; i < points.length; i++) {
        if (Math.abs(points[i].t - moment) < Math.abs(points[proche].t - moment)) proche = i;
      }
      points[proche] = { ...points[proche], x, y, confiance: 1 };
      enregistrerPiste({ ...piste, points }, false);
      setMessage(`Point de ${String(points[proche].t).replace(".", ",")} s corrigé au doigt.`);
      return;
    }
    setDepart({ t: arrondi(moment, 3), x, y });
    setMessage("Point de départ posé. Lance le suivi, ou pose un point manuel.");
  };

  const pointManuel = () => {
    memoriser();
    const id = piste?.id ?? `suivi-${element?.id ?? "point"}`.slice(0, 60);
    const base: PisteSuivi = piste ?? {
      id,
      nom: `Suivi de ${element?.id ?? "point"}`,
      source: "manuelle",
      etat: "prete",
      depart: { ...depart },
      rayonMotif,
      rayonRecherche,
      pasAnalyse: 0.1,
      points: [],
    };
    const points = base.points.filter((pt) => Math.abs(pt.t - depart.t) > 0.03);
    points.push({ t: arrondi(depart.t, 3), x: depart.x, y: depart.y, confiance: 1 });
    points.sort((a, b) => a.t - b.t);
    enregistrerPiste({ ...base, etat: "prete", points }, eligible);
    setMessage(
      `Point manuel posé à ${String(arrondi(depart.t)).replace(".", ",")} s, piste de ${points.length} point(s). ` +
        "Avance le moment, touche le nouveau point, repose un point manuel, et ainsi de suite.",
    );
  };

  const changerSuiviElement = (patch: Partial<NonNullable<ElementLibre["suivi"]>>) => {
    if (!element?.suivi) return;
    modifier((p) => {
      if (p.contenu.type !== "scene-libre") return;
      const cible = p.contenu.elements.find((e) => e.id === element.id);
      if (cible?.suivi) Object.assign(cible.suivi, patch);
    });
  };

  const pointMoment = piste && piste.points.length ? pointPisteA(piste, moment) : null;

  return (
    <>
      <label>Suivi de mouvement sur vidéo</label>
      {!videoFond ? (
        <>
          <p className="discret">
            Pose une vraie vidéo derrière les éléments, touche le point qui bouge, lance le suivi :
            l'élément choisi reste collé au point. L'analyse tourne sur ton téléphone, gratuite,
            sans compte ni clé.
          </p>
          <input
            value={lien}
            onChange={(e) => setLien(e.target.value)}
            placeholder="Lien https de la vidéo MP4"
          />
          <div className="puces">
            <button
              onClick={() => {
                if (!/^https:\/\//.test(lien.trim())) {
                  setMessage("Colle un lien https de vidéo, ou importe la vidéo puis demande à l'IA de la poser en vidéo de fond.");
                  return;
                }
                memoriser();
                modifier((p) => {
                  if (p.contenu.type !== "scene-libre") return;
                  p.contenu.videoFond = {
                    src: lien.trim(),
                    debutSource: 0,
                    vitesse: 1,
                    volume: 1,
                    recadrageX: 0,
                    recadrageY: 0,
                  };
                });
                setMessage("Vidéo de fond posée. Touche le point à suivre sur la vidéo.");
              }}
            >
              Poser la vidéo de fond
            </button>
          </div>
        </>
      ) : (
        <>
          <div
            onPointerDown={toucherVideo}
            style={{
              position: "relative",
              width: "100%",
              aspectRatio: format === "9:16" ? "9 / 16" : "16 / 9",
              maxHeight: format === "9:16" ? 420 : undefined,
              margin: "0 auto",
              background: "#000",
              borderRadius: 12,
              overflow: "hidden",
              touchAction: "manipulation",
            }}
          >
            <video
              ref={videoRef}
              src={videoFond.src}
              crossOrigin="anonymous"
              muted
              playsInline
              preload="auto"
              onLoadedMetadata={() => allerA(depart.t)}
              onTimeUpdate={() => {
                const video = videoRef.current;
                if (video && !video.paused) {
                  setMoment(
                    Math.min(
                      dureePlan,
                      Math.max(0, (video.currentTime - videoFond.debutSource) / videoFond.vitesse),
                    ),
                  );
                }
              }}
              onError={() =>
                setMessage("La vidéo ne se charge pas ici. Vérifie le lien, ou importe la vidéo dans l'outil.")
              }
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                objectPosition: `${50 + videoFond.recadrageX}% ${50 + videoFond.recadrageY}%`,
                pointerEvents: "none",
              }}
            />
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
            >
              {piste && piste.points.length > 1 ? (
                <polyline
                  points={piste.points.map((pt) => `${pt.x},${pt.y}`).join(" ")}
                  fill="none"
                  stroke="#e0a31f"
                  strokeWidth={0.7}
                  vectorEffect="non-scaling-stroke"
                />
              ) : null}
              {pointMoment ? (
                <circle cx={pointMoment.x} cy={pointMoment.y} r={1.6} fill="#d64545" />
              ) : null}
              <circle cx={depart.x} cy={depart.y} r={2} fill="none" stroke="#efeeea" strokeWidth={0.8} />
              <circle cx={depart.x} cy={depart.y} r={0.7} fill="#efeeea" />
            </svg>
          </div>
          <canvas ref={canvasRef} style={{ display: "none" }} />
          <div className="curseur">
            <span>
              Moment du plan <b>{String(arrondi(moment)).replace(".", ",")} s</b>
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(0.1, dureePlan)}
              step={0.05}
              value={Math.min(moment, dureePlan)}
              onChange={(e) => allerA(Number(e.target.value))}
            />
          </div>
          <p className="discret">
            {correction
              ? "Correction : touche la vidéo pour replacer le point de piste le plus proche du moment choisi."
              : "Touche la vidéo pour poser le point de départ, au moment choisi, sur un coin ou un détail du sujet, pas sur un fond uni. Le trait jaune est la piste, le point rouge sa position au moment choisi."}
          </p>
          {pistes.length ? (
            <div className="puces">
              {pistes.map((pt) => (
                <button
                  key={pt.id}
                  className={piste?.id === pt.id ? "actif" : ""}
                  onClick={() => {
                    setPisteId(pt.id);
                    if (pt.depart) {
                      setDepart(pt.depart);
                      allerA(pt.depart.t);
                    }
                    setRayonMotif(pt.rayonMotif);
                    setRayonRecherche(pt.rayonRecherche);
                  }}
                >
                  {pt.nom || pt.id} · {pt.points.length} pts
                  {pt.etat === "a-analyser" ? " · à analyser" : ""}
                </button>
              ))}
            </div>
          ) : null}
          <Curseur
            libelle="Taille du motif suivi"
            valeur={rayonMotif}
            min={3}
            max={20}
            pas={1}
            memoriser={memoriser}
            changer={(v) => setRayonMotif(Math.round(v))}
          />
          <Curseur
            libelle="Zone de recherche autour du point"
            valeur={rayonRecherche}
            min={6}
            max={40}
            pas={1}
            memoriser={memoriser}
            changer={(v) => setRayonRecherche(Math.round(v))}
          />
          <div className="puces">
            <button onClick={lancerSuivi} disabled={enCours}>
              {enCours ? `Suivi en cours, ${progression} %` : "Lancer le suivi"}
            </button>
            <button onClick={pointManuel} disabled={enCours}>
              Point manuel
            </button>
            <button
              className={correction ? "actif" : ""}
              onClick={() => setCorrection(!correction)}
              disabled={!piste}
            >
              Corriger la piste au doigt
            </button>
          </div>
          {piste && piste.points.length > 2 ? (
            <div className="puces">
              <button
                onClick={() => {
                  memoriser();
                  enregistrerPiste({ ...piste, points: lisserPiste(piste.points, 0.6, 5) }, false);
                  setMessage("Piste lissée, le tremblement baisse.");
                }}
              >
                Lisser la piste
              </button>
              {eligible && element ? (
                <button
                  onClick={() => {
                    memoriser();
                    modifier((p) => {
                      if (p.contenu.type !== "scene-libre") return;
                      const cible = p.contenu.elements.find((e) => e.id === element.id);
                      if (!cible) return;
                      cible.imagesCles = imagesClesDepuisPiste(piste, cible, {
                        x: cible.suivi?.decalageX ?? 0,
                        y: cible.suivi?.decalageY ?? 0,
                      });
                      cible.suivi = undefined;
                    });
                    setMessage("Piste convertie en images clés de l'élément, la piste reste pour la réutiliser.");
                  }}
                >
                  Convertir en images clés
                </button>
              ) : null}
            </div>
          ) : null}
        </>
      )}
      {message ? <p className="discret">{message}</p> : null}
      {element ? (
        eligible ? (
          element.suivi ? (
            <>
              <p className="discret">
                Cet élément est collé à la piste {element.suivi.piste}. Règle son décalage pour le
                poser à côté du point, par exemple au-dessus pour une étiquette.
              </p>
              <Curseur
                libelle="Décalage gauche droite (%)"
                valeur={element.suivi.decalageX}
                min={-60}
                max={60}
                pas={1}
                memoriser={memoriser}
                changer={(v) => changerSuiviElement({ decalageX: v })}
              />
              <Curseur
                libelle="Décalage haut bas (%)"
                valeur={element.suivi.decalageY}
                min={-60}
                max={60}
                pas={1}
                memoriser={memoriser}
                changer={(v) => changerSuiviElement({ decalageY: v })}
              />
              <Curseur
                libelle="Force du collage"
                valeur={element.suivi.force}
                min={0}
                max={1}
                pas={0.05}
                memoriser={memoriser}
                changer={(v) => changerSuiviElement({ force: v })}
              />
              <div className="puces">
                <button
                  onClick={() => {
                    memoriser();
                    modifier((p) => {
                      if (p.contenu.type !== "scene-libre") return;
                      const cible = p.contenu.elements.find((e) => e.id === element.id);
                      if (cible) cible.suivi = undefined;
                    });
                  }}
                >
                  Décoller de la piste
                </button>
              </div>
            </>
          ) : piste && piste.points.length > 1 ? (
            <div className="puces">
              <button
                onClick={() => {
                  memoriser();
                  enregistrerPiste(piste, true);
                  setMessage("Élément collé à la piste choisie.");
                }}
              >
                Coller cet élément à la piste
              </button>
            </div>
          ) : (
            <p className="discret">
              Lance le suivi ou pose des points manuels : cet élément se collera à la piste.
            </p>
          )
        ) : (
          <p className="discret">
            Cet élément est dans un groupe ou suit un parent : le suivi de mouvement vaut au niveau
            le plus haut, sans parent. Choisis un élément du niveau le plus haut.
          </p>
        )
      ) : null}
      {videoFond ? (
        <div className="puces">
          {piste ? (
            <button
              className="danger"
              onClick={() => {
                memoriser();
                modifier((p) => {
                  if (p.contenu.type !== "scene-libre") return;
                  p.contenu.pistesSuivi = (p.contenu.pistesSuivi ?? []).filter(
                    (pt) => pt.id !== piste.id,
                  );
                  for (const e of p.contenu.elements) {
                    if (e.suivi?.piste === piste.id) e.suivi = undefined;
                  }
                });
                setPisteId(null);
                setMessage("Piste retirée, les éléments collés sont décollés.");
              }}
            >
              Retirer la piste
            </button>
          ) : null}
          <button
            className="danger"
            onClick={() => {
              if (pistes.some((pt) => pt.etat === "a-analyser")) {
                setMessage("Une piste attend son analyse sur cette vidéo : lance le suivi ou retire la piste avant de retirer la vidéo.");
                return;
              }
              memoriser();
              modifier((p) => {
                if (p.contenu.type === "scene-libre") p.contenu.videoFond = undefined;
              });
            }}
          >
            Retirer la vidéo de fond
          </button>
        </div>
      ) : null}
    </>
  );
};
