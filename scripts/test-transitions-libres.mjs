// Test de l'étape 30 : transitions libres entre plans.
// Lancer : node scripts/test-transitions-libres.mjs
import { readFileSync } from "node:fs";
import { verifierProjet } from "../src/projet.ts";
import {
  COMPOSITIONS_TRANSITION,
  chevauchementTransition,
  etirerTransitionLibre,
  pointsMasqueTransition,
  transitionLibrePrete,
  valeursTransitionLibre,
} from "../src/transitionLibre.ts";

let echecs = 0;
let total = 0;
const verifier = (nom, condition, detail = "") => {
  total++;
  console.log(`${condition ? "OK  " : "RATE"} ${nom}${detail ? ` (${detail})` : ""}`);
  if (!condition) echecs++;
};
const proche = (a, b, e = 0.02) => Math.abs(a - b) <= e;
const couleurs = { accent: "#1f3fe0", clair: "#efeeea" };

const projetBase = (transition, durees = [3, 3]) => ({
  titre: "Test transitions",
  format: "9:16",
  version: 1,
  plans: durees.map((duree, i) => ({
    id: `p${i + 1}`,
    duree,
    contenu: { type: "animation", animation: "carte-phrase", reglages: { texte: `Plan ${i + 1}` } },
    ...(i === 1 ? { transition } : {}),
  })),
  calques: [],
});

// Anciennes transitions toujours valides, projets existants intacts.
for (const type of ["coupe", "fondu", "glisse-gauche", "glisse-droite", "glisse-haut", "glisse-bas", "zoom", "flash"]) {
  verifier(`ancienne transition ${type} valide`, verifierProjet(projetBase({ type, duree: 0.4 })).ok);
}
verifier(
  "plan sans transition valide comme avant",
  verifierProjet({ titre: "Vieux projet", format: "16:9", version: 1, plans: [{ id: "a", duree: 2, contenu: { type: "animation", animation: "fin", reglages: {} } }], calques: [] }).ok,
);

// Les quatre compositions prêtes valident et se terminent neutres.
for (const composition of COMPOSITIONS_TRANSITION) {
  const libre = transitionLibrePrete(composition, 1.2, couleurs);
  const r = verifierProjet(projetBase({ type: "libre", duree: 1.2, libre }));
  verifier(`composition prête ${composition} valide`, r.ok, r.ok ? "" : r.erreurs.join(" ; "));
  const fin = valeursTransitionLibre(libre, 1.2).entree;
  verifier(
    `${composition} entrée neutre à la fin`,
    fin.x === 0 && fin.y === 0 && fin.echelle === 1 && fin.opacite === 1,
  );
  const debut = valeursTransitionLibre(libre, 0).sortie;
  verifier(`${composition} sortie neutre au début`, debut.echelle === 1 && debut.opacite === 1);
}

// Masque qui s'ouvre : petit au début, couvre le cadre à la fin.
const masque = transitionLibrePrete("masque-ouvre", 1, couleurs);
const pointsDebut = pointsMasqueTransition(masque.masqueEntree, 0);
const pointsFin = pointsMasqueTransition(masque.masqueEntree, 1);
const largeur = (points) => Math.max(...points.map((pt) => pt.x)) - Math.min(...points.map((pt) => pt.x));
verifier("masque petit au début", largeur(pointsDebut) < 10, `largeur ${largeur(pointsDebut).toFixed(1)} %`);
verifier("masque couvre le cadre à la fin", largeur(pointsFin) >= 100, `largeur ${largeur(pointsFin)} %`);
const pointsMilieu = pointsMasqueTransition(masque.masqueEntree, 0.35);
verifier("masque grandit au milieu", largeur(pointsMilieu) > largeur(pointsDebut) && largeur(pointsMilieu) < largeur(pointsFin));

// Zoom photo : la sortie grandit et s'efface, l'entrée revient à 1.
const zoom = transitionLibrePrete("zoom-photo", 1, couleurs);
verifier("zoom sortie grandit", valeursTransitionLibre(zoom, 1).sortie.echelle > 1.5);
verifier("zoom sortie s'efface", valeursTransitionLibre(zoom, 1).sortie.opacite === 0);
verifier("zoom entrée part plus grande", valeursTransitionLibre(zoom, 0).entree.echelle > 1.2);

// Déchirure : le bord traverse de gauche à droite.
const dechirure = transitionLibrePrete("dechirure", 1, couleurs);
const bordDebut = Math.max(...pointsMasqueTransition(dechirure.masqueEntree, 0).map((pt) => pt.x));
const bordFin = Math.min(...pointsMasqueTransition(dechirure.masqueEntree, 1).filter((pt) => pt.x > 0).map((pt) => pt.x));
verifier("déchirure commence à gauche", bordDebut < 5, `bord à ${bordDebut} %`);
verifier("déchirure finit à droite", bordFin > 100, `bord à ${bordFin} %`);

// Flèche et texte par-dessus les deux plans.
const fleche = transitionLibrePrete("fleche-regard", 1.4, couleurs);
verifier("flèche et texte posés", fleche.elements.some((e) => e.type === "fleche") && fleche.elements.some((e) => e.type === "texte"));

// Chevauchement borné par les deux plans, durée totale inchangée.
const planLong = { duree: 3, transition: { type: "libre", duree: 1.2 } };
verifier("chevauchement demandé respecté", proche(chevauchementTransition(planLong, 3), 1.2));
verifier(
  "chevauchement borné par le plan d'avant",
  proche(chevauchementTransition({ duree: 3, transition: { type: "libre", duree: 4 } }, 1), 1 - 1 / 30),
);
verifier(
  "chevauchement borné par le plan qui entre",
  proche(chevauchementTransition({ duree: 0.5, transition: { type: "libre", duree: 2 } }, 5), 0.5 - 1 / 30),
);
verifier("coupe sans chevauchement", chevauchementTransition({ duree: 3, transition: { type: "coupe", duree: 0.4 } }, 3) === 0);
verifier("premier plan, entrée seule bornée", proche(chevauchementTransition(planLong, undefined), 1.2));

// Étirer la durée garde les proportions et reste valide.
const etiree = etirerTransitionLibre(masque, 1, 2);
verifier("étirement double les moments", etiree.masqueEntree.imagesCles[1].t === 1.7);
verifier("composition étirée valide", verifierProjet(projetBase({ type: "libre", duree: 2, libre: etiree })).ok);
const resserree = etirerTransitionLibre(etiree, 2, 0.5);
verifier("resserrement valide", verifierProjet(projetBase({ type: "libre", duree: 0.5, libre: resserree })).ok);

// Refus propres, en français.
const refus = (nom, transition, bout) => {
  const r = verifierProjet(projetBase(transition));
  verifier(nom, !r.ok && r.erreurs.some((e) => e.includes(bout)), r.ok ? "accepté à tort" : r.erreurs[0]);
};
refus("libre sans composition refusée", { type: "libre", duree: 1 }, "sans composition");
refus(
  "composition sans type libre refusée",
  { type: "fondu", duree: 1, libre: transitionLibrePrete("zoom-photo", 1, couleurs) },
  "type différent de libre",
);
refus(
  "entrée non neutre à la fin refusée",
  { type: "libre", duree: 1, libre: { entree: [{ t: 0, opacite: 0 }, { t: 1, opacite: 0.5 }] } },
  "neutre",
);
refus(
  "sortie non neutre au début refusée",
  { type: "libre", duree: 1, libre: { sortie: [{ t: 0, echelle: 1.4 }, { t: 1, opacite: 0 }] } },
  "neutre",
);
refus(
  "moment après la transition refusé",
  { type: "libre", duree: 1, libre: { entree: [{ t: 0, opacite: 0 }, { t: 1.5 }] } },
  "après la fin de la transition",
);
refus(
  "suivi de mouvement dans la transition refusé",
  {
    type: "libre",
    duree: 1,
    libre: { elements: [{ id: "x", type: "texte", texte: "Salut", suivi: { piste: "p1" } }] },
  },
  "suivi de mouvement refusé",
);
refus(
  "pilotage audio dans la transition refusé",
  {
    type: "libre",
    duree: 1,
    libre: { elements: [{ id: "x", type: "cercle", audioPilote: { piste: "a1" } }] },
  },
  "pilotage audio refusé",
);
refus(
  "id en double dans les éléments refusé",
  {
    type: "libre",
    duree: 1,
    libre: {
      elements: [
        { id: "x", type: "cercle" },
        { id: "x", type: "rectangle" },
      ],
    },
  },
  "id en double",
);

// Exemple de preuve : deux transitions composées différemment.
const exemple = JSON.parse(readFileSync(new URL("../projets/exemple-transitions-libres.json", import.meta.url), "utf8"));
const rExemple = verifierProjet(exemple);
verifier("exemple de preuve valide", rExemple.ok, rExemple.ok ? "" : rExemple.erreurs.join(" ; "));
if (rExemple.ok) {
  const libres = rExemple.projet.plans.filter((pl) => pl.transition.type === "libre");
  verifier("exemple avec deux transitions libres", libres.length === 2);
  verifier(
    "deux compositions différentes",
    libres[0].transition.libre.nom !== libres[1].transition.libre.nom &&
      !!libres[0].transition.libre.masqueEntree &&
      !libres[1].transition.libre.masqueEntree,
  );
  verifier(
    "éléments par-dessus dans les deux passages",
    libres.every((pl) => pl.transition.libre.elements.length >= 2),
  );
}

console.log(`\n${total - echecs}/${total} tests réussis.`);
if (echecs) process.exit(1);
