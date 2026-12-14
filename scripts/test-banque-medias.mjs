// Test de la banque d'images et vidéos libres sur des données dont on
// connaît la vérité : adresses de recherche, filtre des licences des trois
// sources, nettoyage, choix du fichier vidéo, schéma du plan avec sa
// provenance. Aucun réseau ici.
// Lancer : node scripts/test-banque-medias.mjs
import {
  LICENCES_MEDIAS,
  choisirFichierArchive,
  licenceArchiveLibre,
  licenceCommonsLibre,
  nettoyerCommons,
  nettoyerImagesOpenverse,
  nettoyerRechercheArchive,
  urlRechercheArchive,
  urlRechercheCommons,
  urlRechercheImagesOpenverse,
} from "../src/banqueMedias.ts";
import { verifierProjet } from "../src/projet.ts";

let echecs = 0;
const verifier = (nom, condition, detail = "") => {
  console.log(`${condition ? "OK  " : "RATE"} ${nom}${detail ? ` (${detail})` : ""}`);
  if (!condition) echecs++;
};

// Adresses de recherche.
const urlOv = new URL(urlRechercheImagesOpenverse("trenches 1916", 10));
verifier("adresse Openverse images", urlOv.origin + urlOv.pathname === "https://api.openverse.org/v1/images/");
verifier("licences cc0 et pdm seulement", urlOv.searchParams.get("license") === "cc0,pdm");
verifier("licences annoncées", LICENCES_MEDIAS.join(",") === "cc0,pdm");
const urlCommons = new URL(urlRechercheCommons("Bataille de Verdun", 10));
verifier("adresse Commons", urlCommons.origin + urlCommons.pathname === "https://commons.wikimedia.org/w/api.php");
verifier("Commons lisible par le navigateur", urlCommons.searchParams.get("origin") === "*");
const urlIa = new URL(urlRechercheArchive("verdun", 10, true));
verifier("adresse Internet Archive", urlIa.origin + urlIa.pathname === "https://archive.org/advancedsearch.php");
verifier("archive filtrée domaine public", urlIa.searchParams.get("q").includes("licenseurl:(*publicdomain*)"));
verifier("archive cherchée dans le titre", urlIa.searchParams.get("q").includes("title:(verdun)"));

// Filtre de licences Commons : domaine public et CC0 oui, CC BY non.
verifier("commons public domain gardé", licenceCommonsLibre("Public domain"));
verifier("commons cc0 gardé", licenceCommonsLibre("CC0"));
verifier("commons cc by-sa rejeté", !licenceCommonsLibre("CC BY-SA 4.0"));
verifier("commons cc by rejeté", !licenceCommonsLibre("CC BY 3.0"));

// Filtre de licences Internet Archive.
verifier("archive pdm gardé", licenceArchiveLibre("https://creativecommons.org/publicdomain/mark/1.0/"));
verifier("archive cc0 gardé", licenceArchiveLibre("http://creativecommons.org/publicdomain/zero/1.0/"));
verifier("archive cc by-nc-nd rejeté", !licenceArchiveLibre("http://creativecommons.org/licenses/by-nc-nd/4.0/"));
verifier("archive sans licence rejeté", !licenceArchiveLibre(""));

// Nettoyage Openverse images.
const images = nettoyerImagesOpenverse({
  results: [
    { id: "1", title: "Tranchée", creator: "A", url: "https://exemple.fr/a.jpg", foreign_landing_url: "https://exemple.fr/page", license: "pdm", license_version: "1.0", width: 1400, height: 1000, source: "flickr" },
    { id: "2", title: "Privée", url: "https://exemple.fr/b.jpg", license: "by-nc", source: "flickr" },
    { id: "3", title: "Http", url: "http://exemple.fr/c.jpg", license: "cc0", source: "flickr" },
  ],
});
verifier("openverse garde 1 image libre https", images.length === 1 && images[0].licence === "pdm 1.0");
verifier("openverse garde la page d'origine", images[0].page === "https://exemple.fr/page");

// Nettoyage Commons.
const page = (titre, mime, licence) => ({
  title: titre,
  pageid: titre.length,
  imageinfo: [{
    url: `https://upload.wikimedia.org/${titre.replace(/ /g, "_")}?utm_source=x`,
    thumburl: "https://upload.wikimedia.org/thumb.jpg",
    descriptionurl: "https://commons.wikimedia.org/wiki/File:X",
    width: 1875, height: 1402, mime,
    extmetadata: { LicenseShortName: { value: licence }, Artist: { value: "<a href='#'>Archive</a>" } },
  }],
});
const commons = nettoyerCommons(
  { query: { pages: {
    a: page("File:Bataille de Verdun 1916.jpg", "image/jpeg", "Public domain"),
    b: page("File:Photo récente.jpg", "image/jpeg", "CC BY-SA 4.0"),
    c: page("File:Carte.svg", "image/svg+xml", "Public domain"),
    d: page("File:Film 1916.webm", "video/webm", "Public domain"),
  } } },
  "image",
);
verifier("commons garde 1 image domaine public", commons.length === 1 && commons[0].licence === "pdm");
verifier("commons enlève les paramètres de suivi", !commons[0].url.includes("?"));
verifier("commons nettoie l'auteur html", commons[0].auteur === "Archive");
const commonsVideo = nettoyerCommons(
  { query: { pages: { d: page("File:Film 1916.webm", "video/webm", "Public domain") } } },
  "video",
);
verifier("commons garde la vidéo domaine public", commonsVideo.length === 1 && commonsVideo[0].type === "video");

// Nettoyage Internet Archive et choix du fichier.
const docs = nettoyerRechercheArchive({
  response: { docs: [
    { identifier: "film-verdun", title: "The Battle of Verdun", licenseurl: "https://creativecommons.org/publicdomain/mark/1.0/" },
    { identifier: "clip-prive", title: "Clip", licenseurl: "https://creativecommons.org/licenses/by-nc-nd/4.0/" },
    { identifier: "sans-licence", title: "Inconnu" },
  ] },
});
verifier("archive garde 1 vidéo libre", docs.length === 1 && docs[0].licence === "pdm");
const media = choisirFichierArchive(
  { files: [
    { name: "film 1080p.mp4", size: "900000000", length: "305.4" },
    { name: "film.ia.mp4", size: "50000000", length: "305.4" },
    { name: "film.ogv", size: "10000000", length: "305.4" },
  ] },
  docs[0],
);
verifier("archive choisit le mp4 le plus léger", media.url.endsWith("film.ia.mp4"));
verifier("archive donne la durée", media.duree === 305.4);
verifier("archive donne la page d'origine", media.page === "https://archive.org/details/film-verdun");

// Schéma : un plan image et un plan vidéo gardent leur provenance.
const projet = verifierProjet({
  version: 1,
  titre: "Documentaire exemple",
  format: "16:9",
  plans: [
    { id: "p1", duree: 4, contenu: { type: "image", src: "https://upload.wikimedia.org/x.jpg", nom: "Tranchée 1916", licence: "pdm", pageSource: "https://commons.wikimedia.org/wiki/File:X" } },
    { id: "p2", duree: 6, contenu: { type: "video", src: "https://archive.org/download/film/film.ia.mp4", debutSource: 30, volume: 0, nom: "The Battle of Verdun", licence: "pdm", pageSource: "https://archive.org/details/film" } },
  ],
  calques: [],
});
verifier("projet avec médias libres valide", projet.ok, projet.ok ? "" : projet.erreurs.join(" ; "));
if (projet.ok) {
  verifier("provenance image gardée", projet.projet.plans[0].contenu.licence === "pdm");
  verifier("provenance vidéo gardée", projet.projet.plans[1].contenu.pageSource.includes("archive.org"));
}

console.log(echecs === 0 ? "\nTous les contrôles passent." : `\n${echecs} contrôle(s) raté(s).`);
process.exit(echecs === 0 ? 0 : 1);
