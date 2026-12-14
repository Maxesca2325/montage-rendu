// Étape 31 : texte 3D et formes extrudées, calculs purs.
//
// Aucun WebGL, aucun Three.js ici : la face avant d'une forme est un
// polygone, la face arrière est le même polygone décalé par le vecteur
// de profondeur, et chaque côté visible est le quadrilatère entre un
// bord avant et le même bord arrière, ombré selon la lumière. Le texte
// est dessiné en couches décalées le long du même vecteur, de la couche
// arrière sombre à la face avant claire. Ce fichier ne dessine rien :
// il rend des points et des couleurs, que le rendu Remotion
// (src/SceneLibre.tsx) et l'aperçu serveur (serveur/apercu.ts) posent
// en SVG avec les mêmes chiffres, donc même image dans l'aperçu du
// téléphone, dans render_frame et dans l'export. Testé par
// scripts/test-extrusion.mjs.
import type { ElementLibre, Extrusion, FormeExtrudee } from "./projet";
import { COURBES_LIBRES } from "./sceneLibreLogique.ts";

export type Point = { x: number; y: number };

/** Réglages d'extrusion quand l'élément n'en porte pas, forme extrudée seule. */
export const EXTRUSION_DEFAUT: Extrusion = {
  forme: "etoile",
  police: "titre",
  epaisseur: 28,
  profondeur: 0,
  lumiereAngle: -50,
  lumiereIntensite: 0.65,
  rotationX: -12,
  rotationY: -18,
  branches: 5,
  rayonInterieur: 0.5,
  biseau: 3,
  imagesCles: [],
};

/** Ombre au sol quand extrusion.ombre est absente. */
export const OMBRE_EXTRUSION_DEFAUT = {
  couleur: "#000000",
  decalageX: 0,
  decalageY: 22,
  flou: 16,
  opacite: 0.38,
};

/** Valeurs d'extrusion à un instant, images clés interpolées. */
export type ValeursExtrusion = {
  forme: FormeExtrudee;
  police: Extrusion["police"];
  epaisseur: number;
  profondeur: number;
  couleurFace?: string;
  couleurCote?: string;
  couleurArriere?: string;
  lumiereAngle: number;
  lumiereIntensite: number;
  ombre: { couleur: string; decalageX: number; decalageY: number; flou: number; opacite: number };
  rotationX: number;
  rotationY: number;
  branches: number;
  rayonInterieur: number;
  biseau: number;
};

const PROPRIETES_ANIMEES = [
  "epaisseur",
  "profondeur",
  "rotationX",
  "rotationY",
  "lumiereAngle",
] as const;

/**
 * Valeurs à l'instant t, en secondes depuis le début du plan. Sans
 * image clé : les valeurs de base. Avec images clés : interpolation
 * valeur par valeur avec la courbe de l'image d'arrivée, et un champ
 * absent dans une image vaut la valeur de base, donc animer la seule
 * rotation ne touche pas à l'épaisseur.
 */
export const valeursExtrusion = (
  extrusion: Extrusion | undefined,
  t: number,
): ValeursExtrusion => {
  const base = extrusion ?? EXTRUSION_DEFAUT;
  const valeurs: ValeursExtrusion = {
    forme: base.forme,
    police: base.police,
    epaisseur: base.epaisseur,
    profondeur: base.profondeur,
    couleurFace: base.couleurFace,
    couleurCote: base.couleurCote,
    couleurArriere: base.couleurArriere,
    lumiereAngle: base.lumiereAngle,
    lumiereIntensite: base.lumiereIntensite,
    ombre: base.ombre ? { ...base.ombre } : { ...OMBRE_EXTRUSION_DEFAUT },
    rotationX: base.rotationX,
    rotationY: base.rotationY,
    branches: base.branches,
    rayonInterieur: base.rayonInterieur,
    biseau: base.biseau,
  };
  const cles = [...(base.imagesCles ?? [])].sort((a, b) => a.t - b.t);
  if (!cles.length) return valeurs;
  const pick = (cle: (typeof cles)[number]) => {
    const sortie = { ...valeurs };
    for (const propriete of PROPRIETES_ANIMEES)
      if (cle[propriete] !== undefined) sortie[propriete] = cle[propriete];
    return sortie;
  };
  if (t <= cles[0].t) return pick(cles[0]);
  const derniere = cles[cles.length - 1];
  if (t >= derniere.t) return pick(derniere);
  const i = cles.findIndex((cle) => cle.t > t);
  const a = pick(cles[i - 1]);
  const b = pick(cles[i]);
  const p = COURBES_LIBRES[cles[i].courbe](
    (t - cles[i - 1].t) / Math.max(1e-6, cles[i].t - cles[i - 1].t),
  );
  const sortie = { ...valeurs };
  for (const propriete of PROPRIETES_ANIMEES)
    sortie[propriete] = a[propriete] + (b[propriete] - a[propriete]) * p;
  return sortie;
};

/** Vrai si l'élément se dessine extrudé : champ posé, ou forme extrudée. */
export const estExtrude = (element: ElementLibre): boolean =>
  !!element.extrusion || element.type === "forme-extrudee";

/** Forme dessinée : celle du type pour rectangle et cercle, sinon le réglage. */
export const formeExtrusion = (
  element: ElementLibre,
  valeurs: ValeursExtrusion,
): FormeExtrudee =>
  element.type === "rectangle"
    ? "rectangle"
    : element.type === "cercle"
      ? "cercle"
      : valeurs.forme;

const rad = (degres: number) => (degres * Math.PI) / 180;

/**
 * Vecteur de profondeur, en px du cadre réel. k convertit les px sur
 * 1080 vers la largeur réelle. rotationY négative pousse la face
 * arrière vers la droite, donc le côté droit se montre, comme un objet
 * tourné vers la gauche. rotationX négative pousse l'arrière vers le
 * bas, donc le dessus se montre. À 0 et 0, vecteur nul, face de front.
 */
export const vecteurProfondeur = (
  valeurs: ValeursExtrusion,
  k: number,
): Point => ({
  x: -Math.sin(rad(valeurs.rotationY)) * valeurs.epaisseur * k,
  y: -Math.sin(rad(valeurs.rotationX)) * valeurs.epaisseur * k,
});

/**
 * Resserrement de la face avant quand elle tourne : cosinus de chaque
 * rotation, borné pour ne jamais disparaître complètement.
 */
export const resserrementFace = (
  valeurs: ValeursExtrusion,
): { x: number; y: number } => ({
  x: Math.max(0.18, Math.cos(rad(valeurs.rotationY))),
  y: Math.max(0.18, Math.cos(rad(valeurs.rotationX))),
});

/** Facteur de taille selon la profondeur : positif paraît plus proche. */
export const echelleProfondeur = (valeurs: ValeursExtrusion): number =>
  1 + valeurs.profondeur / 300;

/** Assombrit ou éclaircit une couleur hex, facteur 1 neutre, 0 noir. */
export const ombrageCouleur = (couleur: string, facteur: number): string => {
  const m = /^#([0-9a-fA-F]{6})$/.exec(couleur.trim());
  if (!m) return couleur;
  const n = parseInt(m[1], 16);
  const canal = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v * facteur)))
      .toString(16)
      .padStart(2, "0");
  return `#${canal((n >> 16) & 255)}${canal((n >> 8) & 255)}${canal(n & 255)}`;
};

/**
 * Points du tour d'une forme, centrés sur 0 et 0, dans le sens horaire
 * à l'écran, largeur et hauteur en px du cadre réel. rayonCoins sert au
 * rectangle arrondi, approché par des arcs de 4 segments. L'anneau rend
 * deux tours, extérieur puis intérieur, à dessiner en evenodd.
 */
export const pointsForme = (
  forme: FormeExtrudee,
  largeur: number,
  hauteur: number,
  valeurs: ValeursExtrusion,
  rayonCoins = 0,
): Point[][] => {
  const rx = largeur / 2;
  const ry = hauteur / 2;
  if (forme === "rectangle") {
    const r = Math.max(0, Math.min(rayonCoins, rx, ry));
    if (r < 1)
      return [[
        { x: -rx, y: -ry },
        { x: rx, y: -ry },
        { x: rx, y: ry },
        { x: -rx, y: ry },
      ]];
    const coins: { cx: number; cy: number; debut: number }[] = [
      { cx: rx - r, cy: -ry + r, debut: -90 },
      { cx: rx - r, cy: ry - r, debut: 0 },
      { cx: -rx + r, cy: ry - r, debut: 90 },
      { cx: -rx + r, cy: -ry + r, debut: 180 },
    ];
    const points: Point[] = [];
    for (const coin of coins)
      for (let i = 0; i <= 4; i++) {
        const angle = rad(coin.debut + i * 22.5);
        points.push({
          x: coin.cx + r * Math.cos(angle),
          y: coin.cy + r * Math.sin(angle),
        });
      }
    return [points];
  }
  if (forme === "cercle" || forme === "anneau") {
    const segments = 48;
    const tour = (facteur: number): Point[] =>
      Array.from({ length: segments }, (_, i) => {
        const angle = rad(-90 + (i * 360) / segments);
        return {
          x: rx * facteur * Math.cos(angle),
          y: ry * facteur * Math.sin(angle),
        };
      });
    return forme === "cercle"
      ? [tour(1)]
      : [tour(1), tour(valeurs.rayonInterieur)];
  }
  if (forme === "etoile") {
    const points: Point[] = [];
    const total = valeurs.branches * 2;
    for (let i = 0; i < total; i++) {
      const angle = rad(-90 + (i * 360) / total);
      const facteur = i % 2 === 0 ? 1 : valeurs.rayonInterieur;
      points.push({
        x: rx * facteur * Math.cos(angle),
        y: ry * facteur * Math.sin(angle),
      });
    }
    return [points];
  }
  // Polygone régulier, un sommet en haut.
  return [
    Array.from({ length: valeurs.branches }, (_, i) => {
      const angle = rad(-90 + (i * 360) / valeurs.branches);
      return { x: rx * Math.cos(angle), y: ry * Math.sin(angle) };
    }),
  ];
};

export type CoteExtrusion = { points: Point[]; couleur: string };

/**
 * Côtés visibles d'un tour extrudé. Un bord se montre quand sa normale
 * extérieure pointe dans le sens du vecteur de profondeur : ce sont les
 * bords du côté où l'arrière dépasse. Pour le tour intérieur de
 * l'anneau, l'extérieur du trou pointe vers le centre, donc inverser
 * vaut vrai. La couleur du côté suit la lumière : un bord tourné vers
 * la lumière est clair, un bord à l'opposé est sombre, force réglée
 * par lumiereIntensite.
 */
export const cotesExtrusion = (
  tour: Point[],
  vecteur: Point,
  couleurCote: string,
  valeurs: ValeursExtrusion,
  inverser = false,
): CoteExtrusion[] => {
  if (Math.hypot(vecteur.x, vecteur.y) < 0.01) return [];
  const lumiere = {
    x: Math.cos(rad(valeurs.lumiereAngle)),
    y: Math.sin(rad(valeurs.lumiereAngle)),
  };
  const cotes: CoteExtrusion[] = [];
  for (let i = 0; i < tour.length; i++) {
    const a = tour[i];
    const b = tour[(i + 1) % tour.length];
    const bord = { x: b.x - a.x, y: b.y - a.y };
    const longueur = Math.hypot(bord.x, bord.y);
    if (longueur < 0.01) continue;
    // Tour horaire à l'écran : la normale extérieure est à droite du bord.
    let normale = { x: bord.y / longueur, y: -bord.x / longueur };
    if (inverser) normale = { x: -normale.x, y: -normale.y };
    const versArriere = normale.x * vecteur.x + normale.y * vecteur.y;
    if (versArriere <= 0.01) continue;
    const versLumiere = normale.x * lumiere.x + normale.y * lumiere.y;
    const facteur =
      1 - valeurs.lumiereIntensite * 0.55 + valeurs.lumiereIntensite * 0.55 * versLumiere;
    cotes.push({
      points: [
        a,
        b,
        { x: b.x + vecteur.x, y: b.y + vecteur.y },
        { x: a.x + vecteur.x, y: a.y + vecteur.y },
      ],
      couleur: ombrageCouleur(couleurCote, facteur),
    });
  }
  return cotes;
};

export type DessinFormeExtrudee = {
  /** Tours de la face arrière, décalés du vecteur de profondeur. */
  arriere: Point[][];
  couleurArriere: string;
  cotes: CoteExtrusion[];
  /** Tours de la face avant, resserrée par la rotation. */
  face: Point[][];
  couleurFace: string;
  /** Liseré de biseau : tour avant rentré, couleur éclaircie, ou null. */
  biseau: Point[][] | null;
  couleurBiseau: string;
  /** Silhouette de l'ombre au sol, décalée et un peu étalée. */
  ombrePoints: Point[][];
  vecteur: Point;
};

/**
 * Dessin complet d'une forme extrudée, points centrés sur 0 et 0 en px
 * du cadre réel. largeur et hauteur sont la boîte de l'élément en px.
 * La face avant est resserrée par la rotation, l'arrière et les côtés
 * partent de cette même face resserrée, donc tout reste raccordé.
 */
export const dessinFormeExtrudee = (
  element: ElementLibre,
  valeurs: ValeursExtrusion,
  largeur: number,
  hauteur: number,
  k: number,
): DessinFormeExtrudee => {
  const forme = formeExtrusion(element, valeurs);
  const resserrement = resserrementFace(valeurs);
  const tours = pointsForme(
    forme,
    largeur * resserrement.x,
    hauteur * resserrement.y,
    valeurs,
    element.rayon * k,
  );
  const vecteur = vecteurProfondeur(valeurs, k);
  const couleurFace = valeurs.couleurFace ?? element.couleur;
  const couleurCote =
    valeurs.couleurCote ?? ombrageCouleur(couleurFace, 0.55);
  const couleurArriere =
    valeurs.couleurArriere ?? ombrageCouleur(couleurCote, 0.8);
  const arriere = tours.map((tour) =>
    tour.map((pt) => ({ x: pt.x + vecteur.x, y: pt.y + vecteur.y })),
  );
  const cotes = tours.flatMap((tour, index) =>
    cotesExtrusion(tour, vecteur, couleurCote, valeurs, index > 0),
  );
  const biseauPx = valeurs.biseau * k;
  const biseau =
    biseauPx > 0.5
      ? pointsForme(
          forme,
          Math.max(2, largeur * resserrement.x - biseauPx * 2),
          Math.max(2, hauteur * resserrement.y - biseauPx * 2),
          valeurs,
          Math.max(0, element.rayon * k - biseauPx),
        )
      : null;
  // Ombre au sol : la silhouette arrière décalée, étalée selon la
  // profondeur, le flou est posé par le rendu en filtre SVG.
  const etalement = 1 + Math.max(0, valeurs.profondeur) / 400;
  const ombrePoints = arriere.map((tour) =>
    tour.map((pt) => ({
      x: pt.x * etalement + valeurs.ombre.decalageX * k,
      y: pt.y * etalement + valeurs.ombre.decalageY * k,
    })),
  );
  return {
    arriere,
    couleurArriere,
    cotes,
    face: tours,
    couleurFace,
    biseau,
    couleurBiseau: ombrageCouleur(couleurFace, 1.18),
    ombrePoints,
    vecteur,
  };
};

export type CoucheTexte = { decalage: Point; couleur: string };

/**
 * Couches d'un texte extrudé, de l'arrière vers l'avant, la dernière
 * est la face avant. Nombre de couches borné à 28 pour le téléphone :
 * une couche tous les 3 px d'épaisseur environ. La couleur va de la
 * couleur des côtés assombrie vers l'arrière à la couleur des côtés
 * près de la face, la face avant garde couleurFace.
 */
export const couchesTexteExtrude = (
  element: ElementLibre,
  valeurs: ValeursExtrusion,
  k: number,
): CoucheTexte[] => {
  const vecteur = vecteurProfondeur(valeurs, k);
  const couleurFace = valeurs.couleurFace ?? element.couleur;
  const couleurCote =
    valeurs.couleurCote ?? ombrageCouleur(couleurFace, 0.5);
  const longueur = Math.hypot(vecteur.x, vecteur.y);
  const nombre =
    longueur < 0.5
      ? 0
      : Math.max(2, Math.min(28, Math.round(valeurs.epaisseur / 3)));
  const couches: CoucheTexte[] = [];
  for (let i = nombre; i >= 1; i--) {
    const part = i / nombre;
    couches.push({
      decalage: { x: vecteur.x * part, y: vecteur.y * part },
      couleur: ombrageCouleur(couleurCote, 1.15 - 0.45 * part),
    });
  }
  couches.push({ decalage: { x: 0, y: 0 }, couleur: couleurFace });
  return couches;
};
