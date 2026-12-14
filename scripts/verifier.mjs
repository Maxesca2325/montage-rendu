// Vérifie un fichier de projet : node scripts/verifier.mjs projets/mon-projet.json
// (lancé dans le workflow avant le rendu, pour donner des erreurs claires en français)
import { readFileSync } from "node:fs";
import { verifierProjet, dureeTotale } from "../src/projet.ts";

const chemin = process.argv[2];
if (!chemin) {
  console.error("Indique le fichier du projet.");
  process.exit(2);
}
let brut;
try {
  brut = JSON.parse(readFileSync(chemin, "utf8"));
} catch (e) {
  console.error(`Le fichier n'est pas un JSON valide : ${e.message}`);
  process.exit(1);
}
const r = verifierProjet(brut);
if (!r.ok) {
  console.error("Le projet a des erreurs :");
  for (const e of r.erreurs) console.error(`- ${e}`);
  process.exit(1);
}
console.log(`Projet valide : « ${r.projet.titre} », ${r.projet.format}, ${r.projet.plans.length} plans, ${r.projet.calques.length} calques, ${dureeTotale(r.projet)} s.`);
