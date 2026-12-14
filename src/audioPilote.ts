// Étape 29 : audio qui pilote l'animation, fonctions pures testées par
// scripts/test-audio-pilote.mjs.
//
// Le niveau sonore d'une voix ou d'une musique pilote l'échelle,
// l'opacité ou la position d'un élément libre : un cercle pulse sur la
// voix, une barre suit la musique, un titre respire sur les temps forts.
//
// Deux moitiés, toutes deux gratuites et sans compte ni clé :
// - construireNiveauxAudio transforme des échantillons décodés dans le
//   navigateur du téléphone (Web Audio, comme l'analyse de l'étape 8)
//   en piste de niveaux légère, gardée dans le projet.
// - niveauAudioA lit cette piste à un instant du plan, avec lissage,
//   seuil et inversion. Fonction pure sans état : même piste, mêmes
//   réglages et même instant donnent exactement le même niveau dans
//   l'aperçu du téléphone, dans render_frame et dans l'export, et on
//   peut sauter à n'importe quel instant du plan.
//
// Le serveur ne décode pas le son : une piste désignée par l'IA arrive
// en etat a-analyser et l'analyse se lance dans l'éditeur, ou l'IA
// fournit les niveaux elle-même et la piste est prête tout de suite.

import type { AudioPilote, PisteAudio, ProprieteAudio } from "./projet";

const borne01 = (n: number) => Math.min(1, Math.max(0, n));
const arrondi3 = (n: number) => Math.round(n * 1000) / 1000;

// Réglages de départ de l'éditeur et de l'outil MCP, par propriété. Ce
// sont des choix techniques modifiables, pas des règles : l'IA et
// Maxime règlent chaque valeur selon le rendu voulu.
export const FORCE_AUDIO_DEFAUT: Record<ProprieteAudio, number> = {
  echelle: 0.35,
  echelleY: 1.2,
  opacite: 0.7,
  x: 6,
  y: -6,
};

export const piloteAudioDefaut = (
  piste: string,
  propriete: ProprieteAudio = "echelle",
): AudioPilote => ({
  piste,
  propriete,
  force: FORCE_AUDIO_DEFAUT[propriete],
  seuil: 0.08,
  lissage: 0.12,
  inverser: false,
});

export type ReglagesNiveauxAudio = {
  // Durée du plan à couvrir, en secondes. La piste va de 0 à duree.
  duree: number;
  // Secondes de plan entre deux niveaux. 0,05 par défaut.
  pas?: number;
  // Moment du fichier source qui joue au début du plan, en secondes
  // source. Négatif si le son commence après le début du plan : les
  // niveaux avant son arrivée valent 0. Pour un calque son, l'éditeur
  // le calcule depuis le début du plan et le début du calque. Pour une
  // vidéo de fond, c'est son debutSource.
  sourceAZero?: number;
  // Vitesse de lecture de la source. 1 pour un calque son, celle de la
  // vidéo de fond sinon. Un niveau couvre pas fois vitesse secondes
  // de source, centrées sur l'instant du plan.
  vitesse?: number;
};

/**
 * Piste de niveaux depuis des échantillons d'un canal, décodés sur le
 * téléphone. Chaque niveau est le niveau moyen (RMS, comme niveaux de
 * src/analyseSon.ts) de sa fenêtre, puis la piste est normalisée : le
 * niveau qui sépare les 5 % de fenêtres les plus fortes du reste vaut
 * 1, les plus fortes sont bornées à 1. Ce choix technique évite qu'un
 * seul coup très fort écrase toute la piste, et une voix douce pulse
 * autant qu'une musique forte. Le seuil du pilotage ignore ensuite le
 * bruit de fond que la normalisation a relevé. Niveaux arrondis à
 * trois décimales : piste légère et déterministe.
 */
export const construireNiveauxAudio = (
  echantillons: Float32Array,
  frequence: number,
  reglages: ReglagesNiveauxAudio,
): { niveaux: number[]; pas: number } => {
  const pas = Math.min(0.5, Math.max(0.02, reglages.pas ?? 0.05));
  const vitesse = Math.min(4, Math.max(0.25, reglages.vitesse ?? 1));
  const sourceAZero = reglages.sourceAZero ?? 0;
  const nombre = Math.max(
    1,
    Math.min(3600, Math.floor(Math.max(0, reglages.duree) / pas) + 1),
  );
  const brut = new Float32Array(nombre);
  const demiFenetre = (pas * vitesse) / 2;
  for (let i = 0; i < nombre; i++) {
    const centreSource = sourceAZero + i * pas * vitesse;
    const debut = Math.max(
      0,
      Math.floor((centreSource - demiFenetre) * frequence),
    );
    const fin = Math.min(
      echantillons.length,
      Math.ceil((centreSource + demiFenetre) * frequence),
    );
    if (fin <= debut) continue;
    let somme = 0;
    for (let j = debut; j < fin; j++) somme += echantillons[j] * echantillons[j];
    brut[i] = Math.sqrt(somme / (fin - debut));
  }
  // Référence de normalisation : le niveau sous lequel tombent 95 %
  // des fenêtres non silencieuses. Silence partout : piste à zéro.
  const nonNuls = [...brut].filter((v) => v > 0).sort((a, b) => a - b);
  if (!nonNuls.length) return { niveaux: new Array(nombre).fill(0), pas };
  const reference =
    nonNuls[Math.min(nonNuls.length - 1, Math.floor(nonNuls.length * 0.95))] ||
    nonNuls[nonNuls.length - 1];
  return {
    niveaux: [...brut].map((v) => arrondi3(borne01(v / reference))),
    pas,
  };
};

/**
 * Niveau brut de la piste à l'instant t, en secondes depuis le début
 * du plan, interpolé entre les deux niveaux voisins. Avant le premier
 * niveau et après le dernier, le niveau retombe à 0 en un pas : le son
 * n'a pas commencé, ou il est fini. Piste vide ou à analyser : 0,
 * l'élément reste à sa place posée.
 */
export const niveauBrutAudioA = (piste: PisteAudio, t: number): number => {
  const niveaux = piste.niveaux ?? [];
  if (!niveaux.length) return 0;
  const pas = Math.max(0.001, piste.pas || 0.05);
  const position = (t - (piste.decalage || 0)) / pas;
  if (position <= -1 || position >= niveaux.length) return 0;
  if (position < 0) return niveaux[0] * (1 + position);
  const i = Math.floor(position);
  if (i >= niveaux.length - 1) {
    const reste = position - (niveaux.length - 1);
    return niveaux[niveaux.length - 1] * (1 - reste);
  }
  const part = position - i;
  return niveaux[i] + (niveaux[i + 1] - niveaux[i]) * part;
};

/**
 * Niveau traité qui pilote vraiment l'élément, de 0 à 1, à l'instant t
 * du plan. Ordre fixe : lissage, seuil, inversion.
 * Le lissage est une moyenne pondérée en triangle autour de l'instant,
 * sur lissage secondes : aucun état gardé, aucun retard, le même
 * résultat en avançant, en reculant ou en sautant dans le plan.
 * Le seuil met à 0 les niveaux sous lui et remet le reste de 0 à 1.
 * L'inversion retourne le niveau traité.
 */
export const niveauAudioA = (
  piste: PisteAudio,
  pilote: AudioPilote,
  t: number,
): number => {
  let niveau: number;
  const lissage = Math.min(1, Math.max(0, pilote.lissage ?? 0));
  if (lissage <= 0.001) {
    niveau = niveauBrutAudioA(piste, t);
  } else {
    // Neuf lectures autour de l'instant, poids en triangle : le centre
    // compte le plus, les bords presque rien. Choix technique borné,
    // le calcul reste léger même avec 60 éléments pilotés.
    let somme = 0;
    let poidsTotal = 0;
    for (let k = -4; k <= 4; k++) {
      const decalage = (k / 4) * (lissage / 2);
      const poids = 1 - Math.abs(k) / 5;
      somme += niveauBrutAudioA(piste, t + decalage) * poids;
      poidsTotal += poids;
    }
    niveau = somme / poidsTotal;
  }
  const seuil = Math.min(0.95, Math.max(0, pilote.seuil ?? 0));
  niveau = seuil > 0 ? borne01((niveau - seuil) / (1 - seuil)) : borne01(niveau);
  return pilote.inverser ? 1 - niveau : niveau;
};

export type EffetAudio = {
  // Décalages de position en % du cadre, ajoutés à la place posée.
  x: number;
  y: number;
  // Facteur d'échelle multiplié à celle de l'élément. 1 : normale.
  echelle: number;
  // Facteur de hauteur seule, multiplié à la déformation verticale.
  facteurY: number;
  // Facteur d'opacité multiplié à l'opacité posée. 1 : normale.
  opacite: number;
  // Niveau traité qui a donné cet effet, pour les tests et l'éditeur.
  niveau: number;
};

/**
 * Effet d'un niveau traité sur l'élément, selon la propriété pilotée.
 * Au silence, niveau 0 : échelle et hauteur normales, position posée,
 * opacité à 1 moins force. Au plus fort, niveau 1 : échelle et hauteur
 * multipliées par 1 plus force, position glissée de force %, opacité
 * pleine. Fonction pure, bornée par le schéma.
 */
export const effetAudioPilote = (
  pilote: AudioPilote,
  niveau: number,
): EffetAudio => {
  const n = borne01(niveau);
  const effet: EffetAudio = {
    x: 0,
    y: 0,
    echelle: 1,
    facteurY: 1,
    opacite: 1,
    niveau: n,
  };
  switch (pilote.propriete) {
    case "echelle":
      effet.echelle = 1 + pilote.force * n;
      break;
    case "echelleY":
      effet.facteurY = 1 + pilote.force * n;
      break;
    case "opacite":
      effet.opacite = 1 - pilote.force + pilote.force * n;
      break;
    case "x":
      effet.x = pilote.force * n;
      break;
    case "y":
      effet.y = pilote.force * n;
      break;
  }
  return effet;
};
