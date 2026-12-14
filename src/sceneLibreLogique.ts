// Étape 15 : scène libre, fonctions pures testées par scripts/test-scene-libre.mjs.
// L'IA compose sa propre animation : chaque élément libre a sa position, sa
// taille, sa couleur et ses propres images clés. Ici, seulement les calculs :
// courbes de vitesse, valeurs d'un élément à un instant, ordre d'empilement.
import type { CameraScene, ElementLibre, ImageCle, ImageCleCamera } from "./projet";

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
};

type Transforme = { x: number; y: number; echelle: number; rotation: number; opacite: number; profondeur: number };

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

export const aplatirElements = (elements: ElementLibre[], t: number, rapport = 9 / 16): ElementAplati[] => {
  const sortie: { plat: ElementAplati; chemin: number[]; rang: number }[] = [];
  let rang = 0;

  const visiterNiveau = (niveau: ElementLibre[], ancetre: Transforme | null, chemin: number[]) => {
    const parId = new Map(niveau.map((e) => [e.id, e]));
    const memo = new Map<string, Transforme>();

    // Position finale d'un élément du niveau, en suivant son parent.
    // Le schéma refuse les cycles, le garde-fou évite de boucler quand même.
    const transformeDe = (e: ElementLibre, vus: Set<string>): Transforme => {
      const deja = memo.get(e.id);
      if (deja) return deja;
      const v = valeursElement(e.imagesCles, t);
      let tr: Transforme;
      const parent = e.parent && !vus.has(e.parent) ? parId.get(e.parent) : undefined;
      if (parent) {
        const tp = transformeDe(parent, new Set([...vus, e.id]));
        const centre = poser(tp, { x: e.x + v.x, y: e.y + v.y }, tp.rotation, tp.echelle, rapport);
        tr = {
          ...centre,
          echelle: tp.echelle * v.echelle,
          rotation: tp.rotation + v.rotation,
          opacite: tp.opacite * v.opacite,
          profondeur: tp.profondeur + (e.profondeur ?? 0),
        };
      } else if (ancetre) {
        const centre = poser(ancetre, { x: e.x + v.x, y: e.y + v.y }, ancetre.rotation, ancetre.echelle, rapport);
        tr = {
          ...centre,
          echelle: ancetre.echelle * v.echelle,
          rotation: ancetre.rotation + v.rotation,
          opacite: ancetre.opacite * v.opacite,
          profondeur: ancetre.profondeur + (e.profondeur ?? 0),
        };
      } else {
        tr = { x: e.x + v.x, y: e.y + v.y, echelle: v.echelle, rotation: v.rotation, opacite: v.opacite, profondeur: e.profondeur ?? 0 };
      }
      memo.set(e.id, tr);
      return tr;
    };

    for (const e of niveau) {
      const tr = transformeDe(e, new Set());
      const monChemin = [...chemin, e.ordre];
      if (e.type === "groupe") {
        // Le groupe ne se dessine pas : ses enfants se dessinent à sa place,
        // empilés à l'endroit du groupe, dans leur propre ordre.
        visiterNiveau(e.enfants, tr, monChemin);
        continue;
      }
      const v = valeursElement(e.imagesCles, t);
      // Arrivée et points : décalages depuis le centre du parent ou du
      // groupe quand il y en a un, positions du cadre sinon. La rotation et
      // l'échelle finales tournent autour du départ de l'élément.
      const parent = e.parent ? parId.get(e.parent) : undefined;
      const base = parent ? transformeDe(parent, new Set()) : ancetre;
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
): ElementAplati[] => appliquerCamera(aplatirElements(elements, t, rapport), camera, t, rapport);

/** Nombre total d'éléments, enfants des groupes compris. */
export const compterElements = (elements: ElementLibre[]): number =>
  elements.reduce((total, e) => total + 1 + compterElements(e.enfants ?? []), 0);
