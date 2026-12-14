import React from "react";
import { AbsoluteFill, Img, OffthreadVideo, useCurrentFrame, useVideoConfig } from "remotion";
import { FPS, type ContenuSceneLibre, type Couleurs } from "./projet";
import { MONO, TEXTE, TITRE } from "./animations";
import { couchesTexteExtrude, dessinFormeExtrudee, echelleProfondeur, estExtrude, ombrageCouleur, resserrementFace, valeursExtrusion, vecteurProfondeur, type Point } from "./extrusion";
import { clipRevelation, courbureUnite, etalonnageCouleurActif, filtreEtalonnageSvg, filtreFlouSvg, filtreLumiere, grainA, longueurTrace, masqueCssUrl, matriceDeformation, particulesA, progression, sceneAplatie, texteCompteur, transformElementCSS, unitesVisibles, valeursEtalonnage, vignettageCss, type ElementAplati } from "./sceneLibreLogique";

// Étape 15 : rendu d'une scène libre composée par l'IA. Div et SVG seulement,
// donc identique dans l'aperçu du téléphone et dans l'export. Les positions
// sont en % du cadre, les tailles de texte et de trait en px sur 1080 de large.

// Étape 20 : l'élément arrive aplati, position finale dans le cadre,
// parentage et groupes déjà calculés par aplatirElements.
// Étape 23 : la déformation entre dans le transform des éléments en boîte,
// et le masque polygone découpe le dessin fini, dans ElementVue ci-dessous.
// Étape 28 : ressorts et physique sont calculés dans aplatirElements,
// par les formules directes de src/physique.ts, déterministes.
// Étape 29 : l'audio qui pilote l'animation est calculé dans
// aplatirElements depuis les pistes de niveaux gardées dans le projet,
// par src/audioPilote.ts, donc même pulse dans l'aperçu et l'export.
// Étape 25 : les expressions simples sont calculées dans aplatirElements
// et texteCompteur, partagés avec l'aperçu serveur, donc même image.
// Étape 31 : texte 3D et formes extrudées. Le dessin vient de
// src/extrusion.ts, calcul pur en SVG sans WebGL : face avant, côtés
// ombrés selon la lumière, face arrière et ombre au sol pour les
// formes, couches décalées pour le texte. Même calcul dans l'aperçu
// serveur, donc même image partout, et le code 3D de l'étape 13 ne se
// charge pas pour une scène libre.
// Étape 24 : étalonnage et flou de mouvement sont des filtres SVG définis
// une fois par scène, posés ici en CSS url, dans cet ordre : couleur,
// puis flou directionnel, puis lueur et ombre portée de l'étape 22.
// L'aperçu serveur pose les mêmes filtres SVG sur ses groupes.
const idFiltre = (prefixe: string, plat: ElementAplati, genre: string) =>
  `${prefixe}-${genre}-${plat.element.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`;

const filtreElement = (prefixe: string, plat: ElementAplati, k: number): string | undefined => {
  const morceaux: string[] = [];
  if (etalonnageCouleurActif(plat.etalonnage))
    morceaux.push(`url(#${idFiltre(prefixe, plat, "etalonnage")})`);
  if (plat.flou.longueur > 0) morceaux.push(`url(#${idFiltre(prefixe, plat, "flou")})`);
  const lumiere = filtreLumiere(plat.element, k);
  if (lumiere) morceaux.push(lumiere);
  return morceaux.length ? morceaux.join(" ") : undefined;
};

const ElementDessin: React.FC<{ plat: ElementAplati; t: number; prefixe: string; dureePlan: number }> = ({ plat, t, prefixe, dureePlan }) => {
  const { element } = plat;
  const { width, height } = useVideoConfig();
  const k = width / 1080;
  const cx = (plat.x / 100) * width;
  const cy = (plat.y / 100) * height;
  const commun: React.CSSProperties = {
    position: "absolute",
    opacity: plat.opacite,
    transform: transformElementCSS(plat, k),
    filter: filtreElement(prefixe, plat, k),
  };

  if (element.type === "trace") {
    const pts = plat.points.map((pt) => ({ x: (pt.x / 100) * width, y: (pt.y / 100) * height }));
    if (pts.length < 2) return null;
    const longueur = longueurTrace(pts);
    const p = progression(t, element.dessin);
    return (
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}
        style={{ position: "absolute", inset: 0, opacity: plat.opacite, filter: filtreElement(prefixe, plat, k) }}>
        <polyline points={pts.map((pt) => `${pt.x},${pt.y}`).join(" ")} fill="none"
          stroke={element.couleur} strokeWidth={element.epaisseur * k * plat.echelle}
          strokeLinecap="round" strokeLinejoin="round"
          strokeDasharray={longueur} strokeDashoffset={longueur * (1 - p)} />
      </svg>
    );
  }

  if (element.type === "ligne" || element.type === "fleche") {
    const ax = cx;
    const ay = cy;
    const bx = (plat.x2 / 100) * width;
    const by = (plat.y2 / 100) * height;
    const angle = Math.atan2(by - ay, bx - ax);
    const pointe = 26 * k * plat.echelle * Math.max(0.6, element.epaisseur / 8);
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
        style={{ position: "absolute", inset: 0, opacity: plat.opacite, filter: filtreElement(prefixe, plat, k) }}
      >
        <line x1={ax} y1={ay} x2={bx} y2={by} stroke={element.couleur} strokeWidth={element.epaisseur * k * plat.echelle} strokeLinecap="round"
          strokeDasharray={longueur} strokeDashoffset={longueur * (1 - p)} />
        {element.type === "fleche" && p > 0.98 ? (
          <polygon points={`${bx},${by} ${p1x},${p1y} ${p2x},${p2y}`} fill={element.couleur} />
        ) : null}
      </svg>
    );
  }


  // Étape 22 : émetteur de particules. Les positions viennent de
  // particulesA, la même fonction pure que l'aperçu serveur : même
  // graine, même instant, même image. Un seul SVG pour tout l'émetteur.
  if (element.type === "particules") {
    const particules = particulesA(plat, t, width / height);
    if (!particules.length) return null;
    return (
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        style={{ position: "absolute", inset: 0, filter: filtreElement(prefixe, plat, k) }}
      >
        {particules.map((pt, i) => {
          const px = (pt.x / 100) * width;
          const py = (pt.y / 100) * height;
          if (pt.forme === "trait") {
            const rad = (pt.angle * Math.PI) / 180;
            const longueur = pt.longueur * k;
            return (
              <line key={i} x1={px - Math.cos(rad) * longueur} y1={py - Math.sin(rad) * longueur}
                x2={px} y2={py} stroke={pt.couleur} strokeWidth={Math.max(1, pt.taille * k)}
                strokeLinecap="round" opacity={pt.opacite} />
            );
          }
          return (
            <circle key={i} cx={px} cy={py} r={Math.max(0.5, (pt.taille / 2) * k)}
              fill={pt.couleur} opacity={pt.opacite} />
          );
        })}
      </svg>
    );
  }

  const largeur = (element.largeur / 100) * width;
  const hauteur = (element.hauteur / 100) * height;
  const boite: React.CSSProperties = {
    ...commun, left: cx, top: cy, width: largeur, height: hauteur,
    clipPath: element.revelation ? clipRevelation(element.revelation.direction, progression(t, element.revelation)) : undefined,
  };

  // Étape 31 : élément extrudé, forme ou texte. Un seul SVG plein
  // cadre, comme les particules, transformé au centre de l'élément.
  if (estExtrude(element)) {
    const valeurs = valeursExtrusion(element.extrusion, t);
    const matrice = matriceDeformation(plat.deformation);
    const trans = `translate(${cx} ${cy}) rotate(${plat.rotation}) scale(${plat.echelle * echelleProfondeur(valeurs)}) matrix(${matrice.map((v) => v.toFixed(4)).join(" ")} 0 0)`;
    const idOmbre = idFiltre(prefixe, plat, "ombre-extrusion");
    const sigma = (valeurs.ombre.flou * k) / 2;
    const defsOmbre = valeurs.ombre.opacite > 0 && sigma > 0 ? (
      <defs>
        <filter id={idOmbre} x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation={sigma} />
        </filter>
      </defs>
    ) : null;
    const chemin = (tours: Point[][]) =>
      tours
        .map((tour) => tour.map((pt, i) => `${i === 0 ? "M" : "L"}${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(" ") + " Z")
        .join(" ");
    const styleSvg: React.CSSProperties = {
      position: "absolute",
      inset: 0,
      opacity: plat.opacite,
      filter: filtreElement(prefixe, plat, k),
    };
    if (element.type === "texte" || element.type === "compteur") {
      const affiche = element.type === "compteur" && element.compteur
        ? texteCompteur(element.compteur, t, { expressions: element.expressions, dureePlan })
        : element.texteMode === "aucun"
          ? element.texte
          : element.texteMode === "mot"
            ? element.texte.split(/\s+/).slice(0, unitesVisibles(element.texte, "mot", element.texteDebut, element.textePas, t)).join(" ")
            : [...element.texte].slice(0, unitesVisibles(element.texte, "lettre", element.texteDebut, element.textePas, t)).join("");
      const lignes = affiche.split("\n");
      const taille = element.tailleTexte * k;
      const police = valeurs.police === "titre" ? TITRE : valeurs.police === "mono" ? MONO : TEXTE;
      const poids = valeurs.police === "titre" ? 400 : valeurs.police === "mono" ? 700 : element.gras ? 800 : 400;
      const resserrement = resserrementFace(valeurs);
      const vecteur = vecteurProfondeur(valeurs, k);
      const couches = couchesTexteExtrude(element, valeurs, k);
      const texteCouche = (decalage: Point, couleur: string, opacite = 1) =>
        lignes.map((ligne, i) => (
          <text
            key={`${decalage.x}-${decalage.y}-${i}`}
            x={decalage.x}
            y={decalage.y + (i - (lignes.length - 1) / 2) * taille * 1.12}
            textAnchor="middle"
            dominantBaseline="middle"
            fontFamily={police}
            fontSize={taille}
            fontWeight={poids}
            fill={couleur}
            opacity={opacite}
          >
            {ligne}
          </text>
        ));
      const face = couches[couches.length - 1];
      return (
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={styleSvg}>
          {defsOmbre}
          <g transform={trans}>
            <g transform={`scale(${resserrement.x} ${resserrement.y})`}>
              {valeurs.ombre.opacite > 0 ? (
                <g filter={sigma > 0 ? `url(#${idOmbre})` : undefined}>
                  {texteCouche(
                    {
                      x: vecteur.x + valeurs.ombre.decalageX * k,
                      y: vecteur.y + valeurs.ombre.decalageY * k,
                    },
                    valeurs.ombre.couleur,
                    valeurs.ombre.opacite,
                  )}
                </g>
              ) : null}
              {couches.slice(0, -1).map((couche) => texteCouche(couche.decalage, couche.couleur))}
              {valeurs.biseau > 0 ? (
                texteCouche(
                  { x: -valeurs.biseau * 0.35 * k, y: -valeurs.biseau * 0.35 * k },
                  ombrageCouleur(face.couleur, 1.25),
                )
              ) : null}
              {texteCouche(face.decalage, face.couleur)}
            </g>
          </g>
        </svg>
      );
    }
    const dessin = dessinFormeExtrudee(element, valeurs, largeur, hauteur, k);
    return (
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={styleSvg}>
        {defsOmbre}
        <g transform={trans}>
          {valeurs.ombre.opacite > 0 ? (
            <path
              d={chemin(dessin.ombrePoints)}
              fillRule="evenodd"
              fill={valeurs.ombre.couleur}
              opacity={valeurs.ombre.opacite}
              filter={sigma > 0 ? `url(#${idOmbre})` : undefined}
            />
          ) : null}
          <path d={chemin(dessin.arriere)} fillRule="evenodd" fill={dessin.couleurArriere} />
          {dessin.cotes.map((cote, i) => (
            <polygon
              key={i}
              points={cote.points.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(" ")}
              fill={cote.couleur}
            />
          ))}
          <path d={chemin(dessin.face)} fillRule="evenodd" fill={dessin.couleurFace} />
          {dessin.biseau ? (
            <path
              d={chemin(dessin.biseau)}
              fill="none"
              stroke={dessin.couleurBiseau}
              strokeWidth={Math.max(1, valeurs.biseau * k)}
            />
          ) : null}
        </g>
      </svg>
    );
  }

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
  // Étape 27 : élément vidéo, sujet détouré ou non. Le contour de
  // rotoscopie vit dans masqueLibre et découpe ce dessin comme les
  // autres, dans ElementVue. debutSource et vitesse disent le passage.
  if (element.type === "video") {
    if (!element.src) return null;
    return (
      <div style={{ ...boite, overflow: "hidden", borderRadius: element.rayon * k }}>
        <OffthreadVideo
          src={element.src}
          startFrom={Math.max(0, Math.round((element.debutSource ?? 0) * FPS))}
          playbackRate={element.vitesse ?? 1}
          volume={element.volume ?? 0}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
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
      {(() => {
        const affiche = element.type === "compteur" && element.compteur
          ? texteCompteur(element.compteur, t, { expressions: element.expressions, dureePlan })
          : element.texte;
        const visibles = element.type === "compteur"
          ? Number.MAX_SAFE_INTEGER
          : unitesVisibles(element.texte, element.texteMode, element.texteDebut, element.textePas, t);
        // Étape 23 : texte en arc. Chaque lettre ou chaque mot se pose
        // avec le décalage de courbureUnite, même formule que l'aperçu.
        if (plat.deformation.courbure !== 0) {
          let rangGlobal = 0;
          return affiche.split("\n").map((ligne, li) => {
            const unites = element.texteMode === "mot" && element.type !== "compteur"
              ? ligne.split(/(\s+)/).filter((u) => u.length > 0)
              : [...ligne];
            const vraies = unites.filter((u) => !/^\s+$/.test(u));
            let rangLigne = -1;
            return (
              <div key={li}>
                {unites.map((u, i) => {
                  if (/^\s+$/.test(u))
                    return <span key={i} style={{ display: "inline-block", width: "0.3em" }} />;
                  rangLigne++;
                  rangGlobal++;
                  const arc = courbureUnite(rangLigne, vraies.length, plat.deformation.courbure, element.tailleTexte);
                  return (
                    <span
                      key={i}
                      style={{
                        display: "inline-block",
                        opacity: rangGlobal <= visibles ? 1 : 0,
                        transform: `translateY(${(arc.decalageY * k).toFixed(1)}px) rotate(${arc.rotation.toFixed(2)}deg)`,
                      }}
                    >
                      {u}
                    </span>
                  );
                })}
              </div>
            );
          });
        }
        if (element.type === "compteur" || element.texteMode === "aucun") return affiche;
        const unites = element.texteMode === "mot" ? element.texte.split(/(\s+)/) : [...element.texte];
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

// Étape 23 : découpe par les masques du cadre. Chaque masque est une image
// SVG posée en mask CSS sur tout le cadre, polygone final déjà calculé par
// aplatirElements et la caméra. Plusieurs masques : couches emboîtées, la
// partie visible passe tous les masques. Bord doux et inversion compris.
const ElementVue: React.FC<{ plat: ElementAplati; t: number; prefixe: string; dureePlan: number }> = ({ plat, t, prefixe, dureePlan }) => {
  const { width, height } = useVideoConfig();
  const k = width / 1080;
  let dessin = <ElementDessin plat={plat} t={t} prefixe={prefixe} dureePlan={dureePlan} />;
  for (const masque of plat.masques) {
    const url = masqueCssUrl(masque, width, height, k);
    dessin = (
      <div
        style={{
          position: "absolute",
          inset: 0,
          WebkitMaskImage: url,
          maskImage: url,
          WebkitMaskSize: "100% 100%",
          maskSize: "100% 100%",
          WebkitMaskRepeat: "no-repeat",
          maskRepeat: "no-repeat",
        }}
      >
        {dessin}
      </div>
    );
  }
  return dessin;
};

// Étape 30 : fondTransparent sert aux éléments d'une transition libre,
// posés par-dessus les deux plans sans couvrir le passage.
export const SceneLibre: React.FC<{ contenu: ContenuSceneLibre; couleurs: Couleurs; duree: number; fondTransparent?: boolean }> = ({
  contenu,
  couleurs,
  duree,
  fondTransparent = false,
}) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const { width, height } = useVideoConfig();
  const k = width / 1080;
  const prefixe = `scene-${React.useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  // Étape 25 : dureePlan sert aux expressions progression et
  // compteur-progression, liées à l'avancement du plan.
  const plats = sceneAplatie(contenu.elements, contenu.camera, t, width / height, {
    flouMouvement: contenu.flouMouvement,
    dureePlan: duree,
    // Étape 26 : les pistes collent les éléments suivis au point de la
    // vidéo de fond, même calcul dans l'aperçu et dans l'export.
    pistesSuivi: contenu.pistesSuivi,
    // Étape 29 : les pistes de niveaux sonores pilotent les éléments
    // qui portent audioPilote, même calcul dans l'aperçu et l'export.
    pistesAudio: contenu.pistesAudio,
  });
  // Étape 24 : étalonnage de scène, fond compris, puis grain et
  // vignettage par-dessus. Mêmes calculs que l'aperçu serveur.
  const etalonnageScene = valeursEtalonnage(contenu.etalonnage, t);
  const grain = grainA(etalonnageScene.graineGrain, t, etalonnageScene.grain);
  const hauteur1080 = (1080 * height) / width;
  const definitions = [
    ...(etalonnageCouleurActif(etalonnageScene)
      ? [filtreEtalonnageSvg(`${prefixe}-etalonnage-scene`, etalonnageScene)]
      : []),
    ...plats.flatMap((plat) => [
      ...(etalonnageCouleurActif(plat.etalonnage)
        ? [filtreEtalonnageSvg(idFiltre(prefixe, plat, "etalonnage"), plat.etalonnage)]
        : []),
      ...(plat.flou.longueur > 0
        ? [filtreFlouSvg(idFiltre(prefixe, plat, "flou"), plat.flou, k)]
        : []),
    ]),
  ];
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {definitions.length ? (
        <svg width={0} height={0} style={{ position: "absolute" }} aria-hidden
          dangerouslySetInnerHTML={{ __html: `<defs>${definitions.join("")}</defs>` }} />
      ) : null}
      <AbsoluteFill
        style={{
          backgroundColor: fondTransparent ? "transparent" : couleurs[contenu.fond],
          filter: etalonnageCouleurActif(etalonnageScene)
            ? `url(#${prefixe}-etalonnage-scene)`
            : undefined,
        }}
      >
        {contenu.videoFond ? (
          // Étape 26 : vidéo de fond, plein cadre recadré comme un plan
          // vidéo. Le moment source vaut debutSource plus le moment du
          // plan fois vitesse, par startFrom et playbackRate. La caméra
          // de scène est refusée avec une vidéo de fond par le schéma,
          // pour que le point suivi reste le point de la vidéo.
          <OffthreadVideo
            src={contenu.videoFond.src}
            startFrom={Math.max(0, Math.round(contenu.videoFond.debutSource * FPS))}
            playbackRate={contenu.videoFond.vitesse}
            volume={contenu.videoFond.volume}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
              objectPosition: `${50 + contenu.videoFond.recadrageX}% ${50 + contenu.videoFond.recadrageY}%`,
            }}
          />
        ) : null}
        {plats.map((plat) => (
          <ElementVue key={plat.element.id} plat={plat} t={t} prefixe={prefixe} dureePlan={duree} />
        ))}
      </AbsoluteFill>
      {etalonnageScene.vignettage > 0 ? (
        <AbsoluteFill style={{ background: vignettageCss(etalonnageScene.vignettage), pointerEvents: "none" }} />
      ) : null}
      {grain.length ? (
        <svg
          width={width}
          height={height}
          viewBox={`0 0 1080 ${hauteur1080}`}
          preserveAspectRatio="none"
          style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
        >
          {grain.map((point, i) => (
            <circle
              key={i}
              cx={(point.x / 100) * 1080}
              cy={(point.y / 100) * hauteur1080}
              r={point.rayon}
              fill={point.clair ? "#ffffff" : "#000000"}
              opacity={point.opacite}
            />
          ))}
        </svg>
      ) : null}
    </AbsoluteFill>
  );
};
