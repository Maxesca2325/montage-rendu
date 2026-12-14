// Étape 28 : ressorts et physique simple, fonctions pures testées par
// scripts/test-physique.mjs. Le rendu Remotion et l'aperçu serveur passent
// par aplatirElements, qui appelle physiqueA : même scène et même instant
// donnent exactement la même image partout.
//
// Aucun hasard, aucun état gardé entre deux images, aucune intégration
// pas à pas dont le résultat dépendrait du nombre d'images : le ressort
// est la solution directe de l'équation d'un oscillateur amorti, la chute
// est calculée impact par impact avec les formules de la chute libre.
// On peut donc sauter à n'importe quel instant du plan, en avant ou en
// arrière, et retrouver la même position.
//
// Le résultat est un décalage autour de la place de l'élément, en % du
// cadre, plus un facteur d'échelle, une rotation en degrés et un
// écrasement en hauteur pour l'impact d'une chute.

import type { Physique } from "./projet";

export type ResultatPhysique = {
  // Décalage horizontal et vertical, en % du cadre, ajouté à la place.
  x: number;
  y: number;
  // Facteur d'échelle multiplié à celle de l'élément. 1 : normale.
  echelle: number;
  // Rotation ajoutée, en degrés.
  rotation: number;
  // Écrasement en hauteur, de 0 à 0,6, au moment d'un impact de chute.
  ecrasement: number;
  // Vitesse verticale à cet instant, en % du cadre par seconde.
  // Positive vers le bas. Sert aux tests et au flou de mouvement mesuré.
  vitesseY: number;
  // Nombre d'impacts déjà passés, pour une chute. 0 pour un ressort.
  rebonds: number;
  // Vrai quand l'élément est posé et ne bouge plus, à un rien près.
  auRepos: boolean;
};

export type PhysiqueRessort = Extract<Physique, { mode: "ressort" }>;
export type PhysiqueChute = Extract<Physique, { mode: "chute" }>;

// Réglages de départ de l'éditeur. Ce sont des choix techniques
// modifiables, pas des règles : l'IA et Maxime règlent chaque valeur.
export const PHYSIQUE_RESSORT_DEFAUT: PhysiqueRessort = {
  mode: "ressort",
  debut: 0,
  departX: 0,
  departY: -30,
  raideur: 120,
  amortissement: 0.35,
  masse: 1,
  vitesseX: 0,
  vitesseY: 0,
  echelleDepart: 1,
  rotationDepart: 0,
};

export const PHYSIQUE_CHUTE_DEFAUT: PhysiqueChute = {
  mode: "chute",
  debut: 0,
  hauteur: 45,
  departX: 0,
  sol: 0,
  gravite: 220,
  rebond: 0.65,
  vitesseX: 0,
  vitesseY: 0,
  frottement: 0.15,
  ecrasement: 0.25,
  rotationVitesse: 0,
};

// Ressort : déplacement et vitesse d'un oscillateur amorti, solution
// directe. d0 est le déplacement de départ par rapport à la place, v0 la
// vitesse de départ, tau le temps écoulé depuis le départ du ressort.
// raideur, amortissement et masse sont ceux du schéma : la pulsation vaut
// racine de raideur sur masse, amortissement est le rapport qui décide
// des rebonds, petit rebondit, 1 se pose sans dépasser, plus de 1 revient
// lentement sans rebond.
const ressortA = (
  d0: number,
  v0: number,
  tau: number,
  raideur: number,
  amortissement: number,
  masse: number,
): { deplacement: number; vitesse: number } => {
  if (tau <= 0) return { deplacement: d0, vitesse: v0 };
  const omega = Math.sqrt(raideur / masse);
  const zeta = amortissement;
  if (zeta < 1) {
    const omegaD = omega * Math.sqrt(1 - zeta * zeta);
    const enveloppe = Math.exp(-zeta * omega * tau);
    const cos = Math.cos(omegaD * tau);
    const sin = Math.sin(omegaD * tau);
    const b = (v0 + zeta * omega * d0) / omegaD;
    return {
      deplacement: enveloppe * (d0 * cos + b * sin),
      vitesse:
        enveloppe *
        ((b * omegaD - zeta * omega * d0) * cos -
          (d0 * omegaD + zeta * omega * b) * sin),
    };
  }
  if (zeta === 1) {
    const enveloppe = Math.exp(-omega * tau);
    const c = v0 + omega * d0;
    return {
      deplacement: enveloppe * (d0 + c * tau),
      vitesse: enveloppe * (c - omega * (d0 + c * tau)),
    };
  }
  const racine = Math.sqrt(zeta * zeta - 1);
  const r1 = -omega * (zeta - racine);
  const r2 = -omega * (zeta + racine);
  const a = (v0 - r2 * d0) / (r1 - r2);
  const b = d0 - a;
  const e1 = Math.exp(r1 * tau);
  const e2 = Math.exp(r2 * tau);
  return {
    deplacement: a * e1 + b * e2,
    vitesse: a * r1 * e1 + b * r2 * e2,
  };
};

const physiqueRessortA = (physique: PhysiqueRessort, t: number): ResultatPhysique => {
  const tau = t - physique.debut;
  const axe = (d0: number, v0: number) =>
    ressortA(d0, v0, tau, physique.raideur, physique.amortissement, physique.masse);
  const x = axe(physique.departX, physique.vitesseX);
  const y = axe(physique.departY, physique.vitesseY);
  const echelle = axe(physique.echelleDepart - 1, 0);
  const rotation = axe(physique.rotationDepart, 0);
  const auRepos =
    tau > 0 &&
    Math.abs(x.deplacement) < 0.01 &&
    Math.abs(y.deplacement) < 0.01 &&
    Math.abs(x.vitesse) < 0.5 &&
    Math.abs(y.vitesse) < 0.5;
  return {
    x: auRepos ? 0 : x.deplacement,
    y: auRepos ? 0 : y.deplacement,
    echelle: Math.min(4, Math.max(0.05, 1 + (auRepos ? 0 : echelle.deplacement))),
    rotation: auRepos ? 0 : rotation.deplacement,
    ecrasement: 0,
    vitesseY: auRepos ? 0 : y.vitesse,
    rebonds: 0,
    auRepos,
  };
};

// Chute : chute libre sous gravite, impacts sur le sol un par un. À
// chaque impact, la vitesse verticale repart vers le haut multipliée par
// rebond, la vitesse horizontale perd la part frottement. Quand la
// vitesse de rebond devient trop petite pour se voir, l'élément se pose
// et glisse jusqu'à l'arrêt. Le seuil de pose et la durée de
// l'écrasement sont des choix techniques : ils évitent des centaines de
// micro-rebonds invisibles et bornent le calcul, 200 impacts au plus.
const VITESSE_POSE = 6;
const IMPACTS_MAX = 200;

const physiqueChuteA = (physique: PhysiqueChute, t: number): ResultatPhysique => {
  const departY = physique.sol - physique.hauteur;
  const tau = t - physique.debut;
  if (tau <= 0)
    return {
      x: physique.departX,
      y: departY,
      echelle: 1,
      rotation: 0,
      ecrasement: 0,
      vitesseY: 0,
      rebonds: 0,
      auRepos: false,
    };
  const g = physique.gravite;
  // État au début du tronçon de vol courant.
  let debutTroncon = 0;
  let x0 = physique.departX;
  let y0 = departY;
  let vx = physique.vitesseX;
  let vy = physique.vitesseY;
  let rotation = 0;
  let rebonds = 0;
  // Écrasement laissé par l'impact qui ouvre le tronçon, qui se relâche.
  let ecrasementImpact = 0;
  for (let impact = 0; impact < IMPACTS_MAX; impact++) {
    // Instant du prochain impact : y0 + vy dt + g dt2 sur 2 vaut sol.
    const discriminant = vy * vy + 2 * g * (physique.sol - y0);
    const dtImpact =
      discriminant < 0 ? 0 : (-vy + Math.sqrt(discriminant)) / g;
    if (dtImpact <= 1e-9) {
      // Déjà au sol sans vitesse vers le haut : posé, glissement final.
      return poseFinale(physique, tau, debutTroncon, x0, vx, rotation, rebonds, ecrasementImpact);
    }
    if (tau < debutTroncon + dtImpact) {
      const dt = tau - debutTroncon;
      const y = y0 + vy * dt + 0.5 * g * dt * dt;
      const vitesseY = vy + g * dt;
      // Écrasement : il monte quand l'élément approche du sol en tombant,
      // puis se relâche après l'impact. La zone de 4 % et le relâchement
      // en 0,07 s sont des choix techniques pour un impact lisible.
      const vitesseImpact = vy + g * dtImpact;
      let ecrasement = ecrasementImpact * Math.exp(-dt / 0.07);
      const distanceSol = physique.sol - y;
      if (vitesseY > 0 && distanceSol < 4)
        ecrasement = Math.max(
          ecrasement,
          physique.ecrasement *
            (1 - Math.max(0, distanceSol) / 4) *
            Math.min(1, vitesseImpact / 150),
        );
      return {
        x: x0 + vx * dt,
        y,
        echelle: 1,
        rotation: rotation + physique.rotationVitesse * dt,
        ecrasement,
        vitesseY,
        rebonds,
        auRepos: false,
      };
    }
    // On avance jusqu'à l'impact, puis on repart ou on se pose.
    const vitesseImpact = vy + g * dtImpact;
    x0 = x0 + vx * dtImpact;
    rotation += physique.rotationVitesse * dtImpact;
    debutTroncon += dtImpact;
    rebonds++;
    ecrasementImpact =
      physique.ecrasement * Math.min(1, vitesseImpact / 150);
    vx = vx * (1 - physique.frottement);
    const vitesseRebond = physique.rebond * vitesseImpact;
    if (vitesseRebond < VITESSE_POSE) {
      return poseFinale(physique, tau, debutTroncon, x0, vx, rotation, rebonds, ecrasementImpact);
    }
    y0 = physique.sol;
    vy = -vitesseRebond;
  }
  // Filet de sécurité, jamais atteint avec les bornes du schéma : posé.
  return {
    x: x0,
    y: physique.sol,
    echelle: 1,
    rotation,
    ecrasement: 0,
    vitesseY: 0,
    rebonds,
    auRepos: true,
  };
};

// Posé au sol : le glissement horizontal ralentit en douceur quand le
// frottement est positif, sinon il continue à vitesse constante.
// L'écrasement de l'impact se relâche, la rotation s'arrête.
const poseFinale = (
  physique: PhysiqueChute,
  tau: number,
  debutPose: number,
  xPose: number,
  vx: number,
  rotation: number,
  rebonds: number,
  ecrasementImpact: number,
): ResultatPhysique => {
  const dt = Math.max(0, tau - debutPose);
  const glissement =
    physique.frottement > 0
      ? (vx * (1 - Math.exp(-6 * physique.frottement * dt))) /
        (6 * physique.frottement)
      : vx * dt;
  return {
    x: xPose + glissement,
    y: physique.sol,
    echelle: 1,
    rotation,
    ecrasement: ecrasementImpact * Math.exp(-dt / 0.07),
    vitesseY: 0,
    rebonds,
    auRepos: true,
  };
};

/**
 * Décalage physique d'un élément à l'instant t, en secondes depuis le
 * début du plan. Fonction pure : mêmes entrées, même résultat, partout.
 */
export const physiqueA = (physique: Physique, t: number): ResultatPhysique =>
  physique.mode === "ressort"
    ? physiqueRessortA(physique, t)
    : physiqueChuteA(physique, t);
