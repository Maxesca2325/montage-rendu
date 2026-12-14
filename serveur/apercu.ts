import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import type { ImageCle, Plan, Projet } from "../src/projet";
import { ANIMATIONS_CATALOGUE } from "../src/animationsCatalogue";
import { POLICE_GRASSE, POLICE_NORMALE } from "./policeApercu";
import { COURBES_LIBRES, clipRevelation, courbureUnite, deformationActive, etalonnageCouleurActif, filtreEtalonnageSvg, filtreFlouSvg, grainA, longueurTrace, matriceDeformation, opaciteVignettage, particulesA, progression, sceneAplatie, texteCompteur, unitesVisibles, valeursEtalonnage } from "../src/sceneLibreLogique";
import { chevauchementTransition, pointsMasqueTransition, valeursTransitionLibre } from "../src/transitionLibre";
import { couchesTexteExtrude, dessinFormeExtrudee, echelleProfondeur, estExtrude, ombrageCouleur, resserrementFace, valeursExtrusion, vecteurProfondeur, type Point } from "../src/extrusion";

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
      const fn = COURBES_LIBRES[b.courbe ?? "standard"] ?? COURBES_LIBRES.standard;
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
  if (plan.contenu.type === "scene-libre") {
    return {
      titre: "Scène libre",
      lignes: plan.contenu.elements.slice(0, 4).map((e) => `${e.type} ${e.texte || e.id}`),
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

// Étape 31 : dessin SVG d'un élément extrudé, mêmes points et mêmes
// couleurs que le rendu Remotion, calculés par src/extrusion.ts. La
// police de l'aperçu reste Liberation Sans, comme les autres textes :
// la géométrie, les couches et les ombres sont exactes, la forme des
// lettres est approchée. idOmbre doit être unique dans l'image.
function svgExtrusion(
  plat: ReturnType<typeof sceneAplatie>[number],
  t: number,
  w: number,
  h: number,
  texteAffiche: string,
  idOmbre: string,
): string {
  const e = plat.element;
  const k = w / 1080;
  const cxE = (plat.x / 100) * w;
  const cyE = (plat.y / 100) * h;
  const valeurs = valeursExtrusion(e.extrusion, t);
  const matrice = matriceDeformation(plat.deformation);
  const trans = `translate(${cxE.toFixed(1)} ${cyE.toFixed(1)}) rotate(${plat.rotation}) scale(${(plat.echelle * echelleProfondeur(valeurs)).toFixed(4)}) matrix(${matrice.map((v) => v.toFixed(4)).join(" ")} 0 0)`;
  const sigma = (valeurs.ombre.flou * k) / 2;
  const defs =
    valeurs.ombre.opacite > 0 && sigma > 0
      ? `<defs><filter id="${idOmbre}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${sigma.toFixed(2)}"/></filter></defs>`
      : "";
  const filtreOmbre = sigma > 0 ? ` filter="url(#${idOmbre})"` : "";
  const chemin = (tours: Point[][]) =>
    tours
      .map(
        (tour) =>
          tour
            .map((pt, i) => `${i === 0 ? "M" : "L"}${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
            .join(" ") + " Z",
      )
      .join(" ");
  let inner = "";
  if (e.type === "texte" || e.type === "compteur") {
    const lignes = texteAffiche.split("\n");
    const taille = e.tailleTexte * k;
    const poids = valeurs.police === "texte" && !e.gras ? 400 : 800;
    const resserrement = resserrementFace(valeurs);
    const vecteur = vecteurProfondeur(valeurs, k);
    const couches = couchesTexteExtrude(e, valeurs, k);
    const texteCouche = (decalage: Point, couleur: string, opacite = 1) =>
      lignes
        .map(
          (ligne, i) =>
            `<text x="${decalage.x.toFixed(1)}" y="${(decalage.y + (i - (lignes.length - 1) / 2) * taille * 1.12).toFixed(1)}" text-anchor="middle" dominant-baseline="middle" font-family="sans-serif" font-size="${taille.toFixed(1)}" font-weight="${poids}" fill="${esc(couleur)}" opacity="${opacite}">${esc(ligne)}</text>`,
        )
        .join("");
    const face = couches[couches.length - 1];
    inner =
      `<g transform="scale(${resserrement.x.toFixed(4)} ${resserrement.y.toFixed(4)})">` +
      (valeurs.ombre.opacite > 0
        ? `<g${filtreOmbre}>${texteCouche(
            {
              x: vecteur.x + valeurs.ombre.decalageX * k,
              y: vecteur.y + valeurs.ombre.decalageY * k,
            },
            valeurs.ombre.couleur,
            valeurs.ombre.opacite,
          )}</g>`
        : "") +
      couches
        .slice(0, -1)
        .map((couche) => texteCouche(couche.decalage, couche.couleur))
        .join("") +
      (valeurs.biseau > 0
        ? texteCouche(
            { x: -valeurs.biseau * 0.35 * k, y: -valeurs.biseau * 0.35 * k },
            ombrageCouleur(face.couleur, 1.25),
          )
        : "") +
      texteCouche(face.decalage, face.couleur) +
      `</g>`;
  } else {
    const dessin = dessinFormeExtrudee(
      e,
      valeurs,
      (e.largeur / 100) * w,
      (e.hauteur / 100) * h,
      k,
    );
    inner =
      (valeurs.ombre.opacite > 0
        ? `<path d="${chemin(dessin.ombrePoints)}" fill-rule="evenodd" fill="${esc(valeurs.ombre.couleur)}" opacity="${valeurs.ombre.opacite}"${filtreOmbre}/>`
        : "") +
      `<path d="${chemin(dessin.arriere)}" fill-rule="evenodd" fill="${esc(dessin.couleurArriere)}"/>` +
      dessin.cotes
        .map(
          (cote) =>
            `<polygon points="${cote.points.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(" ")}" fill="${esc(cote.couleur)}"/>`,
        )
        .join("") +
      `<path d="${chemin(dessin.face)}" fill-rule="evenodd" fill="${esc(dessin.couleurFace)}"/>` +
      (dessin.biseau
        ? `<path d="${chemin(dessin.biseau)}" fill="none" stroke="${esc(dessin.couleurBiseau)}" stroke-width="${Math.max(1, valeurs.biseau * k).toFixed(1)}"/>`
        : "");
  }
  void h;
  return `${defs}<g opacity="${plat.opacite.toFixed(2)}" transform="${trans}">${inner}</g>`;
}

export async function rendreApercuPng(
  projet: Projet,
  instant: number,
): Promise<{
  png: Buffer;
  largeur: number;
  hauteur: number;
  planActif: { id: string; index: number; type: string; tDansPlan: number } | null;
  // Étape 30 : transition libre en cours à cet instant, si il y en a une.
  transitionActive: {
    planEntrant: string;
    nom: string;
    tDansTransition: number;
    duree: number;
    elements: number;
  } | null;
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

  // Étape 30 : passage libre en cours. Le plan qui entre commence avant
  // la fin du plan d'avant, donc l'instant peut tomber dans le
  // chevauchement alors que le plan actif est encore celui qui sort.
  let transitionActive: {
    planEntrant: string;
    nom: string;
    tDansTransition: number;
    duree: number;
    elements: number;
    libre: NonNullable<Plan["transition"]["libre"]>;
  } | null = null;
  {
    let debutPlan = 0;
    for (let i = 0; i < projet.plans.length; i++) {
      const plan = projet.plans[i];
      if (plan.transition.type === "libre" && plan.transition.libre) {
        const chevauchement = chevauchementTransition(
          plan,
          i > 0 ? projet.plans[i - 1].duree : undefined,
        );
        const debutPassage = debutPlan - chevauchement;
        if (chevauchement > 0 && instant >= debutPassage && instant < debutPlan) {
          transitionActive = {
            planEntrant: plan.id,
            nom: plan.transition.libre.nom || "Transition libre",
            tDansTransition: instant - debutPassage,
            duree: chevauchement,
            elements: plan.transition.libre.elements.length,
            libre: plan.transition.libre,
          };
        }
      }
      debutPlan += plan.duree;
    }
  }

  const sousTitresActifs = projet.calques
    .filter((c) => c.type === "sous-titre" && instant >= c.debut && instant <= c.debut + c.duree)
    .map((c) => (c.type === "sous-titre" ? c.texte : ""));

  const { accent, clair, sombre } = projet.couleurs;
  const tr = planActif ? interpoler(planActif.imagesCles ?? [], tDansPlan) : { x: 0, y: 0, echelle: 1, rotation: 0, opacite: 1 };
  const info = planActif ? resumePlan(planActif) : { titre: "Projet vide", lignes: [], fond: sombre, texte: clair };
  const fondCouleur =
    info.fond ||
    (planActif?.contenu.type === "3d" || planActif?.contenu.type === "scene-libre"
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


  // Étape 17 : aperçu réel d'une scène libre, éléments dessinés à l'instant
  // demandé, pour que l'IA regarde son animation et la corrige.
  const sceneSvg = planActif?.contenu.type === "scene-libre" ? (() => {
    const k = w / 1080;
    // Étape 20 : même aplatissement que le rendu Remotion, parentage et
    // groupes compris, pour que l'aperçu montre la vraie image.
    // Étape 21 : la caméra de scène et la parallaxe passent par le même
    // sceneAplatie que le rendu, donc même cadrage dans render_frame.
    // Étape 22 : filtres de lueur et d'ombre portée, mêmes réglages que
    // le rendu Remotion, posés en feDropShadow SVG.
    const filtres: string[] = [];
    let compteurOmbresExtrusion = 0;
    const dessiner = (plat: ReturnType<typeof sceneAplatie>[number]): string => {
      const e = plat.element;
      const cxE = (plat.x / 100) * w;
      const cyE = (plat.y / 100) * h;
      const op = plat.opacite.toFixed(2);
      // Étape 23 : déformation en matrice 2D, même ordre que le CSS du
      // rendu. La perspective y est approchée en écrasement, voir
      // matriceDeformation. Le masque, lui, est posé après, dans le cadre.
      const matrice = deformationActive(plat.deformation) ? matriceDeformation(plat.deformation) : null;
      const trans = `translate(${cxE.toFixed(1)} ${cyE.toFixed(1)}) rotate(${plat.rotation}) scale(${plat.echelle})${matrice ? ` matrix(${matrice.map((v) => v.toFixed(4)).join(" ")} 0 0)` : ""}`;
      const clip = e.revelation ? ` clip-path="inset(0)" data-clip="${esc(clipRevelation(e.revelation.direction, progression(tDansPlan, e.revelation)))}"` : "";
      if (e.type === "trace") {
        const pts = plat.points.map((pt) => ({ x: (pt.x / 100) * w, y: (pt.y / 100) * h }));
        if (pts.length < 2) return "";
        const L = longueurTrace(pts);
        const pr = progression(tDansPlan, e.dessin);
        return `<polyline points="${pts.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(" ")}" fill="none" stroke="${esc(e.couleur)}" stroke-width="${(e.epaisseur * k * plat.echelle).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${L.toFixed(1)}" stroke-dashoffset="${(L * (1 - pr)).toFixed(1)}" opacity="${op}"/>`;
      }
      if (e.type === "ligne" || e.type === "fleche") {
        const bx = (plat.x2 / 100) * w;
        const by = (plat.y2 / 100) * h;
        const L = Math.hypot(bx - cxE, by - cyE);
        const pr = progression(tDansPlan, e.dessin);
        const angle = Math.atan2(by - cyE, bx - cxE);
        const pointe = 26 * k * plat.echelle * Math.max(0.6, e.epaisseur / 8);
        const p1 = `${(bx - pointe * Math.cos(angle - Math.PI / 7)).toFixed(1)},${(by - pointe * Math.sin(angle - Math.PI / 7)).toFixed(1)}`;
        const p2 = `${(bx - pointe * Math.cos(angle + Math.PI / 7)).toFixed(1)},${(by - pointe * Math.sin(angle + Math.PI / 7)).toFixed(1)}`;
        return `<g opacity="${op}"><line x1="${cxE.toFixed(1)}" y1="${cyE.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="${esc(e.couleur)}" stroke-width="${(e.epaisseur * k * plat.echelle).toFixed(1)}" stroke-linecap="round" stroke-dasharray="${L.toFixed(1)}" stroke-dashoffset="${(L * (1 - pr)).toFixed(1)}"/>${e.type === "fleche" && pr > 0.98 ? `<polygon points="${bx.toFixed(1)},${by.toFixed(1)} ${p1} ${p2}" fill="${esc(e.couleur)}"/>` : ""}</g>`;
      }
      const lw = (e.largeur / 100) * w;
      const lh = (e.hauteur / 100) * h;
      // Étape 22 : émetteur de particules, même fonction pure que le
      // rendu Remotion, donc même image à graine et instant égaux.
      if (e.type === "particules") {
        const particules = particulesA(plat, tDansPlan, w / h);
        if (!particules.length) return "";
        return `<g>${particules
          .map((pt) => {
            const px = (pt.x / 100) * w;
            const py = (pt.y / 100) * h;
            if (pt.forme === "trait") {
              const rad = (pt.angle * Math.PI) / 180;
              const longueur = pt.longueur * k;
              return `<line x1="${(px - Math.cos(rad) * longueur).toFixed(1)}" y1="${(py - Math.sin(rad) * longueur).toFixed(1)}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}" stroke="${esc(pt.couleur)}" stroke-width="${Math.max(0.5, pt.taille * k).toFixed(1)}" stroke-linecap="round" opacity="${pt.opacite.toFixed(3)}"/>`;
            }
            return `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${Math.max(0.4, (pt.taille / 2) * k).toFixed(1)}" fill="${esc(pt.couleur)}" opacity="${pt.opacite.toFixed(3)}"/>`;
          })
          .join("")}</g>`;
      }
      // Étape 31 : élément extrudé, même dessin que le rendu Remotion.
      if (estExtrude(e)) {
        const texteAffiche = e.type === "compteur" && e.compteur
          ? texteCompteur(e.compteur, tDansPlan, { expressions: e.expressions, dureePlan: planActif.duree })
          : e.texteMode === "aucun"
            ? e.texte
            : e.texteMode === "mot"
              ? e.texte.split(/\s+/).slice(0, unitesVisibles(e.texte, "mot", e.texteDebut, e.textePas, tDansPlan)).join(" ")
              : [...e.texte].slice(0, unitesVisibles(e.texte, "lettre", e.texteDebut, e.textePas, tDansPlan)).join("");
        return svgExtrusion(plat, tDansPlan, w, h, texteAffiche, `ombre-extrusion-${compteurOmbresExtrusion++}`);
      }
      if (e.type === "rectangle" || e.type === "cercle") {
        const rx = e.type === "cercle" ? lw / 2 : e.rayon * k;
        return `<g opacity="${op}" transform="${trans}"><rect x="${(-lw / 2).toFixed(1)}" y="${(-lh / 2).toFixed(1)}" width="${lw.toFixed(1)}" height="${lh.toFixed(1)}" rx="${rx.toFixed(1)}" fill="${esc(e.couleur)}"/></g>`;
      }
      // Étape 27 : élément vidéo. Le serveur ne décode pas la vidéo :
      // un cadre nommé montre sa place et son contour de rotoscopie,
      // posé par les masques comme dans le rendu. La vraie image se
      // voit dans l'éditeur et dans l'export.
      if (e.type === "video") {
        const etiquette = e.detourage ? "Vidéo détourée" : "Vidéo";
        return `<g opacity="${op}" transform="${trans}"><rect x="${(-lw / 2).toFixed(1)}" y="${(-lh / 2).toFixed(1)}" width="${lw.toFixed(1)}" height="${lh.toFixed(1)}" rx="${(e.rayon * k).toFixed(1)}" fill="${esc(e.couleur)}" fill-opacity="0.35" stroke="${esc(e.couleur)}" stroke-width="2" stroke-dasharray="8 6"/><text x="0" y="0" text-anchor="middle" dominant-baseline="middle" font-family="sans-serif" font-size="${Math.max(12, 22 * k).toFixed(1)}" font-weight="800" fill="${esc(e.couleur)}">${etiquette}</text></g>`;
      }
      if (e.type === "image") {
        return e.src ? `<g opacity="${op}" transform="${trans}"><image href="${esc(e.src)}" x="${(-lw / 2).toFixed(1)}" y="${(-lh / 2).toFixed(1)}" width="${lw.toFixed(1)}" height="${lh.toFixed(1)}" preserveAspectRatio="xMidYMid slice"/></g>` : "";
      }
      const texteAffiche = e.type === "compteur" && e.compteur
        ? texteCompteur(e.compteur, tDansPlan, { expressions: e.expressions, dureePlan: planActif.duree })
        : e.texteMode === "aucun"
          ? e.texte
          : e.texteMode === "mot"
            ? e.texte.split(/\s+/).slice(0, unitesVisibles(e.texte, "mot", e.texteDebut, e.textePas, tDansPlan)).join(" ")
            : [...e.texte].slice(0, unitesVisibles(e.texte, "lettre", e.texteDebut, e.textePas, tDansPlan)).join("");
      const lignes = texteAffiche.split("\n");
      const taille = e.tailleTexte * k;
      const communTexte = `text-anchor="middle" dominant-baseline="middle" font-family="sans-serif" font-size="${taille.toFixed(1)}" font-weight="${e.gras ? 800 : 400}" fill="${esc(e.couleur)}"`;
      // Étape 23 : texte en arc, même formule que le rendu. Les positions
      // des lettres sont approchées à la largeur moyenne d'une lettre,
      // la police de l'aperçu n'est pas celle de l'export.
      if (plat.deformation.courbure !== 0) {
        const posees = lignes.map((ligne, li) => {
          const unites = e.texteMode === "mot" && e.type !== "compteur"
            ? ligne.split(/\s+/).filter(Boolean)
            : [...ligne];
          const largeurUnite = (u: string) => (e.texteMode === "mot" && e.type !== "compteur" ? [...u].length * taille * 0.58 + taille * 0.3 : /^\s+$/.test(u) ? taille * 0.3 : taille * 0.58);
          const totale = unites.reduce((somme, u) => somme + largeurUnite(u), 0);
          let curseur = -totale / 2;
          const yLigne = (li - (lignes.length - 1) / 2) * taille * 1.12;
          return unites.map((u, rang) => {
            const lu = largeurUnite(u);
            const x = curseur + lu / 2;
            curseur += lu;
            const arc = courbureUnite(rang, unites.length, plat.deformation.courbure, e.tailleTexte);
            const y = yLigne + arc.decalageY * k;
            return `<text x="0" y="0" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${arc.rotation.toFixed(2)})" ${communTexte}>${esc(u)}</text>`;
          }).join("");
        }).join("");
        return `<g opacity="${op}" transform="${trans}">${posees}</g>`;
      }
      return `<g opacity="${op}" transform="${trans}">${lignes.map((l, i) => `<text x="0" y="${((i - (lignes.length - 1) / 2) * taille * 1.12).toFixed(1)}" ${communTexte}>${esc(l)}</text>`).join("")}</g>`;
    };
    // Étape 23 : masques polygones du cadre, mêmes points, même inversion
    // et même bord doux que le mask CSS du rendu Remotion.
    const masquesSvg: string[] = [];
    const appliquerMasques = (plat: ReturnType<typeof sceneAplatie>[number], inner: string): string => {
      let sortie = inner;
      for (const masque of plat.masques) {
        const id = `masque-${masquesSvg.length}`;
        const points = masque.points
          .map((pt) => `${((pt.x / 100) * w).toFixed(1)},${((pt.y / 100) * h).toFixed(1)}`)
          .join(" ");
        const sigma = masque.douceur * k;
        const filtre = sigma > 0
          ? `<filter id="${id}-flou" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${sigma.toFixed(2)}"/></filter>`
          : "";
        const fond = masque.inverser
          ? `<rect width="${w}" height="${h}" fill="#fff"/><polygon points="${points}" fill="#000"/>`
          : `<polygon points="${points}" fill="#fff"/>`;
        masquesSvg.push(
          `${filtre}<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}"><g${sigma > 0 ? ` filter="url(#${id}-flou)"` : ""}>${fond}</g></mask>`,
        );
        sortie = `<g mask="url(#${id})">${sortie}</g>`;
      }
      return sortie;
    };
    // Étape 24 : étalonnage et flou de mouvement, mêmes filtres SVG que
    // le rendu Remotion, posés dans le même ordre : couleur, flou
    // directionnel selon la vitesse mesurée, lueur et ombre, masques.
    const morceaux = sceneAplatie(planActif.contenu.elements, planActif.contenu.camera, tDansPlan, w / h, {
      flouMouvement: planActif.contenu.flouMouvement,
      // Étape 25 : même durée de plan que le rendu, pour les expressions
      // progression et compteur-progression.
      dureePlan: planActif.duree,
      // Étape 26 : mêmes pistes de suivi que le rendu, les éléments
      // collés sont à la vraie position du point suivi.
      pistesSuivi: planActif.contenu.pistesSuivi,
      // Étape 29 : mêmes pistes de niveaux sonores que le rendu, les
      // éléments pilotés par l'audio sont à leur vraie taille, place
      // et opacité à cet instant. Le serveur ne décode pas le son, le
      // niveau vient de la piste gardée dans le projet.
      pistesAudio: planActif.contenu.pistesAudio,
    })
      .map((plat) => {
        let sortie = dessiner(plat);
        if (!sortie) return "";
        const e = plat.element;
        if (etalonnageCouleurActif(plat.etalonnage)) {
          const id = `etalonnage-${filtres.length}`;
          filtres.push(filtreEtalonnageSvg(id, plat.etalonnage));
          sortie = `<g filter="url(#${id})">${sortie}</g>`;
        }
        if (plat.flou.longueur > 0) {
          const id = `flou-${filtres.length}`;
          filtres.push(filtreFlouSvg(id, plat.flou, k));
          sortie = `<g filter="url(#${id})">${sortie}</g>`;
        }
        if (e.lueur || e.ombre) {
          const id = `lumiere-${filtres.length}`;
          const ombres: string[] = [];
          if (e.ombre)
            ombres.push(
              `<feDropShadow dx="${(e.ombre.decalageX * k).toFixed(1)}" dy="${(e.ombre.decalageY * k).toFixed(1)}" stdDeviation="${((e.ombre.flou * k) / 2).toFixed(1)}" flood-color="${esc(e.ombre.couleur)}" flood-opacity="${e.ombre.opacite}"/>`,
            );
          if (e.lueur)
            ombres.push(
              `<feDropShadow dx="0" dy="0" stdDeviation="${((e.lueur.rayon * k) / 2).toFixed(1)}" flood-color="${esc(e.lueur.couleur ?? e.couleur)}" flood-opacity="${e.lueur.intensite}"/>`,
            );
          filtres.push(`<filter id="${id}" x="-60%" y="-60%" width="220%" height="220%">${ombres.join("")}</filter>`);
          sortie = `<g filter="url(#${id})">${sortie}</g>`;
        }
        return appliquerMasques(plat, sortie);
      })
      .join("");
    // Étape 24 : étalonnage de scène, fond compris, puis vignettage et
    // grain déterministe par-dessus, mêmes positions que le rendu.
    const etalonnageScene = valeursEtalonnage(planActif.contenu.etalonnage, tDansPlan);
    let scene = morceaux;
    if (etalonnageCouleurActif(etalonnageScene)) {
      filtres.push(filtreEtalonnageSvg("etalonnage-scene", etalonnageScene));
      scene = `<g filter="url(#etalonnage-scene)"><rect width="${w}" height="${h}" fill="${esc(fondCouleur)}"/>${scene}</g>`;
    }
    if (etalonnageScene.vignettage > 0) {
      filtres.push(
        `<radialGradient id="vignettage" cx="50%" cy="50%" r="72%"><stop offset="55%" stop-color="#000000" stop-opacity="0"/><stop offset="100%" stop-color="#000000" stop-opacity="${opaciteVignettage(etalonnageScene.vignettage).toFixed(3)}"/></radialGradient>`,
      );
      scene += `<rect width="${w}" height="${h}" fill="url(#vignettage)"/>`;
    }
    const grain = grainA(etalonnageScene.graineGrain, tDansPlan, etalonnageScene.grain);
    if (grain.length)
      scene += `<g>${grain
        .map(
          (point) =>
            `<circle cx="${((point.x / 100) * w).toFixed(1)}" cy="${((point.y / 100) * h).toFixed(1)}" r="${Math.max(0.3, point.rayon * k).toFixed(2)}" fill="${point.clair ? "#ffffff" : "#000000"}" opacity="${point.opacite.toFixed(3)}"/>`,
        )
        .join("")}</g>`;
    const defs = [...filtres, ...masquesSvg];
    // Étape 26 : le serveur ne décode pas la vidéo de fond, l'aperçu le
    // dit et montre les éléments à leur vraie position suivie, sur le
    // fond de couleur. La vraie image vidéo se voit dans l'éditeur et
    // dans l'export.
    const etiquetteVideo = planActif.contenu.videoFond
      ? `<g><rect x="10" y="${h - 34}" width="${Math.min(w - 20, 300)}" height="24" rx="6" fill="rgba(0,0,0,0.65)"/><text x="18" y="${h - 18}" font-family="sans-serif" font-size="12" font-weight="700" fill="#ffffff">Vidéo de fond, non décodée dans cet aperçu</text></g>`
      : "";
    return (defs.length ? `<defs>${defs.join("")}</defs>` : "") + scene + etiquetteVideo;
  })() : "";

  // Étape 30 : dessin du passage libre dans render_frame. Les éléments
  // de la transition sont dessinés à leur vraie place par sceneAplatie,
  // les masques d'entrée et de sortie sont tracés en pointillés, et les
  // valeurs d'entrée et de sortie sont écrites. Les plans eux-mêmes
  // restent schématiques dans cet aperçu, comme pour les autres types.
  const transitionSvg = transitionActive
    ? (() => {
        const t = transitionActive.tDansTransition;
        const libre = transitionActive.libre;
        const valeurs = valeursTransitionLibre(libre, t);
        const k = w / 1080;
        const morceaux: string[] = [];
        const polygone = (
          points: { x: number; y: number }[] | undefined,
          couleur: string,
          etiquette: string,
        ) => {
          if (!points?.length) return;
          const pts = points
            .map((pt) => `${((pt.x / 100) * w).toFixed(1)},${((pt.y / 100) * h).toFixed(1)}`)
            .join(" ");
          morceaux.push(
            `<polygon points="${pts}" fill="${couleur}" fill-opacity="0.18" stroke="${couleur}" stroke-width="2.5" stroke-dasharray="8 6"/>`,
            `<text x="14" y="${etiquette === "masque entrée" ? 52 : 74}" font-family="sans-serif" font-size="13" font-weight="800" fill="${couleur}">${etiquette}</text>`,
          );
        };
        polygone(pointsMasqueTransition(libre.masqueEntree, t), accent, "masque entrée");
        polygone(pointsMasqueTransition(libre.masqueSortie, t), "#e0a31f", "masque sortie");
        for (const plat of sceneAplatie(libre.elements, libre.camera, t, w / h, {
          dureePlan: transitionActive.duree,
        })) {
          const e = plat.element;
          const cxE = (plat.x / 100) * w;
          const cyE = (plat.y / 100) * h;
          const op = plat.opacite.toFixed(2);
          const trans = `translate(${cxE.toFixed(1)} ${cyE.toFixed(1)}) rotate(${plat.rotation}) scale(${plat.echelle})`;
          if (e.type === "trace") {
            const pts = plat.points.map((pt) => ({ x: (pt.x / 100) * w, y: (pt.y / 100) * h }));
            if (pts.length < 2) continue;
            const L = longueurTrace(pts);
            morceaux.push(
              `<polyline points="${pts.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(" ")}" fill="none" stroke="${esc(e.couleur)}" stroke-width="${(e.epaisseur * k * plat.echelle).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${L.toFixed(1)}" stroke-dashoffset="${(L * (1 - progression(t, e.dessin))).toFixed(1)}" opacity="${op}"/>`,
            );
            continue;
          }
          if (e.type === "ligne" || e.type === "fleche") {
            const bx = (plat.x2 / 100) * w;
            const by = (plat.y2 / 100) * h;
            const L = Math.hypot(bx - cxE, by - cyE);
            const pr = progression(t, e.dessin);
            const angle = Math.atan2(by - cyE, bx - cxE);
            const pointe = 26 * k * plat.echelle;
            const p1 = `${(bx - pointe * Math.cos(angle - Math.PI / 7)).toFixed(1)},${(by - pointe * Math.sin(angle - Math.PI / 7)).toFixed(1)}`;
            const p2 = `${(bx - pointe * Math.cos(angle + Math.PI / 7)).toFixed(1)},${(by - pointe * Math.sin(angle + Math.PI / 7)).toFixed(1)}`;
            morceaux.push(
              `<g opacity="${op}"><line x1="${cxE.toFixed(1)}" y1="${cyE.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="${esc(e.couleur)}" stroke-width="${(e.epaisseur * k * plat.echelle).toFixed(1)}" stroke-linecap="round" stroke-dasharray="${L.toFixed(1)}" stroke-dashoffset="${(L * (1 - pr)).toFixed(1)}"/>${e.type === "fleche" && pr > 0.98 ? `<polygon points="${bx.toFixed(1)},${by.toFixed(1)} ${p1} ${p2}" fill="${esc(e.couleur)}"/>` : ""}</g>`,
            );
            continue;
          }
          const lw = (e.largeur / 100) * w;
          const lh = (e.hauteur / 100) * h;
          // Étape 31 : un élément extrudé peut aussi vivre dans une
          // transition libre, même dessin que dans une scène libre.
          if (estExtrude(e)) {
            const texte =
              e.type === "compteur" && e.compteur
                ? texteCompteur(e.compteur, t, { expressions: e.expressions, dureePlan: transitionActive.duree })
                : e.texte;
            morceaux.push(svgExtrusion(plat, t, w, h, texte, `ombre-extrusion-transition-${morceaux.length}`));
            continue;
          }
          if (e.type === "rectangle" || e.type === "cercle") {
            const rx = e.type === "cercle" ? lw / 2 : e.rayon * k;
            morceaux.push(
              `<g opacity="${op}" transform="${trans}"><rect x="${(-lw / 2).toFixed(1)}" y="${(-lh / 2).toFixed(1)}" width="${lw.toFixed(1)}" height="${lh.toFixed(1)}" rx="${rx.toFixed(1)}" fill="${esc(e.couleur)}"/></g>`,
            );
            continue;
          }
          if (e.type === "image" && e.src) {
            morceaux.push(
              `<g opacity="${op}" transform="${trans}"><image href="${esc(e.src)}" x="${(-lw / 2).toFixed(1)}" y="${(-lh / 2).toFixed(1)}" width="${lw.toFixed(1)}" height="${lh.toFixed(1)}" preserveAspectRatio="xMidYMid slice"/></g>`,
            );
            continue;
          }
          if (e.type === "particules") {
            const particules = particulesA(plat, t, w / h);
            morceaux.push(
              `<g>${particules.map((pt) => `<circle cx="${((pt.x / 100) * w).toFixed(1)}" cy="${((pt.y / 100) * h).toFixed(1)}" r="${Math.max(0.4, (pt.taille / 2) * k).toFixed(1)}" fill="${esc(pt.couleur)}" opacity="${pt.opacite.toFixed(3)}"/>`).join("")}</g>`,
            );
            continue;
          }
          const texte =
            e.type === "compteur" && e.compteur
              ? texteCompteur(e.compteur, t, { expressions: e.expressions, dureePlan: transitionActive.duree })
              : e.texte;
          if (texte)
            morceaux.push(
              `<g opacity="${op}" transform="${trans}"><text x="0" y="0" text-anchor="middle" dominant-baseline="middle" font-family="sans-serif" font-size="${(e.tailleTexte * k).toFixed(1)}" font-weight="${e.gras ? 800 : 400}" fill="${esc(e.couleur)}">${esc(texte)}</text></g>`,
            );
        }
        morceaux.push(
          `<g><rect x="10" y="${h - 64}" width="${Math.min(w - 20, 340)}" height="26" rx="6" fill="rgba(0,0,0,0.65)"/><text x="18" y="${h - 46}" font-family="sans-serif" font-size="12" font-weight="700" fill="#ffffff">${esc(transitionActive.nom)} : entrée ${valeurs.entree.echelle.toFixed(2)}/${valeurs.entree.opacite.toFixed(2)}, sortie ${valeurs.sortie.echelle.toFixed(2)}/${valeurs.sortie.opacite.toFixed(2)}</text></g>`,
        );
        return morceaux.join("");
      })()
    : "";

  const guidesSvg = estVertical
    ? `<rect x="18" y="72" width="${w - 36}" height="${h - 210}" fill="none" stroke="rgba(255,255,255,0.18)" stroke-dasharray="4 4"/>`
    : `<rect x="24" y="24" width="${w - 48}" height="${h - 48}" fill="none" stroke="rgba(255,255,255,0.15)" stroke-dasharray="4 4"/>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="${esc(fondCouleur)}"/>
  ${sceneSvg || `<g opacity="${tr.opacite.toFixed(2)}" transform="translate(${dx.toFixed(1)},${dy.toFixed(1)}) translate(${cx},${cy}) rotate(${tr.rotation.toFixed(1)}) scale(${tr.echelle.toFixed(2)}) translate(${-cx},${-cy})">
    <rect x="28" y="96" width="${w - 56}" height="4" rx="2" fill="${esc(accent)}"/>
    <text x="${cx}" y="${cy - 55}" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="600" fill="${esc(accent)}">${esc(info.titre.toUpperCase())}</text>
    ${lignesSvg}
  </g>`}
  ${transitionSvg}
  ${guidesSvg}
  ${stSvg}
  <rect x="0" y="0" width="${w}" height="28" fill="rgba(0,0,0,0.45)"/>
  <text x="12" y="19" font-family="sans-serif" font-size="12" fill="#ffffff">${esc(projet.titre.slice(0, 28))} | ${instant.toFixed(2)}s | Plan ${planIndex + 1}/${projet.plans.length}</text>
</svg>`;

  const resvg = new Resvg(svg, {
    fitTo: { mode: "width", value: w },
    font: {
      fontBuffers: [Buffer.from(POLICE_NORMALE, "base64"), Buffer.from(POLICE_GRASSE, "base64")],
      loadSystemFonts: false,
      defaultFontFamily: "Liberation Sans",
      sansSerifFamily: "Liberation Sans",
    },
  });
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
    transitionActive: transitionActive
      ? {
          planEntrant: transitionActive.planEntrant,
          nom: transitionActive.nom,
          tDansTransition: Number(transitionActive.tDansTransition.toFixed(2)),
          duree: Number(transitionActive.duree.toFixed(2)),
          elements: transitionActive.elements,
        }
      : null,
    sousTitresActifs,
  };
}
