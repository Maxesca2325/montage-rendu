// Test de l'étape 15 : courbes, valeurs d'élément, ordre, schéma scène libre.
// Lancer : node scripts/test-scene-libre.mjs
import { COURBES_LIBRES, aplatirElements, arriveeTrait, clipRevelation, compterElements, elementsTries, longueurTrace, progression, texteCompteur, unitesVisibles, valeursElement } from "../src/sceneLibreLogique.ts";
import { verifierProjet } from "../src/projet.ts";
import { readFileSync } from "node:fs";

let echecs = 0;
const verifier = (nom, condition, detail = "") => {
  console.log(`${condition ? "OK  " : "RATE"} ${nom}${detail ? ` (${detail})` : ""}`);
  if (!condition) echecs++;
};
const proche = (a, b, e = 1e-6) => Math.abs(a - b) < e;

for (const nom of ["entree", "sortie", "standard", "lineaire"]) {
  verifier(`courbe ${nom} : 0 au départ, 1 à la fin`, COURBES_LIBRES[nom](0) === 0 && COURBES_LIBRES[nom](1) === 1);
  verifier(`courbe ${nom} : croissante`, [0.2, 0.5, 0.8].every((t, i, a) => i === 0 || COURBES_LIBRES[nom](t) > COURBES_LIBRES[nom](a[i - 1])));
}
verifier("linéaire au milieu vaut 0,5", proche(COURBES_LIBRES.lineaire(0.5), 0.5));
verifier("entrée rapide : plus de la moitié à mi-parcours", COURBES_LIBRES.entree(0.5) > 0.5);

const cles = [
  { t: 0, x: 0, y: 10, echelle: 0, rotation: 0, opacite: 0, courbe: "standard" },
  { t: 2, x: 40, y: 0, echelle: 1, rotation: 90, opacite: 1, courbe: "lineaire" },
];
verifier("avant la première clé : valeurs de la première", valeursElement(cles, -1).y === 10);
verifier("après la dernière clé : valeurs de la dernière", valeursElement(cles, 5).x === 40);
const milieu = valeursElement(cles, 1);
verifier("au milieu en linéaire : moitié du chemin", proche(milieu.x, 20) && proche(milieu.opacite, 0.5) && proche(milieu.rotation, 45));
verifier("sans clé : valeurs neutres", valeursElement([], 1).echelle === 1 && valeursElement([], 1).opacite === 1);

const el = (id, ordre) => ({ id, ordre });
verifier("ordre d'empilement trié, écriture départage",
  elementsTries([el("b", 1), el("a", 0), el("c", 1)]).map((e) => e.id).join("") === "abc");
verifier("arrivée de trait par défaut", arriveeTrait({ x: 20, y: 50, largeur: 40 }).x2 === 40);
verifier("arrivée de trait donnée", arriveeTrait({ x: 20, y: 50, largeur: 40, x2: 80, y2: 30 }).y2 === 30);

const exemple = JSON.parse(readFileSync(new URL("../projets/exemple-scene-libre.json", import.meta.url), "utf8"));
const ok = verifierProjet(exemple);
verifier("exemple scène libre valide", ok.ok, ok.ok ? "" : ok.erreurs.join(" ; "));
if (ok.ok) {
  const c = ok.projet.plans[0].contenu;
  verifier("éléments libres de l'exemple", c.type === "scene-libre" && c.elements.length >= 4);
  verifier("défauts remplis", c.elements[0].ordre === 0 && c.elements[0].gras === true);
}
const fautif = structuredClone(exemple);
fautif.plans[0].contenu.elements[0].type = "etoile";
verifier("type d'élément inconnu refusé", !verifierProjet(fautif).ok);
const vide = structuredClone(exemple);
vide.plans[0].contenu.elements = [];
verifier("scène sans élément refusée", !verifierProjet(vide).ok);

// Étape 16.
verifier("progression avant le début vaut 0", progression(0.5, { debut: 1, duree: 2, courbe: "lineaire" }) === 0);
verifier("progression au milieu linéaire vaut 0,5", proche(progression(2, { debut: 1, duree: 2, courbe: "lineaire" }), 0.5));
verifier("progression après la fin vaut 1", progression(9, { debut: 1, duree: 2, courbe: "standard" }) === 1);
verifier("sans réglage, progression 1", progression(0, undefined) === 1);
verifier("longueur de tracé en L", longueurTrace([{x:0,y:0},{x:3,y:0},{x:3,y:4}]) === 7);
verifier("lettres visibles", unitesVisibles("abcde", "lettre", 1, 0.1, 1.25) === 3);
verifier("mots visibles", unitesVisibles("un deux trois", "mot", 0, 0.5, 0.6) === 2);
verifier("texte sans mode : tout visible", unitesVisibles("abc", "aucun", 5, 0.1, 0) === 3);
const comp = { de: 0, a: 100, debut: 0, duree: 2, decimales: 0, prefixe: "", suffixe: " %", courbe: "lineaire" };
verifier("compteur au milieu", texteCompteur(comp, 1) === "50 %");
verifier("compteur à la fin", texteCompteur(comp, 3) === "100 %");
verifier("clip révélation gauche à moitié", clipRevelation("gauche", 0.5) === "inset(0 50% 0 0)");
verifier("clip révélation complète", clipRevelation("bas", 1) === "inset(0% 0 0 0)");

// Étape 20 : parentage et précompositions.
const base = (id, extra = {}) => ({
  id, type: "rectangle", x: 50, y: 50, largeur: 20, hauteur: 10, couleur: "#efeeea",
  texte: "", tailleTexte: 64, gras: true, epaisseur: 8, rayon: 0, points: [],
  texteMode: "aucun", texteDebut: 0, textePas: 0.06, ordre: 0, imagesCles: [], enfants: [], ...extra,
});
const plat = (elements, id, t = 0, rapport = 1) => aplatirElements(elements, t, rapport).find((e) => e.element.id === id);

// Sans parent ni groupe : position inchangée, comme avant l'étape 20.
const libre = plat([base("a", { x: 30, y: 40 })], "a");
verifier("élément libre inchangé", libre.x === 30 && libre.y === 40 && libre.echelle === 1);

// Enfant parenté : décalage depuis le centre du parent, qui bouge.
const famille = [
  base("parent", { x: 20, y: 30, imagesCles: [
    { t: 0, x: 0, y: 0, echelle: 1, rotation: 0, opacite: 1, courbe: "lineaire" },
    { t: 2, x: 40, y: 10, echelle: 2, rotation: 0, opacite: 0.5, courbe: "lineaire" },
  ] }),
  base("enfant", { parent: "parent", x: 10, y: -5 }),
];
const enfantDebut = plat(famille, "enfant", 0);
verifier("enfant posé par rapport au parent", enfantDebut.x === 30 && enfantDebut.y === 25);
const enfantFin = plat(famille, "enfant", 2);
verifier("enfant suit le parent et son échelle", enfantFin.x === 80 && enfantFin.y === 30 && enfantFin.echelle === 2 && enfantFin.opacite === 0.5);

// Parent qui tourne : l'enfant tourne autour de lui (rapport 1 pour lire simple).
const orbite = [
  base("centre", { x: 50, y: 50, imagesCles: [{ t: 0, x: 0, y: 0, echelle: 1, rotation: 90, opacite: 1, courbe: "lineaire" }] }),
  base("lune", { parent: "centre", x: 20, y: 0 }),
];
const lune = plat(orbite, "lune");
verifier("enfant en orbite quand le parent tourne", proche(lune.x, 50, 1e-9) && proche(lune.y, 70, 1e-9) && lune.rotation === 90);

// Chaîne de parents : petit-enfant suit les deux.
const chaine = [base("gp", { x: 10, y: 10 }), base("p", { parent: "gp", x: 5, y: 5 }), base("e", { parent: "p", x: 5, y: 0 })];
verifier("chaîne de parentage", plat(chaine, "e").x === 20 && plat(chaine, "e").y === 15);

// Groupe : les enfants bougent d'un bloc avec les images clés du groupe,
// chacun garde les siennes. Le groupe lui-même ne se dessine pas.
const groupe = [base("bloc", { type: "groupe", x: 50, y: 40, imagesCles: [
    { t: 0, x: 0, y: 0, echelle: 1, rotation: 0, opacite: 1, courbe: "lineaire" },
    { t: 2, x: -20, y: 0, echelle: 1, rotation: 0, opacite: 0, courbe: "lineaire" },
  ], enfants: [
    base("fond", { x: 0, y: 0, ordre: 0 }),
    base("mot", { type: "texte", x: 0, y: -4, ordre: 1, imagesCles: [{ t: 0, x: 0, y: 8, echelle: 1, rotation: 0, opacite: 1, courbe: "lineaire" }] }),
  ] })];
verifier("groupe non dessiné, enfants dessinés", aplatirElements(groupe, 0, 1).length === 2);
verifier("enfant de groupe au centre du groupe", plat(groupe, "fond", 0).x === 50 && plat(groupe, "fond", 0).y === 40);
verifier("enfant garde ses images clés dans le groupe", plat(groupe, "mot", 0).y === 44);
const fondFin = plat(groupe, "fond", 2);
verifier("groupe déplace et efface ses enfants d'un bloc", fondFin.x === 30 && fondFin.opacite === 0);
verifier("compter les éléments avec les enfants", compterElements(groupe) === 3);

// Groupe dans un groupe, et parentage à l'intérieur d'un groupe.
const imbrique = [base("g1", { type: "groupe", x: 50, y: 50, enfants: [
  base("g2", { type: "groupe", x: 10, y: 0, enfants: [base("dedans", { x: 5, y: 5 })] }),
  base("suiveur", { parent: "g2", x: 0, y: 10 }),
] })];
verifier("groupe imbriqué", plat(imbrique, "dedans").x === 65 && plat(imbrique, "dedans").y === 55);
verifier("parentage dans un groupe", plat(imbrique, "suiveur").x === 60 && plat(imbrique, "suiveur").y === 60);

// Flèche parentée : départ et arrivée suivent le parent.
const fleche = [base("p2", { x: 50, y: 50 }), base("f", { type: "fleche", parent: "p2", x: -10, y: 0, x2: 10, y2: 5 })];
const f = plat(fleche, "f");
verifier("flèche parentée, arrivée suivie", f.x === 40 && f.x2 === 60 && f.y2 === 55);

// Empilement : les enfants restent à l'endroit d'ordre de leur groupe.
const pile = [
  base("dessus", { ordre: 5 }),
  base("bloc2", { type: "groupe", ordre: 1, enfants: [base("enfant-haut", { ordre: 99 })] }),
  base("dessous", { ordre: 0 }),
];
verifier("empilement du groupe respecté",
  aplatirElements(pile, 0, 1).map((e) => e.element.id).join(",") === "dessous,enfant-haut,dessus");

// Validation : cycle, parent inconnu, soi-même, groupe vide, doublon.
const projetScene = (elements) => ({
  version: 1, titre: "Test", format: "9:16",
  plans: [{ id: "p1", duree: 3, contenu: { type: "scene-libre", fond: "sombre", elements } }],
  calques: [],
});
verifier("cycle de parentage refusé", !verifierProjet(projetScene([
  { id: "a", type: "cercle", parent: "b" }, { id: "b", type: "cercle", parent: "a" },
])).ok);
verifier("parent inconnu refusé", !verifierProjet(projetScene([{ id: "a", type: "cercle", parent: "zzz" }])).ok);
verifier("son propre parent refusé", !verifierProjet(projetScene([{ id: "a", type: "cercle", parent: "a" }])).ok);
verifier("groupe vide refusé", !verifierProjet(projetScene([{ id: "g", type: "groupe" }])).ok);
verifier("enfants hors groupe refusés", !verifierProjet(projetScene([
  { id: "a", type: "cercle", enfants: [{ id: "b", type: "cercle" }] },
])).ok);
verifier("id en double dans un groupe refusé", !verifierProjet(projetScene([
  { id: "a", type: "cercle" },
  { id: "g", type: "groupe", enfants: [{ id: "a", type: "cercle" }] },
])).ok);
verifier("parent dans un autre niveau refusé", !verifierProjet(projetScene([
  { id: "a", type: "cercle" },
  { id: "g", type: "groupe", enfants: [{ id: "b", type: "cercle", parent: "a" }] },
])).ok);

// Exemple de l'étape 20 : valide, et le bloc bouge vraiment entre 0 et 4,6 s.
const exemple20 = JSON.parse(readFileSync(new URL("../projets/exemple-parentage-precomposition.json", import.meta.url), "utf8"));
const ok20 = verifierProjet(exemple20);
verifier("exemple parentage et précomposition valide", ok20.ok, ok20.ok ? "" : ok20.erreurs.join(" ; "));
if (ok20.ok) {
  const els = ok20.projet.plans[0].contenu.elements;
  const debut = plat(els, "carte-texte", 0, 9 / 16);
  const fin = plat(els, "carte-texte", 4.6, 9 / 16);
  verifier("la carte précomposée bouge d'un bloc", Math.abs(fin.x - debut.x) > 3);
  const etiqDebut = plat(els, "etiquette", 0.6, 9 / 16);
  const etiqFin = plat(els, "etiquette", 3, 9 / 16);
  verifier("l'étiquette suit son parent", etiqFin.x - etiqDebut.x > 40);
}

console.log(echecs ? `\n${echecs} échec(s)` : "\nTout passe");
process.exit(echecs ? 1 : 0);
