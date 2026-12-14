// Fiches de styles par niche et sous-niche (étape 4, première série ; étape 9, deuxième série YouTube ;
// étape 10, toutes les autres niches).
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

const GOOGLE_ABCD: Source = { nom: "Google et YouTube, ABCDs of effective video ads", lien: "https://support.google.com/google-ads/answer/14783551" };
const TIKTOK_PUB: Source = { nom: "TikTok for Business, Creative best practices", lien: "https://ads.tiktok.com/help/article/creative-best-practices" };
const META_REELS: Source = { nom: "Meta, conseils Reels pour les annonceurs, repris par Social Media Today", lien: "https://www.socialmediatoday.com/news/meta-shares-reels-tips-for-marketers/806808/" };
const HANNA_DOC: Source = { nom: "Hanna Eng, monteuse, méthode de montage documentaire", lien: "https://www.hanna-eng.com/guides/monter-un-documentaire/" };
const DOC_ARCHIVES: Source = { nom: "DocumentaryTube, vérifier archives et faits historiques", lien: "https://www.documentarytube.com/blog/how-documentary-filmmakers-verify-archival-footage-photographs-and-historical-claims/" };
const WHITE_REVERY: Source = { nom: "White in Revery (Kristine et Calen Rhome), Musicbed", lien: "https://wpengine.fm.co/musicbed/filmmaking/editing/white-in-reverys-survival-guide-for-editing-wedding-films/" };
const MAHER_IMMO: Source = { nom: "Michael Maher, PremiumBeat, vidéo immobilière cinématographique", lien: "https://www.premiumbeat.com/blog/how-to-shoot-cinematic-real-estate-videos/" };
const WARP_IMMO: Source = { nom: "Warp Edits, ce qui fait une bonne vidéo d'annonce immobilière", lien: "https://warpedits.com/guides/what-makes-a-good-real-estate-listing-video/" };
const MINDBODY: Source = { nom: "Christina Libertini, Mindbody, filmer des séances d'entraînement", lien: "https://www.mindbodyonline.com/en-gb/business/education/blog/tips-filming-pre-recorded-workout-videos-expert" };
const LBB_CLIP: Source = { nom: "Ian McLaughlin, Tyler Hurst, Felix Brady, Lucas Moesch, monteurs de clips, LBB Online", lien: "https://lbbonline.com/news/more-than-just-cutting-to-the-beat-the-nuance-of-editing-music-videos" };
const YOUTUBE_PODCAST: Source = { nom: "YouTube, conseils de découverte pour les podcasts", lien: "https://support.google.com/youtube/answer/12950577?hl=en-GB" };
const YOUTUBE_CLIPS: Source = { nom: "YouTube, extraits vidéo et Shorts dans YouTube Studio", lien: "https://support.google.com/youtube/answer/15824265" };
const ASENDIFY_CLIPS: Source = { nom: "Asendify, faire des extraits de podcast que les gens regardent", lien: "https://www.asendify.co/blog/how-to-make-podcast-clips-people-watch/" };
const VOYAGE_GUIDE: Source = { nom: "Fix It In Post, vlog de voyage, histoire d'abord", lien: "https://www.fixitinpost.ai/articles/2026.10.29/how-to-make-a-travel-vlog-guide/index.html" };
const ANIMAUX_GUIDE: Source = { nom: "Viral.pet, monter des vidéos d'animaux pour TikTok, Reels et Shorts", lien: "https://viral.pet/edit-pet-video-tiktok-reels-youtube-shorts" };
const FINANCE_GUIDE: Source = { nom: "KolaVid, vidéos de finance personnelle qui expliquent sans conseiller", lien: "https://kolavid.com/blog/personal-finance-explainer-videos" };
const FINANCE_AVERTISSEMENT: Source = { nom: "Asendify, avertissements dans les vidéos d'investissement", lien: "https://www.asendify.co/blog/how-do-i-add-compliance-disclaimers-to-investment-videos-without-losing-viewers/" };
const MODE_GUIDE: Source = { nom: "Nicheframe, transitions de tenues qui restent lisibles", lien: "https://nicheframe.fyi/plan-outfit-transition-videos-that-stay-readable" };
const ENFANTS_YOUTUBE: Source = { nom: "YouTube, déterminer si un contenu est conçu pour les enfants", lien: "https://support.google.com/youtube/answer/9528076?hl=en" };
const RELIGION_GUIDE: Source = { nom: "Engage Spot, faire des extraits de prédication, guide pas à pas", lien: "https://engagespot.church/how-to-make-sermon-clips/" };
const RELIGION_SOUS_TITRES: Source = { nom: "Extend the Sermon, sous-titrer des extraits de prédication", lien: "https://extendthesermon.com/blog/how-to-caption-sermon-clips" };
const CINEMA_DROITS: Source = { nom: "LegalHelp, extraits de films sur YouTube, usage loyal et Content ID", lien: "https://legalhelp.us/can-i-use-movie-clips-in-my-youtube-video-fair-use-and-content-id/" };
const NATURE_GUIDE: Source = { nom: "Kevin Tabares, monteur YouTube, guide des documentaires nature et animaux", lien: "https://umbrellacreators.com/blog/how-to-edit-nature-and-animal-documentary-videos" };
const NATURE_SON: Source = { nom: "Kate Hopkins et Graham Wild, son de Planet Earth II, Resurface", lien: "https://resurface.audio/planet-earth-ii-sound/" };
const SCIENCE_PROCESSUS: Source = { nom: "Vérification des faits chez Kurzgesagt, processus décrit par son équipe", lien: "https://www.quidproquo.cc/posts/design/2026-12-10-infographic-kurzgesagt-en/" };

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
  {
    id: "pubs-commerce",
    nom: "Pubs et commerce",
    sousNiches: [
      { id: "pub-produit", nom: "Pub pour un produit", style: "pub-directe" },
      { id: "temoignage-client", nom: "Témoignage client", style: "temoignage" },
      { id: "demonstration-produit", nom: "Démonstration produit", style: "demonstration" },
      { id: "boutique-locale", nom: "Boutique et commerce local", style: "pub-directe" },
    ],
    styles: [
      {
        id: "pub-directe",
        nom: "Pub directe",
        quand: "Vendre un produit ou un service en vertical, un seul bénéfice, un seul appel à l'action.",
        palette: { accent: "#ff5a1f", clair: "#ffffff", sombre: "#14100c" },
        polices: { titre: "Linéale extra-grasse, en capitales", texte: "Linéale grasse" },
        image: "Produit ou personne en gros plan dès la première image, fond simple, marque visible sans cacher le produit.",
        rythme: sansChiffre("Pas de durée totale chiffrée par le style. TikTok demande la promesse dans les 3 premières secondes et l'accroche soignée dans les 6 premières."),
        mouvement: { courbe: "entree", animations: ["accroche", "fiche-chiffre", "coupes-rapides", "logo-clignote", "fin"], transitions: "Coupes franches. Le prix ou le bénéfice en fiche-chiffre seulement s'il est vrai et vérifiable." },
        son: "Voix et musique ensemble, bénéfice dit à la voix et montré en texte, appel à l'action dit et écrit.",
        sousTitres: { position: "bas", motsMax: null, note: "Texte court lisible sans le son, hors des boutons de l'application." },
        eviter: ["Garder la marque pour la dernière image", "Plusieurs bénéfices dans une même pub", "Une promesse que le produit ne tient pas"],
        sources: [TIKTOK_PUB, GOOGLE_ABCD, META_REELS],
      },
      {
        id: "temoignage",
        nom: "Témoignage client",
        quand: "Un client réel raconte son problème et le résultat, ton direct face caméra.",
        palette: { accent: "#0f766e", clair: "#f6fbf9", sombre: "#0c1714" },
        polices: { titre: "Linéale grasse", texte: "Linéale, normale" },
        image: "Visage en gros plan, produit montré en usage réel, lumière naturelle, aucun décor de studio qui sonne faux.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : le problème d'abord, la preuve ensuite, l'appel à l'action à la fin."),
        mouvement: { courbe: "standard", animations: ["accroche", "carte-phrase", "fiche-chiffre", "fin"], transitions: "Coupes franches entre le visage et la preuve en image." },
        son: "Voix du client au premier plan, musique très basse ou absente.",
        sousTitres: { position: "bas", motsMax: null, note: "Phrases entières, le résultat clé en texte court." },
        eviter: ["Un faux témoignage ou un résultat inventé", "Couper les hésitations au point de changer le sens", "Cacher que la vidéo est une pub quand elle en est une"],
        sources: [GOOGLE_ABCD, TIKTOK_PUB],
      },
      {
        id: "demonstration",
        nom: "Démonstration en main",
        quand: "Montrer comment un produit marche, geste après geste, pour lever un doute avant l'achat.",
        palette: { accent: "#2563eb", clair: "#f4f7fb", sombre: "#0b1220" },
        polices: { titre: "Linéale géométrique, grasse", texte: "Linéale géométrique, normale" },
        image: "Mains et produit très serrés, chaque geste visible en entier, avant et après filmés sous le même angle.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : un geste par plan, le résultat montré tôt puis prouvé en détail."),
        mouvement: { courbe: "standard", animations: ["accroche", "fiche-chiffre", "grille", "carte-phrase", "fin"], transitions: "Coupes franches sur les gestes. Zoom par images clés sur le détail qui prouve." },
        son: "Bruits réels du produit gardés, voix qui nomme chaque étape.",
        sousTitres: { position: "bas", motsMax: null, note: "Nom de chaque étape en texte court." },
        eviter: ["Un avant et après filmés dans des conditions différentes", "Accélérer le geste au point de cacher une difficulté", "Montrer seulement le résultat sans la preuve"],
        sources: [TIKTOK_PUB, GOOGLE_ABCD],
      },
    ],
  },
  {
    id: "documentaire-histoire",
    nom: "Documentaire et histoire",
    sousNiches: [
      { id: "portrait-doc", nom: "Portrait d'une personne", style: "portrait-documentaire" },
      { id: "histoire-archives", nom: "Histoire et archives", style: "archives-histoire" },
      { id: "enquete-doc", nom: "Enquête et terrain", style: "enquete-terrain" },
    ],
    styles: [
      {
        id: "portrait-documentaire",
        nom: "Portrait documentaire",
        quand: "Suivre une personne réelle, sa pression et ce qui change pour elle, ton humain et posé.",
        palette: { accent: "#b45309", clair: "#f7f1e6", sombre: "#171208" },
        polices: { titre: "Serif grasse", texte: "Linéale, normale" },
        image: "La personne dans son lieu réel, gestes du travail et visages, images d'appui qui prouvent ce qui est dit.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : chaque scène fait avancer la question, les silences qui disent quelque chose sont gardés."),
        mouvement: { courbe: "standard", animations: ["accroche", "carte-phrase", "fiche-chiffre", "chute", "fin"], transitions: "Coupes franches, fondus rares entre deux lieux ou deux moments de vie." },
        son: "Voix et ambiances du lieu au premier plan, musique basse qui ne couvre jamais un témoignage.",
        sousTitres: { position: "bas", motsMax: null, note: "Nom et rôle de chaque personne, phrases entières." },
        eviter: ["Faire dire à une coupe ce que la personne n'a pas dit", "Des images d'ambiance qui ne prouvent rien", "Forcer une fin heureuse que la matière ne donne pas"],
        sources: [HANNA_DOC, DOC_ARCHIVES],
      },
      {
        id: "archives-histoire",
        nom: "Archives et histoire",
        quand: "Raconter un fait passé avec archives datées et sourcées, pour un public qui veut comprendre.",
        palette: { accent: "#92400e", clair: "#f3ead9", sombre: "#14100a" },
        polices: { titre: "Serif grasse, en capitales espacées", texte: "Linéale, normale" },
        image: "Archives plein cadre avec date et source à l'écran, cartes simples, noir et blanc gardé quand l'archive est en noir et blanc.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : une archive à la fois, le temps de lire sa date et sa source."),
        mouvement: { courbe: "standard", animations: ["accroche", "carte-phrase", "fiche-chiffre", "grille", "fin"], transitions: "Coupes franches. Zoom lent par images clés sur le détail de l'archive dont on parle." },
        son: "Voix au premier plan, aucun effet son qui dramatise un fait grave.",
        sousTitres: { position: "bas", motsMax: null, note: "Date, lieu et source de chaque archive en texte court." },
        eviter: ["Une archive d'un autre événement présentée comme celle du sujet", "Coloriser ou recadrer une archive sans le dire", "Une date ou un chiffre sans source"],
        sources: [DOC_ARCHIVES, HANNA_DOC],
      },
      {
        id: "enquete-terrain",
        nom: "Enquête terrain",
        quand: "Vérifier une question sur le terrain, montrer les preuves et ce qui reste inconnu.",
        palette: { accent: "#0e7490", clair: "#eef6f8", sombre: "#08141a" },
        polices: { titre: "Linéale grasse", texte: "Linéale, normale" },
        image: "Lieux filmés tels quels, documents et détails en gros plan, visages des personnes concernées.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : la question tôt, les preuves dans l'ordre où elles changent la réponse."),
        mouvement: { courbe: "standard", animations: ["accroche", "fiche-chiffre", "carte-phrase", "grille", "fin"], transitions: "Coupes franches entre le terrain et les documents." },
        son: "Ambiances et voix au premier plan, musique absente pendant les preuves.",
        sousTitres: { position: "bas", motsMax: null, note: "Qui parle et d'où vient chaque document, en texte court." },
        eviter: ["Présenter une hypothèse comme un fait prouvé", "Cacher une preuve qui contredit la thèse", "Filmer des personnes en danger sans leur accord"],
        sources: [HANNA_DOC, BBC_UX],
      },
    ],
  },
  {
    id: "mariage",
    nom: "Mariage",
    sousNiches: [
      { id: "film-mariage", nom: "Film résumé du mariage", style: "resume-emotion" },
      { id: "teaser-mariage", nom: "Teaser de mariage", style: "teaser-fete" },
      { id: "ceremonie-mariage", nom: "Cérémonie et discours", style: "resume-emotion" },
    ],
    styles: [
      {
        id: "resume-emotion",
        nom: "Résumé émotion",
        quand: "Le film que le couple et la famille vont revoir, voeux et discours comme colonne du récit.",
        palette: { accent: "#c08a3e", clair: "#fdf8f0", sombre: "#1d160e" },
        polices: { titre: "Serif élégante, en italique", texte: "Linéale fine" },
        image: "Visages et réactions autant que les détails, lumière douce, couleurs chaudes et fidèles aux peaux.",
        rythme: { planMoyen: null, planMax: null, duree: [180, 360], note: "White in Revery parle de films résumés de 3 à 6 min, jusqu'à 10 min en option. Leur règle des 30 secondes : ouvrir sur le moment le plus fort, pas sur le début de la journée." },
        mouvement: { courbe: "standard", animations: ["carte-phrase", "fin"], transitions: "Coupes franches calées sur la musique, fondus rares entre les grandes parties de la journée." },
        son: "Voeux et discours au premier plan, musique sous les voix, rires et applaudissements gardés.",
        sousTitres: { position: "bas", motsMax: null, note: "Seulement si le son des voeux est mauvais, phrases entières." },
        eviter: ["Ouvrir sur des détails sans visage pendant longtemps", "Forcer une histoire que la journée ne raconte pas", "Une musique sans droit d'utilisation pour un film livré à un client"],
        sources: [WHITE_REVERY],
      },
      {
        id: "teaser-fete",
        nom: "Teaser de fête",
        quand: "Un court extrait joyeux à partager vite, danse, rires et plus beau moment du jour.",
        palette: { accent: "#db2777", clair: "#fff7fa", sombre: "#1c0f16" },
        polices: { titre: "Linéale grasse", texte: "Linéale, normale" },
        image: "Plans serrés sur les visages qui rient, la danse et le moment le plus fort dès l'ouverture.",
        rythme: sansChiffre("Pas de durée chiffrée par le style : le moment le plus fort tôt, selon la règle des 30 secondes de White in Revery."),
        mouvement: { courbe: "entree", animations: ["accroche", "coupes-rapides", "chute", "fin"], transitions: "Coupes franches sur les temps forts de la musique, ralenti par la vitesse du plan sur un geste." },
        son: "Musique au premier plan, une phrase des voeux ou un rire gardé en vrai son.",
        sousTitres: { position: "bas", motsMax: null, note: "Prénoms et date en texte court, rien de plus." },
        eviter: ["Un teaser qui montre tout et ne donne plus envie du film", "Des invités filmés de près sans leur accord pour publier"],
        sources: [WHITE_REVERY],
      },
    ],
  },
  {
    id: "immobilier",
    nom: "Immobilier",
    sousNiches: [
      { id: "visite-maison", nom: "Visite de maison ou appartement", style: "visite-fluide" },
      { id: "agent-immobilier", nom: "Agent face caméra", style: "agent-face" },
      { id: "location-courte", nom: "Location et séjour", style: "visite-fluide" },
    ],
    styles: [
      {
        id: "visite-fluide",
        nom: "Visite fluide",
        quand: "Faire visiter un bien à un acheteur ou un locataire qui décide depuis son téléphone.",
        palette: { accent: "#15803d", clair: "#f7faf5", sombre: "#0e1710" },
        polices: { titre: "Linéale géométrique, grasse", texte: "Linéale géométrique, normale" },
        image: "Plans larges qui montrent toute la pièce, petits mouvements lents, lumière du jour, seulement les points forts.",
        rythme: { planMoyen: null, planMax: null, duree: [60, 180], note: "Un guide de monteurs immobiliers donne 1 à 3 min pour la vidéo principale d'un bien. PremiumBeat dit moins de 3 min, jamais plus de 8." },
        mouvement: { courbe: "standard", animations: ["accroche", "fiche-chiffre", "carte-phrase", "fin"], transitions: "Coupes franches d'une pièce à l'autre, dans l'ordre d'une vraie visite." },
        son: "Musique douce, voix qui nomme chaque pièce et son point fort, appel à l'action dès le début puis à la fin.",
        sousTitres: { position: "bas", motsMax: null, note: "Nom de la pièce et surface seulement si elle est vérifiée." },
        eviter: ["Des gros plans sur la décoration qui ne part pas avec la vente", "Déformer les pièces avec un angle trop large près des murs", "Cacher un défaut que la visite réelle montrera"],
        sources: [MAHER_IMMO, WARP_IMMO],
      },
      {
        id: "agent-face",
        nom: "Agent face caméra",
        quand: "Un agent ou un propriétaire présente le bien et le quartier, ton direct et de confiance.",
        palette: { accent: "#1d4ed8", clair: "#f2f6fc", sombre: "#0a1322" },
        polices: { titre: "Linéale grasse", texte: "Linéale, normale" },
        image: "Visage en gros plan devant le bien, puis plans larges des pièces pendant que la voix continue.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : le point fort du bien dit tôt, la visite ensuite, le contact à la fin."),
        mouvement: { courbe: "standard", animations: ["accroche", "carte-phrase", "fiche-chiffre", "fin"], transitions: "Coupes franches entre le visage et les pièces." },
        son: "Voix au premier plan, bruit de la rue baissé, musique très basse.",
        sousTitres: { position: "bas", motsMax: null, note: "Phrases entières, prix et lieu seulement s'ils sont confirmés." },
        eviter: ["Un prix ou une surface non vérifiés", "Parler longtemps avant de montrer le bien"],
        sources: [MAHER_IMMO],
      },
    ],
  },
  {
    id: "fitness",
    nom: "Fitness et santé",
    sousNiches: [
      { id: "seance-guidee", nom: "Séance guidée", style: "seance-claire" },
      { id: "exercice-explique", nom: "Exercice expliqué", style: "seance-claire" },
      { id: "progression-fitness", nom: "Progression et défi forme", style: "progression-forme" },
    ],
    styles: [
      {
        id: "seance-claire",
        nom: "Séance claire",
        quand: "Guider un entraînement à suivre à la maison, gestes lisibles du début à la fin.",
        palette: { accent: "#65a30d", clair: "#f7fbf0", sombre: "#121a08" },
        polices: { titre: "Linéale extra-grasse, en capitales", texte: "Linéale grasse" },
        image: "Corps entier dans le cadre, caméra stable, fond dégagé, lumière franche qui montre la posture.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : le temps réel de l'exercice, aucun geste coupé au milieu."),
        mouvement: { courbe: "standard", animations: ["accroche", "fiche-chiffre", "carte-phrase", "fin"], transitions: "Coupes franches entre les exercices. Compteur fiche-chiffre pour les répétitions annoncées." },
        son: "Voix qui guide et regarde la caméra, musique libre de droits sous la voix pour éviter les réclamations.",
        sousTitres: { position: "bas", motsMax: null, note: "Nom de l'exercice et consigne courte, lisibles pendant le mouvement." },
        eviter: ["Un cadre qui coupe les pieds ou les mains pendant le geste", "Promettre un résultat de santé ou de poids", "Une musique sans droit d'utilisation"],
        sources: [MINDBODY],
      },
      {
        id: "progression-forme",
        nom: "Progression honnête",
        quand: "Montrer une progression ou un défi forme semaine après semaine, sans tricher sur les dates.",
        palette: { accent: "#ea580c", clair: "#fff8f2", sombre: "#1c120a" },
        polices: { titre: "Linéale extra-grasse, en capitales", texte: "Linéale grasse" },
        image: "Même angle et même lumière d'une semaine à l'autre, dates à l'écran, efforts réels gardés.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : chaque étape datée, les jours difficiles montrés aussi."),
        mouvement: { courbe: "entree", animations: ["accroche", "fiche-chiffre", "barre-vote", "chute", "fin"], transitions: "Coupes franches entre les étapes, compteur fiche-chiffre pour le jour ou la charge réelle." },
        son: "Voix au premier plan, sons réels de l'effort gardés, musique qui monte sans couvrir la respiration.",
        sousTitres: { position: "centre", motsMax: null, note: "Jour et objectif en gros texte court au centre." },
        eviter: ["Un avant et après avec un angle ou une lumière qui trompe", "Cacher les semaines sans progrès", "Conseiller un régime ou un traitement sans compétence"],
        sources: [MINDBODY],
      },
    ],
  },
  {
    id: "musique-clips",
    nom: "Musique et clips",
    sousNiches: [
      { id: "clip-performance", nom: "Clip performance", style: "performance-clip" },
      { id: "clip-histoire", nom: "Clip avec histoire", style: "histoire-clip" },
      { id: "paroles-ecran", nom: "Paroles à l'écran", style: "paroles-rythme" },
    ],
    styles: [
      {
        id: "performance-clip",
        nom: "Performance clip",
        quand: "Un artiste chante ou joue face caméra, l'énergie de la chanson porte le montage.",
        palette: { accent: "#7c3aed", clair: "#f8f5ff", sombre: "#120a24" },
        polices: { titre: "Linéale extra-grasse, en capitales", texte: "Linéale grasse" },
        image: "Visage et gestes en gros plan, couleurs franches, un lieu simple qui ne vole pas la vedette.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : coupes sur les paroles d'abord, coupes sur le temps ajoutées à la fin, respirations gardées."),
        mouvement: { courbe: "entree", animations: ["accroche", "coupes-rapides", "logo-clignote", "fin"], transitions: "Coupes franches calées sur la musique, zoom par images clés sur un geste fort." },
        son: "La chanson au premier plan, aucun effet son par-dessus la voix chantée.",
        sousTitres: { position: "bas", motsMax: null, note: "Paroles seulement si le style les demande, sinon aucune." },
        eviter: ["Couper sur chaque temps sans intention", "Une chanson utilisée sans droit pour un client ou une pub"],
        sources: [LBB_CLIP],
      },
      {
        id: "histoire-clip",
        nom: "Clip histoire",
        quand: "Une petite histoire jouée sur la chanson, refrain comme moment de retour.",
        palette: { accent: "#be185d", clair: "#fdf2f7", sombre: "#1e0a14" },
        polices: { titre: "Serif grasse", texte: "Linéale, normale" },
        image: "Scènes simples et lisibles, même lumière d'une scène à l'autre, visages qui racontent sans dialogue.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : casser le rythme exprès de temps en temps et laisser respirer avant le refrain."),
        mouvement: { courbe: "standard", animations: ["carte-phrase", "chute", "fin"], transitions: "Coupes franches, fondu rare pour marquer un souvenir ou un autre temps." },
        son: "La chanson guide tout, bruits de la scène seulement s'ils servent l'histoire.",
        sousTitres: { position: "bas", motsMax: null, note: "Rares, jamais par-dessus une parole importante." },
        eviter: ["Une histoire qui demande un dialogue pour être comprise", "Remplir chaque seconde de la chanson d'une nouvelle image"],
        sources: [LBB_CLIP],
      },
      {
        id: "paroles-rythme",
        nom: "Paroles au rythme",
        quand: "Les paroles défilent en gros texte sur fond simple, pour chanter ou partager un extrait.",
        palette: { accent: "#facc15", clair: "#ffffff", sombre: "#101010" },
        polices: { titre: "Linéale extra-grasse, en capitales", texte: "Linéale grasse" },
        image: "Fond uni ou photo de l'artiste, un seul mot fort mis en couleur par phrase.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : chaque phrase arrive avec la voix, jamais avant elle."),
        mouvement: { courbe: "entree", animations: ["coupes-rapides", "accroche", "fin"], transitions: "Coupes franches mot à mot avec les coupes rapides, sans flash répété." },
        son: "La chanson seule, texte calé sur la voix chantée.",
        sousTitres: { position: "centre", motsMax: null, note: "Les paroles sont le texte principal, au centre, en gros." },
        eviter: ["Des paroles fausses ou devinées", "Un fond qui bouge plus que les mots"],
        sources: [LBB_CLIP],
      },
    ],
  },
  {
    id: "podcasts-interviews",
    nom: "Podcasts et interviews",
    sousNiches: [
      { id: "episode-podcast", nom: "Épisode complet", style: "episode-studio" },
      { id: "extrait-podcast", nom: "Extrait court", style: "extrait-vertical" },
      { id: "interview-terrain", nom: "Interview sur le terrain", style: "interview-directe" },
    ],
    styles: [
      {
        id: "episode-studio",
        nom: "Épisode studio",
        quand: "Une conversation longue à écouter et regarder, invité présenté clairement.",
        palette: { accent: "#334155", clair: "#f1f5f9", sombre: "#0b1220" },
        polices: { titre: "Linéale grasse", texte: "Linéale, normale" },
        image: "Plan large des deux personnes et gros plans sur celui qui parle, fond calme et constant.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : couper les silences morts, garder les pauses qui font réfléchir."),
        mouvement: { courbe: "standard", animations: ["accroche", "carte-phrase", "fiche-chiffre", "fin"], transitions: "Coupes franches d'un visage à l'autre, zoom lent par images clés sur une phrase forte." },
        son: "Voix nettes au premier plan, aucun bruit de fond, musique seulement au début et à la fin.",
        sousTitres: { position: "bas", motsMax: null, note: "Nom de l'invité au début, phrases entières ensuite." },
        eviter: ["Mélanger les extraits courts dans la liste des épisodes complets", "Couper une réponse au point d'en changer le sens"],
        sources: [YOUTUBE_PODCAST, ASENDIFY_CLIPS],
      },
      {
        id: "extrait-vertical",
        nom: "Extrait vertical",
        quand: "Un moment fort d'un épisode, compréhensible seul, pour faire découvrir la conversation entière.",
        palette: { accent: "#dc2626", clair: "#ffffff", sombre: "#140b0b" },
        polices: { titre: "Linéale extra-grasse, en capitales", texte: "Linéale grasse" },
        image: "Visage de celui qui parle en plein cadre vertical, réaction de l'autre gardée quand elle compte.",
        rythme: sansChiffre("Pas de durée chiffrée par le style : ouvrir sur la phrase la plus forte, finir dès que l'idée est dite, comme une vidéo complète en miniature."),
        mouvement: { courbe: "entree", animations: ["accroche", "carte-phrase", "chute", "fin"], transitions: "Coupes franches, zoom par images clés sur la phrase clé." },
        son: "Voix seule au premier plan, aucun fond musical qui couvre les mots.",
        sousTitres: { position: "centre", motsMax: null, note: "Sous-titres toujours présents, lisibles sans le son." },
        eviter: ["Un extrait qui exige l'épisode entier pour être compris", "Commencer par une longue mise en place avant la phrase forte", "Publier l'extrait d'un podcast qui n'est pas le sien sans accord"],
        sources: [ASENDIFY_CLIPS, YOUTUBE_CLIPS],
      },
      {
        id: "interview-directe",
        nom: "Interview directe",
        quand: "Des questions courtes dans la rue, un marché ou un lieu de travail, réponses spontanées.",
        palette: { accent: "#0891b2", clair: "#f0fafc", sombre: "#08171c" },
        polices: { titre: "Linéale extra-grasse, en capitales", texte: "Linéale grasse" },
        image: "Visage et lieu visibles ensemble, micro visible, lumière naturelle.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : la question en texte court, la réponse gardée en entier quand elle est bonne."),
        mouvement: { courbe: "standard", animations: ["accroche", "carte-phrase", "barre-vote", "fin"], transitions: "Coupes franches d'une personne à l'autre." },
        son: "Voix proche du micro, ambiance du lieu baissée sous les réponses.",
        sousTitres: { position: "bas", motsMax: null, note: "Question en texte court, réponse en phrases entières." },
        eviter: ["Garder seulement les réponses qui arrangent la thèse", "Filmer des gens de près sans leur dire pour quoi"],
        sources: [YOUTUBE_PODCAST, BBC_UX],
      },
    ],
  },
  {
    id: "voyage",
    nom: "Voyage",
    sousNiches: [
      { id: "carnet-voyage", nom: "Carnet de route", style: "carnet-route" },
      { id: "destination-voyage", nom: "Destination en images", style: "destination-cinema" },
      { id: "guide-voyage", nom: "Guide pratique de voyage", style: "carnet-route" },
    ],
    styles: [
      {
        id: "carnet-route",
        nom: "Carnet de route",
        quand: "Raconter un trajet avec une question simple, les lieux et ce qui s'y passe vraiment.",
        palette: { accent: "#0284c7", clair: "#f0f9ff", sombre: "#0a1a26" },
        polices: { titre: "Linéale grasse", texte: "Linéale, normale" },
        image: "Plan large du lieu, puis détails, mains, nourriture et panneaux, visage qui relie les étapes.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : une histoire en une phrase, pas un inventaire de tous les arrêts."),
        mouvement: { courbe: "standard", animations: ["accroche", "carte-phrase", "fiche-chiffre", "fin"], transitions: "Coupes franches, les portes et les départs servent de passage d'un lieu à l'autre." },
        son: "Voix proche et nette, sons réels du lieu gardés entre les phrases, musique sous la voix.",
        sousTitres: { position: "bas", motsMax: null, note: "Nom de chaque lieu en texte court, phrases entières pour la voix." },
        eviter: ["Commencer par l'aéroport ou la route sans montrer la destination", "Un prix ou un horaire de transport non vérifié le jour du tournage"],
        sources: [VOYAGE_GUIDE, NEISTAT],
      },
      {
        id: "destination-cinema",
        nom: "Destination cinéma",
        quand: "Montrer un lieu en images soignées, presque sans parole, pour donner envie d'y aller.",
        palette: { accent: "#d97706", clair: "#fdf6ec", sombre: "#1a1208" },
        polices: { titre: "Serif fine, en capitales espacées", texte: "Linéale fine" },
        image: "Plans larges tenus, détails en gros plan, couleurs chaudes, mouvements lents.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : la musique choisie d'abord, les coupes calées sur elle, le plus beau plan gardé plus longtemps."),
        mouvement: { courbe: "standard", animations: ["carte-phrase", "fin"], transitions: "Coupes franches sur la musique, fondu rare entre le jour et le soir." },
        son: "Musique au premier plan, sons du lieu en dessous, aucune voix ou presque.",
        sousTitres: { position: "bas", motsMax: null, note: "Nom du lieu seulement, au début et à la fin." },
        eviter: ["Des effets de transition voyants", "Une musique sans droit pour un hôtel ou un commerce client"],
        sources: [VOYAGE_GUIDE],
      },
    ],
  },
  {
    id: "animaux",
    nom: "Animaux",
    sousNiches: [
      { id: "moment-animal", nom: "Moment drôle ou tendre", style: "moment-animal" },
      { id: "soin-animal", nom: "Soin et éducation", style: "soin-conseil" },
      { id: "animal-sauvage", nom: "Animal sauvage", style: "moment-animal" },
    ],
    styles: [
      {
        id: "moment-animal",
        nom: "Moment animal",
        quand: "Un geste surprenant ou tendre d'un animal, compréhensible sans explication longue.",
        palette: { accent: "#16a34a", clair: "#f4fbf2", sombre: "#0c1a0e" },
        polices: { titre: "Linéale ronde, grasse", texte: "Linéale, normale" },
        image: "Animal en gros plan au centre du cadre, réaction gardée en entier, fond simple.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : ouvrir sur la réaction ou le résultat, couper l'attente avant."),
        mouvement: { courbe: "entree", animations: ["accroche", "coupes-rapides", "chute", "fin"], transitions: "Coupes franches, ralenti par la vitesse du plan sur le geste, fin qui peut reboucler sur le début." },
        son: "Sons réels de l'animal gardés quand ils font la scène, musique légère sinon.",
        sousTitres: { position: "bas", motsMax: null, note: "Une phrase courte qui donne le contexte sans couvrir l'animal." },
        eviter: ["Provoquer ou stresser un animal pour obtenir le moment", "Un texte qui invente ce que l'animal pense comme un fait"],
        sources: [ANIMAUX_GUIDE],
      },
      {
        id: "soin-conseil",
        nom: "Soin et conseil",
        quand: "Apprendre un soin ou un geste d'éducation, étapes montrées dans l'ordre.",
        palette: { accent: "#0f766e", clair: "#f2faf8", sombre: "#0a1a17" },
        polices: { titre: "Linéale ronde, demi-grasse", texte: "Linéale, normale" },
        image: "Mains et animal en gros plan, chaque étape visible, animal calme et libre de partir.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : une étape par plan, le résultat montré à la fin de chaque étape."),
        mouvement: { courbe: "standard", animations: ["accroche", "carte-phrase", "fiche-chiffre", "fin"], transitions: "Coupes franches entre les étapes." },
        son: "Voix calme au premier plan, sons réels de l'animal gardés bas.",
        sousTitres: { position: "bas", motsMax: null, note: "Nom de chaque étape en texte court." },
        eviter: ["Un conseil de santé animale sans compétence ni source", "Forcer un animal qui montre des signes de stress"],
        sources: [ANIMAUX_GUIDE],
      },
    ],
  },
  {
    id: "finance-business",
    nom: "Finance et business",
    sousNiches: [
      { id: "argent-explique", nom: "Argent expliqué", style: "argent-clair" },
      { id: "business-terrain", nom: "Business et entrepreneuriat", style: "business-reel" },
      { id: "vente-commerce", nom: "Vente et petit commerce", style: "business-reel" },
    ],
    styles: [
      {
        id: "argent-clair",
        nom: "Argent clair",
        quand: "Expliquer comment l'argent marche, un exemple chiffré à la fois, sans conseiller un achat.",
        palette: { accent: "#166534", clair: "#f4f8f2", sombre: "#0c1a10" },
        polices: { titre: "Linéale géométrique, grasse", texte: "Linéale géométrique, normale" },
        image: "Cartes et graphiques simples sur fond uni, un seul chiffre à l'écran à la fois avec sa date.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : le temps de lire chaque exemple et de dire que c'est un exemple, pas une promesse."),
        mouvement: { courbe: "standard", animations: ["accroche", "fiche-chiffre", "grille", "equation", "carte-phrase", "fin"], transitions: "Coupes franches entre les cartes, compteur fiche-chiffre pour l'exemple calculé." },
        son: "Voix au premier plan, aucun effet son sur les gains ou les pertes.",
        sousTitres: { position: "bas", motsMax: null, note: "Phrases entières, mention claire que ce n'est pas un conseil financier." },
        eviter: ["Dire à quelqu'un quoi acheter ou vendre", "Un rendement promis ou un exemple présenté comme un résultat réel", "Un chiffre sans date ni source"],
        sources: [FINANCE_GUIDE, FINANCE_AVERTISSEMENT],
      },
      {
        id: "business-reel",
        nom: "Business réel",
        quand: "Montrer un commerce ou un projet de l'intérieur, chiffres réels et difficultés comprises.",
        palette: { accent: "#b45309", clair: "#fbf6ee", sombre: "#1a1208" },
        polices: { titre: "Linéale grasse", texte: "Linéale, normale" },
        image: "Lieu de travail réel, gestes du métier, produits et clients avec leur accord.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : le problème du jour tôt, ce qui a été essayé, le résultat réel à la fin."),
        mouvement: { courbe: "standard", animations: ["accroche", "fiche-chiffre", "carte-phrase", "chute", "fin"], transitions: "Coupes franches entre le visage et le travail en cours." },
        son: "Voix et sons réels du lieu au premier plan, musique basse.",
        sousTitres: { position: "bas", motsMax: null, note: "Phrases entières, chaque chiffre daté à l'écran." },
        eviter: ["Des revenus inventés ou gonflés", "Cacher les coûts quand on montre les gains", "Filmer des clients sans leur accord"],
        sources: [FINANCE_GUIDE],
      },
    ],
  },
  {
    id: "mode",
    nom: "Mode",
    sousNiches: [
      { id: "lookbook-mode", nom: "Lookbook et collection", style: "lookbook-net" },
      { id: "essayage-mode", nom: "Essayage et transition", style: "essayage-transition" },
      { id: "conseil-mode", nom: "Conseil de style", style: "lookbook-net" },
    ],
    styles: [
      {
        id: "lookbook-net",
        nom: "Lookbook net",
        quand: "Présenter plusieurs tenues à vendre ou à montrer, silhouette entière puis détails.",
        palette: { accent: "#111827", clair: "#fafafa", sombre: "#0a0a0a" },
        polices: { titre: "Serif fine, en capitales espacées", texte: "Linéale fine" },
        image: "Corps entier d'abord pour voir la coupe, puis tissu et finitions en gros plan, couleurs fidèles au vêtement réel.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : chaque tenue tenue assez longtemps pour voir la silhouette, puis le détail."),
        mouvement: { courbe: "standard", animations: ["carte-phrase", "fin"], transitions: "Coupes franches sur la musique, même cadre d'une tenue à l'autre." },
        son: "Musique au premier plan, aucun commentaire ou presque.",
        sousTitres: { position: "bas", motsMax: null, note: "Nom et prix de chaque pièce seulement s'ils sont exacts." },
        eviter: ["Une retouche couleur qui change la couleur réelle du vêtement", "Des détails seulement, sans jamais montrer la silhouette entière"],
        sources: [MODE_GUIDE],
      },
      {
        id: "essayage-transition",
        nom: "Essayage transition",
        quand: "Changer de tenue dans un même geste, pour montrer un avant et après ou plusieurs styles.",
        palette: { accent: "#e11d48", clair: "#fff5f7", sombre: "#1c0a12" },
        polices: { titre: "Linéale extra-grasse, en capitales", texte: "Linéale grasse" },
        image: "Caméra fixe, même place et même lumière avant et après, geste simple à refaire à l'identique.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : la première tenue tenue le temps d'être vue, le changement sur un temps fort de la musique."),
        mouvement: { courbe: "entree", animations: ["accroche", "coupes-rapides", "fin"], transitions: "Coupe cachée par le geste, un tour, une main devant l'objectif ou un saut, toujours le même geste." },
        son: "Musique rythmée, coupe posée sur le temps fort.",
        sousTitres: { position: "bas", motsMax: null, note: "Nom de chaque tenue en texte court, hors des boutons de l'application." },
        eviter: ["Un cadre qui bouge entre les deux tenues, ce qui casse l'effet", "Des flashs répétés pour cacher les coupes"],
        sources: [MODE_GUIDE, MORGAN],
      },
    ],
  },
  {
    id: "enfants-famille",
    nom: "Enfants et famille",
    sousNiches: [
      { id: "histoire-enfants", nom: "Histoire pour enfants", style: "histoire-douce" },
      { id: "famille-quotidien", nom: "Famille au quotidien", style: "famille-naturelle" },
      { id: "apprendre-enfants", nom: "Apprendre en s'amusant", style: "histoire-douce" },
    ],
    styles: [
      {
        id: "histoire-douce",
        nom: "Histoire douce",
        quand: "Raconter ou apprendre quelque chose à de jeunes enfants, mots simples et images claires.",
        palette: { accent: "#f59e0b", clair: "#fffaf0", sombre: "#2a1e0a" },
        polices: { titre: "Linéale ronde, grasse", texte: "Linéale ronde, normale" },
        image: "Formes simples et couleurs franches, un seul élément nouveau par plan, visages doux.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : plans tenus le temps de nommer ce qu'on voit, aucune coupe rapide."),
        mouvement: { courbe: "standard", animations: ["accroche", "carte-phrase", "grille", "fin"], transitions: "Coupes franches et calmes, éléments qui apparaissent un par un." },
        son: "Voix lente et claire, musique douce, aucun bruit soudain.",
        sousTitres: { position: "bas", motsMax: null, note: "Mots simples en gros texte pour les parents qui lisent avec l'enfant." },
        eviter: ["Un contenu pour enfants avec des thèmes d'adultes cachés dedans", "Des flashs ou des bruits forts pour retenir l'attention", "Demander aux enfants des informations personnelles"],
        sources: [ENFANTS_YOUTUBE],
      },
      {
        id: "famille-naturelle",
        nom: "Famille naturelle",
        quand: "Partager un moment de famille réel, ton chaleureux, pour des parents et des proches.",
        palette: { accent: "#0ea5e9", clair: "#f2fafd", sombre: "#0a1c26" },
        polices: { titre: "Linéale ronde, demi-grasse", texte: "Linéale, normale" },
        image: "Lumière naturelle de la maison, gestes du quotidien, enfants filmés sans mise en scène forcée.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : le moment gardé en entier quand il est tendre, les temps morts coupés."),
        mouvement: { courbe: "standard", animations: ["carte-phrase", "fin"], transitions: "Coupes franches, fondu rare entre deux moments de la journée." },
        son: "Sons réels de la maison et rires au premier plan, musique très basse.",
        sousTitres: { position: "bas", motsMax: null, note: "Seulement là où le son est mauvais." },
        eviter: ["Montrer un enfant en détresse ou en danger pour faire des vues", "Donner l'adresse, l'école ou les habitudes d'un enfant", "Publier un enfant qui n'est pas le sien sans l'accord des parents"],
        sources: [ENFANTS_YOUTUBE],
      },
    ],
  },
  {
    id: "religion-inspiration",
    nom: "Religion et inspiration",
    sousNiches: [
      { id: "message-foi", nom: "Message et enseignement", style: "message-court" },
      { id: "temoignage-foi", nom: "Témoignage et louange", style: "temoignage-louange" },
      { id: "verset-inspiration", nom: "Verset et inspiration du jour", style: "message-court" },
    ],
    styles: [
      {
        id: "message-court",
        nom: "Message court",
        quand: "Un extrait d'enseignement ou un verset expliqué, une seule idée complète, ton respectueux.",
        palette: { accent: "#a16207", clair: "#fdfaf2", sombre: "#1c170a" },
        polices: { titre: "Serif grasse", texte: "Linéale, normale" },
        image: "Visage de celui qui parle en plein cadre vertical, fond calme, référence du texte affichée en clair.",
        rythme: { planMoyen: null, planMax: null, duree: [30, 60], note: "Un guide de clips de prédication vise 30 à 60 s par extrait, une idée complète, avec des sous-titres lisibles sans le son." },
        mouvement: { courbe: "standard", animations: ["accroche", "carte-phrase", "fin"], transitions: "Coupes franches, zoom lent par images clés sur la phrase clé." },
        son: "Voix seule au premier plan, silence gardé après la phrase forte.",
        sousTitres: { position: "bas", motsMax: 3, note: "Deux ou trois mots par ligne, gros et contrastés, noms et références relus à la main." },
        eviter: ["Couper une phrase au point d'en changer le sens", "Une référence de texte fausse ou devinée", "Promettre une guérison ou un gain au nom de la foi"],
        sources: [RELIGION_GUIDE, RELIGION_SOUS_TITRES],
      },
      {
        id: "temoignage-louange",
        nom: "Témoignage et louange",
        quand: "Un témoignage personnel ou un moment de louange filmé dans une assemblée.",
        palette: { accent: "#7c2d12", clair: "#fdf5ee", sombre: "#1e120a" },
        polices: { titre: "Serif élégante", texte: "Linéale, normale" },
        image: "Visages et mains levées sans forcer, lumière réelle du lieu, plans larges de l'assemblée.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : le témoignage gardé dans son ordre, les pauses d'émotion respectées."),
        mouvement: { courbe: "standard", animations: ["carte-phrase", "fin"], transitions: "Coupes franches, fondu rare entre le témoignage et la louange." },
        son: "Voix et chant réels au premier plan, aucun effet par-dessus.",
        sousTitres: { position: "bas", motsMax: null, note: "Paroles du chant seulement si elles sont exactes et autorisées." },
        eviter: ["Filmer des personnes en prière de près sans leur accord", "Une musique de louange publiée sans droit quand elle est protégée"],
        sources: [RELIGION_GUIDE],
      },
    ],
  },
  {
    id: "cinema-series",
    nom: "Cinéma et séries",
    sousNiches: [
      { id: "analyse-film", nom: "Analyse de film", style: "analyse-film" },
      { id: "resume-serie", nom: "Résumé de série ou film", style: "resume-ecran" },
      { id: "critique-cinema", nom: "Critique et avis", style: "analyse-film" },
    ],
    styles: [
      {
        id: "analyse-film",
        nom: "Analyse de film",
        quand: "Expliquer une scène, un choix de caméra ou un thème, avec des extraits courts commentés.",
        palette: { accent: "#991b1b", clair: "#f7f2ee", sombre: "#120c0c" },
        polices: { titre: "Serif grasse, en capitales espacées", texte: "Linéale, normale" },
        image: "Extraits courts entrecoupés d'arrêts sur image et de schémas simples, ton d'essai visuel.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé et aucune durée d'extrait ne rend un usage automatiquement permis : le commentaire doit porter la vidéo."),
        mouvement: { courbe: "standard", animations: ["accroche", "carte-phrase", "grille", "equation", "fin"], transitions: "Coupes franches entre l'extrait et l'explication, zoom par images clés sur le détail analysé." },
        son: "Voix au premier plan, son du film baissé pendant le commentaire.",
        sousTitres: { position: "bas", motsMax: null, note: "Phrases entières, titre du film et année en texte court." },
        eviter: ["Laisser jouer de longues scènes sans commentaire", "Croire qu'un avertissement dans la description donne un droit", "Révéler une fin sans prévenir au début"],
        sources: [CINEMA_DROITS],
      },
      {
        id: "resume-ecran",
        nom: "Résumé à l'écran",
        quand: "Résumer une histoire de film ou de série pour ceux qui veulent la suivre vite, avec avertissement de divulgation.",
        palette: { accent: "#6d28d9", clair: "#f6f2fd", sombre: "#150e24" },
        polices: { titre: "Linéale extra-grasse, en capitales", texte: "Linéale grasse" },
        image: "Images du film en appui de la voix, personnages nommés à l'écran à leur première apparition.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : l'histoire dans l'ordre, chaque retournement dit clairement avant de passer au suivant."),
        mouvement: { courbe: "standard", animations: ["accroche", "carte-phrase", "fiche-chiffre", "chute", "fin"], transitions: "Coupes franches, zoom par images clés sur le personnage dont on parle." },
        son: "Voix au premier plan, son du film presque toujours coupé.",
        sousTitres: { position: "bas", motsMax: null, note: "Noms des personnages en texte court, phrases entières pour la voix." },
        eviter: ["Un résumé qui remplace le film entier image par image", "Oublier l'avertissement de divulgation au début"],
        sources: [CINEMA_DROITS],
      },
    ],
  },
  {
    id: "science-nature",
    nom: "Science et nature",
    sousNiches: [
      { id: "nature-observee", nom: "Nature et animaux sauvages", style: "nature-observee" },
      { id: "science-animee", nom: "Science animée et illustrée", style: "science-illustree" },
      { id: "espace-science", nom: "Espace et univers", style: "science-illustree" },
    ],
    styles: [
      {
        id: "nature-observee",
        nom: "Nature observée",
        quand: "Montrer un animal ou un lieu naturel avec une narration calme et des faits vérifiés.",
        palette: { accent: "#15803d", clair: "#f2f8ee", sombre: "#0a1a0e" },
        polices: { titre: "Serif grasse", texte: "Linéale, normale" },
        image: "Plans longs qui laissent voir le comportement, ralenti sur le geste trop rapide, nom de l'espèce à l'écran.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : l'action posée sur le mot clé de la narration, le reste du plan laissé respirer."),
        mouvement: { courbe: "standard", animations: ["accroche", "carte-phrase", "fiche-chiffre", "grille", "fin"], transitions: "Coupes franches, zoom lent par images clés, carte simple pour le lieu de vie." },
        son: "Ambiance naturelle reconstruite avec soin, jamais le cri d'une espèce sur l'image d'une autre, musique sous la voix.",
        sousTitres: { position: "bas", motsMax: null, note: "Nom de l'espèce et du lieu en texte court, phrases entières pour la narration." },
        eviter: ["La mauvaise espèce sur une image ou un son", "Des images de documentaire télé reprises sans droit", "Un comportement présenté comme certain quand il est seulement supposé"],
        sources: [NATURE_GUIDE, NATURE_SON],
      },
      {
        id: "science-illustree",
        nom: "Science illustrée",
        quand: "Expliquer un phénomène invisible ou immense avec dessins, schémas et comparaisons d'échelle.",
        palette: { accent: "#0369a1", clair: "#eef6fb", sombre: "#081826" },
        polices: { titre: "Linéale ronde, grasse", texte: "Linéale, normale" },
        image: "Illustrations simples et constantes, une métaphore visuelle par idée, échelles comparées à des objets connus.",
        rythme: sansChiffre("Pas de chiffre de rythme sourcé : la voix enregistrée d'abord, les images calées sur elle, une idée par plan."),
        mouvement: { courbe: "standard", animations: ["accroche", "fiche-chiffre", "grille", "equation", "carte-phrase", "fin"], transitions: "Coupes franches, éléments qui apparaissent un par un dans l'ordre de l'explication." },
        son: "Voix au premier plan, musique et petits sons qui suivent les images sans couvrir les mots.",
        sousTitres: { position: "bas", motsMax: null, note: "Phrases entières, chaque chiffre avec sa source en texte court." },
        eviter: ["Simplifier au point de dire quelque chose de faux", "Un chiffre sans source ni date", "Copier les personnages ou le style d'une chaîne connue"],
        sources: [SCIENCE_PROCESSUS, KULGEMEYER],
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
