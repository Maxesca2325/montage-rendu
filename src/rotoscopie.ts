// Étape 27 : rotoscopie simple, fonctions pures testées par
// scripts/test-rotoscopie.mjs.
//
// Principe, gratuit et sans compte ni clé : le sujet est détouré dans
// le navigateur du téléphone. Pour une personne, le modèle libre
// MediaPipe Selfie Segmentation (Apache 2.0) donne, pour chaque pixel,
// la confiance que ce pixel appartient à la personne. Pour un objet
// devant un fond uni, la distance de couleur au fond donne la même
// chose sans modèle. Ici on transforme cette confiance en contour :
// nettoyage du masque, plus grande zone gardée, trous remplis, bord
// resserré ou élargi, puis tour du sujet suivi bord à bord et
// simplifié en polygone de 100 points au plus, en % de la boîte de
// l'élément. Ce polygone devient le masqueLibre de l'élément, donc le
// même rendu dans l'aperçu du téléphone, render_frame et l'export,
// sans stocker d'image détourée lourde.
//
// Limites honnêtes : un seul sujet, le plus grand. Un contour
// simplifié, pas un alpha cheveu par cheveu, les bras collés au corps
// ou un trou entre les jambes peuvent se perdre à la simplification.
// Le modèle personne vise un portrait, pas un objet : pour un objet,
// fond uni propre ou masque animé à la main.
import type { MasqueLibre, PointMasque } from "./projet";

/** Confiance sujet par pixel, 0 fond, 255 sujet, lignes de haut en bas. */
export type MasqueAlpha = {
  largeur: number;
  hauteur: number;
  alpha: Uint8ClampedArray;
};

const borne = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Confiances du modèle, de 0 à 1 par pixel, vers un masque alpha. */
export const masqueDepuisProbabilites = (
  probabilites: ArrayLike<number>,
  largeur: number,
  hauteur: number,
): MasqueAlpha => {
  const alpha = new Uint8ClampedArray(largeur * hauteur);
  for (let i = 0; i < alpha.length; i++)
    alpha[i] = Math.round(borne(probabilites[i] ?? 0, 0, 1) * 255);
  return { largeur, hauteur, alpha };
};

/** Masque de catégories du modèle : la classe sujet devient alpha plein. */
export const masqueDepuisCategories = (
  categories: ArrayLike<number>,
  largeur: number,
  hauteur: number,
  classeSujet = 1,
): MasqueAlpha => {
  const alpha = new Uint8ClampedArray(largeur * hauteur);
  for (let i = 0; i < alpha.length; i++)
    alpha[i] = categories[i] === classeSujet ? 255 : 0;
  return { largeur, hauteur, alpha };
};

/** Couleur moyenne des quatre coins, le fond uni le plus probable. */
export const couleurFondCoins = (
  rgba: ArrayLike<number>,
  largeur: number,
  hauteur: number,
): { r: number; g: number; b: number } => {
  const cote = Math.max(1, Math.min(12, Math.floor(Math.min(largeur, hauteur) / 8)));
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  const coins: [number, number][] = [
    [0, 0],
    [largeur - cote, 0],
    [0, hauteur - cote],
    [largeur - cote, hauteur - cote],
  ];
  for (const [x0, y0] of coins)
    for (let y = y0; y < y0 + cote; y++)
      for (let x = x0; x < x0 + cote; x++) {
        const j = (y * largeur + x) * 4;
        r += rgba[j];
        g += rgba[j + 1];
        b += rgba[j + 2];
        n++;
      }
  return { r: r / n, g: g / n, b: b / n };
};

export type OptionsFondUni = {
  couleur?: { r: number; g: number; b: number };
  // Distance de couleur sous laquelle le pixel est du fond, 0 à 1.
  tolerance?: number;
  // Largeur de la transition fond vers sujet, 0 à 1.
  douceur?: number;
};

/**
 * Détourage fond uni : plus la couleur du pixel est loin de la couleur
 * du fond, plus le pixel appartient au sujet. Pour un objet ou une
 * personne devant un mur, un drap ou un fond vert propre.
 */
export const masqueDepuisFondUni = (
  rgba: ArrayLike<number>,
  largeur: number,
  hauteur: number,
  options?: OptionsFondUni,
): MasqueAlpha => {
  const fond = options?.couleur ?? couleurFondCoins(rgba, largeur, hauteur);
  const tolerance = borne(options?.tolerance ?? 0.16, 0.01, 0.9);
  const douceur = borne(options?.douceur ?? 0.12, 0.01, 0.9);
  const alpha = new Uint8ClampedArray(largeur * hauteur);
  const maxDistance = Math.sqrt(3) * 255;
  for (let i = 0; i < alpha.length; i++) {
    const j = i * 4;
    const distance =
      Math.hypot(rgba[j] - fond.r, rgba[j + 1] - fond.g, rgba[j + 2] - fond.b) / maxDistance;
    alpha[i] = Math.round(borne((distance - tolerance) / douceur, 0, 1) * 255);
  }
  return { largeur, hauteur, alpha };
};

/** Part du cadre prise par le sujet au seuil donné, de 0 à 1. */
export const partSujet = (masque: MasqueAlpha, seuil = 0.5): number => {
  if (!masque.alpha.length) return 0;
  const limite = seuil * 255;
  let n = 0;
  for (const v of masque.alpha) if (v >= limite) n++;
  return n / masque.alpha.length;
};

const voisins = (x: number, y: number): [number, number][] => [
  [x + 1, y],
  [x - 1, y],
  [x, y + 1],
  [x, y - 1],
];

// Garde la plus grande zone sujet et remplit ses trous intérieurs.
const plusGrandeZone = (binaire: Uint8Array, largeur: number, hauteur: number): Uint8Array => {
  const vu = new Uint8Array(largeur * hauteur);
  let meilleure: number[] = [];
  for (let depart = 0; depart < binaire.length; depart++) {
    if (!binaire[depart] || vu[depart]) continue;
    const zone: number[] = [];
    const pile = [depart];
    vu[depart] = 1;
    while (pile.length) {
      const i = pile.pop()!;
      zone.push(i);
      const x = i % largeur;
      const y = Math.floor(i / largeur);
      for (const [vx, vy] of voisins(x, y)) {
        if (vx < 0 || vy < 0 || vx >= largeur || vy >= hauteur) continue;
        const j = vy * largeur + vx;
        if (binaire[j] && !vu[j]) {
          vu[j] = 1;
          pile.push(j);
        }
      }
    }
    if (zone.length > meilleure.length) meilleure = zone;
  }
  const sortie = new Uint8Array(largeur * hauteur);
  for (const i of meilleure) sortie[i] = 1;
  // Trous : le fond qui ne touche pas le bord devient sujet.
  const fondVu = new Uint8Array(largeur * hauteur);
  const pile: number[] = [];
  const pousser = (i: number) => {
    if (!sortie[i] && !fondVu[i]) {
      fondVu[i] = 1;
      pile.push(i);
    }
  };
  for (let x = 0; x < largeur; x++) {
    pousser(x);
    pousser((hauteur - 1) * largeur + x);
  }
  for (let y = 0; y < hauteur; y++) {
    pousser(y * largeur);
    pousser(y * largeur + largeur - 1);
  }
  while (pile.length) {
    const i = pile.pop()!;
    const x = i % largeur;
    const y = Math.floor(i / largeur);
    for (const [vx, vy] of voisins(x, y))
      if (vx >= 0 && vy >= 0 && vx < largeur && vy < hauteur) pousser(vy * largeur + vx);
  }
  for (let i = 0; i < sortie.length; i++) if (!sortie[i] && !fondVu[i]) sortie[i] = 1;
  return sortie;
};

// Un pas de resserrement (érosion) ou d'élargissement (dilatation).
const pasBord = (
  binaire: Uint8Array,
  largeur: number,
  hauteur: number,
  resserrer: boolean,
): Uint8Array => {
  const sortie = new Uint8Array(binaire.length);
  for (let y = 0; y < hauteur; y++)
    for (let x = 0; x < largeur; x++) {
      const i = y * largeur + x;
      let garde = resserrer ? 1 : 0;
      for (const [vx, vy] of [...voisins(x, y), [x, y] as [number, number]]) {
        const dedans =
          vx >= 0 && vy >= 0 && vx < largeur && vy < hauteur ? binaire[vy * largeur + vx] : 0;
        if (resserrer && !dedans) garde = 0;
        if (!resserrer && dedans) garde = 1;
      }
      sortie[i] = garde;
    }
  return sortie;
};

export type OptionsNettoyage = {
  seuil?: number;
  // Positif resserre le contour, négatif l'élargit, en px d'analyse.
  retrecir?: number;
};

/**
 * Nettoie un masque de confiance : seuil, plus grande zone, trous
 * remplis, bord resserré ou élargi. Rend un masque net 0 ou 255,
 * prêt pour le contour. Le bord doux final se fait au rendu, par la
 * douceur du masque libre, donc réglable sans recalculer.
 */
export const nettoyerMasque = (masque: MasqueAlpha, options?: OptionsNettoyage): MasqueAlpha => {
  const { largeur, hauteur } = masque;
  const limite = borne(options?.seuil ?? 0.5, 0.05, 0.95) * 255;
  let binaire: Uint8Array = new Uint8Array(largeur * hauteur);
  for (let i = 0; i < binaire.length; i++) binaire[i] = masque.alpha[i] >= limite ? 1 : 0;
  binaire = plusGrandeZone(binaire, largeur, hauteur);
  const retrecir = Math.round(borne(options?.retrecir ?? 0, -8, 8));
  for (let pas = 0; pas < Math.abs(retrecir); pas++)
    binaire = pasBord(binaire, largeur, hauteur, retrecir > 0);
  if (retrecir !== 0) binaire = plusGrandeZone(binaire, largeur, hauteur);
  const alpha = new Uint8ClampedArray(binaire.length);
  for (let i = 0; i < alpha.length; i++) alpha[i] = binaire[i] ? 255 : 0;
  return { largeur, hauteur, alpha };
};

// Tour du sujet : on suit les bords entre pixels sujet et fond,
// arête dirigée par arête dirigée, sujet toujours à droite. La plus
// longue boucle fermée est le contour extérieur, en coordonnées de
// grille, 0 à largeur et 0 à hauteur.
const boucleContour = (binaire: Uint8Array, largeur: number, hauteur: number): PointMasque[] => {
  const sujet = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < largeur && y < hauteur && binaire[y * largeur + x] === 1;
  // Arêtes dirigées du tour, clé départ vers arrivées possibles.
  const aretes = new Map<string, [number, number][]>();
  const ajouter = (x1: number, y1: number, x2: number, y2: number) => {
    const cle = `${x1},${y1}`;
    const liste = aretes.get(cle) ?? [];
    liste.push([x2, y2]);
    aretes.set(cle, liste);
  };
  for (let y = 0; y < hauteur; y++)
    for (let x = 0; x < largeur; x++) {
      if (!sujet(x, y)) continue;
      if (!sujet(x, y - 1)) ajouter(x, y, x + 1, y);
      if (!sujet(x + 1, y)) ajouter(x + 1, y, x + 1, y + 1);
      if (!sujet(x, y + 1)) ajouter(x + 1, y + 1, x, y + 1);
      if (!sujet(x - 1, y)) ajouter(x, y + 1, x, y);
    }
  let meilleure: PointMasque[] = [];
  const utilisees = new Set<string>();
  for (const [cle, arrivees] of aretes) {
    for (const arrivee of arrivees) {
      const idArete = `${cle}>${arrivee[0]},${arrivee[1]}`;
      if (utilisees.has(idArete)) continue;
      const [sx, sy] = cle.split(",").map(Number);
      const boucle: PointMasque[] = [{ x: sx, y: sy }];
      let courant: [number, number] = [sx, sy];
      let suivant: [number, number] | undefined = arrivee;
      let garde = 0;
      while (suivant && garde++ < aretes.size * 4 + 16) {
        utilisees.add(`${courant[0]},${courant[1]}>${suivant[0]},${suivant[1]}`);
        if (suivant[0] === sx && suivant[1] === sy) break;
        boucle.push({ x: suivant[0], y: suivant[1] });
        const precedent = courant;
        courant = suivant;
        const options = (aretes.get(`${courant[0]},${courant[1]}`) ?? []).filter(
          ([ax, ay]) => !utilisees.has(`${courant[0]},${courant[1]}>${ax},${ay}`),
        );
        if (!options.length) {
          suivant = undefined;
          break;
        }
        // Au croisement en diagonale, on tourne le plus à droite pour
        // rester sur le tour extérieur du même sujet.
        const dx = courant[0] - precedent[0];
        const dy = courant[1] - precedent[1];
        const score = ([ax, ay]: [number, number]) => {
          const ox = ax - courant[0];
          const oy = ay - courant[1];
          const croix = dx * oy - dy * ox;
          const dot = dx * ox + dy * oy;
          return croix > 0 ? 0 : dot > 0 ? 1 : croix < 0 ? 2 : 3;
        };
        options.sort((a, b) => score(a) - score(b));
        suivant = options[0];
      }
      if (boucle.length > meilleure.length) meilleure = boucle;
    }
  }
  return meilleure;
};

// Simplification de polygone fermé, distance au segment, tolérance en
// points de %. On monte la tolérance jusqu'à tenir dans maxPoints.
export const simplifierContour = (points: PointMasque[], maxPoints = 80): PointMasque[] => {
  if (points.length <= maxPoints) return points.map((pt) => ({ ...pt }));
  let tolerance = 0.15;
  let gardees = points;
  for (let essai = 0; essai < 40 && gardees.length > maxPoints; essai++) {
    const garder = new Array(points.length).fill(false);
    // Deux ancres opposées, le point le plus haut et le plus bas.
    let haut = 0;
    let bas = 0;
    points.forEach((pt, i) => {
      if (pt.y < points[haut].y) haut = i;
      if (pt.y > points[bas].y) bas = i;
    });
    garder[haut] = true;
    garder[bas] = true;
    const pile: [number, number][] = [
      [haut, bas],
      [bas, haut],
    ];
    const suivant = (i: number) => (i + 1) % points.length;
    while (pile.length) {
      const [a, b] = pile.pop()!;
      const pa = points[a];
      const pb = points[b];
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      const longueur = Math.hypot(dx, dy) || 1;
      let pire = -1;
      let pireDistance = tolerance;
      for (let i = suivant(a); i !== b; i = suivant(i)) {
        const distance =
          Math.abs(dy * points[i].x - dx * points[i].y + pb.x * pa.y - pb.y * pa.x) / longueur;
        if (distance > pireDistance) {
          pireDistance = distance;
          pire = i;
        }
      }
      if (pire >= 0) {
        garder[pire] = true;
        pile.push([a, pire], [pire, b]);
      }
    }
    gardees = points.filter((_, i) => garder[i]);
    tolerance *= 1.35;
  }
  if (gardees.length > maxPoints) {
    const pas = gardees.length / maxPoints;
    const sortie: PointMasque[] = [];
    for (let i = 0; i < maxPoints; i++) sortie.push({ ...gardees[Math.floor(i * pas)] });
    return sortie;
  }
  return gardees.map((pt) => ({ ...pt }));
};

export type OptionsContour = OptionsNettoyage & {
  maxPoints?: number;
};

/**
 * Contour du sujet en % de la boîte, prêt pour masqueLibre.points.
 * Vide si aucun sujet net ne ressort au seuil choisi.
 */
export const contourDepuisMasque = (
  masque: MasqueAlpha,
  options?: OptionsContour,
): PointMasque[] => {
  const propre = nettoyerMasque(masque, options);
  const binaire = new Uint8Array(propre.alpha.length);
  for (let i = 0; i < binaire.length; i++) binaire[i] = propre.alpha[i] ? 1 : 0;
  const boucle = boucleContour(binaire, propre.largeur, propre.hauteur);
  if (boucle.length < 3) return [];
  const enPourcent = boucle.map((pt) => ({
    x: Math.round(((pt.x / propre.largeur) * 100) * 100) / 100,
    y: Math.round(((pt.y / propre.hauteur) * 100) * 100) / 100,
  }));
  // Retire les points alignés évidents avant simplification fine.
  const sansAlignes = enPourcent.filter((pt, i) => {
    const avant = enPourcent[(i + enPourcent.length - 1) % enPourcent.length];
    const apres = enPourcent[(i + 1) % enPourcent.length];
    const croix = (pt.x - avant.x) * (apres.y - pt.y) - (pt.y - avant.y) * (apres.x - pt.x);
    return Math.abs(croix) > 1e-9;
  });
  const contour = simplifierContour(
    sansAlignes.length >= 3 ? sansAlignes : enPourcent,
    borne(Math.round(options?.maxPoints ?? 80), 3, 100),
  );
  return contour.length >= 3 ? contour : [];
};

/**
 * Masque libre final depuis des contours datés. Un seul contour donne
 * un masque fixe, plusieurs donnent des images clés animées, courbe
 * régulière car les contours sont déjà le mouvement.
 */
export const masqueLibreDepuisContours = (
  contours: { t: number; points: PointMasque[] }[],
  douceurBord = 4,
): MasqueLibre | null => {
  const valides = contours
    .filter((c) => c.points.length >= 3)
    .sort((a, b) => a.t - b.t)
    .slice(0, 60);
  if (!valides.length) return null;
  if (valides.length === 1)
    return { points: valides[0].points, inverser: false, douceur: douceurBord, imagesCles: [] };
  return {
    points: valides[0].points,
    inverser: false,
    douceur: douceurBord,
    imagesCles: valides.map((c) => ({ t: c.t, points: c.points, courbe: "lineaire" as const })),
  };
};

/**
 * Applique un masque alpha à des pixels RGBA de même taille, pour
 * l'aperçu détouré dans l'éditeur. Le projet, lui, garde le contour.
 */
export const appliquerMasqueRgba = (
  rgba: ArrayLike<number>,
  masque: MasqueAlpha,
): Uint8ClampedArray => {
  const sortie = new Uint8ClampedArray(masque.largeur * masque.hauteur * 4);
  for (let i = 0; i < masque.alpha.length; i++) {
    const j = i * 4;
    sortie[j] = rgba[j];
    sortie[j + 1] = rgba[j + 1];
    sortie[j + 2] = rgba[j + 2];
    sortie[j + 3] = Math.round(((rgba[j + 3] ?? 255) * masque.alpha[i]) / 255);
  }
  return sortie;
};

/** Redimensionne un masque alpha au plus proche, pour l'aperçu. */
export const redimensionnerMasque = (
  masque: MasqueAlpha,
  largeur: number,
  hauteur: number,
): MasqueAlpha => {
  const alpha = new Uint8ClampedArray(largeur * hauteur);
  for (let y = 0; y < hauteur; y++)
    for (let x = 0; x < largeur; x++) {
      const sx = Math.min(masque.largeur - 1, Math.floor((x / largeur) * masque.largeur));
      const sy = Math.min(masque.hauteur - 1, Math.floor((y / hauteur) * masque.hauteur));
      alpha[y * largeur + x] = masque.alpha[sy * masque.largeur + sx];
    }
  return { largeur, hauteur, alpha };
};
