// Test de l'étape 11 sur des données dont on connaît la vérité : candidats
// depuis les parties parlées, les sous-titres et les temps forts, création
// d'un clip (debutSource, sous-titres recalés), changement de format.
// Lancer : node scripts/test-clips.mjs
import { writeFileSync } from "node:fs";
import {
  candidatsDepuisPartiesParlees,
  candidatsDepuisSousTitres,
  candidatsDepuisTemps,
  changerFormatProjet,
  normaliserSegments,
  projetClip,
} from "../src/clips.ts";
import { verifierProjet } from "../src/projet.ts";

let echecs = 0;
const verifier = (nom, condition, detail = "") => {
  console.log(`${condition ? "OK  " : "RATE"} ${nom}${detail ? ` (${detail})` : ""}`);
  if (!condition) echecs++;
};
const proche = (a, b, tolerance = 0.01) => Math.abs(a - b) <= tolerance;

// Normalisation : bornes, fusion des chevauchements, trop courts retirés.
const norm = normaliserSegments(
  [
    { debut: -5, fin: 10 },
    { debut: 8, fin: 20 },
    { debut: 30, fin: 30.2 },
    { debut: 40, fin: 200 },
  ],
  100,
);
verifier("normalisation fusionne et borne", norm.length === 2 && norm[0].debut === 0 && norm[0].fin === 20 && norm[1].fin === 100, JSON.stringify(norm));

// Parties parlées : regroupées sous la durée maximale, longue partie coupée.
const voix = candidatsDepuisPartiesParlees(
  [
    { debut: 0, fin: 20 },
    { debut: 22, fin: 40 },
    { debut: 50, fin: 200 },
  ],
  { dureeMax: 60, dureeMin: 5 },
);
console.log("Candidats voix :", voix);
verifier("parties proches regroupées", voix[0].debut === 0 && voix[0].fin === 40);
verifier("longue partie coupée en morceaux de 60 s au plus", voix.slice(1).every((c) => c.fin - c.debut <= 60) && voix.length === 4);

// Sous-titres : nouveau clip après un blanc, pas au milieu d'une phrase.
const sousTitres = [];
for (let t = 0; t < 20; t += 2) sousTitres.push({ debut: t, duree: 1.8 });
for (let t = 30; t < 45; t += 2) sousTitres.push({ debut: t, duree: 1.8 });
const depuisSt = candidatsDepuisSousTitres(sousTitres, { dureeMax: 60 });
console.log("Candidats sous-titres :", depuisSt);
verifier("deux clips depuis les sous-titres", depuisSt.length === 2 && proche(depuisSt[1].debut, 30));

// Temps forts : coupes près de la durée cible, sur un temps fort.
const temps = [];
for (let t = 0.5; t < 100; t += 0.5) temps.push(t);
const depuisTemps = candidatsDepuisTemps(temps, 100, { dureeCible: 30 });
console.log("Candidats temps forts :", depuisTemps);
verifier("clips de 30 s environ sur les temps forts", depuisTemps.length >= 3 && depuisTemps.every((c) => c.fin - c.debut <= 31));

// Projet d'origine : vidéo longue 16:9, vitesse 2, sous-titres et musique.
const origine = {
  version: 1,
  titre: "Vidéo longue",
  format: "16:9",
  pack: "decryptage",
  niche: "education",
  style: "decryptage",
  couleurs: { accent: "#1f3fe0", clair: "#efeeea", sombre: "#0b0d12" },
  plans: [
    {
      id: "intro",
      duree: 3,
      contenu: { type: "animation", animation: "accroche", reglages: {} },
      imagesCles: [],
      transition: { type: "coupe", duree: 0.4 },
      flouMouvement: false,
    },
    {
      id: "longue",
      duree: 120,
      contenu: { type: "video", src: "https://example.com/video-longue.mp4", vitesse: 2, debutSource: 10, volume: 1, noirEtBlanc: false, zoom: false },
      imagesCles: [],
      transition: { type: "coupe", duree: 0.4 },
      flouMouvement: false,
    },
  ],
  calques: [
    { id: "st-avant", type: "sous-titre", debut: 5, duree: 2, texte: "Avant le segment" },
    { id: "st-dedans", type: "sous-titre", debut: 40, duree: 3, texte: "Dans le segment" },
    { id: "st-bord", type: "sous-titre", debut: 62, duree: 4, texte: "À cheval sur la fin" },
    { id: "musique", type: "son", debut: 0, duree: 123, src: "https://example.com/musique.mp3", debutSource: 5, volume: 0.5, fondu: 0 },
  ],
  reperes: [10, 50, 90],
};
let compteur = 0;
const nouvelId = () => `id-${compteur++}`;

// Segment de 30 à 60 s dans le plan (qui commence à 3 s dans le projet).
const clip = projetClip(origine, "longue", { debut: 30, fin: 60 }, { format: "9:16", fond: "flou", nouvelId });
console.log("Clip :", JSON.stringify(clip, null, 2));
verifier("clip en 9:16, niche et style repris", clip.format === "9:16" && clip.niche === "education" && clip.style === "decryptage");
verifier("durée du clip", clip.plans[0].duree === 30);
verifier("debutSource tient compte de la vitesse", clip.plans[0].contenu.debutSource === 10 + 30 * 2, `${clip.plans[0].contenu.debutSource}`);
verifier("fond flouté posé au changement de format", clip.plans[0].recadrage?.fond === "flou" && clip.plans[0].recadrage?.x === 0);
const st = clip.calques.filter((c) => c.type === "sous-titre");
verifier("sous-titres du segment seulement", st.length === 2, `${st.length}`);
verifier("sous-titre recalé au début du clip", proche(st[0].debut, 40 - 33) && st[0].duree === 3, `${st[0].debut}`);
verifier("sous-titre à cheval coupé à la fin du clip", proche(st[1].debut + st[1].duree, 30), `${st[1].debut}+${st[1].duree}`);
const son = clip.calques.find((c) => c.type === "son");
verifier("musique recalée avec debutSource avancé", son && son.debut === 0 && son.duree === 30 && son.debutSource === 5 + 33, JSON.stringify(son));
verifier("repères du segment recalés", clip.reperes.length === 1 && clip.reperes[0] === 17, JSON.stringify(clip.reperes));
verifier("original inchangé", origine.plans[1].duree === 120 && origine.format === "16:9" && !origine.plans[1].recadrage);
const vClip = verifierProjet(clip);
verifier("clip valide selon le schéma", vClip.ok, vClip.ok ? "" : vClip.erreurs.join(" ; "));

// Même format : pas de recadrage forcé.
const clipMeme = projetClip(origine, "longue", { debut: 0, fin: 20 }, { nouvelId });
verifier("même format, pas de recadrage forcé", clipMeme.format === "16:9" && clipMeme.plans[0].recadrage === undefined);

// Segment trop court ou plan absent : erreur claire en français.
let erreur = "";
try {
  projetClip(origine, "longue", { debut: 10, fin: 10.2 }, { nouvelId });
} catch (e) {
  erreur = e.message;
}
verifier("segment trop court refusé", erreur.includes("trop court"), erreur);

// Changement de format en copie : fond flouté par défaut, sujet au centre,
// animations sans recadrage, original intact.
const vertical = changerFormatProjet(origine, "9:16");
verifier("copie en 9:16", vertical.format === "9:16" && origine.format === "16:9");
verifier("vidéo avec fond flouté centré", vertical.plans[1].recadrage?.fond === "flou" && vertical.plans[1].recadrage?.x === 0 && vertical.plans[1].recadrage?.y === 0);
verifier("animation sans recadrage", vertical.plans[0].recadrage === undefined);
const plein = changerFormatProjet(origine, "9:16", "plein");
verifier("fond plein cadre au choix", plein.plans[1].recadrage?.fond === "plein");
// Un recadrage déjà réglé par Max n'est pas écrasé.
const regle = structuredClone(origine);
regle.plans[1].recadrage = { fond: "couleur", x: 20, y: -10 };
const garde = changerFormatProjet(regle, "9:16", "flou");
verifier("recadrage existant gardé", garde.plans[1].recadrage?.fond === "couleur" && garde.plans[1].recadrage?.x === 20);
const vVertical = verifierProjet(vertical);
verifier("projet vertical valide selon le schéma", vVertical.ok, vVertical.ok ? "" : vVertical.erreurs.join(" ; "));

// Projet d'essai avec recadrage et fond flouté, pour scripts/verifier.mjs.
writeFileSync("/tmp/projet-essai-clip-recadre.json", JSON.stringify(clip, null, 2));
console.log("Projet d'essai écrit dans /tmp/projet-essai-clip-recadre.json");

if (echecs) {
  console.error(`${echecs} test(s) raté(s).`);
  process.exit(1);
}
console.log("Tous les tests de l'étape 11 passent.");
