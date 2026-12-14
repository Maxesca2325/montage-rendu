// Étape 26 : suivi de mouvement sur vidéo, fonctions pures testées par
// scripts/test-suivi-mouvement.mjs.
//
// Principe, gratuit et sans compte ni clé : on prend un petit motif
// d'image autour du point de départ, puis dans chaque image suivante on
// cherche, près de la position prévue, l'endroit qui ressemble le plus
// au motif. La ressemblance est une corrélation normalisée, insensible
// aux changements globaux de lumière : 1 motif retrouvé sans doute,
// 0 aucune ressemblance. Le calcul tourne dans le navigateur du
// téléphone, sur une image d'analyse réduite à 180 px de large, posée
// exactement dans le cadre du projet (même recadrage plein cadre que le
// rendu), donc les positions sortent directement en % du cadre.
//
// Limites honnêtes : un seul point, pas de rotation ni de changement
// d'échelle suivis par la corrélation, le motif doit avoir du détail
// (un coin, un bord, une texture), un point sur un fond uni ou un sujet
// qui sort du cadre ou passe derrière quelque chose se perd. Quand le
// point est perdu, la confiance tombe, la recherche s'élargit aux
// images suivantes, et les points restent corrigeables au doigt dans
// l'éditeur. Ce n'est pas le suivi de masque d'After Effects.
import type { ImageCle, PisteSuivi, PointSuivi } from "./projet";

/** Largeur de l'image d'analyse, choix technique pour le téléphone. */
export const LARGEUR_ANALYSE = 180;

/** Une image en niveaux de gris, un octet par pixel, lignes de haut en bas. */
export type ImageGrise = {
  largeur: number;
  hauteur: number;
  pixels: Uint8ClampedArray | number[];
};

/** Convertit les pixels RGBA d'un canvas en niveaux de gris. */
export const niveauxGris = (
  rgba: Uint8ClampedArray | number[],
  largeur: number,
  hauteur: number,
): ImageGrise => {
  const pixels = new Uint8ClampedArray(largeur * hauteur);
  for (let i = 0; i < largeur * hauteur; i++) {
    const j = i * 4;
    // Luminance simple, les poids habituels de l'œil.
    pixels[i] = 0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2];
  }
  return { largeur, hauteur, pixels };
};

export type OptionsSuivi = {
  // Rayon du motif en px sur l'image d'analyse. 8 donne un motif de 17 px.
  rayonMotif?: number;
  // Rayon de recherche autour de la position prévue, en px d'analyse.
  rayonRecherche?: number;
  // Confiance sous laquelle le point est dit perdu. Choix technique.
  seuilConfiance?: number;
};

export type ResultatSuivi = {
  // Position du point, en % du cadre.
  x: number;
  y: number;
  confiance: number;
  trouve: boolean;
};

export type Suiveur = {
  largeur: number;
  hauteur: number;
  rayonMotif: number;
  rayonRecherche: number;
  seuilConfiance: number;
  // Motif centré (moyenne retirée) et sa norme, pour la corrélation.
  motifCentre: Float64Array;
  normeMotif: number;
  // Dernière position en px d'analyse, et vitesse en px par image.
  x: number;
  y: number;
  vx: number;
  vy: number;
  // Images perdues de suite : la recherche s'élargit.
  perdues: number;
};

const borne = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

const extraireMotif = (
  image: ImageGrise,
  cx: number,
  cy: number,
  rayon: number,
): { motif: Float64Array; centre: Float64Array; norme: number } => {
  const cote = rayon * 2 + 1;
  const motif = new Float64Array(cote * cote);
  let somme = 0;
  for (let dy = -rayon; dy <= rayon; dy++) {
    for (let dx = -rayon; dx <= rayon; dx++) {
      const px = borne(Math.round(cx + dx), 0, image.largeur - 1);
      const py = borne(Math.round(cy + dy), 0, image.hauteur - 1);
      const v = image.pixels[py * image.largeur + px];
      motif[(dy + rayon) * cote + (dx + rayon)] = v;
      somme += v;
    }
  }
  const moyenne = somme / motif.length;
  const centre = new Float64Array(motif.length);
  let carres = 0;
  for (let i = 0; i < motif.length; i++) {
    centre[i] = motif[i] - moyenne;
    carres += centre[i] * centre[i];
  }
  return { motif, centre, norme: Math.sqrt(carres) };
};

/**
 * Crée un suiveur sur la première image. depart est en % du cadre.
 * Un motif presque uni a une norme faible : le suivi sera fragile,
 * la confiance le dira dès la première image suivante.
 */
export const creerSuiveur = (
  image: ImageGrise,
  depart: { x: number; y: number },
  options?: OptionsSuivi,
): Suiveur => {
  const rayonMotif = borne(Math.round(options?.rayonMotif ?? 8), 3, 30);
  const x = (depart.x / 100) * image.largeur;
  const y = (depart.y / 100) * image.hauteur;
  const { centre, norme } = extraireMotif(image, x, y, rayonMotif);
  return {
    largeur: image.largeur,
    hauteur: image.hauteur,
    rayonMotif,
    rayonRecherche: borne(Math.round(options?.rayonRecherche ?? 18), 4, 60),
    seuilConfiance: options?.seuilConfiance ?? 0.35,
    motifCentre: centre,
    normeMotif: norme,
    x,
    y,
    vx: 0,
    vy: 0,
    perdues: 0,
  };
};

// Images intégrales : sommes et sommes de carrés de toute fenêtre en
// temps constant, pour ne payer que le produit motif par image.
const imagesIntegrales = (image: ImageGrise) => {
  const { largeur, hauteur, pixels } = image;
  const somme = new Float64Array((largeur + 1) * (hauteur + 1));
  const carres = new Float64Array((largeur + 1) * (hauteur + 1));
  for (let y = 0; y < hauteur; y++) {
    let ligne = 0;
    let ligneCarres = 0;
    for (let x = 0; x < largeur; x++) {
      const v = pixels[y * largeur + x];
      ligne += v;
      ligneCarres += v * v;
      somme[(y + 1) * (largeur + 1) + x + 1] = somme[y * (largeur + 1) + x + 1] + ligne;
      carres[(y + 1) * (largeur + 1) + x + 1] = carres[y * (largeur + 1) + x + 1] + ligneCarres;
    }
  }
  return { somme, carres };
};

const sommeFenetre = (
  integrale: Float64Array,
  largeur: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
) => {
  const pas = largeur + 1;
  return (
    integrale[y1 * pas + x1] -
    integrale[y0 * pas + x1] -
    integrale[y1 * pas + x0] +
    integrale[y0 * pas + x0]
  );
};

/** Corrélation normalisée du motif posé au centre cx, cy, de -1 à 1. */
const correlationA = (
  suiveur: Suiveur,
  image: ImageGrise,
  integrales: ReturnType<typeof imagesIntegrales>,
  cx: number,
  cy: number,
): number => {
  const r = suiveur.rayonMotif;
  const cote = r * 2 + 1;
  const x0 = cx - r;
  const y0 = cy - r;
  if (x0 < 0 || y0 < 0 || cx + r >= image.largeur || cy + r >= image.hauteur) return -1;
  if (suiveur.normeMotif < 1e-6) return 0;
  const n = cote * cote;
  const somme = sommeFenetre(integrales.somme, image.largeur, x0, y0, cx + r + 1, cy + r + 1);
  const carres = sommeFenetre(integrales.carres, image.largeur, x0, y0, cx + r + 1, cy + r + 1);
  const variance = carres - (somme * somme) / n;
  if (variance < 1e-6) return 0;
  // Le motif centré a une moyenne nulle : le produit avec l'image brute
  // vaut le produit avec l'image centrée.
  let produit = 0;
  for (let dy = -r; dy <= r; dy++) {
    const ligneImage = (cy + dy) * image.largeur + cx;
    const ligneMotif = (dy + r) * cote + r;
    for (let dx = -r; dx <= r; dx++) {
      produit += suiveur.motifCentre[ligneMotif + dx] * image.pixels[ligneImage + dx];
    }
  }
  return produit / (suiveur.normeMotif * Math.sqrt(variance));
};

// Raffinement sous le pixel : parabole sur les scores voisins.
const sousPixel = (avant: number, centre: number, apres: number): number => {
  const denom = avant - 2 * centre + apres;
  if (Math.abs(denom) < 1e-9) return 0;
  return borne((0.5 * (avant - apres)) / denom, -1, 1);
};

/**
 * Avance d'une image : cherche le motif près de la position prévue
 * (dernière position plus vitesse), d'abord un pixel sur deux puis au
 * pixel près. Le suiveur est mis à jour. Quand la confiance est bonne,
 * le motif se rafraîchit un peu pour suivre les changements d'aspect,
 * sans dériver d'un coup.
 */
export const pasSuivant = (suiveur: Suiveur, image: ImageGrise): ResultatSuivi => {
  const integrales = imagesIntegrales(image);
  const r = suiveur.rayonMotif;
  const prevuX = suiveur.x + suiveur.vx;
  const prevuY = suiveur.y + suiveur.vy;
  const rayon = Math.min(60, suiveur.rayonRecherche + suiveur.perdues * 6);
  const chercher = (cx: number, cy: number, rayonLocal: number, pas: number) => {
    let meilleur = { x: Math.round(cx), y: Math.round(cy), score: -2 };
    const xMin = Math.max(r, Math.round(cx - rayonLocal));
    const xMax = Math.min(image.largeur - 1 - r, Math.round(cx + rayonLocal));
    const yMin = Math.max(r, Math.round(cy - rayonLocal));
    const yMax = Math.min(image.hauteur - 1 - r, Math.round(cy + rayonLocal));
    for (let y = yMin; y <= yMax; y += pas) {
      for (let x = xMin; x <= xMax; x += pas) {
        const score = correlationA(suiveur, image, integrales, x, y);
        if (score > meilleur.score) meilleur = { x, y, score };
      }
    }
    return meilleur;
  };
  let meilleur = chercher(prevuX, prevuY, rayon, 2);
  meilleur = chercher(meilleur.x, meilleur.y, 2, 1);
  const confiance = borne(meilleur.score, 0, 1);
  const trouve = confiance >= suiveur.seuilConfiance;
  if (!trouve) {
    suiveur.perdues++;
    // On garde la dernière position connue, vitesse amortie.
    suiveur.vx *= 0.5;
    suiveur.vy *= 0.5;
    return {
      x: (suiveur.x / image.largeur) * 100,
      y: (suiveur.y / image.hauteur) * 100,
      confiance,
      trouve: false,
    };
  }
  const dx = sousPixel(
    correlationA(suiveur, image, integrales, meilleur.x - 1, meilleur.y),
    meilleur.score,
    correlationA(suiveur, image, integrales, meilleur.x + 1, meilleur.y),
  );
  const dy = sousPixel(
    correlationA(suiveur, image, integrales, meilleur.x, meilleur.y - 1),
    meilleur.score,
    correlationA(suiveur, image, integrales, meilleur.x, meilleur.y + 1),
  );
  const nouveauX = meilleur.x + dx;
  const nouveauY = meilleur.y + dy;
  suiveur.vx = nouveauX - suiveur.x;
  suiveur.vy = nouveauY - suiveur.y;
  suiveur.x = nouveauX;
  suiveur.y = nouveauY;
  suiveur.perdues = 0;
  // Rafraîchissement doux du motif, seulement en pleine confiance.
  if (confiance > 0.75) {
    const { centre, norme } = extraireMotif(image, nouveauX, nouveauY, r);
    const part = 0.08;
    for (let i = 0; i < suiveur.motifCentre.length; i++) {
      suiveur.motifCentre[i] = suiveur.motifCentre[i] * (1 - part) + centre[i] * part;
    }
    let carres = 0;
    for (const v of suiveur.motifCentre) carres += v * v;
    suiveur.normeMotif = Math.sqrt(carres) || norme;
  }
  return {
    x: (nouveauX / image.largeur) * 100,
    y: (nouveauY / image.hauteur) * 100,
    confiance,
    trouve: true,
  };
};

/**
 * Suit un point dans une suite d'images déjà décodées. Le premier point
 * rendu est le départ, confiance 1. Sert aux tests et à tout appelant
 * qui a ses images ; l'éditeur, lui, avance image par image pendant
 * qu'il décode la vidéo du téléphone.
 */
export const suivreSequence = (
  images: ImageGrise[],
  depart: { x: number; y: number },
  options?: OptionsSuivi,
): ResultatSuivi[] => {
  if (!images.length) return [];
  const suiveur = creerSuiveur(images[0], depart, options);
  const sortie: ResultatSuivi[] = [{ x: depart.x, y: depart.y, confiance: 1, trouve: true }];
  for (let i = 1; i < images.length; i++) sortie.push(pasSuivant(suiveur, images[i]));
  return sortie;
};

/**
 * Lisse une piste par moyenne glissante, pour calmer le tremblement du
 * suivi. force de 0 (rien) à 1 (moyenne pleine sur la fenêtre). Les
 * bords et les moments ne bougent pas.
 */
export const lisserPiste = (points: PointSuivi[], force = 0.6, fenetre = 5): PointSuivi[] => {
  const f = borne(force, 0, 1);
  const demi = Math.max(0, Math.floor(fenetre / 2));
  if (!f || !demi || points.length < 3) return points.map((pt) => ({ ...pt }));
  return points.map((pt, i) => {
    let sx = 0;
    let sy = 0;
    let n = 0;
    for (let j = Math.max(0, i - demi); j <= Math.min(points.length - 1, i + demi); j++) {
      sx += points[j].x;
      sy += points[j].y;
      n++;
    }
    return { ...pt, x: pt.x + (sx / n - pt.x) * f, y: pt.y + (sy / n - pt.y) * f };
  });
};

/**
 * Réduit une piste dense à au plus maxPoints points, en gardant les
 * points qui comptent pour la forme du chemin (distance au segment
 * entre voisins gardés, en % du cadre). Sert à convertir une piste en
 * images clés, bornées à 50 par le schéma.
 */
export const simplifierPiste = (
  points: PointSuivi[],
  maxPoints = 50,
  tolerance = 0.4,
): PointSuivi[] => {
  if (points.length <= maxPoints) return points.map((pt) => ({ ...pt }));
  let tol = tolerance;
  let gardees = points;
  // On monte la tolérance jusqu'à tenir dans le plafond.
  for (let essai = 0; essai < 24 && gardees.length > maxPoints; essai++) {
    const garder = new Array(points.length).fill(false);
    garder[0] = true;
    garder[points.length - 1] = true;
    const pile: [number, number][] = [[0, points.length - 1]];
    while (pile.length) {
      const [a, b] = pile.pop()!;
      if (b - a < 2) continue;
      const pa = points[a];
      const pb = points[b];
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      let pire = -1;
      let pireDistance = tol;
      for (let i = a + 1; i < b; i++) {
        // Distance au segment, temps compris : un point en retard sur un
        // chemin droit compte aussi, car l'élément y passe à son moment.
        const part = (points[i].t - pa.t) / Math.max(1e-6, pb.t - pa.t);
        const attenduX = pa.x + dx * part;
        const attenduY = pa.y + dy * part;
        const distance = Math.hypot(points[i].x - attenduX, points[i].y - attenduY);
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
    tol *= 1.6;
  }
  if (gardees.length > maxPoints) {
    // Repli simple : un point sur n, bords gardés.
    const pas = (gardees.length - 1) / (maxPoints - 1);
    const sortie: PointSuivi[] = [];
    for (let i = 0; i < maxPoints; i++) sortie.push(gardees[Math.round(i * pas)]);
    return sortie;
  }
  return gardees.map((pt) => ({ ...pt }));
};

/**
 * Convertit une piste en images clés pour un élément posé à x, y : les
 * décalages des clés amènent son centre sur le point suivi, plus le
 * décalage voulu. Courbe régulière, car la piste est déjà le mouvement.
 */
export const imagesClesDepuisPiste = (
  piste: PisteSuivi,
  element: { x: number; y: number },
  decalage: { x: number; y: number } = { x: 0, y: 0 },
  maxPoints = 50,
): ImageCle[] =>
  simplifierPiste(piste.points, maxPoints).map((pt) => ({
    t: pt.t,
    x: pt.x + decalage.x - element.x,
    y: pt.y + decalage.y - element.y,
    echelle: pt.echelle ?? 1,
    rotation: 0,
    opacite: 1,
    courbe: "lineaire" as const,
  }));
