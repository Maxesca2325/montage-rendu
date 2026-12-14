// Fusion des projets de l'accueil : ceux du téléphone (localStorage) et
// ceux de l'espace serveur, créés par une IA branchée en MCP ou ouverts
// par un lien. Un même identifiant des deux côtés donne une seule carte.

export type FicheLocale = {
  id: string;
  titre: string;
  format: "9:16" | "16:9";
  duree: number;
  maj: number;
};

export type FicheServeur = {
  id: string;
  titre: string;
  format: string;
  modifieLe: string;
  plans: number;
  duree?: number;
};

export type FicheAccueil = {
  id: string;
  titre: string;
  format: "9:16" | "16:9";
  duree: number;
  maj: number;
  plans?: number;
  /** Où vit le projet : téléphone seulement, serveur seulement, ou les deux. */
  source: "local" | "serveur" | "les-deux";
  /** Date de modification côté serveur, en millisecondes, si le projet y est. */
  majServeur?: number;
  /** Date de modification sur le téléphone, en millisecondes, si le projet y est. */
  majLocal?: number;
};

const formatValide = (f: string): "9:16" | "16:9" => (f === "16:9" ? "16:9" : "9:16");

export const fusionnerFiches = (locales: FicheLocale[], serveur: FicheServeur[]): FicheAccueil[] => {
  const parId = new Map<string, FicheAccueil>();
  for (const f of locales) {
    parId.set(f.id, { ...f, source: "local", majLocal: f.maj });
  }
  for (const s of serveur) {
    const majServeur = Date.parse(s.modifieLe);
    const dateServeur = Number.isFinite(majServeur) ? majServeur : 0;
    const locale = parId.get(s.id);
    if (!locale) {
      parId.set(s.id, {
        id: s.id,
        titre: s.titre,
        format: formatValide(s.format),
        duree: s.duree ?? 0,
        maj: dateServeur,
        plans: s.plans,
        source: "serveur",
        majServeur: dateServeur,
      });
      continue;
    }
    // Même projet des deux côtés : une seule carte, les infos de la copie
    // la plus récente, et la date la plus récente pour le tri.
    const serveurPlusRecent = dateServeur > locale.maj;
    parId.set(s.id, {
      ...locale,
      titre: serveurPlusRecent ? s.titre : locale.titre,
      format: serveurPlusRecent ? formatValide(s.format) : locale.format,
      duree: serveurPlusRecent && s.duree ? s.duree : locale.duree,
      maj: Math.max(locale.maj, dateServeur),
      plans: s.plans,
      source: "les-deux",
      majServeur: dateServeur,
    });
  }
  return [...parId.values()].sort((a, b) => b.maj - a.maj);
};
