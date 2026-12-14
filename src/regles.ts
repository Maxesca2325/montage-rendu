// Règles de montage et de motion design tirées de ce que les grands monteurs, motion designers
// et plateformes ont écrit eux-mêmes (recherche du 14 déc. 2026, voulue par Max).
//
// Chaque règle garde sa source. « controle » dit comment elle est appliquée :
// - "auto"   : vérifiée par controlerProjet() avant le rendu ;
// - "pack"   : appliquée dans les animations des packs (courbes, durées) ;
// - "ia"     : consigne pour l'IA qui monte (via MCP), pas mesurable dans le fichier ;
// - "rendu"  : à appliquer au moment du rendu (son, image).
// Quand la source ne donne pas de chiffre, « chiffre » vaut null : on n'en invente pas.

// Import de type seulement : ce fichier est aussi lu directement par Node (scripts/verifier.mjs).
import type { Projet } from "./projet";

const FPS = 30; // même valeur que FPS dans projet.ts
const dureeTotale = (p: Projet) =>
  Math.max(
    p.plans.reduce((t, x) => t + x.duree, 0),
    p.calques.reduce((t, c) => Math.max(t, c.debut + c.duree), 0),
  );

export type Regle = {
  id: string;
  domaine: string;
  regle: string;
  chiffre: string | null;
  source: string;
  lien: string;
  controle: "auto" | "pack" | "ia" | "rendu";
};

export const REGLES: Regle[] = [
  // Montage et rétention sur YouTube
  {
    id: "premiere-minute",
    domaine: "YouTube, vidéos longues",
    regle: "La première minute est la plus importante : c'est là que la plupart des spectateurs partent. Montre, ne raconte pas ce qui va arriver.",
    chiffre: null,
    source: "MrBeast, How to succeed in MrBeast production (document interne, 2024)",
    lien: "https://www.alexanderjarvis.com/memo-how-to-succeed-in-mrbeast-production/",
    controle: "ia",
  },
  {
    id: "relance-3-6",
    domaine: "YouTube, vidéos longues",
    regle: "Relancer l'attention vers 3 minutes puis vers 6 minutes ; entre 3 et 6 minutes, des changements de scène rapides et un contenu simple.",
    chiffre: "3 min et 6 min",
    source: "MrBeast, How to succeed in MrBeast production",
    lien: "https://www.alexanderjarvis.com/memo-how-to-succeed-in-mrbeast-production/",
    controle: "ia",
  },
  {
    id: "fin-abrupte",
    domaine: "YouTube, vidéos longues",
    regle: "Ne jamais annoncer la fin, sauf pour faire monter la récompense ; finir net, sur une vraie récompense.",
    chiffre: null,
    source: "MrBeast, How to succeed in MrBeast production",
    lien: "https://www.alexanderjarvis.com/memo-how-to-succeed-in-mrbeast-production/",
    controle: "ia",
  },
  {
    id: "promesse-miniature",
    domaine: "YouTube, toutes niches",
    regle: "L'ouverture tient tout de suite la promesse du titre et de la miniature.",
    chiffre: null,
    source: "MrBeast ; Paddy Galloway, The New Rules of YouTube (2025)",
    lien: "https://thetranscriptdesk.substack.com/p/the-new-rules-of-youtube-2025-edited",
    controle: "ia",
  },
  {
    id: "7-et-30-secondes",
    domaine: "YouTube, vidéos longues",
    regle: "Les 7 premières secondes posent le contexte, sans trop en dire ; un nouveau crochet arrive avant 30 secondes.",
    chiffre: "7 s, puis 30 s",
    source: "Paddy Galloway (stratège de MrBeast), The New Rules of YouTube (2025)",
    lien: "https://thetranscriptdesk.substack.com/p/the-new-rules-of-youtube-2025-edited",
    controle: "ia",
  },
  {
    id: "une-seconde",
    domaine: "Shorts",
    regle: "Sur les Shorts, on a une seconde pour accrocher : ouvrir sur le choc ou la surprise.",
    chiffre: "1 s",
    source: "Jenny Hoyos, avec Todd Sherman (YouTube Shorts), blog officiel YouTube, 28 janv. 2025",
    lien: "https://blog.youtube/creator-and-artist-stories/youtube-shorts-deep-dive/",
    controle: "ia",
  },
  {
    id: "shorts-3-minutes",
    domaine: "Shorts",
    regle: "Un Short vertical ou carré dure 3 minutes au plus.",
    chiffre: "180 s",
    source: "Aide YouTube, Understand three-minute YouTube Shorts",
    lien: "https://support.google.com/youtube/answer/15424877",
    controle: "auto",
  },
  {
    id: "shorts-musique",
    domaine: "Shorts",
    regle: "Un Short de plus d'une minute avec une réclamation de droits d'auteur est bloqué ; la musique est limitée à 90 s pour la plupart des titres.",
    chiffre: "60 s, 90 s",
    source: "Aide YouTube, Understand three-minute YouTube Shorts",
    lien: "https://support.google.com/youtube/answer/15424877",
    controle: "auto",
  },

  // Montage classique
  {
    id: "regle-des-six",
    domaine: "Montage, toutes niches",
    regle: "Une coupe sert d'abord l'émotion, puis l'histoire, le rythme, le regard, l'axe à l'écran et l'espace. Si on doit sacrifier, on part du bas de la liste.",
    chiffre: "51 %, 23 %, 10 %, 7 %, 5 %, 4 %",
    source: "Walter Murch, In the Blink of an Eye (règle des six)",
    lien: "https://wikis.utexas.edu/display/rtf318/Murch%27s+Rule+of+Six",
    controle: "ia",
  },
  {
    id: "emotion-temps",
    domaine: "Montage, toutes niches",
    regle: "Une émotion a besoin de temps : décider combien de temps on lui donne, et faire durer la descente plus que la montée quand il le faut.",
    chiffre: "exemple cité : 15 s de montée, le double en descente",
    source: "Tony Zhou, Every Frame a Painting, How Does an Editor Think and Feel?",
    lien: "https://amara.org/videos/Tt7aIg1zgWXQ/info/how-does-an-editor-think-and-feel",
    controle: "ia",
  },

  // Motion design
  {
    id: "principes-animation",
    domaine: "Motion design",
    regle: "Anticipation, ralenti au début et à la fin, arcs, suivi et chevauchement, exagération : les principes de Disney rendent un mouvement vivant.",
    chiffre: null,
    source: "John Lasseter, Principles of Traditional Animation Applied to 3D Computer Animation, SIGGRAPH 1987 (d'après Thomas et Johnston)",
    lien: "https://education.siggraph.org/static/HyperGraph/animation/character_animation/principles/prin_trad_anim.htm",
    controle: "pack",
  },
  {
    id: "courbes",
    domaine: "Motion design",
    regle: "Ce qui entre décélère, ce qui sort accélère ; éviter le mouvement linéaire.",
    chiffre: "entrée (0.05, 0.7, 0.1, 1), sortie (0.3, 0, 0.8, 0.15), standard (0.2, 0, 0, 1)",
    source: "Google, Material Design 3, jetons de mouvement ; Paul Lewis, web.dev, The basics of easing",
    lien: "https://github.com/material-components/material-components-android/blob/master/docs/theming/Motion.md",
    controle: "pack",
  },
  {
    id: "durees",
    domaine: "Motion design",
    regle: "La durée grandit avec la distance parcourue et la surface animée.",
    chiffre: "de 50 ms à 1000 ms",
    source: "Google, Material Design 3, jetons de durée",
    lien: "https://github.com/material-components/material-components-android/blob/master/docs/theming/Motion.md",
    controle: "pack",
  },
  {
    id: "mouvement-utile",
    domaine: "Motion design",
    regle: "Animer avec un but, jamais pour décorer ; une animation brève et précise passe mieux qu'une animation voyante.",
    chiffre: null,
    source: "Apple, Human Interface Guidelines, Motion",
    lien: "https://developer.apple.com/design/human-interface-guidelines/motion",
    controle: "ia",
  },
  {
    id: "oscillation",
    domaine: "Motion design",
    regle: "Éviter un objet qui oscille longtemps autour de 0,2 Hz : c'est la fréquence qui gêne le plus.",
    chiffre: "0,2 Hz",
    source: "Apple, Human Interface Guidelines, Motion (visionOS)",
    lien: "https://developer.apple.com/design/human-interface-guidelines/motion",
    controle: "pack",
  },

  // Sous-titres
  {
    id: "st-duree-min",
    domaine: "Sous-titres",
    regle: "Un sous-titre reste au moins 5/6 de seconde, réservé aux sous-titres d'un ou deux mots.",
    chiffre: "0,83 s",
    source: "Netflix, Timed Text Style Guide",
    lien: "https://partnerhelp.netflixstudios.com/hc/en-us/articles/215758617",
    controle: "auto",
  },
  {
    id: "st-duree-max",
    domaine: "Sous-titres",
    regle: "Un sous-titre reste 7 secondes au plus.",
    chiffre: "7 s",
    source: "Netflix, Timed Text Style Guide",
    lien: "https://partnerhelp.netflixstudios.com/hc/en-us/articles/215758617",
    controle: "auto",
  },
  {
    id: "st-lignes",
    domaine: "Sous-titres",
    regle: "Deux lignes au plus, d'environ 42 caractères ; couper après la ponctuation, jamais entre un nom et son article.",
    chiffre: "2 lignes de 42",
    source: "Netflix, Timed Text Style Guide et limite de caractères",
    lien: "https://partnerhelp.netflixstudios.com/hc/en-us/articles/215274938",
    controle: "auto",
  },
  {
    id: "st-ecart",
    domaine: "Sous-titres",
    regle: "Entre deux sous-titres : 2 images d'écart, ou une demi-seconde et plus, rien entre les deux.",
    chiffre: "2 images ou 0,5 s",
    source: "Netflix, Subtitle Timing Guidelines",
    lien: "https://partnerhelp.netflixstudios.com/hc/en-us/articles/360051554394",
    controle: "auto",
  },
  {
    id: "st-vitesse-texte",
    domaine: "Réseaux, pubs",
    regle: "Pour le texte à l'écran, afficher de 5 à 10 mots par seconde au plus.",
    chiffre: "10 mots/s au plus",
    source: "TikTok for Business, Creative best practices",
    lien: "https://ads.tiktok.com/help/article/creative-best-practices",
    controle: "auto",
  },
  {
    id: "st-vitesse-lecture-fr",
    domaine: "Sous-titres",
    regle: "Vitesse de lecture des sous-titres en français : pas de chiffre trouvé dans une source officielle accessible.",
    chiffre: null,
    source: "Recherche du 14 déc. 2026",
    lien: "https://partnerhelp.netflixstudios.com/hc/en-us/articles/215274938",
    controle: "ia",
  },

  // Réseaux et publicité
  {
    id: "tiktok-3-6",
    domaine: "Réseaux, pubs",
    regle: "Annoncer la promesse dans les 3 premières secondes et soigner l'accroche dans les 6 premières ; vertical 9:16, au moins 720p, son ou musique.",
    chiffre: "3 s, 6 s",
    source: "TikTok for Business, Creative best practices",
    lien: "https://ads.tiktok.com/help/article/creative-best-practices",
    controle: "ia",
  },
  {
    id: "meta-5-secondes",
    domaine: "Pubs",
    regle: "Montrer la marque et le message principal dans les 5 premières secondes, avec l'image et le son ; parole et musique ensemble.",
    chiffre: "5 s",
    source: "Meta, conseils Reels pour les annonceurs (repris par Social Media Today)",
    lien: "https://www.socialmediatoday.com/news/meta-shares-reels-tips-for-marketers/806808/",
    controle: "ia",
  },
  {
    id: "meta-marque-25",
    domaine: "Pubs",
    regle: "En pub à réponse directe, la marque est présente, mais pas plus de 25 % de la durée.",
    chiffre: "25 %",
    source: "Meta, conseils Reels pour les annonceurs (repris par Social Media Today)",
    lien: "https://www.socialmediatoday.com/news/meta-shares-reels-tips-for-marketers/806808/",
    controle: "auto",
  },
  {
    id: "abcd",
    domaine: "Pubs",
    regle: "Entrer tout de suite dans l'histoire, marque dès le début et tout du long, des personnes à l'écran, un message simple, un appel à l'action dit à l'écran et à la voix.",
    chiffre: null,
    source: "Google et YouTube, ABCDs of effective video ads",
    lien: "https://support.google.com/google-ads/answer/14783551",
    controle: "ia",
  },

  // Par niche (ce que les monteurs et créateurs de chaque niche ont dit eux-mêmes)
  { id: "vlog", domaine: "Vlog", regle: "Monter dans l'ordre chronologique d'abord, réorganiser ensuite ; presque que des coupes franches.", chiffre: null, source: "Casey Neistat, entretien PremiumBeat", lien: "https://www.premiumbeat.com/blog/casey-neistat-creative-video-content/", controle: "ia" },
  { id: "test-tech", domaine: "Tests tech", regle: "Le test est presque entièrement écrit à l'avance ; titre et miniature font au moins la moitié de l'histoire.", chiffre: null, source: "Marques Brownlee (MKBHD), entretien Stratechery 2024", lien: "https://stratechery.com/2024/an-interview-with-marques-brownlee-mkbhd-about-being-a-youtube-star/", controle: "ia" },
  { id: "style-propre", domaine: "YouTube, toutes niches", regle: "Garder un style de montage reconnaissable plutôt que suivre les tendances de la plateforme.", chiffre: null, source: "Mariah Zenk, monteuse principale de MKBHD (Tubefilter)", lien: "https://www.tubefilter.com/?p=194324", controle: "ia" },
  { id: "cuisine", domaine: "Cuisine", regle: "Ouvrir sur le plat fini, et mettre un moment qui fait saliver (fromage qui file, chocolat coulant) dans chaque vidéo.", chiffre: "environ 90 s par vidéo", source: "Productrices de Tasty, CNBC 2017", lien: "https://www.cnbc.com/2017/07/27/why-buzzfeeds-tasty-food-videos-are-so-addictive.html", controle: "ia" },
  { id: "education", domaine: "Éducation", regle: "Vérifier chaque fait : une explication claire mais fausse laisse le public sûr de lui et plus mal informé.", chiffre: null, source: "Kulgemeyer et Wittwer, étude sur les vidéos d'explication en physique, 2022", lien: "https://pmc.ncbi.nlm.nih.gov/articles/PMC8932681/", controle: "ia" },
  { id: "clip-musical", domaine: "Clips musicaux", regle: "Placer les coupes sur les paroles d'abord, ajouter les coupes sur le temps à la fin ; casser le rythme exprès de temps en temps, laisser respirer, chaque coupe a une intention.", chiffre: null, source: "Ian McLaughlin, Tyler Hurst, Felix Brady, Lucas Moesch (LBB Online)", lien: "https://lbbonline.com/news/more-than-just-cutting-to-the-beat-the-nuance-of-editing-music-videos", controle: "ia" },
  { id: "gaming-humour", domaine: "Gaming, humour", regle: "Couper les temps morts, garder une courte pause avant la chute, zoomer sur ce que le joueur a raté, appuyer la blague avec une musique ou un arrêt sur image.", chiffre: null, source: "Analyse du montage de Neebs Gaming (Creator Handbook, auteur Tom Grennell)", lien: "https://www.creatorhandbook.net/how-neebs-gaming-edits-videos-to-make-them-funnier-and-how-you-can-too/", controle: "ia" },

  { id: "sport", domaine: "Sport", regle: "Le public connaît souvent déjà le résultat : l'histoire, c'est le pourquoi et le comment, pas le score ni les statistiques seules.", chiffre: null, source: "Michael Mahaffie, monteur de Starting 5 (Netflix), No Film School", lien: "https://nofilmschool.com/michael-mahaffie", controle: "ia" },
  { id: "mariage", domaine: "Mariage", regle: "Règle des 30 secondes : ouvrir sur le moment le plus fort, pas sur le début de la journée ; ne pas forcer l'histoire.", chiffre: "30 s ; film résumé de 3 à 6 min, jusqu'à 10", source: "White in Revery (Kristine et Calen Rhome), Musicbed", lien: "https://wpengine.fm.co/musicbed/filmmaking/editing/white-in-reverys-survival-guide-for-editing-wedding-films/", controle: "ia" },
  { id: "immobilier", domaine: "Immobilier", regle: "Moins de 3 minutes, jamais plus de 8 ; plans larges pour voir toute la pièce, seulement les points forts, l'appel à l'action dès le début, de petits mouvements de caméra.", chiffre: "3 min, 8 min au plus", source: "Michael Maher, PremiumBeat", lien: "https://www.premiumbeat.com/blog/how-to-shoot-cinematic-real-estate-videos/", controle: "ia" },
  { id: "beaute", domaine: "Beauté", regle: "Pour une transformation, bouger les mains vite pour cacher la coupe, retirer un dixième de seconde pour caler les deux plans, garder le visage au même endroit de l'image.", chiffre: "0,1 s", source: "Sydney Morgan, blog officiel YouTube, 27 avril 2023", lien: "https://blog.youtube/creator-and-artist-stories/how-sydney-morgan-creates-the-smoothest-makeup-transformations", controle: "ia" },
  { id: "fitness", domaine: "Fitness", regle: "Regarder la caméra tout le temps, image stable, musique libre de droits pour éviter les réclamations.", chiffre: null, source: "Christina Libertini, directrice de la création de Mindbody", lien: "https://www.mindbodyonline.com/en-gb/business/education/blog/tips-filming-pre-recorded-workout-videos-expert", controle: "ia" },
  // Technique
  {
    id: "zone-graphique",
    domaine: "Technique",
    regle: "Garder textes et logos à 5 % au moins de chaque bord (zone graphique), l'action à 3,5 %.",
    chiffre: "5 % et 3,5 %",
    source: "EBU R 95, Safe areas for 16:9 television production (2017)",
    lien: "https://tech.ebu.ch/docs/r/r095.pdf",
    controle: "pack",
  },
  {
    id: "zones-plateformes",
    domaine: "Technique",
    regle: "Zones cachées par l'interface de Shorts, Reels et TikTok : aucun chiffre publié par les plateformes elles-mêmes n'a été trouvé.",
    chiffre: null,
    source: "Recherche du 14 déc. 2026 ; TikTok dit seulement de rester dans la zone sûre de l'interface",
    lien: "https://ads.tiktok.com/help/article/creative-best-practices",
    controle: "ia",
  },
  {
    id: "flashs",
    domaine: "Accessibilité",
    regle: "Jamais plus de 3 flashs par seconde (risque de crise d'épilepsie).",
    chiffre: "3 flashs/s",
    source: "W3C, WCAG 2.2, critère 2.3.1",
    lien: "https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html",
    controle: "auto",
  },
  {
    id: "son-pic",
    domaine: "Son",
    regle: "Le son ne dépasse jamais -1 dBTP en crête ; la diffusion télé vise -23 LUFS. Pour YouTube, pas de cible officielle trouvée.",
    chiffre: "-1 dBTP, -23 LUFS (télé)",
    source: "EBU R 128",
    lien: "https://tech.ebu.ch/docs/r/r128-2014.pdf",
    controle: "rendu",
  },
];

/** Courbes Material Design 3, pour les animations des packs (règle « courbes »). */
export const COURBES = {
  entree: [0.05, 0.7, 0.1, 1],
  sortie: [0.3, 0, 0.8, 0.15],
  standard: [0.2, 0, 0, 1],
} as const;

export type Avertissement = { niveau: "erreur" | "attention"; regle: string; message: string };

const s = (n: number) => `${String(Math.round(n * 100) / 100).replace(".", ",")} s`;

/** Contrôle avant le rendu : les règles mesurables dans le fichier du projet. */
export const controlerProjet = (projet: Projet): Avertissement[] => {
  const a: Avertissement[] = [];
  const total = dureeTotale(projet);
  const image = 1 / FPS;

  if (projet.format === "9:16" && total > 180) {
    a.push({ niveau: "attention", regle: "shorts-3-minutes", message: `La vidéo verticale dure ${s(total)} : au-delà de 180 s, YouTube ne la classe plus en Short.` });
  }
  const sons = projet.calques.filter((c) => c.type === "son");
  if (projet.format === "9:16" && total > 60 && sons.length) {
    a.push({ niveau: "attention", regle: "shorts-musique", message: "Short de plus d'une minute avec un son ajouté : une réclamation de droits le bloquerait. Utilise un son libre de droits." });
  }
  for (const son of sons) {
    if (projet.format === "9:16" && son.duree > 90) {
      a.push({ niveau: "attention", regle: "shorts-musique", message: `Un son dure ${s(son.duree)} : dans un Short, la plupart des musiques sont limitées à 90 s.` });
    }
  }

  const sousTitres = projet.calques
    .filter((c) => c.type === "sous-titre")
    .sort((x, y) => x.debut - y.debut);
  sousTitres.forEach((st, i) => {
    const debut = `Le sous-titre « ${st.texte.slice(0, 30)} » (${s(st.debut)})`;
    if (st.duree < 5 / 6 - 1e-6) a.push({ niveau: "attention", regle: "st-duree-min", message: `${debut} reste ${s(st.duree)} : 0,83 s au moins.` });
    if (st.duree > 7) a.push({ niveau: "attention", regle: "st-duree-max", message: `${debut} reste ${s(st.duree)} : 7 s au plus.` });
    if (st.texte.length > 84) a.push({ niveau: "attention", regle: "st-lignes", message: `${debut} fait ${st.texte.length} caractères : plus de 2 lignes de 42.` });
    const mots = st.texte.trim().split(/\s+/).length;
    if (mots / st.duree > 10) a.push({ niveau: "attention", regle: "st-vitesse-texte", message: `${debut} affiche ${Math.round(mots / st.duree)} mots par seconde : 10 au plus.` });
    const suivant = sousTitres[i + 1];
    if (suivant) {
      const ecart = suivant.debut - (st.debut + st.duree);
      if (ecart < 2 * image - 1e-6) {
        a.push({ niveau: "attention", regle: "st-ecart", message: `${debut} touche ou chevauche le suivant : laisse 2 images d'écart.` });
      } else if (ecart > 2 * image + 1e-6 && ecart < 0.5 - 1e-6) {
        a.push({ niveau: "attention", regle: "st-ecart", message: `${debut} laisse ${s(ecart)} avant le suivant : colle-les à 2 images ou laisse 0,5 s.` });
      }
    }
  });

  // Flashs : un fond qui alterne à chaque mot fait 2 changements par flash (WCAG 2.3.1).
  for (const p of projet.plans) {
    if (p.contenu.type !== "animation" || p.contenu.animation !== "coupes-rapides") continue;
    const mots = Array.isArray(p.contenu.reglages.mots) ? (p.contenu.reglages.mots as unknown[]).length : 0;
    if (mots > 1 && p.duree / mots < 1 / 6) {
      a.push({ niveau: "erreur", regle: "flashs", message: `Les coupes rapides changent de fond toutes les ${s(p.duree / mots)} : plus de 3 flashs par seconde. Allonge le plan ou retire des mots.` });
    }
  }
  let suiteCourte = 0;
  for (const p of projet.plans) {
    suiteCourte = p.duree < 1 / 6 ? suiteCourte + 1 : 0;
    if (suiteCourte === 3) {
      a.push({ niveau: "attention", regle: "flashs", message: "Trois plans de suite durent moins de 1/6 s : vérifie qu'ils ne font pas plus de 3 flashs par seconde." });
    }
  }

  const marque = projet.plans
    .filter((p) => p.contenu.type === "animation" && p.contenu.animation === "logo-clignote")
    .reduce((t, p) => t + p.duree, 0);
  if (total > 0 && marque / total > 0.25) {
    a.push({ niveau: "attention", regle: "meta-marque-25", message: `Le logo occupe ${Math.round((marque / total) * 100)} % de la vidéo : en pub, 25 % au plus.` });
  }
  return a;
};
