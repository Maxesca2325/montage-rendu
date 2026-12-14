// Test de l'étape 13 sur des données dont on connaît la vérité : rotation,
// couleurs de la scène, épaisseur du texte, taille des lettres, échelle d'un
// modèle, et le schéma du plan 3D.
// Lancer : node scripts/test-3d.mjs
import {
  FORMES_3D_CATALOGUE,
  couleursScene,
  echelleModele,
  epaisseurTexteCss,
  flottement3D,
  rotation3D,
  tailleTexte3D,
} from "../src/scene3d.ts";
import { FORMES_3D, verifierProjet } from "../src/projet.ts";

let echecs = 0;
const verifier = (nom, condition, detail = "") => {
  console.log(`${condition ? "OK  " : "RATE"} ${nom}${detail ? ` (${detail})` : ""}`);
  if (!condition) echecs++;
};
const proche = (a, b) => Math.abs(a - b) < 1e-9;

// Rotation : à 0,25 tour par seconde, un tour complet prend 4 s.
verifier("au départ, pas de rotation", rotation3D(0, 0.25).y === 0 && rotation3D(0, 0.25).x === 0);
verifier("après 4 s à 0,25 tour par seconde, un tour complet", proche(rotation3D(4, 0.25).y, 2 * Math.PI));
verifier("après 1 s à 0,25, un quart de tour", proche(rotation3D(1, 0.25).y, Math.PI / 2));
verifier("vitesse 0 : la forme ne tourne pas", rotation3D(10, 0).y === 0 && rotation3D(10, 0).x === 0);
verifier("vitesse négative : rotation dans l'autre sens", rotation3D(1, -0.25).y < 0);
verifier("le basculement est plus doux que le tour", Math.abs(rotation3D(2, 0.25).x) < Math.abs(rotation3D(2, 0.25).y));
verifier("un instant négatif est ramené au départ", rotation3D(-3, 0.25).y === 0);

// Flottement : borné et nul au départ.
verifier("flottement nul au départ", flottement3D(0) === 0);
verifier("flottement borné", [0.5, 1, 1.7, 3.2].every((t) => Math.abs(flottement3D(t)) <= 0.08));

// Couleurs : celles du projet, forme visible sur chaque fond.
const couleurs = { accent: "#1f3fe0", clair: "#efeeea", sombre: "#0b0d12" };
const base = { type: "3d", forme: "cube", texte: "", fond: "sombre", taille: 1, vitesseRotation: 0.25, ombre: true };
const sombre = couleursScene(base, couleurs);
verifier("fond sombre : forme accent, texte clair", sombre.fond === couleurs.sombre && sombre.forme === couleurs.accent && sombre.texte === couleurs.clair);
const clair = couleursScene({ ...base, fond: "clair" }, couleurs);
verifier("fond clair : texte sombre", clair.fond === couleurs.clair && clair.texte === couleurs.sombre);
const accent = couleursScene({ ...base, fond: "accent" }, couleurs);
verifier("fond accent : forme claire pour rester visible", accent.forme === couleurs.clair && accent.texte === couleurs.clair);
const choisie = couleursScene({ ...base, fond: "accent", couleur: "#e0a31f" }, couleurs);
verifier("couleur choisie : elle gagne sur les couleurs du projet", choisie.forme === "#e0a31f");

// Épaisseur du texte : une couche par pixel, plus l'ombre douce.
const epaisseur = epaisseurTexteCss("#1f3fe0", 10);
verifier("épaisseur : 10 couches plus l'ombre douce", epaisseur.split(", ").length === 11);
verifier("épaisseur : première couche à 1 px", epaisseur.startsWith("0 1px 0 #1f3fe0"));
verifier("épaisseur : ombre douce floue en dernier", epaisseur.endsWith("rgba(0,0,0,0.45)"));
verifier("épaisseur 0 : seulement l'ombre douce", epaisseurTexteCss("#000000", 0).split(", ").length === 1);

// Taille des lettres : pleine taille en court, plus petite en long, jamais illisible.
verifier("texte court en 9:16 : pleine taille", tailleTexte3D("Cube", true) === 104);
verifier("texte court en 16:9 : taille adaptée", tailleTexte3D("Cube", false) === 84);
verifier("texte long : lettres plus petites", tailleTexte3D("Un texte beaucoup plus long", true) < 104);
verifier("texte très long : jamais sous 40", tailleTexte3D("x".repeat(60), true) === 40);

// Échelle d'un modèle : le plus grand côté arrive à 2,3 fois la taille.
verifier("modèle de côté 4,6 à taille 1 : échelle 0,5", proche(echelleModele(4.6, 1), 0.5));
verifier("taille 2 double l'échelle", proche(echelleModele(4.6, 2), 1));
verifier("modèle sans taille connue : échelle 1", echelleModele(0, 1) === 1 && echelleModele(Number.NaN, 1) === 1);

// Catalogue : chaque forme du schéma a un nom et une description.
verifier("chaque forme du schéma est au catalogue", FORMES_3D.every((f) => FORMES_3D_CATALOGUE[f]?.nom && FORMES_3D_CATALOGUE[f]?.description));

// Schéma : un plan 3D minimal passe avec ses valeurs par défaut, les fautes échouent.
const projet = {
  version: 1,
  titre: "Test 3D",
  format: "9:16",
  plans: [{ id: "p1", duree: 3, contenu: { type: "3d" } }],
};
const ok = verifierProjet(projet);
verifier("plan 3D minimal valide", ok.ok, ok.ok ? "" : ok.erreurs.join(" ; "));
if (ok.ok) {
  const c = ok.projet.plans[0].contenu;
  verifier(
    "valeurs par défaut posées",
    c.type === "3d" && c.forme === "cube" && c.texte === "" && c.fond === "sombre" && c.taille === 1 && c.vitesseRotation === 0.25 && c.ombre === true,
  );
}
const complet = verifierProjet({
  ...projet,
  plans: [
    {
      id: "p1",
      duree: 3,
      contenu: {
        type: "3d",
        forme: "anneau",
        texte: "Bonjour",
        couleur: "#e0a31f",
        fond: "clair",
        taille: 1.5,
        vitesseRotation: -0.5,
        ombre: false,
        modele: "https://example.com/modele.glb",
      },
    },
  ],
});
verifier("plan 3D complet avec modèle valide", complet.ok, complet.ok ? "" : complet.erreurs.join(" ; "));
verifier("une forme inconnue est refusée", !verifierProjet({ ...projet, plans: [{ id: "p1", duree: 3, contenu: { type: "3d", forme: "etoile" } }] }).ok);
verifier("une couleur mal écrite est refusée", !verifierProjet({ ...projet, plans: [{ id: "p1", duree: 3, contenu: { type: "3d", couleur: "bleu" } }] }).ok);
verifier("une vitesse trop grande est refusée", !verifierProjet({ ...projet, plans: [{ id: "p1", duree: 3, contenu: { type: "3d", vitesseRotation: 5 } }] }).ok);
verifier("un texte trop long est refusé", !verifierProjet({ ...projet, plans: [{ id: "p1", duree: 3, contenu: { type: "3d", texte: "x".repeat(61) } }] }).ok);

if (echecs) {
  console.error(`${echecs} test(s) raté(s).`);
  process.exit(1);
}
console.log("Tous les tests de l'étape 13 passent.");
