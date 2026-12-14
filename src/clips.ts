// Étape 11 : d'une vidéo longue vers des clips courts, et changement de format.
//
// Fonctions pures, sans envoi sur un serveur : l'éditeur (sur le téléphone) et le
// serveur MCP les partagent. Un clip est un nouveau projet séparé qui pointe vers
// le même fichier vidéo avec debutSource et la durée du segment. Le projet
// d'origine n'est jamais modifié ni supprimé, et aucun fichier vidéo n'est
// découpé sur le téléphone : le rendu MP4 reste par le workflow existant.
//
// Tous les moments de segment sont en secondes depuis le début du plan vidéo
// choisi, dans le temps du projet (donc déjà divisés par la vitesse du plan).
// Les durées par défaut ci-dessous sont des choix techniques modifiables par
// Max dans l'éditeur. Ce ne sont pas des règles sourcées et elles ne bloquent rien.

import type { Calque, FondRecadrage, Plan, Projet } from "./projet";

export type SegmentClip = { debut: number; fin: number };
export type CandidatClip = SegmentClip & { raison: string };

const arrondi3 = (n: number) => Math.round(n * 1000) / 1000;
const borne = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/**
 * Nettoie une liste de segments : bornés à la durée disponible, triés, sans
 * chevauchement (les segments qui se touchent fusionnent), trop courts retirés.
 */
export const normaliserSegments = (
  segments: SegmentClip[],
  dureeDisponible: number,
  dureeMin = 0.5,
): SegmentClip[] => {
  const propres = segments
    .map((s) => ({ debut: borne(s.debut, 0, dureeDisponible), fin: borne(s.fin, 0, dureeDisponible) }))
    .filter((s) => s.fin - s.debut >= dureeMin)
    .sort((a, b) => a.debut - b.debut);
  const fusionnes: SegmentClip[] = [];
  for (const s of propres) {
    const dernier = fusionnes[fusionnes.length - 1];
    if (dernier && s.debut <= dernier.fin) dernier.fin = Math.max(dernier.fin, s.fin);
    else fusionnes.push({ ...s });
  }
  return fusionnes.map((s) => ({ debut: arrondi3(s.debut), fin: arrondi3(s.fin) }));
};

export type ReglagesCandidats = {
  /** Durée maximale d'un clip proposé, en secondes. Choix technique. */
  dureeMax?: number;
  /** Durée minimale d'un clip proposé, en secondes. Choix technique. */
  dureeMin?: number;
};

/** Coupe un segment trop long en morceaux d'au plus dureeMax, le plus égaux possible. */
const couperLong = (s: SegmentClip, dureeMax: number): SegmentClip[] => {
  const duree = s.fin - s.debut;
  if (duree <= dureeMax) return [s];
  const morceaux = Math.ceil(duree / dureeMax);
  const pas = duree / morceaux;
  return Array.from({ length: morceaux }, (_, i) => ({
    debut: s.debut + i * pas,
    fin: i === morceaux - 1 ? s.fin : s.debut + (i + 1) * pas,
  }));
};

/**
 * Candidats depuis les parties parlées (silences retirés, étape 8) : les parties
 * proches sont regroupées en un clip tant que la durée maximale n'est pas dépassée.
 * Un clip trop court est fusionné avec le suivant quand c'est possible.
 */
export const candidatsDepuisPartiesParlees = (
  parties: SegmentClip[],
  reglages: ReglagesCandidats = {},
): CandidatClip[] => {
  const dureeMax = reglages.dureeMax ?? 60;
  const dureeMin = reglages.dureeMin ?? 5;
  const triees = [...parties].filter((p) => p.fin > p.debut).sort((a, b) => a.debut - b.debut);
  const groupes: SegmentClip[] = [];
  for (const p of triees) {
    const dernier = groupes[groupes.length - 1];
    if (dernier && p.fin - dernier.debut <= dureeMax) dernier.fin = Math.max(dernier.fin, p.fin);
    else groupes.push({ ...p });
  }
  const morceaux = groupes.flatMap((g) => couperLong(g, dureeMax));
  // Fusionne les morceaux trop courts avec le suivant, sans dépasser dureeMax.
  const resultat: SegmentClip[] = [];
  for (const m of morceaux) {
    const dernier = resultat[resultat.length - 1];
    if (dernier && dernier.fin - dernier.debut < dureeMin && m.fin - dernier.debut <= dureeMax) {
      dernier.fin = m.fin;
    } else resultat.push({ ...m });
  }
  return resultat
    .filter((s) => s.fin - s.debut >= Math.min(dureeMin, dureeMax) || resultat.length === 1)
    .map((s) => ({ debut: arrondi3(s.debut), fin: arrondi3(s.fin), raison: "Voix, longs silences retirés" }));
};

/**
 * Candidats depuis les sous-titres du plan : un nouveau clip commence après un
 * blanc entre deux sous-titres, ou quand la durée maximale serait dépassée.
 * Les moments des sous-titres sont relatifs au début du plan.
 */
export const candidatsDepuisSousTitres = (
  sousTitres: { debut: number; duree: number }[],
  reglages: ReglagesCandidats & { blancMin?: number } = {},
): CandidatClip[] => {
  const dureeMax = reglages.dureeMax ?? 60;
  const dureeMin = reglages.dureeMin ?? 5;
  const blancMin = reglages.blancMin ?? 1.2;
  const tries = [...sousTitres].filter((s) => s.duree > 0).sort((a, b) => a.debut - b.debut);
  if (!tries.length) return [];
  const groupes: SegmentClip[] = [];
  let debut = tries[0].debut;
  let fin = tries[0].debut + tries[0].duree;
  for (const s of tries.slice(1)) {
    const blanc = s.debut - fin;
    if (blanc >= blancMin || s.debut + s.duree - debut > dureeMax) {
      groupes.push({ debut, fin });
      debut = s.debut;
    }
    fin = Math.max(fin, s.debut + s.duree);
  }
  groupes.push({ debut, fin });
  const morceaux = groupes.flatMap((g) => couperLong(g, dureeMax));
  const resultat: SegmentClip[] = [];
  for (const m of morceaux) {
    const dernier = resultat[resultat.length - 1];
    if (dernier && dernier.fin - dernier.debut < dureeMin && m.fin - dernier.debut <= dureeMax) {
      dernier.fin = m.fin;
    } else resultat.push({ ...m });
  }
  return resultat.map((s) => ({
    debut: arrondi3(s.debut),
    fin: arrondi3(s.fin),
    raison: "Sous-titres, coupé aux blancs",
  }));
};

/**
 * Candidats depuis les temps forts de la musique (étape 8) : on coupe au temps
 * fort le plus proche de chaque durée cible. Sans temps fort utile, aucun candidat.
 */
export const candidatsDepuisTemps = (
  temps: number[],
  dureeDisponible: number,
  reglages: { dureeCible?: number } = {},
): CandidatClip[] => {
  const dureeCible = reglages.dureeCible ?? 30;
  const utiles = [...temps].filter((t) => t > 0 && t < dureeDisponible).sort((a, b) => a - b);
  if (!utiles.length || dureeDisponible <= dureeCible) return [];
  const bornes: number[] = [0];
  let curseur = 0;
  while (dureeDisponible - curseur > dureeCible) {
    const cible = curseur + dureeCible;
    let meilleur: number | null = null;
    for (const t of utiles) {
      if (t <= curseur + dureeCible / 2) continue;
      if (meilleur === null || Math.abs(t - cible) < Math.abs(meilleur - cible)) meilleur = t;
    }
    if (meilleur === null) break;
    bornes.push(meilleur);
    curseur = meilleur;
  }
  bornes.push(dureeDisponible);
  const resultat: CandidatClip[] = [];
  for (let i = 0; i < bornes.length - 1; i++) {
    if (bornes[i + 1] - bornes[i] >= 0.5) {
      resultat.push({ debut: arrondi3(bornes[i]), fin: arrondi3(bornes[i + 1]), raison: "Temps forts de la musique" });
    }
  }
  return resultat;
};

/** Moment du projet où commence chaque plan, dans l'ordre. */
export const debutsDesPlans = (projet: Projet): number[] => {
  let t = 0;
  return projet.plans.map((p) => {
    const d = t;
    t += p.duree;
    return d;
  });
};

/** Le plan vidéo le plus long du projet, ou celui demandé. Null si aucun. */
export const planVideoChoisi = (projet: Projet, planId?: string): { plan: Plan; index: number } | null => {
  if (planId) {
    const index = projet.plans.findIndex((p) => p.id === planId);
    if (index >= 0 && projet.plans[index].contenu.type === "video") return { plan: projet.plans[index], index };
    return null;
  }
  let meilleur: { plan: Plan; index: number } | null = null;
  projet.plans.forEach((plan, index) => {
    if (plan.contenu.type === "video" && (!meilleur || plan.duree > meilleur.plan.duree)) meilleur = { plan, index };
  });
  return meilleur;
};

export type OptionsClip = {
  /** Format du clip. Par défaut : celui du projet d'origine. */
  format?: Projet["format"];
  /** Fond de recadrage du clip quand le format change. Par défaut : fond flouté. */
  fond?: FondRecadrage;
  titre?: string;
  /** Fabrique d'identifiants, pour garder la fonction pure et testable. */
  nouvelId?: () => string;
};

const idParDefaut = () => Math.random().toString(36).slice(2, 9);

/**
 * Crée le projet d'un clip : un seul plan vidéo (même fichier, debutSource et
 * durée du segment, vitesse et réglages repris), niche, style et couleurs repris,
 * sous-titres et sons du segment repris et recalés au début du clip.
 * Le segment est en secondes depuis le début du plan, dans le temps du projet.
 */
export const projetClip = (
  projet: Projet,
  planId: string,
  segment: SegmentClip,
  options: OptionsClip = {},
): Projet => {
  const choix = planVideoChoisi(projet, planId);
  if (!choix) throw new Error("Choisis un plan vidéo pour faire des clips.");
  const { plan, index } = choix;
  const contenu = plan.contenu;
  if (contenu.type !== "video") throw new Error("Choisis un plan vidéo pour faire des clips.");
  const debut = borne(segment.debut, 0, plan.duree);
  const fin = borne(segment.fin, 0, plan.duree);
  if (fin - debut < 0.5) throw new Error("Ce clip est trop court : choisis au moins 0,5 seconde.");
  const nouvelId = options.nouvelId ?? idParDefaut;
  const format = options.format ?? projet.format;
  const debutPlanProjet = debutsDesPlans(projet)[index];
  const debutSegmentProjet = debutPlanProjet + debut;
  const finSegmentProjet = debutPlanProjet + fin;

  const planClip: Plan = {
    ...structuredClone(plan),
    id: nouvelId(),
    duree: arrondi3(fin - debut),
    contenu: {
      ...contenu,
      debutSource: arrondi3(contenu.debutSource + debut * contenu.vitesse),
    },
    // Le mouvement du plan d'origine ne colle plus au segment : on repart propre.
    imagesCles: [],
    transition: { type: "coupe", duree: 0.4 },
    recadrage:
      format !== projet.format
        ? { fond: options.fond ?? "flou", x: plan.recadrage?.x ?? 0, y: plan.recadrage?.y ?? 0 }
        : plan.recadrage,
  };

  // Sous-titres et sons qui touchent le segment, recalés au début du clip et
  // coupés aux bords du segment. Pour un son coupé au début, debutSource avance.
  const calques: Calque[] = [];
  for (const calque of projet.calques) {
    const debutCalque = Math.max(calque.debut, debutSegmentProjet);
    const finCalque = Math.min(calque.debut + calque.duree, finSegmentProjet);
    if (finCalque - debutCalque < 0.1) continue;
    const copie = structuredClone(calque);
    copie.id = nouvelId();
    copie.debut = arrondi3(debutCalque - debutSegmentProjet);
    copie.duree = arrondi3(finCalque - debutCalque);
    if (copie.type === "son") {
      copie.debutSource = arrondi3(copie.debutSource + (debutCalque - calque.debut));
    }
    calques.push(copie);
  }

  const reperes = (projet.reperes ?? [])
    .filter((t) => t >= debutSegmentProjet && t <= finSegmentProjet)
    .map((t) => arrondi3(t - debutSegmentProjet));

  return {
    version: 1,
    titre: (options.titre?.trim() || `${projet.titre} (clip)`).slice(0, 120),
    format,
    pack: projet.pack,
    ...(projet.niche ? { niche: projet.niche } : {}),
    ...(projet.style ? { style: projet.style } : {}),
    ...(projet.brief ? { brief: structuredClone(projet.brief) } : {}),
    couleurs: { ...projet.couleurs },
    plans: [planClip],
    calques,
    reperes,
  };
};

/**
 * Le même projet dans l'autre format, en copie : l'original ne bouge pas.
 * Les plans vidéo et image sans recadrage reçoivent le fond choisi (fond flouté
 * par défaut, pour garder le sujet entier visible), sujet au centre.
 * Les animations et les sous-titres s'adaptent déjà au format dans le rendu.
 */
export const changerFormatProjet = (
  projet: Projet,
  format: Projet["format"],
  fond: FondRecadrage = "flou",
): Projet => {
  const copie = structuredClone(projet);
  copie.format = format;
  copie.plans = copie.plans.map((plan) =>
    plan.contenu.type === "animation" || plan.contenu.type === "3d" || plan.recadrage
      ? plan
      : { ...plan, recadrage: { fond, x: 0, y: 0 } },
  );
  return copie;
};
