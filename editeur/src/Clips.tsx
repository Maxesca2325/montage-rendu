// Étape 11 dans l'éditeur : d'une vidéo longue vers des clips courts, et
// changement de format en gardant le sujet au centre.
//
// Tout se fait sur le téléphone. Chaque clip choisi devient un nouveau projet
// séparé, gardé comme les autres, qui pointe vers le même fichier vidéo avec
// debutSource et la durée du segment. Le projet d'origine ne bouge pas et rien
// n'est supprimé. Le rendu MP4 reste par l'export existant.
// Les durées proposées sont des choix techniques modifiables, pas des règles.
import { useMemo, useState } from "react";
import { detecterTemps, segmentsSansSilences } from "../../src/analyseSon";
import {
  candidatsDepuisPartiesParlees,
  candidatsDepuisSousTitres,
  candidatsDepuisTemps,
  changerFormatProjet,
  debutsDesPlans,
  planVideoChoisi,
  projetClip,
  type CandidatClip,
} from "../../src/clips";
import { FONDS_RECADRAGE, type FondRecadrage, type Projet } from "../../src/projet";
import { decoderSon } from "./CoupesAuto";
import { importerProjet } from "./projets";

const arrondi1 = (n: number) => Math.round(n * 10) / 10;
const horloge = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

const NOMS_FONDS: Record<FondRecadrage, string> = {
  plein: "Plein cadre recadré",
  flou: "Fond flouté, image entière",
  couleur: "Couleur du projet, image entière",
};

type Ligne = CandidatClip & { choisi: boolean };

export const Clips: React.FC<{
  projet: Projet;
  ouvrirProjet: (id: string) => void;
  voir: (instantProjet: number) => void;
}> = ({ projet, ouvrirProjet, voir }) => {
  const plansVideo = useMemo(
    () =>
      projet.plans
        .map((plan, index) => ({ plan, index }))
        .filter(({ plan }) => plan.contenu.type === "video"),
    [projet],
  );
  const [planId, setPlanId] = useState("");
  const choix = planVideoChoisi(projet, planId || undefined) ?? (plansVideo[0] ? { plan: plansVideo[0].plan, index: plansVideo[0].index } : null);
  const plan = choix?.plan;
  const debutPlan = choix ? debutsDesPlans(projet)[choix.index] : 0;

  const [dureeMax, setDureeMax] = useState(60);
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [manuelDebut, setManuelDebut] = useState(0);
  const [manuelFin, setManuelFin] = useState(30);
  const [formatClip, setFormatClip] = useState<Projet["format"]>(projet.format === "16:9" ? "9:16" : "16:9");
  const [fond, setFond] = useState<FondRecadrage>("flou");
  const [etat, setEtat] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [crees, setCrees] = useState<{ id: string; titre: string }[]>([]);

  if (!plan || plan.contenu.type !== "video") {
    return (
      <section className="controle">
        <strong>Clips depuis une vidéo longue</strong>
        <p className="discret">
          Ajoute d'abord une vidéo longue à ce projet, ou pars d'une vidéo de ton espace depuis l'accueil, puis reviens ici pour en faire des clips courts.
        </p>
      </section>
    );
  }
  const contenu = plan.contenu;
  const dureePlan = plan.duree;
  const sousTitresDuPlan = projet.calques.filter(
    (c) => c.type === "sous-titre" && c.debut + c.duree > debutPlan && c.debut < debutPlan + dureePlan,
  );

  /** Propose des segments : voix sans longs silences, temps forts, sous-titres. */
  const proposer = async () => {
    setOccupe(true);
    setEtat("Analyse sur ton téléphone…");
    try {
      const trouves: CandidatClip[] = [];
      // Sous-titres déjà présents : aucun décodage nécessaire.
      if (sousTitresDuPlan.length) {
        trouves.push(
          ...candidatsDepuisSousTitres(
            sousTitresDuPlan.map((c) => ({ debut: Math.max(0, c.debut - debutPlan), duree: c.duree })),
            { dureeMax },
          ),
        );
      }
      // Son du plan : silences et temps forts, comme à l'étape 8.
      try {
        const { echantillons, frequence } = await decoderSon(contenu.src);
        const debutEch = Math.max(0, Math.floor(contenu.debutSource * frequence));
        const finEch = Math.min(
          echantillons.length,
          Math.ceil((contenu.debutSource + dureePlan * contenu.vitesse) * frequence),
        );
        const partie = echantillons.subarray(debutEch, Math.max(debutEch, finEch));
        const { gardes } = segmentsSansSilences(partie, frequence, {});
        trouves.push(
          ...candidatsDepuisPartiesParlees(
            gardes.map((g) => ({ debut: g.debut / contenu.vitesse, fin: g.fin / contenu.vitesse })),
            { dureeMax },
          ),
        );
        const temps = detecterTemps(partie, frequence, {}).map((t) => t / contenu.vitesse);
        trouves.push(...candidatsDepuisTemps(temps, dureePlan, { dureeCible: Math.min(30, dureeMax) }));
      } catch {
        if (!trouves.length) {
          setEtat("Le son de cette vidéo n'a pas pu être lu sur ce téléphone. Tu peux quand même choisir un segment à la main ci-dessous.");
          return;
        }
      }
      // Sans doublons presque identiques, triés par début.
      const uniques: CandidatClip[] = [];
      for (const c of trouves.sort((a, b) => a.debut - b.debut || a.fin - b.fin)) {
        if (c.fin - c.debut < 0.5) continue;
        if (uniques.some((u) => Math.abs(u.debut - c.debut) < 0.5 && Math.abs(u.fin - c.fin) < 0.5)) continue;
        uniques.push({ debut: arrondi1(c.debut), fin: arrondi1(Math.min(c.fin, dureePlan)), raison: c.raison });
      }
      setLignes(uniques.slice(0, 60).map((c) => ({ ...c, choisi: true })));
      setEtat(
        uniques.length
          ? `${uniques.length} segment${uniques.length > 1 ? "s" : ""} proposé${uniques.length > 1 ? "s" : ""}. Décoche, ajuste le début et la fin, puis crée les clips.`
          : "Aucun segment proposé avec ces réglages. Choisis un segment à la main ci-dessous.",
      );
    } finally {
      setOccupe(false);
    }
  };

  const ajouterManuel = () => {
    const debut = Math.max(0, Math.min(manuelDebut, dureePlan));
    const fin = Math.max(0, Math.min(manuelFin, dureePlan));
    if (fin - debut < 0.5) {
      setEtat("Ce segment est trop court : choisis au moins 0,5 seconde entre le début et la fin.");
      return;
    }
    setLignes((l) => [...l, { debut: arrondi1(debut), fin: arrondi1(fin), raison: "Choisi à la main", choisi: true }]);
    setEtat("");
  };

  const creerClips = () => {
    const choisis = lignes.filter((l) => l.choisi && l.fin - l.debut >= 0.5);
    if (!choisis.length) {
      setEtat("Coche au moins un segment pour créer un clip.");
      return;
    }
    const nouveaux = choisis.map((segment, i) => {
      const clip = projetClip(projet, plan.id, segment, {
        format: formatClip,
        fond,
        titre: `${projet.titre} clip ${i + 1}`,
      });
      return { id: importerProjet(clip), titre: clip.titre };
    });
    setCrees(nouveaux);
    setEtat(
      `${nouveaux.length} clip${nouveaux.length > 1 ? "s créés" : " créé"} en ${formatClip}, dans tes projets. Le projet d'origine n'a pas bougé. Les sous-titres du segment sont repris et recalés quand ils existent.`,
    );
  };

  const majLigne = (i: number, patch: Partial<Ligne>) =>
    setLignes((l) => l.map((ligne, j) => (j === i ? { ...ligne, ...patch } : ligne)));

  return (
    <section className="controle">
      <strong>Clips depuis une vidéo longue</strong>
      <p className="discret">
        Chaque clip devient un nouveau projet séparé, gardé sur ton téléphone. Rien n'est supprimé et la vidéo d'origine reste entière.
      </p>

      {plansVideo.length > 1 ? (
        <>
          <label>Vidéo longue</label>
          <select
            value={plan.id}
            onChange={(e) => {
              setPlanId(e.target.value);
              setLignes([]);
              setCrees([]);
            }}
          >
            {plansVideo.map(({ plan: p, index }) => (
              <option key={p.id} value={p.id}>
                Vidéo du plan {index + 1} ({horloge(p.duree)})
              </option>
            ))}
          </select>
        </>
      ) : (
        <p className="discret">Vidéo choisie : le plan {(choix?.index ?? 0) + 1}, {horloge(dureePlan)}.</p>
      )}

      <label className="curseur-ligne">
        <span>
          Durée maximale d'un clip : <b>{dureeMax} s</b> (choix technique, à ajuster)
        </span>
        <input type="range" min={10} max={180} step={5} value={dureeMax} onChange={(e) => setDureeMax(Number(e.target.value))} />
      </label>
      <button className="principal large" onClick={proposer} disabled={occupe}>
        Proposer des clips
      </button>
      <p className="discret">
        Propositions depuis la voix sans les longs silences et les temps forts de la musique, analysés sur ton téléphone
        {sousTitresDuPlan.length ? ", et depuis les sous-titres déjà présents" : ""}.
      </p>

      <label className="curseur-ligne">
        <span>
          Segment à la main, début : <b>{horloge(manuelDebut)}</b>
        </span>
        <input
          type="range"
          min={0}
          max={Math.max(0.5, dureePlan)}
          step={0.1}
          value={Math.min(manuelDebut, dureePlan)}
          onChange={(e) => setManuelDebut(Number(e.target.value))}
        />
      </label>
      <label className="curseur-ligne">
        <span>
          Segment à la main, fin : <b>{horloge(manuelFin)}</b> · durée du clip :{" "}
          <b>{Math.max(0, arrondi1(manuelFin - manuelDebut)).toLocaleString("fr-FR")} s</b>
        </span>
        <input
          type="range"
          min={0}
          max={Math.max(0.5, dureePlan)}
          step={0.1}
          value={Math.min(manuelFin, dureePlan)}
          onChange={(e) => setManuelFin(Number(e.target.value))}
        />
      </label>
      <div className="ligne-2">
        <label>
          Début (s)
          <input type="number" min={0} step={0.1} value={manuelDebut} onChange={(e) => setManuelDebut(Number(e.target.value))} />
        </label>
        <label>
          Fin (s)
          <input type="number" min={0} step={0.1} value={manuelFin} onChange={(e) => setManuelFin(Number(e.target.value))} />
        </label>
      </div>
      <button className="large" style={{ marginTop: 8 }} onClick={ajouterManuel} disabled={occupe}>
        Ajouter ce segment
      </button>

      {lignes.length ? (
        <div className="liste-clips">
          {lignes.map((ligne, i) => (
            <div className="clip-candidat" key={`${ligne.debut}-${ligne.fin}-${i}`}>
              <label className="coche">
                <input type="checkbox" checked={ligne.choisi} onChange={(e) => majLigne(i, { choisi: e.target.checked })} />
                <span>
                  {horloge(ligne.debut)} à {horloge(ligne.fin)} · {arrondi1(ligne.fin - ligne.debut).toLocaleString("fr-FR")} s
                  <span className="discret"> · {ligne.raison}</span>
                </span>
              </label>
              <div className="ligne-2">
                <label>
                  Début (s)
                  <input type="number" min={0} step={0.1} value={ligne.debut} onChange={(e) => majLigne(i, { debut: Number(e.target.value) })} />
                </label>
                <label>
                  Fin (s)
                  <input type="number" min={0} step={0.1} value={ligne.fin} onChange={(e) => majLigne(i, { fin: Number(e.target.value) })} />
                </label>
              </div>
              <button className="discret" onClick={() => voir(debutPlan + Math.max(0, ligne.debut))}>
                Voir ce moment dans l'aperçu
              </button>
            </div>
          ))}
        </div>
      ) : null}

      <label style={{ marginTop: 14 }}>Format des clips</label>
      <div className="puces">
        {(["9:16", "16:9"] as const).map((f) => (
          <button key={f} className={formatClip === f ? "actif" : ""} onClick={() => setFormatClip(f)}>
            {f}
            {f === projet.format ? " (comme ce projet)" : ""}
          </button>
        ))}
      </div>
      {formatClip !== projet.format ? (
        <>
          <label style={{ marginTop: 10 }}>Fond quand le format change</label>
          <div className="puces">
            {FONDS_RECADRAGE.map((f) => (
              <button key={f} className={fond === f ? "actif" : ""} onClick={() => setFond(f)}>
                {NOMS_FONDS[f]}
              </button>
            ))}
          </div>
          <p className="discret">La niche, le style et les couleurs de ce projet sont repris dans chaque clip. La position du sujet se règle ensuite dans Modifier, Recadrage et fond.</p>
        </>
      ) : null}

      <button className="principal large" style={{ marginTop: 12 }} onClick={creerClips} disabled={occupe || !lignes.some((l) => l.choisi)}>
        Créer les clips cochés
      </button>
      {crees.length ? (
        <button className="large" style={{ marginTop: 8 }} onClick={() => ouvrirProjet(crees[0].id)}>
          Ouvrir {crees[0].titre}
        </button>
      ) : null}
      {etat ? <p className="discret">{etat}</p> : null}
    </section>
  );
};

/** Changement de format : copie conseillée, ou en place avec Annuler possible. */
export const ChangementFormat: React.FC<{
  projet: Projet;
  changer: (f: (p: Projet) => Projet) => void;
  ouvrirProjet: (id: string) => void;
}> = ({ projet, changer, ouvrirProjet }) => {
  const autre: Projet["format"] = projet.format === "9:16" ? "16:9" : "9:16";
  const [fond, setFond] = useState<FondRecadrage>("flou");
  const [etat, setEtat] = useState("");
  return (
    <section className="controle">
      <strong>Changer de format</strong>
      <p className="discret">
        Ce projet est en {projet.format}. Le passer en {autre} garde le sujet au centre. Les vidéos et photos sans réglage reçoivent le fond choisi
        ci-dessous, les animations et les sous-titres s'adaptent au format. La position du sujet se règle plan par plan dans Modifier, Recadrage et fond.
      </p>
      <label>Fond des vidéos et photos</label>
      <div className="puces">
        {FONDS_RECADRAGE.map((f) => (
          <button key={f} className={fond === f ? "actif" : ""} onClick={() => setFond(f)}>
            {NOMS_FONDS[f]}
          </button>
        ))}
      </div>
      <button
        className="principal large"
        style={{ marginTop: 12 }}
        onClick={() => {
          const copie = changerFormatProjet(projet, autre, fond);
          copie.titre = `${projet.titre} (${autre})`.slice(0, 120);
          ouvrirProjet(importerProjet(copie));
        }}
      >
        Créer une copie en {autre} et l'ouvrir
      </button>
      <button
        className="large"
        style={{ marginTop: 8 }}
        onClick={() => {
          changer((p) => changerFormatProjet(p, autre, fond));
          setEtat(`Projet passé en ${autre} ici même. Le bouton Annuler remet le format ${projet.format}.`);
        }}
      >
        Passer ce projet en {autre} ici
      </button>
      {etat ? <p className="discret">{etat}</p> : null}
    </section>
  );
};
