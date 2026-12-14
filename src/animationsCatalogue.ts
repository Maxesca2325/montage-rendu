import type { NomAnimation } from "./projet";

export type Champ = {
  cle: string;
  libelle: string;
  type: "texte" | "nombre" | "liste" | "choix";
  options?: string[];
};

export type InfoAnimation = {
  libelle: string;
  description: string;
  champs: Champ[];
};

export const ANIMATIONS_CATALOGUE: Record<NomAnimation, InfoAnimation> = {
  accroche: {
    libelle: "Accroche avec mot surligné",
    description: "Question d'ouverture sur fond sombre, le mot clé dans un bandeau de couleur.",
    champs: [
      { cle: "ligne", libelle: "Début de la question", type: "texte" },
      { cle: "motCle", libelle: "Mot clé surligné", type: "texte" },
    ],
  },
  "carte-phrase": {
    libelle: "Carte phrase",
    description: "Une phrase géante sur fond plein, ligne par ligne (une ligne par retour à la ligne).",
    champs: [
      { cle: "texte", libelle: "Texte", type: "texte" },
      { cle: "fond", libelle: "Fond", type: "choix", options: ["accent", "clair", "sombre"] },
    ],
  },
  "fiche-chiffre": {
    libelle: "Fiche chiffre",
    description: "Étiquette, ligne fine, gros chiffre qui compte jusqu'à sa valeur, légende.",
    champs: [
      { cle: "etiquette", libelle: "Étiquette", type: "texte" },
      { cle: "valeur", libelle: "Valeur", type: "nombre" },
      { cle: "unite", libelle: "Unité après le chiffre", type: "texte" },
      { cle: "legende", libelle: "Légende", type: "texte" },
    ],
  },
  grille: {
    libelle: "Grille de carrés",
    description: "100 carrés qui se remplissent jusqu'au pourcentage.",
    champs: [
      { cle: "etiquette", libelle: "Étiquette", type: "texte" },
      { cle: "pourcentage", libelle: "Pourcentage", type: "nombre" },
      { cle: "legende", libelle: "Légende", type: "texte" },
    ],
  },
  "barre-vote": {
    libelle: "Barre de vote",
    description: "Barre qui se remplit, avec un repère à 50 %.",
    champs: [
      { cle: "etiquette", libelle: "Étiquette", type: "texte" },
      { cle: "pourcentage", libelle: "Pourcentage", type: "nombre" },
      { cle: "legende", libelle: "Légende", type: "texte" },
    ],
  },
  "logo-clignote": {
    libelle: "Logo qui clignote",
    description: "Le logo saute entre les fonds en moins d'une seconde.",
    champs: [{ cle: "lettre", libelle: "Lettre ou texte court du logo", type: "texte" }],
  },
  equation: {
    libelle: "Équation avec coches",
    description: "Deux termes séparés par « = », puis des coches qui s'allument une par une.",
    champs: [
      { cle: "etiquette", libelle: "Étiquette", type: "texte" },
      { cle: "gauche", libelle: "Terme de gauche", type: "texte" },
      { cle: "droite", libelle: "Terme de droite", type: "texte" },
      { cle: "coches", libelle: "Nombre de coches (0 à 12)", type: "nombre" },
    ],
  },
  "coupes-rapides": {
    libelle: "Coupes rapides",
    description: "Un mot à la fois sur des fonds qui alternent ; la durée du plan se partage entre les mots.",
    champs: [{ cle: "mots", libelle: "Mots", type: "liste" }],
  },
  chute: {
    libelle: "Chute du mot clé",
    description: "Une première ligne, puis une deuxième plus grande.",
    champs: [
      { cle: "etiquette", libelle: "Étiquette", type: "texte" },
      { cle: "ligne1", libelle: "Première ligne", type: "texte" },
      { cle: "ligne2", libelle: "Deuxième ligne, plus grande", type: "texte" },
    ],
  },
  fin: {
    libelle: "Fin avec choix",
    description: "Question, 2 à 4 boutons de choix, puis l'appel à commenter.",
    champs: [
      { cle: "question1", libelle: "Question, ligne 1", type: "texte" },
      { cle: "question2", libelle: "Question, ligne 2", type: "texte" },
      { cle: "choix", libelle: "Choix", type: "liste" },
      { cle: "appel", libelle: "Appel à l'action", type: "texte" },
    ],
  },
};
