// Test de l'étape 12 sur des données dont on connaît la vérité : fond vert
// (la couleur clé part, le sujet reste), masques (dégradés CSS) et LUT.
// Lancer : node scripts/test-effets-avances.mjs
import { alphaFondVert, filtreLut, hexVersRgb, masqueCss, matriceFondVert, LUT_CATALOGUE } from "../src/effetsAvances.ts";
import { LUTS, verifierProjet } from "../src/projet.ts";

let echecs = 0;
const verifier = (nom, condition, detail = "") => {
  console.log(`${condition ? "OK  " : "RATE"} ${nom}${detail ? ` (${detail})` : ""}`);
  if (!condition) echecs++;
};

// Fond vert : la clé exacte part, la peau et le noir restent.
const vert = { couleur: "#00b140", tolerance: 0.25, douceur: 0.15 };
verifier("la couleur clé exacte est retirée", alphaFondVert(hexVersRgb("#00b140"), vert) === 0);
verifier("un ton de peau reste opaque", alphaFondVert([0.85, 0.62, 0.45], vert) === 1);
verifier("le noir reste opaque", alphaFondVert([0, 0, 0], vert) === 1);
verifier("un vert proche de la clé est retiré", alphaFondVert(hexVersRgb("#00a838"), vert) === 0);
const bord = alphaFondVert([0.2, 0.72, 0.39], vert);
verifier("un pixel de bord est fondu entre 0 et 1", bord > 0 && bord < 1, String(bord));
// Plus de tolérance retire plus de couleurs proches.
const pixel = [0.2, 0.55, 0.2];
verifier(
  "monter la tolérance retire davantage",
  alphaFondVert(pixel, { ...vert, tolerance: 0.6 }) < alphaFondVert(pixel, { ...vert, tolerance: 0.05 }),
);
// La matrice SVG donne le même résultat que le calcul direct.
const m = matriceFondVert(vert);
const alphaMatrice = (px) => Math.min(1, Math.max(0, m[15] * px[0] + m[16] * px[1] + m[17] * px[2] + m[19]));
verifier("la matrice a 20 valeurs", m.length === 20);
verifier("la matrice garde les couleurs du sujet", m[0] === 1 && m[6] === 1 && m[12] === 1);
verifier(
  "la matrice colle au calcul direct",
  [hexVersRgb("#00b140"), [0.85, 0.62, 0.45], [0.2, 0.72, 0.39]].every(
    (px) => Math.abs(alphaMatrice(px) - alphaFondVert(px, vert)) < 1e-9,
  ),
);
verifier("une clé noire ne retire rien", alphaFondVert([0.5, 0.5, 0.5], { couleur: "#000000", tolerance: 0.5, douceur: 0.2 }) === 1);

// Masques : formes, inversion, bornes.
const cercle = masqueCss({ forme: "cercle", x: 50, y: 40, largeur: 70, hauteur: 60, douceur: 10, inverser: false });
verifier("cercle : dégradé radial centré", cercle.image.includes("radial-gradient(ellipse 70% 60% at 50% 40%"));
verifier("cercle : dedans visible, dehors retiré", cercle.image.includes("black 0%") && cercle.image.endsWith("transparent 100%)"));
const cercleInverse = masqueCss({ forme: "cercle", x: 50, y: 50, largeur: 70, hauteur: 70, douceur: 10, inverser: true });
verifier("cercle inversé : dedans retiré, dehors visible", cercleInverse.image.includes("transparent 0%") && cercleInverse.image.endsWith("black 100%)"));
const rect = masqueCss({ forme: "rectangle", x: 50, y: 50, largeur: 80, hauteur: 50, douceur: 10, inverser: false });
verifier("rectangle : deux dégradés croisés", rect.composite === "intersect" && rect.image.split("linear-gradient").length === 3);
const rectInverse = masqueCss({ forme: "rectangle", x: 50, y: 50, largeur: 80, hauteur: 50, douceur: 10, inverser: true });
verifier("rectangle inversé : quatre zones additionnées", rectInverse.composite === "add" && rectInverse.image.split("linear-gradient").length === 5);
const bande = masqueCss({ forme: "bande", x: 50, y: 50, largeur: 100, hauteur: 40, douceur: 0, inverser: false });
verifier("bande sans douceur : bords nets à 30 et 70", bande.image.includes("black 30%") && bande.image.includes("black 70%"));
const coin = masqueCss({ forme: "rectangle", x: 0, y: 0, largeur: 100, hauteur: 100, douceur: 30, inverser: false });
const pourcents = [...coin.image.matchAll(/(-?[\d.]+)%/g)].map((r) => Number(r[1]));
verifier("masque au coin : tous les arrêts entre 0 et 100", pourcents.every((v) => v >= 0 && v <= 100), pourcents.join(","));

// LUT : chaque préréglage du schéma a un nom, une description et un filtre.
verifier("chaque LUT du schéma est au catalogue", LUTS.every((l) => LUT_CATALOGUE[l]?.nom && LUT_CATALOGUE[l]?.filtre));
verifier("sans LUT, pas de filtre", filtreLut(undefined) === undefined);
verifier("noir-profond est en noir et blanc", filtreLut("noir-profond").includes("grayscale(1)"));

// Schéma : un projet avec les trois effets passe, une mauvaise couleur échoue.
const projet = {
  version: 1,
  titre: "Test effets",
  format: "9:16",
  plans: [
    {
      id: "p1",
      duree: 3,
      contenu: { type: "video", src: "https://example.com/video.mp4" },
      lut: "cinema-chaud",
      masque: { forme: "cercle" },
      fondVert: { couleur: "#00b140", fond: "#101820" },
    },
  ],
};
const ok = verifierProjet(projet);
verifier("projet avec lut, masque et fondVert valide", ok.ok, ok.ok ? "" : ok.erreurs.join(" ; "));
if (ok.ok) {
  verifier("les valeurs par défaut sont posées", ok.projet.plans[0].masque.x === 50 && ok.projet.plans[0].fondVert.tolerance === 0.25);
}
const mauvais = verifierProjet({
  ...projet,
  plans: [{ ...projet.plans[0], fondVert: { couleur: "vert" } }],
});
verifier("une couleur clé mal écrite est refusée", !mauvais.ok);

if (echecs) {
  console.error(`${echecs} test(s) raté(s).`);
  process.exit(1);
}
console.log("Tous les tests de l'étape 12 passent.");
