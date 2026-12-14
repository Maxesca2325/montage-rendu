// Test de l'étape 31 : texte 3D et formes extrudées.
// Lancer : node scripts/test-extrusion.mjs
import {
  couchesTexteExtrude,
  cotesExtrusion,
  dessinFormeExtrudee,
  echelleProfondeur,
  estExtrude,
  ombrageCouleur,
  pointsForme,
  resserrementFace,
  valeursExtrusion,
  vecteurProfondeur,
} from "../src/extrusion.ts";
import { verifierProjet, schemaExtrusion } from "../src/projet.ts";
import { readFileSync } from "node:fs";

let echecs = 0;
const verifier = (nom, condition, detail = "") => {
  console.log(`${condition ? "OK  " : "RATE"} ${nom}${detail ? ` (${detail})` : ""}`);
  if (!condition) echecs++;
};
const proche = (a, b, e = 0.6) => Math.abs(a - b) < e;

const base = schemaExtrusion.parse({});
const valeurs = valeursExtrusion(base, 0);
verifier("défauts posés", valeurs.epaisseur === 28 && valeurs.forme === "etoile");
verifier("ombre par défaut présente", valeurs.ombre.opacite > 0 && valeurs.ombre.decalageY > 0);

// Vecteur de profondeur : sens selon les rotations, nul de front.
const vDefaut = vecteurProfondeur(valeurs, 1);
verifier("arrière vers la droite et le bas par défaut", vDefaut.x > 0 && vDefaut.y > 0,
  `x ${vDefaut.x.toFixed(1)}, y ${vDefaut.y.toFixed(1)}`);
const vFront = vecteurProfondeur({ ...valeurs, rotationX: 0, rotationY: 0 }, 1);
verifier("face de front, vecteur nul", vFront.x === 0 && vFront.y === 0);
const vGauche = vecteurProfondeur({ ...valeurs, rotationY: 30, rotationX: 0 }, 1);
verifier("rotationY positive pousse l'arrière à gauche", vGauche.x < 0);
verifier("vecteur proportionnel à k", proche(vecteurProfondeur(valeurs, 0.5).x, vDefaut.x / 2, 0.01));
verifier("épaisseur 0, vecteur nul",
  vecteurProfondeur({ ...valeurs, epaisseur: 0 }, 1).x === 0);

// Resserrement de la face et profondeur.
verifier("face resserrée quand elle tourne",
  resserrementFace({ ...valeurs, rotationY: 60 }).x < 0.55);
verifier("resserrement borné", resserrementFace({ ...valeurs, rotationY: 80 }).x >= 0.18);
verifier("profondeur positive agrandit", echelleProfondeur({ ...valeurs, profondeur: 30 }) > 1);
verifier("profondeur négative rapetisse", echelleProfondeur({ ...valeurs, profondeur: -30 }) < 1);

// Couleurs ombrées.
verifier("assombrir", ombrageCouleur("#808080", 0.5) === "#404040");
verifier("éclaircir borné", ombrageCouleur("#f0f0f0", 2) === "#ffffff");
verifier("couleur illisible gardée", ombrageCouleur("rouge", 0.5) === "rouge");

// Tours des formes.
const rect = pointsForme("rectangle", 200, 100, valeurs, 0)[0];
verifier("rectangle, 4 coins", rect.length === 4 && rect[0].x === -100 && rect[0].y === -50);
const rectRond = pointsForme("rectangle", 200, 100, valeurs, 20)[0];
verifier("rectangle arrondi, arcs approchés", rectRond.length === 20);
const cercle = pointsForme("cercle", 200, 200, valeurs)[0];
verifier("cercle, 48 segments", cercle.length === 48);
const anneau = pointsForme("anneau", 200, 200, valeurs);
verifier("anneau, deux tours", anneau.length === 2 && anneau[1][0].y === -50);
const etoile = pointsForme("etoile", 200, 200, valeurs)[0];
verifier("étoile 5 branches, 10 points", etoile.length === 10);
const polygone = pointsForme("polygone", 200, 200, { ...valeurs, branches: 6 })[0];
verifier("polygone 6 côtés", polygone.length === 6 && polygone[0].y === -100);

// Côtés visibles : un rectangle, arrière vers la droite et le bas,
// montre son côté droit et son côté bas, pas le haut ni la gauche.
const cotes = cotesExtrusion(rect, { x: 20, y: 12 }, "#404040", valeurs);
verifier("rectangle, 2 côtés visibles", cotes.length === 2, `${cotes.length} côtés`);
verifier("côté droit présent",
  cotes.some((c) => c.points[0].x === 100 && c.points[1].x === 100));
verifier("côté bas présent",
  cotes.some((c) => c.points[0].y === 50 && c.points[1].y === 50));
verifier("aucun côté de front", cotesExtrusion(rect, { x: 0, y: 0 }, "#404040", valeurs).length === 0);
// Lumière : le côté tourné vers la lumière est plus clair.
const cotesLumiere = cotesExtrusion(rect, { x: 20, y: 12 }, "#808080",
  { ...valeurs, lumiereAngle: 0, lumiereIntensite: 1 });
const droit = cotesLumiere.find((c) => c.points[0].x === 100);
const bas = cotesLumiere.find((c) => c.points[0].y === 50);
verifier("côté vers la lumière plus clair",
  parseInt(droit.couleur.slice(1, 3), 16) > parseInt(bas.couleur.slice(1, 3), 16),
  `droit ${droit.couleur}, bas ${bas.couleur}`);
// Intensité 0 : côtés plats, même couleur partout.
const cotesPlats = cotesExtrusion(rect, { x: 20, y: 12 }, "#808080",
  { ...valeurs, lumiereIntensite: 0 });
verifier("lumière à 0, côtés plats",
  cotesPlats.every((c) => c.couleur === "#808080") &&
  new Set(cotesPlats.map((c) => c.couleur)).size === 1);
// Anneau : le trou montre aussi ses côtés intérieurs.
const dessinAnneau = dessinFormeExtrudee(
  { type: "forme-extrudee", couleur: "#d64545", rayon: 0 },
  { ...valeurs, forme: "anneau" },
  300, 300, 1,
);
verifier("anneau, côtés extérieurs et intérieurs", dessinAnneau.cotes.length > 20,
  `${dessinAnneau.cotes.length} côtés`);
verifier("anneau, face en deux tours", dessinAnneau.face.length === 2);

// Dessin complet d'une étoile : arrière décalé du vecteur, ombre décalée.
const dessin = dessinFormeExtrudee(
  { type: "forme-extrudee", couleur: "#e0a31f", rayon: 0 },
  valeurs,
  360, 360, 1,
);
verifier("arrière décalé du vecteur",
  proche(dessin.arriere[0][0].x - dessin.face[0][0].x, dessin.vecteur.x, 0.01));
verifier("couleur des côtés déduite plus sombre que la face",
  dessin.couleurFace === "#e0a31f" && dessin.couleurArriere !== dessin.couleurFace);
verifier("biseau présent par défaut", dessin.biseau !== null);
verifier("biseau coupé à 0",
  dessinFormeExtrudee({ type: "forme-extrudee", couleur: "#e0a31f", rayon: 0 },
    { ...valeurs, biseau: 0 }, 360, 360, 1).biseau === null);
verifier("ombre décalée sous la forme",
  dessin.ombrePoints[0][0].y > dessin.arriere[0][0].y);
// Rectangle et cercle extrudés gardent leur forme de type.
verifier("rectangle extrudé garde sa forme",
  dessinFormeExtrudee({ type: "rectangle", couleur: "#123456", rayon: 0 },
    valeurs, 200, 100, 1).face[0].length === 4);

// Couches du texte : bornées, de l'arrière sombre à la face claire.
const couches = couchesTexteExtrude(
  { type: "texte", couleur: "#efeeea" },
  { ...valeurs, epaisseur: 36, couleurCote: "#1f3fe0" },
  1,
);
verifier("texte, couches plus face", couches.length === 13, `${couches.length} couches`);
verifier("dernière couche, la face au centre",
  couches.at(-1).decalage.x === 0 && couches.at(-1).couleur === "#efeeea");
verifier("première couche, la plus décalée",
  Math.abs(couches[0].decalage.x) > Math.abs(couches[1].decalage.x));
const couchesMax = couchesTexteExtrude(
  { type: "texte", couleur: "#efeeea" },
  { ...valeurs, epaisseur: 160 },
  1,
);
verifier("couches bornées à 29 face comprise", couchesMax.length === 29);
verifier("texte de front, une seule couche",
  couchesTexteExtrude({ type: "texte", couleur: "#efeeea" },
    { ...valeurs, rotationX: 0, rotationY: 0 }, 1).length === 1);

// Images clés : interpolation, champ absent vaut la base.
const anime = schemaExtrusion.parse({
  epaisseur: 30,
  rotationY: -10,
  imagesCles: [
    { t: 0, rotationY: 40 },
    { t: 2, rotationY: -20, courbe: "lineaire" },
  ],
});
verifier("image clé de départ", valeursExtrusion(anime, 0).rotationY === 40);
verifier("milieu interpolé", proche(valeursExtrusion(anime, 1).rotationY, 10, 0.01));
verifier("épaisseur de base gardée pendant l'animation",
  valeursExtrusion(anime, 1).epaisseur === 30);
verifier("après la dernière image", valeursExtrusion(anime, 5).rotationY === -20);

// Schéma : refus propres, projets existants intacts.
const projet = JSON.parse(readFileSync("projets/exemple-texte-3d-extrusion.json", "utf8"));
verifier("exemple de preuve valide", verifierProjet(projet).ok);
const ancien = JSON.parse(readFileSync("projets/exemple-ressorts-physique.json", "utf8"));
verifier("ancien exemple toujours valide", verifierProjet(ancien).ok);
verifier("estExtrude, forme extrudée sans champ",
  estExtrude({ type: "forme-extrudee" }) && !estExtrude({ type: "texte" }));

const avecElement = (element) => ({
  titre: "Test", format: "9:16", version: 1, pack: "decryptage",
  couleurs: { accent: "#1f3fe0", clair: "#efeeea", sombre: "#0b0d12" },
  calques: [],
  plans: [{
    id: "p1", duree: 3,
    contenu: { type: "scene-libre", fond: "sombre", elements: [element] },
  }],
});
verifier("extrusion sur une ligne refusée",
  !verifierProjet(avecElement({
    id: "l", type: "ligne", x: 10, y: 10, x2: 90, y2: 90,
    extrusion: { epaisseur: 20 },
  })).ok);
verifier("courbure et extrusion refusées ensemble",
  !verifierProjet(avecElement({
    id: "t", type: "texte", texte: "Titre",
    deformation: { courbure: 40 },
    extrusion: { epaisseur: 20 },
  })).ok);
verifier("texte extrudé trop de lignes refusé",
  !verifierProjet(avecElement({
    id: "t", type: "texte", texte: "a\nb\nc\nd\ne",
    extrusion: { epaisseur: 20 },
  })).ok);
verifier("forme extrudée sans champ acceptée",
  verifierProjet(avecElement({
    id: "f", type: "forme-extrudee", x: 50, y: 50, largeur: 40, hauteur: 22,
  })).ok);
const trop = avecElement({ id: "f0", type: "forme-extrudee" });
trop.plans[0].contenu.elements = Array.from({ length: 41 }, (_, i) => ({
  id: `f${i}`, type: "forme-extrudee", x: 50, y: 50, largeur: 10, hauteur: 6,
}));
verifier("plafond de 40 éléments extrudés", !verifierProjet(trop).ok);

console.log(echecs ? `\n${echecs} échec(s)` : "\nTous les tests passent");
process.exit(echecs ? 1 : 0);
