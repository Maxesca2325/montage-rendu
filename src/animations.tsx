import React from "react";
import {
  AbsoluteFill,
  Easing,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { loadFont as loadAnton } from "@remotion/google-fonts/Anton";
import { loadFont as loadMono } from "@remotion/google-fonts/JetBrainsMono";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import type { Couleurs, NomAnimation } from "./projet";

// Bibliothèque d'animations du pack « Décryptage ».
// Chaque animation a des réglages (textes, chiffres) avec des valeurs par défaut,
// pour que l'éditeur et ton IA puissent les remplir sans toucher au code.

export const { fontFamily: TITRE } = loadAnton();
export const { fontFamily: MONO } = loadMono();
export const { fontFamily: TEXTE } = loadInter();

const ENCRE = "#121212";

type Reglages = Record<string, unknown>;
export type ProprietesAnimation = { reglages: Reglages; couleurs: Couleurs; dureeImages: number };

const txt = (r: Reglages, cle: string, defaut: string): string =>
  typeof r[cle] === "string" && (r[cle] as string).length > 0 ? (r[cle] as string) : defaut;
const num = (r: Reglages, cle: string, defaut: number): number =>
  typeof r[cle] === "number" && Number.isFinite(r[cle]) ? (r[cle] as number) : defaut;
const liste = (r: Reglages, cle: string, defaut: string[]): string[] =>
  Array.isArray(r[cle]) && (r[cle] as unknown[]).every((x) => typeof x === "string")
    ? (r[cle] as string[])
    : defaut;

/** Facteur de taille : 1 en 9:16, plus petit en 16:9 pour que tout tienne en hauteur. */
const useEchelle = () => {
  const { width, height } = useVideoConfig();
  return height > width ? 1 : 0.62;
};

const eclaircir = (couleur: string, c: Couleurs) =>
  couleur === c.accent ? "rgba(255,255,255,0.14)" : couleur === c.clair ? "rgba(255,255,255,0.7)" : "rgba(255,255,255,0.06)";

// Le contenu est centré un peu plus haut que le milieu : la bande du bas reste libre pour
// les sous-titres et, en 9:16, pour les boutons de TikTok et d'Instagram.
const Fond: React.FC<{ couleur: string; c: Couleurs; croix?: boolean; children?: React.ReactNode }> = ({
  couleur,
  c,
  croix,
  children,
}) => {
  const { width, height } = useVideoConfig();
  return (
  <AbsoluteFill
    style={{
      paddingBottom: height > width ? 340 : 140,
      backgroundColor: couleur,
      backgroundImage: `radial-gradient(circle at 50% 45%, ${eclaircir(couleur, c)} 0%, rgba(0,0,0,0) 70%)`,
      alignItems: "center",
      justifyContent: "center",
    }}
  >
    {croix ? <Croix couleur={couleur === c.clair ? "#9a9a9a" : "rgba(255,255,255,0.55)"} /> : null}
    {children}
  </AbsoluteFill>
  );
};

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

const Etiquette: React.FC<{ texte: string; couleur: string }> = ({ texte, couleur }) => {
  const k = useEchelle();
  return (
    <div style={{ fontFamily: MONO, fontSize: 30 * k, letterSpacing: 4 * k, color: couleur, textTransform: "uppercase" }}>
      {texte}
    </div>
  );
};

/** Un mot ou une ligne qui arrive avec un petit rebond. */
const Entree: React.FC<{ debut: number; children: React.ReactNode }> = ({ debut, children }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - debut, fps, config: { damping: 14, stiffness: 180 } });
  return (
    <div
      style={{
        opacity: p,
        transform: `translateY(${interpolate(p, [0, 1], [60, 0])}px) scale(${interpolate(p, [0, 1], [0.92, 1])})`,
      }}
    >
      {children}
    </div>
  );
};

const useTitre = () => {
  const k = useEchelle();
  return (taille: number, couleur: string): React.CSSProperties => ({
    fontFamily: TITRE,
    fontSize: taille * k,
    lineHeight: 1.08,
    color: couleur,
    textAlign: "center",
    textTransform: "uppercase",
  });
};

// ---------- Les animations ----------

const Accroche: React.FC<ProprietesAnimation> = ({ reglages: r, couleurs: c }) => {
  const titre = useTitre();
  return (
    <Fond couleur={c.sombre} c={c}>
      <Entree debut={0}>
        <div style={titre(120, "white")}>{txt(r, "ligne", "Qui monte")}</div>
      </Entree>
      <Entree debut={10}>
        <div style={{ ...titre(120, "white"), background: c.accent, padding: "10px 40px", marginTop: 20 }}>
          {txt(r, "motCle", "cette vidéo ?")}
        </div>
      </Entree>
    </Fond>
  );
};

const CartePhrase: React.FC<ProprietesAnimation> = ({ reglages: r, couleurs: c }) => {
  const titre = useTitre();
  const fond = txt(r, "fond", "accent");
  const couleurFond = fond === "clair" ? c.clair : fond === "sombre" ? c.sombre : c.accent;
  const encre = fond === "clair" ? ENCRE : "white";
  const lignes = txt(r, "texte", "Une IA.").split("\n");
  return (
    <Fond couleur={couleurFond} c={c} croix={fond === "accent"}>
      {lignes.map((l, i) => (
        <Entree key={i} debut={i * 12}>
          <div style={titre(lignes.length > 1 ? 170 : 200, encre)}>{l}</div>
        </Entree>
      ))}
    </Fond>
  );
};

const FicheChiffre: React.FC<ProprietesAnimation> = ({ reglages: r, couleurs: c }) => {
  const frame = useCurrentFrame();
  const k = useEchelle();
  const titre = useTitre();
  const cible = num(r, "valeur", 60);
  const valeur = Math.round(
    interpolate(frame, [10, 70], [0, cible], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.out(Easing.cubic),
    }),
  );
  return (
    <Fond couleur={c.clair} c={c} croix>
      <div style={{ width: 860 * k, display: "flex", flexDirection: "column", alignItems: "center" }}>
        <Etiquette texte={txt(r, "etiquette", "Rendu / Essai / 2026")} couleur="#555" />
        <div style={{ height: 3, background: ENCRE, width: "100%", margin: `${40 * k}px 0` }} />
        <div style={titre(230, c.accent)}>
          {valeur.toLocaleString("fr-FR")}
          {txt(r, "unite", " s")}
        </div>
        <div style={{ height: 3, background: ENCRE, width: "100%", margin: `${40 * k}px 0` }} />
        <div style={{ fontFamily: TEXTE, fontWeight: 800, fontSize: 44 * k, color: ENCRE, textTransform: "uppercase" }}>
          {txt(r, "legende", "De motion design")}
        </div>
      </div>
    </Fond>
  );
};

const Grille: React.FC<ProprietesAnimation> = ({ reglages: r, couleurs: c }) => {
  const frame = useCurrentFrame();
  const k = useEchelle();
  const titre = useTitre();
  const total = 100;
  const pleins = Math.round(
    interpolate(frame, [15, 120], [0, num(r, "pourcentage", 61)], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    }),
  );
  const case_ = 64 * k;
  return (
    <Fond couleur={c.clair} c={c}>
      <Etiquette texte={txt(r, "etiquette", "Exemple / Part du total")} couleur="#555" />
      <div style={{ display: "grid", gridTemplateColumns: `repeat(10, ${case_}px)`, gap: 12 * k, margin: `${50 * k}px 0` }}>
        {Array.from({ length: total }, (_, i) => (
          <div key={i} style={{ width: case_, height: case_, background: total - 1 - i < pleins ? c.accent : "#d6d6d6" }} />
        ))}
      </div>
      <div style={titre(200, c.accent)}>{pleins} %</div>
      <div style={{ fontFamily: TEXTE, fontWeight: 800, fontSize: 40 * k, color: ENCRE, textTransform: "uppercase" }}>
        {txt(r, "legende", "")}
      </div>
    </Fond>
  );
};

const BarreVote: React.FC<ProprietesAnimation> = ({ reglages: r, couleurs: c }) => {
  const frame = useCurrentFrame();
  const k = useEchelle();
  const titre = useTitre();
  const part = interpolate(frame, [15, 110], [0, num(r, "pourcentage", 61)], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });
  const largeur = 900 * k;
  return (
    <Fond couleur={c.sombre} c={c}>
      <Etiquette texte={txt(r, "etiquette", "Exemple / Vote")} couleur="rgba(255,255,255,0.7)" />
      <div style={{ position: "relative", width: largeur, height: 140 * k, marginTop: 120 * k, background: "#2a2f3a" }}>
        <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: (largeur * part) / 100, background: c.accent }} />
        <div style={{ position: "absolute", left: largeur / 2 - 2, top: -50 * k, bottom: -30 * k, width: 4, background: "white" }} />
        <div style={{ position: "absolute", left: largeur / 2 - 50 * k, top: -110 * k, ...titre(60, "white") }}>50 %</div>
        <div style={{ position: "absolute", left: 30 * k, top: 22 * k, ...titre(90, "white") }}>{Math.round(part)} %</div>
      </div>
      <div style={{ ...titre(80, "white"), marginTop: 120 * k }}>{txt(r, "legende", "La majorité.")}</div>
    </Fond>
  );
};

const LogoClignote: React.FC<ProprietesAnimation> = ({ reglages: r, couleurs: c }) => {
  const frame = useCurrentFrame();
  const k = useEchelle();
  const titre = useTitre();
  const fonds = [c.accent, c.sombre, c.clair, c.accent, c.sombre, c.clair];
  const fond = fonds[Math.min(fonds.length - 1, Math.floor(frame / 5))];
  const couleurLogo = fond === c.clair ? c.accent : "white";
  return (
    <Fond couleur={fond} c={c}>
      <div
        style={{
          width: 360 * k,
          height: 360 * k,
          borderRadius: 999,
          border: `${36 * k}px solid ${couleurLogo}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div style={titre(170, couleurLogo)}>{txt(r, "lettre", "M")}</div>
      </div>
    </Fond>
  );
};

const Equation: React.FC<ProprietesAnimation> = ({ reglages: r, couleurs: c }) => {
  const frame = useCurrentFrame();
  const k = useEchelle();
  const titre = useTitre();
  const nb = Math.max(0, Math.min(12, num(r, "coches", 10)));
  const allumees = Math.min(nb, Math.max(0, Math.floor((frame - 40) / 9)));
  return (
    <Fond couleur={c.accent} c={c} croix>
      <Etiquette texte={txt(r, "etiquette", "Règle / Pack Décryptage")} couleur="rgba(255,255,255,0.75)" />
      <Entree debut={0}>
        <div style={{ ...titre(170, "white"), marginTop: 40 * k }}>{txt(r, "gauche", "1 idée")}</div>
      </Entree>
      <Entree debut={10}>
        <div style={titre(170, "white")}>=</div>
      </Entree>
      <Entree debut={20}>
        <div style={titre(170, "white")}>{txt(r, "droite", "1 carte")}</div>
      </Entree>
      <div style={{ display: "flex", gap: 18 * k, marginTop: 50 * k }}>
        {Array.from({ length: nb }, (_, i) => (
          <div
            key={i}
            style={{
              width: 56 * k,
              height: 56 * k,
              borderRadius: 999,
              background: i < allumees ? "white" : "rgba(255,255,255,0.25)",
              color: c.accent,
              fontFamily: TEXTE,
              fontWeight: 900,
              fontSize: 36 * k,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {i < allumees ? "✓" : ""}
          </div>
        ))}
      </div>
    </Fond>
  );
};

const CoupesRapides: React.FC<ProprietesAnimation> = ({ reglages: r, couleurs: c, dureeImages }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const titre = useTitre();
  const mots = liste(r, "mots", ["Coupes", "rapides."]);
  // Chaque mot reste le même temps ; la durée du plan se partage entre les mots.
  const parMot = Math.max(1, Math.floor(dureeImages / mots.length));
  const fonds = [c.sombre, c.accent, c.clair];
  const i = Math.min(mots.length - 1, Math.floor(frame / parMot));
  const fond = fonds[i % fonds.length];
  const zoom = interpolate(frame - i * parMot, [0, Math.min(parMot, fps)], [1.08, 1], { extrapolateRight: "clamp" });
  return (
    <Fond couleur={fond} c={c}>
      <div style={{ ...titre(210, fond === c.clair ? ENCRE : "white"), transform: `scale(${zoom})` }}>{mots[i]}</div>
    </Fond>
  );
};

const Chute: React.FC<ProprietesAnimation> = ({ reglages: r, couleurs: c }) => {
  const titre = useTitre();
  return (
    <Fond couleur={c.accent} c={c} croix>
      <Etiquette texte={txt(r, "etiquette", "Essai / Résultat")} couleur="rgba(255,255,255,0.75)" />
      <Entree debut={0}>
        <div style={{ ...titre(130, "white"), marginTop: 40 }}>{txt(r, "ligne1", "Rendu")}</div>
      </Entree>
      <Entree debut={30}>
        <div style={{ ...titre(250, "white"), marginTop: 10 }}>{txt(r, "ligne2", "réussi.")}</div>
      </Entree>
    </Fond>
  );
};

const Fin: React.FC<ProprietesAnimation> = ({ reglages: r, couleurs: c }) => {
  const k = useEchelle();
  const titre = useTitre();
  const choix = liste(r, "choix", ["Shorts", "YouTube", "Pub"]).slice(0, 4);
  return (
    <Fond couleur={c.accent} c={c} croix>
      <Entree debut={0}>
        <div style={titre(130, "white")}>{txt(r, "question1", "On monte quoi")}</div>
      </Entree>
      <Entree debut={8}>
        <div style={titre(150, "white")}>{txt(r, "question2", "ensuite ?")}</div>
      </Entree>
      <div style={{ display: "flex", gap: 30 * k, marginTop: 70 * k }}>
        {choix.map((ch, i) => (
          <Entree key={ch} debut={20 + i * 8}>
            <div style={{ ...titre(60, c.accent), background: "white", padding: `${18 * k}px ${36 * k}px` }}>{ch}</div>
          </Entree>
        ))}
      </div>
      <Entree debut={60}>
        <div style={{ fontFamily: TEXTE, fontWeight: 800, fontSize: 44 * k, color: "white", marginTop: 70 * k, textTransform: "uppercase" }}>
          {txt(r, "appel", "Dis-le-moi en commentaire")}
        </div>
      </Entree>
    </Fond>
  );
};

// ---------- Le registre : nom, réglages possibles, valeurs par défaut ----------

export type Champ = { cle: string; libelle: string; type: "texte" | "nombre" | "liste" | "choix"; options?: string[] };

export const ANIMATIONS: Record<
  NomAnimation,
  { libelle: string; description: string; champs: Champ[]; Composant: React.FC<ProprietesAnimation> }
> = {
  accroche: {
    libelle: "Accroche avec mot surligné",
    description: "Question d'ouverture sur fond sombre, le mot clé dans un bandeau de couleur.",
    champs: [
      { cle: "ligne", libelle: "Début de la question", type: "texte" },
      { cle: "motCle", libelle: "Mot clé surligné", type: "texte" },
    ],
    Composant: Accroche,
  },
  "carte-phrase": {
    libelle: "Carte phrase",
    description: "Une phrase géante sur fond plein, ligne par ligne (une ligne par retour à la ligne).",
    champs: [
      { cle: "texte", libelle: "Texte", type: "texte" },
      { cle: "fond", libelle: "Fond", type: "choix", options: ["accent", "clair", "sombre"] },
    ],
    Composant: CartePhrase,
  },
  "fiche-chiffre": {
    libelle: "Fiche chiffre",
    description: "Étiquette, ligne fine, gros chiffre qui compte jusqu'à sa valeur, légende.",
    champs: [
      { cle: "etiquette", libelle: "Étiquette", type: "texte" },
      { cle: "valeur", libelle: "Valeur", type: "nombre" },
      { cle: "unite", libelle: "Unité après le chiffre", type: "texte" },
      { cle: "legende", libelle: "Légende", type: "texte" },
    ],
    Composant: FicheChiffre,
  },
  grille: {
    libelle: "Grille de carrés",
    description: "100 carrés qui se remplissent jusqu'au pourcentage.",
    champs: [
      { cle: "etiquette", libelle: "Étiquette", type: "texte" },
      { cle: "pourcentage", libelle: "Pourcentage", type: "nombre" },
      { cle: "legende", libelle: "Légende", type: "texte" },
    ],
    Composant: Grille,
  },
  "barre-vote": {
    libelle: "Barre de vote",
    description: "Barre qui se remplit, avec un repère à 50 %.",
    champs: [
      { cle: "etiquette", libelle: "Étiquette", type: "texte" },
      { cle: "pourcentage", libelle: "Pourcentage", type: "nombre" },
      { cle: "legende", libelle: "Légende", type: "texte" },
    ],
    Composant: BarreVote,
  },
  "logo-clignote": {
    libelle: "Logo qui clignote",
    description: "Le logo saute entre les fonds en moins d'une seconde.",
    champs: [{ cle: "lettre", libelle: "Lettre ou texte court du logo", type: "texte" }],
    Composant: LogoClignote,
  },
  equation: {
    libelle: "Équation avec coches",
    description: "Deux termes séparés par « = », puis des coches qui s'allument une par une.",
    champs: [
      { cle: "etiquette", libelle: "Étiquette", type: "texte" },
      { cle: "gauche", libelle: "Terme de gauche", type: "texte" },
      { cle: "droite", libelle: "Terme de droite", type: "texte" },
      { cle: "coches", libelle: "Nombre de coches (0 à 12)", type: "nombre" },
    ],
    Composant: Equation,
  },
  "coupes-rapides": {
    libelle: "Coupes rapides",
    description: "Un mot à la fois sur des fonds qui alternent ; la durée du plan se partage entre les mots.",
    champs: [{ cle: "mots", libelle: "Mots", type: "liste" }],
    Composant: CoupesRapides,
  },
  chute: {
    libelle: "Chute du mot clé",
    description: "Une première ligne, puis une deuxième plus grande.",
    champs: [
      { cle: "etiquette", libelle: "Étiquette", type: "texte" },
      { cle: "ligne1", libelle: "Première ligne", type: "texte" },
      { cle: "ligne2", libelle: "Deuxième ligne, plus grande", type: "texte" },
    ],
    Composant: Chute,
  },
  fin: {
    libelle: "Fin avec choix",
    description: "Question, 2 à 4 boutons de choix, puis l'appel à commenter.",
    champs: [
      { cle: "question1", libelle: "Question, ligne 1", type: "texte" },
      { cle: "question2", libelle: "Question, ligne 2", type: "texte" },
      { cle: "choix", libelle: "Choix", type: "liste" },
      { cle: "appel", libelle: "Appel à l'action", type: "texte" },
    ],
    Composant: Fin,
  },
};
