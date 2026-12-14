// Test de l'étape 28 : ressorts et physique simple.
// Lancer : node scripts/test-physique.mjs
import { physiqueA, PHYSIQUE_CHUTE_DEFAUT, PHYSIQUE_RESSORT_DEFAUT } from "../src/physique.ts";
import { sceneAplatie } from "../src/sceneLibreLogique.ts";
import { verifierProjet, schemaPhysique } from "../src/projet.ts";
import { readFileSync } from "node:fs";

let echecs = 0;
const verifier = (nom, condition, detail = "") => {
  console.log(`${condition ? "OK  " : "RATE"} ${nom}${detail ? ` (${detail})` : ""}`);
  if (!condition) echecs++;
};
const proche = (a, b, e = 0.5) => Math.abs(a - b) < e;

// Ressort : départ au point choisi, dépassement, puis pose à la place.
const ressort = { ...PHYSIQUE_RESSORT_DEFAUT, departX: -60, departY: 0 };
verifier("ressort au départ", physiqueA(ressort, 0).x === -60);
const traceRessort = Array.from({ length: 121 }, (_, i) => physiqueA(ressort, i / 30));
verifier("ressort dépasse sa place", Math.max(...traceRessort.map((r) => r.x)) > 3,
  `dépassement max ${Math.max(...traceRessort.map((r) => r.x)).toFixed(1)} %`);
verifier("ressort posé à la fin", traceRessort.at(-1).auRepos && traceRessort.at(-1).x === 0,
  `à 4 s, x ${traceRessort.at(-1).x}`);
// Amortissement 1 : aucun dépassement, pose sans rebond.
const sansRebond = { ...ressort, amortissement: 1 };
const traceSans = Array.from({ length: 121 }, (_, i) => physiqueA(sansRebond, i / 30));
verifier("amortissement 1 sans dépassement", Math.max(...traceSans.map((r) => r.x)) <= 0.01);
verifier("amortissement 1 posé", traceSans.at(-1).auRepos);
// Plus de masse : retour plus lent. Plus de raideur : retour plus rapide.
const positionA = (patch, t) => physiqueA({ ...ressort, ...patch }, t).x;
verifier("masse lourde plus lente", positionA({ masse: 4 }, 0.3) < positionA({ masse: 1 }, 0.3),
  `${positionA({ masse: 4 }, 0.3).toFixed(1)} contre ${positionA({ masse: 1 }, 0.3).toFixed(1)}`);
verifier("raideur forte plus rapide", positionA({ raideur: 480 }, 0.15) > positionA({ raideur: 120 }, 0.15));
// Délai : avant debut, l'élément attend à son départ.
const differe = { ...ressort, debut: 1 };
verifier("délai avant départ", physiqueA(differe, 0.5).x === -60 && physiqueA(differe, 1).x === -60);
// Échelle et rotation de départ reviennent à la normale.
const carte = { ...PHYSIQUE_RESSORT_DEFAUT, departX: 0, departY: 25, echelleDepart: 0.6, rotationDepart: -8 };
verifier("carte petite et penchée au départ",
  proche(physiqueA(carte, 0).echelle, 0.6, 0.001) && physiqueA(carte, 0).rotation === -8);
verifier("carte normale une fois posée",
  physiqueA(carte, 4).echelle === 1 && physiqueA(carte, 4).rotation === 0);

// Chute : départ en hauteur, premier impact au sol, rebonds de plus en
// plus bas, pose finale au sol.
const chute = { ...PHYSIQUE_CHUTE_DEFAUT, hauteur: 45, rebond: 0.65 };
verifier("chute au départ en hauteur", physiqueA(chute, 0).y === -45);
// Temps de chute libre : racine de 2 fois hauteur sur gravité.
const tImpact = Math.sqrt((2 * 45) / 220);
verifier("premier impact au sol", proche(physiqueA(chute, tImpact).y, 0, 0.6),
  `à ${tImpact.toFixed(2)} s, y ${physiqueA(chute, tImpact).y.toFixed(2)}`);
const traceChute = Array.from({ length: 181 }, (_, i) => physiqueA(chute, i / 30));
verifier("chute ne passe jamais sous le sol", Math.max(...traceChute.map((r) => r.y)) <= 0.01,
  `y max ${Math.max(...traceChute.map((r) => r.y)).toFixed(2)}`);
verifier("plusieurs rebonds", traceChute.at(-1).rebonds >= 4,
  `${traceChute.at(-1).rebonds} impacts`);
verifier("chute posée au sol à la fin", traceChute.at(-1).auRepos && traceChute.at(-1).y === 0);
// Hauteurs de rebond décroissantes, mesurées entre impacts.
const sommets = [];
let precedent = traceChute[0].y;
for (let i = 1; i < traceChute.length - 1; i++) {
  const y = traceChute[i].y;
  if (y < precedent && y <= traceChute[i + 1].y && y < -2) sommets.push(-y);
  precedent = y;
}
verifier("rebonds de plus en plus bas",
  sommets.length >= 2 && sommets.every((h, i) => i === 0 || h < sommets[i - 1]),
  sommets.map((h) => h.toFixed(1)).join(", "));
// Rebond 0 : pose au premier impact, sans repartir.
const sansRebondChute = { ...chute, rebond: 0 };
verifier("rebond 0 se pose", physiqueA(sansRebondChute, 2).auRepos &&
  physiqueA(sansRebondChute, 2).rebonds === 1);
// Sol décalé : la pose se fait au sol choisi, pas à la place.
const solDecale = { ...chute, sol: 12 };
verifier("sol décalé respecté", physiqueA(solDecale, 6).y === 12);
// Lancement de côté et frottement : avance, puis glisse jusqu'à l'arrêt.
const lancee = { ...chute, vitesseX: 40, frottement: 0.3 };
const xPose = physiqueA(lancee, 6).x;
verifier("lancement de côté avance", xPose > 10, `x final ${xPose.toFixed(1)}`);
verifier("glissement arrêté", proche(physiqueA(lancee, 6).x, physiqueA(lancee, 9).x, 0.05));
const sansFrottement = { ...chute, vitesseX: 40, frottement: 0 };
verifier("sans frottement avance plus loin", physiqueA(sansFrottement, 3).x > physiqueA(lancee, 3).x);
// Écrasement à l'impact, nul en l'air loin du sol et une fois posé.
verifier("écrasement à l'impact", physiqueA(chute, tImpact).ecrasement > 0.1,
  physiqueA(chute, tImpact).ecrasement.toFixed(2));
verifier("pas d'écrasement en haut", physiqueA(chute, 0.05).ecrasement === 0);
verifier("pas d'écrasement une fois posé", physiqueA(chute, 6).ecrasement < 0.001);
// Rotation pendant la chute, arrêtée une fois posé.
const tournante = { ...chute, rotationVitesse: 180 };
verifier("rotation pendant la chute", physiqueA(tournante, 0.3).rotation > 40);
verifier("rotation arrêtée une fois posée",
  physiqueA(tournante, 6).rotation === physiqueA(tournante, 9).rotation);

// Déterminisme : même instant, même résultat, ordre des appels sans effet.
const instants = [0, 0.13, 0.64, 1.27, 2.5, 4];
const premier = instants.map((t) => physiqueA(chute, t));
const second = [...instants].reverse().map((t) => physiqueA(chute, t)).reverse();
verifier("déterminisme de la chute", JSON.stringify(premier) === JSON.stringify(second));
const premierR = instants.map((t) => physiqueA(ressort, t));
const secondR = [...instants].reverse().map((t) => physiqueA(ressort, t)).reverse();
verifier("déterminisme du ressort", JSON.stringify(premierR) === JSON.stringify(secondR));

// Schéma : valeurs par défaut, champs inconnus et bornes refusés.
const parseRessort = schemaPhysique.parse({ mode: "ressort" });
verifier("schéma ressort par défaut", parseRessort.raideur === 120 && parseRessort.departY === -30);
const parseChute = schemaPhysique.parse({ mode: "chute" });
verifier("schéma chute par défaut", parseChute.gravite === 220 && parseChute.rebond === 0.65);
verifier("champ inconnu refusé", !schemaPhysique.safeParse({ mode: "chute", vent: 3 }).success);
verifier("rebond trop fort refusé", !schemaPhysique.safeParse({ mode: "chute", rebond: 1.2 }).success);
verifier("mode inconnu refusé", !schemaPhysique.safeParse({ mode: "orbite" }).success);

// Intégration scène : images clés, expressions, groupe et physique ensemble.
const elements = [
  {
    id: "titre", type: "texte", x: 50, y: 30, largeur: 80, hauteur: 14,
    couleur: "#efeeea", texte: "Titre", tailleTexte: 72, gras: true,
    epaisseur: 8, rayon: 0, debutSource: 0, vitesse: 1, volume: 0,
    points: [], texteMode: "aucun", texteDebut: 0, textePas: 0.06,
    ordre: 2, profondeur: 0, expressions: [], enfants: [],
    imagesCles: [{ t: 0, x: 0, y: 0, echelle: 1, rotation: 0, opacite: 0, courbe: "standard" },
      { t: 0.4, x: 0, y: 0, echelle: 1, rotation: 0, opacite: 1, courbe: "standard" }],
    physique: { ...PHYSIQUE_CHUTE_DEFAUT, hauteur: 40, rebond: 0.45 },
  },
  {
    id: "carte", type: "groupe", x: 50, y: 68, largeur: 70, hauteur: 24,
    couleur: "#efeeea", texte: "", tailleTexte: 64, gras: true,
    epaisseur: 8, rayon: 0, debutSource: 0, vitesse: 1, volume: 0,
    points: [], texteMode: "aucun", texteDebut: 0, textePas: 0.06,
    ordre: 1, profondeur: 0, expressions: [], imagesCles: [],
    physique: { ...PHYSIQUE_RESSORT_DEFAUT, departX: -70, departY: 0, debut: 0.5 },
    enfants: [{
      id: "fond-carte", type: "rectangle", x: 0, y: 0, largeur: 70, hauteur: 24,
      couleur: "#1f3fe0", texte: "", tailleTexte: 64, gras: true,
      epaisseur: 8, rayon: 24, debutSource: 0, vitesse: 1, volume: 0,
      points: [], texteMode: "aucun", texteDebut: 0, textePas: 0.06,
      ordre: 0, profondeur: 0, expressions: [], enfants: [], imagesCles: [],
    }],
  },
];
const auDepart = sceneAplatie(elements, undefined, 0, 9 / 16, { dureePlan: 5 });
const titreDepart = auDepart.find((p) => p.element.id === "titre");
verifier("titre en hauteur au départ, opacité des images clés",
  proche(titreDepart.y, -10, 0.01) && titreDepart.opacite === 0,
  `y ${titreDepart.y}, opacité ${titreDepart.opacite}`);
const aLaFin = sceneAplatie(elements, undefined, 4.5, 9 / 16, { dureePlan: 5 });
const titreFin = aLaFin.find((p) => p.element.id === "titre");
const carteFin = aLaFin.find((p) => p.element.id === "fond-carte");
verifier("titre posé à sa place", proche(titreFin.y, 30, 0.01) && titreFin.opacite === 1);
verifier("groupe ressort posé, enfant suit", proche(carteFin.x, 50, 0.5) && proche(carteFin.y, 68, 0.01),
  `x ${carteFin.x.toFixed(2)}, y ${carteFin.y}`);
// Même scène, même instant, deux calculs : identiques, ordre inverse compris.
const calcul1 = JSON.stringify(sceneAplatie(elements, undefined, 0.83, 9 / 16, { dureePlan: 5 })
  .map((p) => [p.element.id, p.x, p.y, p.echelle, p.rotation, p.deformation.echelleY]));
sceneAplatie(elements, undefined, 3.1, 9 / 16, { dureePlan: 5 });
const calcul2 = JSON.stringify(sceneAplatie(elements, undefined, 0.83, 9 / 16, { dureePlan: 5 })
  .map((p) => [p.element.id, p.x, p.y, p.echelle, p.rotation, p.deformation.echelleY]));
verifier("déterminisme de la scène aplatie", calcul1 === calcul2);
// Sans physique, rien ne change : projet ancien intact.
const sansPhysique = elements.map((e) => ({ ...e, physique: undefined }));
const platSans = sceneAplatie(sansPhysique, undefined, 0, 9 / 16, { dureePlan: 5 })
  .find((p) => p.element.id === "titre");
verifier("sans physique, place inchangée", platSans.y === 30);

// Exemple de preuve valide, avec titre, balle et carte.
const exemple = JSON.parse(readFileSync("projets/exemple-ressorts-physique.json", "utf8"));
const verification = verifierProjet(exemple);
verifier("exemple ressorts et physique valide", verification.ok,
  verification.ok ? "" : verification.erreurs.join(" ; "));
// Physique et suivi ensemble refusés par le schéma du projet.
const conflit = JSON.parse(JSON.stringify(exemple));
const planConflit = conflit.plans[0].contenu;
planConflit.pistesSuivi = [{ id: "p1", points: [{ t: 0, x: 50, y: 50 }] }];
planConflit.elements.find((e) => e.id === "titre").suivi = { piste: "p1" };
const verificationConflit = verifierProjet(conflit);
verifier("physique et suivi refusés ensemble", !verificationConflit.ok &&
  verificationConflit.erreurs.some((e) => e.includes("physique et suivi")));

console.log(echecs ? `${echecs} échec(s)` : "Tous les tests physique passent.");
process.exit(echecs ? 1 : 0);
