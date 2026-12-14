// Étape 8 : coupes sur la musique et coupe des silences.
//
// Tout se fait sur le téléphone : le fichier est décodé par Web Audio, puis analysé
// par les fonctions pures de src/analyseSon.ts. Rien n'est envoyé sur un serveur,
// donc rien à payer. Les réglages sont des choix techniques modifiables, pas des
// règles : Max les ajuste à l'oreille et peut tout annuler avec le bouton Annuler.
import { useMemo, useState } from "react";
import { alignerCoupes, detecterTemps, segmentsSansSilences } from "../../src/analyseSon";
import type { Calque, Plan, Projet } from "../../src/projet";

const id = () => Math.random().toString(36).slice(2, 9);
const arrondi = (n: number) => Math.round(n * 1000) / 1000;

type Source = {
  cle: string;
  libelle: string;
  src: string;
  /** Moment du fichier source où commence ce qui joue dans le projet. */
  debutSource: number;
  /** Durée jouée dans le projet, en secondes de projet. */
  dureeProjet: number;
  /** Vitesse de lecture (1 pour un son). */
  vitesse: number;
  /** Moment du projet où la source commence. */
  debutProjet: number;
  planId?: string;
  calqueId?: string;
};

/** Décode le son d'un fichier (vidéo ou audio) sur le téléphone. Canal 0 seulement.
 *  Partagé avec les clips de l'étape 11 (editeur/src/Clips.tsx). */
export const decoderSon = async (src: string): Promise<{ echantillons: Float32Array; frequence: number }> => {
  const reponse = await fetch(src);
  if (!reponse.ok) throw new Error("Le fichier n'a pas pu être lu. Vérifie ta connexion.");
  const donnees = await reponse.arrayBuffer();
  const Contexte = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const contexte = new Contexte();
  try {
    const tampon = await contexte.decodeAudioData(donnees);
    return { echantillons: tampon.getChannelData(0), frequence: tampon.sampleRate };
  } catch {
    throw new Error("Le son de ce fichier n'a pas pu être lu sur ce téléphone.");
  } finally {
    void contexte.close();
  }
};

/** La partie du fichier qui joue vraiment dans le projet, en échantillons. */
const extrait = (e: Float32Array, frequence: number, source: Source) => {
  const debut = Math.max(0, Math.floor(source.debutSource * frequence));
  const fin = Math.min(e.length, Math.ceil((source.debutSource + source.dureeProjet * source.vitesse) * frequence));
  return e.subarray(debut, Math.max(debut, fin));
};

export const CoupesAuto: React.FC<{ projet: Projet; changer: (f: (p: Projet) => Projet) => void }> = ({ projet, changer }) => {
  const sources = useMemo<Source[]>(() => {
    const liste: Source[] = [];
    let debut = 0;
    projet.plans.forEach((plan, i) => {
      const c = plan.contenu;
      if (c.type === "video") {
        liste.push({
          cle: `plan-${plan.id}`,
          libelle: `Vidéo du plan ${i + 1}`,
          src: c.src,
          debutSource: c.debutSource,
          dureeProjet: plan.duree,
          vitesse: c.vitesse,
          debutProjet: debut,
          planId: plan.id,
        });
      }
      debut += plan.duree;
    });
    projet.calques.forEach((calque, i) => {
      if (calque.type !== "son") return;
      liste.push({
        cle: `son-${calque.id}`,
        libelle: `Son ${i + 1} (commence à ${calque.debut.toFixed(1)} s)`,
        src: calque.src,
        debutSource: calque.debutSource,
        dureeProjet: calque.duree,
        vitesse: 1,
        debutProjet: calque.debut,
        calqueId: calque.id,
      });
    });
    return liste;
  }, [projet]);

  const [cleMusique, setCleMusique] = useState("");
  const [cleVoix, setCleVoix] = useState("");
  const [sensibilite, setSensibilite] = useState(1.6);
  const [dureeMin, setDureeMin] = useState(0.6);
  const [marge, setMarge] = useState(0.15);
  const [seuil, setSeuil] = useState(8);
  const [etat, setEtat] = useState("");
  const [occupe, setOccupe] = useState(false);

  const sourceMusique = sources.find((s) => s.cle === cleMusique) ?? sources.find((s) => s.calqueId) ?? sources[0];
  const sourceVoix = sources.find((s) => s.cle === cleVoix) ?? sources.find((s) => s.planId) ?? sources[0];

  if (!sources.length) {
    return (
      <section className="controle">
        <strong>Coupes automatiques</strong>
        <p className="discret">Ajoute d'abord une vidéo ou un son, puis reviens ici pour couper sur la musique ou retirer les silences.</p>
      </section>
    );
  }

  /** Analyse la musique, pose les repères sur la timeline et aligne les coupes de plans. */
  const couperSurMusique = async () => {
    if (!sourceMusique) return;
    setOccupe(true);
    setEtat("Analyse de la musique sur ton téléphone…");
    try {
      const { echantillons, frequence } = await decoderSon(sourceMusique.src);
      const partie = extrait(echantillons, frequence, sourceMusique);
      const tempsSource = detecterTemps(partie, frequence, { sensibilite });
      const reperes = tempsSource.map((t) => arrondi(sourceMusique.debutProjet + t / sourceMusique.vitesse));
      if (!reperes.length) {
        setEtat("Aucun temps fort trouvé. Baisse la sensibilité ou choisis une musique plus rythmée.");
        return;
      }
      changer((p) => {
        const durees = alignerCoupes(
          p.plans.map((plan) => plan.duree),
          reperes,
        );
        return {
          ...p,
          reperes,
          plans: p.plans.map((plan, i) => ({ ...plan, duree: durees[i] })),
        };
      });
      setEtat(`${reperes.length} temps forts posés sur la timeline, coupes de plans alignées dessus. Annuler remet tout comme avant.`);
    } catch (e) {
      setEtat((e as Error).message);
    } finally {
      setOccupe(false);
    }
  };

  /** Retire les longs silences de la source choisie, en gardant les parties parlées. */
  const couperSilences = async () => {
    if (!sourceVoix) return;
    setOccupe(true);
    setEtat("Analyse des silences sur ton téléphone…");
    try {
      const { echantillons, frequence } = await decoderSon(sourceVoix.src);
      const partie = extrait(echantillons, frequence, sourceVoix);
      const { gardes, silences } = segmentsSansSilences(partie, frequence, {
        seuilRelatif: seuil / 100,
        dureeMin,
        marge,
      });
      if (!gardes.length) {
        setEtat("Aucune voix trouvée dans cette source. Baisse le seuil de silence et réessaie.");
        return;
      }
      if (!silences.length) {
        setEtat("Aucun long silence trouvé avec ces réglages. Baisse la durée minimale de silence.");
        return;
      }
      const retire = silences.reduce((t, s) => t + (s.fin - s.debut), 0) / sourceVoix.vitesse;

      changer((p) => {
        if (sourceVoix.planId) {
          const i = p.plans.findIndex((plan) => plan.id === sourceVoix.planId);
          const plan = p.plans[i];
          if (!plan || plan.contenu.type !== "video") return p;
          const c = plan.contenu;
          const debutPlan = p.plans.slice(0, i).reduce((t, x) => t + x.duree, 0);
          const finPlan = debutPlan + plan.duree;
          const nouveaux: Plan[] = gardes.map((g, k) => ({
            ...structuredClone(plan),
            id: k === 0 ? plan.id : id(),
            duree: arrondi((g.fin - g.debut) / c.vitesse),
            contenu: { ...c, debutSource: arrondi(c.debutSource + g.debut) },
            imagesCles: k === 0 ? plan.imagesCles : [],
          }));
          const nouvelleDuree = nouveaux.reduce((t, x) => t + x.duree, 0);
          const decalage = nouvelleDuree - plan.duree;
          // Les calques après le plan suivent le décalage. Ceux posés sur le plan sont
          // replacés au même endroit de la voix gardée, ou au début du morceau suivant.
          const replacer = (t: number) => {
            const local = (t - debutPlan) * c.vitesse;
            let avant = 0;
            for (const g of gardes) {
              if (local < g.debut) return debutPlan + avant / c.vitesse;
              if (local <= g.fin) return debutPlan + (avant + (local - g.debut)) / c.vitesse;
              avant += g.fin - g.debut;
            }
            return debutPlan + avant / c.vitesse;
          };
          const calques: Calque[] = p.calques.map((calque) => {
            if (calque.debut >= finPlan) return { ...calque, debut: arrondi(Math.max(0, calque.debut + decalage)) };
            if (calque.debut >= debutPlan) return { ...calque, debut: arrondi(replacer(calque.debut)) };
            return calque;
          });
          const reperes = (p.reperes ?? []).map((t) =>
            t >= finPlan ? arrondi(t + decalage) : t >= debutPlan ? arrondi(replacer(t)) : t,
          );
          return { ...p, plans: [...p.plans.slice(0, i), ...nouveaux, ...p.plans.slice(i + 1)], calques, reperes };
        }
        const i = p.calques.findIndex((calque) => calque.id === sourceVoix.calqueId);
        const son = p.calques[i];
        if (!son || son.type !== "son") return p;
        let curseur = son.debut;
        const morceaux: Calque[] = gardes.map((g, k) => {
          const morceau: Calque = {
            ...son,
            id: k === 0 ? son.id : id(),
            debut: arrondi(curseur),
            duree: arrondi(g.fin - g.debut),
            debutSource: arrondi(son.debutSource + g.debut),
          };
          curseur += g.fin - g.debut;
          return morceau;
        });
        return { ...p, calques: [...p.calques.slice(0, i), ...morceaux, ...p.calques.slice(i + 1)] };
      });
      setEtat(
        `${silences.length} silence${silences.length > 1 ? "s" : ""} retiré${silences.length > 1 ? "s" : ""}, environ ${retire.toFixed(1)} s en moins, ${gardes.length} morceau${gardes.length > 1 ? "x" : ""} gardé${gardes.length > 1 ? "s" : ""}. Annuler remet tout comme avant.`,
      );
    } catch (e) {
      setEtat((e as Error).message);
    } finally {
      setOccupe(false);
    }
  };

  const curseur = (
    libelle: string,
    valeur: number,
    min: number,
    max: number,
    pas: number,
    unite: string,
    changerValeur: (v: number) => void,
  ) => (
    <label className="curseur-ligne">
      <span>
        {libelle} : <b>{valeur.toLocaleString("fr-FR")} {unite}</b>
      </span>
      <input type="range" min={min} max={max} step={pas} value={valeur} onChange={(e) => changerValeur(Number(e.target.value))} />
    </label>
  );

  return (
    <section className="controle">
      <strong>Coupes automatiques</strong>
      <p className="discret">
        L'analyse se fait sur ton téléphone, rien n'est envoyé. Les réglages sont des choix techniques à ajuster à l'oreille.
      </p>

      <label>Musique pour les temps forts</label>
      <select value={sourceMusique?.cle ?? ""} onChange={(e) => setCleMusique(e.target.value)}>
        {sources.map((s) => (
          <option key={s.cle} value={s.cle}>
            {s.libelle}
          </option>
        ))}
      </select>
      {curseur("Sensibilité des temps", sensibilite, 1.1, 3, 0.1, "", setSensibilite)}
      <button className="principal large" onClick={couperSurMusique} disabled={occupe}>
        Couper les plans sur la musique
      </button>
      {projet.reperes?.length ? (
        <button
          className="large"
          style={{ marginTop: 8 }}
          onClick={() => changer((p) => ({ ...p, reperes: [] }))}
          disabled={occupe}
        >
          Enlever les repères de temps
        </button>
      ) : null}

      <label style={{ marginTop: 18 }}>Voix pour les silences</label>
      <select value={sourceVoix?.cle ?? ""} onChange={(e) => setCleVoix(e.target.value)}>
        {sources.map((s) => (
          <option key={s.cle} value={s.cle}>
            {s.libelle}
          </option>
        ))}
      </select>
      {curseur("Silence minimal à couper", dureeMin, 0.2, 2, 0.1, "s", setDureeMin)}
      {curseur("Respiration gardée", marge, 0, 0.5, 0.05, "s", setMarge)}
      {curseur("Seuil de silence", seuil, 2, 30, 1, "% du plus fort", setSeuil)}
      <button className="principal large" onClick={couperSilences} disabled={occupe}>
        Retirer les silences
      </button>
      {etat ? <p className="discret">{etat}</p> : null}
    </section>
  );
};
