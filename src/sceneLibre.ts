// Étape 15 : scène libre, fonctions pures testées par scripts/test-scene-libre.mjs.
// L'IA compose sa propre animation : chaque élément libre a sa position, sa
// taille, sa couleur et ses propres images clés. Ici, seulement les calculs :
// courbes de vitesse, valeurs d'un élément à un instant, ordre d'empilement.
import type { ElementLibre, ImageCle } from "./projet";

// Courbes de vitesse. Les valeurs de contrôle sont celles de Material 3,
// déjà utilisées pour les images clés des plans entiers. La résolution de la
// courbe de Bézier se fait par dichotomie, sans dépendance.
const bezier = (x1: number, y1: number, x2: number, y2: number) => (t: number) => {
  const borne = Math.min(1, Math.max(0, t));
  if (borne === 0 || borne === 1) return borne;
  let bas = 0;
  let haut = 1;
  let u = borne;
  for (let i = 0; i < 24; i++) {
    u = (bas + haut) / 2;
    const x = 3 * (1 - u) ** 2 * u * x1 + 3 * (1 - u) * u ** 2 * x2 + u ** 3;
    if (x < borne) bas = u;
    else haut = u;
  }
  return 3 * (1 - u) ** 2 * u * y1 + 3 * (1 - u) * u ** 2 * y2 + u ** 3;
};

export const COURBES_LIBRES: Record<ImageCle["courbe"], (t: number) => number> = {
  entree: bezier(0.05, 0.7, 0.1, 1),
  sortie: bezier(0.3, 0, 0.8, 0.15),
  standard: bezier(0.2, 0, 0, 1),
  lineaire: (t) => Math.min(1, Math.max(0, t)),
};

export type ValeursElement = { x: number; y: number; echelle: number; rotation: number; opacite: number };

const NEUTRE: ValeursElement = { x: 0, y: 0, echelle: 1, rotation: 0, opacite: 1 };
const PROPRIETES = ["x", "y", "echelle", "rotation", "opacite"] as const;

/** Décalages d'un élément à l'instant t, en secondes depuis le début du plan. */
export const valeursElement = (cles: ImageCle[], t: number): ValeursElement => {
  if (!cles.length) return { ...NEUTRE };
  const triees = [...cles].sort((a, b) => a.t - b.t);
  const pick = (k: ImageCle): ValeursElement => ({
    x: k.x, y: k.y, echelle: k.echelle, rotation: k.rotation, opacite: k.opacite,
  });
  if (t <= triees[0].t) return pick(triees[0]);
  const derniere = triees[triees.length - 1];
  if (t >= derniere.t) return pick(derniere);
  const i = triees.findIndex((k) => k.t > t);
  const a = triees[i - 1];
  const b = triees[i];
  const p = COURBES_LIBRES[b.courbe]((t - a.t) / Math.max(1e-6, b.t - a.t));
  const r = { ...NEUTRE };
  for (const k of PROPRIETES) r[k] = a[k] + (b[k] - a[k]) * p;
  return r;
};

/** Éléments triés pour le rendu : ordre croissant, l'ordre d'écriture départage. */
export const elementsTries = (elements: ElementLibre[]): ElementLibre[] =>
  elements
    .map((element, index) => ({ element, index }))
    .sort((a, b) => a.element.ordre - b.element.ordre || a.index - b.index)
    .map(({ element }) => element);

/** Point d'arrivée d'une ligne ou d'une flèche, avec repli simple si absent. */
export const arriveeTrait = (element: ElementLibre) => ({
  x2: element.x2 ?? element.x + element.largeur / 2,
  y2: element.y2 ?? element.y,
});

// Étape 16 : gestes de motion design.

/** Progression 0 vers 1 entre debut et debut plus duree, avec la courbe choisie. */
export const progression = (
  t: number,
  reglage: { debut: number; duree: number; courbe: ImageCle["courbe"] } | undefined,
): number => {
  if (!reglage) return 1;
  if (t <= reglage.debut) return 0;
  if (t >= reglage.debut + reglage.duree) return 1;
  return COURBES_LIBRES[reglage.courbe]((t - reglage.debut) / reglage.duree);
};

/** Longueur totale d'un tracé, dans l'unité des points donnés. */
export const longueurTrace = (points: { x: number; y: number }[]): number => {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return total;
};

/** Nombre de lettres ou de mots visibles à l'instant t. */
export const unitesVisibles = (
  texte: string,
  mode: "aucun" | "lettre" | "mot",
  debut: number,
  pas: number,
  t: number,
): number => {
  const total = mode === "mot" ? texte.split(/\s+/).filter(Boolean).length : [...texte].length;
  if (mode === "aucun" || t < debut) return mode === "aucun" ? total : 0;
  return Math.min(total, Math.floor((t - debut) / Math.max(0.01, pas)) + 1);
};

/** Valeur d'un compteur à l'instant t, formatée avec ses décimales. */
export const texteCompteur = (
  compteur: NonNullable<ElementLibre["compteur"]>,
  t: number,
): string => {
  const p = progression(t, compteur);
  const valeur = compteur.de + (compteur.a - compteur.de) * p;
  const formate = valeur.toLocaleString("fr-FR", {
    minimumFractionDigits: compteur.decimales,
    maximumFractionDigits: compteur.decimales,
  });
  return `${compteur.prefixe}${formate}${compteur.suffixe}`;
};

/** Clip CSS d'un masque de révélation, progression 0 vers 1. */
export const clipRevelation = (direction: "gauche" | "droite" | "haut" | "bas", p: number): string => {
  const cache = Math.round((1 - Math.min(1, Math.max(0, p))) * 1000) / 10;
  switch (direction) {
    case "gauche": return `inset(0 ${cache}% 0 0)`;
    case "droite": return `inset(0 0 0 ${cache}%)`;
    case "haut": return `inset(0 0 ${cache}% 0)`;
    case "bas": return `inset(${cache}% 0 0 0)`;
  }
};
