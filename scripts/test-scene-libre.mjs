// Test de l'étape 15 : courbes, valeurs d'élément, ordre, schéma scène libre.
// Lancer : node scripts/test-scene-libre.mjs
import { COURBES_LIBRES, arriveeTrait, clipRevelation, elementsTries, longueurTrace, progression, texteCompteur, unitesVisibles, valeursElement } from "../src/sceneLibreLogique.ts";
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

console.log(echecs ? `\n${echecs} échec(s)` : "\nTout passe");
process.exit(echecs ? 1 : 0);
