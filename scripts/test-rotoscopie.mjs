// Test de l'étape 27 : rotoscopie simple, contour depuis un masque de
// confiance, fond uni, nettoyage, schéma, exemple.
// Lancer : node scripts/test-rotoscopie.mjs
import {
  appliquerMasqueRgba,
  contourDepuisMasque,
  couleurFondCoins,
  masqueDepuisCategories,
  masqueDepuisFondUni,
  masqueDepuisProbabilites,
  masqueLibreDepuisContours,
  nettoyerMasque,
  partSujet,
  simplifierContour,
} from "../src/rotoscopie.ts";
import { pointsMasqueA } from "../src/sceneLibreLogique.ts";
import { verifierProjet } from "../src/projet.ts";
import { readFileSync } from "node:fs";

let echecs = 0;
const verifier = (nom, condition, detail = "") => {
  console.log(`${condition ? "OK  " : "RATE"} ${nom}${detail ? ` (${detail})` : ""}`);
  if (!condition) echecs++;
};
const proche = (a, b, e = 1.5) => Math.abs(a - b) < e;

// Silhouette synthétique : tête ronde et corps, comme un portrait.
// Confiance douce au bord, un petit bruit séparé, un trou intérieur.
const LARGEUR = 200;
const HAUTEUR = 300;
const silhouette = (decalageX = 0) => {
  const probabilites = new Float32Array(LARGEUR * HAUTEUR);
  for (let y = 0; y < HAUTEUR; y++)
    for (let x = 0; x < LARGEUR; x++) {
      const tete = Math.hypot(x - (100 + decalageX), y - 62) < 34;
      const demiLargeurCorps = 26 + Math.max(0, y - 100) * 0.16;
      const corps = y >= 92 && y < 292 && Math.abs(x - (100 + decalageX)) < demiLargeurCorps;
      let v = tete || corps ? 0.96 : 0.04;
      // Bord doux : confiance moyenne sur un anneau autour de la tête.
      const anneau = Math.abs(Math.hypot(x - (100 + decalageX), y - 62) - 34) < 2;
      if (anneau) v = 0.55;
      // Bruit séparé en haut à gauche, trou dans le corps.
      if (Math.hypot(x - 18, y - 18) < 7) v = 0.95;
      if (Math.hypot(x - (100 + decalageX), y - 180) < 9) v = 0.05;
      probabilites[y * LARGEUR + x] = v;
    }
  return masqueDepuisProbabilites(probabilites, LARGEUR, HAUTEUR);
};

const masque = silhouette();
verifier("part du sujet plausible", partSujet(masque) > 0.18 && partSujet(masque) < 0.34,
  `${(partSujet(masque) * 100).toFixed(1)} % du cadre`);

const propre = nettoyerMasque(masque, { seuil: 0.5 });
verifier("bruit séparé retiré", propre.alpha[18 * LARGEUR + 18] === 0);
verifier("trou intérieur rempli", propre.alpha[180 * LARGEUR + 100] === 255);
verifier("tête gardée", propre.alpha[62 * LARGEUR + 100] === 255);

const contour = contourDepuisMasque(masque, { seuil: 0.5, maxPoints: 80 });
verifier("contour trouvé, 80 points au plus", contour.length >= 12 && contour.length <= 80,
  `${contour.length} points`);
const xs = contour.map((pt) => pt.x);
const ys = contour.map((pt) => pt.y);
verifier("contour couvre la tête en haut", proche(Math.min(...ys), (28 / HAUTEUR) * 100, 2),
  `haut ${Math.min(...ys).toFixed(1)} %`);
verifier("contour couvre le bas du corps", Math.max(...ys) > 95,
  `bas ${Math.max(...ys).toFixed(1)} %`);
verifier("contour centré sur le sujet", proche((Math.min(...xs) + Math.max(...xs)) / 2, 50, 3));
// Aire du polygone proche de la part du sujet nettoyé.
let aire = 0;
for (let i = 0; i < contour.length; i++) {
  const a = contour[i];
  const b = contour[(i + 1) % contour.length];
  aire += a.x * b.y - b.x * a.y;
}
aire = Math.abs(aire) / 2 / 10000;
verifier("aire du contour proche du masque", proche(aire, partSujet(propre), 0.03),
  `contour ${(aire * 100).toFixed(1)} %, masque ${(partSujet(propre) * 100).toFixed(1)} %`);

// Seuil plus haut : sujet plus petit. Resserrement : contour plus étroit.
const contourHaut = contourDepuisMasque(masque, { seuil: 0.9, maxPoints: 80 });
verifier("seuil haut resserre", contourHaut.length >= 3 &&
  Math.max(...contourHaut.map((pt) => pt.y)) <= Math.max(...ys) + 0.01);
const contourResserre = contourDepuisMasque(masque, { seuil: 0.5, retrecir: 4, maxPoints: 80 });
const largeurContour = (c) => Math.max(...c.map((pt) => pt.x)) - Math.min(...c.map((pt) => pt.x));
verifier("retrecir resserre le contour", largeurContour(contourResserre) < largeurContour(contour),
  `${largeurContour(contourResserre).toFixed(1)} % contre ${largeurContour(contour).toFixed(1)} %`);
const contourElargi = contourDepuisMasque(masque, { seuil: 0.5, retrecir: -3, maxPoints: 80 });
verifier("retrecir négatif élargit", largeurContour(contourElargi) > largeurContour(contour));

// Aucun sujet : contour vide, pas de faux positif.
const vide = masqueDepuisProbabilites(new Float32Array(50 * 50).fill(0.02), 50, 50);
verifier("aucun sujet, contour vide", contourDepuisMasque(vide).length === 0);

// Catégories du modèle : classe 1 personne.
const categories = new Uint8Array(10 * 10);
for (let y = 2; y < 8; y++) for (let x = 3; x < 7; x++) categories[y * 10 + x] = 1;
const masqueCategories = masqueDepuisCategories(categories, 10, 10);
verifier("catégories personne", partSujet(masqueCategories) === 0.24);
verifier("contour catégories rectangulaire",
  contourDepuisMasque(masqueCategories, { maxPoints: 20 }).length === 4);

// Fond uni : objet rouge devant un fond vert propre.
const rgba = new Uint8ClampedArray(120 * 90 * 4);
for (let y = 0; y < 90; y++)
  for (let x = 0; x < 120; x++) {
    const j = (y * 120 + x) * 4;
    const objet = Math.hypot(x - 60, y - 45) < 22;
    rgba[j] = objet ? 210 : 30;
    rgba[j + 1] = objet ? 50 : 170;
    rgba[j + 2] = objet ? 45 : 60;
    rgba[j + 3] = 255;
  }
const fond = couleurFondCoins(rgba, 120, 90);
verifier("couleur du fond lue aux coins", fond.g > 150 && fond.r < 60);
const masqueFondUni = masqueDepuisFondUni(rgba, 120, 90);
const contourObjet = contourDepuisMasque(masqueFondUni, { maxPoints: 60 });
verifier("objet fond uni détouré", contourObjet.length >= 8 &&
  proche((Math.min(...contourObjet.map((pt) => pt.x)) + Math.max(...contourObjet.map((pt) => pt.x))) / 2, 50, 3),
  `${contourObjet.length} points`);

// Aperçu alpha : fond transparent, sujet opaque.
const apercu = appliquerMasqueRgba(rgba, nettoyerMasque(masqueFondUni));
verifier("aperçu, fond transparent", apercu[3] === 0);
verifier("aperçu, sujet opaque", apercu[(45 * 120 + 60) * 4 + 3] === 255);

// Simplification bornée.
const cercle = Array.from({ length: 360 }, (_, i) => ({
  x: 50 + 40 * Math.cos((i / 360) * Math.PI * 2),
  y: 50 + 40 * Math.sin((i / 360) * Math.PI * 2),
}));
verifier("simplification à 24 points", simplifierContour(cercle, 24).length <= 24);

// Contours datés vers masque libre animé, interpolation du rendu.
const contours = [0, 2.5, 5].map((t, i) => ({
  t,
  points: contourDepuisMasque(silhouette(i * 14 - 14), { seuil: 0.5, maxPoints: 60 }),
}));
const masqueLibre = masqueLibreDepuisContours(contours, 4);
verifier("masque animé, 3 images clés", masqueLibre?.imagesCles.length === 3);
const milieu = pointsMasqueA(masqueLibre, 1.25);
const centreX = (points) => points.reduce((s, pt) => s + pt.x, 0) / points.length;
verifier("contour interpolé entre deux moments",
  centreX(milieu) > centreX(contours[0].points) && centreX(milieu) < centreX(contours[1].points),
  `centre ${centreX(milieu).toFixed(1)} %`);
verifier("un seul contour, masque fixe",
  masqueLibreDepuisContours([contours[0]], 4)?.imagesCles.length === 0);
verifier("aucun contour, pas de masque", masqueLibreDepuisContours([], 4) === null);

// Schéma : exemple valide, refus clairs.
const exemple = JSON.parse(readFileSync(new URL("../projets/exemple-rotoscopie.json", import.meta.url), "utf8"));
const vExemple = verifierProjet(exemple);
verifier("exemple rotoscopie valide", vExemple.ok, vExemple.ok ? "" : vExemple.erreurs.join(" ; "));

const projetAvec = (elements) => ({
  version: 1,
  titre: "Test rotoscopie",
  format: "9:16",
  pack: "decryptage",
  couleurs: { sombre: "#0b0d12", clair: "#efeeea", accent: "#1f3fe0" },
  plans: [{ id: "libre", duree: 4, contenu: { type: "scene-libre", fond: "sombre", elements } }],
  calques: [],
});
const sujet = (patch = {}) => ({
  id: "sujet",
  type: "video",
  x: 50,
  y: 54,
  largeur: 70,
  hauteur: 80,
  src: "https://example.com/sujet.mp4",
  detourage: { mode: "personne", etat: "a-detourer" },
  ...patch,
});
verifier("sujet vidéo à détourer accepté", verifierProjet(projetAvec([sujet()])).ok);
verifier("détourage sur un texte refusé",
  !verifierProjet(projetAvec([sujet({ type: "texte", texte: "Salut" })])).ok);
verifier("prêt sans contour refusé",
  !verifierProjet(projetAvec([sujet({ detourage: { mode: "personne", etat: "prete" } })])).ok);
verifier("prêt avec contour accepté",
  verifierProjet(projetAvec([sujet({
    detourage: { mode: "personne", etat: "prete" },
    masqueLibre: { points: contour.slice(0, 20), inverser: false, douceur: 4, imagesCles: [] },
  })])).ok);
verifier("masque animé prêt sans image clé refusé",
  !verifierProjet(projetAvec([sujet({
    detourage: { mode: "masque-anime", etat: "prete" },
    masqueLibre: { points: contour.slice(0, 20), inverser: false, douceur: 4, imagesCles: [] },
  })])).ok);
const cinq = Array.from({ length: 5 }, (_, i) => sujet({ id: `sujet-${i}` }));
verifier("5 sujets détourés refusés, plafond 4", !verifierProjet(projetAvec(cinq)).ok);
verifier("ancien projet sans détourage intact",
  verifierProjet(projetAvec([{ id: "titre", type: "texte", texte: "Salut", x: 50, y: 50 }])).ok);

console.log(echecs ? `\n${echecs} échec(s)` : "\nTous les tests rotoscopie passent.");
process.exit(echecs ? 1 : 0);
