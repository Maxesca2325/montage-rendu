// Sous-titres mot par mot (étape 6) : la voix des vidéos et des sons de l'espace est transcrite par
// Groq (fonction montage-transcription), puis découpée en petits groupes de mots posés sur la timeline.
// Les sous-titres restent des calques normaux : chaque texte se corrige à la main, surtout en créole.
import { useState } from "react";
import { trouverStyle } from "../../src/styles";
import type { Calque, Projet } from "../../src/projet";

const API = "https://qtbkxxgaxzijyhjqyorc.supabase.co/functions/v1/montage-transcription";
type Mot = { mot: string; debut: number; fin: number };

/** Le chemin dans l'espace à partir d'un lien signé de Supabase, ou null pour un lien extérieur. */
const cheminDepuisLien = (src: string) => src.match(/\/montage-rushs\/(rushs\/[\w.-]+)/)?.[1] ?? null;

const transcrire = async (chemin: string, langue: string): Promise<Mot[]> => {
  const r = await fetch(API, {
    method: "POST",
    headers: { "content-type": "application/json", "x-montage-cle": localStorage.getItem("montage-cle") ?? "" },
    body: JSON.stringify({ chemin, langue: langue || undefined }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.erreur === "appareil_inconnu" ? "Ce téléphone n'est pas relié à ton espace." : d.message ?? `Erreur ${r.status}`);
  return d.mots as Mot[];
};

/** Groupes de « taille » mots ; chaque sous-titre dure au moins 0,84 s quand la place le permet. */
export const grouper = (mots: Mot[], taille: number, prefixe: string): Calque[] => {
  const groupes: Calque[] = [];
  for (let i = 0; i < mots.length; i += taille) {
    const g = mots.slice(i, i + taille);
    const suivant = mots[i + taille]?.debut ?? Infinity;
    const debut = Math.max(0, g[0].debut);
    const fin = Math.min(Math.max(g[g.length - 1].fin, debut + 0.84), suivant);
    groupes.push({ id: `${prefixe}-${i}`, type: "sous-titre", debut: Math.round(debut * 100) / 100, duree: Math.max(0.1, Math.round((fin - debut) * 100) / 100), texte: g.map((m) => m.mot).join(" ").slice(0, 120) });
  }
  return groupes;
};

export const SousTitresAuto: React.FC<{ projet: Projet; changer: (f: (p: Projet) => Projet) => void }> = ({ projet, changer }) => {
  const [langue, setLangue] = useState("");
  const [etat, setEtat] = useState("");
  const style = trouverStyle(projet.niche, projet.style);
  const taille = style?.sousTitres.motsMax ?? 3;

  const lancer = async () => {
    setEtat("Transcription en cours…");
    try {
      const nouveaux: Calque[] = [];
      let debutPlan = 0;
      for (const [i, plan] of projet.plans.entries()) {
        const c = plan.contenu;
        const chemin = c.type === "video" ? cheminDepuisLien(c.src) : null;
        if (c.type === "video" && chemin && c.volume > 0) {
          const mots = (await transcrire(chemin, langue))
            .filter((m) => m.debut >= c.debutSource && m.debut < c.debutSource + plan.duree * c.vitesse)
            .map((m) => ({ ...m, debut: debutPlan + (m.debut - c.debutSource) / c.vitesse, fin: debutPlan + (m.fin - c.debutSource) / c.vitesse }));
          nouveaux.push(...grouper(mots, taille, `auto-p${i}`));
        }
        debutPlan += plan.duree;
      }
      for (const [i, son] of projet.calques.entries()) {
        const chemin = son.type === "son" ? cheminDepuisLien(son.src) : null;
        if (son.type !== "son" || !chemin) continue;
        const mots = (await transcrire(chemin, langue))
          .filter((m) => m.debut >= son.debutSource && m.debut < son.debutSource + son.duree)
          .map((m) => ({ ...m, debut: son.debut + m.debut - son.debutSource, fin: son.debut + m.fin - son.debutSource }));
        nouveaux.push(...grouper(mots, taille, `auto-s${i}`));
      }
      if (!nouveaux.length) {
        setEtat("Aucune voix trouvée. Seuls les vidéos et sons envoyés dans ton espace sont transcrits.");
        return;
      }
      changer((p) => ({ ...p, calques: [...p.calques.filter((c) => !c.id.startsWith("auto-")), ...nouveaux] }));
      setEtat(`${nouveaux.length} sous-titres posés. Touche un sous-titre pour corriger ses mots.`);
    } catch (e) {
      setEtat((e as Error).message);
    }
  };

  return (
    <section className="controle">
      <strong>Sous-titres automatiques</strong>
      <p className="discret">
        Transcrit la voix de tes vidéos et de tes sons, puis pose {taille} mot{taille > 1 ? "s" : ""} à la fois. Les anciens sous-titres automatiques sont remplacés, ceux que tu as écrits restent.
      </p>
      <select value={langue} onChange={(e) => setLangue(e.target.value)}>
        <option value="">Langue détectée toute seule</option>
        <option value="fr">Français</option>
        <option value="ht">Créole haïtien</option>
      </select>
      <button className="principal large" style={{ marginTop: 10 }} onClick={lancer} disabled={etat === "Transcription en cours…"}>
        Poser les sous-titres
      </button>
      {etat ? <p className="discret">{etat}</p> : null}
    </section>
  );
};
