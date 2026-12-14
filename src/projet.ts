import { z } from "zod";

// Messages d'erreur en français.
z.config(z.locales.fr());

// Format d'un projet de montage.
//
// Un projet est un fichier JSON lisible par l'éditeur, par ton IA (via MCP) et par le
// rendu sur GitHub Actions. Il ne contient pas de vidéo : seulement la description du
// montage (quel plan joue quand, avec quels textes et quels sons).
//
// - « plans » : la piste principale. Les plans s'enchaînent dans l'ordre, chacun avec sa durée.
// - « calques » : ce qui se pose par-dessus à un moment précis (sous-titres, sons, musique).
// Toutes les durées et tous les moments sont en secondes.

export const FPS = 30;

export const NOMS_ANIMATIONS = [
  "accroche",
  "carte-phrase",
  "fiche-chiffre",
  "grille",
  "barre-vote",
  "logo-clignote",
  "equation",
  "coupes-rapides",
  "chute",
  "fin",
] as const;

export type NomAnimation = (typeof NOMS_ANIMATIONS)[number];

const duree = z.number().positive().max(60 * 60);
const moment = z.number().min(0).max(6 * 60 * 60);
const lien = z.string().url();

const contenuAnimation = z.object({
  type: z.literal("animation"),
  animation: z.enum(NOMS_ANIMATIONS),
  // Réglages de l'animation : textes, chiffres, couleurs. Voir ANIMATIONS dans animations.tsx.
  reglages: z.record(z.string(), z.unknown()).default({}),
});

const contenuVideo = z.object({
  type: z.literal("video"),
  src: lien,
  // Vitesse de lecture : 0,25 (ralenti) à 4 (accéléré).
  vitesse: z.number().min(0.25).max(4).default(1),
  // Moment de la vidéo source où le plan commence.
  debutSource: moment.default(0),
  volume: z.number().min(0).max(2).default(1),
  noirEtBlanc: z.boolean().default(false),
  // Zoom lent vers l'avant pendant le plan.
  zoom: z.boolean().default(false),
});

const contenuImage = z.object({
  type: z.literal("image"),
  src: lien,
  noirEtBlanc: z.boolean().default(false),
  zoom: z.boolean().default(true),
});

// Étape 5 : images clés, transitions et couleurs, valables pour tous les types de plans.
export const COURBES_NOMS = ["entree", "sortie", "standard", "lineaire"] as const;

/** Une image clé : à « t » secondes après le début du plan, l'élément a ces valeurs. */
export const schemaImageCle = z.object({
  t: z.number().min(0).max(60 * 60),
  // Décalage en % de la largeur et de la hauteur de l'image.
  x: z.number().min(-200).max(200).default(0),
  y: z.number().min(-200).max(200).default(0),
  echelle: z.number().min(0).max(10).default(1),
  rotation: z.number().min(-3600).max(3600).default(0),
  opacite: z.number().min(0).max(1).default(1),
  // Courbe utilisée pour arriver à cette image clé (courbes de Material 3, ou linéaire).
  courbe: z.enum(COURBES_NOMS).default("standard"),
});

export const TRANSITIONS = ["coupe", "fondu", "glisse-gauche", "glisse-droite", "glisse-haut", "glisse-bas", "zoom", "flash"] as const;

// Étape 11 : recadrage d'un plan vidéo ou image quand le format du projet ne colle
// pas à celui de l'image (par exemple une vidéo 16:9 dans un Short 9:16).
// - « plein » : l'image remplit tout le cadre, les bords sont coupés.
// - « flou » : l'image entière reste visible, le fond est la même image floutée.
// - « couleur » : l'image entière reste visible sur la couleur sombre du projet.
// x et y décalent le sujet par rapport au centre, en % (0 = centre). Choix techniques.
export const FONDS_RECADRAGE = ["plein", "flou", "couleur"] as const;
export type FondRecadrage = (typeof FONDS_RECADRAGE)[number];

export const schemaRecadrage = z.object({
  fond: z.enum(FONDS_RECADRAGE).default("plein"),
  // Décalage horizontal du sujet : -50 (vers la gauche) à 50 (vers la droite).
  x: z.number().min(-50).max(50).default(0),
  // Décalage vertical du sujet : -50 (vers le haut) à 50 (vers le bas).
  y: z.number().min(-50).max(50).default(0),
});
export type Recadrage = z.infer<typeof schemaRecadrage>;

export const schemaPlan = z.object({
  id: z.string().min(1),
  duree,
  contenu: z.discriminatedUnion("type", [contenuAnimation, contenuVideo, contenuImage]),
  // Mouvement du plan entier dans le temps. Vide : pas de mouvement.
  imagesCles: z.array(schemaImageCle).max(50).default([]),
  // Transition d'entrée : le plan arrive par-dessus la fin du plan d'avant.
  transition: z
    .object({ type: z.enum(TRANSITIONS).default("coupe"), duree: z.number().min(0).max(2).default(0.4) })
    .default({ type: "coupe", duree: 0.4 }),
  // Flou de mouvement : le mouvement laisse une traînée comme une vraie caméra (rendu plus lent).
  flouMouvement: z.boolean().default(false),
  // Étape 11 : recadrage et fond pour les plans vidéo et image. Absent : plein cadre centré.
  recadrage: schemaRecadrage.optional(),
  // Réglages de couleur : 1 = neutre ; température de -1 (froid) à 1 (chaud).
  couleur: z
    .object({
      luminosite: z.number().min(0).max(2).default(1),
      contraste: z.number().min(0).max(2).default(1),
      saturation: z.number().min(0).max(3).default(1),
      temperature: z.number().min(-1).max(1).default(0),
    })
    .optional(),
});
export type ImageCle = z.infer<typeof schemaImageCle>;
export type NomTransition = (typeof TRANSITIONS)[number];

const calqueSousTitre = z.object({
  id: z.string().min(1),
  type: z.literal("sous-titre"),
  debut: moment,
  duree,
  texte: z.string().min(1).max(120),
});

const calqueSon = z.object({
  id: z.string().min(1),
  type: z.literal("son"),
  debut: moment,
  duree,
  src: lien,
  debutSource: moment.default(0),
  volume: z.number().min(0).max(2).default(1),
  // Fondu au début et à la fin, en secondes.
  fondu: z.number().min(0).max(10).default(0),
});

export const schemaCalque = z.discriminatedUnion("type", [calqueSousTitre, calqueSon]);

export const schemaBrief = z.object({
  typeVideo: z.string().min(1),
  sujet: z.string().min(1),
  dureeCible: z.string().min(1),
  publicCible: z.string().min(1),
  ton: z.string().min(1),
  langue: z.enum(["fr", "ht", "fr+ht"]).default("fr"),
  matiere: z.string().min(1),
  son: z.string().min(1),
  appelAction: z.string().min(1),
});
export type Brief = z.infer<typeof schemaBrief>;

export const schemaProjet = z.object({
  version: z.literal(1),
  titre: z.string().min(1).max(120),
  format: z.enum(["9:16", "16:9"]),
  pack: z.enum(["decryptage"]).default("decryptage"),
  // Niche et style choisis dans les fiches de styles (src/styles.ts). Facultatifs.
  niche: z.string().max(60).optional(),
  style: z.string().max(60).optional(),
  // Brief rempli avant la création (étape 7, gardé avec le projet).
  brief: schemaBrief.optional(),
  couleurs: z
    .object({
      accent: z.string().default("#1f3fe0"),
      clair: z.string().default("#efeeea"),
      sombre: z.string().default("#0b0d12"),
    })
    .default({ accent: "#1f3fe0", clair: "#efeeea", sombre: "#0b0d12" }),
  plans: z.array(schemaPlan).min(1).max(500),
  calques: z.array(schemaCalque).max(2000).default([]),
  // Étape 8 : repères des temps forts de la musique, en secondes dans le projet.
  // Posés par l'analyse du son dans l'éditeur, montrés sur la timeline.
  reperes: z.array(moment).max(2000).default([]),
});

export type Projet = z.infer<typeof schemaProjet>;
export type Plan = z.infer<typeof schemaPlan>;
export type Calque = z.infer<typeof schemaCalque>;
export type Couleurs = Projet["couleurs"];

export const dimensions = (format: Projet["format"]) =>
  format === "9:16" ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 };

/** Durée totale du projet en secondes : la fin du dernier plan ou du dernier calque. */
export const dureeTotale = (projet: Projet): number => {
  const plans = projet.plans.reduce((t, p) => t + p.duree, 0);
  const calques = projet.calques.reduce((t, c) => Math.max(t, c.debut + c.duree), 0);
  return Math.max(plans, calques);
};

/** Vérifie un projet et renvoie soit le projet complété, soit la liste des erreurs en français. */
export const verifierProjet = (
  brut: unknown,
): { ok: true; projet: Projet } | { ok: false; erreurs: string[] } => {
  const r = schemaProjet.safeParse(brut);
  if (r.success) return { ok: true, projet: r.data };
  return {
    ok: false,
    erreurs: r.error.issues.map((i) => `${i.path.join(".") || "projet"} : ${i.message}`),
  };
};
