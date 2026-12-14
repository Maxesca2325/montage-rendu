// Projets gardés sur le téléphone (localStorage) : une liste, et un projet par clé.
// Écran d'accueil voulu par Max le 14 déc. 2026 : ses projets en vignettes et Nouveau projet.

import { dureeTotale, verifierProjet, type Projet } from "../../src/projet";
import exemple from "../../projets/exemple-decryptage.json";
import { trouverStyle } from "../../src/styles";

const CLE_INDEX = "montage-index";
const CLE_PROJET = (id: string) => `montage-p-${id}`;
const ANCIENNE_CLE = "montage-projet";

export type Fiche = { id: string; titre: string; format: Projet["format"]; duree: number; maj: number };

const nouvelId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const lireIndex = (): Fiche[] => {
  try {
    const brut = localStorage.getItem(CLE_INDEX);
    if (brut) return JSON.parse(brut) as Fiche[];
  } catch {
    // index abîmé : on le reconstruit vide
  }
  return [];
};

const ecrireIndex = (liste: Fiche[]) => localStorage.setItem(CLE_INDEX, JSON.stringify(liste));

const fiche = (id: string, p: Projet, maj = Date.now()): Fiche => ({ id, titre: p.titre, format: p.format, duree: dureeTotale(p), maj });

/** Reprend l'ancien projet unique (avant l'accueil), sauf s'il n'est que l'exemple jamais modifié. */
const migrer = () => {
  if (localStorage.getItem(CLE_INDEX)) return;
  const ancien = localStorage.getItem(ANCIENNE_CLE);
  const liste: Fiche[] = [];
  if (ancien) {
    try {
      const r = verifierProjet(JSON.parse(ancien));
      const ex = verifierProjet(exemple);
      const estExemple = r.ok && ex.ok && JSON.stringify(r.projet) === JSON.stringify(ex.projet);
      if (r.ok && !estExemple) {
        const id = nouvelId();
        localStorage.setItem(CLE_PROJET(id), JSON.stringify(r.projet));
        liste.push(fiche(id, r.projet));
      }
    } catch {
      // ancien projet illisible : ignoré
    }
  }
  ecrireIndex(liste);
};

export const listerProjets = (): Fiche[] => {
  migrer();
  return lireIndex().sort((a, b) => b.maj - a.maj);
};

export const lireProjet = (id: string): Projet | null => {
  try {
    const brut = localStorage.getItem(CLE_PROJET(id));
    if (!brut) return null;
    const r = verifierProjet(JSON.parse(brut));
    return r.ok ? r.projet : null;
  } catch {
    return null;
  }
};

/**
 * Garde le projet sur le téléphone. `maj` permet de garder la date du
 * serveur quand on télécharge un projet créé par une IA, pour savoir
 * ensuite quelle copie est la plus récente.
 */
export const enregistrerProjet = (id: string, p: Projet, maj?: number) => {
  localStorage.setItem(CLE_PROJET(id), JSON.stringify(p));
  const liste = lireIndex().filter((f) => f.id !== id);
  liste.push(fiche(id, p, maj));
  ecrireIndex(liste);
};

export const supprimerProjet = (id: string) => {
  localStorage.removeItem(CLE_PROJET(id));
  ecrireIndex(lireIndex().filter((f) => f.id !== id));
};

/** Un projet neuf : un seul plan, une carte vide à remplir, sans texte d'exemple. */
export const creerProjet = (format: Projet["format"], titre: string, choix?: { niche: string; style: string }): string => {
  const style = choix ? trouverStyle(choix.niche, choix.style) : undefined;
  const p: Projet = {
    version: 1,
    titre: titre.trim() || "Sans titre",
    format,
    pack: "decryptage",
    ...(style && choix ? { niche: choix.niche, style: choix.style } : {}),
    couleurs: style ? { ...style.palette } : { accent: "#1f3fe0", clair: "#efeeea", sombre: "#0b0d12" },
    plans: [{ id: Math.random().toString(36).slice(2, 9), duree: 3, contenu: { type: "animation", animation: "carte-phrase", reglages: { texte: titre.trim() || "Ton texte", fond: "sombre" } }, imagesCles: [], transition: { type: "coupe", duree: 0.4 }, flouMouvement: false }],
    calques: [],
    reperes: [],
  };
  const id = nouvelId();
  enregistrerProjet(id, p);
  return id;
};

export const dupliquerProjet = (id: string): string | null => {
  const p = lireProjet(id);
  if (!p) return null;
  const copie = nouvelId();
  enregistrerProjet(copie, { ...p, titre: `${p.titre} (copie)` });
  return copie;
};

export const importerProjet = (p: Projet): string => {
  const id = nouvelId();
  enregistrerProjet(id, p);
  return id;
};
