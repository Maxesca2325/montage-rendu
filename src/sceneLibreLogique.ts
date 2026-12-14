// Étape 15 : scène libre, fonctions pures testées par scripts/test-scene-libre.mjs.
// L'IA compose sa propre animation : chaque élément libre a sa position, sa
// taille, sa couleur et ses propres images clés. Ici, seulement les calculs :
// courbes de vitesse, valeurs d'un élément à un instant, ordre d'empilement.
import { physiqueA } from "./physique.ts";
import { effetAudioPilote, niveauAudioA } from "./audioPilote.ts";
import type { CameraScene, Deformation, EffetParticules, ElementLibre, Etalonnage, Expression, FlouMouvement, ImageCle, ImageCleCamera, MasqueLibre, PisteAudio, PisteSuivi, PointMasque, PointSuivi } from "./projet";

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

// Étape 25 : expressions simples, fonctions pures partagées par le rendu
// Remotion et l'aperçu serveur. Liste fermée de règles, aucun code libre,
// aucun hasard, aucun état gardé entre deux images : même scène et même
// instant donnent exactement la même image partout, et on peut sauter à
// n'importe quel instant du plan. Le calcul des valeurs d'un élément avec
// ses expressions vit dans aplatirElements, car suivre et regarder ont
// besoin de la position des autres éléments du même niveau.

/** Instant rejoué par la règle boucle : t ramené dans la période. */
export const tempsBoucle = (
  t: number,
  regle: Extract<Expression, { regle: "boucle" }>,
): number => {
  if (t <= regle.debut) return t;
  const ecoule = t - regle.debut;
  if (regle.mode === "aller-retour") {
    const cycle = ecoule % (2 * regle.periode);
    return regle.debut + (cycle <= regle.periode ? cycle : 2 * regle.periode - cycle);
  }
  return regle.debut + (ecoule % regle.periode);
};

/** Valeur signée d'une oscillation à l'instant t, amplitude comprise. */
export const valeurOscillation = (
  t: number,
  regle: Extract<Expression, { regle: "osciller" }>,
): number => {
  if (t < regle.debut) return 0;
  const u = (((t - regle.debut) / regle.periode + regle.phase) % 1 + 1) % 1;
  const forme =
    regle.forme === "triangle"
      ? u < 0.25
        ? 4 * u
        : u < 0.75
          ? 2 - 4 * u
          : 4 * u - 4
      : Math.sin(2 * Math.PI * u);
  return regle.amplitude * forme;
};

/**
 * Avancement 0 vers 1 lié au plan : de debut, pendant duree, ou jusqu'à
 * la fin du plan quand duree est absente et que la durée du plan est
 * connue. Sans durée de plan connue, repli technique d'une seconde, les
 * rendus donnent toujours la vraie durée.
 */
export const progressionPlan = (
  t: number,
  reglage: { debut: number; duree?: number; courbe: ImageCle["courbe"] },
  dureePlan?: number,
): number => {
  const duree =
    reglage.duree ??
    (dureePlan !== undefined ? Math.max(0.01, dureePlan - reglage.debut) : 1);
  return progression(t, { debut: reglage.debut, duree, courbe: reglage.courbe });
};

/** Valeur d'un compteur à l'instant t, formatée avec ses décimales. */
export const texteCompteur = (
  compteur: NonNullable<ElementLibre["compteur"]>,
  t: number,
  options?: { expressions?: Expression[]; dureePlan?: number },
): string => {
  // Étape 25 : compteur-progression lie la valeur à l'avancement du plan.
  const regle = options?.expressions?.find(
    (ex): ex is Extract<Expression, { regle: "compteur-progression" }> =>
      ex.regle === "compteur-progression",
  );
  const p = regle
    ? progressionPlan(t, regle, options?.dureePlan)
    : progression(t, compteur);
  const de = regle?.de ?? compteur.de;
  const a = regle?.a ?? compteur.a;
  const valeur = de + (a - de) * p;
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

// Étape 20 : parentage et précompositions. On aplatit la scène en éléments
// dessinables avec leur position finale dans le cadre, pour que le rendu
// Remotion et l'aperçu serveur dessinent exactement la même chose.
//
// Règles de position, en % du cadre :
// - élément libre : x et y sont son centre dans le cadre.
// - élément avec parent, ou enfant d'un groupe : x et y sont un décalage
//   depuis le centre du parent ou du groupe (0 et 0 : posé dessus). Pour une
//   ligne, une flèche ou un tracé, x2, y2 et les points sont aussi des
//   décalages depuis ce centre.
// - le mouvement du parent ou du groupe s'ajoute : déplacement, rotation
//   autour de son centre, échelle et opacité multipliées. Un enfant qui
//   tourne avec son parent décrit donc un cercle autour de lui.
// Le rapport largeur sur hauteur du cadre sert à tourner juste : un % de
// largeur et un % de hauteur ne font pas la même longueur à l'écran.

// Étape 23 : masque polygone déjà posé dans le cadre, prêt à découper.
// points en % du cadre, douceur en px sur 1080 de large, échelle et caméra
// déjà comprises. Un élément peut porter plusieurs masques : le sien, plus
// celui de chaque groupe qui le contient. Ils se croisent, la partie
// visible est celle qui passe tous les masques.
export type MasqueCadre = {
  points: { x: number; y: number }[];
  inverser: boolean;
  douceur: number;
};

// Étape 23 : déformation résolue à un instant. Valeurs neutres : échelles
// 1, angles et courbure 0. perspective en px sur 1080.
export type ValeursDeformation = {
  echelleX: number;
  echelleY: number;
  inclinaisonX: number;
  inclinaisonY: number;
  rotationX: number;
  rotationY: number;
  courbure: number;
  perspective: number;
};

export const DEFORMATION_NEUTRE: ValeursDeformation = {
  echelleX: 1, echelleY: 1, inclinaisonX: 0, inclinaisonY: 0,
  rotationX: 0, rotationY: 0, courbure: 0, perspective: 900,
};

export type ElementAplati = {
  element: ElementLibre;
  // Centre final dans le cadre, en %.
  x: number;
  y: number;
  // Arrivée finale d'une ligne ou d'une flèche, en %.
  x2: number;
  y2: number;
  // Points finaux d'un tracé, en %.
  points: { x: number; y: number }[];
  echelle: number;
  rotation: number;
  opacite: number;
  // Étape 21 : profondeur de parallaxe, celle de l'élément plus celle de
  // son groupe ou de son parent. 0 : plan normal.
  profondeur: number;
  // Étape 23 : masques à appliquer, polygones finaux dans le cadre.
  masques: MasqueCadre[];
  // Étape 23 : déformation à l'instant t, neutre si l'élément n'en a pas.
  deformation: ValeursDeformation;
  // Étape 24 : étalonnage résolu à l'instant t, celui de l'élément, sinon
  // celui de son groupe, sinon neutre. Grain et vignettage y valent 0 :
  // ce sont des effets de cadre, au niveau scène seulement.
  etalonnage: ValeursEtalonnage;
  // Étape 24 : réglage de flou de mouvement résolu, celui de l'élément,
  // sinon celui de son groupe, sinon celui de la scène. Absent : pas de flou.
  flouConfig?: ValeursFlouMouvement;
  // Étape 24 : vitesse finale à l'écran, en % du cadre par seconde,
  // parent, groupe et caméra compris. 0 sans flou de mouvement.
  vitesse: { x: number; y: number };
  // Étape 24 : flou directionnel calculé depuis la vitesse, en px sur 1080.
  flou: FlouCalcule;
};

type Transforme = {
  x: number; y: number; echelle: number; rotation: number; opacite: number; profondeur: number;
  // Masques hérités des groupes qui contiennent l'élément. Le masque d'un
  // parent ne se transmet pas, seul celui d'un groupe découpe ses enfants.
  masques: MasqueCadre[];
  // Étape 24 : étalonnage et flou transmis par le groupe contenant.
  // Comme le masque, un parent suivi ne transmet rien.
  etalonnageHerite?: Etalonnage;
  flouHerite?: FlouMouvement;
  // Étape 28 : écrasement d'impact transmis par le groupe contenant,
  // pour qu'un groupe qui tombe écrase ses enfants d'un bloc.
  ecrasementHerite?: number;
};

// Tourne et met à l'échelle un décalage en %, puis le pose sur un centre.
const poser = (
  centre: { x: number; y: number },
  decalage: { x: number; y: number },
  rotation: number,
  echelle: number,
  rapport: number,
) => {
  const rad = (rotation * Math.PI) / 180;
  const ux = decalage.x * rapport * echelle;
  const uy = decalage.y * echelle;
  return {
    x: centre.x + (ux * Math.cos(rad) - uy * Math.sin(rad)) / rapport,
    y: centre.y + ux * Math.sin(rad) + uy * Math.cos(rad),
  };
};

// Étape 23 : masques libres et déformation, fonctions pures partagées par
// le rendu Remotion et l'aperçu serveur, donc même découpe et même
// déformation dans render_frame et dans l'export.

/**
 * Rééchantillonne un polygone fermé à n points, en suivant l'ordre des
 * sommets. Sert quand deux formes animées n'ont pas le même nombre de
 * points : un triangle peut devenir un losange, point par point.
 */
export const reechantillonnerPolygone = (points: PointMasque[], n: number): PointMasque[] => {
  if (points.length === n) return points.map((pt) => ({ ...pt }));
  if (!points.length || n < 1) return [];
  const sortie: PointMasque[] = [];
  for (let i = 0; i < n; i++) {
    const position = (i / n) * points.length;
    const a = points[Math.floor(position) % points.length];
    const b = points[(Math.floor(position) + 1) % points.length];
    const part = position - Math.floor(position);
    sortie.push({ x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part });
  }
  return sortie;
};

/**
 * Points du masque à l'instant t, en % de la boîte de l'élément.
 * Sans image clé : la forme de base. Avec images clés : chaque point
 * voyage vers le point de même rang de la forme suivante, avec la courbe
 * de la forme d'arrivée, comme les autres images clés.
 */
export const pointsMasqueA = (masque: MasqueLibre, t: number): PointMasque[] => {
  const cles = [...(masque.imagesCles ?? [])].sort((a, b) => a.t - b.t);
  if (!cles.length) return masque.points.map((pt) => ({ ...pt }));
  if (t <= cles[0].t) return cles[0].points.map((pt) => ({ ...pt }));
  const derniere = cles[cles.length - 1];
  if (t >= derniere.t) return derniere.points.map((pt) => ({ ...pt }));
  const i = cles.findIndex((cle) => cle.t > t);
  const a = cles[i - 1];
  const b = cles[i];
  const p = COURBES_LIBRES[b.courbe]((t - a.t) / Math.max(1e-6, b.t - a.t));
  const n = Math.max(a.points.length, b.points.length);
  const depart = reechantillonnerPolygone(a.points, n);
  const arrivee = reechantillonnerPolygone(b.points, n);
  return depart.map((pt, rang) => ({
    x: pt.x + (arrivee[rang].x - pt.x) * p,
    y: pt.y + (arrivee[rang].y - pt.y) * p,
  }));
};

/**
 * Pose un polygone de boîte dans le cadre : points en % de la boîte
 * (largeur et hauteur en % du cadre) vers points en % du cadre, avec le
 * centre, la rotation et l'échelle finaux de l'élément ou du groupe.
 */
export const polygoneCadre = (
  points: PointMasque[],
  centre: { x: number; y: number },
  largeur: number,
  hauteur: number,
  rotation: number,
  echelle: number,
  rapport: number,
): { x: number; y: number }[] =>
  points.map((pt) =>
    poser(
      centre,
      { x: ((pt.x - 50) / 100) * largeur, y: ((pt.y - 50) / 100) * hauteur },
      rotation,
      echelle,
      rapport,
    ),
  );

/** Masque final d'un élément ou d'un groupe, polygone posé dans le cadre. */
export const masqueCadreDe = (
  element: ElementLibre,
  centre: { x: number; y: number },
  rotation: number,
  echelle: number,
  t: number,
  rapport: number,
): MasqueCadre | undefined => {
  if (!element.masqueLibre) return undefined;
  return {
    points: polygoneCadre(
      pointsMasqueA(element.masqueLibre, t),
      centre,
      element.largeur,
      element.hauteur,
      rotation,
      echelle,
      rapport,
    ),
    inverser: element.masqueLibre.inverser,
    douceur: element.masqueLibre.douceur * echelle,
  };
};

const PROPRIETES_DEFORMATION = [
  "echelleX", "echelleY", "inclinaisonX", "inclinaisonY", "rotationX", "rotationY", "courbure",
] as const;

/**
 * Déformation à l'instant t. Sans déformation : neutre. Sans image clé :
 * les valeurs de base. Avec images clés : interpolation valeur par valeur,
 * courbe de l'image d'arrivée, comme les autres images clés.
 */
export const valeursDeformation = (
  deformation: Deformation | undefined,
  t: number,
): ValeursDeformation => {
  if (!deformation) return { ...DEFORMATION_NEUTRE };
  const base: ValeursDeformation = {
    echelleX: deformation.echelleX,
    echelleY: deformation.echelleY,
    inclinaisonX: deformation.inclinaisonX,
    inclinaisonY: deformation.inclinaisonY,
    rotationX: deformation.rotationX,
    rotationY: deformation.rotationY,
    courbure: deformation.courbure,
    perspective: deformation.perspective,
  };
  const cles = [...(deformation.imagesCles ?? [])].sort((a, b) => a.t - b.t);
  if (!cles.length) return base;
  const pick = (cle: (typeof cles)[number]): ValeursDeformation => ({
    echelleX: cle.echelleX,
    echelleY: cle.echelleY,
    inclinaisonX: cle.inclinaisonX,
    inclinaisonY: cle.inclinaisonY,
    rotationX: cle.rotationX,
    rotationY: cle.rotationY,
    courbure: cle.courbure,
    perspective: deformation.perspective,
  });
  if (t <= cles[0].t) return pick(cles[0]);
  const derniere = cles[cles.length - 1];
  if (t >= derniere.t) return pick(derniere);
  const i = cles.findIndex((cle) => cle.t > t);
  const a = cles[i - 1];
  const b = cles[i];
  const p = COURBES_LIBRES[b.courbe]((t - a.t) / Math.max(1e-6, b.t - a.t));
  const r = pick(a);
  for (const propriete of PROPRIETES_DEFORMATION)
    r[propriete] = a[propriete] + (b[propriete] - a[propriete]) * p;
  return r;
};

/** Vrai si la déformation change quelque chose à l'image. */
export const deformationActive = (d: ValeursDeformation): boolean =>
  d.echelleX !== 1 || d.echelleY !== 1 || d.inclinaisonX !== 0 || d.inclinaisonY !== 0 ||
  d.rotationX !== 0 || d.rotationY !== 0 || d.courbure !== 0;

/**
 * Transform CSS d'un élément en boîte : centrage, rotation de l'élément,
 * puis déformation. k convertit les px sur 1080 vers la largeur réelle.
 * La perspective vient avant rotationX et rotationY, comme l'exige CSS.
 */
export const transformElementCSS = (plat: ElementAplati, k: number): string => {
  const d = plat.deformation;
  const morceaux = [
    "translate(-50%, -50%)",
    `scale(${plat.echelle})`,
    `rotate(${plat.rotation}deg)`,
  ];
  if (deformationActive(d)) {
    if (d.rotationX !== 0 || d.rotationY !== 0)
      morceaux.push(`perspective(${(d.perspective * k).toFixed(1)}px)`);
    if (d.rotationX !== 0) morceaux.push(`rotateX(${d.rotationX}deg)`);
    if (d.rotationY !== 0) morceaux.push(`rotateY(${d.rotationY}deg)`);
    if (d.inclinaisonX !== 0) morceaux.push(`skewX(${d.inclinaisonX}deg)`);
    if (d.inclinaisonY !== 0) morceaux.push(`skewY(${d.inclinaisonY}deg)`);
    if (d.echelleX !== 1 || d.echelleY !== 1)
      morceaux.push(`scale(${d.echelleX}, ${d.echelleY})`);
  }
  return morceaux.join(" ");
};

/**
 * Matrice 2D de la déformation pour l'aperçu SVG, au format matrix(a b c d).
 * Même ordre que le CSS. La perspective y est approchée par un écrasement
 * en cosinus : rotationY écrase la largeur, rotationX écrase la hauteur.
 * L'export Remotion, lui, fait la vraie perspective.
 */
export const matriceDeformation = (d: ValeursDeformation): [number, number, number, number] => {
  const rad = (degres: number) => (degres * Math.PI) / 180;
  // Matrice [a, b, c, d] : x' = a x + c y, y' = b x + d y.
  const multiplier = (
    m: [number, number, number, number],
    n: [number, number, number, number],
  ): [number, number, number, number] => [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
  ];
  let m: [number, number, number, number] = [
    Math.cos(rad(d.rotationY)), 0, 0, Math.cos(rad(d.rotationX)),
  ];
  m = multiplier(m, [1, 0, Math.tan(rad(d.inclinaisonX)), 1]);
  m = multiplier(m, [1, Math.tan(rad(d.inclinaisonY)), 0, 1]);
  m = multiplier(m, [d.echelleX, 0, 0, d.echelleY]);
  return m;
};

/**
 * Décalage d'une lettre ou d'un mot posé en arc. rang dans la ligne,
 * total unités dans la ligne, taille des lettres en px sur 1080.
 * Courbure positive : milieu relevé, bords plus bas, lettres penchées
 * vers l'extérieur. Le centre ne bouge pas, les deux bords descendent
 * pareil. Même formule dans le rendu et dans l'aperçu.
 */
export const courbureUnite = (
  rang: number,
  total: number,
  courbure: number,
  tailleTexte: number,
): { decalageY: number; rotation: number } => {
  const ecart = rang - (total - 1) / 2;
  const force = courbure / 100;
  return {
    decalageY: force * ecart * ecart * tailleTexte * 0.06,
    rotation: force * ecart * 6,
  };
};

/**
 * Image de masque CSS pour un masque du cadre, en SVG encodé.
 * Blanc visible, noir caché, bord adouci par un flou gaussien quand
 * douceur est positive. largeur et hauteur sont celles du cadre réel,
 * k convertit les px sur 1080. Même dessin que le masque SVG de
 * l'aperçu serveur, donc même découpe.
 */
export const masqueCssUrl = (
  masque: MasqueCadre,
  largeur: number,
  hauteur: number,
  k: number,
): string => {
  const points = masque.points
    .map((pt) => `${((pt.x / 100) * largeur).toFixed(1)},${((pt.y / 100) * hauteur).toFixed(1)}`)
    .join(" ");
  const sigma = masque.douceur * k;
  const filtre = sigma > 0
    ? `<defs><filter id="f" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${sigma.toFixed(2)}"/></filter></defs>`
    : "";
  const fond = masque.inverser
    ? `<rect width="${largeur}" height="${hauteur}" fill="#fff"/><polygon points="${points}" fill="#000"/>`
    : `<polygon points="${points}" fill="#fff"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${largeur}" height="${hauteur}" viewBox="0 0 ${largeur} ${hauteur}">${filtre}<g${sigma > 0 ? ` filter="url(#f)"` : ""}>${fond}</g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
};


// Étape 24 : flou de mouvement et étalonnage, fonctions pures partagées
// par le rendu Remotion et l'aperçu serveur, donc même image dans
// l'aperçu du téléphone, dans render_frame et dans l'export.
//
// Étalonnage : la couleur passe par un filtre SVG identique des deux
// côtés, feColorMatrix pour saturation, teinte et température, puis
// feComponentTransfer pour contraste et niveaux noir et blanc. Le rendu
// pose ce filtre en CSS url() sur l'élément ou sur toute la scène,
// l'aperçu pose le même filtre SVG sur le groupe dessiné. Grain et
// vignettage sont des voiles de cadre dessinés par-dessus, aux mêmes
// positions déterministes des deux côtés.
//
// Flou de mouvement : la vitesse de chaque élément est mesurée à
// l'écran entre t moins 1/60 et t plus 1/60 seconde, parent, groupe et
// caméra compris, puis convertie en flou gaussien directionnel
// feGaussianBlur, étalé dans le sens du mouvement. Même filtre SVG des
// deux côtés. Limite honnête : le flou est une ellipse gaussienne
// alignée sur les axes de l'écran, étirée selon les composantes de la
// vitesse, pas une vraie traînée échantillonnée image par image comme
// le flou de mouvement du plan entier. En diagonale il reste lisible et
// borné, et il coûte un seul filtre par élément flou.

export type ValeursEtalonnage = {
  contraste: number;
  saturation: number;
  temperature: number;
  teinte: number;
  niveauNoir: number;
  niveauBlanc: number;
  grain: number;
  vignettage: number;
  graineGrain: number;
};

export const ETALONNAGE_NEUTRE: ValeursEtalonnage = {
  contraste: 1, saturation: 1, temperature: 0, teinte: 0,
  niveauNoir: 0, niveauBlanc: 1, grain: 0, vignettage: 0, graineGrain: 1,
};

const PROPRIETES_ETALONNAGE = [
  "contraste", "saturation", "temperature", "teinte",
  "niveauNoir", "niveauBlanc", "grain", "vignettage",
] as const;

/**
 * Étalonnage à l'instant t. Sans étalonnage : neutre. Sans image clé :
 * les valeurs de base. Avec images clés : interpolation valeur par
 * valeur, courbe de l'image d'arrivée, comme les autres images clés.
 */
export const valeursEtalonnage = (
  etalonnage: Etalonnage | undefined,
  t: number,
): ValeursEtalonnage => {
  if (!etalonnage) return { ...ETALONNAGE_NEUTRE };
  const base: ValeursEtalonnage = {
    contraste: etalonnage.contraste,
    saturation: etalonnage.saturation,
    temperature: etalonnage.temperature,
    teinte: etalonnage.teinte,
    niveauNoir: etalonnage.niveauNoir,
    niveauBlanc: etalonnage.niveauBlanc,
    grain: etalonnage.grain,
    vignettage: etalonnage.vignettage,
    graineGrain: etalonnage.graineGrain,
  };
  const cles = [...(etalonnage.imagesCles ?? [])].sort((a, b) => a.t - b.t);
  if (!cles.length) return base;
  const pick = (cle: (typeof cles)[number]): ValeursEtalonnage => ({
    contraste: cle.contraste,
    saturation: cle.saturation,
    temperature: cle.temperature,
    teinte: cle.teinte,
    niveauNoir: cle.niveauNoir,
    niveauBlanc: cle.niveauBlanc,
    grain: cle.grain,
    vignettage: cle.vignettage,
    graineGrain: etalonnage.graineGrain,
  });
  if (t <= cles[0].t) return pick(cles[0]);
  const derniere = cles[cles.length - 1];
  if (t >= derniere.t) return pick(derniere);
  const i = cles.findIndex((cle) => cle.t > t);
  const a = cles[i - 1];
  const b = cles[i];
  const p = COURBES_LIBRES[b.courbe]((t - a.t) / Math.max(1e-6, b.t - a.t));
  const r = pick(a);
  for (const propriete of PROPRIETES_ETALONNAGE)
    r[propriete] = a[propriete] + (b[propriete] - a[propriete]) * p;
  return r;
};

/** Vrai si la partie couleur de l'étalonnage change quelque chose. */
export const etalonnageCouleurActif = (v: ValeursEtalonnage): boolean =>
  v.contraste !== 1 || v.saturation !== 1 || v.temperature !== 0 ||
  v.teinte !== 0 || v.niveauNoir !== 0 || v.niveauBlanc !== 1;

/**
 * Matrice couleur 4 par 5 de l'étalonnage, au format feColorMatrix.
 * Saturation, teinte et température composées dans cet ordre. La
 * température chauffe le rouge et refroidit le bleu, ou l'inverse.
 * Au neutre, c'est l'identité.
 */
export const matriceEtalonnage = (v: ValeursEtalonnage): number[] => {
  const multiplier = (m: number[], n: number[]): number[] => {
    const sortie = new Array(20).fill(0);
    for (let ligne = 0; ligne < 4; ligne++)
      for (let colonne = 0; colonne < 5; colonne++) {
        let somme = colonne === 4 ? m[ligne * 5 + 4] : 0;
        for (let k = 0; k < 4; k++) somme += m[ligne * 5 + k] * n[k * 5 + colonne];
        sortie[ligne * 5 + colonne] = somme;
      }
    return sortie;
  };
  const s = v.saturation;
  const saturation = [
    0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s, 0, 0,
    0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s, 0, 0,
    0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s, 0, 0,
    0, 0, 0, 1, 0,
  ];
  const rad = (v.teinte * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const teinte = [
    0.213 + cos * 0.787 - sin * 0.213, 0.715 - cos * 0.715 - sin * 0.715, 0.072 - cos * 0.072 + sin * 0.928, 0, 0,
    0.213 - cos * 0.213 + sin * 0.143, 0.715 + cos * 0.285 + sin * 0.14, 0.072 - cos * 0.072 - sin * 0.283, 0, 0,
    0.213 - cos * 0.213 - sin * 0.787, 0.715 - cos * 0.715 + sin * 0.715, 0.072 + cos * 0.928 + sin * 0.072, 0, 0,
    0, 0, 0, 1, 0,
  ];
  const temperature = [
    1 + 0.25 * v.temperature, 0, 0, 0, 0,
    0, 1 + 0.05 * v.temperature, 0, 0, 0,
    0, 0, 1 - 0.25 * v.temperature, 0, 0,
    0, 0, 0, 1, 0,
  ];
  return multiplier(temperature, multiplier(teinte, saturation));
};

/**
 * Pente et décalage du contraste et des niveaux, par canal, au format
 * feComponentTransfer linéaire. Les niveaux étirent entre niveauNoir et
 * niveauBlanc, le contraste pivote autour du gris moyen. Au neutre,
 * pente 1 et décalage 0.
 */
export const penteEtalonnage = (v: ValeursEtalonnage): { pente: number; decalage: number } => {
  const etendue = Math.max(0.05, v.niveauBlanc - v.niveauNoir);
  const pente = v.contraste / etendue;
  return { pente, decalage: 0.5 - 0.5 * v.contraste - pente * v.niveauNoir };
};

/**
 * Filtre SVG d'étalonnage complet, même texte dans le rendu Remotion
 * (posé en CSS url) et dans l'aperçu serveur (posé sur le groupe).
 * La région du filtre est large pour ne pas couper lueur et ombre.
 */
export const filtreEtalonnageSvg = (id: string, v: ValeursEtalonnage): string => {
  const matrice = matriceEtalonnage(v).map((n) => n.toFixed(4)).join(" ");
  const { pente, decalage } = penteEtalonnage(v);
  const canal = `<feFuncR type="linear" slope="${pente.toFixed(4)}" intercept="${decalage.toFixed(4)}"/><feFuncG type="linear" slope="${pente.toFixed(4)}" intercept="${decalage.toFixed(4)}"/><feFuncB type="linear" slope="${pente.toFixed(4)}" intercept="${decalage.toFixed(4)}"/>`;
  return `<filter id="${id}" x="-60%" y="-60%" width="220%" height="220%" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${matrice}"/><feComponentTransfer>${canal}</feComponentTransfer></filter>`;
};

// Grain de cadre déterministe. Le tirage vient d'un hachage entier de la
// graine, du numéro d'image (30 par seconde) et du numéro du point :
// même graine et même instant, mêmes points partout, et le grain bouge
// d'une image à l'autre comme un vrai grain de film. Plafond technique :
// 900 points au plus, cercles SVG sans image.
export type PointGrain = {
  // Position dans le cadre, en %.
  x: number;
  y: number;
  // Rayon en px sur un cadre de 1080 de large.
  rayon: number;
  opacite: number;
  // Point clair ou sombre.
  clair: boolean;
};

const hachageGrain = (graine: number, image: number, numero: number, sel: number): number => {
  let h = (graine | 0) ^ Math.imul(image + 1, 0x9e3779b1) ^ Math.imul(numero + 1, 0x85ebca6b) ^ Math.imul(sel + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
};

/** Points du grain de cadre à l'instant t, intensité de 0 à 1. */
export const grainA = (graine: number, t: number, intensite: number): PointGrain[] => {
  const force = Math.min(1, Math.max(0, intensite));
  if (force <= 0) return [];
  const nombre = Math.round(900 * force);
  const image = Math.max(0, Math.floor(t * 30));
  const sortie: PointGrain[] = [];
  for (let i = 0; i < nombre; i++) {
    sortie.push({
      x: hachageGrain(graine, image, i, 1) * 100,
      y: hachageGrain(graine, image, i, 2) * 100,
      rayon: 0.8 + hachageGrain(graine, image, i, 3) * 1.1,
      opacite: (0.12 + hachageGrain(graine, image, i, 4) * 0.3) * force,
      clair: hachageGrain(graine, image, i, 5) < 0.5,
    });
  }
  return sortie;
};

/** Opacité du noir dans les coins, pour un vignettage de 0 à 1. */
export const opaciteVignettage = (vignettage: number): number =>
  0.85 * Math.min(1, Math.max(0, vignettage));

/** Voile de vignettage CSS, mêmes arrêts que le dégradé SVG de l'aperçu. */
export const vignettageCss = (vignettage: number): string =>
  `radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(0,0,0,${opaciteVignettage(vignettage).toFixed(3)}) 100%)`;

export type ValeursFlouMouvement = { intensite: number; seuil: number; maxFlou: number };

/**
 * Réglage de flou à l'instant t, ou undefined sans réglage. Les images
 * clés animent intensite et maxFlou, le seuil reste celui de base.
 */
export const valeursFlouMouvement = (
  flou: FlouMouvement | undefined,
  t: number,
): ValeursFlouMouvement | undefined => {
  if (!flou) return undefined;
  const cles = [...(flou.imagesCles ?? [])].sort((a, b) => a.t - b.t);
  if (!cles.length)
    return { intensite: flou.intensite, seuil: flou.seuil, maxFlou: flou.maxFlou };
  const pick = (cle: (typeof cles)[number]): ValeursFlouMouvement => ({
    intensite: cle.intensite, seuil: flou.seuil, maxFlou: cle.maxFlou,
  });
  if (t <= cles[0].t) return pick(cles[0]);
  const derniere = cles[cles.length - 1];
  if (t >= derniere.t) return pick(derniere);
  const i = cles.findIndex((cle) => cle.t > t);
  const a = cles[i - 1];
  const b = cles[i];
  const p = COURBES_LIBRES[b.courbe]((t - a.t) / Math.max(1e-6, b.t - a.t));
  return {
    intensite: a.intensite + (b.intensite - a.intensite) * p,
    seuil: flou.seuil,
    maxFlou: a.maxFlou + (b.maxFlou - a.maxFlou) * p,
  };
};

export type FlouCalcule = {
  // Écarts types du flou gaussien, en px sur 1080 de large.
  sigmaX: number;
  sigmaY: number;
  // Longueur totale du flou dans le sens du mouvement, en px sur 1080.
  longueur: number;
  // Angle du mouvement à l'écran, en degrés, 0 vers la droite, 90 vers le bas.
  angle: number;
  // Vitesse à l'écran, en px sur 1080 par seconde.
  vitesse: number;
};

export const FLOU_NUL: FlouCalcule = { sigmaX: 0, sigmaY: 0, longueur: 0, angle: 0, vitesse: 0 };

/**
 * Flou directionnel depuis la vitesse à l'écran, en % du cadre par
 * seconde. Rapport largeur sur hauteur du cadre. Le temps d'ouverture
 * visé est 1/60 de seconde à intensite 1, comme une caméra à 30 images
 * par seconde avec un obturateur à 180 degrés. Sous le seuil, pas de
 * flou. La longueur ne dépasse jamais maxFlou, plafond de performance.
 */
export const calculerFlou = (
  vitesseX: number,
  vitesseY: number,
  config: ValeursFlouMouvement,
  rapport = 9 / 16,
): FlouCalcule => {
  const vxPx = (vitesseX / 100) * 1080;
  const vyPx = (vitesseY / 100) * (1080 / Math.max(0.1, rapport));
  const vitesse = Math.hypot(vxPx, vyPx);
  const angle = (Math.atan2(vyPx, vxPx) * 180) / Math.PI;
  if (config.intensite <= 0 || config.maxFlou <= 0 || vitesse <= 0)
    return { ...FLOU_NUL, angle, vitesse };
  const seuilPx = (config.seuil / 100) * (1080 / Math.max(0.1, rapport));
  const utile = Math.max(0, vitesse - seuilPx);
  const longueur = Math.min(config.maxFlou, (utile * config.intensite) / 60);
  if (longueur <= 0) return { ...FLOU_NUL, angle, vitesse };
  return {
    sigmaX: (longueur / 2) * (Math.abs(vxPx) / vitesse),
    sigmaY: (longueur / 2) * (Math.abs(vyPx) / vitesse),
    longueur,
    angle,
    vitesse,
  };
};

/**
 * Filtre SVG de flou directionnel, même texte dans le rendu et
 * l'aperçu. sigma en px sur 1080, k convertit vers la largeur réelle.
 */
export const filtreFlouSvg = (id: string, flou: FlouCalcule, k: number): string =>
  `<filter id="${id}" x="-60%" y="-60%" width="220%" height="220%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${(flou.sigmaX * k).toFixed(2)} ${(flou.sigmaY * k).toFixed(2)}"/></filter>`;

/**
 * Position d'une piste à l'instant t, en secondes depuis le début du
 * plan. Interpolation régulière entre les deux points voisins, car une
 * piste de suivi est dense. Avant le premier point et après le dernier,
 * la position de bord est gardée.
 */
export const pointPisteA = (
  piste: PisteSuivi,
  t: number,
): { x: number; y: number; confiance: number; echelle: number } => {
  const points = piste.points;
  const lire = (pt: PointSuivi) => ({
    x: pt.x,
    y: pt.y,
    confiance: pt.confiance ?? 1,
    echelle: pt.echelle ?? 1,
  });
  if (!points.length) return { x: 50, y: 50, confiance: 0, echelle: 1 };
  if (t <= points[0].t) return lire(points[0]);
  const dernier = points[points.length - 1];
  if (t >= dernier.t) return lire(dernier);
  const i = points.findIndex((pt) => pt.t > t);
  const a = points[i - 1];
  const b = points[i];
  const p = (t - a.t) / Math.max(1e-6, b.t - a.t);
  const va = lire(a);
  const vb = lire(b);
  return {
    x: va.x + (vb.x - va.x) * p,
    y: va.y + (vb.y - va.y) * p,
    confiance: va.confiance + (vb.confiance - va.confiance) * p,
    echelle: va.echelle + (vb.echelle - va.echelle) * p,
  };
};


// Étape 28 : déformation finale d'un élément, écrasement d'impact compris.
// L'écrasement d'une chute réduit la hauteur et élargit un peu, comme une
// balle molle, par la même déformation que l'étape 23 : même transform
// dans le rendu Remotion et même matrice dans l'aperçu serveur. Vaut pour
// les éléments en boîte, les autres types ne se déforment pas.
const deformationAvecEcrasement = (
  element: ElementLibre,
  ecrasement: number,
  t: number,
  facteurY = 1,
): ValeursDeformation => {
  const deformation = valeursDeformation(element.deformation, t);
  if (ecrasement <= 0 && facteurY === 1) return deformation;
  return {
    ...deformation,
    echelleX: deformation.echelleX * (1 + ecrasement * 0.6),
    // Étape 29 : la hauteur pilotée par l'audio multiplie la même
    // déformation verticale, donc même barre dans le rendu Remotion et
    // même matrice dans l'aperçu serveur.
    echelleY: deformation.echelleY * (1 - ecrasement) * facteurY,
  };
};

export const aplatirElements = (
  elements: ElementLibre[],
  t: number,
  rapport = 9 / 16,
  options?: { dureePlan?: number; pistesSuivi?: PisteSuivi[]; pistesAudio?: PisteAudio[] },
): ElementAplati[] => {
  const sortie: { plat: ElementAplati; chemin: number[]; rang: number }[] = [];
  let rang = 0;
  // Étape 25 : budget de calcul des expressions, plafond technique. Une
  // scène validée reste très loin dessous, le garde-fou borne les scènes
  // écrites à la main hors schéma. Déterministe : même scène, même ordre,
  // même résultat.
  let budgetExpressions = 20000;

  const visiterNiveau = (niveau: ElementLibre[], ancetre: Transforme | null, chemin: number[]) => {
    const parId = new Map(niveau.map((e) => [e.id, e]));
    const memo = new Map<string, Transforme>();

    // Étape 25 : position d'un élément dans l'espace de son niveau, avant
    // le groupe qui le contient. suivre et regarder travaillent dans cet
    // espace : la cible est au même niveau, donc le même groupe contenant
    // s'appliquera aux deux, et le suivi reste juste dans un groupe.
    type NiveauTr = {
      x: number; y: number; echelle: number; rotation: number;
      opacite: number; profondeur: number; valeurs: ValeursElement;
      ecrasement: number;
      // Étape 29 : hauteur pilotée par l'audio, facteur propre à
      // l'élément en boîte. 1 : hauteur normale.
      facteurY: number;
    };
    const memoNiveau = new Map<string, NiveauTr>();

    // Inverse de poser : décalage qui pose un point sur le centre voulu.
    const deposer = (
      centre: { x: number; y: number },
      point: { x: number; y: number },
      rotation: number,
      echelle: number,
    ) => {
      const rad = (-rotation * Math.PI) / 180;
      const dx = (point.x - centre.x) * rapport;
      const dy = point.y - centre.y;
      const ux = dx * Math.cos(rad) - dy * Math.sin(rad);
      const uy = dx * Math.sin(rad) + dy * Math.cos(rad);
      const ech = Math.max(1e-6, echelle);
      return { x: ux / rapport / ech, y: uy / ech };
    };

    const niveauDe = (e: ElementLibre, instant: number, vus: Set<string>): NiveauTr => {
      const cle = `${e.id}@${instant.toFixed(6)}`;
      const deja = memoNiveau.get(cle);
      if (deja) return deja;
      const parent =
        e.parent && e.parent !== e.id && !vus.has(e.parent)
          ? parId.get(e.parent)
          : undefined;
      const tp = parent
        ? niveauDe(parent, instant, new Set([...vus, e.id]))
        : undefined;
      const expressions = e.expressions ?? [];
      // 1. boucle : les images clés sont lues à l'instant rejoué.
      const boucle = expressions.find(
        (ex): ex is Extract<Expression, { regle: "boucle" }> => ex.regle === "boucle",
      );
      const v = valeursElement(
        e.imagesCles,
        boucle ? tempsBoucle(instant, boucle) : instant,
      );
      const centrePropre = () =>
        tp
          ? poser(tp, { x: e.x + v.x, y: e.y + v.y }, tp.rotation, tp.echelle, rapport)
          : { x: e.x + v.x, y: e.y + v.y };
      if (expressions.length && budgetExpressions-- > 0) {
        const suite = new Set([...vus, e.id]);
        // 2. decalage-cles : copie décalée des images clés de la cible,
        // boucle de la cible comprise, mélangée par force.
        for (const ex of expressions) {
          if (ex.regle !== "decalage-cles" || vus.has(ex.cible)) continue;
          const cible = parId.get(ex.cible);
          if (!cible) continue;
          const boucleCible = (cible.expressions ?? []).find(
            (autre): autre is Extract<Expression, { regle: "boucle" }> =>
              autre.regle === "boucle",
          );
          const instantCible = instant - ex.decalage;
          const copie = valeursElement(
            cible.imagesCles,
            boucleCible ? tempsBoucle(instantCible, boucleCible) : instantCible,
          );
          for (const propriete of PROPRIETES)
            v[propriete] = v[propriete] + (copie[propriete] - v[propriete]) * ex.force;
        }
        // 3. suivre : centre sur la cible passée, amorti par moyenne de
        // trois instants passés, mélangé à sa propre animation par force.
        for (const ex of expressions) {
          if (ex.regle !== "suivre" || vus.has(ex.cible)) continue;
          const cible = parId.get(ex.cible);
          if (!cible) continue;
          const instants: [number, number][] =
            ex.amorti > 0
              ? [
                  [instant - ex.retard, 0.5],
                  [instant - ex.retard - ex.amorti / 2, 0.3],
                  [instant - ex.retard - ex.amorti, 0.2],
                ]
              : [[instant - ex.retard, 1]];
          let viseX = ex.decalageX;
          let viseY = ex.decalageY;
          for (const [instantCible, poids] of instants) {
            const centreCible = niveauDe(cible, instantCible, suite);
            viseX += centreCible.x * poids;
            viseY += centreCible.y * poids;
          }
          const propre = centrePropre();
          const melange = {
            x: propre.x + (viseX - propre.x) * ex.force,
            y: propre.y + (viseY - propre.y) * ex.force,
          };
          if (tp) {
            const decalage = deposer(tp, melange, tp.rotation, tp.echelle);
            v.x = decalage.x - e.x;
            v.y = decalage.y - e.y;
          } else {
            v.x = melange.x - e.x;
            v.y = melange.y - e.y;
          }
        }
        // 4. regarder : rotation vers la cible, plus court chemin angulaire.
        for (const ex of expressions) {
          if (ex.regle !== "regarder" || vus.has(ex.cible)) continue;
          const cible = parId.get(ex.cible);
          if (!cible) continue;
          const centreCible = niveauDe(cible, instant, suite);
          const propre = centrePropre();
          const angle =
            (Math.atan2(centreCible.y - propre.y, rapport * (centreCible.x - propre.x)) *
              180) /
              Math.PI +
            ex.decalageAngle;
          const actuelle = (tp?.rotation ?? 0) + v.rotation;
          const ecart = ((((angle - actuelle) % 360) + 540) % 360) - 180;
          v.rotation += ecart * ex.force;
        }
        // 5. osciller : va-et-vient régulier, une règle par propriété.
        for (const ex of expressions) {
          if (ex.regle !== "osciller") continue;
          const valeur = valeurOscillation(instant, ex);
          if (ex.propriete === "echelle") v.echelle *= 1 + valeur;
          else if (ex.propriete === "opacite") v.opacite += valeur;
          else v[ex.propriete] += valeur;
        }
        // 6. progression : valeur liée à l'avancement du plan.
        for (const ex of expressions) {
          if (ex.regle !== "progression") continue;
          const p = progressionPlan(instant, ex, options?.dureePlan);
          const valeur = ex.de + (ex.a - ex.de) * p;
          if (ex.propriete === "opacite") v.opacite = valeur;
          else if (ex.propriete === "echelle") v.echelle *= valeur;
          else v[ex.propriete] += valeur;
        }
      }
      // Étape 28 : ressorts et physique. Après les images clés et les
      // expressions, le décalage physique s'ajoute autour de la place
      // posée : ressort qui ramène à la place, ou chute qui rebondit sur
      // son sol. Le parent et le groupe contenant s'appliquent ensuite
      // comme pour le reste, donc un groupe qui tombe emmène ses enfants
      // et un enfant peut rebondir dans son groupe. Le suivi de
      // mouvement et la physique ensemble sont refusés par le schéma.
      let ecrasement = 0;
      if (e.physique) {
        const resultat = physiqueA(e.physique, instant);
        v.x += resultat.x;
        v.y += resultat.y;
        v.echelle *= resultat.echelle;
        v.rotation += resultat.rotation;
        ecrasement = resultat.ecrasement;
      }
      // Étape 29 : audio qui pilote l'animation. Après les images
      // clés, les expressions et la physique, le niveau sonore de la
      // piste gardée dans le projet grandit, efface ou déplace
      // l'élément autour de sa place posée. Même piste et même instant,
      // même image dans l'aperçu, render_frame et l'export, car le
      // niveau vient de la piste et pas d'un nouveau décodage du son.
      // Une piste à analyser ou introuvable laisse l'élément à sa
      // place. Un groupe piloté emmène ses enfants d'un bloc, un enfant
      // piloté bouge dans son groupe ou sous son parent.
      let facteurY = 1;
      if (e.audioPilote) {
        const pisteAudio = (options?.pistesAudio ?? []).find(
          (pt) => pt.id === e.audioPilote!.piste,
        );
        if (pisteAudio && pisteAudio.niveaux.length) {
          const effet = effetAudioPilote(
            e.audioPilote,
            niveauAudioA(pisteAudio, e.audioPilote, instant),
          );
          v.x += effet.x;
          v.y += effet.y;
          v.echelle *= effet.echelle;
          v.opacite *= effet.opacite;
          facteurY = effet.facteurY;
        }
      }
      // Étape 26 : suivi de mouvement. Après les images clés et les
      // expressions, le centre de l'élément se colle au point suivi de
      // sa piste, plus son décalage, mélangé par force. Seulement au
      // niveau le plus haut et sans parent, car la piste est en % du
      // cadre, le schéma refuse les autres cas. Pour une ligne ou une
      // flèche, le départ se colle au point et l'arrivée garde son
      // écart, car pointFinal part des mêmes valeurs. La caméra de
      // scène est refusée avec une vidéo de fond par le schéma, donc
      // le point suivi reste le point de la vidéo à l'écran.
      if (e.suivi && !ancetre && !tp) {
        const piste = (options?.pistesSuivi ?? []).find((pt) => pt.id === e.suivi!.piste);
        if (piste) {
          const point = pointPisteA(piste, instant);
          const propre = centrePropre();
          const vise = {
            x: point.x + e.suivi.decalageX,
            y: point.y + e.suivi.decalageY,
          };
          v.x = propre.x + (vise.x - propre.x) * e.suivi.force - e.x;
          v.y = propre.y + (vise.y - propre.y) * e.suivi.force - e.y;
          if (e.suivi.suivreEchelle) v.echelle *= point.echelle;
        }
      }
      // Bornes de sécurité du résultat, quelles que soient les règles.
      v.x = Math.min(500, Math.max(-400, v.x));
      v.y = Math.min(500, Math.max(-400, v.y));
      v.echelle = Math.min(10, Math.max(0, v.echelle));
      v.opacite = Math.min(1, Math.max(0, v.opacite));
      const centre = centrePropre();
      const tr: NiveauTr = {
        ...centre,
        echelle: (tp?.echelle ?? 1) * v.echelle,
        rotation: (tp?.rotation ?? 0) + v.rotation,
        opacite: (tp?.opacite ?? 1) * v.opacite,
        profondeur: (tp?.profondeur ?? 0) + (e.profondeur ?? 0),
        valeurs: v,
        ecrasement,
        facteurY,
      };
      memoNiveau.set(cle, tr);
      return tr;
    };

    // Position finale d'un élément du niveau : espace du niveau, puis le
    // groupe contenant. Le schéma refuse les cycles, les garde-fous de
    // niveauDe évitent de boucler quand même.
    const transformeDe = (e: ElementLibre): Transforme => {
      const deja = memo.get(e.id);
      if (deja) return deja;
      const niveauTr = niveauDe(e, t, new Set());
      let tr: Transforme;
      if (ancetre) {
        const centre = poser(ancetre, niveauTr, ancetre.rotation, ancetre.echelle, rapport);
        tr = {
          ...centre,
          echelle: ancetre.echelle * niveauTr.echelle,
          rotation: ancetre.rotation + niveauTr.rotation,
          opacite: ancetre.opacite * niveauTr.opacite,
          profondeur: ancetre.profondeur + niveauTr.profondeur,
          // Étape 23 : seuls les masques des groupes contenants découpent
          // l'enfant, jamais celui du parent suivi.
          masques: ancetre.masques,
          etalonnageHerite: ancetre.etalonnageHerite,
          flouHerite: ancetre.flouHerite,
          ecrasementHerite: Math.max(ancetre.ecrasementHerite ?? 0, niveauTr.ecrasement),
        };
      } else {
        tr = {
          x: niveauTr.x,
          y: niveauTr.y,
          echelle: niveauTr.echelle,
          rotation: niveauTr.rotation,
          opacite: niveauTr.opacite,
          profondeur: niveauTr.profondeur,
          masques: [],
          ecrasementHerite: niveauTr.ecrasement,
        };
      }
      memo.set(e.id, tr);
      return tr;
    };

    for (const e of niveau) {
      const tr = transformeDe(e);
      const monChemin = [...chemin, e.ordre];
      if (e.type === "groupe") {
        // Le groupe ne se dessine pas : ses enfants se dessinent à sa place,
        // empilés à l'endroit du groupe, dans leur propre ordre.
        // Étape 23 : le masque du groupe découpe tous ses enfants d'un bloc.
        const masqueGroupe = masqueCadreDe(e, tr, tr.rotation, tr.echelle, t, rapport);
        visiterNiveau(
          e.enfants,
          {
            ...tr,
            masques: masqueGroupe ? [...tr.masques, masqueGroupe] : tr.masques,
            // Étape 24 : étalonnage et flou du groupe transmis aux enfants.
            etalonnageHerite: e.etalonnage ?? tr.etalonnageHerite,
            flouHerite: e.flouMouvement ?? tr.flouHerite,
            ecrasementHerite: tr.ecrasementHerite,
          },
          monChemin,
        );
        continue;
      }
      // Étape 25 : valeurs avec expressions, pour que l'arrivée d'une
      // flèche et les points d'un tracé suivent le même mouvement.
      const v = niveauDe(e, t, new Set()).valeurs;
      // Arrivée et points : décalages depuis le centre du parent ou du
      // groupe quand il y en a un, positions du cadre sinon. La rotation et
      // l'échelle finales tournent autour du départ de l'élément.
      const parent = e.parent ? parId.get(e.parent) : undefined;
      const base = parent ? transformeDe(parent) : ancetre;
      const pointFinal = (px: number, py: number) => {
        if (!base) {
          const rel = { x: px + v.x - tr.x, y: py + v.y - tr.y };
          return poser(tr, rel, tr.rotation, tr.echelle, rapport);
        }
        const depart = { x: e.x + v.x, y: e.y + v.y };
        const rel = { x: px + v.x - depart.x, y: py + v.y - depart.y };
        const tourne = poser({ x: 0, y: 0 }, rel, v.rotation, v.echelle, rapport);
        return poser(base, { x: depart.x + tourne.x, y: depart.y + tourne.y }, base.rotation, base.echelle, rapport);
      };
      const arrivee = arriveeTrait(e);
      const fin = pointFinal(arrivee.x2, arrivee.y2);
      // Étape 23 : masques hérités des groupes, plus le masque propre.
      const masquePropre = masqueCadreDe(e, tr, tr.rotation, tr.echelle, t, rapport);
      sortie.push({
        plat: {
          element: e,
          x: tr.x,
          y: tr.y,
          x2: fin.x,
          y2: fin.y,
          points: e.points.map((pt) => pointFinal(pt.x, pt.y)),
          echelle: tr.echelle,
          rotation: tr.rotation,
          opacite: tr.opacite,
          profondeur: tr.profondeur,
          masques: masquePropre ? [...tr.masques, masquePropre] : tr.masques,
          deformation: deformationAvecEcrasement(
            e,
            tr.ecrasementHerite ?? 0,
            t,
            niveauDe(e, t, new Set()).facteurY,
          ),
          etalonnage: valeursEtalonnage(e.etalonnage ?? tr.etalonnageHerite, t),
          flouConfig: valeursFlouMouvement(e.flouMouvement ?? tr.flouHerite, t),
          vitesse: { x: 0, y: 0 },
          flou: FLOU_NUL,
        },
        chemin: monChemin,
        rang: rang++,
      });
    }
  };

  visiterNiveau(elements, null, []);
  // Empilement : ordre du niveau le plus haut d'abord, puis ordre dans le
  // groupe, puis ordre d'écriture. Un élément parenté garde son propre ordre.
  return sortie
    .sort((a, b) => {
      const n = Math.max(a.chemin.length, b.chemin.length);
      for (let i = 0; i < n; i++) {
        const d = (a.chemin[i] ?? 0) - (b.chemin[i] ?? 0);
        if (d) return d;
      }
      return a.rang - b.rang;
    })
    .map(({ plat }) => plat);
};

// Étape 21 : caméra de scène. Zoom, déplacement et rotation de toute la
// scène libre, avec images clés, plus la parallaxe par profondeur.
//
// La caméra vise un centre (50 + x, 50 + y en % du cadre) avec un zoom et
// une rotation. Un élément de profondeur 0 bouge exactement comme la scène.
// La profondeur règle la force du mouvement de caméra pour cet élément :
// facteur 1 + profondeur / 2. Profondeur 1 : facteur 1,5, le premier plan
// traverse plus vite. Profondeur -1 : facteur 0,5, le fond bouge moins.
// Profondeur -2 : facteur 0, collé à l'écran. Caméra au repos (x 0, y 0,
// zoom 1, rotation 0), la scène est inchangée, quelle que soit la
// profondeur : on compose donc la scène comme avant, puis on filme.

export type ValeursCamera = { x: number; y: number; zoom: number; rotation: number };

const CAMERA_NEUTRE: ValeursCamera = { x: 0, y: 0, zoom: 1, rotation: 0 };

/** Valeurs de la caméra à l'instant t, en secondes depuis le début du plan. */
export const valeursCamera = (cles: ImageCleCamera[], t: number): ValeursCamera => {
  if (!cles.length) return { ...CAMERA_NEUTRE };
  const triees = [...cles].sort((a, b) => a.t - b.t);
  const pick = (k: ImageCleCamera): ValeursCamera => ({ x: k.x, y: k.y, zoom: k.zoom, rotation: k.rotation });
  if (t <= triees[0].t) return pick(triees[0]);
  const derniere = triees[triees.length - 1];
  if (t >= derniere.t) return pick(derniere);
  const i = triees.findIndex((k) => k.t > t);
  const a = triees[i - 1];
  const b = triees[i];
  const p = COURBES_LIBRES[b.courbe]((t - a.t) / Math.max(1e-6, b.t - a.t));
  return {
    x: a.x + (b.x - a.x) * p,
    y: a.y + (b.y - a.y) * p,
    // Zoom en progression géométrique : de 1 vers 4, le milieu vaut 2,
    // la vitesse de zoom paraît régulière à l'œil.
    zoom: Math.exp(Math.log(Math.max(0.01, a.zoom)) + (Math.log(Math.max(0.01, b.zoom)) - Math.log(Math.max(0.01, a.zoom))) * p),
    rotation: a.rotation + (b.rotation - a.rotation) * p,
  };
};

/** Force du mouvement de caméra pour une profondeur. 0 donne 1, -2 donne 0. */
export const facteurProfondeur = (profondeur: number): number =>
  Math.min(3, Math.max(0, 1 + (profondeur ?? 0) / 2));

/**
 * Applique la caméra aux éléments aplatis. Sans caméra ou sans image clé,
 * les éléments reviennent inchangés, comme avant l'étape 21.
 */
export const appliquerCamera = (
  plats: ElementAplati[],
  camera: CameraScene | undefined,
  t: number,
  rapport = 9 / 16,
): ElementAplati[] => {
  if (!camera || !camera.imagesCles.length) return plats;
  const cam = valeursCamera(camera.imagesCles, t);
  return plats.map((plat) => {
    const f = facteurProfondeur(plat.profondeur);
    if (f === 0) return plat;
    const zoom = Math.pow(Math.max(0.01, cam.zoom), f);
    const centreVise = { x: 50 + cam.x * f, y: 50 + cam.y * f };
    const rotation = -cam.rotation * f;
    const point = (px: number, py: number) =>
      poser({ x: 50, y: 50 }, { x: px - centreVise.x, y: py - centreVise.y }, rotation, zoom, rapport);
    const centre = point(plat.x, plat.y);
    const fin = point(plat.x2, plat.y2);
    return {
      ...plat,
      x: centre.x,
      y: centre.y,
      x2: fin.x,
      y2: fin.y,
      points: plat.points.map((pt) => point(pt.x, pt.y)),
      echelle: plat.echelle * zoom,
      rotation: plat.rotation + rotation,
      // Étape 23 : les polygones de masque suivent la caméra comme le
      // reste, bord doux compris. Collé à l'écran, rien ne bouge.
      masques: plat.masques.map((masque) => ({
        ...masque,
        points: masque.points.map((pt) => point(pt.x, pt.y)),
        douceur: masque.douceur * zoom,
      })),
    };
  });
};

/**
 * Scène prête à dessiner : aplatissement (parentage, groupes) puis caméra.
 * Le rendu Remotion et l'aperçu serveur passent par ici, donc même image.
 */
export const sceneAplatie = (
  elements: ElementLibre[],
  camera: CameraScene | undefined,
  t: number,
  rapport = 9 / 16,
  options?: { flouMouvement?: FlouMouvement; dureePlan?: number; pistesSuivi?: PisteSuivi[]; pistesAudio?: PisteAudio[] },
): ElementAplati[] => {
  const plats = appliquerCamera(
    aplatirElements(elements, t, rapport, { dureePlan: options?.dureePlan, pistesSuivi: options?.pistesSuivi, pistesAudio: options?.pistesAudio }),
    camera,
    t,
    rapport,
  );
  // Étape 24 : flou de mouvement. Le réglage de scène vaut pour les
  // éléments sans réglage propre ni de groupe. Sans aucun flou, rien ne
  // change et aucun calcul en plus. Avec un flou, la vitesse est mesurée
  // entre t moins 1/60 et t plus 1/60, positions finales caméra comprise,
  // donc un panoramique de caméra floute aussi, comme une vraie caméra.
  const configScene = valeursFlouMouvement(options?.flouMouvement, t);
  const configs = plats.map((plat) => plat.flouConfig ?? configScene);
  if (!configs.some((config) => config && config.intensite > 0 && config.maxFlou > 0))
    return plats.map((plat, i) => (configs[i] ? { ...plat, flouConfig: configs[i] } : plat));
  const pas = 1 / 60;
  const avant = new Map(
    appliquerCamera(aplatirElements(elements, t - pas, rapport, { dureePlan: options?.dureePlan, pistesSuivi: options?.pistesSuivi, pistesAudio: options?.pistesAudio }), camera, t - pas, rapport)
      .map((plat) => [plat.element.id, plat]),
  );
  const apres = new Map(
    appliquerCamera(aplatirElements(elements, t + pas, rapport, { dureePlan: options?.dureePlan, pistesSuivi: options?.pistesSuivi, pistesAudio: options?.pistesAudio }), camera, t + pas, rapport)
      .map((plat) => [plat.element.id, plat]),
  );
  return plats.map((plat, i) => {
    const config = configs[i];
    if (!config) return plat;
    const a = avant.get(plat.element.id);
    const b = apres.get(plat.element.id);
    if (!a || !b) return { ...plat, flouConfig: config };
    const vitesse = { x: (b.x - a.x) / (2 * pas), y: (b.y - a.y) / (2 * pas) };
    return {
      ...plat,
      flouConfig: config,
      vitesse,
      flou: calculerFlou(vitesse.x, vitesse.y, config, rapport),
    };
  });
};

/** Nombre total d'éléments, enfants des groupes compris. */
export const compterElements = (elements: ElementLibre[]): number =>
  elements.reduce((total, e) => total + 1 + compterElements(e.enfants ?? []), 0);

// Étape 22 : particules et effets de lumière.
//
// L'émetteur est un élément libre comme les autres : parentage, groupe,
// images clés et caméra passent par aplatirElements et appliquerCamera,
// donc la position finale de l'émetteur arrive ici dans plat. Les
// particules naissent dans sa zone (largeur et hauteur en % du cadre),
// vivent dureeVie secondes, puis renaissent si boucle est vrai.
//
// Tout est déterministe : le tirage de chaque particule vient d'un hachage
// de la graine, de son numéro et de son cycle de vie. Aucun Math.random,
// aucun état gardé entre deux images. Même graine et même instant donnent
// exactement la même image dans l'aperçu du téléphone, dans render_frame
// et dans l'export, et on peut sauter à n'importe quel instant du plan.
//
// Plafonds techniques pour le téléphone, posés dans le schéma : 240
// particules par émetteur, 600 dans la scène, débit 120 par seconde.
// Le calcul ici est une formule directe par particule, sans simulation
// image par image, donc le coût ne grandit pas avec la durée du plan.

export type ReglagesParticules = {
  effet: EffetParticules;
  nombre: number;
  debit: number;
  vitesse: number;
  direction: number;
  dispersion: number;
  gravite: number;
  vent: number;
  taille: number;
  couleur2?: string;
  opacite: number;
  dureeVie: number;
  balancement: number;
  graine: number;
  debut: number;
  dureeEmission?: number;
  boucle: boolean;
};


// Valeurs de chaque préréglage quand un réglage n'est pas donné.
// Ce sont des choix techniques et visuels, réglables un par un.
// Le nombre par défaut est aussi dans src/projet.ts pour le plafond de
// scène, les tests vérifient que les deux restent d'accord.
export const REGLAGES_PARTICULES_DEFAUT: Record<
  EffetParticules,
  Omit<ReglagesParticules, "effet" | "couleur2" | "dureeEmission" | "graine" | "debut">
> = {
  poussiere: { nombre: 60, debit: 12, vitesse: 3, direction: -90, dispersion: 70, gravite: -1, vent: 1.5, taille: 5, opacite: 0.5, dureeVie: 5, balancement: 0.8, boucle: true },
  etincelles: { nombre: 90, debit: 90, vitesse: 38, direction: -90, dispersion: 360, gravite: 55, vent: 0, taille: 4, opacite: 1, dureeVie: 1.1, balancement: 0, boucle: false },
  pluie: { nombre: 180, debit: 120, vitesse: 65, direction: 82, dispersion: 4, gravite: 20, vent: -4, taille: 3, opacite: 0.55, dureeVie: 1.3, balancement: 0, boucle: true },
  neige: { nombre: 120, debit: 40, vitesse: 9, direction: 90, dispersion: 25, gravite: 1.5, vent: 2, taille: 7, opacite: 0.9, dureeVie: 6, balancement: 1.2, boucle: true },
  personnalise: { nombre: 80, debit: 30, vitesse: 15, direction: -90, dispersion: 60, gravite: 10, vent: 0, taille: 6, opacite: 0.9, dureeVie: 2.5, balancement: 0, boucle: true },
};

/** Réglages complets d'un émetteur : préréglage plus les valeurs données. */
export const reglagesParticules = (element: ElementLibre): ReglagesParticules => {
  const donne = element.particules;
  const effet = donne?.effet ?? "poussiere";
  const defaut = REGLAGES_PARTICULES_DEFAUT[effet];
  return {
    effet,
    nombre: donne?.nombre ?? defaut.nombre,
    debit: donne?.debit ?? defaut.debit,
    vitesse: donne?.vitesse ?? defaut.vitesse,
    direction: donne?.direction ?? defaut.direction,
    dispersion: donne?.dispersion ?? defaut.dispersion,
    gravite: donne?.gravite ?? defaut.gravite,
    vent: donne?.vent ?? defaut.vent,
    taille: donne?.taille ?? defaut.taille,
    couleur2: donne?.couleur2,
    opacite: donne?.opacite ?? defaut.opacite,
    dureeVie: donne?.dureeVie ?? defaut.dureeVie,
    balancement: donne?.balancement ?? defaut.balancement,
    graine: donne?.graine ?? 1,
    debut: donne?.debut ?? 0,
    dureeEmission: donne?.dureeEmission,
    boucle: donne?.boucle ?? defaut.boucle,
  };
};

// Hachage entier déterministe vers [0, 1). Même entrée, même sortie,
// sur toutes les plateformes : que des opérations entières 32 bits.
const tirage = (graine: number, numero: number, cycle: number, sel: number): number => {
  let h = (graine | 0) ^ Math.imul(numero + 1, 0x9e3779b1) ^ Math.imul(cycle + 1, 0x85ebca6b) ^ Math.imul(sel + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
};

export type Particule = {
  // Position finale dans le cadre, en %.
  x: number;
  y: number;
  // Diamètre en px sur un cadre de 1080 de large, échelle comprise.
  taille: number;
  // Longueur du trait en px sur 1080, pour la pluie et les étincelles.
  longueur: number;
  // Angle du trait à l'écran, en degrés, 0 vers la droite, 90 vers le bas.
  angle: number;
  opacite: number;
  couleur: string;
  forme: "cercle" | "trait";
};

/**
 * Particules vivantes d'un émetteur aplati, à l'instant t du plan.
 * La gravité et le vent restent dans le cadre de l'écran, même si
 * l'émetteur tourne ou si la caméra zoome : la pluie tombe vers le bas.
 */
export const particulesA = (plat: ElementAplati, t: number, rapport = 9 / 16): Particule[] => {
  const element = plat.element;
  const r = reglagesParticules(element);
  if (t < r.debut || plat.opacite <= 0) return [];
  const nombre = Math.max(1, Math.min(240, Math.round(r.nombre)));
  // Période d'un emplacement de particule : elle renaît au plus tôt à sa
  // mort, et le débit étale les naissances. Si le débit demande plus que
  // le nombre plafond, c'est le plafond qui gagne, choix technique.
  const periode = Math.max(r.dureeVie, nombre / Math.max(1, r.debit));
  const forme: Particule["forme"] = r.effet === "pluie" || r.effet === "etincelles" ? "trait" : "cercle";
  const sortie: Particule[] = [];

  for (let i = 0; i < nombre; i++) {
    let age: number;
    let cycle = 0;
    if (r.boucle) {
      // Décalage de naissance étalé par le débit, avec pré-remplissage :
      // au début, l'effet est déjà plein, comme une pluie déjà tombée.
      const ecoule = t - r.debut + i / Math.max(1, r.debit);
      cycle = Math.floor(ecoule / periode);
      age = ecoule - cycle * periode;
      // Fin d'émission : plus aucune naissance après debut + dureeEmission.
      if (r.dureeEmission !== undefined && t - age > r.debut + r.dureeEmission) continue;
    } else {
      const naissance = r.debut + i / Math.max(1, r.debit);
      if (r.dureeEmission !== undefined && naissance > r.debut + r.dureeEmission) continue;
      age = t - naissance;
    }
    if (age < 0 || age >= r.dureeVie) continue;

    const u1 = tirage(r.graine, i, cycle, 1);
    const u2 = tirage(r.graine, i, cycle, 2);
    const u3 = tirage(r.graine, i, cycle, 3);
    const u4 = tirage(r.graine, i, cycle, 4);
    const u5 = tirage(r.graine, i, cycle, 5);

    // Naissance dans la zone de l'émetteur, décalage en % du cadre.
    let departX: number;
    let departY: number;
    if (r.effet === "pluie" || r.effet === "neige") {
      departX = (u1 - 0.5) * element.largeur;
      departY = -element.hauteur / 2;
    } else if (r.effet === "etincelles") {
      departX = (u1 - 0.5) * Math.min(element.largeur, 4);
      departY = (u2 - 0.5) * Math.min(element.hauteur, 4);
    } else {
      departX = (u1 - 0.5) * element.largeur;
      departY = (u2 - 0.5) * element.hauteur;
    }
    // La zone suit l'échelle et la rotation finales de l'émetteur.
    const depart = poser(
      { x: plat.x, y: plat.y },
      { x: departX, y: departY },
      plat.rotation,
      plat.echelle,
      rapport,
    );

    // Vitesse de départ, tournée avec l'émetteur. La vitesse est en % de
    // hauteur par seconde : le x est divisé par le rapport pour garder
    // l'angle juste à l'écran, quel que soit le format.
    const angleDepart = ((r.direction + plat.rotation + (u3 - 0.5) * r.dispersion) * Math.PI) / 180;
    const vitesse = r.vitesse * (0.55 + 0.9 * u4) * plat.echelle;
    const vx = (Math.cos(angleDepart) * vitesse) / rapport;
    const vy = Math.sin(angleDepart) * vitesse;

    // Balancement latéral de la neige et de la poussière.
    const balancement = r.balancement
      ? (Math.sin(age * (1.2 + u5) + u5 * Math.PI * 2) * r.balancement * plat.echelle) / rapport
      : 0;

    const x = depart.x + vx * age + ((r.vent * plat.echelle) / rapport) * age + balancement;
    const y = depart.y + vy * age + 0.5 * r.gravite * plat.echelle * age * age;

    // Vitesse à l'écran maintenant, pour orienter les traits.
    const vxEcran = vx * rapport + r.vent * plat.echelle;
    const vyEcran = vy + r.gravite * plat.echelle * age;
    const angle = (Math.atan2(vyEcran, vxEcran) * 180) / Math.PI;
    const vitesseEcran = Math.hypot(vxEcran, vyEcran);

    // Apparition et disparition douces sur la durée de vie.
    const fondu = Math.min(
      1,
      age / Math.max(0.01, 0.15 * r.dureeVie),
      (r.dureeVie - age) / Math.max(0.01, 0.35 * r.dureeVie),
    );
    const opacite = Math.max(0, Math.min(1, r.opacite * fondu)) * plat.opacite;
    if (opacite <= 0.003) continue;

    const taille = r.taille * (0.5 + u5) * plat.echelle;
    sortie.push({
      x,
      y,
      taille,
      // Trait de pluie ou d'étincelle : plus la particule va vite, plus
      // le trait est long. Choix visuel, borné pour rester lisible.
      longueur: forme === "trait" ? Math.min(90, Math.max(taille * 2, vitesseEcran * 0.55)) : taille,
      angle,
      opacite,
      couleur: r.couleur2 && u2 < 0.5 ? r.couleur2 : element.couleur,
      forme,
    });
  }
  return sortie;
};

/** Couleur #rrggbb avec une opacité, au format rgba pour CSS et SVG. */
export const couleurAvecOpacite = (hex: string, opacite: number): string => {
  const m = /^#([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/.exec(hex);
  if (!m) return hex;
  const a = Math.max(0, Math.min(1, opacite));
  return `rgba(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}, ${a.toFixed(3)})`;
};

/**
 * Filtre CSS de lueur et d'ombre portée d'un élément, ou undefined.
 * k convertit les px sur 1080 vers la largeur réelle du cadre.
 * L'aperçu serveur pose les mêmes réglages en feDropShadow SVG.
 */
export const filtreLumiere = (element: ElementLibre, k: number): string | undefined => {
  const morceaux: string[] = [];
  if (element.ombre) {
    const o = element.ombre;
    morceaux.push(
      `drop-shadow(${(o.decalageX * k).toFixed(1)}px ${(o.decalageY * k).toFixed(1)}px ${(o.flou * k).toFixed(1)}px ${couleurAvecOpacite(o.couleur, o.opacite)})`,
    );
  }
  if (element.lueur) {
    const l = element.lueur;
    morceaux.push(
      `drop-shadow(0px 0px ${(l.rayon * k).toFixed(1)}px ${couleurAvecOpacite(l.couleur ?? element.couleur, l.intensite)})`,
    );
  }
  return morceaux.length ? morceaux.join(" ") : undefined;
};
