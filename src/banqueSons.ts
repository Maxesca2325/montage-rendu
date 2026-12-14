// Banque de sons gratuite : Openverse (projet WordPress), sans compte ni clé.
//
// Openverse est un moteur de recherche de sons sous licences ouvertes. Son API
// publique répond sans inscription : GET https://api.openverse.org/v1/audio/
// Ici on ne garde que les licences CC0 et le domaine public (pdm) : le son peut
// être copié, modifié et utilisé dans une vidéo, même commerciale, sans
// demander la permission et sans crédit obligatoire (résumé CC0 1.0 de
// Creative Commons : https://creativecommons.org/publicdomain/zero/1.0/).
// Openverse ne vérifie pas lui-même les licences : chaque résultat garde donc
// son titre, son auteur, sa licence et sa page d'origine, rangés dans le
// projet quand le son est ajouté (champs nom, source, licence, pageSource du
// calque son), pour pouvoir revérifier à la source.
//
// Limites de l'accès anonyme, lues dans les en-têtes de l'API le 2026-12-14 :
// 100 recherches par minute et 1000 par jour, 20 résultats par page au plus.
// Le fichier du son est lu directement à son adresse d'origine (souvent un
// MP3 de Freesound) : rien n'est copié dans le dépôt ni dans le stockage.

export type SonBanque = {
  id: string;
  titre: string;
  auteur: string;
  /** Lien direct du fichier son, lu par l'aperçu et par le rendu MP4. */
  url: string;
  /** Page d'origine du son, pour revérifier la licence. */
  page: string;
  /** Licence lue dans Openverse : cc0 ou pdm seulement. */
  licence: string;
  /** Durée en secondes, arrondie au dixième. 0 si Openverse ne la donne pas. */
  duree: number;
  source: string;
};

/** Catégories utiles au montage : nom en français, mots cherchés en anglais. */
export const CATEGORIES_SONS = [
  { id: "whoosh", nom: "Whoosh", requete: "whoosh" },
  { id: "pop", nom: "Pop", requete: "pop sound effect" },
  { id: "clic", nom: "Clic", requete: "ui click" },
  { id: "impact", nom: "Impact", requete: "impact" },
  { id: "notification", nom: "Notification", requete: "notification sound" },
  { id: "riser", nom: "Riser", requete: "riser" },
  { id: "glitch", nom: "Glitch", requete: "glitch sound effect" },
  { id: "ambiance", nom: "Ambiance", requete: "ambience" },
  { id: "applaudissements", nom: "Applaudissements", requete: "applause crowd" },
  { id: "rire", nom: "Rire", requete: "laugh" },
  { id: "photo", nom: "Photo", requete: "camera shutter" },
  { id: "argent", nom: "Argent", requete: "cash register coin" },
  { id: "porte", nom: "Porte", requete: "door" },
  { id: "pluie", nom: "Pluie", requete: "rain" },
] as const;

export type CategorieSon = (typeof CATEGORIES_SONS)[number]["id"];

/** Licences gardées : CC0 et domaine public, usage commercial sans crédit. */
export const LICENCES_SONS = ["cc0", "pdm"] as const;

const API_OPENVERSE = "https://api.openverse.org/v1/audio/";

/** Adresse de recherche Openverse, filtrée CC0 et domaine public. */
export function urlRechercheSons(requete: string, nombre = 20): string {
  const params = new URLSearchParams({
    q: requete.trim(),
    license: LICENCES_SONS.join(","),
    filter_dead: "true",
    page_size: String(Math.max(1, Math.min(20, Math.floor(nombre) || 20))),
  });
  return `${API_OPENVERSE}?${params.toString()}`;
}

type ResultatBrut = {
  id?: unknown;
  title?: unknown;
  creator?: unknown;
  url?: unknown;
  foreign_landing_url?: unknown;
  license?: unknown;
  license_version?: unknown;
  duration?: unknown;
  source?: unknown;
};

const texte = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const lienHttps = (v: unknown): string => {
  const s = texte(v);
  return /^https:\/\/\S+$/.test(s) ? s : "";
};

/**
 * Nettoie une réponse Openverse : on ne garde que les sons CC0 ou domaine
 * public avec un lien https direct. Fonction pure, testée sans réseau.
 */
export function nettoyerSons(brut: unknown): SonBanque[] {
  const resultats = (brut as { results?: unknown })?.results;
  if (!Array.isArray(resultats)) return [];
  const sons: SonBanque[] = [];
  for (const r of resultats as ResultatBrut[]) {
    const licence = texte(r.license).toLowerCase();
    if (!(LICENCES_SONS as readonly string[]).includes(licence)) continue;
    const url = lienHttps(r.url);
    if (!url) continue;
    const dureeMs = typeof r.duration === "number" && r.duration > 0 ? r.duration : 0;
    const version = texte(r.license_version);
    sons.push({
      id: texte(r.id) || url,
      titre: texte(r.title) || "Son sans titre",
      auteur: texte(r.creator),
      url,
      page: lienHttps(r.foreign_landing_url),
      licence: version ? `${licence} ${version}` : licence,
      duree: Math.round(dureeMs / 100) / 10,
      source: texte(r.source) || "openverse",
    });
  }
  return sons;
}

/** Cherche des sons gratuits par mots ou par catégorie. Sans compte ni clé. */
export async function chercherSons(
  requete: string,
  nombre = 20,
  signal?: AbortSignal,
): Promise<SonBanque[]> {
  const mots = requete.trim();
  if (!mots) return [];
  const reponse = await fetch(urlRechercheSons(mots, nombre), {
    signal: signal ?? AbortSignal.timeout(20000),
    headers: { accept: "application/json" },
  });
  if (reponse.status === 429) {
    throw new Error("La banque de sons gratuite a atteint sa limite de recherches. Réessaie dans une minute.");
  }
  if (!reponse.ok) {
    throw new Error(`La banque de sons n'a pas répondu (${reponse.status}). Réessaie dans un moment.`);
  }
  return nettoyerSons(await reponse.json());
}
