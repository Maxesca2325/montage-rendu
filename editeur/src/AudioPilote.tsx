import { useState } from "react";
import type {
  AudioPilote,
  CalqueSon,
  ContenuSceneLibre,
  ElementLibre,
  PisteAudio,
  Plan,
  ProprieteAudio,
} from "../../src/projet";
import {
  FORCE_AUDIO_DEFAUT,
  construireNiveauxAudio,
  piloteAudioDefaut,
} from "../../src/audioPilote";
import { decoderSon } from "./CoupesAuto";
import { Curseur } from "./Effets";

// Étape 29 : audio qui pilote l'animation, retouche dans l'éditeur.
// On choisit l'élément, la source son (un calque voix ou musique du
// projet, ou le son de la vidéo de fond), la propriété pilotée, puis on
// touche Analyser le son : le décodage et le calcul des niveaux tournent
// ici, dans le navigateur du téléphone, gratuits et sans compte ni clé,
// comme l'analyse de l'étape 8. La piste de niveaux est gardée dans le
// projet, donc l'aperçu, render_frame et l'export pulsent pareil. Une
// piste désignée par l'IA via MCP arrive ici en etat a-analyser, prête
// à lancer. Si le site du fichier bloque la lecture dans le navigateur,
// le message le dit : importer le son depuis le téléphone, ou fournir
// les niveaux par l'IA.

const NOMS_PROPRIETES: Record<ProprieteAudio, string> = {
  echelle: "Taille",
  echelleY: "Hauteur, barre",
  opacite: "Opacité",
  x: "Gauche droite",
  y: "Haut bas",
};

const BORNES_FORCE: Record<ProprieteAudio, { min: number; max: number; pas: number }> = {
  echelle: { min: 0, max: 2, pas: 0.05 },
  echelleY: { min: 0, max: 2, pas: 0.05 },
  opacite: { min: 0, max: 1, pas: 0.05 },
  x: { min: -50, max: 50, pas: 1 },
  y: { min: -50, max: 50, pas: 1 },
};

// Hauteur seule : éléments en boîte, comme la déformation. Un groupe
// pulse en taille, ses enfants bougent d'un bloc.
const hauteurPossible = (element: ElementLibre) =>
  ["texte", "compteur", "image", "video", "rectangle", "cercle", "forme-extrudee"].includes(element.type);

const trouver = (niveau: ElementLibre[], id: string): ElementLibre | undefined => {
  for (const e of niveau) {
    if (e.id === id) return e;
    const dedans = trouver(e.enfants, id);
    if (dedans) return dedans;
  }
  return undefined;
};

const comptePilotes = (niveau: ElementLibre[], pisteId: string): number =>
  niveau.reduce(
    (total, e) =>
      total + (e.audioPilote?.piste === pisteId ? 1 : 0) + comptePilotes(e.enfants, pisteId),
    0,
  );

type SourceChoisie =
  | { genre: "calque"; calque: CalqueSon }
  | { genre: "video-fond" };

export const AudioPiloteSection: React.FC<{
  contenu: ContenuSceneLibre;
  element?: ElementLibre;
  dureePlan: number;
  debutPlan: number;
  sons: CalqueSon[];
  memoriser: () => void;
  modifier: (f: (p: Plan) => void) => void;
}> = ({ contenu: c, element, dureePlan, debutPlan, sons, memoriser, modifier }) => {
  const pistes = c.pistesAudio ?? [];
  const pilote = element?.audioPilote;
  const piste = pilote ? pistes.find((pt) => pt.id === pilote.piste) : undefined;

  // Source proposée : celle de la piste actuelle, sinon le premier son
  // du projet, sinon la vidéo de fond.
  const cleDefaut =
    piste?.source === "video-fond"
      ? "video-fond"
      : piste?.calqueId && sons.some((son) => son.id === piste.calqueId)
        ? `calque-${piste.calqueId}`
        : sons.length
          ? `calque-${sons[0].id}`
          : c.videoFond
            ? "video-fond"
            : "";
  const [cleSource, setCleSource] = useState(cleDefaut);
  const [proprieteChoisie, setProprieteChoisie] = useState<ProprieteAudio>(
    pilote?.propriete ?? "echelle",
  );
  const [message, setMessage] = useState("");
  const [enCours, setEnCours] = useState(false);

  if (!element) return null;

  const source: SourceChoisie | undefined =
    cleSource === "video-fond" && c.videoFond
      ? { genre: "video-fond" }
      : cleSource.startsWith("calque-")
        ? (() => {
            const calque = sons.find((son) => son.id === cleSource.slice(7));
            return calque ? { genre: "calque" as const, calque } : undefined;
          })()
        : undefined;

  const estParent = (() => {
    const chercher = (niveau: ElementLibre[]): boolean =>
      niveau.some((e) => e.parent === element.id || chercher(e.enfants));
    return chercher(c.elements);
  })();
  const proprietes = (Object.keys(NOMS_PROPRIETES) as ProprieteAudio[]).filter(
    (propriete) =>
      propriete !== "echelleY" || (hauteurPossible(element) && !estParent),
  );

  const changerPilote = (patch: Partial<AudioPilote>) => {
    if (!pilote) return;
    modifier((p) => {
      if (p.contenu.type !== "scene-libre") return;
      const cible = trouver(p.contenu.elements, element.id);
      if (cible?.audioPilote) Object.assign(cible.audioPilote, patch);
    });
  };

  // Pose ou remplace la piste de cet élément, en etat a-analyser, et le
  // pilotage choisi. Renvoie la piste posée, pour lancer l'analyse.
  const poserPiste = (propriete: ProprieteAudio): PisteAudio | null => {
    if (!source) return null;
    const pisteId = pilote?.piste ?? `audio-${element.id}`.slice(0, 60);
    if (!pilote && pistes.length >= 4 && !pistes.some((pt) => pt.id === pisteId)) {
      setMessage("Quatre pistes audio déjà dans cette scène, plafond technique pour le téléphone. Pilote un élément avec une piste existante, ou retire un pilotage.");
      return null;
    }
    const nouvelle: PisteAudio =
      source.genre === "video-fond"
        ? {
            id: pisteId,
            nom: "Son de la vidéo de fond",
            source: "video-fond",
            etat: "a-analyser",
            src: c.videoFond!.src,
            debutSource: c.videoFond!.debutSource,
            vitesse: c.videoFond!.vitesse,
            decalage: 0,
            pas: 0.05,
            niveaux: [],
          }
        : {
            id: pisteId,
            nom: source.calque.nom ?? "Son du projet",
            source: "calque",
            etat: "a-analyser",
            calqueId: source.calque.id,
            src: source.calque.src,
            debutSource: source.calque.debutSource,
            vitesse: 1,
            decalage: 0,
            pas: 0.05,
            niveaux: [],
          };
    modifier((p) => {
      if (p.contenu.type !== "scene-libre") return;
      const liste = p.contenu.pistesAudio ?? [];
      const index = liste.findIndex((pt) => pt.id === pisteId);
      if (index >= 0) liste[index] = nouvelle;
      else liste.push(nouvelle);
      p.contenu.pistesAudio = liste;
      const cible = trouver(p.contenu.elements, element.id);
      if (cible)
        cible.audioPilote = pilote
          ? { ...pilote, piste: pisteId, propriete }
          : piloteAudioDefaut(pisteId, propriete);
    });
    return nouvelle;
  };

  // Analyse gratuite sur le téléphone : décodage Web Audio, niveaux
  // alignés sur le plan, fondu du calque appliqué, piste gardée prête.
  const analyser = async (pistePosee: PisteAudio) => {
    if (!source) return;
    setEnCours(true);
    setMessage("Analyse du son sur ton téléphone…");
    try {
      const src = source.genre === "video-fond" ? c.videoFond!.src : source.calque.src;
      const { echantillons, frequence } = await decoderSon(src);
      const pas = Math.max(0.05, dureePlan / 3599);
      const sourceAZero =
        source.genre === "video-fond"
          ? c.videoFond!.debutSource
          : source.calque.debutSource + (debutPlan - source.calque.debut);
      const vitesse = source.genre === "video-fond" ? c.videoFond!.vitesse : 1;
      const { niveaux } = construireNiveauxAudio(echantillons, frequence, {
        duree: dureePlan,
        pas,
        sourceAZero,
        vitesse,
      });
      // Le fondu du calque son fait aussi retomber le pulse.
      if (source.genre === "calque" && source.calque.fondu > 0) {
        const calque = source.calque;
        for (let i = 0; i < niveaux.length; i++) {
          const local = debutPlan + i * pas - calque.debut;
          const facteur = Math.min(
            1,
            Math.max(0, local / calque.fondu),
            Math.max(0, (calque.duree - local) / calque.fondu),
          );
          niveaux[i] = Math.round(niveaux[i] * facteur * 1000) / 1000;
        }
      }
      const prete: PisteAudio = { ...pistePosee, etat: "prete", pas, niveaux };
      modifier((p) => {
        if (p.contenu.type !== "scene-libre") return;
        const liste = p.contenu.pistesAudio ?? [];
        const index = liste.findIndex((pt) => pt.id === prete.id);
        if (index >= 0) liste[index] = prete;
        else liste.push(prete);
        p.contenu.pistesAudio = liste;
      });
      const fort = niveaux.filter((n) => n > 0.5).length;
      setMessage(
        fort
          ? `Analyse faite : ${niveaux.length} niveaux gardés dans le projet. Joue l'aperçu, l'élément suit le son. Règle la force si c'est trop ou pas assez.`
          : "Analyse faite, mais le son semble silencieux sur ce plan. Vérifie que la source joue bien pendant ce plan, puis relance.",
      );
    } catch (e) {
      setMessage(
        `${(e as Error).message} La piste reste à analyser : importe le son depuis ton téléphone, ou demande à l'IA de fournir les niveaux.`,
      );
    } finally {
      setEnCours(false);
    }
  };

  const lancer = async () => {
    memoriser();
    const propriete = pilote?.propriete ?? proprieteChoisie;
    const posee = poserPiste(propriete);
    if (posee) await analyser(posee);
  };

  const retirer = () => {
    memoriser();
    modifier((p) => {
      if (p.contenu.type !== "scene-libre") return;
      const cible = trouver(p.contenu.elements, element.id);
      const pisteId = cible?.audioPilote?.piste;
      if (cible) cible.audioPilote = undefined;
      // La piste part seulement si plus aucun élément ne s'en sert.
      if (pisteId && comptePilotes(p.contenu.elements, pisteId) === 0)
        p.contenu.pistesAudio = (p.contenu.pistesAudio ?? []).filter(
          (pt) => pt.id !== pisteId,
        );
    });
    setMessage("");
  };

  // Aperçu de la piste : 60 barres au plus, hauteur selon le niveau.
  const barres = piste?.niveaux.length
    ? Array.from({ length: Math.min(60, piste.niveaux.length) }, (_, i) => {
        const debut = Math.floor((i * piste.niveaux.length) / Math.min(60, piste.niveaux.length));
        const fin = Math.max(
          debut + 1,
          Math.floor(((i + 1) * piste.niveaux.length) / Math.min(60, piste.niveaux.length)),
        );
        return Math.max(...piste.niveaux.slice(debut, fin));
      })
    : [];

  const bornes = pilote ? BORNES_FORCE[pilote.propriete] : BORNES_FORCE.echelle;

  return (
    <>
      <label>Audio qui pilote l'animation</label>
      <p className="discret">
        Le niveau de la voix ou de la musique fait pulser, grandir, s'effacer ou
        bouger cet élément. L'analyse se fait sur ton téléphone, gratuite, et la
        piste de niveaux reste dans le projet : même résultat dans l'aperçu et
        dans l'export.
      </p>
      {!sons.length && !c.videoFond && !pilote ? (
        <p className="discret">
          Ajoute d'abord un son ou une musique au projet, bouton Son, ou une
          vidéo de fond à la scène, puis reviens ici choisir la source.
        </p>
      ) : (
        <>
          <label>Source son</label>
          <select value={cleSource} onChange={(e) => setCleSource(e.target.value)}>
            {sons.map((son, i) => (
              <option key={son.id} value={`calque-${son.id}`}>
                {son.nom ?? `Son ${i + 1}`} (commence à {son.debut.toFixed(1)} s)
              </option>
            ))}
            {c.videoFond ? <option value="video-fond">Son de la vidéo de fond</option> : null}
          </select>
          <label>Ce que le son fait bouger</label>
          <div className="puces">
            {proprietes.map((propriete) => (
              <button
                key={propriete}
                className={(pilote?.propriete ?? proprieteChoisie) === propriete ? "actif" : ""}
                onClick={() => {
                  memoriser();
                  setProprieteChoisie(propriete);
                  if (pilote)
                    changerPilote({ propriete, force: FORCE_AUDIO_DEFAUT[propriete] });
                }}
              >
                {NOMS_PROPRIETES[propriete]}
              </button>
            ))}
          </div>
          {pilote && piste ? (
            <p className="discret">
              {piste.etat === "prete"
                ? `Piste prête : ${piste.niveaux.length} niveaux, un toutes les ${String(piste.pas).replace(".", ",")} s. Si tu déplaces le son, relance l'analyse.`
                : "Piste à analyser : touche le bouton, le calcul tourne sur ton téléphone."}
            </p>
          ) : null}
          {barres.length ? (
            <div
              aria-hidden
              style={{
                display: "flex",
                alignItems: "flex-end",
                gap: 1,
                height: 44,
                margin: "6px 0",
              }}
            >
              {barres.map((niveau, i) => (
                <div
                  key={i}
                  style={{
                    flex: 1,
                    height: `${Math.max(4, niveau * 100)}%`,
                    background: "var(--accent, #1f3fe0)",
                    borderRadius: 1,
                    opacity: 0.35 + niveau * 0.65,
                  }}
                />
              ))}
            </div>
          ) : null}
          <button className="principal large" onClick={lancer} disabled={enCours || !source}>
            {enCours
              ? "Analyse en cours…"
              : pilote
                ? "Relancer l'analyse du son"
                : "Analyser le son et piloter"}
          </button>
          {pilote ? (
            <>
              <Curseur
                libelle={
                  pilote.propriete === "x" || pilote.propriete === "y"
                    ? "Force du mouvement (%)"
                    : "Force du pilotage"
                }
                valeur={pilote.force}
                min={bornes.min}
                max={bornes.max}
                pas={bornes.pas}
                memoriser={memoriser}
                changer={(v) => changerPilote({ force: Math.round(v * 100) / 100 })}
              />
              <Curseur
                libelle="Lissage, douceur (s)"
                valeur={pilote.lissage}
                min={0}
                max={1}
                pas={0.02}
                memoriser={memoriser}
                changer={(v) => changerPilote({ lissage: Math.round(v * 100) / 100 })}
              />
              <Curseur
                libelle="Seuil, silence ignoré"
                valeur={pilote.seuil}
                min={0}
                max={0.9}
                pas={0.02}
                memoriser={memoriser}
                changer={(v) => changerPilote({ seuil: Math.round(v * 100) / 100 })}
              />
              <div className="puces">
                <button
                  className={pilote.inverser ? "actif" : ""}
                  onClick={() => {
                    memoriser();
                    changerPilote({ inverser: !pilote.inverser });
                  }}
                >
                  Inverser, fort égale petit
                </button>
                <button className="danger" onClick={retirer}>
                  Retirer le pilotage audio
                </button>
              </div>
            </>
          ) : null}
          {message ? <p className="discret">{message}</p> : null}
        </>
      )}
    </>
  );
};
