// Test de l'étape 29 : audio qui pilote l'animation.
// Lancer : node scripts/test-audio-pilote.mjs
// Son synthétique dont on connaît la vérité : coups forts toutes les
// 0,5 s, voix par salves, silence net entre 2,5 et 3 s. Aucun vrai
// fichier, aucun crédit voix, rien de payant.
import {
  construireNiveauxAudio,
  effetAudioPilote,
  niveauAudioA,
  niveauBrutAudioA,
  piloteAudioDefaut,
} from "../src/audioPilote.ts";
import { sceneAplatie } from "../src/sceneLibreLogique.ts";
import {
  schemaAudioPilote,
  schemaContenuSceneLibre,
  verifierProjet,
} from "../src/projet.ts";
import { readFileSync } from "node:fs";

let echecs = 0;
let total = 0;
const verifier = (nom, condition, detail = "") => {
  total++;
  console.log(`${condition ? "OK  " : "RATE"} ${nom}${detail ? ` (${detail})` : ""}`);
  if (!condition) echecs++;
};
const proche = (a, b, e = 0.05) => Math.abs(a - b) <= e;

// Musique synthétique : fond doux, coup sec toutes les 0,5 s, silence
// net de 2,5 à 3 s, pendant 6 s.
const FREQUENCE = 44100;
const musique = new Float32Array(FREQUENCE * 6);
for (let i = 0; i < musique.length; i++) {
  const t = i / FREQUENCE;
  if (t >= 2.5 && t < 3) continue;
  musique[i] = 0.04 * Math.sin((2 * Math.PI * 110 * i) / FREQUENCE);
}
for (let coup = 0; coup < 6; coup += 0.5) {
  if (coup >= 2.5 && coup < 3) continue;
  for (let i = Math.floor(coup * FREQUENCE); i < (coup + 0.12) * FREQUENCE; i++) {
    const age = i / FREQUENCE - coup;
    musique[i] += 0.85 * Math.exp(-age * 28) * Math.sin((2 * Math.PI * 90 * i) / FREQUENCE);
  }
}

const { niveaux, pas } = construireNiveauxAudio(musique, FREQUENCE, { duree: 6, pas: 0.05 });
verifier("piste légère, 20 niveaux par seconde", niveaux.length === 121 && pas === 0.05,
  `${niveaux.length} niveaux pour 6 s`);
verifier("niveaux bornés de 0 à 1", niveaux.every((n) => n >= 0 && n <= 1));
verifier("niveaux arrondis à trois décimales",
  niveaux.every((n) => Math.abs(n * 1000 - Math.round(n * 1000)) < 1e-9));
const niveauA = (t) => niveaux[Math.round(t / pas)];
verifier("coup fort au temps connu", niveauA(1) > 0.7, `à 1 s, niveau ${niveauA(1)}`);
verifier("creux entre deux coups", niveauA(1.4) < niveauA(1) * 0.5,
  `à 1,4 s, niveau ${niveauA(1.4)}`);
verifier("silence net à zéro", niveauA(2.75) === 0, `à 2,75 s, niveau ${niveauA(2.75)}`);
verifier("reprise après le silence", niveauA(3) > 0.7, `à 3 s, niveau ${niveauA(3)}`);

// Voix douce : la normalisation fait pulser aussi fort qu'une musique.
const voix = new Float32Array(FREQUENCE * 4);
for (let i = Math.floor(0.5 * FREQUENCE); i < 1.5 * FREQUENCE; i++)
  voix[i] = 0.08 * Math.sin((2 * Math.PI * 180 * i) / FREQUENCE);
for (let i = Math.floor(2 * FREQUENCE); i < 3 * FREQUENCE; i++)
  voix[i] = 0.08 * Math.sin((2 * Math.PI * 180 * i) / FREQUENCE);
const pisteVoix = construireNiveauxAudio(voix, FREQUENCE, { duree: 4, pas: 0.05 });
verifier("voix douce normalisée", Math.max(...pisteVoix.niveaux) > 0.9,
  `max ${Math.max(...pisteVoix.niveaux)}`);
verifier("silence de voix à zéro", pisteVoix.niveaux[Math.round(1.75 / 0.05)] === 0);

// Alignement : le son commence 1 s après le début du plan, sourceAZero
// négatif. Les niveaux avant son arrivée valent 0, le coup tombe à 2 s
// du plan pour un coup à 1 s du fichier.
const decalee = construireNiveauxAudio(musique, FREQUENCE, {
  duree: 4, pas: 0.05, sourceAZero: -1,
});
verifier("avant l'arrivée du son, niveau zéro",
  decalee.niveaux[Math.round(0.5 / 0.05)] === 0);
verifier("coup aligné sur le plan", decalee.niveaux[Math.round(2 / 0.05)] > 0.7,
  `à 2 s du plan, niveau ${decalee.niveaux[Math.round(2 / 0.05)]}`);
// Vitesse double, vidéo de fond accélérée : le coup de 2 s source tombe
// à 1 s du plan.
const acceleree = construireNiveauxAudio(musique, FREQUENCE, {
  duree: 3, pas: 0.05, sourceAZero: 0, vitesse: 2,
});
verifier("vitesse de source respectée", acceleree.niveaux[Math.round(1 / 0.05)] > 0.7,
  `à 1 s du plan, niveau ${acceleree.niveaux[Math.round(1 / 0.05)]}`);
// Silence partout : piste à zéro, pas d'erreur.
const muette = construireNiveauxAudio(new Float32Array(FREQUENCE), FREQUENCE, { duree: 1 });
verifier("fichier muet, piste à zéro", muette.niveaux.every((n) => n === 0));
// Plafond technique : jamais plus de 3600 niveaux.
const longue = construireNiveauxAudio(musique, FREQUENCE, { duree: 600, pas: 0.02 });
verifier("plafond de niveaux respecté", longue.niveaux.length <= 3600,
  `${longue.niveaux.length} niveaux`);

// Lecture de la piste : interpolation, bords, décalage.
const piste = {
  id: "p1", nom: "Preuve", source: "ia", etat: "prete",
  debutSource: 0, vitesse: 1, decalage: 0, pas: 0.1,
  niveaux: [0, 1, 0, 0.5, 0],
};
verifier("niveau au point connu", niveauBrutAudioA(piste, 0.1) === 1);
verifier("interpolation entre niveaux", proche(niveauBrutAudioA(piste, 0.15), 0.5, 0.001));
verifier("avant la piste, zéro", niveauBrutAudioA(piste, -0.2) === 0);
verifier("après la piste, zéro", niveauBrutAudioA(piste, 0.6) === 0);
verifier("descente vers le dernier niveau", proche(niveauBrutAudioA(piste, 0.35), 0.25, 0.001));
const pisteDecalee = { ...piste, decalage: 2 };
verifier("décalage de piste respecté",
  proche(niveauBrutAudioA(pisteDecalee, 2.1), 1, 0.001) && niveauBrutAudioA(pisteDecalee, 0.1) === 0);
verifier("piste vide, niveau zéro",
  niveauBrutAudioA({ ...piste, niveaux: [] }, 0.1) === 0);

// Traitement : seuil, inversion, lissage.
const piloteSimple = { ...piloteAudioDefaut("p1"), seuil: 0, lissage: 0 };
verifier("sans seuil ni lissage, niveau brut",
  niveauAudioA(piste, piloteSimple, 0.1) === 1);
const piloteSeuil = { ...piloteSimple, seuil: 0.5 };
verifier("seuil met le faible à zéro", niveauAudioA(piste, piloteSeuil, 0.3) === 0);
verifier("seuil remet le fort à un", niveauAudioA(piste, piloteSeuil, 0.1) === 1);
const piloteInverse = { ...piloteSimple, inverser: true };
verifier("inversion, fort devient zéro", niveauAudioA(piste, piloteInverse, 0.1) === 0);
verifier("inversion, silence devient un", niveauAudioA(piste, piloteInverse, 0.2) === 1);
const piloteLisse = { ...piloteSimple, lissage: 0.4 };
const picLisse = niveauAudioA(piste, piloteLisse, 0.1);
const voisinLisse = niveauAudioA(piste, piloteLisse, 0.2);
verifier("lissage adoucit le pic", picLisse < 1 && picLisse > 0.3, `pic lissé ${picLisse.toFixed(3)}`);
verifier("lissage relève le voisin", voisinLisse > 0, `voisin lissé ${voisinLisse.toFixed(3)}`);
// Déterminisme : même instant, même niveau, ordre des appels sans effet.
const instants = [0, 0.07, 0.1, 0.23, 0.4, 1];
const premier = instants.map((t) => niveauAudioA(piste, piloteLisse, t));
const second = [...instants].reverse().map((t) => niveauAudioA(piste, piloteLisse, t)).reverse();
verifier("déterminisme du niveau traité", JSON.stringify(premier) === JSON.stringify(second));

// Effet par propriété, silence et plus fort.
const effet = (propriete, force, niveau) =>
  effetAudioPilote({ ...piloteAudioDefaut("p1", propriete), force }, niveau);
verifier("échelle au silence normale", effet("echelle", 0.45, 0).echelle === 1);
verifier("échelle au plus fort", proche(effet("echelle", 0.45, 1).echelle, 1.45, 0.001));
verifier("hauteur de barre au plus fort", proche(effet("echelleY", 1.6, 1).facteurY, 2.6, 0.001));
verifier("opacité au silence", proche(effet("opacite", 0.7, 0).opacite, 0.3, 0.001));
verifier("opacité au plus fort pleine", effet("opacite", 0.7, 1).opacite === 1);
verifier("position y monte au plus fort", effet("y", -6, 1).y === -6);
verifier("position x au silence posée", effet("x", 6, 0).x === 0);
verifier("forces de départ par propriété",
  piloteAudioDefaut("p1", "echelle").force === 0.35 &&
  piloteAudioDefaut("p1", "echelleY").force === 1.2 &&
  piloteAudioDefaut("p1", "y").force === -6);

// Schéma : valeurs par défaut, champs inconnus et bornes refusés.
const parsePilote = schemaAudioPilote.parse({ piste: "p1" });
verifier("schéma pilote par défaut",
  parsePilote.propriete === "echelle" && parsePilote.force === 0.35 &&
  parsePilote.seuil === 0.08 && parsePilote.lissage === 0.12 && !parsePilote.inverser);
verifier("champ inconnu refusé",
  !schemaAudioPilote.safeParse({ piste: "p1", grave: 3 }).success);
verifier("seuil trop fort refusé",
  !schemaAudioPilote.safeParse({ piste: "p1", seuil: 1 }).success);
verifier("propriété inconnue refusée",
  !schemaAudioPilote.safeParse({ piste: "p1", propriete: "rotation" }).success);

// Intégration scène : cercle, barre, titre, groupe et physique ensemble.
const elementBase = {
  couleur: "#efeeea", texte: "", tailleTexte: 64, gras: true,
  epaisseur: 8, rayon: 0, debutSource: 0, vitesse: 1, volume: 0,
  points: [], texteMode: "aucun", texteDebut: 0, textePas: 0.06,
  profondeur: 0, expressions: [], imagesCles: [], enfants: [],
};
const pisteScene = {
  id: "niveau", nom: "Niveau", source: "ia", etat: "prete",
  debutSource: 0, vitesse: 1, decalage: 0, pas: 0.1,
  niveaux: [0, 0, 1, 1, 0, 0],
};
const elements = [
  { ...elementBase, id: "cercle", type: "cercle", x: 50, y: 40, largeur: 30, hauteur: 17, ordre: 2,
    audioPilote: { piste: "niveau", propriete: "echelle", force: 0.5, seuil: 0, lissage: 0, inverser: false } },
  { ...elementBase, id: "barre", type: "rectangle", x: 20, y: 74, largeur: 10, hauteur: 12, ordre: 2,
    audioPilote: { piste: "niveau", propriete: "echelleY", force: 1.5, seuil: 0, lissage: 0, inverser: false } },
  { ...elementBase, id: "titre", type: "texte", x: 50, y: 15, largeur: 80, hauteur: 12, ordre: 3,
    texte: "Titre", audioPilote: { piste: "niveau", propriete: "y", force: -6, seuil: 0, lissage: 0, inverser: false } },
  { ...elementBase, id: "halo", type: "cercle", x: 80, y: 40, largeur: 20, hauteur: 11, ordre: 1,
    audioPilote: { piste: "niveau", propriete: "opacite", force: 0.8, seuil: 0, lissage: 0, inverser: false } },
  { ...elementBase, id: "carte", type: "groupe", x: 50, y: 68, largeur: 60, hauteur: 20, ordre: 1,
    audioPilote: { piste: "niveau", propriete: "echelle", force: 0.25, seuil: 0, lissage: 0, inverser: false },
    enfants: [{ ...elementBase, id: "fond-carte", type: "rectangle", x: 0, y: 0, largeur: 60, hauteur: 20, ordre: 0 }] },
];
const options = { dureePlan: 6, pistesAudio: [pisteScene] };
const auSilence = sceneAplatie(elements, undefined, 0.05, 9 / 16, options);
const auFort = sceneAplatie(elements, undefined, 0.25, 9 / 16, options);
const plat = (plats, id) => plats.find((p) => p.element.id === id);
verifier("cercle normal au silence", proche(plat(auSilence, "cercle").echelle, 1, 0.001));
verifier("cercle pulse au plus fort", proche(plat(auFort, "cercle").echelle, 1.5, 0.001),
  `échelle ${plat(auFort, "cercle").echelle}`);
verifier("barre hauteur normale au silence",
  proche(plat(auSilence, "barre").deformation.echelleY, 1, 0.001));
verifier("barre grandit au plus fort",
  proche(plat(auFort, "barre").deformation.echelleY, 2.5, 0.001),
  `hauteur fois ${plat(auFort, "barre").deformation.echelleY}`);
verifier("titre monte au plus fort", proche(plat(auFort, "titre").y, 9, 0.001),
  `y ${plat(auFort, "titre").y}`);
verifier("halo effacé au silence", proche(plat(auSilence, "halo").opacite, 0.2, 0.001));
verifier("halo plein au plus fort", proche(plat(auFort, "halo").opacite, 1, 0.001));
verifier("groupe piloté, enfant suit",
  proche(plat(auFort, "fond-carte").echelle, 1.25, 0.001));
// Sans piste fournie au rendu, élément à sa place : piste à analyser.
const sansPiste = sceneAplatie(elements, undefined, 0.25, 9 / 16, { dureePlan: 6 });
verifier("sans piste, place inchangée", plat(sansPiste, "cercle").echelle === 1);
// Sans pilotage, rien ne change : projet ancien intact.
const sansPilote = elements.map((e) => ({ ...e, audioPilote: undefined }));
verifier("sans pilotage, image inchangée",
  plat(sceneAplatie(sansPilote, undefined, 0.25, 9 / 16, options), "cercle").echelle === 1);
// Déterminisme de la scène aplatie, ordre inverse compris.
const calcul1 = JSON.stringify(sceneAplatie(elements, undefined, 0.23, 9 / 16, options)
  .map((p) => [p.element.id, p.x, p.y, p.echelle, p.opacite, p.deformation.echelleY]));
sceneAplatie(elements, undefined, 0.45, 9 / 16, options);
const calcul2 = JSON.stringify(sceneAplatie(elements, undefined, 0.23, 9 / 16, options)
  .map((p) => [p.element.id, p.x, p.y, p.echelle, p.opacite, p.deformation.echelleY]));
verifier("déterminisme de la scène pilotée", calcul1 === calcul2);
// Flou de mouvement : la vitesse du pulse est mesurée comme le reste.
const avecFlou = sceneAplatie(elements, undefined, 0.15, 9 / 16, {
  ...options, flouMouvement: { intensite: 1, seuil: 1, maxFlou: 36, imagesCles: [] },
});
verifier("vitesse du titre piloté mesurée",
  Math.abs(plat(avecFlou, "titre").vitesse.y) > 5,
  `vitesse y ${plat(avecFlou, "titre").vitesse.y.toFixed(1)} % par seconde`);

// Validation du contenu : piste introuvable, prête sans niveaux, à
// analyser sans source, force hors bornes, hauteur sur groupe.
const contenuValide = {
  type: "scene-libre", fond: "sombre",
  pistesAudio: [pisteScene],
  elements: [{ id: "cercle", type: "cercle", x: 50, y: 50, largeur: 30, hauteur: 17,
    audioPilote: { piste: "niveau", propriete: "echelle", force: 0.5 } }],
};
verifier("contenu piloté valide", schemaContenuSceneLibre.safeParse(contenuValide).success);
const erreursDe = (contenu) => {
  const r = schemaContenuSceneLibre.safeParse(contenu);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};
verifier("piste introuvable refusée",
  erreursDe({ ...contenuValide, pistesAudio: [] }).some((m) => m.includes("piste audio introuvable")));
verifier("piste prête sans niveau refusée",
  erreursDe({ ...contenuValide, pistesAudio: [{ ...pisteScene, niveaux: [] }] })
    .some((m) => m.includes("sans niveau")));
verifier("piste à analyser sans source refusée",
  erreursDe({ ...contenuValide, pistesAudio: [{ ...pisteScene, etat: "a-analyser", niveaux: [] }] })
    .some((m) => m.includes("sans source")));
verifier("force échelle trop forte refusée",
  erreursDe({ ...contenuValide, elements: [{ ...contenuValide.elements[0],
    audioPilote: { piste: "niveau", propriete: "echelle", force: 3 } }] })
    .some((m) => m.includes("force audio")));
verifier("hauteur sur groupe refusée",
  erreursDe({ ...contenuValide, elements: [{ id: "g", type: "groupe", x: 50, y: 50,
    largeur: 60, hauteur: 20,
    audioPilote: { piste: "niveau", propriete: "echelleY", force: 1 },
    enfants: [{ id: "fond", type: "rectangle", x: 0, y: 0, largeur: 60, hauteur: 20 }] }] })
    .some((m) => m.includes("hauteur seulement")));

// Exemple de preuve valide, cercle plus grand au temps fort qu'au silence.
const exemple = JSON.parse(readFileSync("projets/exemple-audio-pilote.json", "utf8"));
const verification = verifierProjet(exemple);
verifier("exemple audio pilote valide", verification.ok,
  verification.ok ? "" : verification.erreurs.join(" ; "));
if (verification.ok) {
  const contenu = verification.projet.plans[0].contenu;
  const opts = { dureePlan: 6, pistesAudio: contenu.pistesAudio };
  const fort = plat(sceneAplatie(contenu.elements, undefined, 3, 9 / 16, opts), "cercle-voix");
  const calme = plat(sceneAplatie(contenu.elements, undefined, 2.75, 9 / 16, opts), "cercle-voix");
  verifier("exemple, cercle pulse au temps fort", fort.echelle > calme.echelle + 0.2,
    `échelle ${calme.echelle.toFixed(2)} au calme, ${fort.echelle.toFixed(2)} au fort`);
  const barre = plat(sceneAplatie(contenu.elements, undefined, 3, 9 / 16, opts), "barre-musique");
  verifier("exemple, barre haute au temps fort", barre.deformation.echelleY > 2,
    `hauteur fois ${barre.deformation.echelleY.toFixed(2)}`);
}

console.log(echecs ? `${echecs} échec(s) sur ${total}` : `Tous les tests audio pilote passent, ${total} vérifications.`);
process.exit(echecs ? 1 : 0);
