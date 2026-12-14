// Icônes de l'éditeur, dessinées en traits simples (24 x 24).
const TRACES = {
  menu: "M4 7h16M4 12h16M4 17h16",
  exporter: "M12 15V3M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5",
  lecture: "M7 4.5v15l12.5-7.5z",
  pause: "M7.5 5v14M16.5 5v14",
  annuler: "M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3",
  retablir: "M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3",
  pleinEcran: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5",
  animation: "M12 3l2.2 5.3L20 10l-5.8 1.7L12 17l-2.2-5.3L4 10l5.8-1.7zM18.5 15.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z",
  media: "M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17M15.5 9.5h.01",
  texte: "M5 6V4h14v2M12 4v16M9 20h6",
  son: "M9 18V6l11-2v12M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  format: "M8 3h8v18H8zM3 8v8M21 8v8",
  cube: "M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12L4 7.5M12 12v9",
  reglages: "M4 7h10M18 7h2M4 17h4M12 17h8M14 5v4M8 15v4",
  couper: "M6 6a2.5 2.5 0 1 0 0 .01M6 18a2.5 2.5 0 1 0 0 .01M8 7.5L20 18M8 16.5L20 6",
  dupliquer: "M8 8h12v12H8zM16 8V4H4v12h4",
  supprimer: "M4 7h16M10 7V4h4v3M6 7l1 13h10l1-13M10 11v6M14 11v6",
  gauche: "M15 5l-7 7 7 7",
  droite: "M9 5l7 7-7 7",
  fermer: "M6 6l12 12M18 6L6 18",
  plus: "M12 5v14M5 12h14",
  importer: "M12 3v12M7 10l5 5 5-5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5",
} as const;

export type NomIcone = keyof typeof TRACES;

export const Icone: React.FC<{ nom: NomIcone; taille?: number }> = ({ nom, taille = 22 }) => (
  <svg
    width={taille}
    height={taille}
    viewBox="0 0 24 24"
    fill={nom === "lecture" ? "currentColor" : "none"}
    stroke="currentColor"
    strokeWidth={nom === "pause" ? 3 : 1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <path d={TRACES[nom]} />
  </svg>
);
