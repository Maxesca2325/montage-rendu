// Test de la fusion accueil : projets du téléphone et projets serveur
// créés par une IA. Données dont on connaît la vérité, aucun réseau.
// Lancer : node scripts/test-projets-accueil.mjs
import { fusionnerFiches } from "../src/projetsAccueil.ts";

let echecs = 0;
const verifier = (nom, condition, detail = "") => {
  console.log(`${condition ? "OK  " : "RATE"} ${nom}${detail ? ` (${detail})` : ""}`);
  if (!condition) echecs++;
};

const locales = [
  { id: "local1", titre: "Exemple du pack", format: "9:16", duree: 63, maj: 1000 },
  { id: "p-ia", titre: "1914, la Grande Guerre", format: "9:16", duree: 30, maj: 2000 },
];
const serveur = [
  { id: "p-ia", titre: "1914, la Grande Guerre", format: "9:16", modifieLe: new Date(3000).toISOString(), plans: 11, duree: 30 },
  { id: "p-serveur", titre: "Projet de Gemini", format: "16:9", modifieLe: new Date(4000).toISOString(), plans: 5, duree: 42 },
];

const fusion = fusionnerFiches(locales, serveur);
verifier("trois cartes, pas de doublon", fusion.length === 3, String(fusion.length));
verifier("tri par date récente", fusion[0].id === "p-serveur" && fusion[1].id === "p-ia" && fusion[2].id === "local1");
const ia = fusion.find((f) => f.id === "p-ia");
verifier("même id des deux côtés : source les-deux", ia?.source === "les-deux");
verifier("même id : date serveur gardée", ia?.majServeur === 3000 && ia?.majLocal === 2000 && ia?.maj === 3000);
verifier("même id : plans du serveur", ia?.plans === 11);
const distant = fusion.find((f) => f.id === "p-serveur");
verifier("serveur seul : source serveur", distant?.source === "serveur" && distant?.format === "16:9" && distant?.duree === 42);
const local = fusion.find((f) => f.id === "local1");
verifier("local seul inchangé", local?.source === "local" && local?.titre === "Exemple du pack" && local?.duree === 63);

verifier("serveur vide : locaux seuls", fusionnerFiches(locales, []).length === 2);
verifier("locaux vides : serveur seul", fusionnerFiches([], serveur).length === 2);
verifier("tout vide", fusionnerFiches([], []).length === 0);

// Copie locale plus récente que le serveur : ses infos gagnent.
const localeRecente = fusionnerFiches(
  [{ id: "x", titre: "Titre modifié sur le téléphone", format: "9:16", duree: 12, maj: 9000 }],
  [{ id: "x", titre: "Ancien titre serveur", format: "16:9", modifieLe: new Date(1000).toISOString(), plans: 3, duree: 99 }],
)[0];
verifier("locale plus récente : titre local gardé", localeRecente.titre === "Titre modifié sur le téléphone" && localeRecente.duree === 12);

// Date serveur illisible : pas de plantage, date 0.
const dateCassee = fusionnerFiches([], [{ id: "y", titre: "Sans date", format: "9:16", modifieLe: "pas une date", plans: 1 }])[0];
verifier("date serveur illisible tolérée", dateCassee.maj === 0 && dateCassee.duree === 0);

console.log(echecs === 0 ? "Tous les contrôles passent." : `${echecs} contrôle(s) en échec.`);
process.exit(echecs === 0 ? 0 : 1);
