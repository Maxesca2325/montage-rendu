// Test de l'étape 8 sur un signal synthétique dont on connaît la vérité :
// une voix avec de longs silences, et une musique avec des coups réguliers.
// Lancer : node scripts/test-analyse-son.mjs
import { alignerCoupes, detecterTemps, segmentsSansSilences } from "../src/analyseSon.ts";

const FREQUENCE = 44100;
let echecs = 0;
const verifier = (nom, condition, detail = "") => {
  console.log(`${condition ? "OK  " : "RATE"} ${nom}${detail ? ` (${detail})` : ""}`);
  if (!condition) echecs++;
};
const proche = (a, b, tolerance) => Math.abs(a - b) <= tolerance;

// Voix synthétique : parole de 0,5 à 2,0 s, silence, parole de 3,5 à 5,0 s,
// petit blanc de 0,3 s (à garder), parole de 5,3 à 6,0 s, silence final.
const voix = new Float32Array(FREQUENCE * 7);
const remplir = (debut, fin, amplitude, frequenceSon = 180) => {
  for (let i = Math.floor(debut * FREQUENCE); i < fin * FREQUENCE; i++) {
    voix[i] = amplitude * Math.sin((2 * Math.PI * frequenceSon * i) / FREQUENCE);
  }
};
remplir(0.5, 2.0, 0.6);
remplir(3.5, 5.0, 0.6);
remplir(5.3, 6.0, 0.6);

const { gardes, silences } = segmentsSansSilences(voix, FREQUENCE, { seuilRelatif: 0.08, dureeMin: 0.6, marge: 0.15 });
console.log("Segments gardés :", gardes);
console.log("Silences coupés :", silences);
verifier("deux morceaux gardés", gardes.length === 2, `${gardes.length} morceaux`);
verifier("premier morceau commence au début", proche(gardes[0]?.debut ?? -1, 0, 0.05));
verifier("premier morceau finit vers 2,15 s avec la marge", proche(gardes[0]?.fin ?? -1, 2.15, 0.06), `${gardes[0]?.fin}`);
verifier("deuxième morceau commence vers 3,35 s avec la marge", proche(gardes[1]?.debut ?? -1, 3.35, 0.06), `${gardes[1]?.debut}`);
verifier("le petit blanc de 0,3 s est gardé dans le morceau", (gardes[1]?.fin ?? 0) > 5.9, `${gardes[1]?.fin}`);
verifier("le silence du milieu est coupé", silences.some((s) => proche(s.debut, 2.0, 0.06) && proche(s.fin, 3.5, 0.06)));

// Musique synthétique : un coup sec toutes les 0,5 s pendant 6 s, sur un fond doux.
const musique = new Float32Array(FREQUENCE * 6);
for (let i = 0; i < musique.length; i++) musique[i] = 0.05 * Math.sin((2 * Math.PI * 110 * i) / FREQUENCE);
const coups = [];
for (let t = 0.5; t < 6; t += 0.5) {
  coups.push(t);
  for (let i = Math.floor(t * FREQUENCE); i < (t + 0.08) * FREQUENCE; i++) {
    const age = i / FREQUENCE - t;
    musique[i] += 0.8 * Math.exp(-age * 40) * Math.sin((2 * Math.PI * 90 * i) / FREQUENCE);
  }
}
const temps = detecterTemps(musique, FREQUENCE, { sensibilite: 1.6, ecartMin: 0.25 });
console.log("Temps détectés :", temps);
const trouves = coups.filter((c) => temps.some((t) => proche(t, c, 0.06)));
verifier("la plupart des coups sont trouvés", trouves.length >= coups.length - 1, `${trouves.length} sur ${coups.length}`);
verifier("pas de temps en trop", temps.length <= coups.length + 1, `${temps.length} temps`);

// Alignement : des plans de 1,1 s, 0,9 s et 2 s, des temps toutes les 0,5 s.
const durees = alignerCoupes([1.1, 0.9, 2], [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4], 0.35);
console.log("Durées alignées :", durees);
verifier("première coupe alignée sur 1,0 s", proche(durees[0], 1.0, 0.001), `${durees[0]}`);
verifier("deuxième coupe alignée sur 2,0 s", proche(durees[0] + durees[1], 2.0, 0.001), `${durees[0] + durees[1]}`);
verifier("durée totale gardée", proche(durees.reduce((a, b) => a + b, 0), 4, 0.001));

// Un plan ne devient jamais trop court, même avec un temps très proche de la coupe.
const courtes = alignerCoupes([0.3, 3], [0.32, 1, 2, 3], 0.35, 0.2);
verifier("plan court protégé", courtes[0] >= 0.2, `${courtes[0]}`);

if (echecs) {
  console.error(`${echecs} vérification(s) en échec`);
  process.exit(1);
}
console.log("Tous les tests de l'analyse du son passent.");
