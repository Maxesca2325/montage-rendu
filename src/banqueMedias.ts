// Banque d'images et de vidéos libres : sans compte ni clé.
//
// Trois sources gratuites, vérifiées le 2026-12-14 :
// - Openverse (projet WordPress) pour les images : API publique
//   GET https://api.openverse.org/v1/images/, filtrée ici aux licences CC0
//   et domaine public (pdm) seulement, comme la banque de sons.
// - Wikimedia Commons pour les archives historiques : API publique
//   https://commons.wikimedia.org/w/api.php (origin=* pour le navigateur),
//   on ne garde que les fichiers dont la licence lue est « Public domain »
//   ou CC0. Les licences CC BY et CC BY-SA sont rejetées ici, même si
//   elles sont libres avec crédit, pour garder la même règle simple que
//   les sons : usage commercial sans crédit obligatoire.
// - Internet Archive pour les vidéos d'archive : recherche publique
//   https://archive.org/advancedsearch.php, filtrée aux éléments dont
//   licenseurl est le domaine public ou CC0, puis fichier MP4 direct lu
//   dans https://archive.org/metadata/<identifiant>.
//
// Résumé CC0 1.0 de Creative Commons : le média peut être copié, modifié
// et utilisé même pour un usage commercial, sans permission et sans crédit
// obligatoire : https://creativecommons.org/publicdomain/zero/1.0/
// Aucune source ne vérifie elle-même les licences : chaque résultat garde
// titre, auteur, licence et page d'origine, rangés dans le projet quand le
// média est ajouté, pour revérifier à la source. Rien n'est copié dans le
// dépôt ni dans le stockage : le fichier est lu à son adresse d'origine.
// Pexels et Pixabay demandent une clé API personnelle : pas branchés ici,
// la banque marche entièrement sans clé.

export type MediaBanque = {
  id: string;
  type: "image" | "video";
  titre: string;
  auteur: string;
  /** Lien direct du fichier, lu par l'aperçu et par le rendu MP4. */
  url: string;
  /** Petit aperçu visuel quand la source en donne un. */
  apercu: string;
  /** Page d'origine, pour revérifier la licence. */
  page: string;
  licence: string;
  source: string;
  largeur: number;
  hauteur: number;
  /** Durée en secondes pour une vidéo. 0 si la source ne la donne pas. */
  duree: number;
};

/** Licences gardées : CC0 et domaine public, usage commercial sans crédit. */
export const LICENCES_MEDIAS = ["cc0", "pdm"] as const;

const texte = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const lienHttps = (v: unknown): string => {
  const s = texte(v);
  return /^https:\/\/\S+$/.test(s) ? s : "";
};
const nombre = (v: unknown): number => (typeof v === "number" && v > 0 ? v : 0);

// --- Openverse, images ----------------------------------------------------

export function urlRechercheImagesOpenverse(requete: string, nombreResultats = 20): string {
  const params = new URLSearchParams({
    q: requete.trim(),
    license: LICENCES_MEDIAS.join(","),
    filter_dead: "true",
    page_size: String(Math.max(1, Math.min(20, Math.floor(nombreResultats) || 20))),
  });
  return `https://api.openverse.org/v1/images/?${params.toString()}`;
}

/** Nettoie une réponse Openverse images : CC0 et domaine public seulement. */
export function nettoyerImagesOpenverse(brut: unknown): MediaBanque[] {
  const resultats = (brut as { results?: unknown })?.results;
  if (!Array.isArray(resultats)) return [];
  const medias: MediaBanque[] = [];
  for (const r of resultats as Record<string, unknown>[]) {
    const licence = texte(r.license).toLowerCase();
    if (!(LICENCES_MEDIAS as readonly string[]).includes(licence)) continue;
    const url = lienHttps(r.url);
    if (!url) continue;
    const version = texte(r.license_version);
    medias.push({
      id: `openverse-${texte(r.id) || url}`,
      type: "image",
      titre: texte(r.title) || "Image sans titre",
      auteur: texte(r.creator),
      url,
      apercu: lienHttps(r.thumbnail) || url,
      page: lienHttps(r.foreign_landing_url),
      licence: version ? `${licence} ${version}` : licence,
      source: texte(r.source) || "openverse",
      largeur: nombre(r.width),
      hauteur: nombre(r.height),
      duree: 0,
    });
  }
  return medias;
}

// --- Wikimedia Commons, archives ------------------------------------------

/** Vrai si le nom de licence Commons est domaine public ou CC0. */
export function licenceCommonsLibre(nom: string): boolean {
  const n = nom.trim().toLowerCase();
  return n === "public domain" || n.startsWith("cc0");
}

export function urlRechercheCommons(requete: string, nombreResultats = 20): string {
  const params = new URLSearchParams({
    action: "query",
    generator: "search",
    gsrsearch: requete.trim(),
    gsrnamespace: "6",
    gsrlimit: String(Math.max(1, Math.min(30, Math.floor(nombreResultats) || 20))),
    prop: "imageinfo",
    iiprop: "url|size|extmetadata|mime",
    iiurlwidth: "640",
    format: "json",
    origin: "*",
  });
  return `https://commons.wikimedia.org/w/api.php?${params.toString()}`;
}

const sansHtml = (v: unknown): string =>
  texte(v)
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Nettoie une réponse Commons : domaine public et CC0 seulement, images
 * JPEG/PNG/WebP et vidéos MP4/WebM. Fonction pure, testée sans réseau.
 */
export function nettoyerCommons(brut: unknown, typeVoulu: "image" | "video"): MediaBanque[] {
  const pages = (brut as { query?: { pages?: unknown } })?.query?.pages;
  if (!pages || typeof pages !== "object") return [];
  const medias: MediaBanque[] = [];
  for (const p of Object.values(pages as Record<string, Record<string, unknown>>)) {
    const infos = Array.isArray(p.imageinfo) ? (p.imageinfo as Record<string, unknown>[]) : [];
    const ii = infos[0];
    if (!ii) continue;
    const meta = (ii.extmetadata ?? {}) as Record<string, { value?: unknown }>;
    const licence = texte(meta.LicenseShortName?.value);
    if (!licenceCommonsLibre(licence)) continue;
    const mime = texte(ii.mime).toLowerCase();
    const type = mime.startsWith("video/") ? "video" : mime.startsWith("image/") ? "image" : null;
    if (!type || type !== typeVoulu) continue;
    if (type === "image" && !["image/jpeg", "image/png", "image/webp"].includes(mime)) continue;
    if (type === "video" && !["video/mp4", "video/webm"].includes(mime)) continue;
    // Lien direct sans les paramètres de suivi ajoutés par l'API.
    const url = lienHttps(texte(ii.url).split("?")[0]);
    if (!url) continue;
    const titreFichier = texte(p.title).replace(/^File:/, "").replace(/\.[a-z0-9]+$/i, "");
    medias.push({
      id: `commons-${texte(p.pageid) || url}`,
      type,
      titre: titreFichier || "Média sans titre",
      auteur: sansHtml(meta.Artist?.value).slice(0, 200),
      url,
      apercu: lienHttps(texte(ii.thumburl).split("?")[0]) || url,
      page: lienHttps(ii.descriptionurl) || `https://commons.wikimedia.org/wiki/${encodeURIComponent(texte(p.title))}`,
      licence: licence.toLowerCase().startsWith("cc0") ? "cc0" : "pdm",
      source: "wikimedia-commons",
      largeur: nombre(ii.width),
      hauteur: nombre(ii.height),
      duree: 0,
    });
  }
  return medias;
}

// --- Internet Archive, vidéos d'archive ------------------------------------

/** Vrai si l'URL de licence Internet Archive est domaine public ou CC0. */
export function licenceArchiveLibre(licenseurl: string): boolean {
  const u = licenseurl.trim().toLowerCase();
  return u.includes("creativecommons.org/publicdomain/") || u.includes("creativecommons.org/licenses/publicdomain");
}

export function urlRechercheArchive(requete: string, nombreResultats = 12, dansTitre = false): string {
  const params = new URLSearchParams();
  // Dans le titre d'abord : bien plus pertinent pour un documentaire
  // (vérifié le 2026-12-14, « world war i » plein texte renvoie surtout
  // des films sans rapport, le titre renvoie les archives du sujet).
  const sujet = dansTitre ? `title:(${requete.trim()})` : requete.trim();
  params.set("q", `${sujet} AND mediatype:(movies) AND licenseurl:(*publicdomain*)`);
  for (const champ of ["identifier", "title", "licenseurl", "creator"]) params.append("fl[]", champ);
  params.set("rows", String(Math.max(1, Math.min(20, Math.floor(nombreResultats) || 12))));
  params.set("output", "json");
  return `https://archive.org/advancedsearch.php?${params.toString()}`;
}

type DocArchive = { identifier: string; titre: string; auteur: string; licence: string };

/** Nettoie une recherche Internet Archive : domaine public et CC0 seulement. */
export function nettoyerRechercheArchive(brut: unknown): DocArchive[] {
  const docs = (brut as { response?: { docs?: unknown } })?.response?.docs;
  if (!Array.isArray(docs)) return [];
  const gardes: DocArchive[] = [];
  for (const d of docs as Record<string, unknown>[]) {
    const licenceUrl = texte(d.licenseurl);
    if (!licenceArchiveLibre(licenceUrl)) continue;
    const identifier = texte(d.identifier);
    if (!identifier) continue;
    const createur = Array.isArray(d.creator) ? texte(d.creator[0]) : texte(d.creator);
    gardes.push({
      identifier,
      titre: texte(d.title) || "Vidéo d'archive sans titre",
      auteur: createur,
      licence: licenceUrl.includes("/zero/") ? "cc0" : "pdm",
    });
  }
  return gardes;
}

/**
 * Choisit le fichier vidéo direct dans les métadonnées d'un élément
 * Internet Archive : MP4 de préférence, le plus léger d'abord quand la
 * taille est donnée, pour que le téléphone et le rendu le lisent bien.
 */
export function choisirFichierArchive(
  brut: unknown,
  doc: DocArchive,
): MediaBanque | null {
  const fichiers = (brut as { files?: unknown })?.files;
  if (!Array.isArray(fichiers)) return null;
  const videos = (fichiers as Record<string, unknown>[])
    .map((f) => ({
      nom: texte(f.name),
      taille: Number(f.size) || 0,
      duree: Number(f.length) || 0,
    }))
    .filter((f) => /\.(mp4|webm)$/i.test(f.nom))
    .sort((a, b) => {
      const mp4 = Number(/\.mp4$/i.test(b.nom)) - Number(/\.mp4$/i.test(a.nom));
      if (mp4 !== 0) return mp4;
      return (a.taille || Number.MAX_SAFE_INTEGER) - (b.taille || Number.MAX_SAFE_INTEGER);
    });
  const choisi = videos[0];
  if (!choisi) return null;
  const url = `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${choisi.nom
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
  return {
    id: `archive-${doc.identifier}`,
    type: "video",
    titre: doc.titre,
    auteur: doc.auteur,
    url,
    apercu: `https://archive.org/services/img/${encodeURIComponent(doc.identifier)}`,
    page: `https://archive.org/details/${encodeURIComponent(doc.identifier)}`,
    licence: doc.licence,
    source: "internet-archive",
    largeur: 0,
    hauteur: 0,
    duree: Math.round(choisi.duree * 10) / 10,
  };
}

// --- Recherche complète ------------------------------------------------------

async function lireJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const reponse = await fetch(url, {
    signal: signal ?? AbortSignal.timeout(20000),
    // Wikimedia Commons refuse les requêtes sans identification claire.
    headers: {
      accept: "application/json",
      "user-agent": "StudioMontage/1.0 (outil de montage personnel, banque de medias libres)",
    },
  });
  if (reponse.status === 429) {
    throw new Error("La banque de médias gratuite a atteint sa limite de recherches. Réessaie dans une minute.");
  }
  if (!reponse.ok) throw new Error(`La banque de médias n'a pas répondu (${reponse.status}).`);
  return reponse.json();
}

/**
 * Cherche des images ou des vidéos libres par mots. Sans compte ni clé.
 * Images : Openverse puis Wikimedia Commons. Vidéos : Internet Archive
 * puis Wikimedia Commons. Une source en panne ne bloque pas l'autre.
 */
export async function chercherMedias(
  requete: string,
  type: "image" | "video",
  nombreResultats = 12,
  signal?: AbortSignal,
): Promise<MediaBanque[]> {
  const mots = requete.trim();
  if (!mots) return [];
  const nombre = Math.max(1, Math.min(20, Math.floor(nombreResultats) || 12));
  const resultats: MediaBanque[] = [];
  const vus = new Set<string>();
  const ajouter = (medias: MediaBanque[]) => {
    for (const m of medias) {
      if (vus.has(m.url) || resultats.length >= nombre) continue;
      vus.add(m.url);
      resultats.push(m);
    }
  };

  if (type === "image") {
    const [openverse, commons] = await Promise.allSettled([
      lireJson(urlRechercheImagesOpenverse(mots, nombre), signal).then(nettoyerImagesOpenverse),
      lireJson(urlRechercheCommons(mots, 30), signal).then((b) => nettoyerCommons(b, "image")),
    ]);
    if (openverse.status === "fulfilled") ajouter(openverse.value);
    if (commons.status === "fulfilled") ajouter(commons.value);
    if (resultats.length === 0 && openverse.status === "rejected" && commons.status === "rejected") {
      throw new Error("La banque d'images n'a pas répondu. Réessaie dans un moment.");
    }
    return resultats;
  }

  const [archive, commons] = await Promise.allSettled([
    (async () => {
      let docs = nettoyerRechercheArchive(await lireJson(urlRechercheArchive(mots, nombre, true), signal));
      if (docs.length < 3) {
        const pleinTexte = nettoyerRechercheArchive(await lireJson(urlRechercheArchive(mots, nombre), signal));
        const connus = new Set(docs.map((d) => d.identifier));
        docs = [...docs, ...pleinTexte.filter((d) => !connus.has(d.identifier))];
      }
      const medias = await Promise.all(
        docs.slice(0, nombre).map(async (doc) => {
          try {
            const meta = await lireJson(
              `https://archive.org/metadata/${encodeURIComponent(doc.identifier)}`,
              signal,
            );
            return choisirFichierArchive(meta, doc);
          } catch {
            return null;
          }
        }),
      );
      return medias.filter((m): m is MediaBanque => m !== null);
    })(),
    lireJson(urlRechercheCommons(mots, 30), signal).then((b) => nettoyerCommons(b, "video")),
  ]);
  if (archive.status === "fulfilled") ajouter(archive.value);
  if (commons.status === "fulfilled") ajouter(commons.value);
  if (resultats.length === 0 && archive.status === "rejected" && commons.status === "rejected") {
    throw new Error("La banque de vidéos n'a pas répondu. Réessaie dans un moment.");
  }
  return resultats;
}
