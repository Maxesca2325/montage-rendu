// Test de l'étape 15 : courbes, valeurs d'élément, ordre, schéma scène libre.
// Lancer : node scripts/test-scene-libre.mjs
import { COURBES_LIBRES, appliquerCamera, aplatirElements, arriveeTrait, clipRevelation, compterElements, elementsTries, facteurProfondeur, longueurTrace, progression, sceneAplatie, texteCompteur, unitesVisibles, valeursCamera, valeursElement } from "../src/sceneLibreLogique.ts";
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

// Étape 21 : caméra de scène et parallaxe.
const clesCam = [
  { t: 0, x: 0, y: 0, zoom: 1, rotation: 0, courbe: "lineaire" },
  { t: 2, x: 20, y: 10, zoom: 4, rotation: 30, courbe: "lineaire" },
];
verifier("caméra sans clé : neutre", valeursCamera([], 1).zoom === 1 && valeursCamera([], 1).x === 0);
verifier("caméra avant la première clé", valeursCamera(clesCam, -1).zoom === 1);
verifier("caméra après la dernière clé", valeursCamera(clesCam, 9).x === 20 && valeursCamera(clesCam, 9).zoom === 4);
const camMilieu = valeursCamera(clesCam, 1);
verifier("caméra au milieu : centre et rotation à moitié", proche(camMilieu.x, 10) && proche(camMilieu.y, 5) && proche(camMilieu.rotation, 15));
verifier("zoom géométrique : de 1 vers 4, milieu 2", proche(camMilieu.zoom, 2, 1e-9));
verifier("facteur profondeur : -2 collé, -1 moitié, 0 normal, 1 premier plan",
  facteurProfondeur(-2) === 0 && facteurProfondeur(-1) === 0.5 && facteurProfondeur(0) === 1 && facteurProfondeur(1) === 1.5);
verifier("facteur profondeur borné", facteurProfondeur(-9) === 0 && facteurProfondeur(9) === 3);

const platCam = (elements, camera, id, t = 0, rapport = 1) =>
  sceneAplatie(elements, camera, t, rapport).find((e) => e.element.id === id);
const camFixe = { imagesCles: [{ t: 0, x: 10, y: 0, zoom: 2, rotation: 0, courbe: "lineaire" }] };

// Sans caméra : inchangé, comme avant l'étape 21.
verifier("sans caméra, scène inchangée", platCam([base("a", { x: 70, y: 50 })], undefined, "a").x === 70);
verifier("caméra sans image clé, scène inchangée",
  platCam([base("a", { x: 70, y: 50 })], { imagesCles: [] }, "a").x === 70);
// Caméra au repos : inchangé, quelle que soit la profondeur.
const camRepos = { imagesCles: [{ t: 0, x: 0, y: 0, zoom: 1, rotation: 0, courbe: "lineaire" }] };
verifier("caméra au repos, premier plan inchangé",
  platCam([base("a", { x: 70, y: 40, profondeur: 2 })], camRepos, "a").x === 70);
// Zoom 2 vers un centre visé à 60 : le point visé vient au centre du cadre,
// un point au centre du cadre part à gauche, échelle doublée.
const vise = platCam([base("a", { x: 60, y: 50 })], camFixe, "a");
verifier("le point visé vient au centre", proche(vise.x, 50) && proche(vise.y, 50) && vise.echelle === 2);
verifier("le centre du cadre glisse sous le zoom", platCam([base("a", { x: 50, y: 50 })], camFixe, "a").x === 30);
// Déplacement seul, zoom 1 : la scène glisse en sens inverse du centre visé.
const camPan = { imagesCles: [{ t: 0, x: 20, y: -10, zoom: 1, rotation: 0, courbe: "lineaire" }] };
const glisse = platCam([base("a", { x: 50, y: 50 })], camPan, "a");
verifier("déplacement caméra : scène en sens inverse", glisse.x === 30 && glisse.y === 60 && glisse.echelle === 1);
// Rotation caméra 90 : la scène tourne en sens inverse autour du centre.
const camRot = { imagesCles: [{ t: 0, x: 0, y: 0, zoom: 1, rotation: 90, courbe: "lineaire" }] };
const tourne = platCam([base("a", { x: 70, y: 50 })], camRot, "a");
verifier("rotation caméra inverse à l'écran", proche(tourne.x, 50, 1e-9) && proche(tourne.y, 30, 1e-9) && tourne.rotation === -90);

// Parallaxe : même déplacement, le premier plan traverse plus, le fond moins,
// le titre collé ne bouge pas.
const plans = [
  base("fond", { x: 50, y: 50, profondeur: -1 }),
  base("normal", { x: 50, y: 50, profondeur: 0 }),
  base("avant", { x: 50, y: 50, profondeur: 1 }),
  base("titre", { x: 50, y: 20, profondeur: -2 }),
];
verifier("parallaxe fond : moitié du déplacement", platCam(plans, camPan, "fond").x === 40);
verifier("parallaxe normal : déplacement entier", platCam(plans, camPan, "normal").x === 30);
verifier("parallaxe premier plan : déplacement renforcé", platCam(plans, camPan, "avant").x === 20);
const titreColle = platCam(plans, camFixe, "titre");
verifier("profondeur -2 : collé à l'écran sous zoom", titreColle.x === 50 && titreColle.y === 20 && titreColle.echelle === 1);
// Parallaxe zoom : le premier plan grossit plus fort que le plan normal.
const zoomAvant = platCam(plans, { imagesCles: [{ t: 0, x: 0, y: 0, zoom: 2, rotation: 0, courbe: "lineaire" }] }, "avant");
verifier("parallaxe zoom premier plan", proche(zoomAvant.echelle, Math.pow(2, 1.5), 1e-9));
// Profondeur héritée : groupe et parent ajoutent la leur à l'enfant.
const groupeProfond = [base("g", { type: "groupe", x: 50, y: 50, profondeur: 1, enfants: [base("dedans", { x: 0, y: 0 })] })];
verifier("profondeur du groupe héritée", platCam(groupeProfond, camPan, "dedans").x === 20);
const parentProfond = [base("p", { x: 50, y: 50, profondeur: -1 }), base("e", { parent: "p", x: 0, y: 0 })];
verifier("profondeur du parent héritée", platCam(parentProfond, camPan, "e").x === 40);
// Flèche et tracé suivent la caméra, arrivée et points compris.
const flecheCam = platCam([base("f", { type: "fleche", x: 40, y: 50, x2: 60, y2: 50 })], camFixe, "f");
verifier("flèche sous caméra, arrivée suivie", flecheCam.x === 10 && flecheCam.x2 === 50);
const traceCam = platCam([base("tr", { type: "trace", points: [{ x: 60, y: 50 }, { x: 70, y: 50 }] })], camFixe, "tr");
verifier("points du tracé sous caméra", traceCam.points[0].x === 50 && traceCam.points[1].x === 70);
// appliquerCamera sans caméra rend la même liste.
const sansCam = aplatirElements(plans, 0, 1);
verifier("appliquerCamera sans caméra : même liste", appliquerCamera(sansCam, undefined, 0, 1) === sansCam);

// Schéma : caméra valide, zoom refusé hors bornes, profondeur refusée hors bornes,
// ancien projet sans caméra toujours valide.
const projetCam = (contenu) => ({ version: 1, titre: "Test", format: "9:16", plans: [{ id: "p1", duree: 3, contenu }], calques: [] });
verifier("caméra valide acceptée", verifierProjet(projetCam({
  type: "scene-libre", fond: "sombre",
  elements: [{ id: "a", type: "cercle", profondeur: 1 }],
  camera: { imagesCles: [{ t: 0, zoom: 1 }, { t: 2, x: 10, zoom: 2 }] },
})).ok);
verifier("zoom caméra hors bornes refusé", !verifierProjet(projetCam({
  type: "scene-libre", elements: [{ id: "a", type: "cercle" }],
  camera: { imagesCles: [{ t: 0, zoom: 20 }] },
})).ok);
verifier("profondeur hors bornes refusée", !verifierProjet(projetCam({
  type: "scene-libre", elements: [{ id: "a", type: "cercle", profondeur: 5 }],
})).ok);
const ancien = verifierProjet(projetScene([{ id: "a", type: "cercle" }]));
verifier("ancien projet sans caméra valide, profondeur 0 par défaut",
  ancien.ok && ancien.projet.plans[0].contenu.camera === undefined && ancien.projet.plans[0].contenu.elements[0].profondeur === 0);

// Exemple de l'étape 21 : valide, la caméra zoome vraiment, le titre reste collé,
// l'avant-plan traverse plus que la carte.
const exemple21 = JSON.parse(readFileSync(new URL("../projets/exemple-camera-scene-libre.json", import.meta.url), "utf8"));
const ok21 = verifierProjet(exemple21);
verifier("exemple caméra valide", ok21.ok, ok21.ok ? "" : ok21.erreurs.join(" ; "));
if (ok21.ok) {
  const c21 = ok21.projet.plans[0].contenu;
  const titre0 = platCam(c21.elements, c21.camera, "titre", 0, 9 / 16);
  const titreZoom = platCam(c21.elements, c21.camera, "titre", 2.6, 9 / 16);
  verifier("titre collé pendant le zoom", titreZoom.x === titre0.x && titreZoom.y === titre0.y && titreZoom.echelle === titre0.echelle);
  const verdun0 = platCam(c21.elements, c21.camera, "verdun", 0, 9 / 16);
  const verdunZoom = platCam(c21.elements, c21.camera, "verdun", 2.6, 9 / 16);
  verifier("la carte zoome vers Verdun", verdunZoom.echelle > verdun0.echelle * 1.8 && Math.abs(verdunZoom.x - 50) < Math.abs(verdun0.x - 50));
  const avant0 = platCam(c21.elements, c21.camera, "avant-plan-gauche", 0, 9 / 16);
  const avantZoom = platCam(c21.elements, c21.camera, "avant-plan-gauche", 2.6, 9 / 16);
  verifier("avant-plan traverse plus que la carte",
    Math.abs(avantZoom.x - avant0.x) > Math.abs(verdunZoom.x - verdun0.x));
  const fondZoom = platCam(c21.elements, c21.camera, "fond-1", 2.6, 9 / 16);
  const fond0 = platCam(c21.elements, c21.camera, "fond-1", 0, 9 / 16);
  verifier("fond bouge moins que la carte", fondZoom.echelle < verdunZoom.echelle && fond0.echelle === 1);
}

console.log(echecs ? `\n${echecs} échec(s)` : "\nTout passe");
process.exit(echecs ? 1 : 0);
