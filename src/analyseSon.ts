// Étape 8 : coupes sur la musique et coupe des silences.
//
// Analyse du son en fonctions pures, sans envoi sur un serveur : l'éditeur décode le
// fichier sur le téléphone (Web Audio) et donne ici les échantillons d'un canal.
// Les mêmes fonctions sont testées par scripts/test-analyse-son.mjs sur un signal
// synthétique dont on connaît les silences et les temps.
//
// Les valeurs par défaut ci-dessous sont des choix techniques modifiables par Max
// dans l'éditeur. Ce ne sont pas des règles sourcées et elles ne bloquent rien.

export type Segment = { debut: number; fin: number };

const arrondi3 = (n: number) => Math.round(n * 1000) / 1000;

/** Niveau moyen (RMS) par fenêtre, en secondes. Renvoie aussi la durée d'une fenêtre. */
export const niveaux = (
  echantillons: Float32Array,
  frequence: number,
  fenetre = 0.01,
): { rms: Float32Array; pas: number } => {
  const taille = Math.max(1, Math.round(frequence * fenetre));
  const nombre = Math.max(1, Math.ceil(echantillons.length / taille));
  const rms = new Float32Array(nombre);
  for (let i = 0; i < nombre; i++) {
    let somme = 0;
    const debut = i * taille;
    const fin = Math.min(echantillons.length, debut + taille);
    for (let j = debut; j < fin; j++) somme += echantillons[j] * echantillons[j];
    rms[i] = Math.sqrt(somme / Math.max(1, fin - debut));
  }
  return { rms, pas: taille / frequence };
};

export type ReglagesSilences = {
  /** Seuil de silence, en fraction du niveau le plus fort du fichier (0 à 1). */
  seuilRelatif?: number;
  /** Un silence plus court que cette durée, en secondes, est gardé tel quel. */
  dureeMin?: number;
  /** Respiration gardée de chaque côté de la voix, en secondes. */
  marge?: number;
};

/**
 * Trouve les parties à garder : tout ce qui n'est pas un long silence.
 * Un silence est une suite de fenêtres sous le seuil, longue d'au moins dureeMin.
 * La marge élargit chaque partie gardée pour ne pas couper le souffle des mots.
 */
export const segmentsSansSilences = (
  echantillons: Float32Array,
  frequence: number,
  reglages: ReglagesSilences = {},
): { gardes: Segment[]; silences: Segment[]; duree: number } => {
  const seuilRelatif = reglages.seuilRelatif ?? 0.08;
  const dureeMin = reglages.dureeMin ?? 0.6;
  const marge = reglages.marge ?? 0.15;
  const duree = echantillons.length / frequence;
  const { rms, pas } = niveaux(echantillons, frequence);
  let max = 0;
  for (const v of rms) if (v > max) max = v;
  if (max === 0) return { gardes: [], silences: [{ debut: 0, fin: arrondi3(duree) }], duree };

  const seuil = max * seuilRelatif;
  // Suites de fenêtres silencieuses assez longues pour être coupées.
  const silences: Segment[] = [];
  let debutSuite = -1;
  for (let i = 0; i <= rms.length; i++) {
    const silencieux = i < rms.length && rms[i] < seuil;
    if (silencieux && debutSuite < 0) debutSuite = i;
    if (!silencieux && debutSuite >= 0) {
      const debut = debutSuite * pas;
      const fin = Math.min(duree, i * pas);
      if (fin - debut >= dureeMin) silences.push({ debut, fin });
      debutSuite = -1;
    }
  }

  // Parties gardées : entre les silences, élargies de la marge, puis fusionnées.
  const gardes: Segment[] = [];
  let curseur = 0;
  for (const s of [...silences, { debut: duree, fin: duree }]) {
    if (curseur >= duree) break;
    const debut = Math.max(0, curseur === 0 ? 0 : curseur - marge);
    const fin = Math.min(duree, s.debut + (s.debut >= duree ? 0 : marge));
    if (fin - debut > 0.05) gardes.push({ debut, fin });
    curseur = s.fin;
  }
  const fusionnes: Segment[] = [];
  for (const g of gardes) {
    const dernier = fusionnes[fusionnes.length - 1];
    if (dernier && g.debut <= dernier.fin) dernier.fin = Math.max(dernier.fin, g.fin);
    else fusionnes.push({ ...g });
  }
  return {
    gardes: fusionnes.map((g) => ({ debut: arrondi3(g.debut), fin: arrondi3(g.fin) })),
    silences: silences.map((s) => ({ debut: arrondi3(s.debut), fin: arrondi3(s.fin) })),
    duree: arrondi3(duree),
  };
};

export type ReglagesTemps = {
  /** Sensibilité : plus le nombre est petit, plus on garde de temps. Choix technique. */
  sensibilite?: number;
  /** Écart minimal entre deux temps gardés, en secondes. Choix technique. */
  ecartMin?: number;
};

/**
 * Trouve les temps forts de la musique : les moments où l'énergie monte d'un coup
 * (coup de batterie, note attaquée). On mesure la hausse d'énergie d'une fenêtre à
 * l'autre, puis on garde les pics nettement au-dessus de la hausse moyenne locale.
 */
export const detecterTemps = (
  echantillons: Float32Array,
  frequence: number,
  reglages: ReglagesTemps = {},
): number[] => {
  const sensibilite = reglages.sensibilite ?? 1.6;
  const ecartMin = reglages.ecartMin ?? 0.25;
  const { rms, pas } = niveaux(echantillons, frequence, 0.01);
  if (rms.length < 10) return [];

  // Hausse d'énergie positive, lissée sur 3 fenêtres pour éviter le bruit.
  const flux = new Float32Array(rms.length);
  for (let i = 1; i < rms.length; i++) flux[i] = Math.max(0, rms[i] - rms[i - 1]);
  const lisse = new Float32Array(rms.length);
  for (let i = 0; i < rms.length; i++) {
    lisse[i] = (flux[i] + (flux[i - 1] ?? 0) + (flux[i - 2] ?? 0)) / 3;
  }

  // Seuil local : moyenne des hausses sur environ 1 seconde autour, fois la sensibilité,
  // avec un plancher lié au niveau le plus fort pour ignorer les passages presque muets.
  let maxRms = 0;
  for (const v of rms) if (v > maxRms) maxRms = v;
  const plancher = maxRms * 0.04;
  const rayon = Math.max(5, Math.round(0.5 / pas));
  const temps: number[] = [];
  let dernier = -Infinity;
  for (let i = 1; i < lisse.length - 1; i++) {
    const t = i * pas;
    if (t - dernier < ecartMin) continue;
    if (lisse[i] < plancher) continue;
    if (lisse[i] < lisse[i - 1] || lisse[i] < lisse[i + 1]) continue;
    let somme = 0;
    let compte = 0;
    for (let j = Math.max(0, i - rayon); j <= Math.min(lisse.length - 1, i + rayon); j++) {
      somme += lisse[j];
      compte++;
    }
    const moyenne = somme / compte;
    if (lisse[i] > moyenne * sensibilite) {
      temps.push(arrondi3(t));
      dernier = t;
    }
  }
  return temps;
};

/**
 * Aligne les coupes entre plans sur les temps les plus proches.
 * durees : durée de chaque plan. temps : moments des temps forts dans le projet.
 * tolerance : on ne bouge une coupe que si un temps est à cette distance au plus.
 * Chaque plan garde au moins dureeMinPlan secondes, et l'ordre ne change jamais.
 */
export const alignerCoupes = (
  durees: number[],
  temps: number[],
  tolerance = 0.35,
  dureeMinPlan = 0.2,
): number[] => {
  if (!durees.length || !temps.length) return [...durees];
  const triees = [...temps].sort((a, b) => a - b);
  const bornes: number[] = [];
  let curseur = 0;
  for (let i = 0; i < durees.length - 1; i++) {
    curseur += durees[i];
    let meilleur: number | null = null;
    for (const t of triees) {
      if (Math.abs(t - curseur) <= tolerance && (meilleur === null || Math.abs(t - curseur) < Math.abs(meilleur - curseur))) {
        meilleur = t;
      }
    }
    const avant = bornes.length ? bornes[bornes.length - 1] : 0;
    bornes.push(meilleur !== null && meilleur - avant >= dureeMinPlan ? meilleur : curseur);
  }
  const total = durees.reduce((a, b) => a + b, 0);
  const nouvelles: number[] = [];
  let avant = 0;
  for (const borne of [...bornes, total]) {
    nouvelles.push(arrondi3(Math.max(dureeMinPlan, borne - avant)));
    avant = borne;
  }
  return nouvelles;
};
