import React from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  OffthreadVideo,
  Sequence,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { ANIMATIONS, TEXTE } from "./animations";
import { FPS, type Calque, type Couleurs, type Plan, type Projet } from "./projet";

// Transforme un projet (le fichier JSON) en vidéo Remotion.
// Les plans s'enchaînent sur la piste principale ; les calques se posent par-dessus.

const images = (secondes: number) => Math.max(1, Math.round(secondes * FPS));

const Media: React.FC<{ plan: Plan }> = ({ plan }) => {
  const frame = useCurrentFrame();
  const c = plan.contenu;
  if (c.type === "animation") return null;
  const zoom = c.zoom ? interpolate(frame, [0, images(plan.duree)], [1, 1.08]) : 1;
  const style: React.CSSProperties = {
    width: "100%",
    height: "100%",
    objectFit: "cover",
    transform: `scale(${zoom})`,
    filter: c.noirEtBlanc ? "grayscale(1) contrast(1.1)" : undefined,
  };
  return (
    <AbsoluteFill style={{ backgroundColor: "black" }}>
      {c.type === "video" ? (
        <OffthreadVideo src={c.src} startFrom={images(c.debutSource)} volume={c.volume} style={style} />
      ) : (
        <Img src={c.src} style={style} />
      )}
    </AbsoluteFill>
  );
};

const PlanVue: React.FC<{ plan: Plan; couleurs: Couleurs }> = ({ plan, couleurs }) => {
  const c = plan.contenu;
  if (c.type === "animation") {
    const { Composant } = ANIMATIONS[c.animation];
    return <Composant reglages={c.reglages} couleurs={couleurs} dureeImages={images(plan.duree)} />;
  }
  return <Media plan={plan} />;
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
          // En 9:16, au-dessus des boutons de TikTok et d'Instagram.
          top: vertical ? height * 0.8 : height * 0.86,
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
  let debut = 0;
  const plans = projet.plans.map((plan) => {
    const d = debut;
    debut += images(plan.duree);
    return { plan, debut: d };
  });
  return (
    <AbsoluteFill style={{ backgroundColor: projet.couleurs.sombre }}>
      {plans.map(({ plan, debut: d }) => (
        <Sequence key={plan.id} from={d} durationInFrames={images(plan.duree)} name={plan.id}>
          <PlanVue plan={plan} couleurs={projet.couleurs} />
        </Sequence>
      ))}
      {projet.calques.map((calque) => (
        <Sequence key={calque.id} from={images(calque.debut)} durationInFrames={images(calque.duree)} name={calque.id}>
          {calque.type === "sous-titre" ? <SousTitre texte={calque.texte} /> : <Son calque={calque} />}
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
