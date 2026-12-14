// Test de l'étape 15 : courbes, valeurs d'élément, ordre, schéma scène libre.
// Lancer : node scripts/test-scene-libre.mjs
import { COURBES_LIBRES, DEFORMATION_NEUTRE, ETALONNAGE_NEUTRE, FLOU_NUL, REGLAGES_PARTICULES_DEFAUT, appliquerCamera, aplatirElements, arriveeTrait, calculerFlou, clipRevelation, compterElements, couleurAvecOpacite, courbureUnite, deformationActive, elementsTries, etalonnageCouleurActif, facteurProfondeur, filtreEtalonnageSvg, filtreFlouSvg, filtreLumiere, grainA, longueurTrace, masqueCadreDe, masqueCssUrl, matriceDeformation, matriceEtalonnage, opaciteVignettage, particulesA, penteEtalonnage, pointsMasqueA, polygoneCadre, progression, progressionPlan, reechantillonnerPolygone, reglagesParticules, sceneAplatie, tempsBoucle, texteCompteur, transformElementCSS, unitesVisibles, valeurOscillation, valeursCamera, valeursDeformation, valeursElement, valeursEtalonnage, valeursFlouMouvement, vignettageCss } from "../src/sceneLibreLogique.ts";
import { NOMBRE_PARTICULES_DEFAUT, REGLES_EXPRESSION, verifierProjet } from "../src/projet.ts";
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


// Étape 22 : particules et effets de lumière.
const emetteur = (particules, extra = {}) => base("emetteur", {
  type: "particules", x: 50, y: 50, largeur: 100, hauteur: 100,
  couleur: "#ffd98a", particules, ...extra,
});
const platParticules = (elements, t, rapport = 9 / 16) =>
  sceneAplatie(elements, undefined, t, rapport).find((e) => e.element.id === "emetteur");
const particulesDe = (elements, t, rapport) => particulesA(platParticules(elements, t, rapport), t, rapport);

// Préréglages : les nombres par défaut du schéma et de la logique d'accord.
for (const effet of Object.keys(REGLAGES_PARTICULES_DEFAUT)) {
  verifier(`préréglage ${effet} : nombre d'accord schéma et logique`,
    REGLAGES_PARTICULES_DEFAUT[effet].nombre === NOMBRE_PARTICULES_DEFAUT[effet]);
  verifier(`préréglage ${effet} sous le plafond par émetteur`,
    REGLAGES_PARTICULES_DEFAUT[effet].nombre <= 240 && REGLAGES_PARTICULES_DEFAUT[effet].debit <= 120);
}
verifier("réglages absents : préréglage poussière",
  reglagesParticules(emetteur(undefined)).effet === "poussiere" && reglagesParticules(emetteur(undefined)).nombre === 60);
verifier("réglage donné gagne sur le préréglage",
  reglagesParticules(emetteur({ effet: "pluie", nombre: 10 })).nombre === 10
  && reglagesParticules(emetteur({ effet: "pluie", nombre: 10 })).vitesse === REGLAGES_PARTICULES_DEFAUT.pluie.vitesse);

// Déterminisme : même graine et même instant, image identique au chiffre près.
const pluie = [emetteur({ effet: "pluie", graine: 42 })];
const pluieA = particulesDe(pluie, 1.37);
const pluieB = particulesDe(pluie, 1.37);
verifier("déterminisme : deux calculs identiques", JSON.stringify(pluieA) === JSON.stringify(pluieB) && pluieA.length > 50);
verifier("autre graine, autre tirage",
  JSON.stringify(particulesDe([emetteur({ effet: "pluie", graine: 43 })], 1.37)) !== JSON.stringify(pluieA));
verifier("autre instant, les particules ont bougé",
  JSON.stringify(particulesDe(pluie, 1.8)) !== JSON.stringify(pluieA));
// Saut direct à un instant tardif, sans simuler les images d'avant.
verifier("saut direct à 30 s : pluie toujours pleine", particulesDe(pluie, 30).length > 50);

// Plafonds : jamais plus que le nombre demandé, même débit énorme.
verifier("plafond nombre respecté",
  particulesDe([emetteur({ effet: "personnalise", nombre: 20, debit: 120, dureeVie: 5, boucle: true })], 2).length <= 20);
verifier("pluie sous son plafond", pluieA.length <= 180);

// Pluie : traits qui tombent, orientés vers le bas, dans le cadre au départ.
verifier("pluie en traits vers le bas", pluieA.every((pt) => pt.forme === "trait" && pt.angle > 45 && pt.angle < 135));
verifier("pluie visible dans le cadre", pluieA.filter((pt) => pt.y >= 0 && pt.y <= 100).length > 80);
// Neige : cercles lents, poussière : cercles qui flottent.
const neige = particulesDe([emetteur({ effet: "neige", graine: 5 })], 3);
verifier("neige en cercles", neige.length > 40 && neige.every((pt) => pt.forme === "cercle"));
const poussiere = particulesDe([emetteur({ effet: "poussiere", graine: 5 })], 2);
verifier("poussière en cercles discrets", poussiere.length > 20 && poussiere.every((pt) => pt.forme === "cercle" && pt.opacite <= 0.5));

// Étincelles sans boucle : rien avant, salve pendant, rien après la vie.
const etincelles = [emetteur({ effet: "etincelles", debut: 1, graine: 9 })];
verifier("étincelles : rien avant le début", particulesDe(etincelles, 0.5).length === 0);
const salve = particulesDe(etincelles, 1.5);
verifier("étincelles : salve en traits", salve.length > 30 && salve.every((pt) => pt.forme === "trait"));
verifier("étincelles : retombées après leur vie", particulesDe(etincelles, 4).length === 0);
// Gravité : les étincelles montent puis redescendent sous le centre.
const monte = particulesDe(etincelles, 1.25);
const retombe = particulesDe(etincelles, 2.05);
const yMoyen = (liste) => liste.reduce((t, pt) => t + pt.y, 0) / Math.max(1, liste.length);
verifier("gravité : les étincelles redescendent", yMoyen(retombe) > yMoyen(monte));
// Durée d'émission : les naissances s'arrêtent.
verifier("durée d'émission coupe les naissances",
  particulesDe([emetteur({ effet: "pluie", graine: 1, dureeEmission: 0.5 })], 3).length === 0);

// Vent et direction : un vent fort pousse vers la droite.
const sansVent = particulesDe([emetteur({ effet: "personnalise", graine: 4, vent: 0, vitesse: 0, gravite: 0, dispersion: 0 })], 1.5);
const avecVent = particulesDe([emetteur({ effet: "personnalise", graine: 4, vent: 30, vitesse: 0, gravite: 0, dispersion: 0 })], 1.5);
const xMoyen = (liste) => liste.reduce((t, pt) => t + pt.x, 0) / Math.max(1, liste.length);
verifier("vent pousse vers la droite", xMoyen(avecVent) > xMoyen(sansVent) + 5);
// Deux couleurs mélangées.
const deuxCouleurs = particulesDe([emetteur({ effet: "poussiere", graine: 8, couleur2: "#ffffff" })], 2);
verifier("deuxième couleur mélangée",
  deuxCouleurs.some((pt) => pt.couleur === "#ffffff") && deuxCouleurs.some((pt) => pt.couleur === "#ffd98a"));
// Opacité de l'élément et échelle traversent les particules.
const efface = [emetteur({ effet: "poussiere", graine: 2 }, {
  imagesCles: [{ t: 0, x: 0, y: 0, echelle: 1, rotation: 0, opacite: 0, courbe: "lineaire" }],
})];
verifier("émetteur effacé : aucune particule", particulesDe(efface, 1).length === 0);
// Parentage et caméra : l'émetteur suit, la pluie tombe toujours vers le bas.
const familleParticules = [
  base("p", { x: 20, y: 50 }),
  emetteur({ effet: "pluie", graine: 6 }, { parent: "p", x: 0, y: 0 }),
];
const pluieParent = particulesA(sceneAplatie(familleParticules, undefined, 1, 9 / 16).find((e) => e.element.id === "emetteur"), 1, 9 / 16);
verifier("émetteur parenté émet à la place du parent", pluieParent.length > 50 && xMoyen(pluieParent) < 45);
const camZoomParticules = { imagesCles: [{ t: 0, x: 0, y: 0, zoom: 2, rotation: 0, courbe: "lineaire" }] };
const pluieZoom = particulesA(sceneAplatie(pluie, camZoomParticules, 1.37, 9 / 16)[0], 1.37, 9 / 16);
verifier("sous zoom caméra, particules plus grandes et toujours vers le bas",
  pluieZoom.length > 50 && pluieZoom[0].taille > pluieA[0].taille && pluieZoom.every((pt) => pt.angle > 45 && pt.angle < 135));

// Lueur et ombre : filtre CSS partagé, couleur avec opacité.
verifier("couleur avec opacité", couleurAvecOpacite("#ff8000", 0.5) === "rgba(255, 128, 0, 0.500)");
verifier("sans lueur ni ombre : pas de filtre", filtreLumiere(base("a"), 1) === undefined);
const filtre = filtreLumiere(base("a", {
  couleur: "#f2c94c",
  lueur: { rayon: 30, intensite: 0.7 },
  ombre: { couleur: "#000000", decalageX: 4, decalageY: 10, flou: 12, opacite: 0.45 },
}), 0.5);
verifier("filtre lueur et ombre", filtre.includes("drop-shadow(2.0px 5.0px 6.0px rgba(0, 0, 0, 0.450))")
  && filtre.includes("drop-shadow(0px 0px 15.0px rgba(242, 201, 76, 0.700))"));

// Schéma : émetteur valide, plafonds refusés, ancien projet toujours valide.
verifier("émetteur pluie valide", verifierProjet(projetScene([
  { id: "a", type: "particules", particules: { effet: "pluie", graine: 3 } },
])).ok);
verifier("nombre au-dessus du plafond refusé", !verifierProjet(projetScene([
  { id: "a", type: "particules", particules: { effet: "pluie", nombre: 500 } },
])).ok);
verifier("débit au-dessus du plafond refusé", !verifierProjet(projetScene([
  { id: "a", type: "particules", particules: { effet: "pluie", debit: 500 } },
])).ok);
verifier("effet inconnu refusé", !verifierProjet(projetScene([
  { id: "a", type: "particules", particules: { effet: "confettis" } },
])).ok);
verifier("scène au-dessus de 600 particules refusée", !verifierProjet(projetScene([
  { id: "a", type: "particules", particules: { effet: "pluie" } },
  { id: "b", type: "particules", particules: { effet: "pluie" } },
  { id: "c", type: "particules", particules: { effet: "pluie" } },
  { id: "d", type: "particules", particules: { effet: "pluie" } },
])).ok);
verifier("lueur et ombre valides, défauts remplis", (() => {
  const r = verifierProjet(projetScene([{ id: "a", type: "texte", texte: "Salut", lueur: {}, ombre: {} }]));
  return r.ok && r.projet.plans[0].contenu.elements[0].lueur.rayon === 24
    && r.projet.plans[0].contenu.elements[0].ombre.flou === 12;
})());
verifier("rayon de lueur hors bornes refusé", !verifierProjet(projetScene([
  { id: "a", type: "cercle", lueur: { rayon: 500 } },
])).ok);
const ancien22 = verifierProjet(projetScene([{ id: "a", type: "cercle" }]));
verifier("ancien projet sans particules ni lumière valide",
  ancien22.ok && ancien22.projet.plans[0].contenu.elements[0].particules === undefined
  && ancien22.projet.plans[0].contenu.elements[0].lueur === undefined);

// Exemple de l'étape 22 : valide, chaque plan émet vraiment, déterminisme.
const exemple22 = JSON.parse(readFileSync(new URL("../projets/exemple-particules-lumiere.json", import.meta.url), "utf8"));
const ok22 = verifierProjet(exemple22);
verifier("exemple particules et lumière valide", ok22.ok, ok22.ok ? "" : ok22.erreurs.join(" ; "));
if (ok22.ok) {
  for (const [index, t] of [[0, 2], [1, 1.5], [2, 2.5]]) {
    const c = ok22.projet.plans[index].contenu;
    const plats = sceneAplatie(c.elements, c.camera, t, 9 / 16);
    const total = plats.filter((pl) => pl.element.type === "particules")
      .reduce((somme, pl) => somme + particulesA(pl, t, 9 / 16).length, 0);
    verifier(`exemple plan ${index + 1} : particules vivantes`, total > 40, `${total} particules`);
  }
  const c0 = ok22.projet.plans[0].contenu;
  const lune = c0.elements.find((e) => e.id === "lune");
  verifier("exemple : lune avec lueur, titre avec ombre",
    !!lune.lueur && !!c0.elements.find((e) => e.id === "titre").ombre);
}


// Étape 23 : masques libres et déformation.
const losange = [{ x: 50, y: 0 }, { x: 100, y: 50 }, { x: 50, y: 100 }, { x: 0, y: 50 }];
const carre = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
const masqueAnime = {
  points: losange, inverser: false, douceur: 0,
  imagesCles: [
    { t: 0, points: losange, courbe: "lineaire" },
    { t: 2, points: carre, courbe: "lineaire" },
  ],
};
verifier("masque sans image clé : forme de base",
  JSON.stringify(pointsMasqueA({ points: losange, inverser: false, douceur: 0, imagesCles: [] }, 3)) === JSON.stringify(losange));
verifier("masque avant la première forme", pointsMasqueA(masqueAnime, -1)[0].y === 0);
verifier("masque après la dernière forme", pointsMasqueA(masqueAnime, 9)[0].x === 0);
const masqueMilieu = pointsMasqueA(masqueAnime, 1);
verifier("masque au milieu : chaque point à moitié du chemin",
  proche(masqueMilieu[0].x, 25) && proche(masqueMilieu[0].y, 0)
  && proche(masqueMilieu[1].x, 100) && proche(masqueMilieu[1].y, 25)
  && proche(masqueMilieu[2].x, 75) && proche(masqueMilieu[3].y, 75));
// Formes de nombres de points différents : rééchantillonnage point par point.
const triangle = [{ x: 50, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
verifier("rééchantillonner garde les sommets et ajoute entre eux",
  reechantillonnerPolygone(triangle, 6).length === 6
  && reechantillonnerPolygone(triangle, 6)[0].x === 50
  && proche(reechantillonnerPolygone(triangle, 6)[1].x, 75)
  && proche(reechantillonnerPolygone(triangle, 6)[1].y, 50));
verifier("rééchantillonner au même nombre : copie inchangée",
  JSON.stringify(reechantillonnerPolygone(losange, 4)) === JSON.stringify(losange));
const masqueMorph = {
  points: triangle, inverser: false, douceur: 0,
  imagesCles: [
    { t: 0, points: triangle, courbe: "lineaire" },
    { t: 2, points: losange, courbe: "lineaire" },
  ],
};
verifier("triangle vers losange : 4 points interpolés",
  pointsMasqueA(masqueMorph, 1).length === 4
  && proche(pointsMasqueA(masqueMorph, 2)[1].x, 100)
  && pointsMasqueA(masqueMorph, 0).length === 3);

// Polygone de boîte posé dans le cadre : centre, taille, rotation, échelle.
const polyCadre = polygoneCadre(losange, { x: 50, y: 50 }, 80, 40, 0, 1, 1);
verifier("polygone posé dans le cadre",
  polyCadre[0].x === 50 && polyCadre[0].y === 30 && polyCadre[1].x === 90 && polyCadre[1].y === 50);
const polyTourne = polygoneCadre(losange, { x: 50, y: 50 }, 80, 40, 90, 1, 1);
verifier("polygone tourné avec l'élément", proche(polyTourne[0].x, 70, 1e-9) && proche(polyTourne[0].y, 50, 1e-9));
verifier("sans masque : pas de masque cadre",
  masqueCadreDe(base("a"), { x: 50, y: 50 }, 0, 1, 0, 1) === undefined);
const masqueDoux = masqueCadreDe(
  base("a", { largeur: 80, hauteur: 40, masqueLibre: { points: losange, inverser: true, douceur: 12, imagesCles: [] } }),
  { x: 50, y: 50 }, 0, 2, 0, 1,
);
verifier("inversion et douceur à l'échelle", masqueDoux.inverser === true && masqueDoux.douceur === 24);

// Aplatissement : masque propre, masque de groupe transmis, parent non transmis.
const masqueDe = (elements, id, t = 0, camera = undefined) =>
  sceneAplatie(elements, camera, t, 1).find((e) => e.element.id === id).masques;
const elementMasque = [base("a", { x: 50, y: 50, largeur: 80, hauteur: 40, masqueLibre: { points: losange, inverser: false, douceur: 0, imagesCles: [] } })];
verifier("masque propre aplati dans le cadre",
  masqueDe(elementMasque, "a").length === 1 && masqueDe(elementMasque, "a")[0].points[1].x === 90);
verifier("sans masque : liste vide", masqueDe([base("a")], "a").length === 0);
const groupeMasque = [base("g", { type: "groupe", x: 50, y: 50, largeur: 80, hauteur: 40,
  masqueLibre: { points: losange, inverser: false, douceur: 6, imagesCles: [] },
  enfants: [base("dedans", { x: 0, y: 0 }), base("dedans2", { x: 10, y: 0, masqueLibre: { points: carre, inverser: false, douceur: 0, imagesCles: [] } })] })];
verifier("masque de groupe transmis à l'enfant",
  masqueDe(groupeMasque, "dedans").length === 1 && masqueDe(groupeMasque, "dedans")[0].points[0].y === 30);
verifier("masque de groupe plus masque propre : les deux se croisent",
  masqueDe(groupeMasque, "dedans2").length === 2);
const parentMasque = [
  base("p", { x: 50, y: 50, largeur: 80, hauteur: 40, masqueLibre: { points: losange, inverser: false, douceur: 0, imagesCles: [] } }),
  base("e", { parent: "p", x: 0, y: 0 }),
];
verifier("masque du parent non transmis à l'enfant suivi", masqueDe(parentMasque, "e").length === 0);
// Masque animé dans l'aplatissement, et sous caméra.
const animeAplati = [base("a", { x: 50, y: 50, largeur: 100, hauteur: 100, masqueLibre: masqueAnime })];
verifier("masque animé aplati au milieu", proche(masqueDe(animeAplati, "a", 1)[0].points[0].x, 25));
const masqueZoom = masqueDe(elementMasque, "a", 0, camFixe);
verifier("masque sous caméra zoom 2", masqueZoom[0].points[1].x === 110);
const masqueColle = masqueDe([base("a", { x: 50, y: 20, largeur: 80, hauteur: 40, profondeur: -2, masqueLibre: { points: losange, inverser: false, douceur: 0, imagesCles: [] } })], "a", 0, camFixe);
verifier("masque collé à l'écran sous zoom", masqueColle[0].points[1].x === 90);

// Image de masque CSS : blanc visible, inversion, bord doux.
const urlMasque = decodeURIComponent(masqueCssUrl({ points: losange, inverser: false, douceur: 0 }, 1080, 1920, 1));
verifier("masque CSS : polygone blanc, pas de flou",
  urlMasque.includes('fill="#fff"') && !urlMasque.includes("feGaussianBlur"));
const urlInverse = decodeURIComponent(masqueCssUrl({ points: losange, inverser: true, douceur: 10 }, 1080, 1920, 0.5));
verifier("masque CSS inversé et bord doux",
  urlInverse.includes('fill="#000"') && urlInverse.includes('stdDeviation="5.00"'));

// Déformation : valeurs, interpolation, transform, matrice, courbure.
verifier("sans déformation : neutre",
  JSON.stringify(valeursDeformation(undefined, 1)) === JSON.stringify(DEFORMATION_NEUTRE)
  && !deformationActive(DEFORMATION_NEUTRE));
const defBase = { ...DEFORMATION_NEUTRE, echelleX: 1.5, inclinaisonX: -10, imagesCles: [] };
verifier("déformation de base fixe", valeursDeformation(defBase, 3).echelleX === 1.5);
const defAnimee = { ...DEFORMATION_NEUTRE, perspective: 800, imagesCles: [
  { t: 0, echelleX: 1, echelleY: 1, inclinaisonX: 0, inclinaisonY: 0, rotationX: 0, rotationY: -60, courbure: 0, courbe: "lineaire" },
  { t: 2, echelleX: 2, echelleY: 0.5, inclinaisonX: 20, inclinaisonY: 0, rotationX: 0, rotationY: 0, courbure: 40, courbe: "lineaire" },
] };
const defMilieu = valeursDeformation(defAnimee, 1);
verifier("déformation au milieu : moitié du chemin",
  proche(defMilieu.echelleX, 1.5) && proche(defMilieu.echelleY, 0.75)
  && proche(defMilieu.rotationY, -30) && proche(defMilieu.courbure, 20)
  && defMilieu.perspective === 800);
verifier("déformation avant et après les clés",
  valeursDeformation(defAnimee, -1).rotationY === -60 && valeursDeformation(defAnimee, 9).echelleX === 2);
const platDef = sceneAplatie([base("a", { type: "texte", texte: "Salut", deformation: defAnimee })], undefined, 1, 1)[0];
verifier("déformation résolue dans l'aplatissement", proche(platDef.deformation.echelleX, 1.5));
const cssDef = transformElementCSS(platDef, 0.5);
verifier("transform CSS : perspective avant rotationY, inclinaison, échelle non uniforme",
  cssDef.includes("perspective(400.0px) rotateY(-30deg)")
  && cssDef.includes("skewX(10deg)") && cssDef.includes("scale(1.5, 0.75)"));
const platNeutre = sceneAplatie([base("a")], undefined, 0, 1)[0];
verifier("transform sans déformation inchangé",
  transformElementCSS(platNeutre, 1) === "translate(-50%, -50%) scale(1) rotate(0deg)");
verifier("matrice neutre : identité",
  JSON.stringify(matriceDeformation(DEFORMATION_NEUTRE)) === JSON.stringify([1, 0, 0, 1]));
const matriceEchelle = matriceDeformation({ ...DEFORMATION_NEUTRE, echelleX: 2, echelleY: 0.5 });
verifier("matrice échelle non uniforme", matriceEchelle[0] === 2 && matriceEchelle[3] === 0.5);
const matricePorte = matriceDeformation({ ...DEFORMATION_NEUTRE, rotationY: 60 });
verifier("matrice perspective approchée en cosinus", proche(matricePorte[0], 0.5, 1e-9) && matricePorte[3] === 1);
const matricePenche = matriceDeformation({ ...DEFORMATION_NEUTRE, inclinaisonX: 45 });
verifier("matrice inclinaison en tangente", proche(matricePenche[2], 1, 1e-9));
verifier("courbure : centre immobile, bords pareils, signe inversé",
  courbureUnite(2, 5, 50, 64).decalageY === 0
  && courbureUnite(0, 5, 50, 64).decalageY === courbureUnite(4, 5, 50, 64).decalageY
  && courbureUnite(0, 5, 50, 64).decalageY > 0
  && courbureUnite(0, 5, -50, 64).decalageY < 0
  && courbureUnite(4, 5, 50, 64).rotation > 0 && courbureUnite(0, 5, 50, 64).rotation < 0);

// Schéma : masque et déformation valides, refus clairs, ancien projet valide.
verifier("masque losange valide, défauts remplis", (() => {
  const r = verifierProjet(projetScene([{ id: "a", type: "image", src: "https://exemple.fr/a.jpg", masqueLibre: { points: losange } }]));
  const m = r.ok && r.projet.plans[0].contenu.elements[0].masqueLibre;
  return r.ok && m.inverser === false && m.douceur === 0 && m.imagesCles.length === 0;
})());
verifier("masque de groupe valide", verifierProjet(projetScene([
  { id: "g", type: "groupe", masqueLibre: { points: losange }, enfants: [{ id: "a", type: "cercle" }] },
])).ok);
verifier("masque à 2 points refusé", !verifierProjet(projetScene([
  { id: "a", type: "cercle", masqueLibre: { points: [{ x: 0, y: 0 }, { x: 50, y: 50 }] } },
])).ok);
verifier("douceur hors bornes refusée", !verifierProjet(projetScene([
  { id: "a", type: "cercle", masqueLibre: { points: losange, douceur: 200 } },
])).ok);
verifier("déformation texte valide, défauts remplis", (() => {
  const r = verifierProjet(projetScene([{ id: "a", type: "texte", texte: "Salut", deformation: { courbure: 40 } }]));
  const d = r.ok && r.projet.plans[0].contenu.elements[0].deformation;
  return r.ok && d.echelleX === 1 && d.perspective === 900 && d.courbure === 40;
})());
verifier("déformation sur groupe refusée", !verifierProjet(projetScene([
  { id: "g", type: "groupe", deformation: { echelleX: 2 }, enfants: [{ id: "a", type: "cercle" }] },
])).ok);
verifier("déformation sur particules refusée", !verifierProjet(projetScene([
  { id: "a", type: "particules", deformation: { echelleX: 2 } },
])).ok);
verifier("courbure sur image refusée", !verifierProjet(projetScene([
  { id: "a", type: "image", src: "https://exemple.fr/a.jpg", deformation: { courbure: 40 } },
])).ok);
verifier("échelle de déformation hors bornes refusée", !verifierProjet(projetScene([
  { id: "a", type: "texte", texte: "Salut", deformation: { echelleX: 20 } },
])).ok);
const ancien23 = verifierProjet(projetScene([{ id: "a", type: "cercle" }]));
verifier("ancien projet sans masque ni déformation valide",
  ancien23.ok && ancien23.projet.plans[0].contenu.elements[0].masqueLibre === undefined
  && ancien23.projet.plans[0].contenu.elements[0].deformation === undefined);

// Exemple de l'étape 23 : valide, le losange s'ouvre, la perspective se
// redresse, le trou inversé grandit.
const exemple23 = JSON.parse(readFileSync(new URL("../projets/exemple-masques-deformation.json", import.meta.url), "utf8"));
const ok23 = verifierProjet(exemple23);
verifier("exemple masques et déformation valide", ok23.ok, ok23.ok ? "" : ok23.erreurs.join(" ; "));
if (ok23.ok) {
  const c23a = ok23.projet.plans[0].contenu;
  const carteDebut = sceneAplatie(c23a.elements, c23a.camera, 0.4, 9 / 16).find((e) => e.element.id === "carte-fond");
  const carteFin = sceneAplatie(c23a.elements, c23a.camera, 2.2, 9 / 16).find((e) => e.element.id === "carte-fond");
  const largeurMasque = (plat) => Math.max(...plat.masques[0].points.map((pt) => pt.x)) - Math.min(...plat.masques[0].points.map((pt) => pt.x));
  verifier("le masque de groupe s'ouvre", largeurMasque(carteFin) > largeurMasque(carteDebut) * 2);
  const titreArc = sceneAplatie(c23a.elements, c23a.camera, 1, 9 / 16).find((e) => e.element.id === "titre-arc");
  verifier("titre en arc dans l'exemple", titreArc.deformation.courbure === 55);
  const c23b = ok23.projet.plans[1].contenu;
  const afficheDebut = sceneAplatie(c23b.elements, c23b.camera, 0.3, 9 / 16).find((e) => e.element.id === "affiche");
  const afficheFin = sceneAplatie(c23b.elements, c23b.camera, 2, 9 / 16).find((e) => e.element.id === "affiche");
  verifier("l'affiche se redresse en perspective",
    afficheDebut.deformation.rotationY === -52 && afficheFin.deformation.rotationY === -14);
  const c23c = ok23.projet.plans[2].contenu;
  const rideauDebut = sceneAplatie(c23c.elements, c23c.camera, 0.4, 9 / 16).find((e) => e.element.id === "rideau");
  const rideauFin = sceneAplatie(c23c.elements, c23c.camera, 2.4, 9 / 16).find((e) => e.element.id === "rideau");
  verifier("masque inversé : le trou grandit",
    rideauDebut.masques[0].inverser === true && largeurMasque(rideauFin) > largeurMasque(rideauDebut) * 2);
}


// Étape 24 : étalonnage, valeurs, matrice, pente, filtre.
verifier("sans étalonnage : neutre et inactif",
  JSON.stringify(valeursEtalonnage(undefined, 1)) === JSON.stringify(ETALONNAGE_NEUTRE)
  && !etalonnageCouleurActif(ETALONNAGE_NEUTRE));
const etalBase = { ...ETALONNAGE_NEUTRE, contraste: 1.2, saturation: 0.5, imagesCles: [] };
verifier("étalonnage de base fixe et actif",
  valeursEtalonnage(etalBase, 3).contraste === 1.2 && etalonnageCouleurActif(valeursEtalonnage(etalBase, 3)));
const etalAnime = { ...ETALONNAGE_NEUTRE, graineGrain: 9, imagesCles: [
  { t: 0, contraste: 0.8, saturation: 0.4, temperature: -1, teinte: 0, niveauNoir: 0, niveauBlanc: 1, grain: 0, vignettage: 0, courbe: "lineaire" },
  { t: 2, contraste: 1.2, saturation: 1.4, temperature: 1, teinte: 20, niveauNoir: 0.1, niveauBlanc: 0.9, grain: 0.6, vignettage: 0.8, courbe: "lineaire" },
] };
const etalMilieu = valeursEtalonnage(etalAnime, 1);
verifier("étalonnage animé au milieu : moitié du chemin",
  proche(etalMilieu.contraste, 1) && proche(etalMilieu.saturation, 0.9)
  && proche(etalMilieu.temperature, 0) && proche(etalMilieu.teinte, 10)
  && proche(etalMilieu.niveauNoir, 0.05) && proche(etalMilieu.grain, 0.3)
  && etalMilieu.graineGrain === 9);
verifier("étalonnage avant et après les clés",
  valeursEtalonnage(etalAnime, -1).temperature === -1 && valeursEtalonnage(etalAnime, 9).vignettage === 0.8);
const matriceNeutre = matriceEtalonnage(ETALONNAGE_NEUTRE);
verifier("matrice neutre : identité",
  matriceNeutre.every((n, i) => proche(n, [1,0,0,0,0, 0,1,0,0,0, 0,0,1,0,0, 0,0,0,1,0][i], 1e-9)));
const matriceGris = matriceEtalonnage({ ...ETALONNAGE_NEUTRE, saturation: 0 });
verifier("saturation 0 : les trois canaux donnent le même gris",
  [0, 5, 10].every((debut) => matriceGris.slice(debut, debut + 3).every((n, i) => proche(n, [0.213, 0.715, 0.072][i], 1e-9))));
const matriceChaude = matriceEtalonnage({ ...ETALONNAGE_NEUTRE, temperature: 1 });
verifier("température chaude : rouge monté, bleu baissé",
  proche(matriceChaude[0], 1.25) && proche(matriceChaude[12], 0.75));
verifier("pente neutre : 1 et décalage 0",
  penteEtalonnage(ETALONNAGE_NEUTRE).pente === 1 && penteEtalonnage(ETALONNAGE_NEUTRE).decalage === 0);
const penteNiveaux = penteEtalonnage({ ...ETALONNAGE_NEUTRE, niveauNoir: 0.1, niveauBlanc: 0.9 });
verifier("niveaux : noir vers 0, blanc vers 1",
  proche(penteNiveaux.pente * 0.1 + penteNiveaux.decalage, 0, 1e-9)
  && proche(penteNiveaux.pente * 0.9 + penteNiveaux.decalage, 1, 1e-9));
const filtreEtal = filtreEtalonnageSvg("test-etal", { ...ETALONNAGE_NEUTRE, contraste: 1.2 });
verifier("filtre étalonnage SVG : matrice et transfert",
  filtreEtal.includes('id="test-etal"') && filtreEtal.includes("feColorMatrix")
  && filtreEtal.includes("feComponentTransfer") && filtreEtal.includes('slope="1.2000"'));

// Grain déterministe et vignettage.
verifier("grain éteint : aucun point", grainA(1, 0.5, 0).length === 0);
const grain1 = grainA(24, 0.5, 0.5);
const grain2 = grainA(24, 0.5, 0.5);
verifier("grain déterministe : même graine, même instant, mêmes points",
  JSON.stringify(grain1) === JSON.stringify(grain2) && grain1.length === 450);
verifier("grain : autre graine, autre tirage",
  JSON.stringify(grainA(25, 0.5, 0.5)) !== JSON.stringify(grain1));
verifier("grain : image suivante, tirage différent",
  JSON.stringify(grainA(24, 0.5 + 1 / 30, 0.5)) !== JSON.stringify(grain1));
verifier("grain : même image dans la même trentième de seconde",
  JSON.stringify(grainA(24, 0.51, 0.5)) === JSON.stringify(grainA(24, 0.52, 0.5)));
verifier("grain borné : 900 points au plus, positions dans le cadre",
  grainA(1, 0, 1).length === 900
  && grainA(1, 0, 1).every((pt) => pt.x >= 0 && pt.x < 100 && pt.y >= 0 && pt.y < 100 && pt.opacite > 0));
verifier("vignettage : opacité bornée et voile CSS",
  opaciteVignettage(0) === 0 && proche(opaciteVignettage(1), 0.85)
  && vignettageCss(0.5).includes("rgba(0,0,0,0.425)") && vignettageCss(0.5).includes("55%"));

// Flou de mouvement : réglage animé, calcul directionnel borné.
verifier("sans flou : pas de réglage", valeursFlouMouvement(undefined, 1) === undefined);
const flouAnime = { intensite: 1, seuil: 20, maxFlou: 30, imagesCles: [
  { t: 0, intensite: 0, maxFlou: 10, courbe: "lineaire" },
  { t: 2, intensite: 2, maxFlou: 50, courbe: "lineaire" },
] };
verifier("flou animé au milieu, seuil de base gardé",
  valeursFlouMouvement(flouAnime, 1).intensite === 1
  && valeursFlouMouvement(flouAnime, 1).maxFlou === 30
  && valeursFlouMouvement(flouAnime, 1).seuil === 20);
const configFlou = { intensite: 1, seuil: 25, maxFlou: 36 };
verifier("élément immobile : pas de flou",
  calculerFlou(0, 0, configFlou, 9 / 16).longueur === 0);
verifier("élément lent sous le seuil : net",
  calculerFlou(5, 0, configFlou, 9 / 16).longueur === 0);
const flouDroite = calculerFlou(120, 0, configFlou, 9 / 16);
verifier("flou horizontal : sigmaX seul, angle 0",
  flouDroite.sigmaX > 0 && flouDroite.sigmaY === 0 && flouDroite.angle === 0);
const flouBas = calculerFlou(0, 120, configFlou, 9 / 16);
verifier("flou vertical : sigmaY seul, angle 90",
  flouBas.sigmaY > 0 && flouBas.sigmaX === 0 && proche(flouBas.angle, 90, 1e-9));
const flouDiag = calculerFlou(90, 50, configFlou, 9 / 16);
verifier("flou diagonal : deux composantes, angle entre 0 et 90",
  flouDiag.sigmaX > 0 && flouDiag.sigmaY > 0 && flouDiag.angle > 0 && flouDiag.angle < 90);
verifier("flou borné par maxFlou même très vite",
  calculerFlou(5000, 5000, configFlou, 9 / 16).longueur === 36);
verifier("intensite 0 : flou éteint",
  calculerFlou(500, 0, { ...configFlou, intensite: 0 }, 9 / 16).longueur === 0);
verifier("plus vite, plus de flou",
  calculerFlou(200, 0, configFlou, 9 / 16).longueur > calculerFlou(80, 0, configFlou, 9 / 16).longueur);
verifier("filtre flou SVG : écarts types directionnels",
  filtreFlouSvg("test-flou", flouDroite, 0.5).includes("feGaussianBlur")
  && filtreFlouSvg("test-flou", flouDroite, 1).includes(`${flouDroite.sigmaX.toFixed(2)} 0.00`));

// Vitesse mesurée dans la scène aplatie : élément, groupe, scène, caméra.
const rapide = [base("vite", { x: 10, y: 50, flouMouvement: { intensite: 1, seuil: 10, maxFlou: 40, imagesCles: [] },
  imagesCles: [
    { t: 0, x: 0, y: 0, echelle: 1, rotation: 0, opacite: 1, courbe: "lineaire" },
    { t: 1, x: 80, y: 0, echelle: 1, rotation: 0, opacite: 1, courbe: "lineaire" },
  ] })];
const platRapide = sceneAplatie(rapide, undefined, 0.5, 9 / 16)[0];
verifier("vitesse mesurée depuis les images clés",
  proche(platRapide.vitesse.x, 80, 1e-6) && proche(platRapide.vitesse.y, 0, 1e-6)
  && platRapide.flou.longueur > 0 && platRapide.flou.sigmaY === 0);
const lent = [base("lent", { flouMouvement: { intensite: 1, seuil: 25, maxFlou: 40, imagesCles: [] },
  imagesCles: [
    { t: 0, x: 0, y: 0, echelle: 1, rotation: 0, opacite: 1, courbe: "lineaire" },
    { t: 4, x: 8, y: 0, echelle: 1, rotation: 0, opacite: 1, courbe: "lineaire" },
  ] })];
verifier("élément lent avec flou posé : reste net",
  sceneAplatie(lent, undefined, 2, 9 / 16)[0].flou.longueur === 0);
verifier("sans réglage de flou : vitesse non mesurée, flou nul",
  sceneAplatie([base("a")], undefined, 0, 9 / 16)[0].flou === FLOU_NUL);
const platFlouScene = sceneAplatie(rapide.map((e) => ({ ...e, flouMouvement: undefined })), undefined, 0.5, 9 / 16,
  { flouMouvement: { intensite: 1, seuil: 10, maxFlou: 40, imagesCles: [] } })[0];
verifier("flou de scène appliqué par défaut", platFlouScene.flou.longueur > 0);
const platFlouPropre = sceneAplatie(
  [base("vite", { x: 10, y: 50, flouMouvement: { intensite: 0, seuil: 0, maxFlou: 40, imagesCles: [] },
    imagesCles: rapide[0].imagesCles })],
  undefined, 0.5, 9 / 16,
  { flouMouvement: { intensite: 1, seuil: 0, maxFlou: 40, imagesCles: [] } })[0];
verifier("flou propre éteint gagne sur le flou de scène", platFlouPropre.flou.longueur === 0);
const groupeEtal = [base("g", { type: "groupe", x: 50, y: 50,
  etalonnage: { ...ETALONNAGE_NEUTRE, saturation: 1.6, imagesCles: [] },
  flouMouvement: { intensite: 1, seuil: 10, maxFlou: 40, imagesCles: [] },
  imagesCles: [
    { t: 0, x: -40, y: 0, echelle: 1, rotation: 0, opacite: 1, courbe: "lineaire" },
    { t: 1, x: 40, y: 0, echelle: 1, rotation: 0, opacite: 1, courbe: "lineaire" },
  ],
  enfants: [
    base("enfant", { x: 0, y: 0 }),
    base("enfant-propre", { x: 0, y: 10, etalonnage: { ...ETALONNAGE_NEUTRE, saturation: 0.2, imagesCles: [] } }),
  ] })];
const platsGroupe = sceneAplatie(groupeEtal, undefined, 0.5, 9 / 16);
verifier("étalonnage et flou de groupe transmis aux enfants",
  platsGroupe.find((e) => e.element.id === "enfant").etalonnage.saturation === 1.6
  && platsGroupe.find((e) => e.element.id === "enfant").flou.longueur > 0);
verifier("étalonnage propre de l'enfant gagne, sans cumul",
  platsGroupe.find((e) => e.element.id === "enfant-propre").etalonnage.saturation === 0.2);
const camPanFlou = { imagesCles: [
  { t: 0, x: -30, y: 0, zoom: 1, rotation: 0, courbe: "lineaire" },
  { t: 1, x: 30, y: 0, zoom: 1, rotation: 0, courbe: "lineaire" },
] };
const platCamFlou = sceneAplatie(
  [base("fixe", { flouMouvement: { intensite: 1, seuil: 10, maxFlou: 40, imagesCles: [] } })],
  camPanFlou, 0.5, 9 / 16)[0];
verifier("panoramique de caméra : l'élément fixe floute à l'écran",
  platCamFlou.vitesse.x < 0 && platCamFlou.flou.longueur > 0);

// Schéma : étalonnage et flou valides, refus clairs, ancien projet valide.
const projetScene24 = (elements, extra = {}) => ({
  version: 1, titre: "Test", format: "9:16",
  plans: [{ id: "p1", duree: 3, contenu: { type: "scene-libre", fond: "sombre", elements, ...extra } }],
  calques: [],
});
verifier("étalonnage de scène valide, défauts remplis", (() => {
  const r = verifierProjet(projetScene24([{ id: "a", type: "cercle" }],
    { etalonnage: { grain: 0.4, vignettage: 0.5 }, flouMouvement: {} }));
  const c = r.ok && r.projet.plans[0].contenu;
  return r.ok && c.etalonnage.contraste === 1 && c.etalonnage.graineGrain === 1
    && c.flouMouvement.intensite === 1 && c.flouMouvement.seuil === 25 && c.flouMouvement.maxFlou === 36;
})());
verifier("étalonnage et flou d'élément valides", verifierProjet(projetScene24([
  { id: "a", type: "image", src: "https://exemple.fr/a.jpg",
    etalonnage: { saturation: 0 }, flouMouvement: { intensite: 1.5 } },
])).ok);
verifier("grain sur un élément refusé", !verifierProjet(projetScene24([
  { id: "a", type: "cercle", etalonnage: { grain: 0.5 } },
])).ok);
verifier("vignettage animé sur un élément refusé", !verifierProjet(projetScene24([
  { id: "a", type: "cercle", etalonnage: { imagesCles: [{ t: 0, vignettage: 0.5 }] } },
])).ok);
verifier("niveaux inversés refusés", !verifierProjet(projetScene24([
  { id: "a", type: "cercle" },
], { etalonnage: { niveauNoir: 0.8, niveauBlanc: 0.2 } })).ok);
verifier("contraste hors bornes refusé", !verifierProjet(projetScene24([
  { id: "a", type: "cercle", etalonnage: { contraste: 9 } },
])).ok);
verifier("maxFlou hors bornes refusé", !verifierProjet(projetScene24([
  { id: "a", type: "cercle", flouMouvement: { maxFlou: 400 } },
])).ok);
verifier("flou de scène sur trop d'éléments refusé", !verifierProjet(projetScene24(
  Array.from({ length: 61 }, (_, i) => ({ id: `e${i}`, type: "cercle" })),
  { flouMouvement: {} },
)).ok);
verifier("ancien projet sans étalonnage ni flou valide", (() => {
  const r = verifierProjet(projetScene24([{ id: "a", type: "cercle" }]));
  return r.ok && r.projet.plans[0].contenu.etalonnage === undefined
    && r.projet.plans[0].contenu.flouMouvement === undefined
    && r.projet.plans[0].contenu.elements[0].etalonnage === undefined;
})());

// Exemple de l'étape 24 : valide, titre rapide flou puis net, balle
// diagonale floue, légende nette, étalonnage animé et de groupe.
const exemple24 = JSON.parse(readFileSync(new URL("../projets/exemple-flou-etalonnage.json", import.meta.url), "utf8"));
const ok24 = verifierProjet(exemple24);
verifier("exemple flou et étalonnage valide", ok24.ok, ok24.ok ? "" : ok24.erreurs.join(" ; "));
if (ok24.ok) {
  const c24a = ok24.projet.plans[0].contenu;
  const titreVite = sceneAplatie(c24a.elements, c24a.camera, 0.2, 9 / 16,
    { flouMouvement: c24a.flouMouvement }).find((e) => e.element.id === "titre-rapide");
  const titreNet = sceneAplatie(c24a.elements, c24a.camera, 2.5, 9 / 16,
    { flouMouvement: c24a.flouMouvement }).find((e) => e.element.id === "titre-rapide");
  verifier("le titre rapide floute pendant sa traversée, puis redevient net",
    titreVite.flou.longueur > 5 && titreNet.flou.longueur === 0);
  const etalDebut = valeursEtalonnage(c24a.etalonnage, 0);
  const etalFin = valeursEtalonnage(c24a.etalonnage, 3.2);
  verifier("l'étalonnage de scène passe du froid au chaud avec grain",
    etalDebut.temperature < 0 && etalFin.temperature > 0 && etalFin.grain > etalDebut.grain);
  const c24b = ok24.projet.plans[1].contenu;
  const plats24b = sceneAplatie(c24b.elements, c24b.camera, 0.7, 9 / 16,
    { flouMouvement: c24b.flouMouvement });
  const balle = plats24b.find((e) => e.element.id === "balle");
  const legende = plats24b.find((e) => e.element.id === "legende");
  verifier("la balle floute en diagonale, la légende reste nette",
    balle.flou.sigmaX > 0 && balle.flou.sigmaY > 0 && legende.flou.longueur === 0);
  verifier("le badge reçoit l'étalonnage de son groupe",
    plats24b.find((e) => e.element.id === "badge-fond").etalonnage.saturation === 1.5);
}

// Étape 25 : expressions simples, liste fermée de règles sûres.
verifier("sept règles fermées", REGLES_EXPRESSION.join(",") ===
  "suivre,regarder,osciller,boucle,progression,compteur-progression,decalage-cles");
const regleBoucle = { regle: "boucle", periode: 1, mode: "boucle", debut: 0 };
verifier("boucle : instant ramené dans la période",
  tempsBoucle(2.5, regleBoucle) === 0.5 && tempsBoucle(0, regleBoucle) === 0);
verifier("aller-retour : instant replié",
  tempsBoucle(1.25, { ...regleBoucle, mode: "aller-retour" }) === 0.75
  && tempsBoucle(2.25, { ...regleBoucle, mode: "aller-retour" }) === 0.25);
const regleOsc = { regle: "osciller", propriete: "y", amplitude: 4, periode: 2, phase: 0, debut: 0, forme: "sinus" };
verifier("oscillation sinus : 0, sommet, retour",
  valeurOscillation(0, regleOsc) === 0 && proche(valeurOscillation(0.5, regleOsc), 4)
  && proche(valeurOscillation(1, regleOsc), 0, 1e-9));
verifier("oscillation triangle et début",
  valeurOscillation(0.25, { ...regleOsc, forme: "triangle" }) === 2
  && valeurOscillation(0.5, { ...regleOsc, debut: 1 }) === 0);
verifier("progression liée à la durée du plan",
  progressionPlan(2, { debut: 0, courbe: "lineaire" }, 4) === 0.5
  && progressionPlan(9, { debut: 0, courbe: "lineaire" }, 4) === 1
  && progressionPlan(1, { debut: 0, duree: 4, courbe: "lineaire" }, 99) === 0.25);

const cleLineaire = (t, x = 0, y = 0) =>
  ({ t, x, y, echelle: 1, rotation: 0, opacite: 1, courbe: "lineaire" });
const exprSuivre = (extra = {}) => ({
  regle: "suivre", cible: "cible", retard: 0.5, amorti: 0, force: 1,
  decalageX: 0, decalageY: 0, ...extra,
});
const sceneSuivre = (suiveurExtra = {}, exprExtra = {}) => [
  base("cible", { x: 10, y: 50, imagesCles: [cleLineaire(0), cleLineaire(2, 40)] }),
  base("suiveur", { x: 10, y: 80, expressions: [exprSuivre(exprExtra)], ...suiveurExtra }),
];
verifier("suivre avec retard : position passée de la cible",
  plat(sceneSuivre(), "suiveur", 1.5).x === 30 && plat(sceneSuivre(), "suiveur", 1.5).y === 50);
verifier("suivre amorti : encore plus en arrière, sans dépasser",
  plat(sceneSuivre({}, { amorti: 1 }), "suiveur", 1.5).x < 30
  && plat(sceneSuivre({}, { amorti: 1 }), "suiveur", 1.5).x > 10);
verifier("suivre force moitié et décalage",
  plat(sceneSuivre({}, { force: 0.5, decalageY: 10 }), "suiveur", 1.5).x === 20
  && plat(sceneSuivre({}, { force: 0.5, decalageY: 10 }), "suiveur", 1.5).y === 70);
const groupeSuivre = [base("g", { type: "groupe", x: 50, y: 50,
  imagesCles: [{ t: 0, x: 0, y: 0, echelle: 1, rotation: 90, opacite: 1, courbe: "lineaire" }],
  enfants: [
    base("cible", { x: 10, y: 0 }),
    base("suiveur", { x: -20, y: 5, expressions: [exprSuivre({ retard: 0 })] }),
  ] })];
verifier("suivre dans un groupe tourné : même point final que la cible",
  proche(plat(groupeSuivre, "suiveur", 0).x, plat(groupeSuivre, "cible", 0).x)
  && proche(plat(groupeSuivre, "suiveur", 0).y, plat(groupeSuivre, "cible", 0).y));
const parentSuivre = [
  base("parent", { x: 50, y: 50 }),
  base("cible", { x: 70, y: 30 }),
  base("suiveur", { x: 0, y: 0, parent: "parent", expressions: [exprSuivre({ retard: 0 })] }),
];
verifier("suivre avec un parent différent de la cible",
  plat(parentSuivre, "suiveur", 0).x === 70 && plat(parentSuivre, "suiveur", 0).y === 30);

const exprRegarder = (extra = {}) => ({ regle: "regarder", cible: "cible", decalageAngle: 0, force: 1, ...extra });
const sceneRegarder = (cibleExtra, exprExtra = {}) => [
  base("cible", cibleExtra),
  base("oeil", { x: 20, y: 50, expressions: [exprRegarder(exprExtra)] }),
];
verifier("regarder à droite, en haut, décalage et force",
  plat(sceneRegarder({ x: 80, y: 50 }), "oeil", 0).rotation === 0
  && plat(sceneRegarder({ x: 20, y: 10 }), "oeil", 0).rotation === -90
  && plat(sceneRegarder({ x: 20, y: 10 }, { decalageAngle: 90 }), "oeil", 0).rotation === 0
  && plat(sceneRegarder({ x: 20, y: 10 }, { force: 0.5 }), "oeil", 0).rotation === -45);

const sceneOsciller = [base("a", { y: 50, expressions: [regleOsc] })];
verifier("osciller y déplace l'élément",
  plat(sceneOsciller, "a", 0.5).y === 54 && plat(sceneOsciller, "a", 0).y === 50);
verifier("osciller échelle pulse et opacité reste bornée",
  proche(plat([base("a", { expressions: [{ ...regleOsc, propriete: "echelle", amplitude: 0.2 }] })], "a", 0.5).echelle, 1.2)
  && plat([base("a", { expressions: [{ ...regleOsc, propriete: "opacite", amplitude: 1 }] })], "a", 0.5).opacite === 1);

const sceneBoucle = [base("a", { y: 50, imagesCles: [cleLineaire(0), cleLineaire(1, 0, 10)],
  expressions: [regleBoucle] })];
verifier("boucle rejoue les images clés",
  plat(sceneBoucle, "a", 2.5).y === 55 && plat(sceneBoucle, "a", 3).y === 50);
verifier("aller-retour rejoue en sens inverse",
  plat([base("a", { y: 50, imagesCles: [cleLineaire(0), cleLineaire(1, 0, 10)],
    expressions: [{ ...regleBoucle, mode: "aller-retour" }] })], "a", 1.25).y === 57.5);

const exprProgression = (extra = {}) => ({
  regle: "progression", propriete: "opacite", de: 0, a: 1, debut: 0, courbe: "lineaire", ...extra,
});
const platProgression = (expr, t = 2) =>
  aplatirElements([base("a", { x: 50, expressions: [expr] })], t, 1, { dureePlan: 4 })[0];
verifier("progression opacité, échelle et x selon l'avancement du plan",
  platProgression(exprProgression()).opacite === 0.5
  && platProgression(exprProgression({ propriete: "echelle", de: 0.5, a: 1.5 })).echelle === 1
  && platProgression(exprProgression({ propriete: "x", de: -20, a: 20 })).x === 50
  && platProgression(exprProgression(), 4).opacite === 1);

verifier("compteur lié à la progression du plan",
  texteCompteur(comp, 2.5, {
    expressions: [{ regle: "compteur-progression", debut: 0, courbe: "lineaire" }],
    dureePlan: 5,
  }) === "50 %"
  && texteCompteur(comp, 5, {
    expressions: [{ regle: "compteur-progression", de: 10, a: 20, debut: 0, courbe: "lineaire" }],
    dureePlan: 5,
  }) === "20 %");

const sceneDecalage = [
  base("meneur", { x: 20, y: 50, imagesCles: [cleLineaire(0), cleLineaire(1, 0, -10), cleLineaire(2)] }),
  base("copie", { x: 60, y: 50, expressions: [
    { regle: "decalage-cles", cible: "meneur", decalage: 0.5, force: 1 }] }),
];
verifier("decalage-cles copie les clés de la cible en retard",
  plat(sceneDecalage, "copie", 1.5).y === 40 && plat(sceneDecalage, "copie", 1).y === 45);
verifier("suivre puis osciller : les règles se cumulent dans l'ordre",
  plat(sceneSuivre({ expressions: [exprSuivre(), regleOsc] }), "suiveur", 1.5).y === 46);

// Schéma : expressions valides, refus clairs, ancien projet compatible.
const projetScene25 = (elements) => ({
  version: 1, titre: "Test", format: "9:16",
  plans: [{ id: "p1", duree: 4, contenu: { type: "scene-libre", fond: "sombre", elements } }],
  calques: [],
});
verifier("expressions valides, défauts remplis", (() => {
  const r = verifierProjet(projetScene25([
    { id: "a", type: "cercle", x: 20 },
    { id: "b", type: "cercle", expressions: [{ regle: "suivre", cible: "a" }, { regle: "osciller" }] },
  ]));
  const ex = r.ok && r.projet.plans[0].contenu.elements[1].expressions;
  return r.ok && ex[0].retard === 0.3 && ex[0].force === 1 && ex[1].propriete === "y";
})());
verifier("ancien projet sans expressions valide, liste vide par défaut", (() => {
  const r = verifierProjet(projetScene25([{ id: "a", type: "cercle" }]));
  return r.ok && r.projet.plans[0].contenu.elements[0].expressions.length === 0;
})());
verifier("règle inconnue refusée, aucun code libre", !verifierProjet(projetScene25([
  { id: "a", type: "cercle", expressions: [{ regle: "code", texte: "x + 1" }] },
])).ok);
verifier("champ inconnu dans une règle refusé", !verifierProjet(projetScene25([
  { id: "a", type: "cercle" },
  { id: "b", type: "cercle", expressions: [{ regle: "suivre", cible: "a", vitesse: 3 }] },
])).ok);
verifier("cible introuvable refusée", !verifierProjet(projetScene25([
  { id: "a", type: "cercle", expressions: [{ regle: "suivre", cible: "fantome" }] },
])).ok);
verifier("cible dans un autre niveau refusée", !verifierProjet(projetScene25([
  { id: "g", type: "groupe", enfants: [{ id: "dedans", type: "cercle" }] },
  { id: "a", type: "cercle", expressions: [{ regle: "regarder", cible: "dedans" }] },
])).ok);
verifier("expression sur soi-même refusée", !verifierProjet(projetScene25([
  { id: "a", type: "cercle", expressions: [{ regle: "suivre", cible: "a" }] },
])).ok);
verifier("cycle suivre refusé", !verifierProjet(projetScene25([
  { id: "a", type: "cercle", expressions: [{ regle: "suivre", cible: "b" }] },
  { id: "b", type: "cercle", expressions: [{ regle: "suivre", cible: "a" }] },
])).ok);
verifier("cycle parentage et expression refusé", !verifierProjet(projetScene25([
  { id: "a", type: "cercle", parent: "b" },
  { id: "b", type: "cercle", expressions: [{ regle: "regarder", cible: "a" }] },
])).ok);
verifier("chaîne de dépendances trop longue refusée", !verifierProjet(projetScene25(
  Array.from({ length: 8 }, (_, i) => ({
    id: `e${i}`, type: "cercle",
    ...(i ? { expressions: [{ regle: "suivre", cible: `e${i - 1}` }] } : {}),
  })),
)).ok);
verifier("doublons de règles refusés",
  !verifierProjet(projetScene25([
    { id: "a", type: "cercle" },
    { id: "b", type: "cercle", expressions: [
      { regle: "suivre", cible: "a" }, { regle: "suivre", cible: "a" }] },
  ])).ok
  && !verifierProjet(projetScene25([
    { id: "a", type: "cercle", expressions: [
      { regle: "osciller", propriete: "y" }, { regle: "osciller", propriete: "y" }] },
  ])).ok);
verifier("bornes par propriété refusées hors limites",
  !verifierProjet(projetScene25([
    { id: "a", type: "cercle", expressions: [{ regle: "osciller", propriete: "echelle", amplitude: 3 }] },
  ])).ok
  && !verifierProjet(projetScene25([
    { id: "a", type: "cercle", expressions: [{ regle: "progression", propriete: "opacite", de: 0, a: 2 }] },
  ])).ok
  && !verifierProjet(projetScene25([
    { id: "a", type: "cercle" },
    { id: "b", type: "cercle", expressions: [{ regle: "suivre", cible: "a", retard: 99 }] },
  ])).ok);
verifier("boucle sans image clé refusée", !verifierProjet(projetScene25([
  { id: "a", type: "cercle", expressions: [{ regle: "boucle" }] },
])).ok);
verifier("decalage-cles vers une cible sans clé refusé", !verifierProjet(projetScene25([
  { id: "a", type: "cercle" },
  { id: "b", type: "cercle", expressions: [{ regle: "decalage-cles", cible: "a" }] },
])).ok);
verifier("compteur-progression hors compteur refusé", !verifierProjet(projetScene25([
  { id: "a", type: "rectangle", expressions: [{ regle: "compteur-progression" }] },
])).ok);

// Exemple de l'étape 25 : les sept règles combinées, déterministe.
const exemple25 = JSON.parse(readFileSync(new URL("../projets/exemple-expressions.json", import.meta.url), "utf8"));
const ok25 = verifierProjet(exemple25);
verifier("exemple expressions valide", ok25.ok, ok25.ok ? "" : ok25.erreurs.join(" ; "));
if (ok25.ok) {
  const plan25 = ok25.projet.plans[0];
  const c25 = plan25.contenu;
  const reglesExemple = new Set(c25.elements.flatMap((e) => e.expressions.map((ex) => ex.regle)));
  verifier("exemple : les sept règles sont présentes",
    REGLES_EXPRESSION.every((regle) => reglesExemple.has(regle)));
  const platsA = (t) => sceneAplatie(c25.elements, c25.camera, t, 9 / 16, { dureePlan: plan25.duree });
  const soleil25 = platsA(2.5).find((e) => e.element.id === "soleil");
  const halo25 = platsA(2.5).find((e) => e.element.id === "halo");
  verifier("le halo suit le soleil avec retard, derrière lui",
    halo25.x < soleil25.x && halo25.x > 15);
  const flecheDebut = platsA(0.2).find((e) => e.element.id === "fleche-soleil");
  const flecheFin = platsA(4.8).find((e) => e.element.id === "fleche-soleil");
  verifier("la flèche regarde le soleil qui traverse, opacité en progression",
    flecheFin.rotation > flecheDebut.rotation && flecheFin.opacite > flecheDebut.opacite);
  verifier("le titre grandit avec la progression du plan",
    platsA(5).find((e) => e.element.id === "titre").echelle
      > platsA(0).find((e) => e.element.id === "titre").echelle);
  const meneur25 = platsA(0.8).find((e) => e.element.id === "meneur");
  const vague25 = platsA(1).find((e) => e.element.id === "vague-1");
  verifier("la vague copie le meneur en boucle, avec décalage",
    proche(vague25.y, meneur25.y, 1e-6));
  const compteur25 = c25.elements.find((e) => e.id === "compteur-plan");
  verifier("le compteur suit la progression du plan, moitié à mi-plan",
    texteCompteur(compteur25.compteur, 2.5,
      { expressions: compteur25.expressions, dureePlan: plan25.duree }) === "50 %");
  const image1 = JSON.stringify(platsA(1.37));
  platsA(4.9);
  verifier("déterministe : même instant, même image, même après un saut",
    JSON.stringify(platsA(1.37)) === image1);
}


console.log(echecs ? `\n${echecs} échec(s)` : "\nTout passe");
process.exit(echecs ? 1 : 0);
