import React from "react";
import { AbsoluteFill, Img, useCurrentFrame, useVideoConfig } from "remotion";
import { FPS, type ContenuSceneLibre, type Couleurs, type ElementLibre } from "./projet";
import { TEXTE } from "./animations";
import { arriveeTrait, clipRevelation, elementsTries, longueurTrace, progression, texteCompteur, unitesVisibles, valeursElement } from "./sceneLibreLogique";

// Étape 15 : rendu d'une scène libre composée par l'IA. Div et SVG seulement,
// donc identique dans l'aperçu du téléphone et dans l'export. Les positions
// sont en % du cadre, les tailles de texte et de trait en px sur 1080 de large.

const ElementVue: React.FC<{ element: ElementLibre; t: number }> = ({ element, t }) => {
  const { width, height } = useVideoConfig();
  const k = width / 1080;
  const v = valeursElement(element.imagesCles, t);
  const cx = ((element.x + v.x) / 100) * width;
  const cy = ((element.y + v.y) / 100) * height;
  const commun: React.CSSProperties = {
    position: "absolute",
    opacity: v.opacite,
    transform: `translate(-50%, -50%) scale(${v.echelle}) rotate(${v.rotation}deg)`,
  };

  if (element.type === "trace") {
    const pts = element.points.map((pt) => ({ x: ((pt.x + v.x) / 100) * width, y: ((pt.y + v.y) / 100) * height }));
    if (pts.length < 2) return null;
    const longueur = longueurTrace(pts);
    const p = progression(t, element.dessin);
    return (
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}
        style={{ position: "absolute", inset: 0, opacity: v.opacite }}>
        <polyline points={pts.map((pt) => `${pt.x},${pt.y}`).join(" ")} fill="none"
          stroke={element.couleur} strokeWidth={element.epaisseur * k}
          strokeLinecap="round" strokeLinejoin="round"
          strokeDasharray={longueur} strokeDashoffset={longueur * (1 - p)} />
      </svg>
    );
  }

  if (element.type === "ligne" || element.type === "fleche") {
    const { x2, y2 } = arriveeTrait(element);
    const ax = cx;
    const ay = cy;
    const bx = ((x2 + v.x) / 100) * width;
    const by = ((y2 + v.y) / 100) * height;
    const angle = Math.atan2(by - ay, bx - ax);
    const pointe = 26 * k * Math.max(0.6, element.epaisseur / 8);
    const p1x = bx - pointe * Math.cos(angle - Math.PI / 7);
    const p1y = by - pointe * Math.sin(angle - Math.PI / 7);
    const p2x = bx - pointe * Math.cos(angle + Math.PI / 7);
    const p2y = by - pointe * Math.sin(angle + Math.PI / 7);
    const longueur = Math.hypot(bx - ax, by - ay);
    const p = progression(t, element.dessin);
    return (
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        style={{ position: "absolute", inset: 0, opacity: v.opacite }}
      >
        <line x1={ax} y1={ay} x2={bx} y2={by} stroke={element.couleur} strokeWidth={element.epaisseur * k} strokeLinecap="round"
          strokeDasharray={longueur} strokeDashoffset={longueur * (1 - p)} />
        {element.type === "fleche" && p > 0.98 ? (
          <polygon points={`${bx},${by} ${p1x},${p1y} ${p2x},${p2y}`} fill={element.couleur} />
        ) : null}
      </svg>
    );
  }

  const largeur = (element.largeur / 100) * width;
  const hauteur = (element.hauteur / 100) * height;
  const boite: React.CSSProperties = {
    ...commun, left: cx, top: cy, width: largeur, height: hauteur,
    clipPath: element.revelation ? clipRevelation(element.revelation.direction, progression(t, element.revelation)) : undefined,
  };

  if (element.type === "rectangle") {
    return <div style={{ ...boite, background: element.couleur, borderRadius: element.rayon * k }} />;
  }
  if (element.type === "cercle") {
    return <div style={{ ...boite, background: element.couleur, borderRadius: "50%" }} />;
  }
  if (element.type === "image") {
    if (!element.src) return null;
    return (
      <div style={{ ...boite, overflow: "hidden", borderRadius: element.rayon * k }}>
        <Img src={element.src} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </div>
    );
  }
  // Texte libre.
  return (
    <div
      style={{
        ...boite,
        height: "auto",
        color: element.couleur,
        fontFamily: TEXTE,
        fontWeight: element.gras ? 800 : 400,
        fontSize: element.tailleTexte * k,
        lineHeight: 1.12,
        textAlign: "center",
        whiteSpace: "pre-wrap",
      }}
    >
      {element.type === "compteur" && element.compteur
        ? texteCompteur(element.compteur, t)
        : element.texteMode === "aucun"
          ? element.texte
          : (() => {
              const unites = element.texteMode === "mot" ? element.texte.split(/(\s+)/) : [...element.texte];
              const visibles = unitesVisibles(element.texte, element.texteMode, element.texteDebut, element.textePas, t);
              let rang = 0;
              return unites.map((u, i) => {
                if (element.texteMode === "mot" && /^\s+$/.test(u)) return u;
                rang++;
                return (
                  <span key={i} style={{ opacity: rang <= visibles ? 1 : 0 }}>{u}</span>
                );
              });
            })()}
    </div>
  );
};

export const SceneLibre: React.FC<{ contenu: ContenuSceneLibre; couleurs: Couleurs; duree: number }> = ({
  contenu,
  couleurs,
}) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  return (
    <AbsoluteFill style={{ backgroundColor: couleurs[contenu.fond], overflow: "hidden" }}>
      {elementsTries(contenu.elements).map((element) => (
        <ElementVue key={element.id} element={element} t={t} />
      ))}
    </AbsoluteFill>
  );
};
