import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import type { ImageCle, Plan, Projet } from "../src/projet";
import { COURBES } from "../src/regles";
import { ANIMATIONS_CATALOGUE } from "../src/animationsCatalogue";

let wasmInit: Promise<void> | null = null;

async function assurerWasm() {
  if (wasmInit) return wasmInit;
  wasmInit = (async () => {
    const racine = (globalThis as { __MONTAGE_ROOT__?: string }).__MONTAGE_ROOT__ || process.cwd();
    const candidats = [
      join(racine, "index_bg.wasm"),
      join(racine, "node_modules/@resvg/resvg-wasm/index_bg.wasm"),
      join(process.cwd(), "node_modules/@resvg/resvg-wasm/index_bg.wasm"),
    ];
    const chemin = candidats.find((p) => existsSync(p));
    if (!chemin) throw new Error("Fichier index_bg.wasm introuvable pour l'aperçu.");
    await initWasm(await readFile(chemin));
  })();
  return wasmInit;
}

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c]!,
  );

function interpoler(cles: ImageCle[], tPlan: number) {
  if (!cles.length) return { x: 0, y: 0, echelle: 1, rotation: 0, opacite: 1 };
  const triees = [...cles].sort((a, b) => a.t - b.t);
  if (tPlan <= triees[0].t) return triees[0];
  if (tPlan >= triees[triees.length - 1].t) return triees[triees.length - 1];
  for (let i = 0; i < triees.length - 1; i++) {
    const a = triees[i];
    const b = triees[i + 1];
    if (tPlan >= a.t && tPlan <= b.t) {
      const span = b.t - a.t || 1;
      const brut = Math.max(0, Math.min(1, (tPlan - a.t) / span));
      const fn = COURBES[b.courbe ?? "standard"] ?? COURBES.standard;
      const k = fn(brut);
      const lerp = (u: number, v: number) => u + (v - u) * k;
      return {
        x: lerp(a.x, b.x),
        y: lerp(a.y, b.y),
        echelle: lerp(a.echelle, b.echelle),
        rotation: lerp(a.rotation, b.rotation),
        opacite: lerp(a.opacite, b.opacite),
      };
    }
  }
  return triees[0];
}

function resumePlan(plan: Plan): { titre: string; lignes: string[]; fond: string; texte: string } {
  if (plan.contenu.type === "animation") {
    const info = ANIMATIONS_CATALOGUE[plan.contenu.animation];
    const r = plan.contenu.reglages ?? {};
    const lignes: string[] = [];
    for (const [k, v] of Object.entries(r)) {
      if (v === undefined || v === null || v === "") continue;
      if (Array.isArray(v)) lignes.push(`${k} : ${v.join(" / ")}`);
      else lignes.push(String(v));
    }
    return {
      titre: info?.libelle ?? plan.contenu.animation,
      lignes: lignes.slice(0, 4),
      fond: "",
      texte: "",
    };
  }
  if (plan.contenu.type === "3d") {
    return {
      titre: `Plan 3D ${plan.contenu.forme}`,
      lignes: [
        plan.contenu.modele ? "Modèle 3D par lien" : `Forme : ${plan.contenu.forme}`,
        plan.contenu.texte ? `Texte : ${plan.contenu.texte}` : "Sans texte",
        `Rotation : ${plan.contenu.vitesseRotation} tour par seconde`,
      ],
      fond: "",
      texte: "",
    };
  }
  if (plan.contenu.type === "video") {
    return {
      titre: "Plan vidéo",
      lignes: [
        `Début source : ${plan.contenu.debutSource}s, vitesse ${plan.contenu.vitesse}x`,
        plan.contenu.noirEtBlanc ? "Noir et blanc" : "Couleur",
      ],
      fond: "#161b26",
      texte: "#efeeea",
    };
  }
  return {
    titre: "Plan image",
    lignes: [
      plan.contenu.zoom ? "Zoom lent actif" : "Image fixe",
      plan.contenu.noirEtBlanc ? "Noir et blanc" : "Couleur",
    ],
    fond: "#1b2230",
    texte: "#efeeea",
  };
}

export async function rendreApercuPng(
  projet: Projet,
  instant: number,
): Promise<{
  png: Buffer;
  largeur: number;
  hauteur: number;
  planActif: { id: string; index: number; type: string; tDansPlan: number } | null;
  sousTitresActifs: string[];
}> {
  await assurerWasm();
  const estVertical = projet.format === "9:16";
  const w = estVertical ? 360 : 640;
  const h = estVertical ? 640 : 360;

  let curseur = 0;
  let planActif: Plan | null = null;
  let planIndex = -1;
  let tDansPlan = 0;
  for (let i = 0; i < projet.plans.length; i++) {
    const p = projet.plans[i];
    if (instant >= curseur && instant <= curseur + p.duree) {
      planActif = p;
      planIndex = i;
      tDansPlan = instant - curseur;
      break;
    }
    curseur += p.duree;
  }
  if (!planActif && projet.plans.length > 0) {
    planActif = projet.plans[projet.plans.length - 1];
    planIndex = projet.plans.length - 1;
    tDansPlan = planActif.duree;
  }

  const sousTitresActifs = projet.calques
    .filter((c) => c.type === "sous-titre" && instant >= c.debut && instant <= c.debut + c.duree)
    .map((c) => (c.type === "sous-titre" ? c.texte : ""));

  const { accent, clair, sombre } = projet.couleurs;
  const tr = planActif ? interpoler(planActif.imagesCles ?? [], tDansPlan) : { x: 0, y: 0, echelle: 1, rotation: 0, opacite: 1 };
  const info = planActif ? resumePlan(planActif) : { titre: "Projet vide", lignes: [], fond: sombre, texte: clair };
  const fondCouleur =
    info.fond ||
    (planActif?.contenu.type === "3d"
      ? projet.couleurs[planActif.contenu.fond]
      : planActif?.contenu.type === "animation" && planActif.contenu.reglages?.fond === "clair"
        ? clair
        : planActif?.contenu.type === "animation" && planActif.contenu.reglages?.fond === "accent"
          ? accent
          : sombre);
  const texteCouleur = fondCouleur === clair ? sombre : clair;

  const cx = w / 2;
  const cy = h / 2;
  const dx = (tr.x / 100) * w;
  const dy = (tr.y / 100) * h;

  const lignesSvg = info.lignes
    .map(
      (l, idx) =>
        `<text x="${cx}" y="${cy - 10 + idx * 28}" text-anchor="middle" font-family="sans-serif" font-size="18" font-weight="700" fill="${esc(texteCouleur)}">${esc(l.slice(0, 42))}</text>`,
    )
    .join("");

  const stSvg = sousTitresActifs.length
    ? `<g>
        <rect x="24" y="${h - (estVertical ? 145 : 74)}" width="${w - 48}" height="44" rx="10" fill="rgba(0,0,0,0.75)"/>
        <text x="${cx}" y="${h - (estVertical ? 117 : 46)}" text-anchor="middle" font-family="sans-serif" font-size="17" font-weight="800" fill="#ffffff">${esc(sousTitresActifs.join(" ").slice(0, 48))}</text>
      </g>`
    : "";

  const guidesSvg = estVertical
    ? `<rect x="18" y="72" width="${w - 36}" height="${h - 210}" fill="none" stroke="rgba(255,255,255,0.18)" stroke-dasharray="4 4"/>`
    : `<rect x="24" y="24" width="${w - 48}" height="${h - 48}" fill="none" stroke="rgba(255,255,255,0.15)" stroke-dasharray="4 4"/>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="${esc(fondCouleur)}"/>
  <g opacity="${tr.opacite.toFixed(2)}" transform="translate(${dx.toFixed(1)},${dy.toFixed(1)}) translate(${cx},${cy}) rotate(${tr.rotation.toFixed(1)}) scale(${tr.echelle.toFixed(2)}) translate(${-cx},${-cy})">
    <rect x="28" y="96" width="${w - 56}" height="4" rx="2" fill="${esc(accent)}"/>
    <text x="${cx}" y="${cy - 55}" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="600" fill="${esc(accent)}">${esc(info.titre.toUpperCase())}</text>
    ${lignesSvg}
  </g>
  ${guidesSvg}
  ${stSvg}
  <rect x="0" y="0" width="${w}" height="28" fill="rgba(0,0,0,0.45)"/>
  <text x="12" y="19" font-family="sans-serif" font-size="12" fill="#ffffff">${esc(projet.titre.slice(0, 28))} | ${instant.toFixed(2)}s | Plan ${planIndex + 1}/${projet.plans.length}</text>
</svg>`;

  const resvg = new Resvg(svg, { fitTo: { mode: "width", value: w } });
  const png = Buffer.from(resvg.render().asPng());

  return {
    png,
    largeur: w,
    hauteur: h,
    planActif: planActif
      ? {
          id: planActif.id,
          index: planIndex,
          type: planActif.contenu.type,
          tDansPlan: Number(tDansPlan.toFixed(2)),
        }
      : null,
    sousTitresActifs,
  };
}
