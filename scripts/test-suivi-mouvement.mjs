// Test de l'étape 26 : suivi de mouvement par corrélation de motif,
// piste réutilisable, collage des éléments, schéma.
// Lancer : node scripts/test-suivi-mouvement.mjs
import { creerSuiveur, imagesClesDepuisPiste, lisserPiste, niveauxGris, pasSuivant, simplifierPiste, suivreSequence } from "../src/suiviMouvement.ts";
import { pointPisteA, sceneAplatie } from "../src/sceneLibreLogique.ts";
import { verifierProjet } from "../src/projet.ts";
import { readFileSync } from "node:fs";

let echecs = 0;
const verifier = (nom, condition, detail = "") => {
  console.log(`${condition ? "OK  " : "RATE"} ${nom}${detail ? ` (${detail})` : ""}`);
  if (!condition) echecs++;
};
const proche = (a, b, e = 0.6) => Math.abs(a - b) < e;

// Images synthétiques : fond texturé fixe, carré texturé qui bouge.
// Le fond et le carré ont un motif déterministe, sans hasard.
const LARGEUR = 180;
const HAUTEUR = 320;
const fondPixel = (x, y) => 70 + ((x * 7 + y * 13) % 23) + ((x + y) % 5) * 4;
const carrePixel = (dx, dy) => 190 + ((dx * 11 + dy * 5) % 45) - (Math.abs(dx) < 3 && Math.abs(dy) < 3 ? 90 : 0);
const imageAvecCarre = (cx, cy, lumiere = 0, carre = true) => {
  const pixels = new Uint8ClampedArray(LARGEUR * HAUTEUR);
  for (let y = 0; y < HAUTEUR; y++) {
    for (let x = 0; x < LARGEUR; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const v = carre && Math.abs(dx) <= 11 && Math.abs(dy) <= 11
        ? carrePixel(dx, dy)
        : fondPixel(x, y);
      pixels[y * LARGEUR + x] = Math.max(0, Math.min(255, v + lumiere));
    }
  }
  return { largeur: LARGEUR, hauteur: HAUTEUR, pixels };
};
const enPourcent = (px, py) => ({ x: (px / LARGEUR) * 100, y: (py / HAUTEUR) * 100 });

// Déplacement régulier en diagonale, 21 images.
const chemin = Array.from({ length: 21 }, (_, i) => ({ px: 36 + i * 4, py: 200 - i * 5 }));
const images = chemin.map((pt) => imageAvecCarre(pt.px, pt.py));
const depart = enPourcent(chemin[0].px, chemin[0].py);
const resultats = suivreSequence(images, depart);
const erreurs = resultats.map((r, i) => {
  const attendu = enPourcent(chemin[i].px, chemin[i].py);
  return Math.hypot(r.x - attendu.x, r.y - attendu.y);
});
verifier("suivi synthétique : tous les points trouvés", resultats.every((r) => r.trouve));
verifier("suivi synthétique : erreur moyenne sous 0,6 % du cadre",
  erreurs.reduce((a, b) => a + b, 0) / erreurs.length < 0.6,
  `moyenne ${(erreurs.reduce((a, b) => a + b, 0) / erreurs.length).toFixed(3)} %`);
verifier("suivi synthétique : erreur maximum sous 1,2 % du cadre",
  Math.max(...erreurs) < 1.2, `max ${Math.max(...erreurs).toFixed(3)} %`);
verifier("confiance forte sur un motif net",
  resultats.slice(1).every((r) => r.confiance > 0.7),
  `min ${Math.min(...resultats.slice(1).map((r) => r.confiance)).toFixed(2)}`);

// Bruit différent à chaque image, comme une compression vidéo.
const imagesBruit = images.map((image, i) => {
  const pixels = new Uint8ClampedArray(image.pixels);
  for (let j = 0; j < pixels.length; j++) {
    pixels[j] += ((j * 31 + i * 17) % 25) - 12;
  }
  return { ...image, pixels };
});
const resultatsBruit = suivreSequence(imagesBruit, depart);
const erreursBruit = resultatsBruit.map((r, i) => {
  const attendu = enPourcent(chemin[i].px, chemin[i].py);
  return Math.hypot(r.x - attendu.x, r.y - attendu.y);
});
verifier("suivi avec bruit : points trouvés, erreur max sous 1,2 %",
  resultatsBruit.every((r) => r.trouve) && Math.max(...erreursBruit) < 1.2,
  `max ${Math.max(...erreursBruit).toFixed(3)} %`);

// Changement global de lumière : la corrélation normalisée tient.
const imagesLumiere = chemin.map((pt, i) => imageAvecCarre(pt.px, pt.py, i * 2));
const resultatsLumiere = suivreSequence(imagesLumiere, depart);
const dernierLumiere = resultatsLumiere[resultatsLumiere.length - 1];
const attenduDernier = enPourcent(chemin[20].px, chemin[20].py);
verifier("suivi sous lumière qui monte",
  dernierLumiere.trouve && proche(dernierLumiere.x, attenduDernier.x, 1.2) && proche(dernierLumiere.y, attenduDernier.y, 1.2));

// Point perdu : le carré disparaît, la confiance tombe et on le dit.
const suiveur = creerSuiveur(images[0], depart);
pasSuivant(suiveur, images[1]);
const perdu = pasSuivant(suiveur, imageAvecCarre(0, 0, 0, false));
verifier("point disparu : perdu dit, confiance basse", !perdu.trouve && perdu.confiance < 0.35,
  `confiance ${perdu.confiance.toFixed(2)}`);

// Retour du point près de la dernière position : retrouvé.
const revenu = pasSuivant(suiveur, images[2]);
verifier("point revenu : retrouvé", revenu.trouve);

// Niveaux de gris depuis RGBA.
const gris = niveauxGris(new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 255, 255]), 2, 1);
verifier("niveaux de gris", gris.pixels[0] > gris.pixels[1] && gris.pixels[0] < 100);

// Piste : interpolation, bords gardés, échelle.
const piste = {
  id: "p1", nom: "", source: "manuelle", etat: "prete", rayonMotif: 8, rayonRecherche: 18, pasAnalyse: 0.1,
  points: [
    { t: 0, x: 10, y: 20, confiance: 1, echelle: 1 },
    { t: 2, x: 50, y: 60, confiance: 0.5, echelle: 2 },
  ],
};
const milieu = pointPisteA(piste, 1);
verifier("point de piste au milieu", milieu.x === 30 && milieu.y === 40 && milieu.echelle === 1.5);
verifier("point de piste avant et après : bords gardés",
  pointPisteA(piste, -1).x === 10 && pointPisteA(piste, 9).x === 50);

// Lissage : le tremblement baisse, les bords restent.
const tremblante = Array.from({ length: 11 }, (_, i) => ({
  t: i * 0.1, x: 50 + (i % 2 ? 2 : -2), y: 50,
}));
const lissee = lisserPiste(tremblante, 0.8, 5);
verifier("lissage calme le tremblement",
  Math.max(...lissee.slice(2, 9).map((pt) => Math.abs(pt.x - 50))) < 1);
verifier("lissage garde les moments", lissee.every((pt, i) => pt.t === tremblante[i].t));

// Simplification et conversion en images clés, plafond 50.
const dense = Array.from({ length: 301 }, (_, i) => ({
  t: i / 10, x: 10 + i * 0.25, y: 50 + Math.sin(i / 18) * 12,
}));
const simple = simplifierPiste(dense, 50);
verifier("piste dense simplifiée sous 50 points", simple.length <= 50, `${simple.length} points`);
verifier("simplification garde les bords",
  simple[0].t === 0 && simple[simple.length - 1].t === 30);
const cles = imagesClesDepuisPiste({ ...piste, points: dense }, { x: 10, y: 50 }, { x: 0, y: -10 });
verifier("conversion en images clés sous 50 clés", cles.length <= 50 && cles[0].courbe === "lineaire");
verifier("première clé amène le centre sur le point plus décalage",
  proche(10 + cles[0].x, 10, 0.01) && proche(50 + cles[0].y, 40, 0.01));

// Exemple de l'étape 26 : piste réutilisée par quatre éléments.
const exemple = JSON.parse(readFileSync(new URL("../projets/exemple-suivi-mouvement.json", import.meta.url), "utf8"));
const ok = verifierProjet(exemple);
verifier("exemple suivi de mouvement valide", ok.ok, ok.ok ? "" : ok.erreurs.join(" ; "));
if (ok.ok) {
  const plan = ok.projet.plans[0];
  const c = plan.contenu;
  const platsA = (t) => sceneAplatie(c.elements, c.camera, t, 9 / 16, {
    dureePlan: plan.duree, pistesSuivi: c.pistesSuivi,
  });
  const balle = (t) => platsA(t).find((e) => e.element.id === "balle-dessin");
  verifier("la balle dessinée est sur le point suivi à 0 s, 2,5 s et 5 s",
    proche(balle(0).x, 18, 0.01) && proche(balle(2.5).x, 58, 0.01) && proche(balle(5).y, 76, 0.01));
  const etiquette = platsA(2.5).find((e) => e.element.id === "etiquette");
  verifier("l'étiquette suit avec son décalage", proche(etiquette.x, 58, 0.01) && proche(etiquette.y, 36, 0.01));
  const fleche = platsA(2.5).find((e) => e.element.id === "fleche-balle");
  verifier("le départ de la flèche suit, la pointe vise le point",
    proche(fleche.x, 70, 0.01) && proche(fleche.x2, 58, 0.01) && proche(fleche.y2, 52, 0.01));
  const image1 = JSON.stringify(platsA(1.37));
  platsA(4.9);
  verifier("déterministe : même instant, même image", JSON.stringify(platsA(1.37)) === image1);
}

// Schéma : refus clairs.
const projetScene = (elements, extra = {}) => ({
  version: 1, titre: "Test suivi", format: "9:16",
  plans: [{ id: "p", duree: 4, contenu: { type: "scene-libre", fond: "sombre", elements, ...extra } }],
  calques: [],
});
const pisteOk = { id: "piste-1", points: [{ t: 0, x: 20, y: 30 }, { t: 2, x: 60, y: 40 }] };
verifier("collage vers une piste existante accepté", verifierProjet(projetScene(
  [{ id: "a", type: "texte", texte: "Ici", suivi: { piste: "piste-1", decalageY: -10 } }],
  { pistesSuivi: [pisteOk] },
)).ok);
verifier("piste introuvable refusée", !verifierProjet(projetScene(
  [{ id: "a", type: "texte", texte: "Ici", suivi: { piste: "absente" } }],
  { pistesSuivi: [pisteOk] },
)).ok);
verifier("suivi et parent ensemble refusés", !verifierProjet(projetScene(
  [
    { id: "a", type: "cercle" },
    { id: "b", type: "texte", texte: "Ici", parent: "a", suivi: { piste: "piste-1" } },
  ],
  { pistesSuivi: [pisteOk] },
)).ok);
verifier("suivi dans un groupe refusé", !verifierProjet(projetScene(
  [{ id: "g", type: "groupe", enfants: [{ id: "a", type: "texte", texte: "Ici", suivi: { piste: "piste-1" } }] }],
  { pistesSuivi: [pisteOk] },
)).ok);
verifier("points de piste en désordre refusés", !verifierProjet(projetScene(
  [{ id: "a", type: "cercle" }],
  { pistesSuivi: [{ id: "piste-1", points: [{ t: 2, x: 1, y: 1 }, { t: 1, x: 2, y: 2 }] }] },
)).ok);
verifier("piste à analyser sans vidéo de fond refusée", !verifierProjet(projetScene(
  [{ id: "a", type: "texte", texte: "Ici", suivi: { piste: "piste-1" } }],
  { pistesSuivi: [{ ...pisteOk, etat: "a-analyser", depart: { t: 0, x: 20, y: 30 } }] },
)).ok);
verifier("vidéo de fond et piste à analyser acceptées", verifierProjet(projetScene(
  [{ id: "a", type: "texte", texte: "Ici", suivi: { piste: "piste-1" } }],
  {
    videoFond: { src: "https://example.com/video.mp4", debutSource: 1.5, vitesse: 1, volume: 0 },
    pistesSuivi: [{ ...pisteOk, etat: "a-analyser", depart: { t: 0, x: 20, y: 30 } }],
  },
)).ok);
verifier("caméra et vidéo de fond ensemble refusées", !verifierProjet(projetScene(
  [{ id: "a", type: "cercle" }],
  {
    videoFond: { src: "https://example.com/video.mp4" },
    camera: { imagesCles: [{ t: 0, zoom: 1 }, { t: 2, zoom: 2 }] },
  },
)).ok);
verifier("ancien projet sans suivi inchangé", verifierProjet(projetScene(
  [{ id: "a", type: "texte", texte: "Comme avant" }],
)).ok);

console.log(echecs ? `\n${echecs} échec(s)` : "\nTout passe");
process.exit(echecs ? 1 : 0);
