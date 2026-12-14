// Fiches de styles par niche et sous-niche (étape 4, première série ; étape 9, deuxième série YouTube).
//
// Comme dans Calque : chaque niche a 2 ou 3 styles artistiques. L'IA (ou toi) en choisit un
// et le garde jusqu'au bout ; le contrôle avant export vérifie ce que le style chiffre.
//
// Règle de Max : aucun chiffre inventé. Un chiffre de rythme n'est rempli que s'il vient
// d'une source (une vidéo de référence mesurée ou ce qu'un monteur a écrit). Sinon il vaut null
// et le style ne le contrôle pas. Les couleurs, polices et ambiances sont des choix de
// direction artistique, pas des faits : elles ne citent pas de source.
//
// Import de type seulement : ce fichier est aussi lu directement par Node (scripts/verifier.mjs).
import type { NomAnimation, Projet } from "./projet";

export type Source = { nom: string; lien: string };

export type Style = {
  id: string;
  nom: string;
  /** Le sujet, le public et le ton qui vont avec. */
  quand: string;
  palette: { accent: string; clair: string; sombre: string };
  polices: { titre: string; texte: string };
  /** Traitement de l'image : grain, noir et blanc, couleurs saturées, illustration. */
  image: string;
  rythme: {
    /** Durée moyenne visée d'un plan, en secondes : [min, max]. null si aucune source. */
    planMoyen: [number, number] | null;
    /** Durée maximale d'un plan sans changement, en secondes. null si aucune source. */
    planMax: number | null;
    /** Durée totale visée, en secondes : [min, max]. null si aucune source. */
    duree: [number, number] | null;
    note: string;
  };
  mouvement: {
    courbe: "entree" | "sortie" | "standard";
    /** Animations de la bibliothèque permises avec ce style. */
    animations: NomAnimation[];
    transitions: string;
  };
  son: string;
  sousTitres: { position: "bas" | "centre"; motsMax: number | null; note: string };
  eviter: string[];
  sources: Source[];
};

export type FicheNiche = {
  id: string;
  nom: string;
  sousNiches: { id: string; nom: string; style: string }[];
  styles: Style[];
};

const TOUTES: NomAnimation[] = [
  "accroche", "carte-phrase", "fiche-chiffre", "grille", "barre-vote",
  "logo-clignote", "equation", "coupes-rapides", "chute", "fin",
];
const SOBRES: NomAnimation[] = ["accroche", "carte-phrase", "fiche-chiffre", "chute", "fin"];

const REF_DECRYPTAGE: Source = { nom: "Vidéo de référence envoyée par Max (compte kelvin.bonneau), mesurée le 14 déc. 2026", lien: "https://www.instagram.com/kelvin.bonneau/" };
const KULGEMEYER: Source = { nom: "Kulgemeyer et Wittwer, vidéos d'explication en physique, 2022", lien: "https://pmc.ncbi.nlm.nih.gov/articles/PMC8932681/" };
const MKBHD: Source = { nom: "Marques Brownlee, entretien Stratechery 2024", lien: "https://stratechery.com/2024/an-interview-with-marques-brownlee-mkbhd-about-being-a-youtube-star/" };
const ZENK: Source = { nom: "Mariah Zenk, monteuse de MKBHD (Tubefilter)", lien: "https://www.tubefilter.com/?p=194324" };
const TASTY: Source = { nom: "Productrices de Tasty, CNBC 2017", lien: "https://www.cnbc.com/2017/07/27/why-buzzfeeds-tasty-food-videos-are-so-addictive.html" };
const NEISTAT: Source = { nom: "Casey Neistat, entretien PremiumBeat", lien: "https://www.premiumbeat.com/blog/casey-neistat-creative-video-content/" };
const NEEBS: Source = { nom: "Montage de Neebs Gaming (Creator Handbook)", lien: "https://www.creatorhandbook.net/how-neebs-gaming-edits-videos-to-make-them-funnier-and-how-you-can-too/" };
const MORGAN: Source = { nom: "Sydney Morgan, blog officiel YouTube, 2023", lien: "https://blog.youtube/creator-and-artist-stories/how-sydney-morgan-creates-the-smoothest-makeup-transformations" };
const TAB_FORTNITE: Source = { nom: "Kevin Tabares, monteur YouTube, guide de montage Fortnite", lien: "https://umbrellacreators.com/blog/how-to-edit-fortnite-videos" };
const TAB_DEFI: Source = { nom: "Kevin Tabares, monteur YouTube, guide des vidéos défi en vrai", lien: "https://umbrellacreators.com/blog/how-to-edit-irl-challenge-videos" };
const TAB_SKETCH: Source = { nom: "Kevin Tabares, monteur YouTube, guide des sketchs comiques", lien: "https://umbrellacreators.com/blog/how-to-edit-comedy-skit-videos" };
const TAB_REACTION: Source = { nom: "Kevin Tabares, monteur YouTube, guide des vidéos de réaction", lien: "https://umbrellacreators.com/blog/how-to-edit-reaction-videos" };
const TAB_CLASSEMENT: Source = { nom: "Kevin Tabares, monteur YouTube, guide des classements et tops", lien: "https://umbrellacreators.com/blog/how-to-edit-tier-list-and-top-10-videos" };
const MKBHD_MESURE: Source = { nom: "Analyse mesurée de trois tests MKBHD, PandaStudio, 2026", lien: "https://www.writepanda.ai/blog/mkbhd-editing-style-measured/" };
const MAHAFFIE: Source = { nom: "Michael Mahaffie, monteur de Starting 5, No Film School", lien: "https://nofilmschool.com/michael-mahaffie" };
const MACHADO: Source = { nom: "Vitor Machado, monteur de résumés de football, entretien PeekWire", lien: "https://peekwire.com/article/what-makes-a-football-highlight-reel-useful-a-video-editors-view" };
const DRAWTACTICS: Source = { nom: "DrawTactics, guide d'analyse vidéo de football", lien: "https://drawtactics.com/blog/product/football-video-analysis-tool-guide" };
const EXPOCUT: Source = { nom: "ExpoCut, guide des vidéos meme, zooms et effets son", lien: "https://expocut.com/blog/make-a-meme-video.html" };
const REUTERS: Source = { nom: "Reuters, vidéo verticale d'actualité", lien: "https://reutersagency.com/insights/reuters-vertical-video" };
const BBC_UX: Source = { nom: "BBC News, vérification des images et vidéos, communiqué repris par Public Media Alliance", lien: "https://www.publicmediaalliance.org/?p=102949" };

const sansChiffre = (note: string) => ({ planMoyen: null, planMax: null, duree: null, note });

export const NICHES: FicheNiche[] = [
  {
    id: "education",
    nom: "Éducation et explication",
    sousNiches: [
      { id: "decryptage-business", nom: "Décryptage business et pouvoir", style: "decryptage" },
      { id: "science", nom: "Science expliquée", style: "tableau" },
      { id: "chiffres-cles", nom: "Un chiffre, une histoire", style: "decryptage" },
    ],
    styles: [
      {
        id: "decryptage",
        nom: "Décryptage",
        quand: "Expliquer une affaire, un pouvoir ou un chiffre en moins de 90 s, ton sérieux et rapide.",
        palette: { accent: "#1f3fe0", clair: "#efeeea", sombre: "#0b0d12" },
        polices: { titre: "Très haute et étroite, grasse, en capitales", texte: "Chasse fixe, petite, en capitales" },
        image: "Archives en noir et blanc pour le passé et la tension, couleur pour le présent, plein cadre.",
        rythme: {
          planMoyen: [0.6, 1.6],
          planMax: 5.2,
          duree: null,
          note: "58 plans en 66 s, 1 s en médiane, aucun au-delà de 5,2 s (vidéo de référence). Une fiche chiffre peut tenir 2 à 5 s.",
        },
        mouvement: { courbe: "entree", animations: TOUTES, transitions: "Coupes franches seulement." },
        son: "Non décrit : la vidéo de référence a été vue sans le son.",
        sousTitres: { position: "bas", motsMax: 4, note: "Blancs, gras, en capitales, 1 à 4 mots, sans fond." },
        eviter: ["Plus de 3 fonds et 1 accent", "Un paragraphe sur une carte", "Des fondus enchaînés"],
        sources: [REF_DECRYPTAGE, KULGEMEYER],
      },
      {
        id: "tableau",
        nom: "Tableau calme",
        quand: "Expliquer une notion pas à pas à un public qui apprend, ton posé.",
        palette: { accent: "#e07a1f", clair: "#f6f3ec", sombre: "#1c2321" },
        polices: { titre: "Linéale ronde, demi-grasse, en minuscules", texte: "Linéale lisible, normale" },
        image: "Schémas et cartes plutôt que photos ; couleurs douces.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : plans plus longs que Décryptage, le temps de lire chaque étape."),
        mouvement: { courbe: "standard", animations: SOBRES, transitions: "Coupes franches, apparition des éléments un par un." },
        son: "Voix au premier plan, musique très basse ou absente.",
        sousTitres: { position: "bas", motsMax: null, note: "Phrases entières, 2 lignes au plus." },
        eviter: ["Les coupes rapides", "Un fait non vérifié : une explication claire mais fausse rend le public sûr de lui et mal informé"],
        sources: [KULGEMEYER],
      },
    ],
  },
  {
    id: "tests-tech",
    nom: "Tests tech",
    sousNiches: [
      { id: "test-produit", nom: "Test d'un produit", style: "studio" },
      { id: "comparatif", nom: "Comparatif", style: "comparatif" },
      { id: "deballage", nom: "Déballage rapide", style: "deballage" },
    ],
    styles: [
      {
        id: "studio",
        nom: "Studio épuré",
        quand: "Un test posé et crédible, écrit presque entièrement à l'avance.",
        palette: { accent: "#d7262f", clair: "#f2f2f2", sombre: "#111111" },
        polices: { titre: "Linéale géométrique, grasse", texte: "Linéale géométrique, normale" },
        image: "Produit net sur fond uni sombre, gros plans de détails.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé."),
        mouvement: { courbe: "standard", animations: ["accroche", "fiche-chiffre", "carte-phrase", "fin"], transitions: "Coupes franches, glissements lents sur le produit." },
        son: "Voix claire au premier plan, musique discrète.",
        sousTitres: { position: "bas", motsMax: null, note: "Sobres, une ligne." },
        eviter: ["Suivre la tendance du moment au lieu d'un style reconnaissable"],
        sources: [MKBHD, ZENK],
      },
      {
        id: "deballage",
        nom: "Déballage nerveux",
        quand: "Un Short qui montre un produit en quelques secondes, ton enthousiaste.",
        palette: { accent: "#19c37d", clair: "#ffffff", sombre: "#0a0a0a" },
        polices: { titre: "Linéale étroite, extra-grasse, en capitales", texte: "Linéale, demi-grasse" },
        image: "Plans de mains très serrés, couleurs saturées.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé."),
        mouvement: { courbe: "entree", animations: ["accroche", "coupes-rapides", "fiche-chiffre", "fin"], transitions: "Coupes franches sur les gestes." },
        son: "Bruits du produit mis en avant.",
        sousTitres: { position: "centre", motsMax: null, note: "Gros, au centre." },
        eviter: ["Un titre ou une miniature qui promet ce que la vidéo ne montre pas"],
        sources: [MKBHD],
      },
      {
        id: "comparatif",
        nom: "Comparatif face à face",
        quand: "Deux produits, un même test, un verdict par critère pour aider à choisir.",
        palette: { accent: "#2563eb", clair: "#f4f6f8", sombre: "#0e141b" },
        polices: { titre: "Linéale géométrique, grasse", texte: "Linéale géométrique, normale" },
        image: "Les deux produits filmés sous le même angle et la même lumière, gros plans identiques pour chaque critère.",
        rythme: sansChiffre("Pas de chiffre de rythme propre au comparatif. Sur trois tests MKBHD mesurés, un plan dure environ 5,5 à 6,5 s en médiane : repère mesuré, pas une règle du style."),
        mouvement: { courbe: "standard", animations: ["accroche", "fiche-chiffre", "barre-vote", "grille", "equation", "carte-phrase", "fin"], transitions: "Coupes franches d'un produit à l'autre. Le compteur fiche-chiffre montre chaque mesure, la barre-vote le score du critère." },
        son: "Voix au premier plan. Un petit son de calque son marque le point gagné, sans couvrir la voix.",
        sousTitres: { position: "bas", motsMax: null, note: "Sobres, une ligne, le nom du produit gagnant du critère en texte à l'écran." },
        eviter: ["Comparer deux plans filmés dans des conditions différentes", "Donner le verdict avant d'avoir montré le test", "Cacher le critère où le gagnant perd"],
        sources: [MKBHD, ZENK, MKBHD_MESURE],
      },
    ],
  },
  {
    id: "recettes",
    nom: "Recettes",
    sousNiches: [
      { id: "recette-rapide", nom: "Recette vue du dessus", style: "vue-dessus" },
      { id: "cuisine-maison", nom: "Cuisine à la maison", style: "chaleureux" },
    ],
    styles: [
      {
        id: "vue-dessus",
        nom: "Vue du dessus",
        quand: "Une recette entière en un Short, sans visage.",
        palette: { accent: "#ff6b2c", clair: "#fff8ef", sombre: "#2b1d14" },
        polices: { titre: "Linéale ronde, grasse", texte: "Linéale ronde, normale" },
        image: "Caméra au-dessus du plan de travail, couleurs chaudes et saturées.",
        rythme: { planMoyen: null, planMax: null, duree: [60, 120], note: "Environ 90 s par vidéo, ouverte sur le plat fini, avec un moment qui fait saliver." },
        mouvement: { courbe: "standard", animations: ["accroche", "carte-phrase", "fin"], transitions: "Coupes franches entre les étapes." },
        son: "Musique entraînante, bruits de cuisson.",
        sousTitres: { position: "bas", motsMax: null, note: "Ingrédients et étapes en texte court." },
        eviter: ["Commencer par les ingrédients au lieu du plat fini"],
        sources: [TASTY],
      },
      {
        id: "chaleureux",
        nom: "Cuisine chaleureuse",
        quand: "Une recette racontée face caméra, ton familial.",
        palette: { accent: "#c2410c", clair: "#fdf2e4", sombre: "#3a2414" },
        polices: { titre: "Serif chaleureuse, grasse", texte: "Linéale, normale" },
        image: "Lumière naturelle, léger grain, plans de mains et de visage.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé."),
        mouvement: { courbe: "standard", animations: SOBRES, transitions: "Coupes franches." },
        son: "Voix au premier plan, musique douce.",
        sousTitres: { position: "bas", motsMax: null, note: "Phrases entières." },
        eviter: ["Un plat fini qu'on ne voit qu'à la fin"],
        sources: [TASTY],
      },
    ],
  },
  {
    id: "vlog",
    nom: "Vlog",
    sousNiches: [
      { id: "journee", nom: "Une journée avec moi", style: "journal" },
      { id: "voyage-vlog", nom: "Vlog de voyage", style: "cinema" },
      { id: "defi-vlog", nom: "Défi et expérience", style: "defi" },
    ],
    styles: [
      {
        id: "journal",
        nom: "Journal brut",
        quand: "Raconter sa journée, ton direct et spontané.",
        palette: { accent: "#f5c518", clair: "#fafafa", sombre: "#121212" },
        polices: { titre: "Linéale grasse, en capitales", texte: "Linéale, normale" },
        image: "Caméra à la main, lumière naturelle, peu de retouche.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé."),
        mouvement: { courbe: "standard", animations: ["carte-phrase", "fin"], transitions: "Presque que des coupes franches." },
        son: "Son direct, musique qui porte les passages en accéléré.",
        sousTitres: { position: "bas", motsMax: null, note: "Seulement là où le son est mauvais." },
        eviter: ["Monter dans le désordre dès le début : d'abord l'ordre chronologique, réorganiser ensuite"],
        sources: [NEISTAT],
      },
      {
        id: "cinema",
        nom: "Vlog cinéma",
        quand: "Un voyage ou un événement montré de façon soignée.",
        palette: { accent: "#e8a33d", clair: "#f3ede4", sombre: "#14110f" },
        polices: { titre: "Serif fine, en capitales espacées", texte: "Linéale fine" },
        image: "Plans larges, couleurs chaudes, format 16:9 ou bandes noires.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé."),
        mouvement: { courbe: "standard", animations: ["carte-phrase", "fin"], transitions: "Coupes franches calées sur la musique." },
        son: "Musique au premier plan, ambiances du lieu.",
        sousTitres: { position: "bas", motsMax: null, note: "Rares." },
        eviter: ["Les effets de transition voyants"],
        sources: [NEISTAT],
      },
      {
        id: "defi",
        nom: "Vlog défi",
        quand: "Un défi ou une expérience avec une règle claire et un résultat gardé pour la fin, ton énergique.",
        palette: { accent: "#ff3b30", clair: "#ffffff", sombre: "#101014" },
        polices: { titre: "Linéale extra-grasse, en capitales", texte: "Linéale grasse" },
        image: "Face caméra et plans larges qui montrent l'enjeu, couleurs franches, le compteur de progression toujours au même endroit.",
        rythme: sansChiffre("Pas de chiffre de rythme de plan sourcé. Le guide de Kevin Tabares pose la règle du défi, l'enjeu et la règle qui crée le problème dans les 30 premières secondes."),
        mouvement: { courbe: "entree", animations: ["accroche", "fiche-chiffre", "coupes-rapides", "chute", "fin"], transitions: "Coupes franches. Zoom par images clés sur la réaction, compteur fiche-chiffre à chaque étape du défi." },
        son: "Musique qui monte avec l'enjeu, effets son en calques son sur les réussites et les échecs, silence court avant le résultat.",
        sousTitres: { position: "centre", motsMax: null, note: "Gros mots clés au centre, la règle du défi rappelée en texte court." },
        eviter: ["Expliquer toutes les règles avant de montrer l'enjeu", "Montrer le résultat avant la fin", "Cacher les moments où le défi peut échouer"],
        sources: [TAB_DEFI, NEISTAT],
      },
    ],
  },
  {
    id: "gaming",
    nom: "Gaming",
    sousNiches: [
      { id: "moments-droles", nom: "Moments drôles", style: "comique" },
      { id: "guide-jeu", nom: "Guide et astuces", style: "guide" },
      { id: "defi-jeu", nom: "Défi et montée en classement", style: "defi-classement" },
    ],
    styles: [
      {
        id: "comique",
        nom: "Montage comique",
        quand: "Des moments de jeu drôles entre amis.",
        palette: { accent: "#a855f7", clair: "#ffffff", sombre: "#0d0b14" },
        polices: { titre: "Linéale extra-grasse, en capitales, contour noir", texte: "Linéale grasse" },
        image: "Capture du jeu plein cadre, zooms sur ce que le joueur a raté.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : couper les temps morts, garder une courte pause avant la chute."),
        mouvement: { courbe: "entree", animations: ["accroche", "coupes-rapides", "chute", "fin"], transitions: "Coupes franches, arrêt sur image pour la blague." },
        son: "Musique ou arrêt du son pour appuyer la blague.",
        sousTitres: { position: "centre", motsMax: null, note: "Gros mots clés au centre." },
        eviter: ["Couper la pause juste avant la chute"],
        sources: [NEEBS],
      },
      {
        id: "guide",
        nom: "Guide clair",
        quand: "Expliquer une astuce ou une stratégie de jeu.",
        palette: { accent: "#22d3ee", clair: "#f1f5f9", sombre: "#0b1220" },
        polices: { titre: "Linéale grasse", texte: "Linéale, normale" },
        image: "Capture du jeu avec flèches et cadres sur l'élément expliqué.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé."),
        mouvement: { courbe: "standard", animations: ["accroche", "fiche-chiffre", "carte-phrase", "fin"], transitions: "Coupes franches." },
        son: "Voix au premier plan, son du jeu baissé.",
        sousTitres: { position: "bas", motsMax: null, note: "Une ligne." },
        eviter: ["Les temps morts entre deux étapes"],
        sources: [NEEBS],
      },
      {
        id: "defi-classement",
        nom: "Défi et classement",
        quand: "Une montée en classement ou un défi de jeu, partie après partie, avec la progression toujours visible.",
        palette: { accent: "#facc15", clair: "#ffffff", sombre: "#0b0f1a" },
        polices: { titre: "Linéale extra-grasse, en capitales, contour noir", texte: "Linéale grasse" },
        image: "Capture du jeu plein cadre, le rang ou le score rappelé au même endroit, combats gardés à vitesse réelle pour rester lisibles.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : couper les déplacements et l'attente, garder le moment qui décide la partie, défaites comprises."),
        mouvement: { courbe: "entree", animations: ["accroche", "fiche-chiffre", "barre-vote", "coupes-rapides", "chute", "fin"], transitions: "Coupes franches entre les parties. Compteur fiche-chiffre pour le rang, zoom par images clés sur l'action décisive." },
        son: "Voix au-dessus du son du jeu, effets son en calques son avec retenue sur les moments forts.",
        sousTitres: { position: "centre", motsMax: null, note: "Gros mots clés au centre, rang et objectif en texte court." },
        eviter: ["Ne garder que les victoires, ce qui enlève le risque", "Cacher le rang ou l'objectif en cours de vidéo", "Accélérer un combat au point de le rendre illisible"],
        sources: [TAB_FORTNITE, TAB_CLASSEMENT, NEEBS],
      },
    ],
  },
  {
    id: "beaute",
    nom: "Beauté et maquillage",
    sousNiches: [
      { id: "transformation", nom: "Transformation", style: "transformation" },
      { id: "tutoriel", nom: "Tutoriel", style: "tutoriel" },
    ],
    styles: [
      {
        id: "transformation",
        nom: "Transformation fluide",
        quand: "Un avant et après en quelques secondes.",
        palette: { accent: "#ec4899", clair: "#fff5f8", sombre: "#1f0f17" },
        polices: { titre: "Serif élégante, en italique", texte: "Linéale fine" },
        image: "Visage au même endroit de l'image d'un plan à l'autre, lumière douce.",
        rythme: sansChiffre("Retirer environ 0,1 s à la coupe pour caler les deux plans ; les mains bougent vite pour la cacher."),
        mouvement: { courbe: "entree", animations: ["accroche", "coupes-rapides", "fin"], transitions: "Coupe cachée par un geste rapide de la main." },
        son: "Musique rythmée, coupe sur un temps fort.",
        sousTitres: { position: "bas", motsMax: null, note: "Rares, noms des produits." },
        eviter: ["Un visage qui saute d'un endroit à l'autre de l'image à la coupe"],
        sources: [MORGAN],
      },
      {
        id: "tutoriel",
        nom: "Tutoriel pas à pas",
        quand: "Apprendre un maquillage étape par étape.",
        palette: { accent: "#db2777", clair: "#fdf2f8", sombre: "#2a1420" },
        polices: { titre: "Linéale ronde, demi-grasse", texte: "Linéale, normale" },
        image: "Gros plans nets, lumière douce, couleurs fidèles.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé."),
        mouvement: { courbe: "standard", animations: SOBRES, transitions: "Coupes franches." },
        son: "Voix au premier plan.",
        sousTitres: { position: "bas", motsMax: null, note: "Nom de chaque produit à l'écran." },
        eviter: ["Des couleurs retouchées qui trompent sur le rendu du produit"],
        sources: [MORGAN],
      },
    ],
  },
  {
    id: "sport",
    nom: "Sport",
    sousNiches: [
      { id: "resume-match", nom: "Résumé de match", style: "resume" },
      { id: "histoire-sport", nom: "Histoire d'un sportif ou d'une équipe", style: "histoire-match" },
      { id: "analyse-match", nom: "Analyse tactique", style: "analyse" },
    ],
    styles: [
      {
        id: "resume",
        nom: "Résumé nerveux",
        quand: "Les actions fortes d'un match pour un public qui connaît souvent déjà le résultat.",
        palette: { accent: "#16a34a", clair: "#ffffff", sombre: "#0a120d" },
        polices: { titre: "Linéale extra-grasse, en capitales", texte: "Linéale grasse" },
        image: "Actions gardées avec assez de contexte pour juger le geste, ralenti sur le moment décisif, retour à vitesse réelle juste après.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : les actions les plus fortes tôt, une vidéo courte et centrée plutôt que remplie d'actions moyennes."),
        mouvement: { courbe: "entree", animations: ["accroche", "fiche-chiffre", "coupes-rapides", "chute", "fin"], transitions: "Coupes franches calées sur les temps forts de la musique. Zoom par images clés et vitesse du plan pour le ralenti." },
        son: "Bruit du public et du jeu au premier plan, musique sous les actions, silence court avant le geste décisif.",
        sousTitres: { position: "bas", motsMax: null, note: "Score et noms en texte court, pas de phrase longue sur l'action." },
        eviter: ["Remplir avec des actions moyennes pour tenir une durée", "Couper le contexte qui permet de juger l'action", "Mettre des effets avant d'avoir choisi les actions"],
        sources: [MACHADO, MAHAFFIE],
      },
      {
        id: "histoire-match",
        nom: "Histoire du match",
        quand: "Raconter le pourquoi et le comment d'un match ou d'un sportif, ton humain et posé.",
        palette: { accent: "#d97706", clair: "#f7f2ea", sombre: "#171310" },
        polices: { titre: "Serif grasse", texte: "Linéale, normale" },
        image: "Visages, vestiaire et public autant que le terrain, couleurs chaudes, plans qui laissent respirer l'émotion.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : l'histoire humaine passe avant le score et les statistiques seules."),
        mouvement: { courbe: "standard", animations: ["accroche", "carte-phrase", "fiche-chiffre", "chute", "fin"], transitions: "Coupes franches, fondus rares entre deux époques ou deux lieux." },
        son: "Voix et ambiances au premier plan, musique basse qui suit la tension.",
        sousTitres: { position: "bas", motsMax: null, note: "Phrases entières, une ligne à la fois." },
        eviter: ["Raconter seulement le score", "Montrer une erreur sans ce qui la précède ni ce qui la suit"],
        sources: [MAHAFFIE, MACHADO],
      },
      {
        id: "analyse",
        nom: "Analyse tactique",
        quand: "Expliquer un choix de jeu, un espace ou un déplacement, pour un public qui veut comprendre.",
        palette: { accent: "#0ea5e9", clair: "#f1f5f9", sombre: "#08131c" },
        polices: { titre: "Linéale grasse", texte: "Linéale, normale" },
        image: "Arrêt sur image au moment clé, flèches et zones sur l'espace libre, zoom sur la partie du terrain qui compte, puis reprise du mouvement.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : arrêter l'image le temps de montrer l'espace ou la course, puis relancer l'action."),
        mouvement: { courbe: "standard", animations: ["accroche", "fiche-chiffre", "grille", "equation", "carte-phrase", "fin"], transitions: "Coupes franches. Arrêt sur image avec un plan image, zoom par images clés, ralenti par la vitesse du plan." },
        son: "Voix au premier plan, son du match baissé pendant l'explication.",
        sousTitres: { position: "bas", motsMax: null, note: "Une idée par sous-titre, le mot clé du schéma en texte court." },
        eviter: ["Dessiner sur une image qui bouge encore", "Montrer un schéma sans relancer l'action ensuite", "Empiler les flèches au point de cacher les joueurs"],
        sources: [DRAWTACTICS, MAHAFFIE],
      },
    ],
  },
  {
    id: "humour",
    nom: "Humour",
    sousNiches: [
      { id: "sketch", nom: "Sketch joué", style: "sketch" },
      { id: "reaction", nom: "Réaction à une vidéo", style: "reaction" },
      { id: "meme", nom: "Montage meme et absurde", style: "absurde" },
    ],
    styles: [
      {
        id: "sketch",
        nom: "Sketch à chute",
        quand: "Une scène jouée avec une situation claire et une chute, ton sec ou absurde.",
        palette: { accent: "#f97316", clair: "#fffaf2", sombre: "#17110b" },
        polices: { titre: "Linéale grasse", texte: "Linéale, normale" },
        image: "Plans assez larges pour voir le corps et les réactions, lumière simple, aucun effet qui distrait de la blague.",
        rythme: sansChiffre("Pas de chiffre de rythme de plan sourcé : serrer l'air avant la chute, garder un temps sur la réaction après. Sur les dernières vidéos mesurées de Ryan George et Viva La Dirt League, la plupart durent entre environ 2 min 20 et 5 min."),
        mouvement: { courbe: "standard", animations: ["accroche", "carte-phrase", "chute", "fin"], transitions: "Coupes franches sur la réplique et sur la réaction. Finir sur la dernière blague, sans rallonger." },
        son: "Son de la pièce régulier sous les coupes, effets son rares et seulement pour appuyer une blague.",
        sousTitres: { position: "bas", motsMax: null, note: "Phrases entières, sans montrer la chute avant qu'elle soit dite." },
        eviter: ["Garder la prise la plus propre plutôt que la plus drôle", "Couper la réaction après la chute", "Continuer après la dernière blague"],
        sources: [TAB_SKETCH, NEEBS],
      },
      {
        id: "reaction",
        nom: "Réaction zoom",
        quand: "Réagir à une vidéo ou un moment, avec commentaire, pause et retour sur le détail drôle.",
        palette: { accent: "#e11d48", clair: "#ffffff", sombre: "#140a10" },
        polices: { titre: "Linéale extra-grasse, en capitales, contour noir", texte: "Linéale grasse" },
        image: "La vidéo regardée plein cadre, le visage en petit coin, arrêt sur image et zoom sur le détail commenté.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : couper les passages où l'on regarde sans rien dire, garder la pause et le retour sur le moment clé."),
        mouvement: { courbe: "entree", animations: ["accroche", "coupes-rapides", "chute", "fin"], transitions: "Coupes franches. Zoom par images clés sur le visage ou le détail, ralenti par la vitesse du plan pour revoir le moment." },
        son: "Voix au-dessus du son de la vidéo regardée, son baissé pendant le commentaire puis remonté après.",
        sousTitres: { position: "centre", motsMax: null, note: "Gros mots clés au centre sur la réaction." },
        eviter: ["Laisser tourner la vidéo sans commentaire", "Mettre un zoom et un effet sur chaque phrase", "Reprendre une vidéo entière sans la transformer par le commentaire"],
        sources: [TAB_REACTION, EXPOCUT],
      },
      {
        id: "absurde",
        nom: "Montage absurde",
        quand: "Un montage meme court, zooms secs, arrêts sur image et effets son qui font la blague.",
        palette: { accent: "#84cc16", clair: "#ffffff", sombre: "#0d1206" },
        polices: { titre: "Linéale extra-grasse, en capitales, contour noir", texte: "Linéale grasse" },
        image: "Gros textes lisibles sur l'image, zoom sec sur la réaction, arrêt sur image sur la chute.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : la coupe et le silence font le temps de la blague, finir pendant que c'est encore drôle."),
        mouvement: { courbe: "entree", animations: ["accroche", "coupes-rapides", "logo-clignote", "chute", "fin"], transitions: "Coupes franches et flash rares. Zoom sec par images clés, arrêt sur image avec un plan image." },
        son: "Effet son en calque son posé exactement sur le moment visuel, silence sec avant la chute, voix toujours au-dessus des effets.",
        sousTitres: { position: "centre", motsMax: null, note: "Gros mots au centre, lus d'un coup d'oeil." },
        eviter: ["Un effet qui ne marque aucun moment", "Expliquer la blague par le son ou le texte", "Garder le plan après la chute jusqu'à ce qu'elle retombe"],
        sources: [EXPOCUT, TAB_SKETCH, NEEBS],
      },
    ],
  },
  {
    id: "actualites",
    nom: "Actualités",
    sousNiches: [
      { id: "flash-info", nom: "Flash info vertical", style: "flash" },
      { id: "reportage", nom: "Reportage terrain", style: "reportage" },
      { id: "contexte-actu", nom: "Contexte et chiffres de l'actualité", style: "contexte" },
    ],
    styles: [
      {
        id: "flash",
        nom: "Flash info vertical",
        quand: "Un fait confirmé, dit vite en vertical, pour un public qui découvre l'info sur son téléphone.",
        palette: { accent: "#dc2626", clair: "#ffffff", sombre: "#0f1115" },
        polices: { titre: "Linéale extra-grasse, en capitales", texte: "Linéale grasse" },
        image: "Image cadrée pour le vertical dès le départ, pas un large recadré au hasard, source et lieu en texte court.",
        rythme: { planMoyen: null, planMax: null, duree: [25, 90], note: "Les clips verticaux de Reuters durent en général de 25 s à une minute et demie, cadrés et montés pour le fil vertical." },
        mouvement: { courbe: "standard", animations: ["accroche", "fiche-chiffre", "carte-phrase", "fin"], transitions: "Coupes franches. Un seul fait, un seul chiffre clé en compteur fiche-chiffre si le chiffre est confirmé." },
        son: "Voix claire au premier plan, son d'origine gardé quand il prouve le fait, pas de musique qui dramatise.",
        sousTitres: { position: "bas", motsMax: null, note: "Phrases courtes et entières, lisibles sans le son, source citée à l'écran." },
        eviter: ["Publier vite un fait non vérifié", "Une image d'un autre événement ou d'un autre jour", "Un titre qui dit plus que le fait confirmé"],
        sources: [REUTERS, BBC_UX],
      },
      {
        id: "reportage",
        nom: "Reportage terrain",
        quand: "Montrer un lieu et des témoins, avec ce qui est vu sur place et ce qui reste à confirmer.",
        palette: { accent: "#0369a1", clair: "#f4f7f9", sombre: "#0b141b" },
        polices: { titre: "Linéale grasse", texte: "Linéale, normale" },
        image: "Plans du lieu, visages des témoins, lumière naturelle, aucune retouche qui change le sens de la scène.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : laisser le temps de voir le lieu et d'entendre le témoin en entier."),
        mouvement: { courbe: "standard", animations: ["accroche", "carte-phrase", "fiche-chiffre", "fin"], transitions: "Coupes franches, zoom lent par images clés sur le détail qui prouve le lieu." },
        son: "Ambiance du lieu et voix des témoins au premier plan, musique absente ou très basse.",
        sousTitres: { position: "bas", motsMax: null, note: "Nom et rôle de la personne qui parle, phrases entières." },
        eviter: ["Couper un témoin au milieu d'une phrase qui change le sens", "Présenter une rumeur comme un fait vu sur place", "Cacher ce qu'on ne sait pas encore"],
        sources: [BBC_UX, REUTERS],
      },
      {
        id: "contexte",
        nom: "Contexte et chiffres",
        quand: "Expliquer pourquoi une actualité compte, avec les chiffres confirmés et leur source.",
        palette: { accent: "#1d4ed8", clair: "#eef1f6", sombre: "#0a0f1c" },
        polices: { titre: "Linéale grasse", texte: "Linéale, normale" },
        image: "Cartes et graphiques simples sur fond uni, archives datées et sourcées à l'écran, pas d'image d'ambiance trompeuse.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : un chiffre à la fois, le temps de lire sa source et sa date."),
        mouvement: { courbe: "standard", animations: ["accroche", "fiche-chiffre", "grille", "barre-vote", "equation", "carte-phrase", "fin"], transitions: "Coupes franches entre les cartes. Compteur fiche-chiffre et grille pour les parts et les totaux confirmés." },
        son: "Voix au premier plan, aucun effet son sur les chiffres graves.",
        sousTitres: { position: "bas", motsMax: null, note: "Phrases entières, source du chiffre en texte court à l'écran." },
        eviter: ["Un chiffre sans source ni date", "Mélanger un fait confirmé et une opinion sans le dire", "Un graphique qui grossit un écart par son échelle"],
        sources: [BBC_UX, REUTERS, KULGEMEYER],
      },
    ],
  },
];

export const trouverStyle = (niche: string | undefined, style: string | undefined): Style | undefined =>
  NICHES.find((n) => n.id === niche)?.styles.find((s) => s.id === style);

export type AvertissementStyle = { niveau: "attention"; regle: string; message: string };

const s1 = (n: number) => `${String(Math.round(n * 100) / 100).replace(".", ",")} s`;

/** Ce que le style choisi chiffre, vérifié avant le rendu. Rien si aucun style n'est choisi. */
export const controlerStyle = (projet: Projet): AvertissementStyle[] => {
  if (!projet.niche && !projet.style) return [];
  const st = trouverStyle(projet.niche, projet.style);
  if (!st) return [{ niveau: "attention", regle: "style-inconnu", message: `Le style « ${projet.niche ?? "?"} / ${projet.style ?? "?"} » n'existe pas dans les fiches.` }];
  const a: AvertissementStyle[] = [];
  const r = st.rythme;
  const plans = projet.plans;
  // Une fiche chiffre ou un graphique peut tenir 2 à 5 s, le temps de se remplir (règle du pack
  // Décryptage). Les coupes rapides contiennent déjà une coupe par mot : chaque mot compte comme un plan.
  const DONNEES = ["fiche-chiffre", "grille", "barre-vote", "equation"];
  const coupes: number[] = [];
  plans.forEach((p, i) => {
    const anim = p.contenu.type === "animation" ? p.contenu.animation : null;
    if (anim === "coupes-rapides") {
      const brut = (p.contenu as { reglages?: Record<string, unknown> }).reglages?.mots;
      const mots = (Array.isArray(brut) ? brut.length : String(brut ?? "").trim().split(/\s+/).filter(Boolean).length) || 1;
      for (let k = 0; k < mots; k++) coupes.push(p.duree / mots);
      return;
    }
    coupes.push(p.duree);
    if (r.planMax === null) return;
    const limite = anim && DONNEES.includes(anim) ? Math.max(5, r.planMax) : r.planMax;
    if (p.duree > limite + 1e-6) a.push({ niveau: "attention", regle: `style-${st.id}-plan-max`, message: `Le plan ${i + 1} dure ${s1(p.duree)} : le style ${st.nom} change d'image au moins toutes les ${s1(limite)}.` });
  });
  if (r.planMoyen && coupes.length >= 5) {
    const moy = coupes.reduce((t, x) => t + x, 0) / coupes.length;
    if (moy < r.planMoyen[0] || moy > r.planMoyen[1]) a.push({ niveau: "attention", regle: `style-${st.id}-rythme`, message: `Un plan dure ${s1(moy)} en moyenne : le style ${st.nom} vise ${s1(r.planMoyen[0])} à ${s1(r.planMoyen[1])}.` });
  }
  if (r.duree) {
    const total = Math.max(plans.reduce((t, p) => t + p.duree, 0), projet.calques.reduce((t, c) => Math.max(t, c.debut + c.duree), 0));
    if (total < r.duree[0] || total > r.duree[1]) a.push({ niveau: "attention", regle: `style-${st.id}-duree`, message: `La vidéo dure ${s1(total)} : le style ${st.nom} vise ${s1(r.duree[0])} à ${s1(r.duree[1])}.` });
  }
  const hors = new Set<string>();
  for (const p of plans) if (p.contenu.type === "animation" && !st.mouvement.animations.includes(p.contenu.animation)) hors.add(p.contenu.animation);
  if (hors.size) a.push({ niveau: "attention", regle: `style-${st.id}-animations`, message: `Animations hors du style ${st.nom} : ${[...hors].join(", ")}.` });
  if (st.sousTitres.motsMax !== null) {
    for (const c of projet.calques) {
      if (c.type !== "sous-titre") continue;
      const mots = c.texte.trim().split(/\s+/).length;
      if (mots > st.sousTitres.motsMax) a.push({ niveau: "attention", regle: `style-${st.id}-sous-titres`, message: `Le sous-titre « ${c.texte.slice(0, 30)} » a ${mots} mots : le style ${st.nom} en montre ${st.sousTitres.motsMax} au plus à la fois.` });
    }
  }
  return a;
};
