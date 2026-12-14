// Test de la banque de sons gratuite sur des données dont on connaît la
// vérité : adresse de recherche, filtre des licences, nettoyage des résultats,
// et le schéma du calque son avec sa provenance. Aucun réseau ici.
// Lancer : node scripts/test-banque-sons.mjs
import { CATEGORIES_SONS, LICENCES_SONS, nettoyerSons, urlRechercheSons } from "../src/banqueSons.ts";
import { verifierProjet } from "../src/projet.ts";

let echecs = 0;
const verifier = (nom, condition, detail = "") => {
  console.log(`${condition ? "OK  " : "RATE"} ${nom}${detail ? ` (${detail})` : ""}`);
  if (!condition) echecs++;
};

// Adresse de recherche : Openverse, CC0 et domaine public seulement, page bornée.
const url = new URL(urlRechercheSons("whoosh", 10));
verifier("adresse Openverse", url.origin + url.pathname === "https://api.openverse.org/v1/audio/");
verifier("mots cherchés gardés", url.searchParams.get("q") === "whoosh");
verifier("licences cc0 et pdm seulement", url.searchParams.get("license") === "cc0,pdm");
verifier("liens morts filtrés", url.searchParams.get("filter_dead") === "true");
verifier("nombre demandé gardé", url.searchParams.get("page_size") === "10");
verifier("page bornée à 20", new URL(urlRechercheSons("pop", 99)).searchParams.get("page_size") === "20");
verifier("licences annoncées", LICENCES_SONS.join(",") === "cc0,pdm");

// Catégories : chacune a un nom français et des mots de recherche.
verifier("catégories complètes", CATEGORIES_SONS.length >= 10 && CATEGORIES_SONS.every((c) => c.nom && c.requete));
verifier("whoosh en premier", CATEGORIES_SONS[0].id === "whoosh");

// Nettoyage : seules les licences libres et les liens https directs restent.
const brut = {
  results: [
    {
      id: "a1",
      title: "Swipe Whoosh",
      creator: "qubodup",
      url: "https://cdn.freesound.org/previews/60/60007_71257-hq.mp3",
      foreign_landing_url: "https://freesound.org/people/qubodup/sounds/60007",
      license: "cc0",
      license_version: "1.0",
      duration: 447,
      source: "freesound",
    },
    { id: "a2", title: "Son CC BY", url: "https://exemple.test/son.mp3", license: "by", duration: 1000 },
    { id: "a3", title: "Son non commercial", url: "https://exemple.test/son2.mp3", license: "by-nc", duration: 1000 },
    { id: "a4", title: "Lien http", url: "http://exemple.test/son3.mp3", license: "cc0", duration: 1000 },
    { id: "a5", title: "", url: "https://exemple.test/son4.mp3", license: "pdm", duration: 0 },
    "pas un objet",
  ],
};
const sons = nettoyerSons(brut);
verifier("deux sons gardés", sons.length === 2, `${sons.length}`);
verifier("whoosh gardé avec son auteur", sons[0]?.titre === "Swipe Whoosh" && sons[0]?.auteur === "qubodup");
verifier("licence avec version", sons[0]?.licence === "cc0 1.0");
verifier("durée en secondes", sons[0]?.duree === 0.4);
verifier("page d'origine gardée", sons[0]?.page === "https://freesound.org/people/qubodup/sounds/60007");
verifier("domaine public gardé, titre de secours", sons[1]?.licence === "pdm" && sons[1]?.titre === "Son sans titre");
verifier("réponse vide ou fausse : liste vide", nettoyerSons(null).length === 0 && nettoyerSons({}).length === 0);

// Schéma : un calque son de la banque passe avec sa provenance, l'ancien aussi.
const projet = {
  version: 1,
  titre: "Test banque de sons",
  format: "9:16",
  plans: [
    {
      id: "p1",
      duree: 3,
      contenu: { type: "animation", animation: "accroche", reglages: {} },
    },
  ],
  calques: [
    {
      id: "s1",
      type: "son",
      debut: 0.5,
      duree: 0.4,
      src: "https://cdn.freesound.org/previews/60/60007_71257-hq.mp3",
      volume: 0.6,
      nom: "Swipe Whoosh",
      auteur: "qubodup",
      licence: "cc0 1.0",
      pageSource: "https://freesound.org/people/qubodup/sounds/60007",
    },
    { id: "s2", type: "son", debut: 1, duree: 2, src: "https://exemple.test/musique.mp3" },
  ],
};
const v = verifierProjet(projet);
verifier("projet avec son de la banque valide", v.ok, v.ok ? "" : v.erreurs.join(" ; "));
if (v.ok) {
  const s1 = v.projet.calques[0];
  verifier("provenance gardée", s1.nom === "Swipe Whoosh" && s1.licence === "cc0 1.0" && !!s1.pageSource);
  verifier("volume gardé", s1.volume === 0.6);
}

console.log(echecs ? `\n${echecs} échec(s)` : "\nTous les tests de la banque de sons passent.");
process.exit(echecs ? 1 : 0);
