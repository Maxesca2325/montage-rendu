// Étape 13 : plans 3D. Fonctions pures, sans React et sans Three.js, testées
// par scripts/test-3d.mjs. Le rendu est dans src/Scene3D.tsx, les réglages
// vivent dans le projet (src/projet.ts : contenu de type « 3d » d'un plan).
import type { Contenu3D, Couleurs, Forme3D } from "./projet";

export const FORMES_3D_CATALOGUE: Record<Forme3D, { nom: string; description: string }> = {
  cube: { nom: "Cube", description: "Un cube qui tourne sur lui-même." },
  sphere: { nom: "Sphère", description: "Une boule à facettes, la lumière glisse dessus." },
  anneau: { nom: "Anneau", description: "Un anneau incliné, comme un logo qui tourne." },
  pyramide: { nom: "Pyramide", description: "Une pyramide à quatre côtés." },
};

/**
 * Rotation de la forme à un instant du plan, en radians.
 * La vitesse est en tours par seconde : à 0,25, un tour complet prend 4 s.
 * L'axe vertical fait le tour complet, l'axe horizontal bascule plus
 * doucement pour montrer le dessus et le dessous. À vitesse 0, rien ne bouge.
 */
export const rotation3D = (secondes: number, vitesseRotation: number): { x: number; y: number } => {
  const angle = 2 * Math.PI * vitesseRotation * Math.max(0, secondes);
  return { x: angle * 0.22, y: angle };
};

/** Petit flottement vertical de la forme, en unités de la scène. */
export const flottement3D = (secondes: number): number =>
  Math.sin(Math.max(0, secondes) * 2 * Math.PI * 0.25) * 0.08;

export type CouleursScene = {
  fond: string;
  forme: string;
  texte: string;
  /** Couleur de l'épaisseur du texte en perspective. */
  epaisseurTexte: string;
};

/**
 * Les couleurs de la scène, prises dans les couleurs du projet.
 * Sans couleur choisie pour la forme, c'est l'accent du projet, sauf si le
 * fond est déjà l'accent : la forme passe alors en couleur claire pour
 * rester visible. Le texte est clair sur fond sombre ou accent, sombre sur
 * fond clair.
 */
export const couleursScene = (contenu: Contenu3D, couleurs: Couleurs): CouleursScene => {
  const fond = couleurs[contenu.fond];
  const forme = contenu.couleur ?? (contenu.fond === "accent" ? couleurs.clair : couleurs.accent);
  const texte = contenu.fond === "clair" ? couleurs.sombre : couleurs.clair;
  const epaisseurTexte = contenu.fond === "accent" ? couleurs.sombre : couleurs.accent;
  return { fond, forme, texte, epaisseurTexte };
};

/**
 * L'épaisseur du texte en perspective : des copies de l'ombre décalées d'un
 * pixel à la fois vers le bas, comme un texte extrudé. Renvoie la valeur CSS
 * de text-shadow, prête à poser.
 */
export const epaisseurTexteCss = (couleur: string, couches = 10): string => {
  const n = Math.max(0, Math.round(couches));
  const ombres: string[] = [];
  for (let i = 1; i <= n; i++) ombres.push(`0 ${i}px 0 ${couleur}`);
  // Une dernière ombre douce et floue, posée plus bas : l'ombre portée du texte.
  ombres.push(`0 ${n + 14}px 28px rgba(0,0,0,0.45)`);
  return ombres.join(", ");
};

/**
 * Taille des lettres du texte 3D, en pixels de la composition.
 * Plus le texte est long, plus les lettres rapetissent pour tenir dans le cadre.
 */
export const tailleTexte3D = (texte: string, vertical: boolean): number => {
  const base = vertical ? 104 : 84;
  const longueur = texte.trim().length;
  if (longueur <= 10) return base;
  return Math.max(40, Math.round((base * 10) / longueur));
};

/**
 * Facteur pour ramener un modèle 3D à la taille voulue dans la scène,
 * quelle que soit sa taille d'origine. « plusGrandCote » est le plus grand
 * côté de la boîte du modèle, « taille » le réglage du plan.
 */
export const echelleModele = (plusGrandCote: number, taille: number): number => {
  if (!Number.isFinite(plusGrandCote) || plusGrandCote <= 0) return 1;
  return (2.3 * taille) / plusGrandCote;
};
