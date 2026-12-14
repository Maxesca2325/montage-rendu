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

export const schemaPlan = z.object({
  id: z.string().min(1),
  duree,
  contenu: z.discriminatedUnion("type", [contenuAnimation, contenuVideo, contenuImage]),
});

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

export const schemaProjet = z.object({
  version: z.literal(1),
  titre: z.string().min(1).max(120),
  format: z.enum(["9:16", "16:9"]),
  pack: z.enum(["decryptage"]).default("decryptage"),
  // Niche et style choisis dans les fiches de styles (src/styles.ts). Facultatifs.
  niche: z.string().max(60).optional(),
  style: z.string().max(60).optional(),
  couleurs: z
    .object({
      accent: z.string().default("#1f3fe0"),
      clair: z.string().default("#efeeea"),
      sombre: z.string().default("#0b0d12"),
    })
    .default({ accent: "#1f3fe0", clair: "#efeeea", sombre: "#0b0d12" }),
  plans: z.array(schemaPlan).min(1).max(500),
  calques: z.array(schemaCalque).max(2000).default([]),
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
