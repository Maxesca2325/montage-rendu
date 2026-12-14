// Étape 12 : effets avancés. Fonctions pures, sans React, testées par
// scripts/test-effets-avances.mjs. Le rendu (src/Montage.tsx) et l'éditeur
// (editeur/src/Effets.tsx) lisent ce fichier, les réglages vivent dans le
// projet (src/projet.ts : champs lut, masque et fondVert d'un plan).
import type { FondVert, Masque, NomLut } from "./projet";

// LUT : recettes de filtres CSS nommées. Ce ne sont pas des fichiers .cube,
// mais le résultat est le même pour l'œil : un rendu de couleur tout prêt,
// gratuit, identique dans l'aperçu du téléphone et dans le rendu Remotion.
export const LUT_CATALOGUE: Record<NomLut, { nom: string; description: string; filtre: string }> = {
  "cinema-chaud": {
    nom: "Cinéma chaud",
    description: "Peau dorée, contraste doux, comme un film au soleil.",
    filtre: "contrast(1.08) saturate(1.12) sepia(0.22) brightness(1.02)",
  },
  "cinema-froid": {
    nom: "Cinéma froid",
    description: "Bleus profonds, ambiance sérieuse et nette.",
    filtre: "contrast(1.1) saturate(0.92) hue-rotate(-8deg) brightness(0.99)",
  },
  vintage: {
    nom: "Vintage",
    description: "Couleurs fanées, souvenir de vieille pellicule.",
    filtre: "sepia(0.45) contrast(0.92) saturate(0.8) brightness(1.05)",
  },
  "noir-profond": {
    nom: "Noir profond",
    description: "Noir et blanc contrasté, pour les moments forts.",
    filtre: "grayscale(1) contrast(1.25) brightness(1.02)",
  },
  vif: {
    nom: "Vif",
    description: "Couleurs qui claquent, pour la pub et la nourriture.",
    filtre: "saturate(1.45) contrast(1.1) brightness(1.03)",
  },
  pastel: {
    nom: "Pastel",
    description: "Couleurs douces et claires, ambiance légère.",
    filtre: "saturate(0.72) contrast(0.9) brightness(1.1)",
  },
  "coucher-soleil": {
    nom: "Coucher de soleil",
    description: "Orangé chaud, fin de journée.",
    filtre: "sepia(0.35) saturate(1.3) hue-rotate(-12deg) contrast(1.05)",
  },
  "nuit-bleue": {
    nom: "Nuit bleue",
    description: "Sombre et bleuté, ambiance de nuit.",
    filtre: "brightness(0.82) contrast(1.12) saturate(0.85) hue-rotate(12deg)",
  },
};

export const filtreLut = (lut: NomLut | undefined): string | undefined =>
  lut ? LUT_CATALOGUE[lut].filtre : undefined;

// Fond vert : on calcule une matrice de couleur SVG (feColorMatrix). Les trois
// premières lignes gardent les couleurs du sujet. La dernière ligne calcule la
// transparence : un pixel de la couleur clé devient transparent, un pixel sans
// rapport avec la clé reste opaque, et la douceur fonde le bord entre les deux.
//
// Le calcul ne regarde que la couleur, pas la lumière : on prend la clé moins
// sa moyenne (pour un fond vert, le vert en plus par rapport au rouge et au
// bleu), et on projette le pixel dessus. Le score vaut 1 pour la clé exacte,
// 0 pour le noir, le blanc, le gris et les tons de peau, plus que 1 pour un
// vert encore plus saturé que la clé. La transparence vaut 0 quand le score
// dépasse 1 moins la tolérance (plus la tolérance est grande, plus de
// couleurs proches de la clé partent), 1 quand il est en dessous, avec une
// pente réglée par la douceur. Limites honnêtes : un sujet qui porte la
// couleur clé (un tee-shirt vert devant un fond vert) part avec le fond, un
// fond mal éclairé demande de monter la tolérance, et une clé grise ou noire
// ne retire rien, il faut une couleur franche.

export const hexVersRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/** Direction de couleur de la clé : la clé moins sa moyenne, et sa norme au carré. */
const directionCle = (couleur: string): { d: [number, number, number]; norme: number } => {
  const cle = hexVersRgb(couleur);
  const moyenne = (cle[0] + cle[1] + cle[2]) / 3;
  const d: [number, number, number] = [cle[0] - moyenne, cle[1] - moyenne, cle[2] - moyenne];
  return { d, norme: d[0] * d[0] + d[1] * d[1] + d[2] * d[2] };
};

/** Transparence d'un pixel après fond vert : 0 retiré, 1 gardé. Même calcul que la matrice. */
export const alphaFondVert = (pixel: [number, number, number], fondVert: FondVert): number => {
  const { d, norme } = directionCle(fondVert.couleur);
  if (norme === 0) return 1;
  const score = (pixel[0] * d[0] + pixel[1] * d[1] + pixel[2] * d[2]) / norme;
  const seuil = 1 - fondVert.tolerance;
  const pente = 1 / Math.max(0.01, fondVert.douceur);
  return Math.min(1, Math.max(0, (seuil - score) * pente + 0.5));
};

/** Les 20 valeurs de la matrice SVG du fond vert, prêtes pour feColorMatrix. */
export const matriceFondVert = (fondVert: FondVert): number[] => {
  const { d, norme } = directionCle(fondVert.couleur);
  if (norme === 0) {
    return [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0];
  }
  const seuil = 1 - fondVert.tolerance;
  const pente = 1 / Math.max(0.01, fondVert.douceur);
  const a = d.map((v) => (-pente * v) / norme);
  const decalage = seuil * pente + 0.5;
  return [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, a[0], a[1], a[2], 0, decalage];
};

// Masques : dégradés CSS utilisés comme masque (mask-image). Le noir du
// dégradé garde le plan, le transparent le retire, la douceur fonde le bord.

const borne = (v: number) => Math.min(100, Math.max(0, v));
const pct = (v: number) => `${Math.round(borne(v) * 100) / 100}%`;

/** Quatre arrêts croissants autour d'un intervalle : dehors, bord, bord, dehors. */
const arrets = (centre: number, taille: number, douceur: number): [number, number, number, number] => {
  const debut = centre - taille / 2;
  const fin = centre + taille / 2;
  const d = douceur / 2;
  const valeurs = [debut - d, debut + d, fin - d, fin + d].map(borne);
  for (let i = 1; i < 4; i++) valeurs[i] = Math.max(valeurs[i], valeurs[i - 1]);
  return valeurs as [number, number, number, number];
};

export type MasqueCss = { image: string; composite: "intersect" | "add" };

export const masqueCss = (masque: Masque): MasqueCss => {
  const { forme, x, y, largeur, hauteur, douceur, inverser } = masque;
  if (forme === "cercle") {
    const dedans = Math.max(0, 100 - douceur * 2);
    const stops = inverser
      ? `transparent 0%, transparent ${dedans}%, black 100%`
      : `black 0%, black ${dedans}%, transparent 100%`;
    return {
      image: `radial-gradient(ellipse ${pct(largeur)} ${pct(hauteur)} at ${pct(x)} ${pct(y)}, ${stops})`,
      composite: "add",
    };
  }
  if (forme === "bande") {
    const [a, b, c, d] = arrets(y, hauteur, douceur);
    const stops = inverser
      ? `black 0%, black ${pct(a)}, transparent ${pct(b)}, transparent ${pct(c)}, black ${pct(d)}, black 100%`
      : `transparent 0%, transparent ${pct(a)}, black ${pct(b)}, black ${pct(c)}, transparent ${pct(d)}, transparent 100%`;
    return { image: `linear-gradient(to bottom, ${stops})`, composite: "add" };
  }
  // Rectangle : un dégradé par sens. En normal, on croise les deux dégradés
  // (intersection) pour ne garder que le rectangle. En inversé, on additionne
  // les quatre zones autour du rectangle.
  const [gx1, gx2, gx3, gx4] = arrets(x, largeur, douceur);
  const [gy1, gy2, gy3, gy4] = arrets(y, hauteur, douceur);
  if (!inverser) {
    const horizontal = `linear-gradient(to right, transparent 0%, transparent ${pct(gx1)}, black ${pct(gx2)}, black ${pct(gx3)}, transparent ${pct(gx4)}, transparent 100%)`;
    const vertical = `linear-gradient(to bottom, transparent 0%, transparent ${pct(gy1)}, black ${pct(gy2)}, black ${pct(gy3)}, transparent ${pct(gy4)}, transparent 100%)`;
    return { image: `${horizontal}, ${vertical}`, composite: "intersect" };
  }
  const gauche = `linear-gradient(to right, black 0%, black ${pct(gx1)}, transparent ${pct(gx2)}, transparent 100%)`;
  const droite = `linear-gradient(to right, transparent 0%, transparent ${pct(gx3)}, black ${pct(gx4)}, black 100%)`;
  const haut = `linear-gradient(to bottom, black 0%, black ${pct(gy1)}, transparent ${pct(gy2)}, transparent 100%)`;
  const bas = `linear-gradient(to bottom, transparent 0%, transparent ${pct(gy3)}, black ${pct(gy4)}, black 100%)`;
  return { image: `${gauche}, ${droite}, ${haut}, ${bas}`, composite: "add" };
};
