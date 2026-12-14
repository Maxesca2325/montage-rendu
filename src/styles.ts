// Fiches de styles par niche et sous-niche (étape 4 du plan, première série).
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
      { id: "comparatif", nom: "Comparatif", style: "studio" },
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
    ],
  },
  {
    id: "gaming",
    nom: "Gaming",
    sousNiches: [
      { id: "moments-droles", nom: "Moments drôles", style: "comique" },
      { id: "guide-jeu", nom: "Guide et astuces", style: "guide" },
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
