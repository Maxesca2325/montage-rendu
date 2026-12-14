import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Player, Thumbnail, type PlayerRef } from "@remotion/player";
import { Montage } from "../../src/Montage";
import { ANIMATIONS, type Champ } from "../../src/animations";
import {
  FONDS_3D,
  FORMES_3D,
  FPS,
  NOMS_ANIMATIONS,
  dimensions,
  dureeTotale,
  verifierProjet,
  type Calque,
  type Contenu3D,
  type Fond3D,
  type Forme3D,
  type NomAnimation,
  type Plan,
  type Projet,
} from "../../src/projet";
import { FORMES_3D_CATALOGUE } from "../../src/scene3d";
import { Icone, type NomIcone } from "./Icone";
import { Accueil } from "./Accueil";
import { enregistrerProjet, lireProjet } from "./projets";
import { compresserVideo, doitCompresser } from "./compression";
import { codeAppareil, dureeMedia, envoyerFichier, estAppaire, oublierAppareil, utiliserCode } from "./stockage";
import { Curseur, Effets } from "./Effets";
import { Controle } from "./Controle";
import { SousTitresAuto } from "./SousTitresAuto";
import { CoupesAuto } from "./CoupesAuto";
import { ChangementFormat, Clips } from "./Clips";
import { ExportDirect } from "./ExportDirect";
import { BanqueSons } from "./BanqueSons";
import { BanqueMedias } from "./BanqueMedias";
import type { MediaBanque } from "../../src/banqueMedias";
import { VoixOff, type VoixOffGeneree } from "./VoixOff";
import { ReglagesSceneLibre } from "./SceneLibreReglages";
import type { SonBanque } from "../../src/banqueSons";
import { chargerProjetDistant, sauverProjetDistant } from "./exportRendu";
import "./effets.css";

const LIEN_RENDU = "https://github.com/Maxesca2325/montage-rendu/actions/workflows/rendu-projet.yml";
const ECHELLE_MIN = 12;
const ECHELLE_MAX = 220;

type Choix = { type: "plan" | "calque"; id: string } | null;
type Feuille = null | "reglages" | "animations" | "troisd" | "media" | "son" | "projet" | "format";

const id = () => Math.random().toString(36).slice(2, 9);
const arrondi = (n: number) => Math.round(n * 10) / 10;
const borne = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

const horloge = (s: number) => {
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return `${String(m).padStart(2, "0")}:${r.toFixed(1).padStart(4, "0")}`;
};

const debutsPlans = (plans: Plan[]) => {
  let t = 0;
  return plans.map((p) => {
    const d = t;
    t += p.duree;
    return d;
  });
};

const nomPlan = (p: Plan) =>
  p.contenu.type === "animation"
    ? ANIMATIONS[p.contenu.animation].libelle
    : p.contenu.type === "3d"
      ? `3D ${FORMES_3D_CATALOGUE[p.contenu.forme].nom.toLowerCase()}`
      : p.contenu.type === "scene-libre"
        ? "Scène libre"
        : p.contenu.type === "image"
          ? "Photo"
          : "Vidéo";

// ---------------------------------------------------------------------------

/** Écran d'accueil (tes projets) ou éditeur d'un projet ; le projet ouvert est gardé dans l'adresse (#p=…). */
export const App = () => {
  const lire = () => new URLSearchParams(location.hash.slice(1)).get("p");
  const [ouvert, setOuvert] = useState<string | null>(() => {
    const id = lire();
    return id && lireProjet(id) ? id : null;
  });
  useEffect(() => {
    const suivre = () => {
      const id = lire();
      setOuvert(id && lireProjet(id) ? id : null);
    };
    window.addEventListener("hashchange", suivre);
    const distant = new URLSearchParams(location.search).get("projet");
    if (distant && !lireProjet(distant)) {
      void chargerProjetDistant(distant).then((rec) => {
        if (!rec) return;
        const maj = rec.modifieLe ? Date.parse(rec.modifieLe) : NaN;
        enregistrerProjet(rec.id, rec.projet, Number.isFinite(maj) ? maj : undefined);
        location.hash = `p=${rec.id}`;
        setOuvert(rec.id);
      });
    }
    return () => window.removeEventListener("hashchange", suivre);
  }, []);
  if (!ouvert)
    return (
      <Accueil
        ouvrir={(id, distant) => {
          // Projet en ligne : garder ?projet= dans l'adresse pour que les
          // modifications repartent aussi vers le serveur. Projet du
          // téléphone seulement : retirer ce repère.
          const u = new URL(location.href);
          if (distant) u.searchParams.set("projet", id);
          else u.searchParams.delete("projet");
          history.replaceState(null, "", u.pathname + u.search);
          location.hash = `p=${id}`;
        }}
      />
    );
  return (
    <Editeur
      key={ouvert}
      projetId={ouvert}
      retour={() => {
        history.replaceState(null, "", location.pathname + location.search);
        setOuvert(null);
      }}
      ouvrirProjet={(id) => {
        location.hash = `p=${id}`;
        setOuvert(id);
      }}
    />
  );
};

const Editeur: React.FC<{ projetId: string; retour: () => void; ouvrirProjet: (id: string) => void }> = ({ projetId, retour, ouvrirProjet }) => {
  const [projet, setProjetBrut] = useState<Projet>(() => lireProjet(projetId)!);
  const projetRef = useRef(projet);
  projetRef.current = projet;
  const passe = useRef<Projet[]>([]);
  const futur = useRef<Projet[]>([]);
  const [, setVersionHistorique] = useState(0);

  const [choix, setChoix] = useState<Choix>(null);
  const [feuille, setFeuille] = useState<Feuille>(null);
  const [image, setImage] = useState(0);
  const [enLecture, setEnLecture] = useState(false);
  const [echelle, setEchelle] = useState(48); // pixels par seconde
  const [message, setMessage] = useState("");
  const lecteur = useRef<PlayerRef>(null);

  // --- Historique : annuler et rétablir -------------------------------------
  const memoriser = useCallback(() => {
    passe.current.push(projetRef.current);
    if (passe.current.length > 100) passe.current.shift();
    futur.current = [];
    setVersionHistorique((v) => v + 1);
  }, []);

  /** Modifie le projet. Sans `sansHistorique`, l'état précédent est gardé pour « Annuler ». */
  const changer = useCallback(
    (f: (p: Projet) => Projet, sansHistorique = false) => {
      if (!sansHistorique) memoriser();
      setProjetBrut((p) => f(structuredClone(p)));
    },
    [memoriser],
  );

  const annuler = () => {
    const avant = passe.current.pop();
    if (!avant) return;
    futur.current.push(projetRef.current);
    setProjetBrut(avant);
    setVersionHistorique((v) => v + 1);
  };
  const retablir = () => {
    const apres = futur.current.pop();
    if (!apres) return;
    passe.current.push(projetRef.current);
    setProjetBrut(apres);
    setVersionHistorique((v) => v + 1);
  };

  // --- Projet valide affiché dans l'aperçu ---------------------------------
  const verif = useMemo(() => verifierProjet(projet), [projet]);
  const [valide, setValide] = useState<Projet>(projet);
  useEffect(() => {
    if (verif.ok) {
      setValide(verif.projet);
      enregistrerProjet(projetId, projet);
      if (new URLSearchParams(location.search).get("projet") === projetId) void sauverProjetDistant(projetId, projet);
    }
  }, [verif, projet]);

  const total = dureeTotale(valide);
  const { width, height } = dimensions(valide.format);
  const temps = image / FPS;

  const dire = (texte: string) => {
    setMessage(texte);
    window.setTimeout(() => setMessage(""), 3500);
  };

  // --- Timeline : la tête de lecture reste au centre, la timeline défile ----
  const defil = useRef<HTMLDivElement>(null);
  const attendu = useRef<number | null>(null);
  const [demi, setDemi] = useState(180);

  useLayoutEffect(() => {
    const el = defil.current;
    if (!el) return;
    const mesurer = () => setDemi(Math.round(el.clientWidth / 2));
    mesurer();
    const ro = new ResizeObserver(mesurer);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const placer = useCallback(
    (frame: number) => {
      const el = defil.current;
      if (!el) return;
      const cible = (frame / FPS) * echelle;
      if (Math.abs(el.scrollLeft - cible) < 0.5) return;
      attendu.current = cible;
      el.scrollLeft = cible;
    },
    [echelle],
  );

  useEffect(() => {
    const l = lecteur.current;
    if (!l) return;
    const suivre = (e: { detail: { frame: number } }) => {
      setImage(e.detail.frame);
      placer(e.detail.frame);
    };
    const lecture = () => setEnLecture(true);
    const pause = () => setEnLecture(false);
    l.addEventListener("frameupdate", suivre);
    l.addEventListener("seeked", suivre);
    l.addEventListener("play", lecture);
    l.addEventListener("pause", pause);
    l.addEventListener("ended", pause);
    return () => {
      l.removeEventListener("frameupdate", suivre);
      l.removeEventListener("seeked", suivre);
      l.removeEventListener("play", lecture);
      l.removeEventListener("pause", pause);
      l.removeEventListener("ended", pause);
    };
  }, [placer]);

  // Après un zoom, la timeline revient sur le moment en cours.
  useLayoutEffect(() => {
    placer(lecteur.current?.getCurrentFrame() ?? 0);
  }, [echelle, demi, placer]);

  const surDefilement = () => {
    const el = defil.current;
    if (!el) return;
    if (attendu.current !== null && Math.abs(el.scrollLeft - attendu.current) < 1.5) {
      attendu.current = null;
      return;
    }
    attendu.current = null;
    if (lecteur.current?.isPlaying()) lecteur.current.pause();
    const frame = Math.round((el.scrollLeft / echelle) * FPS);
    lecteur.current?.seekTo(borne(frame, 0, Math.max(0, Math.round(total * FPS) - 1)));
  };

  const aller = useCallback((secondes: number) => {
    lecteur.current?.seekTo(Math.max(0, Math.round(secondes * FPS)));
  }, []);

  // Zoom : pincer avec deux doigts, ou Ctrl + molette sur ordinateur.
  useEffect(() => {
    const el = defil.current;
    if (!el) return;
    let depart: { d: number; e: number } | null = null;
    const distance = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const debut = (ev: TouchEvent) => {
      if (ev.touches.length === 2) depart = { d: distance(ev.touches), e: echelleRef.current };
    };
    const bouge = (ev: TouchEvent) => {
      if (ev.touches.length !== 2 || !depart) return;
      ev.preventDefault();
      setEchelle(borne(Math.round((depart.e * distance(ev.touches)) / depart.d), ECHELLE_MIN, ECHELLE_MAX));
    };
    const fin = () => (depart = null);
    const molette = (ev: WheelEvent) => {
      if (!ev.ctrlKey) return;
      ev.preventDefault();
      setEchelle((e) => borne(Math.round(e * (ev.deltaY < 0 ? 1.12 : 0.89)), ECHELLE_MIN, ECHELLE_MAX));
    };
    el.addEventListener("touchstart", debut, { passive: true });
    el.addEventListener("touchmove", bouge, { passive: false });
    el.addEventListener("touchend", fin);
    el.addEventListener("wheel", molette, { passive: false });
    return () => {
      el.removeEventListener("touchstart", debut);
      el.removeEventListener("touchmove", bouge);
      el.removeEventListener("touchend", fin);
      el.removeEventListener("wheel", molette);
    };
  }, []);
  const echelleRef = useRef(echelle);
  echelleRef.current = echelle;

  // Barre d'espace : lecture et pause sur ordinateur.
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      const cible = e.target as HTMLElement;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(cible.tagName)) return;
      if (e.code === "Space") {
        e.preventDefault();
        lecteur.current?.toggle();
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) retablir();
        else annuler();
      }
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  });

  // --- Sélection et actions -------------------------------------------------
  const planChoisi = choix?.type === "plan" ? projet.plans.find((p) => p.id === choix.id) : undefined;
  const calqueChoisi = choix?.type === "calque" ? projet.calques.find((c) => c.id === choix.id) : undefined;

  const modifierPlan = (planId: string, f: (p: Plan) => void, sansHistorique = false) =>
    changer((p) => {
      const plan = p.plans.find((x) => x.id === planId);
      if (plan) f(plan);
      return p;
    }, sansHistorique);
  const modifierCalque = (calqueId: string, f: (c: Calque) => void, sansHistorique = false) =>
    changer((p) => {
      const c = p.calques.find((x) => x.id === calqueId);
      if (c) f(c);
      return p;
    }, sansHistorique);

  /** Ajoute un plan au moment de la tête de lecture (après le plan qu'elle touche). */
  const ajouterPlan = (nouveau: Omit<Plan, "imagesCles" | "transition" | "flouMouvement">) => {
    const plan: Plan = { imagesCles: [], transition: { type: "coupe", duree: 0.4 }, flouMouvement: false, ...nouveau };
    const debuts = debutsPlans(projet.plans);
    let position = projet.plans.length;
    for (let i = 0; i < projet.plans.length; i++) {
      if (temps < debuts[i] + projet.plans[i].duree) {
        position = i + 1;
        break;
      }
    }
    if (planChoisi) position = projet.plans.indexOf(planChoisi) + 1;
    changer((p) => {
      p.plans.splice(position, 0, plan);
      return p;
    });
    setChoix({ type: "plan", id: plan.id });
    setFeuille(null);
    const nouveauDebut = position < debuts.length ? debuts[position] : debuts.length ? debuts[debuts.length - 1] + projet.plans[projet.plans.length - 1].duree : 0;
    window.setTimeout(() => aller(nouveauDebut), 0);
  };

  const ajouterSousTitre = () => {
    const calque: Calque = { id: id(), type: "sous-titre", debut: arrondi(temps), duree: 2, texte: "Nouveau sous-titre" };
    changer((p) => {
      p.calques.push(calque);
      return p;
    });
    setChoix({ type: "calque", id: calque.id });
    setFeuille("reglages");
  };

  const ajouterSon = (src: string, duree: number | null) => {
    const calque: Calque = {
      id: id(),
      type: "son",
      debut: arrondi(temps),
      duree: duree ? Math.max(0.5, arrondi(duree)) : Math.max(2, arrondi(total - temps)),
      src,
      debutSource: 0,
      volume: 1,
      fondu: 1,
    };
    changer((p) => {
      p.calques.push(calque);
      return p;
    });
    setChoix({ type: "calque", id: calque.id });
    setFeuille(null);
  };

  /** Ajoute un son de la banque gratuite à la tête de lecture, avec sa licence. */
  const ajouterSonBanque = (son: SonBanque, volume: number) => {
    const calque: Calque = {
      id: id(),
      type: "son",
      debut: arrondi(temps),
      duree: son.duree > 0 ? Math.max(0.1, Math.round(son.duree * 10) / 10) : 2,
      src: son.url,
      debutSource: 0,
      volume,
      fondu: 0,
      nom: son.titre.slice(0, 200),
      auteur: son.auteur.slice(0, 200) || undefined,
      licence: son.licence,
      pageSource: son.page || undefined,
    };
    changer((p) => {
      p.calques.push(calque);
      return p;
    });
    setChoix({ type: "calque", id: calque.id });
    setFeuille(null);
    dire(`Son ajouté à ${horloge(calque.debut)} : ${son.titre}`);
  };

  /** Ajoute une voix off générée à la tête de lecture, avec son texte et sa voix. */
  const ajouterVoixOff = (generee: VoixOffGeneree) => {
    const calque: Calque = {
      id: id(),
      type: "son",
      debut: arrondi(temps),
      duree: generee.duree > 0 ? Math.max(0.1, Math.round(generee.duree * 10) / 10) : 5,
      src: generee.url,
      debutSource: 0,
      volume: generee.volume,
      fondu: generee.fondu,
      nom: `Voix off : ${generee.nomVoix}`.slice(0, 200),
      origine: "voix-off",
      voix: generee.voixId.slice(0, 200),
      texteVoix: generee.texte.slice(0, 20000),
    };
    changer((p) => {
      p.calques.push(calque);
      return p;
    });
    setChoix({ type: "calque", id: calque.id });
    setFeuille(null);
    dire(`Voix off ajoutée à ${horloge(calque.debut)}`);
  };


  /** Ajoute une image ou vidéo de la banque libre comme plan, avec sa licence. */
  const ajouterMediaBanque = (media: MediaBanque, dureePlan: number) => {
    const source = {
      nom: media.titre.slice(0, 200),
      auteur: media.auteur.slice(0, 200) || undefined,
      licence: media.licence,
      pageSource: media.page || undefined,
    };
    ajouterPlan({
      id: id(),
      duree: Math.max(0.5, dureePlan),
      contenu:
        media.type === "image"
          ? { type: "image", src: media.url, noirEtBlanc: false, zoom: true, ...source }
          : {
              type: "video",
              src: media.url,
              vitesse: 1,
              debutSource: 0,
              volume: 0,
              noirEtBlanc: false,
              zoom: false,
              ...source,
            },
    });
    dire(`Plan ajouté : ${media.titre}`);
  };

  const couper = () => {
    if (planChoisi) {
      const debuts = debutsPlans(projet.plans);
      const i = projet.plans.indexOf(planChoisi);
      const local = arrondi(temps - debuts[i]);
      if (local < 0.2 || local > planChoisi.duree - 0.2) return dire("Place la tête de lecture à l'intérieur du plan pour le couper.");
      const second: Plan = { ...structuredClone(planChoisi), id: id(), duree: arrondi(planChoisi.duree - local) };
      if (second.contenu.type === "video") second.contenu.debutSource = arrondi(second.contenu.debutSource + local);
      changer((p) => {
        p.plans[i].duree = local;
        p.plans.splice(i + 1, 0, second);
        return p;
      });
      setChoix({ type: "plan", id: second.id });
      return;
    }
    if (calqueChoisi) {
      const local = arrondi(temps - calqueChoisi.debut);
      if (local < 0.1 || local > calqueChoisi.duree - 0.1) return dire("Place la tête de lecture à l'intérieur de l'élément pour le couper.");
      const second: Calque = { ...structuredClone(calqueChoisi), id: id(), debut: arrondi(temps), duree: arrondi(calqueChoisi.duree - local) };
      if (second.type === "son") second.debutSource = arrondi(second.debutSource + local);
      changer((p) => {
        const c = p.calques.find((x) => x.id === calqueChoisi.id);
        if (c) c.duree = local;
        p.calques.push(second);
        return p;
      });
      setChoix({ type: "calque", id: second.id });
    }
  };

  const dupliquer = () => {
    if (planChoisi) {
      const copie = { ...structuredClone(planChoisi), id: id() };
      const i = projet.plans.indexOf(planChoisi);
      changer((p) => {
        p.plans.splice(i + 1, 0, copie);
        return p;
      });
      setChoix({ type: "plan", id: copie.id });
    } else if (calqueChoisi) {
      const copie = { ...structuredClone(calqueChoisi), id: id(), debut: arrondi(calqueChoisi.debut + calqueChoisi.duree) };
      changer((p) => {
        p.calques.push(copie);
        return p;
      });
      setChoix({ type: "calque", id: copie.id });
    }
  };

  const supprimer = () => {
    if (planChoisi && projet.plans.length === 1) return dire("Un projet garde au moins un plan.");
    changer((p) => {
      if (choix?.type === "plan") p.plans = p.plans.filter((x) => x.id !== choix.id);
      if (choix?.type === "calque") p.calques = p.calques.filter((x) => x.id !== choix.id);
      return p;
    });
    setChoix(null);
    setFeuille(null);
  };

  const deplacer = (sens: -1 | 1) => {
    if (!planChoisi) return;
    changer((p) => {
      const i = p.plans.findIndex((x) => x.id === planChoisi.id);
      const j = i + sens;
      if (j < 0 || j >= p.plans.length) return p;
      [p.plans[i], p.plans[j]] = [p.plans[j], p.plans[i]];
      return p;
    });
  };

  const copierProjet = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(projet));
      dire("Projet copié. Colle-le dans « Rendu d'un projet » sur GitHub.");
    } catch {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(projet, null, 2)], { type: "application/json" }));
      a.download = `${projet.titre.replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase() || "projet"}.json`;
      a.click();
      dire("Copie impossible ici : le fichier du projet a été téléchargé.");
    }
  };

  // Les gestes de la timeline passent par un objet stable, pour que les pistes ne se redessinent
  // pas à chaque image pendant la lecture.
  const gestes = useRef({
    choisir: (_c: Choix, _t: number) => {},
    commencerGeste: () => {},
    dureePlan: (_id: string, _d: number) => {},
    calque: (_id: string, _debut: number, _duree: number) => {},
  });
  gestes.current = {
    choisir: (c, t) => {
      setChoix(c);
      if (c) aller(t);
    },
    commencerGeste: memoriser,
    dureePlan: (planId, d) => modifierPlan(planId, (p) => void (p.duree = d), true),
    calque: (calqueId, debut, duree) =>
      modifierCalque(
        calqueId,
        (c) => {
          c.debut = debut;
          c.duree = duree;
        },
        true,
      ),
  };

  // --- Barre d'outils du bas ------------------------------------------------
  const outils: { icone: NomIcone; libelle: string; action: () => void; danger?: boolean }[] = choix
    ? [
        { icone: "reglages", libelle: "Modifier", action: () => setFeuille("reglages") },
        { icone: "couper", libelle: "Couper", action: couper },
        { icone: "dupliquer", libelle: "Dupliquer", action: dupliquer },
        ...(planChoisi
          ? [
              { icone: "gauche" as NomIcone, libelle: "Avancer", action: () => deplacer(-1) },
              { icone: "droite" as NomIcone, libelle: "Reculer", action: () => deplacer(1) },
            ]
          : []),
        { icone: "supprimer", libelle: "Supprimer", action: supprimer, danger: true },
      ]
    : [
        { icone: "animation", libelle: "Animation", action: () => setFeuille("animations") },
        { icone: "cube", libelle: "3D", action: () => setFeuille("troisd") },
        { icone: "media", libelle: "Média", action: () => setFeuille("media") },
        { icone: "texte", libelle: "Texte", action: ajouterSousTitre },
        { icone: "son", libelle: "Son", action: () => setFeuille("son") },
        { icone: "format", libelle: projet.format === "9:16" ? "9:16" : "16:9", action: () => setFeuille("format") },
      ];

  return (
    <div className="ecran">
      <header className="entete">
        <button className="icone-seule" onClick={retour} aria-label="Mes projets">
          <Icone nom="gauche" />
        </button>
        <input
          className="titre"
          value={projet.titre}
          onFocus={memoriser}
          onChange={(e) => changer((p) => ({ ...p, titre: e.target.value }), true)}
          aria-label="Titre du projet"
        />
        <button className="exporter" onClick={() => setFeuille("projet")} disabled={!verif.ok}>
          <Icone nom="exporter" taille={18} />
          Exporter
        </button>
      </header>

      <section className="apercu" onClick={() => setChoix(null)}>
        <Player
          ref={lecteur}
          component={Montage}
          inputProps={{ projet: valide }}
          durationInFrames={Math.max(1, Math.round(total * FPS))}
          compositionWidth={width}
          compositionHeight={height}
          fps={FPS}
          clickToPlay={false}
          acknowledgeRemotionLicense
          style={{ height: "100%", width: "100%" }}
        />
      </section>

      {!verif.ok ? <div className="alerte">À corriger : {verif.erreurs.slice(0, 2).join(" · ")}</div> : null}
      {message ? <div className="toast">{message}</div> : null}

      <div className="transport">
        <span className="temps">
          <b>{horloge(temps)}</b> / {horloge(total)}
        </span>
        <div className="transport-centre">
          <button className="icone-seule" onClick={annuler} disabled={!passe.current.length} aria-label="Annuler">
            <Icone nom="annuler" />
          </button>
          <button className="lecture" onClick={() => lecteur.current?.toggle()} aria-label={enLecture ? "Pause" : "Lecture"}>
            <Icone nom={enLecture ? "pause" : "lecture"} taille={22} />
          </button>
          <button className="icone-seule" onClick={retablir} disabled={!futur.current.length} aria-label="Rétablir">
            <Icone nom="retablir" />
          </button>
        </div>
        <button className="icone-seule" onClick={() => lecteur.current?.requestFullscreen()} aria-label="Plein écran">
          <Icone nom="pleinEcran" />
        </button>
      </div>

      <div className="timeline-cadre">
        <section className="timeline" ref={defil} onScroll={surDefilement}>
          <Pistes projet={projet} echelle={echelle} demi={demi} choix={choix} gestes={gestes} />
        </section>
        <div className="tete" style={{ left: demi }} />
      </div>

      <nav className="outils">
        {choix ? (
          <button className="outil retour" onClick={() => setChoix(null)} aria-label="Fermer la sélection">
            <Icone nom="fermer" />
          </button>
        ) : null}
        {outils.map((o) => (
          <button key={o.libelle} className={`outil ${o.danger ? "danger" : ""}`} onClick={o.action}>
            <Icone nom={o.icone} />
            <span>{o.libelle}</span>
          </button>
        ))}
      </nav>

      {feuille ? (
        <FeuilleBas
          titre={
            feuille === "reglages"
              ? planChoisi
                ? nomPlan(planChoisi)
                : calqueChoisi?.type === "son"
                  ? "Son"
                  : "Sous-titre"
              : feuille === "animations"
                ? "Animations"
                : feuille === "troisd"
                  ? "Plan 3D"
                  : feuille === "media"
                  ? "Photo ou vidéo"
                  : feuille === "son"
                    ? "Son ou musique"
                    : feuille === "format"
                      ? "Format"
                      : "Projet"
          }
          fermer={() => setFeuille(null)}
        >
          {feuille === "reglages" && planChoisi ? (
            <ReglagesPlan plan={planChoisi} format={projet.format} couleurs={projet.couleurs} debutPlan={projet.plans.slice(0, projet.plans.findIndex((x) => x.id === planChoisi.id)).reduce((t, x) => t + x.duree, 0)} sons={projet.calques.filter((calque): calque is Extract<typeof calque, { type: "son" }> => calque.type === "son")} memoriser={memoriser} modifier={(f) => modifierPlan(planChoisi.id, f, true)} />
          ) : null}
          {feuille === "reglages" && calqueChoisi ? (
            <ReglagesCalque calque={calqueChoisi} memoriser={memoriser} modifier={(f) => modifierCalque(calqueChoisi.id, f, true)} />
          ) : null}
          {feuille === "animations" ? (
            <div className="grille-animations">
              {NOMS_ANIMATIONS.map((nom) => (
                <button
                  key={nom}
                  className="carte-animation"
                  onClick={() => ajouterPlan({ id: id(), duree: 3, contenu: { type: "animation", animation: nom, reglages: {} } })}
                >
                  <MiniApercu projet={valide} plan={{ id: nom, duree: 3, contenu: { type: "animation", animation: nom, reglages: {} }, imagesCles: [], transition: { type: "coupe", duree: 0.4 }, flouMouvement: false }} />
                  <strong>{ANIMATIONS[nom].libelle}</strong>
                </button>
              ))}
            </div>
          ) : null}
          {feuille === "troisd" ? (
            <>
              <p className="discret">
                Choisis une forme : elle tourne dans la lumière avec son ombre, aux couleurs de ton projet.
                Ensuite, touche le plan puis Modifier pour le texte, la couleur, la taille et la vitesse.
              </p>
              <div className="grille-animations">
                {FORMES_3D.map((forme) => (
                  <button
                    key={forme}
                    className="carte-animation"
                    onClick={() =>
                      ajouterPlan({
                        id: id(),
                        duree: 3,
                        contenu: {
                          type: "3d",
                          forme,
                          texte: "Ton texte",
                          fond: "sombre",
                          taille: 1,
                          vitesseRotation: 0.25,
                          ombre: true,
                        },
                      })
                    }
                  >
                    <span className="apercu-3d" aria-hidden>
                      <Icone nom="cube" taille={34} />
                    </span>
                    <strong>{FORMES_3D_CATALOGUE[forme].nom}</strong>
                    <span className="discret">{FORMES_3D_CATALOGUE[forme].description}</span>
                  </button>
                ))}
              </div>
            </>
          ) : null}
          {feuille === "media" ? (
            <>
              <label>Banque d'images et vidéos libres</label>
              <BanqueMedias ajouter={ajouterMediaBanque} />
              <label>Ton propre fichier</label>
              <AjoutLien
              explication="Ou colle le lien https d'une photo ou d'une vidéo MP4."
              choixType
              accepter="video/mp4,video/quicktime,video/webm,image/jpeg,image/png,image/webp"
              ajouterFichier={(src, type, d) =>
                ajouterPlan({
                  id: id(),
                  duree: type === "video" && d ? Math.max(0.5, Math.min(60, arrondi(d))) : 3,
                  contenu:
                    type === "image"
                      ? { type: "image", src, noirEtBlanc: false, zoom: true }
                      : { type: "video", src, vitesse: 1, debutSource: 0, volume: 1, noirEtBlanc: false, zoom: false },
                })
              }
              ajouter={(src, type) =>
                ajouterPlan({
                  id: id(),
                  duree: 3,
                  contenu:
                    type === "image"
                      ? { type: "image", src, noirEtBlanc: false, zoom: true }
                      : { type: "video", src, vitesse: 1, debutSource: 0, volume: 1, noirEtBlanc: false, zoom: false },
                })
              }
              />
            </>
          ) : null}
          {feuille === "son" ? (
            <>
              <VoixOff ajouter={ajouterVoixOff} />
              <label>Banque de sons gratuite</label>
              <BanqueSons ajouter={ajouterSonBanque} />
              <label>Ton propre son ou ta musique</label>
              <AjoutLien
                explication="Ou colle le lien https d'un son ou d'une musique (MP3 ou M4A). Il commence à la tête de lecture."
                accepter="audio/mpeg,audio/mp4,audio/aac,audio/x-m4a,audio/wav"
                ajouterFichier={(src, _type, d) => ajouterSon(src, d)}
                ajouter={(src) => ajouterSon(src, null)}
              />
            </>
          ) : null}
          {feuille === "format" ? (
            <ChangementFormat projet={projet} changer={changer} ouvrirProjet={ouvrirProjet} />
          ) : null}
          {feuille === "projet" ? (
            <div className="menu-projet">
              {verif.ok ? <Controle projet={verif.projet} /> : null}
              <Clips
                projet={projet}
                ouvrirProjet={ouvrirProjet}
                voir={(instant) => {
                  setFeuille(null);
                  aller(instant);
                }}
              />
              <ChangementFormat projet={projet} changer={changer} ouvrirProjet={ouvrirProjet} />
              <CoupesAuto projet={projet} changer={changer} />
              <SousTitresAuto projet={projet} changer={changer} />
              {verif.ok ? <ExportDirect projet={verif.projet} verifOk={verif.ok} /> : null}
              <details className="export-manuel">
                <summary>Ou exporter à la main sur GitHub</summary>
                <ol className="etapes-export">
                  <li>Touche « Copier le projet ».</li>
                  <li>
                    Ouvre{" "}
                    <a href={LIEN_RENDU} target="_blank" rel="noreferrer">
                      Rendu d'un projet
                    </a>{" "}
                    sur GitHub, puis « Run workflow ».
                  </li>
                  <li>Colle le projet dans le champ « projet » et lance. Le MP4 arrive dans les releases.</li>
                </ol>
                <button className="large" onClick={copierProjet} disabled={!verif.ok}>
                  <Icone nom="dupliquer" taille={18} /> Copier le projet
                </button>
              </details>
              <p className="discret">Ton projet est gardé sur ce téléphone et enregistré à chaque changement. La flèche en haut à gauche te ramène à tes projets.</p>
              <Appareil />
            </div>
          ) : null}
        </FeuilleBas>
      ) : null}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Pistes de la timeline

type Gestes = React.MutableRefObject<{
  choisir: (c: Choix, t: number) => void;
  commencerGeste: () => void;
  dureePlan: (id: string, d: number) => void;
  calque: (id: string, debut: number, duree: number) => void;
}>;

/** Suit un doigt ou la souris depuis une poignée, en secondes. */
const suivreGlisser = (e: React.PointerEvent, echelle: number, auMouvement: (delta: number) => void) => {
  e.stopPropagation();
  e.preventDefault();
  const x0 = e.clientX;
  const cible = e.currentTarget as HTMLElement;
  cible.setPointerCapture(e.pointerId);
  const bouge = (ev: PointerEvent) => auMouvement((ev.clientX - x0) / echelle);
  const fin = () => {
    cible.removeEventListener("pointermove", bouge);
    cible.removeEventListener("pointerup", fin);
    cible.removeEventListener("pointercancel", fin);
  };
  cible.addEventListener("pointermove", bouge);
  cible.addEventListener("pointerup", fin);
  cible.addEventListener("pointercancel", fin);
};

const Pistes = memo(function Pistes({
  projet,
  echelle,
  demi,
  choix,
  gestes,
}: {
  projet: Projet;
  echelle: number;
  demi: number;
  choix: Choix;
  gestes: Gestes;
}) {
  const debuts = debutsPlans(projet.plans);
  const total = Math.max(dureeTotale(projet), 1);
  const largeur = total * echelle;
  const pas = echelle < 22 ? 10 : echelle < 45 ? 5 : echelle < 90 ? 2 : 1;
  const graduations = Array.from({ length: Math.floor(total / pas) + 1 }, (_, i) => i * pas);
  const sousTitres = projet.calques.filter((c) => c.type === "sous-titre");
  const sons = projet.calques.filter((c) => c.type === "son");

  const blocCalque = (c: Calque) => {
    const choisi = choix?.id === c.id;
    return (
      <div
        key={c.id}
        className={`bloc ${c.type} ${choisi ? "choisi" : ""}`}
        style={{ left: c.debut * echelle, width: Math.max(14, c.duree * echelle) }}
        onClick={(e) => {
          e.stopPropagation();
          gestes.current.choisir({ type: "calque", id: c.id }, c.debut);
        }}
        onPointerDown={
          choisi
            ? (e) => {
                gestes.current.commencerGeste();
                const debut0 = c.debut;
                suivreGlisser(e, echelle, (d) => gestes.current.calque(c.id, Math.max(0, arrondi(debut0 + d)), c.duree));
              }
            : undefined
        }
      >
        {c.type === "sous-titre" ? (
          <span className="bloc-texte">{c.texte}</span>
        ) : (
          <span className="onde" aria-hidden>
            {Array.from({ length: Math.max(4, Math.floor((c.duree * echelle) / 5)) }, (_, i) => (
              <i key={i} style={{ height: `${30 + ((i * 37) % 60)}%` }} />
            ))}
          </span>
        )}
        {choisi ? (
          <span
            className="poignee droite"
            onPointerDown={(e) => {
              gestes.current.commencerGeste();
              const duree0 = c.duree;
              suivreGlisser(e, echelle, (d) => gestes.current.calque(c.id, c.debut, Math.max(0.2, arrondi(duree0 + d))));
            }}
          />
        ) : null}
      </div>
    );
  };

  return (
    <div className="pistes" style={{ width: largeur + demi * 2, paddingLeft: demi, paddingRight: demi }}>
      {(projet.reperes ?? []).map((t, i) => (
        <span key={i} className="repere-tempo" style={{ left: demi + t * echelle }} aria-hidden />
      ))}
      <div className="regle" style={{ width: largeur }}>
        {graduations.map((s) => (
          <span key={s} style={{ left: s * echelle }}>
            {s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`}
          </span>
        ))}
      </div>

      <div className="piste piste-sous-titres" style={{ width: largeur }}>
        {sousTitres.map(blocCalque)}
      </div>

      <div className="piste piste-plans" style={{ width: largeur }}>
        {projet.plans.map((p, i) => {
          const choisi = choix?.id === p.id;
          const w = p.duree * echelle;
          return (
            <div
              key={p.id}
              className={`clip ${p.contenu.type === "3d" ? "troisd" : p.contenu.type} ${choisi ? "choisi" : ""}`}
              style={{ left: debuts[i] * echelle, width: w }}
              onClick={(e) => {
                e.stopPropagation();
                gestes.current.choisir({ type: "plan", id: p.id }, debuts[i]);
              }}
            >
              <div className="clip-images">
                {Array.from({ length: Math.max(1, Math.min(5, Math.ceil(w / 46))) }, (_, k) => (
                  <MiniApercu key={k} projet={projet} plan={p} instant={k === 0 ? 0.6 : 0.2 + (k / 5) * 0.8} />
                ))}
              </div>
              <span className="clip-nom">
                {nomPlan(p)} · {p.duree}s
              </span>
              {choisi ? (
                <span
                  className="poignee droite"
                  onPointerDown={(e) => {
                    gestes.current.commencerGeste();
                    const duree0 = p.duree;
                    suivreGlisser(e, echelle, (d) => gestes.current.dureePlan(p.id, Math.max(0.2, arrondi(duree0 + d))));
                  }}
                />
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="piste piste-sons" style={{ width: largeur }}>
        {sons.map(blocCalque)}
      </div>
    </div>
  );
});

/** Petite image d'un plan, dessinée par Remotion comme dans la vidéo finale. */
const MiniApercu = memo(function MiniApercu({ projet, plan, instant = 0.6 }: { projet: Projet; plan: Plan; instant?: number }) {
  const { width, height } = dimensions(projet.format);
  // Étape 13 : pas de vraie scène 3D dans les vignettes de la timeline. Il y
  // en a jusqu'à 5 par plan, et chaque scène ouvre un contexte WebGL : le
  // téléphone saturerait. Une vignette simple aux couleurs du projet suffit,
  // le grand aperçu montre la vraie 3D.
  if (plan.contenu.type === "3d") {
    return (
      <div
        className="mini-3d"
        style={{
          height: "100%",
          aspectRatio: `${width} / ${height}`,
          backgroundColor: projet.couleurs[plan.contenu.fond],
          color: plan.contenu.fond === "clair" ? projet.couleurs.sombre : projet.couleurs.clair,
        }}
      >
        <Icone nom="cube" taille={18} />
      </div>
    );
  }
  const images = Math.max(1, Math.round(plan.duree * FPS));
  const seul = useMemo<Projet>(() => ({ ...projet, plans: [plan], calques: [] }), [projet, plan]);
  return (
    <Thumbnail
      component={Montage}
      inputProps={{ projet: seul }}
      compositionWidth={width}
      compositionHeight={height}
      durationInFrames={images}
      frameToDisplay={Math.min(images - 1, Math.round(images * instant))}
      fps={FPS}
      style={{ height: "100%", aspectRatio: `${width} / ${height}` }}
    />
  );
});

// ---------------------------------------------------------------------------
// Feuilles et réglages

const FeuilleBas: React.FC<{ titre: string; fermer: () => void; children: React.ReactNode }> = ({ titre, fermer, children }) => (
  <div className="voile" onClick={fermer}>
    <div className="feuille" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={titre}>
      <div className="feuille-tete">
        <span className="poignee-feuille" />
        <h2>{titre}</h2>
        <button className="icone-seule" onClick={fermer} aria-label="Fermer">
          <Icone nom="fermer" />
        </button>
      </div>
      <div className="feuille-corps">{children}</div>
    </div>
  </div>
);

const AjoutLien: React.FC<{
  explication: string;
  choixType?: boolean;
  accepter?: string;
  ajouterFichier?: (src: string, type: "image" | "video", duree: number | null) => void;
  ajouter: (src: string, type: "image" | "video") => void;
}> = ({ explication, choixType, accepter, ajouterFichier, ajouter }) => {
  const [src, setSrc] = useState("");
  const [type, setType] = useState<"image" | "video">("video");
  const [avance, setAvance] = useState<number | null>(null);
  const [etape, setEtape] = useState<"compression" | "envoi">("envoi");
  const [erreur, setErreur] = useState("");
  const valide = /^https:\/\/\S+$/.test(src.trim());

  const choisirFichier = () => {
    const entree = document.createElement("input");
    entree.type = "file";
    if (accepter) entree.accept = accepter;
    entree.onchange = async () => {
      const choisi = entree.files?.[0];
      if (!choisi || !ajouterFichier) return;
      setErreur("");
      if (choisi.size > 50 * 1024 * 1024 && !doitCompresser(choisi)) {
        setErreur(`Ce fichier fait ${Math.round(choisi.size / 1048576)} Mo, et la limite est de 50 Mo.`);
        return;
      }
      try {
        setAvance(0);
        const duree = await dureeMedia(choisi);
        let f = choisi;
        if (doitCompresser(choisi)) {
          setEtape("compression");
          f = await compresserVideo(choisi, setAvance);
          setAvance(0);
        }
        setEtape("envoi");
        const url = await envoyerFichier(f, setAvance);
        ajouterFichier(url, f.type.startsWith("image") ? "image" : "video", duree);
      } catch (e) {
        const code = (e as { code?: string }).code;
        setErreur(
          code === "deja_appaire" || code === "appareil_inconnu"
            ? "Un autre appareil est déjà relié à ton espace. Sur cet appareil-là, ouvre Projet, copie le code de l'appareil, puis colle-le ici dans Projet."
            : (e as Error).message,
        );
      } finally {
        setAvance(null);
      }
    };
    entree.click();
  };

  return (
    <>
      {ajouterFichier ? (
        <>
          <button className="principal large" onClick={choisirFichier} disabled={avance !== null}>
            <Icone nom="exporter" taille={18} />
            {avance === null
              ? "Depuis ton téléphone"
              : `${etape === "compression" ? "Compression" : "Envoi"}… ${Math.round(avance * 100)} %`}
          </button>
          {avance !== null ? (
            <div className="barre-envoi">
              <i style={{ width: `${Math.round(avance * 100)}%` }} />
            </div>
          ) : null}
          {erreur ? <p className="erreur-envoi">{erreur}</p> : null}
          <p className="discret">
            Une vidéo de plus de 50 Mo est compressée sur ton téléphone avant l'envoi, en gardant le 1080p. Garde l'écran allumé
            pendant ce temps. Ton espace privé fait 300 Mo.
          </p>
        </>
      ) : null}
      {choixType ? (
        <div className="segment">
          <button className={type === "video" ? "actif" : ""} onClick={() => setType("video")}>
            Vidéo
          </button>
          <button className={type === "image" ? "actif" : ""} onClick={() => setType("image")}>
            Photo
          </button>
        </div>
      ) : null}
      <label>Lien</label>
      <input value={src} onChange={(e) => setSrc(e.target.value)} placeholder="https://…" inputMode="url" />
      <p className="discret">{explication}</p>
      <button className="large" disabled={!valide} onClick={() => ajouter(src.trim(), type)}>
        Ajouter le lien
      </button>
    </>
  );
};

const Appareil: React.FC = () => {
  const [relie, setRelie] = useState(estAppaire());
  const [code, setCode] = useState("");
  const [info, setInfo] = useState("");
  return (
    <div className="appareil">
      <label>Cet appareil</label>
      <p className="discret">
        {relie
          ? "Relié à ton espace privé. Pour envoyer aussi depuis un autre appareil, copie ce code et colle-le là-bas."
          : "Pas encore relié. Il se relie tout seul à ton premier envoi, ou avec le code d'un appareil déjà relié."}
      </p>
      <div className="ligne-boutons">
        {relie ? (
          <button
            onClick={async () => {
              await navigator.clipboard.writeText(codeAppareil()).catch(() => undefined);
              setInfo("Code copié. Garde-le pour toi : il ouvre ton espace.");
            }}
          >
            Copier le code
          </button>
        ) : null}
        {relie ? (
          <button
            onClick={async () => {
              if (!window.confirm("Retirer cet appareil de ton espace ? Les fichiers déjà envoyés restent.")) return;
              try {
                await oublierAppareil();
                setRelie(false);
                setInfo("Cet appareil n'est plus relié.");
              } catch (e) {
                setInfo((e as Error).message);
              }
            }}
          >
            Retirer l'appareil
          </button>
        ) : null}
      </div>
      {!relie ? (
        <div className="ligne-boutons" style={{ marginTop: 8 }}>
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code d'un appareil relié" />
          <button
            onClick={async () => {
              try {
                await utiliserCode(code);
                setRelie(true);
                setCode("");
                setInfo("Appareil relié.");
              } catch (e) {
                setInfo((e as Error).message);
              }
            }}
          >
            Relier
          </button>
        </div>
      ) : null}
      {info ? <p className="discret">{info}</p> : null}
    </div>
  );
};

const Pas: React.FC<{ valeur: number; changer: (v: number) => void; memoriser: () => void; pas?: number; min?: number; max?: number }> = ({
  valeur,
  changer,
  memoriser,
  pas = 0.5,
  min = 0,
  max = Infinity,
}) => (
  <div className="pas">
    <button
      onClick={() => {
        memoriser();
        changer(borne(arrondi(valeur - pas), min, max));
      }}
    >
      −
    </button>
    <input
      type="number"
      inputMode="decimal"
      step={pas}
      value={valeur}
      onFocus={memoriser}
      onChange={(e) => {
        const v = Number(e.target.value);
        if (Number.isFinite(v)) changer(borne(v, min, max));
      }}
    />
    <button
      onClick={() => {
        memoriser();
        changer(borne(arrondi(valeur + pas), min, max));
      }}
    >
      +
    </button>
  </div>
);

const NOMS_FONDS_3D: Record<Fond3D, string> = {
  sombre: "Fond sombre",
  clair: "Fond clair",
  accent: "Fond accent",
};

/** Étape 13 : réglages d'un plan 3D. L'aperçu bouge en direct. */
const Reglages3D: React.FC<{
  contenu: Contenu3D;
  memoriser: () => void;
  modifier: (f: (p: Plan) => void) => void;
}> = ({ contenu: c, memoriser, modifier }) => {
  const changer = (patch: Partial<Contenu3D>) =>
    modifier((p) => {
      if (p.contenu.type === "3d") Object.assign(p.contenu, patch);
    });
  return (
    <>
      <label>Forme 3D</label>
      <div className="puces">
        {FORMES_3D.map((forme) => (
          <button
            key={forme}
            className={c.forme === forme ? "actif" : ""}
            onClick={() => (memoriser(), changer({ forme: forme as Forme3D }))}
          >
            {FORMES_3D_CATALOGUE[forme].nom}
          </button>
        ))}
      </div>
      <label>Texte sous la forme (vide : pas de texte)</label>
      <input
        value={c.texte}
        maxLength={60}
        onFocus={memoriser}
        onChange={(e) => changer({ texte: e.target.value })}
        placeholder="Ton texte"
      />
      <label>Couleur de la forme</label>
      <div className="puces">
        <button
          className={!c.couleur ? "actif" : ""}
          onClick={() =>
            modifier((p) => {
              if (p.contenu.type === "3d") delete p.contenu.couleur;
            })
          }
        >
          Couleur du projet
        </button>
      </div>
      <label className="choix-couleur">
        Ou une couleur à toi
        <input
          type="color"
          value={c.couleur ?? "#1f3fe0"}
          onFocus={memoriser}
          onChange={(e) => changer({ couleur: e.target.value })}
        />
      </label>
      <label>Fond du plan</label>
      <div className="puces">
        {FONDS_3D.map((fond) => (
          <button
            key={fond}
            className={c.fond === fond ? "actif" : ""}
            onClick={() => (memoriser(), changer({ fond: fond as Fond3D }))}
          >
            {NOMS_FONDS_3D[fond]}
          </button>
        ))}
      </div>
      <Curseur libelle="Taille de la forme" valeur={c.taille} min={0.3} max={2} pas={0.05} memoriser={memoriser} changer={(v) => changer({ taille: v })} />
      <Curseur
        libelle="Vitesse de rotation (tours par seconde)"
        valeur={c.vitesseRotation}
        min={-1}
        max={1}
        pas={0.05}
        memoriser={memoriser}
        changer={(v) => changer({ vitesseRotation: v })}
      />
      <p className="discret">À 0, la forme ne tourne pas. Un nombre négatif tourne dans l'autre sens.</p>
      <label className="coche">
        <input
          type="checkbox"
          checked={c.ombre}
          onChange={(e) => {
            memoriser();
            changer({ ombre: e.target.checked });
          }}
        />
        Ombre portée sous la forme
      </label>
      <label>Modèle 3D à la place de la forme (lien GLB ou GLTF, vide : la forme)</label>
      <input
        value={c.modele ?? ""}
        onFocus={memoriser}
        onChange={(e) =>
          modifier((p) => {
            if (p.contenu.type !== "3d") return;
            const lien = e.target.value.trim();
            if (lien) p.contenu.modele = lien;
            else delete p.contenu.modele;
          })
        }
        placeholder="https://.../modele.glb"
      />
      <p className="discret">
        Le modèle remplace la forme et tourne pareil. Le site qui héberge le fichier doit laisser le
        navigateur le lire, sinon la forme prend le relais dans l'aperçu et le rendu s'arrête avec un message.
      </p>
    </>
  );
};

const ReglagesPlan: React.FC<{ plan: Plan; format: Projet["format"]; couleurs?: Projet["couleurs"]; debutPlan?: number; sons?: Extract<Calque, { type: "son" }>[]; memoriser: () => void; modifier: (f: (p: Plan) => void) => void }> = ({ plan, format, couleurs, debutPlan = 0, sons = [], memoriser, modifier }) => {
  const c = plan.contenu;
  return (
    <>
      <label>Durée (secondes)</label>
      <Pas valeur={plan.duree} min={0.2} memoriser={memoriser} changer={(v) => modifier((p) => void (p.duree = v))} />

      {c.type === "animation" ? (
        <>
          <label>Animation</label>
          <select
            value={c.animation}
            onFocus={memoriser}
            onChange={(e) =>
              modifier((p) => {
                if (p.contenu.type === "animation") p.contenu.animation = e.target.value as NomAnimation;
              })
            }
          >
            {NOMS_ANIMATIONS.map((n) => (
              <option key={n} value={n}>
                {ANIMATIONS[n].libelle}
              </option>
            ))}
          </select>
          {ANIMATIONS[c.animation].champs.map((champ) => (
            <ChampAnimation
              key={champ.cle}
              champ={champ}
              memoriser={memoriser}
              valeur={c.reglages[champ.cle]}
              changer={(v) =>
                modifier((p) => {
                  if (p.contenu.type !== "animation") return;
                  if (v === undefined) delete p.contenu.reglages[champ.cle];
                  else p.contenu.reglages[champ.cle] = v;
                })
              }
            />
          ))}
          <p className="discret">Un champ vide garde le texte d'exemple de l'animation.</p>
        </>
      ) : c.type === "3d" ? (
        <Reglages3D contenu={c} memoriser={memoriser} modifier={modifier} />
      ) : c.type === "scene-libre" ? (
        <ReglagesSceneLibre contenu={c} format={format} dureePlan={plan.duree} debutPlan={debutPlan} sons={sons} memoriser={memoriser} modifier={modifier} />
      ) : (
        <>
          <label>Lien du fichier</label>
          <input
            value={c.src}
            onFocus={memoriser}
            onChange={(e) => modifier((p) => void ((p.contenu.type === "video" || p.contenu.type === "image") && (p.contenu.src = e.target.value)))}
          />
          <label className="coche">
            <input
              type="checkbox"
              checked={c.noirEtBlanc}
              onChange={(e) => {
                memoriser();
                modifier((p) => void ((p.contenu.type === "video" || p.contenu.type === "image") && (p.contenu.noirEtBlanc = e.target.checked)));
              }}
            />
            Noir et blanc
          </label>
          <label className="coche">
            <input
              type="checkbox"
              checked={c.zoom}
              onChange={(e) => {
                memoriser();
                modifier((p) => void ((p.contenu.type === "video" || p.contenu.type === "image") && (p.contenu.zoom = e.target.checked)));
              }}
            />
            Zoom lent
          </label>
          {c.type === "video" ? (
            <div className="ligne-2">
              <div>
                <label>Début dans la vidéo (s)</label>
                <Pas
                  valeur={c.debutSource}
                  memoriser={memoriser}
                  changer={(v) => modifier((p) => void (p.contenu.type === "video" && (p.contenu.debutSource = v)))}
                />
              </div>
              <div>
                <label>Volume</label>
                <Pas
                  valeur={c.volume}
                  pas={0.1}
                  max={2}
                  memoriser={memoriser}
                  changer={(v) => modifier((p) => void (p.contenu.type === "video" && (p.contenu.volume = v)))}
                />
              </div>
            </div>
          ) : null}
        </>
      )}
      <Effets plan={plan} couleurs={couleurs} memoriser={memoriser} modifier={modifier} />
    </>
  );
};

const ChampAnimation: React.FC<{ champ: Champ; valeur: unknown; memoriser: () => void; changer: (v: unknown) => void }> = ({
  champ,
  valeur,
  memoriser,
  changer,
}) => {
  if (champ.type === "nombre") {
    return (
      <>
        <label>{champ.libelle}</label>
        <input
          type="number"
          inputMode="decimal"
          value={typeof valeur === "number" ? valeur : ""}
          onFocus={memoriser}
          onChange={(e) => changer(e.target.value === "" ? undefined : Number(e.target.value))}
        />
      </>
    );
  }
  if (champ.type === "choix") {
    return (
      <>
        <label>{champ.libelle}</label>
        <div className="segment">
          {champ.options?.map((o) => (
            <button
              key={o}
              className={(typeof valeur === "string" ? valeur : champ.options?.[0]) === o ? "actif" : ""}
              onClick={() => {
                memoriser();
                changer(o);
              }}
            >
              {o}
            </button>
          ))}
        </div>
      </>
    );
  }
  if (champ.type === "liste") {
    return (
      <>
        <label>{champ.libelle} (un par ligne)</label>
        <textarea
          value={Array.isArray(valeur) ? (valeur as string[]).join("\n") : ""}
          onFocus={memoriser}
          onChange={(e) => {
            const l = e.target.value.split("\n");
            changer(l.some((x) => x.trim()) ? l : undefined);
          }}
        />
      </>
    );
  }
  const long = champ.cle === "texte";
  return (
    <>
      <label>{champ.libelle}</label>
      {long ? (
        <textarea value={typeof valeur === "string" ? valeur : ""} onFocus={memoriser} onChange={(e) => changer(e.target.value || undefined)} />
      ) : (
        <input value={typeof valeur === "string" ? valeur : ""} onFocus={memoriser} onChange={(e) => changer(e.target.value || undefined)} />
      )}
    </>
  );
};

const ReglagesCalque: React.FC<{ calque: Calque; memoriser: () => void; modifier: (f: (c: Calque) => void) => void }> = ({
  calque,
  memoriser,
  modifier,
}) => (
  <>
    {calque.type === "sous-titre" ? (
      <>
        <label>Texte</label>
        <textarea
          value={calque.texte}
          maxLength={120}
          onFocus={memoriser}
          onChange={(e) => modifier((c) => void (c.type === "sous-titre" && (c.texte = e.target.value)))}
        />
      </>
    ) : (
      <>
        {calque.nom ? (
          <p className="discret">
            {calque.nom}
            {calque.auteur ? `, par ${calque.auteur}` : ""}
            {calque.licence ? `, licence ${calque.licence.toUpperCase()}` : ""}
            {calque.pageSource ? (
              <>
                {" · "}
                <a href={calque.pageSource} target="_blank" rel="noreferrer">
                  page d'origine
                </a>
              </>
            ) : null}
          </p>
        ) : null}
        {calque.texteVoix ? (
          <>
            <label>Texte de la voix off</label>
            <p className="discret">{calque.texteVoix}</p>
          </>
        ) : null}
        <label>Lien du son</label>
        <input value={calque.src} onFocus={memoriser} onChange={(e) => modifier((c) => void (c.type === "son" && (c.src = e.target.value)))} />
        <div className="ligne-2">
          <div>
            <label>Volume</label>
            <Pas valeur={calque.volume} pas={0.1} max={2} memoriser={memoriser} changer={(v) => modifier((c) => void (c.type === "son" && (c.volume = v)))} />
          </div>
          <div>
            <label>Fondu (s)</label>
            <Pas valeur={calque.fondu} max={10} memoriser={memoriser} changer={(v) => modifier((c) => void (c.type === "son" && (c.fondu = v)))} />
          </div>
        </div>
      </>
    )}
    <div className="ligne-2">
      <div>
        <label>Début (s)</label>
        <Pas valeur={calque.debut} pas={0.1} memoriser={memoriser} changer={(v) => modifier((c) => void (c.debut = v))} />
      </div>
      <div>
        <label>Durée (s)</label>
        <Pas valeur={calque.duree} pas={0.1} min={0.1} memoriser={memoriser} changer={(v) => modifier((c) => void (c.duree = v))} />
      </div>
    </div>
    <p className="discret">Astuce : sur la timeline, fais glisser l'élément choisi pour le déplacer, et son bord droit pour changer sa durée.</p>
  </>
);
