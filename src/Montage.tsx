import React from "react";
import {
  AbsoluteFill,
  Audio,
  Easing,
  Img,
  OffthreadVideo,
  Sequence,
  cancelRender,
  continueRender,
  delayRender,
  interpolate,
  useCurrentFrame,
  useRemotionEnvironment,
  useVideoConfig,
} from "remotion";
import { CameraMotionBlur } from "@remotion/motion-blur";
import { ANIMATIONS, TEXTE } from "./animations";
import { FPS, type Calque, type Contenu3D, type Couleurs, type ImageCle, type Plan, type Projet, type TransitionLibre } from "./projet";
import { filtreLut, masqueCss, matriceFondVert } from "./effetsAvances";
import { SceneLibre } from "./SceneLibre";
import { masqueCssUrl } from "./sceneLibreLogique";
import { pointsMasqueTransition, valeursTransitionLibre } from "./transitionLibre";

// Transforme un projet (le fichier JSON) en vidéo Remotion.
// Les plans s'enchaînent sur la piste principale ; les calques se posent par-dessus.

const images = (secondes: number) => Math.max(1, Math.round(secondes * FPS));

const Media: React.FC<{ plan: Plan; couleurs: Couleurs }> = ({ plan, couleurs }) => {
  const frame = useCurrentFrame();
  const c = plan.contenu;
  if (c.type === "animation" || c.type === "3d" || c.type === "scene-libre") return null;
  const zoom = c.zoom ? interpolate(frame, [0, images(plan.duree)], [1, 1.08]) : 1;
  // Étape 11 : recadrage. Sans réglage, plein cadre centré comme avant.
  // x et y décalent le sujet par rapport au centre, en %.
  const recadrage = plan.recadrage ?? { fond: "plein" as const, x: 0, y: 0 };
  const filtre = c.noirEtBlanc ? "grayscale(1) contrast(1.1)" : undefined;
  const media = (style: React.CSSProperties, muet = false) =>
    c.type === "video" ? (
      <OffthreadVideo
        src={c.src}
        startFrom={images(c.debutSource)}
        volume={muet ? 0 : c.volume}
        playbackRate={c.vitesse}
        style={style}
      />
    ) : (
      <Img src={c.src} style={style} />
    );

  if (recadrage.fond === "plein") {
    // Plein cadre recadré : l'image remplit tout, le sujet se déplace avec x et y.
    return (
      <AbsoluteFill style={{ backgroundColor: "black" }}>
        {media({
          width: "100%",
          height: "100%",
          objectFit: "cover",
          objectPosition: `${50 + recadrage.x}% ${50 + recadrage.y}%`,
          transform: `scale(${zoom})`,
          filter: filtre,
        })}
      </AbsoluteFill>
    );
  }

  // Fond flouté ou couleur unie : l'image entière reste visible, sujet au centre
  // ou décalé avec x et y. Le fond flouté est la même image, agrandie et floutée,
  // sans le son pour la vidéo.
  return (
    <AbsoluteFill style={{ backgroundColor: recadrage.fond === "couleur" ? couleurs.sombre : "black", overflow: "hidden" }}>
      {recadrage.fond === "flou"
        ? media(
            {
              width: "100%",
              height: "100%",
              objectFit: "cover",
              transform: "scale(1.25)",
              filter: `${filtre ? `${filtre} ` : ""}blur(48px) brightness(0.75)`,
            },
            true,
          )
        : null}
      <AbsoluteFill style={{ transform: `translate(${recadrage.x}%, ${recadrage.y}%)` }}>
        {media({
          width: "100%",
          height: "100%",
          objectFit: "contain",
          transform: `scale(${zoom})`,
          filter: filtre,
        })}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// Courbes de Material 3 (mêmes valeurs que COURBES dans regles.ts) et linéaire.
const EASINGS: Record<ImageCle["courbe"], (t: number) => number> = {
  entree: Easing.bezier(0.05, 0.7, 0.1, 1),
  sortie: Easing.bezier(0.3, 0, 0.8, 0.15),
  standard: Easing.bezier(0.2, 0, 0, 1),
  lineaire: (t) => t,
};

const PROPRIETES = ["x", "y", "echelle", "rotation", "opacite"] as const;

/** Valeurs des images clés à l'instant donné (en secondes depuis le début du plan). */
export const valeursImagesCles = (cles: ImageCle[], t: number) => {
  const neutre = { x: 0, y: 0, echelle: 1, rotation: 0, opacite: 1 };
  if (!cles.length) return neutre;
  const triees = [...cles].sort((a, b) => a.t - b.t);
  if (t <= triees[0].t) return { ...neutre, ...pick(triees[0]) };
  const der = triees[triees.length - 1];
  if (t >= der.t) return { ...neutre, ...pick(der) };
  const i = triees.findIndex((k) => k.t > t);
  const a = triees[i - 1];
  const b = triees[i];
  const p = EASINGS[b.courbe]((t - a.t) / Math.max(1e-6, b.t - a.t));
  const r = { ...neutre };
  for (const k of PROPRIETES) r[k] = a[k] + (b[k] - a[k]) * p;
  return r;
};
const pick = (k: ImageCle) => ({ x: k.x, y: k.y, echelle: k.echelle, rotation: k.rotation, opacite: k.opacite });

/** Entrée du plan selon sa transition, sur « avance » images. */
const entree = (plan: Plan, frame: number, avance: number) => {
  const tr = plan.transition;
  if (tr.type === "coupe" || tr.type === "libre" || avance <= 0) return { opacite: 1, x: 0, y: 0, echelle: 1, flash: 0 };
  const p = Easing.bezier(0.2, 0, 0, 1)(Math.min(1, Math.max(0, frame / avance)));
  switch (tr.type) {
    case "fondu":
      return { opacite: p, x: 0, y: 0, echelle: 1, flash: 0 };
    case "glisse-gauche":
      return { opacite: 1, x: (1 - p) * 100, y: 0, echelle: 1, flash: 0 };
    case "glisse-droite":
      return { opacite: 1, x: -(1 - p) * 100, y: 0, echelle: 1, flash: 0 };
    case "glisse-haut":
      return { opacite: 1, x: 0, y: (1 - p) * 100, echelle: 1, flash: 0 };
    case "glisse-bas":
      return { opacite: 1, x: 0, y: -(1 - p) * 100, echelle: 1, flash: 0 };
    case "zoom":
      return { opacite: p, x: 0, y: 0, echelle: 1.25 - 0.25 * p, flash: 0 };
    case "flash":
      return { opacite: 1, x: 0, y: 0, echelle: 1, flash: 1 - p };
  }
};

/** Filtres de couleur et voile de température. */
const filtreCouleur = (plan: Plan) => {
  const c = plan.couleur;
  if (!c) return { filter: undefined as string | undefined, temperature: 0 };
  return {
    filter: `brightness(${c.luminosite}) contrast(${c.contraste}) saturate(${c.saturation})`,
    temperature: c.temperature,
  };
};

/** Le plan avec ses images clés, sa transition d'entrée et sa couleur. Le flou de mouvement
 *  entoure tout le plan habillé, pour que le mouvement lui-même laisse une traînée. */
type SortieLibre = { libre: TransitionLibre; avance: number; dureeImages: number };

const Habillage: React.FC<{ plan: Plan; avance: number; sortie?: SortieLibre; children: React.ReactNode }> = (props) =>
  props.plan.flouMouvement ? (
    <CameraMotionBlur shutterAngle={180} samples={6}>
      <HabillageSimple {...props} />
    </CameraMotionBlur>
  ) : (
    <HabillageSimple {...props} />
  );

const HabillageSimple: React.FC<{ plan: Plan; avance: number; sortie?: SortieLibre; children: React.ReactNode }> = ({ plan, avance, sortie, children }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  // Les images clés comptent depuis l'apparition du plan.
  const v = valeursImagesCles(plan.imagesCles, frame / FPS);
  const e = entree(plan, frame, avance);
  const { filter, temperature } = filtreCouleur(plan);
  // Étape 12 : fond vert (filtre SVG, voir effetsAvances.ts), LUT et masque.
  // Le fond de remplacement se pose derrière le sujet, hors du filtre, pour
  // ne pas être retiré avec la couleur clé. Le masque couvre tout le plan.
  const idFiltre = `fond-vert-${React.useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const filtres = [plan.fondVert ? `url(#${idFiltre})` : undefined, filter, filtreLut(plan.lut)]
    .filter(Boolean)
    .join(" ");
  const masque = plan.masque ? masqueCss(plan.masque) : undefined;
  // Étape 30 : transition libre. Le plan qui entre joue sa composition
  // pendant les images d'avance, le plan qui sort joue la sortie de la
  // transition du plan suivant pendant ses dernières images. Même calcul
  // pur que l'aperçu serveur, donc même image partout.
  const libreEntree = plan.transition.type === "libre" ? plan.transition.libre : undefined;
  const tEntree = avance > 0 && frame < avance ? frame / FPS : undefined;
  const valeursEntree =
    libreEntree && tEntree !== undefined ? valeursTransitionLibre(libreEntree, tEntree).entree : undefined;
  const debutSortie = sortie ? sortie.dureeImages - sortie.avance : 0;
  const tSortie = sortie && frame >= debutSortie ? (frame - debutSortie) / FPS : undefined;
  const valeursSortie =
    sortie && tSortie !== undefined ? valeursTransitionLibre(sortie.libre, tSortie).sortie : undefined;
  const masqueTransition =
    libreEntree && tEntree !== undefined && libreEntree.masqueEntree
      ? { points: pointsMasqueTransition(libreEntree.masqueEntree, tEntree)!, inverser: libreEntree.masqueEntree.inverser, douceur: libreEntree.masqueEntree.douceur }
      : sortie && tSortie !== undefined && sortie.libre.masqueSortie
        ? { points: pointsMasqueTransition(sortie.libre.masqueSortie, tSortie)!, inverser: sortie.libre.masqueSortie.inverser, douceur: sortie.libre.masqueSortie.douceur }
        : undefined;
  const urlMasqueTransition = masqueTransition
    ? masqueCssUrl(masqueTransition, width, height, width / 1080)
    : undefined;
  const styleMasqueTransition: React.CSSProperties = urlMasqueTransition
    ? {
        maskImage: urlMasqueTransition,
        WebkitMaskImage: urlMasqueTransition,
        maskSize: "100% 100%",
        WebkitMaskSize: "100% 100%",
        maskRepeat: "no-repeat",
        WebkitMaskRepeat: "no-repeat",
      }
    : {};
  const opaciteLibre = (valeursEntree?.opacite ?? 1) * (valeursSortie?.opacite ?? 1);
  const transformLibre = [
    valeursEntree
      ? `translate(${valeursEntree.x}%, ${valeursEntree.y}%) scale(${valeursEntree.echelle}) rotate(${valeursEntree.rotation}deg)`
      : "",
    valeursSortie
      ? `translate(${valeursSortie.x}%, ${valeursSortie.y}%) scale(${valeursSortie.echelle}) rotate(${valeursSortie.rotation}deg)`
      : "",
  ]
    .filter(Boolean)
    .join(" ");
  const styleMasque: React.CSSProperties = masque
    ? {
        maskImage: masque.image,
        WebkitMaskImage: masque.image,
        maskSize: "100% 100%",
        WebkitMaskSize: "100% 100%",
        maskRepeat: "no-repeat",
        WebkitMaskRepeat: "no-repeat",
        maskComposite: masque.composite,
        WebkitMaskComposite: masque.composite === "intersect" ? "source-in" : "source-over",
      }
    : {};
  return (
    <AbsoluteFill
      style={{
        opacity: e.opacite * v.opacite * opaciteLibre,
        transform: `translate(${e.x}%, ${e.y}%) scale(${e.echelle}) ${transformLibre}`,
        ...styleMasqueTransition,
      }}
    >
      {plan.fondVert ? (
        <svg width={0} height={0} style={{ position: "absolute" }} aria-hidden>
          <defs>
            <filter id={idFiltre} colorInterpolationFilters="sRGB">
              <feColorMatrix type="matrix" values={matriceFondVert(plan.fondVert).join(" ")} />
            </filter>
          </defs>
        </svg>
      ) : null}
      <AbsoluteFill
        style={{ transform: `translate(${v.x}%, ${v.y}%) scale(${v.echelle}) rotate(${v.rotation}deg)`, ...styleMasque }}
      >
        {plan.fondVert?.fond ? <AbsoluteFill style={{ backgroundColor: plan.fondVert.fond }} /> : null}
        <AbsoluteFill style={{ filter: filtres || undefined }}>
          {children}
          {temperature !== 0 ? (
            <AbsoluteFill style={{ background: temperature > 0 ? "#ff8a2a" : "#2a7bff", mixBlendMode: "soft-light", opacity: Math.abs(temperature) * 0.5 }} />
          ) : null}
        </AbsoluteFill>
      </AbsoluteFill>
      {e.flash > 0 ? <AbsoluteFill style={{ background: "white", opacity: e.flash }} /> : null}
    </AbsoluteFill>
  );
};

// Étape 13 : le plan 3D (Three.js) est chargé seulement quand un plan 3D
// joue. Les projets sans 3D ne téléchargent pas Three.js dans l'éditeur, et
// le rendu attend le chargement avant de dessiner l'image (delayRender).
type Composant3D = React.ComponentType<{ contenu: Contenu3D; couleurs: Couleurs; dureeImages: number }>;
let promesse3D: Promise<Composant3D> | null = null;
const charger3D = (): Promise<Composant3D> => {
  if (!promesse3D) promesse3D = import("./Scene3D").then((m) => m.Plan3D);
  return promesse3D;
};

const Plan3DLazy: React.FC<{ contenu: Contenu3D; couleurs: Couleurs; dureeImages: number }> = (props) => {
  const [Composant, setComposant] = React.useState<Composant3D | null>(null);
  const { isRendering } = useRemotionEnvironment();
  React.useEffect(() => {
    let vivant = true;
    const poignee = delayRender("Chargement de la 3D");
    charger3D().then(
      (C) => {
        if (!vivant) return;
        setComposant(() => C);
        continueRender(poignee);
      },
      (erreur) => {
        if (!vivant) return;
        if (isRendering) cancelRender(erreur instanceof Error ? erreur : new Error(String(erreur)));
        else {
          console.error("La 3D n'a pas pu se charger dans l'aperçu.", erreur);
          continueRender(poignee);
        }
      },
    );
    return () => {
      vivant = false;
    };
  }, [isRendering]);
  if (!Composant) {
    return <AbsoluteFill style={{ backgroundColor: props.couleurs[props.contenu.fond] }} />;
  }
  return <Composant {...props} />;
};

const PlanVue: React.FC<{ plan: Plan; couleurs: Couleurs }> = ({ plan, couleurs }) => {
  const c = plan.contenu;
  if (c.type === "3d") {
    return <Plan3DLazy contenu={c} couleurs={couleurs} dureeImages={images(plan.duree)} />;
  }
  if (c.type === "scene-libre") {
    return <SceneLibre contenu={c} couleurs={couleurs} duree={plan.duree} />;
  }
  if (c.type === "animation") {
    const { Composant } = ANIMATIONS[c.animation];
    return <Composant reglages={c.reglages} couleurs={couleurs} dureeImages={images(plan.duree)} />;
  }
  return <Media plan={plan} couleurs={couleurs} />;
};

const SousTitre: React.FC<{ texte: string }> = ({ texte }) => {
  const { width, height } = useVideoConfig();
  const vertical = height > width;
  const frame = useCurrentFrame();
  const apparition = interpolate(frame, [0, 4], [0.85, 1], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ alignItems: "center" }}>
      <div
        style={{
          position: "absolute",
          // Ancré en bas dans les deux formats (étape 11) : même sur plusieurs
          // lignes, le texte ne sort jamais du cadre. En 9:16, la marge du bas
          // laisse le sous-titre au-dessus des boutons de TikTok et d'Instagram.
          bottom: vertical ? height * 0.13 : height * 0.06,
          left: width * 0.08,
          width: width * 0.84,
          textAlign: "center",
          fontFamily: TEXTE,
          fontWeight: 800,
          fontSize: vertical ? 58 : 46,
          lineHeight: 1.15,
          color: "white",
          textTransform: "uppercase",
          transform: `scale(${apparition})`,
        }}
      >
        {/* Cartouche sombre : le texte reste lisible sur les fonds clairs comme sur les photos. */}
        <span
          style={{
            background: "rgba(0,0,0,0.6)",
            padding: "0.12em 0.4em",
            borderRadius: 10,
            boxDecorationBreak: "clone",
            WebkitBoxDecorationBreak: "clone",
          }}
        >
          {texte}
        </span>
      </div>
    </AbsoluteFill>
  );
};

const Son: React.FC<{ calque: Extract<Calque, { type: "son" }> }> = ({ calque }) => {
  const total = images(calque.duree);
  const fondu = Math.min(images(calque.fondu), Math.floor(total / 2));
  return (
    <Audio
      src={calque.src}
      startFrom={images(calque.debutSource)}
      volume={(f) =>
        fondu > 0
          ? calque.volume *
            Math.min(
              interpolate(f, [0, fondu], [0, 1], { extrapolateRight: "clamp" }),
              interpolate(f, [total - fondu, total], [1, 0], { extrapolateLeft: "clamp" }),
            )
          : calque.volume
      }
    />
  );
};

export const Montage: React.FC<{ projet: Projet }> = ({ projet }) => {
  // Un plan avec une transition commence un peu avant la fin du plan d'avant et passe par-dessus.
  // La durée totale du montage ne change pas.
  let debut = 0;
  const plans = projet.plans.map((plan, i) => {
    const d = debut;
    debut += images(plan.duree);
    const precedent = i > 0 ? images(projet.plans[i - 1].duree) : 0;
    const voulue = plan.transition.type === "coupe" ? 0 : Math.round(plan.transition.duree * FPS);
    const avance = i === 0 ? 0 : Math.min(voulue, precedent - 1, images(plan.duree) - 1);
    const entreeSeule = i === 0 && plan.transition.type !== "coupe" ? Math.min(voulue, images(plan.duree) - 1) : 0;
    return { plan, debut: d - Math.max(0, avance), avance: Math.max(0, avance) + entreeSeule, duree: images(plan.duree) + Math.max(0, avance) };
  });
  // Étape 30 : la sortie libre d'un plan est portée par la transition du
  // plan suivant. Son avance est celle du plan suivant, bornée pareil.
  const sorties: (SortieLibre | undefined)[] = plans.map((entreePlan, i) => {
    const suivant = plans[i + 1];
    if (!suivant || suivant.plan.transition.type !== "libre" || !suivant.plan.transition.libre) return undefined;
    if (suivant.avance <= 0) return undefined;
    return { libre: suivant.plan.transition.libre, avance: suivant.avance, dureeImages: entreePlan.duree };
  });
  return (
    <AbsoluteFill style={{ backgroundColor: projet.couleurs.sombre }}>
      {plans.map(({ plan, debut: d, avance, duree }, i) => (
        <Sequence key={plan.id} from={d} durationInFrames={duree} name={plan.id}>
          <Habillage plan={plan} avance={avance} sortie={sorties[i]}>
            <PlanVue plan={plan} couleurs={projet.couleurs} />
          </Habillage>
        </Sequence>
      ))}
      {/* Étape 30 : éléments libres de la transition, par-dessus les deux
          plans pendant le chevauchement seulement, fond transparent. Le
          temps de la scène part au début du passage, comme les images
          clés de la composition. */}
      {plans.map(({ plan, debut: d, avance }) =>
        plan.transition.type === "libre" && plan.transition.libre && avance > 0 && plan.transition.libre.elements.length ? (
          <Sequence key={`transition-${plan.id}`} from={d} durationInFrames={avance} name={`transition ${plan.id}`}>
            <SceneLibre
              contenu={{
                type: "scene-libre",
                fond: "sombre",
                elements: plan.transition.libre.elements,
                camera: plan.transition.libre.camera,
                pistesSuivi: [],
                pistesAudio: [],
              }}
              couleurs={projet.couleurs}
              duree={avance / FPS}
              fondTransparent
            />
          </Sequence>
        ) : null,
      )}
      {projet.calques.map((calque) => (
        <Sequence key={calque.id} from={images(calque.debut)} durationInFrames={images(calque.duree)} name={calque.id}>
          {calque.type === "sous-titre" ? <SousTitre texte={calque.texte} /> : <Son calque={calque} />}
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
