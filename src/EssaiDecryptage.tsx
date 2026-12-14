import React from "react";
import {
  AbsoluteFill,
  Easing,
  Sequence,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { loadFont as loadAnton } from "@remotion/google-fonts/Anton";
import { loadFont as loadMono } from "@remotion/google-fonts/JetBrainsMono";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";

// Short d'essai du pack « Décryptage » : quelques animations de la bibliothèque,
// pour mesurer le temps de rendu. Le texte est un exemple neutre.

const { fontFamily: TITRE } = loadAnton();
const { fontFamily: MONO } = loadMono();
const { fontFamily: TEXTE } = loadInter();

const BLEU = "#1f3fe0";
const BLANC = "#efeeea";
const NOIR = "#0b0d12";
const ENCRE = "#121212";

const S = 30; // images par seconde

// Fond plein avec un léger dégradé rond au centre.
const Fond: React.FC<{ couleur: string; croix?: boolean; children?: React.ReactNode }> = ({
  couleur,
  croix,
  children,
}) => {
  const centre =
    couleur === BLEU ? "#2c52ff" : couleur === BLANC ? "#fbfbf9" : "#1a1f2b";
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at 50% 45%, ${centre} 0%, ${couleur} 70%)`,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {croix ? <Croix couleur={couleur === BLANC ? "#9a9a9a" : "rgba(255,255,255,0.55)"} /> : null}
      {children}
    </AbsoluteFill>
  );
};

// Petites croix dans les coins des cartes.
const Croix: React.FC<{ couleur: string }> = ({ couleur }) => {
  const style = (pos: React.CSSProperties): React.CSSProperties => ({
    position: "absolute",
    color: couleur,
    fontFamily: TEXTE,
    fontSize: 40,
    ...pos,
  });
  return (
    <>
      <div style={style({ top: 60, left: 60 })}>+</div>
      <div style={style({ top: 60, right: 60 })}>+</div>
      <div style={style({ bottom: 60, left: 60 })}>+</div>
      <div style={style({ bottom: 60, right: 60 })}>+</div>
    </>
  );
};

const Etiquette: React.FC<{ texte: string; couleur: string }> = ({ texte, couleur }) => (
  <div
    style={{
      fontFamily: MONO,
      fontSize: 30,
      letterSpacing: 4,
      color: couleur,
      textTransform: "uppercase",
    }}
  >
    {texte}
  </div>
);

// Un mot ou une ligne qui arrive avec un petit rebond.
const Entree: React.FC<{ debut: number; children: React.ReactNode }> = ({ debut, children }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - debut, fps, config: { damping: 14, stiffness: 180 } });
  return (
    <div
      style={{
        opacity: interpolate(p, [0, 1], [0, 1]),
        transform: `translateY(${interpolate(p, [0, 1], [60, 0])}px) scale(${interpolate(p, [0, 1], [0.92, 1])})`,
      }}
    >
      {children}
    </div>
  );
};

const titre = (taille: number, couleur: string): React.CSSProperties => ({
  fontFamily: TITRE,
  fontSize: taille,
  lineHeight: 1.02,
  color: couleur,
  textAlign: "center",
  textTransform: "uppercase",
});

// 1. Accroche avec mot surligné.
const Accroche: React.FC = () => (
  <Fond couleur={NOIR}>
    <Entree debut={0}>
      <div style={titre(120, "white")}>Qui monte</div>
    </Entree>
    <Entree debut={10}>
      <div
        style={{
          ...titre(120, "white"),
          background: BLEU,
          padding: "10px 40px",
          marginTop: 20,
        }}
      >
        cette vidéo ?
      </div>
    </Entree>
  </Fond>
);

// 2. Carte phrase, mot par mot.
const CartePhrase: React.FC = () => (
  <Fond couleur={BLEU} croix>
    <Entree debut={0}>
      <div style={titre(200, "white")}>Une IA.</div>
    </Entree>
  </Fond>
);

// 3. Fiche chiffre avec compteur.
const FicheChiffre: React.FC = () => {
  const frame = useCurrentFrame();
  const valeur = Math.round(
    interpolate(frame, [10, 70], [0, 60], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.out(Easing.cubic),
    }),
  );
  return (
    <Fond couleur={BLANC} croix>
      <div style={{ width: 860, display: "flex", flexDirection: "column", alignItems: "center" }}>
        <Etiquette texte="Rendu / Essai / 2026" couleur="#555" />
        <div style={{ height: 3, background: ENCRE, width: "100%", margin: "40px 0" }} />
        <div style={titre(260, BLEU)}>{valeur} s</div>
        <div style={{ height: 3, background: ENCRE, width: "100%", margin: "40px 0" }} />
        <div style={{ fontFamily: TEXTE, fontWeight: 800, fontSize: 44, color: ENCRE }}>
          DE MOTION DESIGN
        </div>
      </div>
    </Fond>
  );
};

// 4. Grille de carrés qui se remplit.
const Grille: React.FC = () => {
  const frame = useCurrentFrame();
  const total = 100;
  const pleins = Math.round(
    interpolate(frame, [15, 120], [0, 61], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
  );
  return (
    <Fond couleur={BLANC}>
      <Etiquette texte="Exemple / Part du total" couleur="#555" />
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(10, 64px)",
          gap: 12,
          margin: "60px 0",
        }}
      >
        {Array.from({ length: total }, (_, i) => (
          <div
            key={i}
            style={{
              width: 64,
              height: 64,
              background: total - 1 - i < pleins ? BLEU : "#d6d6d6",
            }}
          />
        ))}
      </div>
      <div style={titre(220, BLEU)}>{pleins} %</div>
    </Fond>
  );
};

// 5. Barre de vote avec repère à 50 %.
const BarreVote: React.FC = () => {
  const frame = useCurrentFrame();
  const part = interpolate(frame, [15, 110], [0, 61], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });
  const largeur = 900;
  return (
    <Fond couleur={NOIR}>
      <Etiquette texte="Exemple / Vote" couleur="rgba(255,255,255,0.7)" />
      <div style={{ position: "relative", width: largeur, height: 140, marginTop: 120, background: "#2a2f3a" }}>
        <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: (largeur * part) / 100, background: BLEU }} />
        <div style={{ position: "absolute", left: largeur / 2 - 2, top: -50, bottom: -30, width: 4, background: "white" }} />
        <div style={{ position: "absolute", left: largeur / 2 - 50, top: -110, ...titre(60, "white") }}>50 %</div>
        <div style={{ position: "absolute", left: 30, top: 22, ...titre(90, "white") }}>{Math.round(part)} %</div>
      </div>
      <div style={{ ...titre(80, "white"), marginTop: 120 }}>La majorité.</div>
    </Fond>
  );
};

// 6. Logo qui clignote entre les fonds.
const LogoClignote: React.FC = () => {
  const frame = useCurrentFrame();
  const fonds = [BLEU, NOIR, BLANC, BLEU, NOIR, BLANC];
  const fond = fonds[Math.min(fonds.length - 1, Math.floor(frame / 5))];
  const couleurLogo = fond === BLANC ? BLEU : "white";
  return (
    <Fond couleur={fond}>
      <div
        style={{
          width: 360,
          height: 360,
          borderRadius: 999,
          border: `36px solid ${couleurLogo}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div style={titre(170, couleurLogo)}>M</div>
      </div>
    </Fond>
  );
};

// 7. Équation avec coches qui s'allument une par une.
const Equation: React.FC = () => {
  const frame = useCurrentFrame();
  const coches = Math.min(10, Math.max(0, Math.floor((frame - 40) / 9)));
  return (
    <Fond couleur={BLEU} croix>
      <Etiquette texte="Règle / Pack Décryptage" couleur="rgba(255,255,255,0.75)" />
      <Entree debut={0}>
        <div style={{ ...titre(180, "white"), marginTop: 50 }}>1 idée</div>
      </Entree>
      <Entree debut={10}>
        <div style={titre(180, "white")}>=</div>
      </Entree>
      <Entree debut={20}>
        <div style={titre(180, "white")}>1 carte</div>
      </Entree>
      <div style={{ display: "flex", gap: 18, marginTop: 60 }}>
        {Array.from({ length: 10 }, (_, i) => (
          <div
            key={i}
            style={{
              width: 56,
              height: 56,
              borderRadius: 999,
              background: i < coches ? "white" : "rgba(255,255,255,0.25)",
              color: BLEU,
              fontFamily: TEXTE,
              fontWeight: 900,
              fontSize: 36,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {i < coches ? "✓" : ""}
          </div>
        ))}
      </div>
    </Fond>
  );
};

// 8. Coupes rapides : un mot par seconde sur des fonds qui alternent.
const CoupesRapides: React.FC = () => {
  const frame = useCurrentFrame();
  const mots = ["Coupes", "rapides.", "Une", "idée", "par", "carte.", "Rythme", "serré.", "Zéro", "temps mort."];
  const fonds = [NOIR, BLEU, BLANC];
  const i = Math.min(mots.length - 1, Math.floor(frame / S));
  const fond = fonds[i % fonds.length];
  const local = frame - i * S;
  const zoom = interpolate(local, [0, S], [1.08, 1], { extrapolateRight: "clamp" });
  return (
    <Fond couleur={fond}>
      <div style={{ ...titre(210, fond === BLANC ? ENCRE : "white"), transform: `scale(${zoom})` }}>
        {mots[i]}
      </div>
    </Fond>
  );
};

// 9. Chute du mot clé : la 2e ligne arrive plus grande.
const Chute: React.FC = () => (
  <Fond couleur={BLEU} croix>
    <Etiquette texte="Essai / Résultat" couleur="rgba(255,255,255,0.75)" />
    <Entree debut={0}>
      <div style={{ ...titre(130, "white"), marginTop: 40 }}>Rendu</div>
    </Entree>
    <Entree debut={30}>
      <div style={titre(250, "white")}>réussi.</div>
    </Entree>
  </Fond>
);

// 10. Fin avec choix.
const Fin: React.FC = () => {
  const choix = ["Shorts", "YouTube", "Pub"];
  return (
    <Fond couleur={BLEU} croix>
      <Entree debut={0}>
        <div style={titre(130, "white")}>On monte quoi</div>
      </Entree>
      <Entree debut={8}>
        <div style={titre(150, "white")}>ensuite ?</div>
      </Entree>
      <div style={{ display: "flex", gap: 30, marginTop: 70 }}>
        {choix.map((c, i) => (
          <Entree key={c} debut={20 + i * 8}>
            <div style={{ ...titre(60, BLEU), background: "white", padding: "18px 36px" }}>{c}</div>
          </Entree>
        ))}
      </div>
      <Entree debut={60}>
        <div style={{ fontFamily: TEXTE, fontWeight: 800, fontSize: 44, color: "white", marginTop: 70 }}>
          DIS-LE-MOI EN COMMENTAIRE
        </div>
      </Entree>
    </Fond>
  );
};

// Ordre des scènes, en secondes.
const SCENES: { de: number; a: number; C: React.FC }[] = [
  { de: 0, a: 2, C: Accroche },
  { de: 2, a: 4, C: CartePhrase },
  { de: 4, a: 8, C: FicheChiffre },
  { de: 8, a: 14, C: Grille },
  { de: 14, a: 20, C: BarreVote },
  { de: 20, a: 21, C: LogoClignote },
  { de: 21, a: 29, C: Equation },
  { de: 29, a: 39, C: CoupesRapides },
  { de: 39, a: 46, C: Chute },
  { de: 46, a: 60, C: Fin },
];

export const EssaiDecryptage: React.FC = () => (
  <AbsoluteFill style={{ background: NOIR }}>
    {SCENES.map(({ de, a, C }) => (
      <Sequence key={de} from={de * S} durationInFrames={(a - de) * S}>
        <C />
      </Sequence>
    ))}
  </AbsoluteFill>
);
