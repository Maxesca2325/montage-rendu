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
const couleurHex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Couleur au format #rrggbb attendue.");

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
  // Banque de médias libres (src/banqueMedias.ts) : d'où vient le média,
  // gardé avec le projet pour revérifier la licence. Absents si importé.
  nom: z.string().max(200).optional(),
  auteur: z.string().max(200).optional(),
  licence: z.string().max(60).optional(),
  pageSource: lien.optional(),
});

const contenuImage = z.object({
  type: z.literal("image"),
  src: lien,
  noirEtBlanc: z.boolean().default(false),
  zoom: z.boolean().default(true),
  // Banque de médias libres (src/banqueMedias.ts) : d'où vient le média,
  // gardé avec le projet pour revérifier la licence. Absents si importé.
  nom: z.string().max(200).optional(),
  auteur: z.string().max(200).optional(),
  licence: z.string().max(60).optional(),
  pageSource: lien.optional(),
});

// Étape 13 : plan 3D. Une forme (ou un modèle GLB ou GLTF donné par son lien)
// tourne dans la lumière avec son ombre portée, et un texte en perspective se
// pose dessous. Le rendu est dans src/Scene3D.tsx (Three.js par
// @remotion/three), chargé seulement quand un plan 3D joue. Les calculs
// simples (rotation, couleurs, taille du texte) sont dans src/scene3d.ts.
export const FORMES_3D = ["cube", "sphere", "anneau", "pyramide"] as const;
export type Forme3D = (typeof FORMES_3D)[number];

// Fond du plan 3D : une des trois couleurs du projet.
export const FONDS_3D = ["sombre", "clair", "accent"] as const;
export type Fond3D = (typeof FONDS_3D)[number];

export const schemaContenu3D = z.object({
  type: z.literal("3d"),
  forme: z.enum(FORMES_3D).default("cube"),
  // Texte en perspective sous la forme. Vide : pas de texte.
  texte: z.string().max(60).default(""),
  // Couleur de la forme. Absente : la couleur accent du projet, ou la couleur
  // claire si le fond est déjà l'accent.
  couleur: couleurHex.optional(),
  fond: z.enum(FONDS_3D).default("sombre"),
  // Taille de la forme : 1 est la taille de base, 2 le double.
  taille: z.number().min(0.3).max(2).default(1),
  // Vitesse de rotation en tours par seconde. 0 : la forme ne tourne pas.
  // Un nombre négatif tourne dans l'autre sens.
  vitesseRotation: z.number().min(-2).max(2).default(0.25),
  // Ombre portée de la forme sur le sol du plan.
  ombre: z.boolean().default(true),
  // Lien https d'un modèle 3D au format GLB ou GLTF. Présent, il remplace la
  // forme. Le site qui héberge le modèle doit laisser le navigateur le lire.
  modele: lien.optional(),
});
export type Contenu3D = z.infer<typeof schemaContenu3D>;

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

// Étape 15 : scène libre. L'IA compose sa propre animation avec des éléments
// libres posés dans le plan, au lieu de choisir une animation du catalogue.
// x et y : centre de l'élément, en % du cadre. largeur et hauteur : taille en
// % du cadre. Pour une ligne ou une flèche, x et y sont le départ, x2 et y2
// l'arrivée. Chaque élément a ses propres images clés : leurs x et y sont des
// décalages en % ajoutés à la position de l'élément.
export const TYPES_ELEMENT_LIBRE = ["texte", "rectangle", "cercle", "ligne", "fleche", "image", "video", "trace", "compteur", "groupe", "particules", "forme-extrudee"] as const;
export type TypeElementLibre = (typeof TYPES_ELEMENT_LIBRE)[number];


// Étape 22 : particules et effets de lumière.
//
// Un élément de type particules est un émetteur : x et y sont son centre en
// % du cadre, largeur et hauteur la zone d'émission en % du cadre, couleur
// la couleur des particules. Le champ particules règle l'effet. Tous ses
// réglages sont facultatifs : ceux qui manquent prennent les valeurs du
// préréglage choisi (poussière, étincelles, pluie, neige, personnalisé),
// listées dans src/sceneLibreLogique.ts. L'IA peut donc poser
// { type: "particules", particules: { effet: "pluie" } } et obtenir de la
// pluie, puis régler finement ce qu'elle veut.
//
// Unités : vitesse en % de hauteur du cadre par seconde, direction en
// degrés (0 vers la droite, 90 vers le bas, -90 vers le haut), gravité en
// % de hauteur par seconde carrée (positive vers le bas), vent en % de
// hauteur par seconde vers la droite (négatif vers la gauche), taille en
// px sur un cadre de 1080 de large, durée de vie en secondes.
// La graine rend le tirage déterministe : même graine, même instant, mêmes
// particules dans l'aperçu du téléphone, dans render_frame et dans
// l'export. Aucun hasard au moment du rendu.
//
// Plafonds, choix techniques pour garder l'aperçu fluide sur téléphone :
// 240 particules au plus par émetteur, 600 au plus dans toute la scène
// (contrôlé dans erreursSceneLibre), débit 120 par seconde au plus.
// Chaque particule est un cercle ou un trait SVG, sans image ni WebGL.
export const EFFETS_PARTICULES = ["poussiere", "etincelles", "pluie", "neige", "personnalise"] as const;
export type EffetParticules = (typeof EFFETS_PARTICULES)[number];

export const schemaParticules = z.object({
  effet: z.enum(EFFETS_PARTICULES).default("poussiere"),
  // Nombre de particules vivantes au plus. Plafond technique : 240.
  nombre: z.number().int().min(1).max(240).optional(),
  // Particules nées par seconde. Plafond technique : 120.
  debit: z.number().min(1).max(120).optional(),
  vitesse: z.number().min(0).max(200).optional(),
  direction: z.number().min(-360).max(360).optional(),
  // Écart de direction tiré au hasard, en degrés. 360 : dans tous les sens.
  dispersion: z.number().min(0).max(360).optional(),
  gravite: z.number().min(-100).max(100).optional(),
  vent: z.number().min(-100).max(100).optional(),
  taille: z.number().min(1).max(40).optional(),
  // Deuxième couleur, mélangée à la couleur de l'élément. Absente : une seule.
  couleur2: couleurHex.optional(),
  opacite: z.number().min(0).max(1).optional(),
  dureeVie: z.number().min(0.1).max(20).optional(),
  // Balancement latéral, en % du cadre. La neige et la poussière en ont un.
  balancement: z.number().min(0).max(10).optional(),
  // Graine du tirage déterministe. Même graine, même image.
  graine: z.number().int().min(0).max(999999).default(1),
  // Début de l'émission, en secondes depuis le début du plan. En boucle,
  // l'effet est déjà plein au début, comme une pluie déjà tombée.
  debut: moment.default(0),
  // Durée pendant laquelle des particules naissent. Absente : sans fin
  // en boucle, ou le temps de naître toutes les particules sinon.
  dureeEmission: duree.optional(),
  // Boucle : les particules renaissent sans fin. Sans boucle : une seule
  // salve, par exemple une explosion d'étincelles à un moment précis.
  boucle: z.boolean().optional(),
});
export type Particules = z.infer<typeof schemaParticules>;

// Nombre de particules par défaut de chaque préréglage, pour le plafond
// de scène ci-dessous. Les réglages complets des préréglages vivent dans
// src/sceneLibreLogique.ts (REGLAGES_PARTICULES_DEFAUT), testés ensemble
// par scripts/test-scene-libre.mjs pour ne pas diverger.
export const NOMBRE_PARTICULES_DEFAUT: Record<EffetParticules, number> = {
  poussiere: 60,
  etincelles: 90,
  pluie: 180,
  neige: 120,
  personnalise: 80,
};

// Étape 22 : lueur autour d'un élément, comme un halo de lumière.
// rayon en px sur 1080 de large, intensité de 0 à 1. Couleur absente :
// la couleur de l'élément. Vaut pour tous les types sauf le groupe, qui
// ne se dessine pas lui-même : pose la lueur sur ses enfants.
export const schemaLueur = z.object({
  couleur: couleurHex.optional(),
  rayon: z.number().min(0).max(120).default(24),
  intensite: z.number().min(0).max(1).default(0.7),
});
export type Lueur = z.infer<typeof schemaLueur>;

// Étape 22 : ombre portée réglable d'un élément. Décalages et flou en px
// sur 1080 de large, opacité de 0 à 1. Mêmes remarques que la lueur.
export const schemaOmbre = z.object({
  couleur: couleurHex.default("#000000"),
  decalageX: z.number().min(-80).max(80).default(0),
  decalageY: z.number().min(-80).max(80).default(10),
  flou: z.number().min(0).max(80).default(12),
  opacite: z.number().min(0).max(1).default(0.45),
});
export type Ombre = z.infer<typeof schemaOmbre>;

// Étape 23 : masque libre en polygone, animé point par point.
//
// Le polygone découpe l'élément : seule la partie dans le polygone reste
// visible, ou l'inverse avec inverser. Les points sont en % de la boîte de
// l'élément (largeur et hauteur) : 0 et 0 en haut à gauche de la boîte,
// 100 et 100 en bas à droite, au-delà accepté. Pour un groupe, la boîte est
// celle du groupe et le masque découpe tous ses enfants d'un bloc, comme
// une précomposition masquée. Le masque suit l'élément, son parent, son
// groupe et la caméra, car le polygone final est calculé dans
// aplatirElements (src/sceneLibreLogique.ts).
//
// Animation : imagesCles donne une forme du polygone à un instant t, en
// secondes depuis le début du plan. Entre deux formes, chaque point voyage
// vers le point de même rang, avec la courbe de la forme d'arrivée. Les
// formes peuvent avoir un nombre de points différent : la plus courte est
// rééchantillonnée point par point, un triangle peut donc devenir un
// losange. Sans image clé, le polygone de points reste fixe.
// douceur : adoucissement du bord, en px sur 1080 de large. 0 : bord net.
export const schemaPointMasque = z.object({
  x: z.number().min(-100).max(200),
  y: z.number().min(-100).max(200),
});
export type PointMasque = z.infer<typeof schemaPointMasque>;

export const schemaImageCleMasque = z.object({
  t: z.number().min(0).max(60 * 60),
  points: z.array(schemaPointMasque).min(3).max(100),
  // Courbe utilisée pour arriver à cette forme.
  courbe: z.enum(COURBES_NOMS).default("standard"),
});
export type ImageCleMasque = z.infer<typeof schemaImageCleMasque>;

export const schemaMasqueLibre = z.object({
  // Forme de base du polygone, au moins 3 points, dans l'ordre du tour.
  points: z.array(schemaPointMasque).min(3).max(100),
  // Inverser : c'est l'intérieur du polygone qui devient transparent.
  inverser: z.boolean().default(false),
  // Bord doux, en px sur 1080 de large. 0 : bord net.
  douceur: z.number().min(0).max(60).default(0),
  // Formes animées. Vides : le polygone de base reste fixe.
  imagesCles: z.array(schemaImageCleMasque).max(60).default([]),
});
export type MasqueLibre = z.infer<typeof schemaMasqueLibre>;

// Étape 23 : déformation simple d'un élément image, texte, compteur,
// rectangle ou cercle. Échelle non uniforme (echelleX et echelleY
// séparées), inclinaison (inclinaisonX penche le haut, inclinaisonY penche
// le côté, en degrés), perspective simple (rotationX bascule vers le haut
// ou le bas, rotationY tourne comme une porte, perspective est la distance
// de l'œil en px sur 1080, plus elle est petite plus l'effet est fort).
// courbure, pour texte et compteur seulement : le texte se pose en arc,
// positif milieu relevé et bords plus bas, négatif l'inverse. Une image ne
// se courbe pas ici, choix technique pour garder le même rendu partout.
// imagesCles anime la déformation : chaque image donne les valeurs à son
// instant t, un champ absent y vaut sa valeur neutre (échelles 1, angles 0).
// Sans image clé, les valeurs de base restent fixes.
const champsDeformation = {
  echelleX: z.number().min(0.1).max(4).default(1),
  echelleY: z.number().min(0.1).max(4).default(1),
  inclinaisonX: z.number().min(-60).max(60).default(0),
  inclinaisonY: z.number().min(-60).max(60).default(0),
  rotationX: z.number().min(-80).max(80).default(0),
  rotationY: z.number().min(-80).max(80).default(0),
  courbure: z.number().min(-100).max(100).default(0),
};

export const schemaImageCleDeformation = z.object({
  t: z.number().min(0).max(60 * 60),
  ...champsDeformation,
  // Courbe utilisée pour arriver à cette image clé.
  courbe: z.enum(COURBES_NOMS).default("standard"),
});
export type ImageCleDeformation = z.infer<typeof schemaImageCleDeformation>;

export const schemaDeformation = z.object({
  ...champsDeformation,
  // Distance de l'œil pour rotationX et rotationY, en px sur 1080.
  perspective: z.number().min(200).max(4000).default(900),
  imagesCles: z.array(schemaImageCleDeformation).max(50).default([]),
});
export type Deformation = z.infer<typeof schemaDeformation>;

// Étape 31 : texte 3D et formes extrudées dans la scène libre.
//
// Le champ extrusion donne une épaisseur à un texte, un compteur, un
// rectangle, un cercle ou une forme-extrudee. Le dessin est calculé en
// SVG par src/extrusion.ts, sans WebGL : la face avant, les côtés entre
// la face avant et la face arrière décalée, et l'ombre portée au sol.
// Même calcul dans l'aperçu du téléphone, dans render_frame et dans
// l'export, donc même image partout, et rien de lourd à charger.
// Limite honnête : les lettres ne sont pas de vraies lettres extrudées
// en géométrie 3D, ce sont des couches de texte décalées le long de la
// profondeur, propres et lisibles, avec la couleur des côtés qui
// s'assombrit vers l'arrière. Les formes, elles, sont de vraies
// extrusions : chaque côté est un polygone calculé, ombré selon la
// lumière. Pour un vrai modèle 3D qui tourne, le plan 3D de l'étape 13
// reste là.
//
// Réglages, en px sur un cadre de 1080 de large sauf mention contraire :
// - forme : rectangle, cercle, anneau, etoile ou polygone, pour le type
//   forme-extrudee. Un rectangle ou un cercle extrudé garde sa forme.
// - police : titre (Anton), texte (Inter) ou mono (JetBrains Mono), les
//   trois polices déjà chargées par le rendu. Texte et compteur seulement.
// - epaisseur : longueur de l'extrusion, de 0 à 160. 0 : face plate.
// - profondeur : avance ou recul de l'élément, de -60 à 60. Positif, il
//   paraît plus proche, un peu plus grand, ombre plus loin. Négatif, il
//   recule. La position dans la scène reste x et y de l'élément.
// - couleurFace : couleur de la face avant. Absente : couleur de
//   l'élément. couleurCote : couleur des côtés. Absente : face
//   assombrie. couleurArriere : face arrière, visible sur les bords.
// - lumiereAngle : d'où vient la lumière, en degrés, 0 par la droite,
//   -90 par le haut. lumiereIntensite : force de l'ombrage des côtés,
//   de 0 (côtés plats) à 1 (côtés très contrastés).
// - ombre : ombre portée au sol, mêmes réglages que l'ombre d'élément.
//   Absente : ombre douce par défaut. Pour couper l'ombre, opacite 0.
// - rotationX et rotationY : bascule et tournoiement, en degrés, de -80
//   à 80. La face se resserre en cosinus et le vecteur de profondeur
//   suit : rotationY négative pousse l'arrière vers la droite et montre
//   le côté droit, positive montre le gauche, rotationX négative pousse
//   l'arrière vers le bas et montre le côté bas, positive le dessus.
//   À 0 et 0, face de front,
//   épaisseur cachée derrière, comme un vrai objet vu de face.
// - branches : pointes de l'étoile ou côtés du polygone, de 3 à 12.
// - rayonInterieur : trou de l'anneau ou creux de l'étoile, en part du
//   rayon extérieur, de 0,15 à 0,9.
// - biseau : liseré de lumière sur le bord de la face avant, en px,
//   de 0 à 24. 0 : bord net sans liseré.
// - imagesCles : anime epaisseur, profondeur, rotationX, rotationY et
//   lumiereAngle. Un champ absent dans une image vaut la valeur de base,
//   on peut donc animer la seule rotation. La position, la taille, la
//   rotation plate et l'opacité restent dans imagesCles de l'élément.
// Plafond technique pour le téléphone : 40 éléments extrudés par scène,
// contrôlé dans erreursSceneLibre. Un texte extrudé dessine au plus 28
// couches, une forme au plus 48 côtés.
export const FORMES_EXTRUDEES = ["rectangle", "cercle", "anneau", "etoile", "polygone"] as const;
export type FormeExtrudee = (typeof FORMES_EXTRUDEES)[number];

export const POLICES_EXTRUSION = ["titre", "texte", "mono"] as const;
export type PoliceExtrusion = (typeof POLICES_EXTRUSION)[number];

export const schemaImageCleExtrusion = z.object({
  t: z.number().min(0).max(60 * 60),
  epaisseur: z.number().min(0).max(160).optional(),
  profondeur: z.number().min(-60).max(60).optional(),
  rotationX: z.number().min(-80).max(80).optional(),
  rotationY: z.number().min(-80).max(80).optional(),
  lumiereAngle: z.number().min(-180).max(180).optional(),
  // Courbe utilisée pour arriver à cette image clé.
  courbe: z.enum(COURBES_NOMS).default("standard"),
});
export type ImageCleExtrusion = z.infer<typeof schemaImageCleExtrusion>;

export const schemaExtrusion = z.object({
  forme: z.enum(FORMES_EXTRUDEES).default("etoile"),
  police: z.enum(POLICES_EXTRUSION).default("titre"),
  epaisseur: z.number().min(0).max(160).default(28),
  profondeur: z.number().min(-60).max(60).default(0),
  couleurFace: couleurHex.optional(),
  couleurCote: couleurHex.optional(),
  couleurArriere: couleurHex.optional(),
  lumiereAngle: z.number().min(-180).max(180).default(-50),
  lumiereIntensite: z.number().min(0).max(1).default(0.65),
  ombre: schemaOmbre.optional(),
  rotationX: z.number().min(-80).max(80).default(-12),
  rotationY: z.number().min(-80).max(80).default(-18),
  branches: z.number().int().min(3).max(12).default(5),
  rayonInterieur: z.number().min(0.15).max(0.9).default(0.5),
  biseau: z.number().min(0).max(24).default(3),
  imagesCles: z.array(schemaImageCleExtrusion).max(50).default([]),
});
export type Extrusion = z.infer<typeof schemaExtrusion>;


// Étape 24 : étalonnage simple, au niveau de la scène libre ou d'un
// élément. contraste et saturation valent 1 au neutre. temperature va de
// -1 (froid, vers le bleu) à 1 (chaud, vers le rouge). teinte tourne les
// couleurs, en degrés. niveauNoir et niveauBlanc resserrent les niveaux :
// tout ce qui est sous niveauNoir devient noir, tout ce qui est au-dessus
// de niveauBlanc devient blanc, le reste est étiré entre les deux.
// grain et vignettage ne valent qu'au niveau de la scène entière, car ce
// sont des effets de cadre : sur un élément ils sont refusés par
// erreursSceneLibre. grain de 0 à 1, tirage déterministe par graineGrain :
// même graine et même instant, même grain dans l'aperçu du téléphone,
// dans render_frame et dans l'export. vignettage de 0 à 1 assombrit les
// coins du cadre. imagesCles anime chaque réglage : un champ absent dans
// une image vaut sa valeur neutre. Sur un groupe, l'étalonnage se transmet
// aux enfants qui n'en ont pas, il ne se cumule pas avec le leur.
const champsEtalonnage = {
  contraste: z.number().min(0).max(2).default(1),
  saturation: z.number().min(0).max(3).default(1),
  temperature: z.number().min(-1).max(1).default(0),
  teinte: z.number().min(-180).max(180).default(0),
  niveauNoir: z.number().min(0).max(0.9).default(0),
  niveauBlanc: z.number().min(0.1).max(1).default(1),
  grain: z.number().min(0).max(1).default(0),
  vignettage: z.number().min(0).max(1).default(0),
};

export const schemaImageCleEtalonnage = z.object({
  t: z.number().min(0).max(60 * 60),
  ...champsEtalonnage,
  // Courbe utilisée pour arriver à cette image clé.
  courbe: z.enum(COURBES_NOMS).default("standard"),
});
export type ImageCleEtalonnage = z.infer<typeof schemaImageCleEtalonnage>;

export const schemaEtalonnage = z
  .object({
    ...champsEtalonnage,
    // Graine du grain déterministe, au niveau scène. Même graine, même image.
    graineGrain: z.number().int().min(0).max(999999).default(1),
    imagesCles: z.array(schemaImageCleEtalonnage).max(50).default([]),
  })
  .superRefine((etalonnage, ctx) => {
    const verifierNiveaux = (noir: number, blanc: number, chemin: (string | number)[]) => {
      if (blanc - noir < 0.05)
        ctx.addIssue({
          code: "custom",
          path: chemin,
          message: "niveaux trop resserrés : niveauBlanc doit dépasser niveauNoir d'au moins 0,05",
        });
    };
    verifierNiveaux(etalonnage.niveauNoir, etalonnage.niveauBlanc, ["niveauBlanc"]);
    etalonnage.imagesCles.forEach((cle, i) =>
      verifierNiveaux(cle.niveauNoir, cle.niveauBlanc, ["imagesCles", i, "niveauBlanc"]),
    );
  });
export type Etalonnage = z.infer<typeof schemaEtalonnage>;

// Étape 24 : flou de mouvement directionnel, au niveau de la scène libre
// (réglage par défaut de tous les éléments) ou d'un élément (il remplace
// celui de la scène). La vitesse réelle de l'élément à l'écran est
// mesurée dans sceneAplatie, parent, groupe et caméra compris : plus
// l'élément va vite, plus le flou s'étire dans le sens du mouvement,
// comme une vraie caméra. intensite règle la force, 0 éteint, 1 est le
// rendu caméra habituel, 2 double. seuil : en dessous de cette vitesse,
// en % de hauteur du cadre par seconde, pas de flou, pour garder les
// mouvements lents nets. maxFlou borne la longueur du flou, en px sur
// 1080 de large, plafond technique pour le téléphone : 80 au plus, et
// 60 éléments flous au plus dans une scène, contrôlé plus bas.
// imagesCles anime intensite et maxFlou. Sur un groupe, le réglage se
// transmet aux enfants qui n'en ont pas. À ne pas confondre avec le
// flouMouvement booléen du plan entier, qui reste inchangé.
const champsFlouMouvement = {
  intensite: z.number().min(0).max(2).default(1),
  maxFlou: z.number().min(0).max(80).default(36),
};

export const schemaImageCleFlouMouvement = z.object({
  t: z.number().min(0).max(60 * 60),
  ...champsFlouMouvement,
  courbe: z.enum(COURBES_NOMS).default("standard"),
});
export type ImageCleFlouMouvement = z.infer<typeof schemaImageCleFlouMouvement>;

export const schemaFlouMouvement = z.object({
  ...champsFlouMouvement,
  // Vitesse en % de hauteur du cadre par seconde sous laquelle rien ne floute.
  seuil: z.number().min(0).max(200).default(25),
  imagesCles: z.array(schemaImageCleFlouMouvement).max(50).default([]),
});
export type FlouMouvement = z.infer<typeof schemaFlouMouvement>;

// Étape 25 : expressions simples, liste fermée de règles sûres que l'IA
// écrit dans le champ expressions d'un élément. Aucun code libre : chaque
// règle est un objet connu, validé champ par champ, calculé par une
// formule directe et déterministe dans src/sceneLibreLogique.ts, donc même
// image dans l'aperçu du téléphone, dans render_frame et dans l'export.
// Les règles modifient les valeurs de l'élément (position, échelle,
// rotation, opacité) après ses images clés, dans cet ordre fixe :
// boucle, decalage-cles, suivre, regarder, osciller, progression.
// compteur-progression règle la valeur affichée d'un compteur.
//
// - suivre : le centre de l'élément suit le centre de la cible, du même
//   niveau, avec retard en secondes. amorti adoucit en moyennant la cible
//   sur une fenêtre passée. force mélange avec sa propre animation.
//   decalageX et decalageY posent l'élément à côté de la cible, en %.
// - regarder : la rotation vise la cible du même niveau. L'axe vers la
//   droite de l'élément pointe vers la cible, decalageAngle corrige si le
//   dessin pointe ailleurs (90 si le dessin pointe vers le haut).
// - osciller : va-et-vient régulier sur x, y, rotation, echelle ou
//   opacite. amplitude en % pour x et y, en degrés pour rotation, en part
//   pour echelle et opacite. periode en secondes, phase de 0 à 1.
// - boucle : rejoue les images clés de l'élément en boucle, ou en
//   aller-retour, toutes les periode secondes à partir de debut.
// - progression : lie opacite, echelle, rotation, x ou y à l'avancement
//   du plan, de la valeur de vers la valeur a. Sans duree, l'avancement
//   va de debut à la fin du plan. opacite remplace l'opacité, echelle
//   multiplie l'échelle, rotation, x et y s'ajoutent.
// - compteur-progression : la valeur du compteur suit l'avancement du
//   plan au lieu de son debut et de sa duree propres. de et a absents :
//   ceux du compteur.
// - decalage-cles : copie les images clés de la cible du même niveau,
//   décalées de decalage secondes (positif : en retard), mélangées à sa
//   propre animation par force. Parfait pour une vague d'éléments.
//
// Contrôles dans erreursSceneLibre : cible existante au même niveau,
// jamais soi-même, aucun cycle entre parentage et expressions, chaîne de
// dépendances de 6 maillons au plus, bornes selon la propriété, une seule
// règle suivre, regarder, boucle, decalage-cles et compteur-progression
// par élément, 8 expressions par élément et 120 dans la scène au plus.
export const REGLES_EXPRESSION = [
  "suivre",
  "regarder",
  "osciller",
  "boucle",
  "progression",
  "compteur-progression",
  "decalage-cles",
] as const;
export type RegleExpression = (typeof REGLES_EXPRESSION)[number];

const cibleExpression = z.string().min(1).max(60);
const forceExpression = z.number().min(0).max(1).default(1);

export const schemaExpression = z.discriminatedUnion("regle", [
  z.strictObject({
    regle: z.literal("suivre"),
    cible: cibleExpression,
    retard: z.number().min(0).max(5).default(0.3),
    amorti: z.number().min(0).max(2).default(0),
    force: forceExpression,
    decalageX: z.number().min(-100).max(100).default(0),
    decalageY: z.number().min(-100).max(100).default(0),
  }),
  z.strictObject({
    regle: z.literal("regarder"),
    cible: cibleExpression,
    decalageAngle: z.number().min(-360).max(360).default(0),
    force: forceExpression,
  }),
  z.strictObject({
    regle: z.literal("osciller"),
    propriete: z.enum(["x", "y", "rotation", "echelle", "opacite"]).default("y"),
    amplitude: z.number().min(0).max(180).default(3),
    periode: z.number().min(0.1).max(30).default(2),
    phase: z.number().min(0).max(1).default(0),
    debut: moment.default(0),
    forme: z.enum(["sinus", "triangle"]).default("sinus"),
  }),
  z.strictObject({
    regle: z.literal("boucle"),
    periode: z.number().min(0.1).max(60).default(2),
    mode: z.enum(["boucle", "aller-retour"]).default("boucle"),
    debut: moment.default(0),
  }),
  z.strictObject({
    regle: z.literal("progression"),
    propriete: z.enum(["opacite", "echelle", "rotation", "x", "y"]).default("opacite"),
    de: z.number().min(-360).max(360).default(0),
    a: z.number().min(-360).max(360).default(1),
    debut: moment.default(0),
    // Absente : jusqu'à la fin du plan.
    duree: duree.optional(),
    courbe: z.enum(COURBES_NOMS).default("lineaire"),
  }),
  z.strictObject({
    regle: z.literal("compteur-progression"),
    de: z.number().optional(),
    a: z.number().optional(),
    debut: moment.default(0),
    duree: duree.optional(),
    courbe: z.enum(COURBES_NOMS).default("lineaire"),
  }),
  z.strictObject({
    regle: z.literal("decalage-cles"),
    cible: cibleExpression,
    decalage: z.number().min(-10).max(10).default(0.3),
    force: forceExpression,
  }),
]);
export type Expression = z.infer<typeof schemaExpression>;


// Étape 26 : suivi de mouvement sur vidéo.
//
// Une piste de suivi est la liste des positions d'un point qui bouge dans
// la vidéo de fond du plan, en % du cadre, avec le moment t en secondes
// depuis le début du plan. Elle est réutilisable : plusieurs éléments
// peuvent se coller à la même piste, chacun avec son décalage. Un élément
// collé par le champ suivi pose son centre (ou le départ, pour une ligne
// ou une flèche) sur le point suivi, plus decalageX et decalageY en %.
// force mélange avec sa propre animation : 1 colle, 0 ignore la piste.
// suivreEchelle multiplie son échelle par l'échelle du point suivi,
// quand la piste en porte une (point posé à la main ou par l'IA).
//
// D'où vient la piste, champ source :
// - correlation : calculée dans le navigateur du téléphone par
//   corrélation de motif (src/suiviMouvement.ts), gratuite, sans compte
//   ni clé. depart dit le point et le moment de départ, choisis par
//   Maxime au doigt ou désignés par l'IA via MCP. etat a-analyser veut
//   dire que le calcul reste à lancer dans l'éditeur, car le serveur ne
//   décode pas la vidéo. etat prete : les points sont là.
// - manuelle : points posés ou corrigés au doigt dans l'éditeur.
// - ia : points fournis par l'IA via MCP.
// confiance, quand elle est là, va de 0 (point perdu) à 1 (motif retrouvé
// sans doute). rayonMotif et rayonRecherche sont en px sur l'image
// d'analyse de 180 px de large, réglages techniques du suivi.
// Plafonds techniques pour le téléphone : 8 pistes par scène, 600 points
// par piste (une minute à 10 points par seconde).
export const SOURCES_SUIVI = ["correlation", "manuelle", "ia"] as const;
export type SourceSuivi = (typeof SOURCES_SUIVI)[number];

export const schemaPointSuivi = z.object({
  t: z.number().min(0).max(60 * 60),
  // Position du point suivi, en % du cadre. Au-delà de 0 et 100 accepté :
  // le point peut sortir du cadre.
  x: z.number().min(-50).max(150),
  y: z.number().min(-50).max(150),
  confiance: z.number().min(0).max(1).optional(),
  // Échelle relative du sujet suivi, 1 au départ. Facultative.
  echelle: z.number().min(0.1).max(10).optional(),
});
export type PointSuivi = z.infer<typeof schemaPointSuivi>;

export const schemaPisteSuivi = z.object({
  id: z.string().min(1).max(60),
  nom: z.string().max(60).default(""),
  source: z.enum(SOURCES_SUIVI).default("correlation"),
  etat: z.enum(["a-analyser", "prete"]).default("prete"),
  // Point et moment de départ du suivi, pour relancer ou corriger.
  depart: z
    .object({
      t: z.number().min(0).max(60 * 60).default(0),
      x: z.number().min(-50).max(150),
      y: z.number().min(-50).max(150),
    })
    .optional(),
  // Réglages techniques de la corrélation, en px sur 180 de large.
  rayonMotif: z.number().int().min(3).max(30).default(8),
  rayonRecherche: z.number().int().min(4).max(60).default(18),
  // Pas d'analyse en secondes de plan entre deux points calculés.
  pasAnalyse: z.number().min(0.02).max(1).default(0.1),
  points: z.array(schemaPointSuivi).min(1).max(600),
});
export type PisteSuivi = z.infer<typeof schemaPisteSuivi>;

// Le collage d'un élément à une piste de la scène.
export const schemaSuiviElement = z.object({
  piste: z.string().min(1).max(60),
  decalageX: z.number().min(-100).max(100).default(0),
  decalageY: z.number().min(-100).max(100).default(0),
  force: z.number().min(0).max(1).default(1),
  suivreEchelle: z.boolean().default(false),
});
export type SuiviElement = z.infer<typeof schemaSuiviElement>;

// Étape 27 : rotoscopie simple, détourage d'une personne ou d'un objet
// dans une scène libre. L'élément sujet est une image ou une vidéo posée
// devant le fond, une carte ou des particules. Le détourage se calcule
// dans le navigateur du téléphone, gratuitement et sans compte ni clé :
// mode personne avec le modèle libre MediaPipe Selfie Segmentation
// (Apache 2.0, chargé à la demande, rien dans le paquet de l'éditeur),
// mode fond-uni par distance de couleur pour un objet devant un fond
// uni, mode masque-anime pour un contour posé et animé à la main avec
// le masque libre de l'étape 23. Le serveur ne décode ni image ni vidéo.
//
// Le résultat gardé dans le projet est léger : le contour du sujet
// devient le masqueLibre de l'élément, un polygone pour une image, des
// images clés de polygones pour une vidéo, échantillonnées toutes les
// pasAnalyse secondes. Aucune image détourée lourde à stocker, le même
// masque se rend dans l'aperçu du téléphone, render_frame et l'export.
// Limite honnête : un contour simplifié à 100 points au plus, pas un
// alpha cheveu par cheveu. douceurBord adoucit le bord du masque, en px
// sur 1080. seuil règle la confiance minimum du sujet, retrecir
// resserre ou élargit le contour, en px sur l'image d'analyse.
// etat a-detourer : le sujet est désigné, le calcul reste à lancer dans
// l'éditeur, section Rotoscopie. etat prete : le masque est là.
export const MODES_DETOURAGE = ["personne", "fond-uni", "masque-anime"] as const;
export type ModeDetourage = (typeof MODES_DETOURAGE)[number];

export const schemaDetourage = z.object({
  mode: z.enum(MODES_DETOURAGE).default("personne"),
  etat: z.enum(["a-detourer", "prete"]).default("a-detourer"),
  // Confiance minimum pour garder un pixel du sujet, de 0 à 1.
  seuil: z.number().min(0.05).max(0.95).default(0.5),
  // Bord doux du masque final, en px sur 1080 de large.
  douceurBord: z.number().min(0).max(30).default(4),
  // Contour resserré si positif, élargi si négatif, en px d'analyse.
  retrecir: z.number().int().min(-8).max(8).default(0),
  // Vidéo : secondes de plan entre deux contours calculés.
  pasAnalyse: z.number().min(0.1).max(2).default(0.34),
  // Mode fond-uni : couleur du fond à retirer. Absente : lue aux coins.
  couleurFond: couleurHex.optional(),
  // Part moyenne du cadre prise par le sujet, quand le calcul l'a dit.
  confianceMoyenne: z.number().min(0).max(1).optional(),
  // Nom du fichier source choisi par Maxime, pour s'y retrouver.
  sourceNom: z.string().max(200).optional(),
});
export type Detourage = z.infer<typeof schemaDetourage>;

// Étape 28 : ressorts et physique simple d'un élément libre.
//
// Le champ physique s'ajoute après les images clés et les expressions :
// la place posée par x et y, les images clés et les expressions reste le
// point d'arrivée, et la physique donne un décalage autour de cette place.
// Un groupe peut porter une physique, ses enfants bougent d'un bloc. Un
// enfant peut aussi porter la sienne dans son groupe ou sous son parent.
// Le calcul vit dans src/physique.ts, en formules directes sans état :
// même scène et même instant donnent la même image dans l'aperçu du
// téléphone, dans render_frame et dans l'export, et on peut sauter à
// n'importe quel instant du plan. Avant debut, l'élément attend à son
// point de départ : pour le cacher avant, pose une opacité 0 en image clé.
//
// Deux modes, choix techniques réglables, pas des règles du monde réel :
// - ressort : l'élément part du décalage departX et departY, en % du
//   cadre par rapport à sa place, et un ressort le ramène à sa place en
//   dépassant puis en se posant. raideur règle la vitesse du ressort,
//   amortissement règle les rebonds (petit : beaucoup de rebonds, 1 :
//   pose sans dépasser, plus de 1 : retour lent sans rebond), masse
//   ralentit le ressort à raideur égale. vitesseX et vitesseY lancent
//   l'élément au départ, en % du cadre par seconde. echelleDepart et
//   rotationDepart partent décalées et reviennent à la normale avec le
//   même ressort, parfait pour une carte qui arrive en grossissant.
// - chute : l'élément part hauteur % au-dessus de son sol et tombe sous
//   gravite, en % de hauteur du cadre par seconde carrée, puis rebondit
//   sur le sol. sol est le décalage vertical du point de pose par rapport
//   à sa place, 0 par défaut : pose l'élément là où il doit se poser.
//   rebond est la part de vitesse gardée à chaque impact, 0 pose sans
//   rebond, proche de 1 rebondit longtemps. departX, vitesseX et
//   vitesseY lancent l'élément de côté ou vers le haut. frottement retire
//   une part de la vitesse horizontale à chaque impact et fait glisser
//   l'élément jusqu'à l'arrêt une fois posé. ecrasement écrase l'élément
//   en hauteur au moment de l'impact, comme une balle molle, pour les
//   éléments en boîte. rotationVitesse tourne l'élément pendant la chute,
//   en degrés par seconde, et s'arrête quand il se pose.
//
// Physique et suivi de mouvement ensemble sont refusés : le suivi colle
// l'élément à un point de vidéo, la physique le déplace autour de sa
// place, les deux se contrediraient. Plafond technique pour le
// téléphone : 60 éléments avec physique dans une scène.
export const MODES_PHYSIQUE = ["ressort", "chute"] as const;
export type ModePhysique = (typeof MODES_PHYSIQUE)[number];

export const schemaPhysique = z.discriminatedUnion("mode", [
  z.strictObject({
    mode: z.literal("ressort"),
    // Délai avant le départ du ressort, en secondes depuis le début du plan.
    debut: moment.default(0),
    // Point de départ, décalage en % du cadre par rapport à la place.
    departX: z.number().min(-150).max(150).default(0),
    departY: z.number().min(-150).max(150).default(-30),
    // Raideur du ressort. Plus grand : retour plus rapide.
    raideur: z.number().min(5).max(600).default(120),
    // Amortissement : petit rebondit beaucoup, 1 se pose sans dépasser.
    amortissement: z.number().min(0.02).max(2).default(0.35),
    // Masse : plus lourde, le ressort bouge plus lentement.
    masse: z.number().min(0.1).max(10).default(1),
    // Vitesse de lancement, en % du cadre par seconde.
    vitesseX: z.number().min(-300).max(300).default(0),
    vitesseY: z.number().min(-300).max(300).default(0),
    // Taille au départ, 1 normale. Revient à 1 avec le ressort.
    echelleDepart: z.number().min(0.1).max(3).default(1),
    // Rotation au départ, en degrés. Revient à 0 avec le ressort.
    rotationDepart: z.number().min(-180).max(180).default(0),
  }),
  z.strictObject({
    mode: z.literal("chute"),
    // Délai avant la chute, en secondes depuis le début du plan.
    debut: moment.default(0),
    // Hauteur de départ au-dessus du sol, en % du cadre.
    hauteur: z.number().min(0).max(150).default(45),
    // Décalage horizontal de départ, en % du cadre.
    departX: z.number().min(-150).max(150).default(0),
    // Sol : décalage vertical du point de pose par rapport à la place.
    sol: z.number().min(-100).max(100).default(0),
    // Gravité, en % de hauteur du cadre par seconde carrée, vers le bas.
    gravite: z.number().min(10).max(600).default(220),
    // Part de vitesse verticale gardée à chaque impact, de 0 à 0,95.
    rebond: z.number().min(0).max(0.95).default(0.65),
    // Vitesse de lancement, en % du cadre par seconde. vitesseY positive
    // vers le bas, négative lance vers le haut.
    vitesseX: z.number().min(-200).max(200).default(0),
    vitesseY: z.number().min(-200).max(200).default(0),
    // Part de vitesse horizontale retirée à chaque impact, de 0 à 1.
    frottement: z.number().min(0).max(1).default(0.15),
    // Écrasement en hauteur à l'impact, de 0 à 0,6. Éléments en boîte.
    ecrasement: z.number().min(0).max(0.6).default(0.25),
    // Rotation pendant la chute, en degrés par seconde.
    rotationVitesse: z.number().min(-720).max(720).default(0),
  }),
]);
export type Physique = z.infer<typeof schemaPhysique>;

// Étape 29 : audio qui pilote l'animation d'un élément libre.
//
// Une piste audio est la suite des niveaux sonores d'une voix ou d'une
// musique, un niveau de 0 à 1 tous les pas secondes depuis le début du
// plan, plus decalage si le premier niveau ne tombe pas au début du plan.
// Elle est légère : à 0,05 s par niveau, une minute tient en 1200 nombres
// arrondis. Elle est gardée dans le projet, donc le même niveau pilote la
// même image dans l'aperçu du téléphone, dans render_frame et dans
// l'export, sans redécoder le son. L'analyse se fait gratuitement dans le
// navigateur du téléphone (Web Audio, comme l'étape 8) ou la piste arrive
// toute faite par l'IA. Le serveur ne décode pas le son.
//
// source dit d'où vient le niveau : calque pour un calque son du projet
// (voix off, musique, bruitage, calqueId et src gardés pour relancer
// l'analyse), video-fond pour le son de la vidéo de fond de la scène, ia
// pour des niveaux fournis par l'IA, manuelle pour des niveaux posés à la
// main. etat a-analyser : la source est désignée, les niveaux restent à
// calculer dans l'éditeur, section Audio qui pilote l'animation. etat
// prete : les niveaux sont là et pilotent déjà. debutSource et vitesse
// disent le passage source analysé, comme pour une vidéo de fond.
// Plafonds techniques pour le téléphone : 4 pistes par scène, 3600
// niveaux par piste, 60 éléments pilotés par scène.
export const SOURCES_AUDIO = ["calque", "video-fond", "ia", "manuelle"] as const;
export type SourceAudio = (typeof SOURCES_AUDIO)[number];

export const schemaPisteAudio = z.object({
  id: z.string().min(1).max(60),
  nom: z.string().max(60).default(""),
  source: z.enum(SOURCES_AUDIO).default("calque"),
  etat: z.enum(["a-analyser", "prete"]).default("prete"),
  // Calque son du projet qui porte la voix ou la musique, si source calque.
  calqueId: z.string().min(1).max(60).optional(),
  // Lien du fichier analysé, gardé pour relancer l'analyse dans l'éditeur
  // même si le calque a bougé. Absent pour des niveaux fournis par l'IA.
  src: lien.optional(),
  debutSource: moment.default(0),
  vitesse: z.number().min(0.25).max(4).default(1),
  // Moment du plan où tombe le premier niveau, en secondes. 0 par défaut,
  // positif si le son commence après le début du plan.
  decalage: z.number().min(-3600).max(3600).default(0),
  // Secondes de plan entre deux niveaux. 0,05 donne 20 niveaux par seconde.
  pas: z.number().min(0.02).max(0.5).default(0.05),
  // Niveaux sonores de 0 (silence) à 1 (le plus fort du passage analysé).
  niveaux: z.array(z.number().min(0).max(1)).max(3600).default([]),
});
export type PisteAudio = z.infer<typeof schemaPisteAudio>;

// Le pilotage d'un élément par une piste audio. Il s'ajoute après les
// images clés, les expressions et la physique, autour de la place posée.
// propriete dit ce que le niveau fait bouger :
// - echelle : la taille grandit avec le son, facteur 1 plus force fois le
//   niveau. Un cercle qui pulse sur la voix, un titre qui respire.
// - echelleY : la hauteur seule grandit, même facteur, pour une barre qui
//   suit la musique. Éléments en boîte seulement, comme la déformation,
//   et pas sur un parent suivi par d'autres éléments.
// - opacite : l'opacité suit le son, de 1 moins force dans le silence à 1
//   au plus fort, multipliée à l'opacité posée.
// - x et y : la position glisse de force % du cadre au plus fort, force
//   négative pour monter ou partir à gauche quand le son monte.
// force se règle donc selon la propriété : 0 à 2 pour echelle et
// echelleY, 0 à 1 pour opacite, -50 à 50 pour x et y, en % du cadre.
// seuil ignore les niveaux sous lui, bruit de fond compris, puis le reste
// est remis de 0 à 1. lissage, en secondes, adoucit le niveau autour de
// l'instant, 0 suit chaque attaque, 0,3 donne un mouvement doux. inverser
// retourne le niveau : le silence donne 1, le plus fort donne 0, pour un
// halo qui s'efface quand la voix parle. Un groupe peut être piloté, ses
// enfants bougent d'un bloc, sauf en echelleY. Plusieurs éléments peuvent
// partager la même piste, chacun avec sa propriété et sa force.
export const PROPRIETES_AUDIO = ["echelle", "echelleY", "opacite", "x", "y"] as const;
export type ProprieteAudio = (typeof PROPRIETES_AUDIO)[number];

export const schemaAudioPilote = z.strictObject({
  piste: z.string().min(1).max(60),
  propriete: z.enum(PROPRIETES_AUDIO).default("echelle"),
  force: z.number().min(-50).max(50).default(0.35),
  // Niveaux sous le seuil comptent pour du silence, de 0 à 0,95.
  seuil: z.number().min(0).max(0.95).default(0.08),
  // Lissage du niveau, en secondes autour de l'instant, de 0 à 1.
  lissage: z.number().min(0).max(1).default(0.12),
  inverser: z.boolean().default(false),
});
export type AudioPilote = z.infer<typeof schemaAudioPilote>;

// Étape 26 : vidéo de fond d'une scène libre. La vidéo joue derrière les
// éléments, plein cadre recadré comme un plan vidéo, et les éléments
// collés à une piste suivent un point de cette vidéo. debutSource et
// vitesse disent quel passage joue pendant le plan : le moment source
// vaut debutSource plus le moment du plan fois vitesse. recadrageX et
// recadrageY décalent le sujet comme le recadrage plein cadre d'un plan
// vidéo. Le son de la vidéo joue avec volume, 0 pour couper.
// Titre, auteur, licence et page d'origine peuvent être gardés comme
// pour un plan média de la banque libre.
export const schemaVideoFond = z.object({
  src: lien,
  debutSource: moment.default(0),
  vitesse: z.number().min(0.25).max(4).default(1),
  volume: z.number().min(0).max(2).default(1),
  recadrageX: z.number().min(-50).max(50).default(0),
  recadrageY: z.number().min(-50).max(50).default(0),
  nom: z.string().max(200).optional(),
  auteur: z.string().max(200).optional(),
  licence: z.string().max(60).optional(),
  pageSource: lien.optional(),
});
export type VideoFond = z.infer<typeof schemaVideoFond>;

export const schemaElementLibre = z.object({
  id: z.string().min(1).max(60),
  type: z.enum(TYPES_ELEMENT_LIBRE),
  x: z.number().min(-100).max(200).default(50),
  y: z.number().min(-100).max(200).default(50),
  x2: z.number().min(-100).max(200).optional(),
  y2: z.number().min(-100).max(200).optional(),
  largeur: z.number().min(0.5).max(200).default(40),
  hauteur: z.number().min(0.5).max(200).default(20),
  couleur: couleurHex.default("#efeeea"),
  // Texte de l'élément texte, ou légende libre pour les autres.
  texte: z.string().max(300).default(""),
  // Taille des lettres en px sur un cadre de 1080 de large.
  tailleTexte: z.number().min(12).max(400).default(64),
  gras: z.boolean().default(true),
  // Épaisseur du trait d'une ligne ou d'une flèche, en px sur 1080 de large.
  epaisseur: z.number().min(1).max(80).default(8),
  // Coins arrondis d'un rectangle, en px sur 1080 de large.
  rayon: z.number().min(0).max(300).default(0),
  // Lien https de l'élément image ou vidéo.
  src: lien.optional(),
  // Étape 27 : élément vidéo. debutSource et vitesse disent quel passage
  // joue pendant le plan, comme la vidéo de fond. volume 0 coupe le son.
  debutSource: moment.default(0),
  vitesse: z.number().min(0.25).max(4).default(1),
  volume: z.number().min(0).max(2).default(0),
  // Étape 27 : détourage du sujet, image ou vidéo seulement. Le contour
  // calculé vit dans masqueLibre, ce champ garde le mode et les réglages.
  detourage: schemaDetourage.optional(),
  // Étape 16 : points d'un tracé libre, en % du cadre, dans l'ordre du dessin.
  points: z.array(z.object({ x: z.number().min(-100).max(200), y: z.number().min(-100).max(200) })).max(200).default([]),
  // Étape 16 : le trait se dessine entre debut et debut plus duree, en secondes
  // depuis le début du plan. Absent : trait entier dès le départ.
  dessin: z.object({ debut: moment.default(0), duree: duree.default(1), courbe: z.enum(COURBES_NOMS).default("standard") }).optional(),
  // Étape 16 : masque de révélation. L'élément se dévoile depuis un bord.
  revelation: z.object({
    direction: z.enum(["gauche", "droite", "haut", "bas"]).default("gauche"),
    debut: moment.default(0), duree: duree.default(1), courbe: z.enum(COURBES_NOMS).default("standard"),
  }).optional(),
  // Étape 16 : texte qui arrive lettre par lettre ou mot par mot.
  texteMode: z.enum(["aucun", "lettre", "mot"]).default("aucun"),
  texteDebut: moment.default(0),
  // Temps entre deux lettres ou deux mots, en secondes. Choix technique.
  textePas: z.number().min(0.01).max(2).default(0.06),
  // Étape 16 : compteur libre, de « de » vers « a » entre debut et debut plus duree.
  compteur: z.object({
    de: z.number().default(0), a: z.number().default(100),
    debut: moment.default(0), duree: duree.default(2),
    decimales: z.number().int().min(0).max(4).default(0),
    prefixe: z.string().max(30).default(""), suffixe: z.string().max(30).default(""),
    courbe: z.enum(COURBES_NOMS).default("sortie"),
  }).optional(),
  // Ordre d'empilement : plus grand passe par-dessus.
  ordre: z.number().int().min(-100).max(100).default(0),
  // Étape 21 : profondeur pour la parallaxe de la caméra de scène.
  // 0 : plan normal, bouge comme la scène. 1 : premier plan, bouge plus
  // fort quand la caméra se déplace. -1 : fond, bouge moins. -2 : collé à
  // l'écran, la caméra ne le bouge pas (un titre fixe pendant un zoom).
  // Sans caméra, ou caméra au repos, la profondeur ne change rien à l'image.
  // La profondeur d'un groupe ou d'un parent s'ajoute à celle de l'enfant.
  profondeur: z.number().min(-2).max(2).default(0),
  // Étape 22 : réglages de l'émetteur, pour le type particules. Absent sur
  // un élément particules : préréglage poussière. Ignoré pour les autres types.
  particules: schemaParticules.optional(),
  // Étape 22 : lueur et ombre portée, pour tous les types sauf le groupe.
  lueur: schemaLueur.optional(),
  ombre: schemaOmbre.optional(),
  // Étape 23 : masque polygone animé, pour tous les types. Sur un groupe,
  // il découpe tous les enfants d'un bloc. Absent : pas de découpe.
  masqueLibre: schemaMasqueLibre.optional(),
  // Étape 23 : déformation simple, pour image, texte, compteur, rectangle
  // et cercle. Refusée sur les autres types par erreursSceneLibre.
  deformation: schemaDeformation.optional(),
  // Étape 24 : étalonnage de cet élément, ou transmis aux enfants d'un
  // groupe. Grain et vignettage y sont refusés, ils sont pour la scène.
  etalonnage: schemaEtalonnage.optional(),
  // Étape 24 : flou de mouvement de cet élément, ou transmis aux enfants
  // d'un groupe. Absent : celui de la scène, sinon pas de flou.
  flouMouvement: schemaFlouMouvement.optional(),
  // Étape 25 : expressions simples, liste fermée de règles sûres.
  // Absentes ou vides : l'élément bouge comme avant, schéma compatible.
  expressions: z.array(schemaExpression).max(8).default([]),
  // Étape 26 : collage à une piste de suivi de mouvement de la scène.
  // Seulement au niveau le plus haut et sans parent, car la piste est en
  // % du cadre. Absent : l'élément bouge comme avant.
  suivi: schemaSuiviElement.optional(),
  // Étape 28 : ressort ou chute autour de sa place. Absent : rien ne change.
  physique: schemaPhysique.optional(),
  // Étape 29 : le niveau sonore d'une piste audio pilote cet élément.
  // Absent : rien ne change.
  audioPilote: schemaAudioPilote.optional(),
  // Étape 31 : épaisseur 3D pour texte, compteur, rectangle, cercle et
  // forme-extrudee. Absent sur une forme-extrudee : extrusion par défaut.
  // Absent sur les autres types : dessin plat, comme avant.
  extrusion: schemaExtrusion.optional(),
  imagesCles: z.array(schemaImageCle).max(50).default([]),
  // Étape 20 : parentage. Id d'un autre élément du même niveau : cet élément
  // le suit. Son x et son y deviennent alors un décalage en % depuis le
  // centre du parent (0 et 0 : posé sur le parent), et le mouvement, la
  // rotation, l'échelle et l'opacité du parent s'ajoutent aux siens.
  // Absent : élément libre dans le cadre, comme avant.
  parent: z.string().min(1).max(60).optional(),
  // Étape 20 : précomposition. Un élément de type groupe contient des
  // enfants, animable d'un bloc avec ses propres images clés, pendant que
  // chaque enfant garde les siennes. Le x et le y d'un enfant sont un
  // décalage en % depuis le centre du groupe. Un groupe peut contenir un
  // groupe. Vide pour les autres types.
  get enfants() {
    return z.array(schemaElementLibre).max(60).default([]);
  },
});
export type ElementLibre = z.infer<typeof schemaElementLibre>;

// Étape 20 : contrôle du parentage et des groupes. Ids uniques dans toute la
// scène, parent présent au même niveau, aucun cycle (A suit B qui suit A),
// un groupe a au moins un enfant, les autres types n'en ont pas, et les
// groupes ne s'imbriquent pas sans fin.
const erreursSceneLibre = (elements: ElementLibre[]): string[] => {
  const erreurs: string[] = [];
  const ids = new Set<string>();
  let total = 0;
  // Étape 22 : plafond technique de particules dans toute la scène,
  // pour garder l'aperçu fluide sur téléphone.
  let totalParticules = 0;
  // Étape 24 : plafond technique d'éléments avec flou de mouvement.
  let totalFlous = 0;
  // Étape 25 : plafond technique d'expressions dans toute la scène.
  let totalExpressions = 0;
  // Étape 27 : plafond technique de sujets détourés dans la scène.
  let totalDetourages = 0;
  // Étape 28 : plafond technique d'éléments avec physique dans la scène.
  let totalPhysiques = 0;
  // Étape 29 : plafond technique d'éléments pilotés par l'audio.
  let totalPilotesAudio = 0;
  // Étape 31 : plafond technique d'éléments extrudés dans la scène.
  let totalExtrusions = 0;
  // Étape 29 : ids suivis comme parent par un autre élément, pour refuser
  // echelleY sur un parent, dont la hauteur étirée ne suivrait pas les
  // enfants posés autour de lui.
  const parentsSuivis = new Set<string>();
  const collecterParents = (niveau: ElementLibre[]) => {
    for (const e of niveau) {
      if (e.parent) parentsSuivis.add(e.parent);
      collecterParents(e.enfants);
    }
  };
  collecterParents(elements);
  const visiter = (niveau: ElementLibre[], profondeur: number) => {
    const parId = new Map(niveau.map((e) => [e.id, e]));
    // Étape 25 : dépendances du niveau, parentage et cibles d'expressions
    // ensemble. Un cycle rendrait le calcul impossible, une chaîne trop
    // longue le rendrait lent sur téléphone : les deux sont refusés.
    const dependances = (e: ElementLibre): string[] => [
      ...(e.parent && parId.has(e.parent) ? [e.parent] : []),
      ...e.expressions.flatMap((ex) =>
        "cible" in ex && parId.has(ex.cible) ? [ex.cible] : [],
      ),
    ];
    const profondeurChaine = (id: string, vus: Set<string>): number => {
      const e = parId.get(id);
      if (!e || vus.has(id)) return 0;
      const suite = new Set([...vus, id]);
      return 1 + Math.max(0, ...dependances(e).map((d) => profondeurChaine(d, suite)));
    };
    for (const e of niveau) {
      const vus = new Set<string>();
      const pile = [...dependances(e)];
      let cycle = false;
      while (pile.length) {
        const id = pile.pop()!;
        if (id === e.id) {
          cycle = true;
          break;
        }
        if (vus.has(id)) continue;
        vus.add(id);
        const autre = parId.get(id);
        if (autre) pile.push(...dependances(autre));
      }
      if (cycle)
        erreurs.push(
          `${e.id} : cycle entre parentage et expressions, un élément ne peut pas dépendre d'un élément qui dépend de lui`,
        );
      else if (profondeurChaine(e.id, new Set()) > 6)
        erreurs.push(`${e.id} : chaîne de dépendances trop longue, 6 maillons au plus`);
    }
    for (const e of niveau) {
      total++;
      if (ids.has(e.id)) erreurs.push(`id en double : ${e.id}`);
      ids.add(e.id);
      if (e.type === "groupe" && e.enfants.length === 0)
        erreurs.push(`groupe ${e.id} sans enfant : un groupe contient au moins un élément`);
      if (e.type === "particules")
        totalParticules += e.particules?.nombre ?? NOMBRE_PARTICULES_DEFAUT[e.particules?.effet ?? "poussiere"];
      if (e.type !== "groupe" && e.enfants.length > 0)
        erreurs.push(`${e.id} : seuls les groupes contiennent des enfants`);
      // Étape 23 : la déformation vaut pour les éléments en boîte. Sur un
      // groupe, déforme ses enfants ou déplace le groupe d'un bloc.
      if (e.deformation && !["texte", "compteur", "image", "video", "rectangle", "cercle", "forme-extrudee"].includes(e.type))
        erreurs.push(`${e.id} : déformation seulement pour texte, compteur, image, vidéo, rectangle, cercle et forme extrudée, pas pour ${e.type}`);
      if (
        e.deformation &&
        e.type !== "texte" &&
        e.type !== "compteur" &&
        (e.deformation.courbure !== 0 || e.deformation.imagesCles.some((cle) => cle.courbure !== 0))
      )
        erreurs.push(`${e.id} : courbure seulement pour un texte ou un compteur`);
      // Étape 24 : grain et vignettage sont des effets de cadre, scène seulement.
      if (
        e.etalonnage &&
        (e.etalonnage.grain > 0 ||
          e.etalonnage.vignettage > 0 ||
          e.etalonnage.imagesCles.some((cle) => cle.grain > 0 || cle.vignettage > 0))
      )
        erreurs.push(`${e.id} : grain et vignettage seulement dans l'étalonnage de la scène, pas sur un élément`);
      if (e.flouMouvement && e.type !== "groupe") totalFlous++;
      // Étape 25 : expressions, cibles, doublons et bornes par propriété.
      totalExpressions += e.expressions.length;
      const reglesVues = new Set<string>();
      for (const ex of e.expressions) {
        const cle =
          ex.regle === "osciller" || ex.regle === "progression"
            ? `${ex.regle}:${ex.propriete}`
            : ex.regle;
        if (reglesVues.has(cle))
          erreurs.push(
            ex.regle === "osciller" || ex.regle === "progression"
              ? `${e.id} : deux expressions ${ex.regle} sur ${ex.propriete}, une seule par propriété`
              : `${e.id} : deux expressions ${ex.regle}, une seule par élément`,
          );
        reglesVues.add(cle);
        if ("cible" in ex) {
          if (ex.cible === e.id)
            erreurs.push(`${e.id} : expression ${ex.regle} sur soi-même refusée`);
          else if (!parId.has(ex.cible))
            erreurs.push(`${e.id} : cible introuvable au même niveau pour ${ex.regle} : ${ex.cible}`);
          else if (ex.regle === "decalage-cles" && parId.get(ex.cible)!.imagesCles.length === 0)
            erreurs.push(`${e.id} : decalage-cles vise ${ex.cible}, qui n'a aucune image clé à copier`);
        }
        if (ex.regle === "boucle" && e.imagesCles.length === 0)
          erreurs.push(`${e.id} : boucle sans image clé à rejouer`);
        if (ex.regle === "compteur-progression" && (e.type !== "compteur" || !e.compteur))
          erreurs.push(`${e.id} : compteur-progression seulement sur un élément compteur avec son réglage compteur`);
        if (ex.regle === "osciller") {
          const max =
            ex.propriete === "x" || ex.propriete === "y"
              ? 50
              : ex.propriete === "rotation"
                ? 180
                : 1;
          if (ex.amplitude > max)
            erreurs.push(`${e.id} : amplitude osciller sur ${ex.propriete} trop grande, ${max} au plus`);
        }
        if (ex.regle === "progression") {
          const bornes: Record<string, [number, number]> = {
            opacite: [0, 1],
            echelle: [0, 4],
            rotation: [-360, 360],
            x: [-100, 100],
            y: [-100, 100],
          };
          const [bas, haut] = bornes[ex.propriete];
          if (ex.de < bas || ex.de > haut || ex.a < bas || ex.a > haut)
            erreurs.push(
              `${e.id} : progression sur ${ex.propriete}, de et a entre ${bas} et ${haut}`,
            );
        }
      }
      if (profondeur > 5) erreurs.push(`${e.id} : groupes imbriqués trop profondément (5 niveaux au plus)`);
      // Étape 26 : la piste est en % du cadre, le collage vaut donc au
      // niveau le plus haut, sans parent ni groupe contenant.
      if (e.suivi && profondeur > 1)
        erreurs.push(`${e.id} : suivi de mouvement seulement au niveau le plus haut, pas dans un groupe`);
      // Étape 27 : le détourage vaut pour une image ou une vidéo avec
      // un lien source. Prêt veut dire contour présent dans masqueLibre.
      if (e.detourage) {
        totalDetourages++;
        if (e.type !== "image" && e.type !== "video")
          erreurs.push(`${e.id} : détourage seulement pour une image ou une vidéo, pas pour ${e.type}`);
        if (!e.src)
          erreurs.push(`${e.id} : détourage sans lien source, donne src de l'image ou de la vidéo`);
        if (e.detourage.etat === "prete" && !e.masqueLibre)
          erreurs.push(`${e.id} : détourage dit prêt sans contour, pose masqueLibre ou repasse en a-detourer`);
        if (e.detourage.mode === "masque-anime" && e.detourage.etat === "prete" && !(e.masqueLibre?.imagesCles.length))
          erreurs.push(`${e.id} : masque animé prêt sans image clé de contour, anime masqueLibre.imagesCles`);
      }
      // Étape 31 : extrusion réservée aux éléments en boîte qui ont une
      // face, et pas de courbure en arc par-dessus les couches du texte.
      if (e.extrusion || e.type === "forme-extrudee") {
        totalExtrusions++;
        if (!["texte", "compteur", "rectangle", "cercle", "forme-extrudee"].includes(e.type))
          erreurs.push(
            `${e.id} : extrusion seulement pour texte, compteur, rectangle, cercle et forme extrudée, pas pour ${e.type}`,
          );
        if (
          e.deformation &&
          (e.deformation.courbure !== 0 || e.deformation.imagesCles.some((cle) => cle.courbure !== 0))
        )
          erreurs.push(
            `${e.id} : courbure en arc et extrusion ensemble refusées, choisis l'une des deux`,
          );
        if (e.revelation)
          erreurs.push(
            `${e.id} : révélation par bord et extrusion ensemble refusées, anime plutôt l'opacité ou l'épaisseur`,
          );
        if ((e.type === "texte" || e.type === "compteur") && e.texte.split("\n").length > 4)
          erreurs.push(
            `${e.id} : texte extrudé sur 4 lignes au plus, un titre court se lit mieux en 3D`,
          );
      }
      if (e.physique) {
        totalPhysiques++;
        if (e.suivi)
          erreurs.push(`${e.id} : physique et suivi de mouvement ensemble refusés, choisis l'un des deux`);
      }
      // Étape 29 : pilotage audio, force selon la propriété et hauteur
      // seule réservée aux éléments en boîte, comme la déformation.
      if (e.audioPilote) {
        totalPilotesAudio++;
        const pilote = e.audioPilote;
        const bornesForce: Record<string, [number, number, string]> = {
          echelle: [0, 2, "0 à 2"],
          echelleY: [0, 2, "0 à 2"],
          opacite: [0, 1, "0 à 1"],
          x: [-50, 50, "-50 à 50, en % du cadre"],
          y: [-50, 50, "-50 à 50, en % du cadre"],
        };
        const [bas, haut, dit] = bornesForce[pilote.propriete];
        if (pilote.force < bas || pilote.force > haut)
          erreurs.push(
            `${e.id} : force audio sur ${pilote.propriete} hors bornes, ${dit}, reçu ${pilote.force}`,
          );
        if (
          pilote.propriete === "echelleY" &&
          !["texte", "compteur", "image", "video", "rectangle", "cercle"].includes(e.type)
        )
          erreurs.push(
            `${e.id} : audio sur la hauteur seulement pour texte, compteur, image, vidéo, rectangle, cercle et forme extrudée, pas pour ${e.type}, choisis echelle pour un groupe`,
          );
        if (pilote.propriete === "echelleY" && parentsSuivis.has(e.id))
          erreurs.push(
            `${e.id} : audio sur la hauteur refusé sur un parent suivi par d'autres éléments, choisis echelle ou pilote chaque enfant`,
          );
      }
      if (e.suivi && e.parent)
        erreurs.push(`${e.id} : suivi de mouvement et parent en même temps refusés, choisis l'un des deux`);
      if (e.parent) {
        if (e.parent === e.id) erreurs.push(`${e.id} : un élément ne peut pas être son propre parent`);
        else if (!parId.has(e.parent))
          erreurs.push(`${e.id} : parent introuvable au même niveau : ${e.parent}`);
        else {
          const vus = new Set<string>([e.id]);
          let courant: ElementLibre | undefined = parId.get(e.parent);
          while (courant?.parent) {
            if (vus.has(courant.parent)) {
              erreurs.push(`${e.id} : cycle de parentage, un élément ne peut pas suivre un élément qui le suit`);
              break;
            }
            vus.add(courant.id);
            courant = parId.get(courant.parent);
          }
        }
      }
      if (e.enfants.length) visiter(e.enfants, profondeur + 1);
    }
  };
  visiter(elements, 1);
  if (total > 300) erreurs.push(`scène trop grande : ${total} éléments, 300 au plus`);
  if (totalFlous > 60)
    erreurs.push(`trop d'éléments avec flou de mouvement : ${totalFlous} dans la scène, 60 au plus (plafond technique pour le téléphone)`);
  if (totalExpressions > 120)
    erreurs.push(`trop d'expressions : ${totalExpressions} dans la scène, 120 au plus (plafond technique pour le téléphone)`);
  if (totalPhysiques > 60)
    erreurs.push(`trop d'éléments avec physique : ${totalPhysiques} dans la scène, 60 au plus (plafond technique pour le téléphone)`);
  if (totalPilotesAudio > 60)
    erreurs.push(`trop d'éléments pilotés par l'audio : ${totalPilotesAudio} dans la scène, 60 au plus (plafond technique pour le téléphone)`);
  if (totalExtrusions > 40)
    erreurs.push(`trop d'éléments extrudés : ${totalExtrusions} dans la scène, 40 au plus (plafond technique pour le téléphone)`);
  if (totalDetourages > 4)
    erreurs.push(`trop de sujets détourés : ${totalDetourages} dans la scène, 4 au plus (plafond technique pour le téléphone)`);
  if (totalParticules > 600)
    erreurs.push(`trop de particules : ${totalParticules} dans la scène, 600 au plus (plafond technique pour le téléphone)`);
  return erreurs;
};

// Étape 21 : caméra de scène. Elle filme toute la scène libre : zoom,
// déplacement et rotation, avec ses propres images clés, pendant que chaque
// élément garde les siennes. x et y : décalage du centre visé en % du cadre
// (0 et 0 : centre du cadre, x positif vise vers la droite, la scène glisse
// donc vers la gauche). zoom : 1 est la vue normale, 2 zoome deux fois.
// rotation : la caméra tourne, la scène tourne en sens inverse à l'écran.
export const schemaImageCleCamera = z.object({
  t: z.number().min(0).max(60 * 60),
  x: z.number().min(-200).max(200).default(0),
  y: z.number().min(-200).max(200).default(0),
  zoom: z.number().min(0.2).max(8).default(1),
  rotation: z.number().min(-3600).max(3600).default(0),
  // Courbe utilisée pour arriver à cette image clé.
  courbe: z.enum(COURBES_NOMS).default("standard"),
});
export type ImageCleCamera = z.infer<typeof schemaImageCleCamera>;

export const schemaCameraScene = z.object({
  imagesCles: z.array(schemaImageCleCamera).max(50).default([]),
});
export type CameraScene = z.infer<typeof schemaCameraScene>;

export const schemaContenuSceneLibre = z
  .object({
    type: z.literal("scene-libre"),
    // Fond du plan : une des trois couleurs du projet.
    fond: z.enum(FONDS_3D).default("sombre"),
    elements: z.array(schemaElementLibre).min(1).max(120),
    // Étape 21 : caméra de scène. Absente : vue fixe, comme avant.
    camera: schemaCameraScene.optional(),
    // Étape 24 : étalonnage de toute la scène, grain et vignettage compris.
    // Absent : image neutre, comme avant.
    etalonnage: schemaEtalonnage.optional(),
    // Étape 24 : flou de mouvement par défaut de tous les éléments.
    // Un élément avec son propre flouMouvement garde le sien.
    flouMouvement: schemaFlouMouvement.optional(),
    // Étape 26 : vidéo de fond derrière les éléments. Absente : fond de
    // couleur, comme avant.
    videoFond: schemaVideoFond.optional(),
    // Étape 26 : pistes de suivi de mouvement, réutilisables par
    // plusieurs éléments collés par leur champ suivi.
    pistesSuivi: z.array(schemaPisteSuivi).max(8).default([]),
    // Étape 29 : pistes de niveaux sonores, réutilisables par plusieurs
    // éléments pilotés par leur champ audioPilote.
    pistesAudio: z.array(schemaPisteAudio).max(4).default([]),
  })
  .superRefine((contenu, ctx) => {
    for (const message of erreursSceneLibre(contenu.elements))
      ctx.addIssue({ code: "custom", path: ["elements"], message });
    // Étape 24 : le flou de scène s'applique à chaque élément dessiné,
    // même plafond technique de 60 que le flou par élément.
    if (contenu.flouMouvement) {
      const compterDessines = (niveau: ElementLibre[]): number =>
        niveau.reduce(
          (total, e) => total + (e.type === "groupe" ? compterDessines(e.enfants) : 1),
          0,
        );
      const dessines = compterDessines(contenu.elements);
      if (dessines > 60)
        ctx.addIssue({
          code: "custom",
          path: ["flouMouvement"],
          message: `flou de mouvement de scène sur ${dessines} éléments, 60 au plus (plafond technique pour le téléphone) : pose le flou sur les seuls éléments rapides`,
        });
    }
    // Étape 26 : pistes de suivi. Ids uniques, points dans l'ordre du
    // temps sans doublon de moment, collages vers une piste existante.
    // Caméra et vidéo de fond ensemble sont refusées : la caméra déplace
    // les éléments, pas la vidéo, un élément collé quitterait son point.
    if (contenu.videoFond && contenu.camera && contenu.camera.imagesCles.length)
      ctx.addIssue({
        code: "custom",
        path: ["camera"],
        message: "caméra de scène et vidéo de fond ensemble refusées : la caméra déplace les éléments, pas la vidéo, le suivi quitterait son point. Retire la caméra ou la vidéo de fond",
      });
    const idsPistes = new Set<string>();
    for (const piste of contenu.pistesSuivi) {
      if (idsPistes.has(piste.id))
        ctx.addIssue({ code: "custom", path: ["pistesSuivi"], message: `piste de suivi en double : ${piste.id}` });
      idsPistes.add(piste.id);
      for (let i = 1; i < piste.points.length; i++) {
        if (piste.points[i].t <= piste.points[i - 1].t) {
          ctx.addIssue({
            code: "custom",
            path: ["pistesSuivi"],
            message: `piste ${piste.id} : points dans l'ordre du temps, un seul point par moment`,
          });
          break;
        }
      }
      if (piste.etat === "a-analyser" && !contenu.videoFond)
        ctx.addIssue({
          code: "custom",
          path: ["pistesSuivi"],
          message: `piste ${piste.id} à analyser sans vidéo de fond : pose videoFond, l'analyse se lance dans l'éditeur`,
        });
    }
    // Étape 29 : pistes audio. Ids uniques, piste prête avec des niveaux,
    // piste à analyser avec une source à décoder dans l'éditeur, pilotages
    // vers une piste existante.
    const idsPistesAudio = new Set<string>();
    for (const piste of contenu.pistesAudio) {
      if (idsPistesAudio.has(piste.id))
        ctx.addIssue({ code: "custom", path: ["pistesAudio"], message: `piste audio en double : ${piste.id}` });
      idsPistesAudio.add(piste.id);
      if (piste.etat === "prete" && piste.niveaux.length === 0)
        ctx.addIssue({
          code: "custom",
          path: ["pistesAudio"],
          message: `piste audio ${piste.id} dite prête sans niveau : donne niveaux, ou repasse en a-analyser avec sa source`,
        });
      if (piste.etat === "a-analyser" && !piste.src && !piste.calqueId && piste.source !== "video-fond")
        ctx.addIssue({
          code: "custom",
          path: ["pistesAudio"],
          message: `piste audio ${piste.id} à analyser sans source : donne calqueId ou src du son, ou source video-fond, l'analyse se lance dans l'éditeur`,
        });
      if (piste.etat === "a-analyser" && piste.source === "video-fond" && !contenu.videoFond)
        ctx.addIssue({
          code: "custom",
          path: ["pistesAudio"],
          message: `piste audio ${piste.id} à analyser sur la vidéo de fond, mais la scène n'a pas de vidéo de fond : pose videoFond ou choisis un calque son`,
        });
    }
    const verifierPilotages = (niveau: ElementLibre[]) => {
      for (const e of niveau) {
        if (e.audioPilote && !idsPistesAudio.has(e.audioPilote.piste))
          ctx.addIssue({
            code: "custom",
            path: ["elements"],
            message: `${e.id} : piste audio introuvable : ${e.audioPilote.piste}`,
          });
        verifierPilotages(e.enfants);
      }
    };
    verifierPilotages(contenu.elements);
    const verifierCollages = (niveau: ElementLibre[]) => {
      for (const e of niveau) {
        if (e.suivi && !idsPistes.has(e.suivi.piste))
          ctx.addIssue({
            code: "custom",
            path: ["elements"],
            message: `${e.id} : piste de suivi introuvable : ${e.suivi.piste}`,
          });
        verifierCollages(e.enfants);
      }
    };
    verifierCollages(contenu.elements);
  });
export type ContenuSceneLibre = z.infer<typeof schemaContenuSceneLibre>;

export const TRANSITIONS = ["coupe", "fondu", "glisse-gauche", "glisse-droite", "glisse-haut", "glisse-bas", "zoom", "flash", "libre"] as const;

// Étape 30 : transition libre entre deux plans. Elle vit sur le plan qui
// entre, comme les autres transitions, et elle compose le passage avec les
// mêmes briques que les scènes libres, au lieu d'une liste fermée.
// Tous les moments sont en secondes depuis le début de la transition, donc
// entre 0 et la durée de la transition. Le plan qui entre commence cette
// durée avant la fin du plan d'avant et passe par-dessus, la durée totale
// du montage ne change pas, et le chevauchement est borné par la durée des
// deux plans voisins dans le rendu.
//
// - entree : images clés du plan qui entre, x et y en % du cadre, échelle,
//   rotation, opacité. La dernière image clé, à la fin de la transition,
//   doit être neutre (0, 0, 1, 0, 1) pour que le plan continue sans saut.
// - sortie : images clés du plan qui sort, pendant le même passage. La
//   première, au début, doit être neutre. La dernière est libre, le plan
//   part ensuite. Zoom dans une photo vers la suivante : sortie échelle
//   qui grandit, entree échelle qui revient de plus grand à 1.
// - masqueEntree et masqueSortie : polygone animé point par point, points
//   en % du cadre ici (0 et 0 en haut à gauche, 100 et 100 en bas à
//   droite, au-delà accepté), inverser et bord doux comme le masque libre
//   de l'étape 23. Un cercle ou une forme qui s'ouvre révèle le plan qui
//   entre, une déchirure simple est un polygone dentelé qui traverse.
// - elements : éléments libres posés par-dessus les deux plans pendant la
//   transition seulement, texte, flèche, tracé, formes, image, groupe,
//   particules, avec leurs images clés, masques, expressions, physique et
//   caméra de transition. Une flèche ou un texte mène le regard pendant le
//   passage. Pas de suivi de mouvement ni de pilotage audio ici, ils
//   demandent les pistes d'une scène libre, et pas de détourage à calculer,
//   seul un contour déjà prêt passe.
// Sans entree ni masqueEntree, le plan qui entre couvre tout dès le début
// du passage : pose un masque ou une opacité d'entrée pour révéler en
// douceur. Les anciennes transitions restent valides telles quelles.
const neutreTransition = (cle: ImageCle) =>
  cle.x === 0 && cle.y === 0 && cle.echelle === 1 && cle.rotation === 0 && cle.opacite === 1;

export const schemaTransitionLibre = z
  .object({
    // Nom libre de la composition, pour s'y retrouver dans l'éditeur.
    nom: z.string().max(60).default(""),
    entree: z.array(schemaImageCle).max(50).default([]),
    sortie: z.array(schemaImageCle).max(50).default([]),
    masqueEntree: schemaMasqueLibre.optional(),
    masqueSortie: schemaMasqueLibre.optional(),
    elements: z.array(schemaElementLibre).max(60).default([]),
    // Caméra qui filme les éléments de la transition, comme en scène libre.
    camera: schemaCameraScene.optional(),
  })
  .superRefine((libre, ctx) => {
    for (const message of erreursSceneLibre(libre.elements))
      ctx.addIssue({ code: "custom", path: ["elements"], message });
    const visiter = (niveau: ElementLibre[]) => {
      for (const e of niveau) {
        if (e.suivi)
          ctx.addIssue({
            code: "custom",
            path: ["elements"],
            message: `${e.id} : suivi de mouvement refusé dans une transition, il demande la vidéo de fond d'une scène libre`,
          });
        if (e.audioPilote)
          ctx.addIssue({
            code: "custom",
            path: ["elements"],
            message: `${e.id} : pilotage audio refusé dans une transition, il demande les pistes audio d'une scène libre`,
          });
        if (e.detourage && e.detourage.etat === "a-detourer")
          ctx.addIssue({
            code: "custom",
            path: ["elements"],
            message: `${e.id} : détourage à calculer refusé dans une transition, pose un contour déjà prêt dans masqueLibre`,
          });
        visiter(e.enfants);
      }
    };
    visiter(libre.elements);
  });
export type TransitionLibre = z.infer<typeof schemaTransitionLibre>;

// La transition d'entrée d'un plan. duree en secondes, 4 au plus pour une
// transition libre composée, les anciennes restent réglées sous 2 s dans
// l'éditeur. libre présent veut dire type libre, et type libre demande sa
// composition, pour ne jamais ignorer un réglage en silence.
export const schemaTransition = z
  .object({
    type: z.enum(TRANSITIONS).default("coupe"),
    duree: z.number().min(0).max(4).default(0.4),
    libre: schemaTransitionLibre.optional(),
  })
  .superRefine((transition, ctx) => {
    if (transition.type === "libre" && !transition.libre)
      ctx.addIssue({
        code: "custom",
        path: ["libre"],
        message: "transition libre sans composition : donne libre avec entree, sortie, masqueEntree, masqueSortie ou elements, ou choisis une composition prête",
      });
    if (transition.type !== "libre" && transition.libre)
      ctx.addIssue({
        code: "custom",
        path: ["type"],
        message: "composition libre présente mais type différent de libre : mets type libre, ou retire libre",
      });
    const libre = transition.libre;
    if (!libre) return;
    if (transition.duree <= 0)
      ctx.addIssue({
        code: "custom",
        path: ["duree"],
        message: "transition libre de durée zéro : donne une durée entre 0,1 et 4 secondes",
      });
    const dansDuree = (t: number, chemin: (string | number)[], quoi: string) => {
      if (t > transition.duree + 0.001)
        ctx.addIssue({
          code: "custom",
          path: chemin,
          message: `${quoi} à ${t} s, après la fin de la transition de ${transition.duree} s : les moments comptent depuis le début de la transition`,
        });
    };
    libre.entree.forEach((cle, i) => dansDuree(cle.t, ["libre", "entree", i, "t"], "image clé d'entrée"));
    libre.sortie.forEach((cle, i) => dansDuree(cle.t, ["libre", "sortie", i, "t"], "image clé de sortie"));
    libre.masqueEntree?.imagesCles.forEach((cle, i) =>
      dansDuree(cle.t, ["libre", "masqueEntree", "imagesCles", i, "t"], "forme du masque d'entrée"),
    );
    libre.masqueSortie?.imagesCles.forEach((cle, i) =>
      dansDuree(cle.t, ["libre", "masqueSortie", "imagesCles", i, "t"], "forme du masque de sortie"),
    );
    libre.camera?.imagesCles.forEach((cle, i) =>
      dansDuree(cle.t, ["libre", "camera", "imagesCles", i, "t"], "image clé de caméra"),
    );
    const entreeTriee = [...libre.entree].sort((a, b) => a.t - b.t);
    const derniereEntree = entreeTriee[entreeTriee.length - 1];
    if (derniereEntree && (Math.abs(derniereEntree.t - transition.duree) > 0.001 || !neutreTransition(derniereEntree)))
      ctx.addIssue({
        code: "custom",
        path: ["libre", "entree"],
        message: `la dernière image clé d'entrée doit tomber à la fin de la transition (${transition.duree} s) et être neutre, x 0, y 0, echelle 1, rotation 0, opacite 1, pour que le plan continue sans saut`,
      });
    const sortieTriee = [...libre.sortie].sort((a, b) => a.t - b.t);
    const premiereSortie = sortieTriee[0];
    if (premiereSortie && (premiereSortie.t > 0.001 || !neutreTransition(premiereSortie)))
      ctx.addIssue({
        code: "custom",
        path: ["libre", "sortie"],
        message: "la première image clé de sortie doit tomber au début de la transition (0 s) et être neutre, x 0, y 0, echelle 1, rotation 0, opacite 1, pour que le plan d'avant ne saute pas",
      });
  });
export type Transition = z.infer<typeof schemaTransition>;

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

// Étape 12 : effets avancés, valables pour tous les types de plans sauf le fond
// vert, pensé pour les plans vidéo et image. Le calcul des filtres est dans
// src/effetsAvances.ts (fonctions pures, testées par scripts/test-effets-avances.mjs).

// LUT : préréglages de couleur nommés, appliqués en filtres dans le rendu.
// Ce ne sont pas des fichiers .cube : ce sont des recettes de filtres gratuites,
// sans WebGL, qui marchent dans l'aperçu du téléphone comme dans le rendu.
export const LUTS = [
  "cinema-chaud",
  "cinema-froid",
  "vintage",
  "noir-profond",
  "vif",
  "pastel",
  "coucher-soleil",
  "nuit-bleue",
] as const;
export type NomLut = (typeof LUTS)[number];

// Masque : seule la forme choisie reste visible, le reste devient transparent
// et laisse voir la couleur sombre du projet (ou le plan d'avant pendant une
// transition). x et y : centre de la forme, en % du cadre. largeur et hauteur :
// taille de la forme, en % du cadre. douceur : bord fondu, en points de %.
// inverser : c'est la forme qui devient transparente, le reste reste visible.
// La bande traverse tout le cadre en largeur, sa hauteur se règle.
export const FORMES_MASQUE = ["rectangle", "cercle", "bande"] as const;
export type FormeMasque = (typeof FORMES_MASQUE)[number];

export const schemaMasque = z.object({
  forme: z.enum(FORMES_MASQUE).default("cercle"),
  x: z.number().min(0).max(100).default(50),
  y: z.number().min(0).max(100).default(50),
  largeur: z.number().min(5).max(100).default(70),
  hauteur: z.number().min(5).max(100).default(70),
  douceur: z.number().min(0).max(30).default(10),
  inverser: z.boolean().default(false),
});
export type Masque = z.infer<typeof schemaMasque>;

// Fond vert (chroma key) : la couleur clé devient transparente dans le rendu.
// tolerance : plus elle est grande, plus de couleurs proches de la clé partent.
// douceur : largeur du bord fondu entre le sujet et le fond retiré.
// fond : couleur de remplacement posée derrière le sujet. Absent : on voit la
// couleur sombre du projet, ou le plan d'avant pendant une transition.
export const schemaFondVert = z.object({
  couleur: couleurHex.default("#00b140"),
  tolerance: z.number().min(0).max(0.9).default(0.25),
  douceur: z.number().min(0.01).max(1).default(0.15),
  fond: couleurHex.optional(),
});
export type FondVert = z.infer<typeof schemaFondVert>;

export const schemaPlan = z.object({
  id: z.string().min(1),
  duree,
  contenu: z.discriminatedUnion("type", [contenuAnimation, contenuVideo, contenuImage, schemaContenu3D, schemaContenuSceneLibre]),
  // Mouvement du plan entier dans le temps. Vide : pas de mouvement.
  imagesCles: z.array(schemaImageCle).max(50).default([]),
  // Transition d'entrée : le plan arrive par-dessus la fin du plan d'avant.
  // Étape 30 : type libre porte sa composition dans le champ libre.
  transition: schemaTransition.default({ type: "coupe", duree: 0.4 }),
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
  // Étape 12 : préréglage de couleur nommé. Absent : pas de LUT.
  lut: z.enum(LUTS).optional(),
  // Étape 12 : masque de forme simple. Absent : tout le plan est visible.
  masque: schemaMasque.optional(),
  // Étape 12 : fond vert retiré dans le rendu. Absent : pas de retrait.
  fondVert: schemaFondVert.optional(),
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
  // Banque de sons gratuite (src/banqueSons.ts) : d'où vient le son, gardé
  // avec le projet pour revérifier la licence. Absents pour un son importé.
  nom: z.string().max(200).optional(),
  auteur: z.string().max(200).optional(),
  licence: z.string().max(60).optional(),
  pageSource: lien.optional(),
  // Voix off AI33PRO / OpenSpeaker (src/voixOff.ts) : le texte dit et la voix
  // utilisée, gardés avec le projet pour refaire ou corriger la voix off.
  // La cle API n'est jamais dans le projet.
  origine: z.enum(["banque", "voix-off"]).optional(),
  voix: z.string().max(200).optional(),
  texteVoix: z.string().max(20000).optional(),
});
export type CalqueSon = z.infer<typeof calqueSon>;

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
