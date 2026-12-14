// Étape 30 : transitions libres entre plans, calculs purs partagés par le
// rendu Remotion, l'aperçu serveur, l'éditeur et les tests. La composition
// vit dans le champ libre de la transition du plan qui entre, schéma dans
// src/projet.ts. Tous les moments comptent depuis le début de la
// transition, en secondes.
import type { ImageCle, MasqueLibre, Plan, TransitionLibre } from "./projet.ts";
import { pointsMasqueA, valeursElement, type ValeursElement } from "./sceneLibreLogique.ts";

export type { ValeursElement };

/** Valeurs du plan qui entre et du plan qui sort, à t secondes du passage. */
export const valeursTransitionLibre = (
  libre: TransitionLibre,
  t: number,
): { entree: ValeursElement; sortie: ValeursElement } => ({
  entree: valeursElement(libre.entree, t),
  sortie: valeursElement(libre.sortie, t),
});

/** Polygone du masque d'entrée ou de sortie à t, points en % du cadre. */
export const pointsMasqueTransition = (
  masque: MasqueLibre | undefined,
  t: number,
): { x: number; y: number }[] | undefined =>
  masque ? pointsMasqueA(masque, t) : undefined;

/**
 * Chevauchement réel en secondes entre un plan et le plan d'avant.
 * La durée demandée est bornée par les deux plans voisins, moins une
 * image à 30 images par seconde, comme le rendu le faisait déjà pour les
 * anciennes transitions : la durée totale du montage ne change pas.
 * Sans plan d'avant, une transition d'entrée joue seule au début.
 */
export const chevauchementTransition = (
  plan: Plan,
  dureePrecedent: number | undefined,
): number => {
  if (plan.transition.type === "coupe") return 0;
  const voulue = plan.transition.duree;
  const marge = 1 / 30;
  if (dureePrecedent === undefined)
    return Math.max(0, Math.min(voulue, plan.duree - marge));
  return Math.max(0, Math.min(voulue, dureePrecedent - marge, plan.duree - marge));
};

// Champs de temps étirés quand la durée de la transition change dans
// l'éditeur ou par set_transition : la composition garde ses proportions
// au lieu de dépasser la nouvelle durée. Les autres nombres, positions,
// tailles, forces, ne bougent pas.
const CHAMPS_TEMPS = new Set([
  "t",
  "debut",
  "duree",
  "dureeEmission",
  "texteDebut",
  "textePas",
  "periode",
  "retard",
  "amorti",
  "decalage",
]);

const etirerValeur = (valeur: unknown, facteur: number): unknown => {
  if (Array.isArray(valeur)) return valeur.map((v) => etirerValeur(v, facteur));
  if (valeur && typeof valeur === "object") {
    const sortie: Record<string, unknown> = {};
    for (const [cle, v] of Object.entries(valeur as Record<string, unknown>)) {
      sortie[cle] =
        CHAMPS_TEMPS.has(cle) && typeof v === "number"
          ? Math.round(v * facteur * 1000) / 1000
          : etirerValeur(v, facteur);
    }
    return sortie;
  }
  return valeur;
};

/** Même composition, moments étirés ou resserrés au prorata des durées. */
export const etirerTransitionLibre = (
  libre: TransitionLibre,
  ancienneDuree: number,
  nouvelleDuree: number,
): TransitionLibre => {
  if (ancienneDuree <= 0 || nouvelleDuree <= 0 || ancienneDuree === nouvelleDuree)
    return libre;
  return etirerValeur(libre, nouvelleDuree / ancienneDuree) as TransitionLibre;
};

// Compositions prêtes, points de départ que l'IA et Maxime peuvent ensuite
// retoucher. Ce ne sont pas une liste fermée : set_transition accepte
// toute composition libre, et l'éditeur pose celles-ci en un toucher.
export const COMPOSITIONS_TRANSITION = [
  "masque-ouvre",
  "zoom-photo",
  "dechirure",
  "fleche-regard",
] as const;
export type CompositionTransition = (typeof COMPOSITIONS_TRANSITION)[number];

export const NOMS_COMPOSITIONS_TRANSITION: Record<CompositionTransition, string> = {
  "masque-ouvre": "Forme qui s'ouvre",
  "zoom-photo": "Zoom dans la photo",
  dechirure: "Déchirure",
  "fleche-regard": "Flèche qui mène le regard",
};

const cle = (t: number, partiel: Partial<ImageCle>): ImageCle => ({
  t,
  x: 0,
  y: 0,
  echelle: 1,
  rotation: 0,
  opacite: 1,
  courbe: "standard",
  ...partiel,
});

const cerclePoints = (cx: number, cy: number, rayon: number) =>
  Array.from({ length: 16 }, (_, i) => {
    const angle = (i / 16) * Math.PI * 2;
    return {
      x: Math.round((cx + Math.cos(angle) * rayon) * 10) / 10,
      y: Math.round((cy + Math.sin(angle) * rayon) * 10) / 10,
    };
  });

/**
 * Composition prête pour la durée donnée. Les couleurs accent et clair du
 * projet sont passées par l'appelant, pour rester dans la palette.
 */
export const transitionLibrePrete = (
  composition: CompositionTransition,
  duree: number,
  couleurs: { accent: string; clair: string },
): TransitionLibre => {
  const d = Math.max(0.1, duree);
  if (composition === "masque-ouvre") {
    return {
      nom: NOMS_COMPOSITIONS_TRANSITION[composition],
      entree: [cle(0, { echelle: 1.06 }), cle(d, {})],
      sortie: [cle(0, {}), cle(d, { echelle: 1.04, opacite: 0.9 })],
      masqueEntree: {
        points: cerclePoints(50, 50, 2),
        inverser: false,
        douceur: 18,
        imagesCles: [
          { t: 0, points: cerclePoints(50, 50, 2), courbe: "standard" },
          { t: d * 0.85, points: cerclePoints(50, 50, 58), courbe: "standard" },
          {
            t: d,
            points: [
              { x: -10, y: -10 },
              { x: 110, y: -10 },
              { x: 110, y: 110 },
              { x: -10, y: 110 },
            ],
            courbe: "standard",
          },
        ],
      },
      elements: [
        {
          id: "anneau-ouverture",
          type: "cercle",
          x: 50,
          y: 50,
          largeur: 16,
          hauteur: 9,
          couleur: couleurs.accent,
          texte: "",
          tailleTexte: 64,
          gras: true,
          epaisseur: 8,
          rayon: 0,
          debutSource: 0,
          vitesse: 1,
          volume: 0,
          points: [],
          texteMode: "aucun",
          texteDebut: 0,
          textePas: 0.06,
          ordre: 5,
          profondeur: 0,
          expressions: [],
          imagesCles: [
            cle(0, { echelle: 0.4, opacite: 0.9 }),
            cle(d * 0.85, { echelle: 8, opacite: 0 }),
            cle(d, { echelle: 9, opacite: 0 }),
          ],
          enfants: [],
        },
      ],
    };
  }
  if (composition === "zoom-photo") {
    return {
      nom: NOMS_COMPOSITIONS_TRANSITION[composition],
      entree: [
        cle(0, { echelle: 1.35, opacite: 0 }),
        cle(d * 0.45, { echelle: 1.16, opacite: 1 }),
        cle(d, {}),
      ],
      sortie: [
        cle(0, {}),
        cle(d * 0.55, { echelle: 1.45, opacite: 1 }),
        cle(d, { echelle: 1.8, opacite: 0 }),
      ],
      elements: [],
    };
  }
  if (composition === "dechirure") {
    const dents = (xBase: number) => [
      { x: xBase, y: -5 },
      { x: xBase + 7, y: 12 },
      { x: xBase - 3, y: 28 },
      { x: xBase + 8, y: 45 },
      { x: xBase - 2, y: 62 },
      { x: xBase + 7, y: 79 },
      { x: xBase, y: 105 },
      { x: -10, y: 105 },
      { x: -10, y: -5 },
    ];
    return {
      nom: NOMS_COMPOSITIONS_TRANSITION[composition],
      entree: [cle(0, { x: -2 }), cle(d, {})],
      sortie: [cle(0, {}), cle(d, { x: 3, rotation: 1.2 })],
      masqueEntree: {
        points: dents(-8),
        inverser: false,
        douceur: 2,
        imagesCles: [
          { t: 0, points: dents(-8), courbe: "standard" },
          { t: d, points: dents(112), courbe: "standard" },
        ],
      },
      elements: [
        {
          id: "bord-dechirure",
          type: "trace",
          x: 0,
          y: 0,
          largeur: 10,
          hauteur: 10,
          couleur: couleurs.clair,
          texte: "",
          tailleTexte: 64,
          gras: true,
          epaisseur: 7,
          rayon: 0,
          debutSource: 0,
          vitesse: 1,
          volume: 0,
          points: [
            { x: 0, y: -2 },
            { x: 7, y: 12 },
            { x: -3, y: 28 },
            { x: 8, y: 45 },
            { x: -2, y: 62 },
            { x: 7, y: 79 },
            { x: 0, y: 102 },
          ],
          texteMode: "aucun",
          texteDebut: 0,
          textePas: 0.06,
          ordre: 5,
          profondeur: 0,
          expressions: [],
          imagesCles: [
            cle(0, { x: -8, opacite: 1 }),
            cle(d, { x: 112, opacite: 1 }),
          ],
          enfants: [],
        },
      ],
    };
  }
  return {
    nom: NOMS_COMPOSITIONS_TRANSITION[composition],
    entree: [
      cle(0, { x: 6, opacite: 0 }),
      cle(d * 0.55, { x: 0, opacite: 1 }),
      cle(d, {}),
    ],
    sortie: [cle(0, {}), cle(d, { x: -6, opacite: 0.35 })],
    elements: [
      {
        id: "fleche-regard",
        type: "fleche",
        x: 18,
        y: 72,
        x2: 78,
        y2: 38,
        largeur: 60,
        hauteur: 34,
        couleur: couleurs.accent,
        texte: "",
        tailleTexte: 64,
        gras: true,
        epaisseur: 14,
        rayon: 0,
        debutSource: 0,
        vitesse: 1,
        volume: 0,
        points: [],
        dessin: { debut: 0, duree: d * 0.55, courbe: "standard" },
        texteMode: "aucun",
        texteDebut: 0,
        textePas: 0.06,
        ordre: 5,
        profondeur: 0,
        expressions: [],
        imagesCles: [
          cle(0, { opacite: 1 }),
          cle(d * 0.8, { opacite: 1 }),
          cle(d, { opacite: 0 }),
        ],
        enfants: [],
      },
      {
        id: "texte-regard",
        type: "texte",
        x: 50,
        y: 84,
        largeur: 84,
        hauteur: 10,
        couleur: couleurs.clair,
        texte: "Regarde ici",
        tailleTexte: 58,
        gras: true,
        epaisseur: 8,
        rayon: 0,
        debutSource: 0,
        vitesse: 1,
        volume: 0,
        points: [],
        texteMode: "mot",
        texteDebut: d * 0.2,
        textePas: 0.18,
        ordre: 6,
        profondeur: 0,
        expressions: [],
        imagesCles: [
          cle(0, { y: 4, opacite: 0 }),
          cle(d * 0.5, { y: 0, opacite: 1 }),
          cle(d, { y: 0, opacite: 0 }),
        ],
        enfants: [],
      },
    ],
  };
};
