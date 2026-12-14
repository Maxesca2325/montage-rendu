import { useState } from "react";
import { COURBES_NOMS, EFFETS_PARTICULES, FONDS_3D, FORMES_EXTRUDEES, POLICES_EXTRUSION, type CalqueSon, type ContenuSceneLibre, type Deformation, type EffetParticules, type ElementLibre, type Etalonnage, type Expression, type Extrusion, type FlouMouvement, type Fond3D, type FormeExtrudee, type ImageCleCamera, type MasqueLibre, type Particules, type Physique, type Plan, type PointMasque, type PoliceExtrusion } from "../../src/projet";
import { EXTRUSION_DEFAUT, ombrageCouleur } from "../../src/extrusion";
import { reglagesParticules } from "../../src/sceneLibreLogique";
import { PHYSIQUE_CHUTE_DEFAUT, PHYSIQUE_RESSORT_DEFAUT } from "../../src/physique";
import { Curseur } from "./Effets";
import { SuiviMouvement } from "./SuiviMouvement";
import { Rotoscopie } from "./Rotoscopie";
import { AudioPiloteSection } from "./AudioPilote";

// Étape 18 : retouche d'une scène libre dans l'éditeur. Liste des éléments,
// toucher un élément, régler texte, couleur, position et taille. Les images
// clés posées par l'IA restent intactes : on déplace la base, le mouvement
// suit. Simple d'abord, pas un After Effects dans le navigateur.
// Étape 20 : la liste montre les groupes et leurs enfants en retrait, et qui
// suit qui. On peut choisir un parent, mettre l'élément choisi dans un
// groupe, le sortir de son groupe, et régler un groupe d'un bloc.
// Étape 21 : caméra de scène. On ajoute une caméra, on règle ses images
// clés une par une (zoom, centre visé, rotation, courbe), et la profondeur
// de chaque élément pour la parallaxe. Les images clés des éléments et de
// la caméra restent intactes : on règle des valeurs, on ne casse rien.
// Étape 22 : particules et lumière. On ajoute un émetteur, on choisit
// poussière, étincelles, pluie, neige ou personnalisé, puis on règle
// nombre, débit, vitesse, gravité, vent, taille et durée de vie aux
// curseurs. Lueur et ombre portée se posent sur l'élément choisi.
// Étape 23 : masque libre et déformation. On pose un masque polygone sur
// l'élément choisi, groupe compris, on choisit une forme prête ou on règle
// chaque point aux curseurs, inversion et bord doux compris. La
// déformation règle échelle non uniforme, inclinaison, perspective et
// courbure du texte. Les images clés du masque et de la déformation,
// posées par l'IA, se règlent une par une sans être cassées.
// Étape 24 : étalonnage et flou de mouvement. Réglages de base aux
// curseurs, au niveau de la scène (grain et vignettage compris) et sur
// l'élément choisi. Les images clés posées par l'IA restent intactes :
// quand un réglage est animé, on le dit et on ne casse rien.
// Étape 25 : expressions simples. On voit les règles de l'élément choisi,
// on règle leurs chiffres aux curseurs, on change de cible, on en retire
// une, ou on en ajoute une simple. Les cibles proposées ne créent pas de
// cycle, et grouper, sortir ou retirer nettoie les cibles devenues
// invalides au lieu de casser la scène.
// Étape 26 : suivi de mouvement sur vidéo, section SuiviMouvement de
// l'élément choisi. Grouper transmet le collage au groupe, choisir un
// parent décolle de la piste, pour garder la scène valide.
// Étape 28 : ressorts et physique. On choisit l'élément, on pose un
// ressort ou une chute, on règle départ, raideur, amortissement, masse,
// gravité, sol et rebond aux curseurs, et l'aperçu montre le résultat.
// Étape 27 : rotoscopie simple, section Rotoscopie. On choisit une
// image ou une vidéo, le sujet devient un élément vidéo ou image de la
// scène, le détourage tourne dans le navigateur et le contour devient
// son masque libre, animé pour une vidéo.
// Étape 31 : texte 3D et formes extrudées. Boutons + Texte 3D et
// + Forme 3D, puis section de l'élément choisi : forme, police,
// épaisseur, profondeur, rotations, lumière, couleurs de la face et
// des côtés, ombre au sol, le tout aux curseurs avec l'aperçu en direct.
// Étape 29 : audio qui pilote l'animation, section AudioPiloteSection
// de l'élément choisi. On choisit la source son et la propriété, on
// lance l'analyse gratuite sur le téléphone, on règle force, lissage
// et seuil, et l'aperçu montre le pulse.

const NOMS_TYPES: Record<ElementLibre["type"], string> = {
  texte: "Texte",
  rectangle: "Rectangle",
  cercle: "Cercle",
  ligne: "Ligne",
  fleche: "Flèche",
  image: "Image",
  video: "Vidéo",
  trace: "Tracé",
  compteur: "Compteur",
  groupe: "Groupe",
  particules: "Particules",
  "forme-extrudee": "Forme 3D",
};

const NOMS_FORMES_EXTRUDEES: Record<FormeExtrudee, string> = {
  rectangle: "Rectangle",
  cercle: "Cercle",
  anneau: "Anneau",
  etoile: "Étoile",
  polygone: "Polygone",
};

const NOMS_POLICES: Record<PoliceExtrusion, string> = {
  titre: "Titre, Anton",
  texte: "Texte, Inter",
  mono: "Mono, JetBrains",
};

const NOMS_EFFETS: Record<EffetParticules, string> = {
  poussiere: "Poussière",
  etincelles: "Étincelles",
  pluie: "Pluie",
  neige: "Neige",
  personnalise: "Personnalisé",
};

const NOMS_FONDS: Record<Fond3D, string> = {
  sombre: "Fond sombre",
  clair: "Fond clair",
  accent: "Fond accent",
};

type Entree = {
  element: ElementLibre;
  profondeur: number;
  // Groupe qui contient directement l'élément, si l'élément est un enfant.
  groupeParent: ElementLibre | null;
  // Éléments du même niveau, pour le choix du parent.
  niveau: ElementLibre[];
};

const lister = (niveau: ElementLibre[], profondeur: number, groupeParent: ElementLibre | null): Entree[] =>
  niveau.flatMap((element) => [
    { element, profondeur, groupeParent, niveau },
    ...(element.type === "groupe" ? lister(element.enfants, profondeur + 1, element) : []),
  ]);

const trouver = (niveau: ElementLibre[], id: string): ElementLibre | undefined => {
  for (const e of niveau) {
    if (e.id === id) return e;
    const dedans = trouver(e.enfants, id);
    if (dedans) return dedans;
  }
  return undefined;
};

// Le tableau qui contient directement l'élément, pour le retirer ou le déplacer.
const contenant = (niveau: ElementLibre[], id: string): ElementLibre[] | undefined => {
  if (niveau.some((e) => e.id === id)) return niveau;
  for (const e of niveau) {
    const dedans = contenant(e.enfants, id);
    if (dedans) return dedans;
  }
  return undefined;
};

const nouvelElementTexte = (id: string, ordre: number): ElementLibre => ({
  id,
  type: "texte",
  x: 50,
  y: 50,
  largeur: 80,
  hauteur: 20,
  couleur: "#efeeea",
  texte: "Nouveau texte",
  tailleTexte: 64,
  gras: true,
  epaisseur: 8,
  rayon: 0,
  debutSource: 0,
  vitesse: 1,
  volume: 0,
  points: [],
  texteMode: "aucun",
  texteDebut: 0,
  textePas: 0.06,
  ordre,
  profondeur: 0,
  imagesCles: [],
  expressions: [],
  enfants: [],
});

// Étape 23 : formes prêtes du masque, points en % de la boîte de
// l'élément. Le cercle est un polygone de 12 points.
const FORMES_MASQUE: { nom: string; points: PointMasque[] }[] = [
  { nom: "Rectangle", points: [{ x: 5, y: 5 }, { x: 95, y: 5 }, { x: 95, y: 95 }, { x: 5, y: 95 }] },
  { nom: "Triangle", points: [{ x: 50, y: 2 }, { x: 98, y: 98 }, { x: 2, y: 98 }] },
  { nom: "Losange", points: [{ x: 50, y: 0 }, { x: 100, y: 50 }, { x: 50, y: 100 }, { x: 0, y: 50 }] },
  {
    nom: "Cercle",
    points: Array.from({ length: 12 }, (_, i) => {
      const angle = (i / 12) * Math.PI * 2;
      return { x: Math.round(50 + 48 * Math.cos(angle)), y: Math.round(50 + 48 * Math.sin(angle)) };
    }),
  },
  { nom: "Bande penchée", points: [{ x: 0, y: 35 }, { x: 100, y: 15 }, { x: 100, y: 65 }, { x: 0, y: 85 }] },
];

const ETALONNAGE_DEFAUT: Etalonnage = {
  contraste: 1, saturation: 1, temperature: 0, teinte: 0,
  niveauNoir: 0, niveauBlanc: 1, grain: 0, vignettage: 0,
  graineGrain: 1, imagesCles: [],
};

const FLOU_DEFAUT: FlouMouvement = { intensite: 1, seuil: 25, maxFlou: 36, imagesCles: [] };

const DEFORMATION_DEFAUT: Deformation = {
  echelleX: 1, echelleY: 1, inclinaisonX: 0, inclinaisonY: 0,
  rotationX: 0, rotationY: 0, courbure: 0, perspective: 900, imagesCles: [],
};

const NOMS_REGLES: Record<Expression["regle"], string> = {
  suivre: "Suit un élément, avec retard",
  regarder: "Regarde vers un élément",
  osciller: "Oscille tout seul",
  boucle: "Rejoue ses images clés en boucle",
  progression: "Lié à la progression du plan",
  "compteur-progression": "Compteur lié à la progression du plan",
  "decalage-cles": "Copie les images clés d'un élément, décalées",
};

const NOMS_PROPRIETES: Record<string, string> = {
  x: "Gauche droite",
  y: "Haut bas",
  rotation: "Rotation",
  echelle: "Taille",
  opacite: "Opacité",
};

const NOMS_COURBES: Record<ImageCleCamera["courbe"], string> = {
  entree: "Entrée douce",
  sortie: "Sortie douce",
  standard: "Standard",
  lineaire: "Régulière",
};

export const ReglagesSceneLibre: React.FC<{
  contenu: ContenuSceneLibre;
  format: "9:16" | "16:9";
  dureePlan: number;
  // Étape 29 : début du plan dans le projet et calques son, pour aligner
  // l'analyse audio sur le plan.
  debutPlan?: number;
  sons?: CalqueSon[];
  memoriser: () => void;
  modifier: (f: (p: Plan) => void) => void;
}> = ({ contenu: c, format, dureePlan, debutPlan = 0, sons = [], memoriser, modifier }) => {
  const entrees = lister(c.elements, 0, null);
  const [choisi, setChoisi] = useState<string | null>(c.elements[0]?.id ?? null);
  const entree = entrees.find((e) => e.element.id === choisi) ?? entrees[0];
  const element = entree?.element;
  const dansGroupe = !!entree?.groupeParent;
  const suitQuelquUn = !!element?.parent;
  // Position relative au parent ou au groupe : les curseurs le disent.
  const relatif = dansGroupe || suitQuelquUn;

  const changerElement = (patch: Partial<ElementLibre>) => {
    if (!element) return;
    modifier((p) => {
      if (p.contenu.type !== "scene-libre") return;
      const cible = trouver(p.contenu.elements, element.id);
      if (cible) Object.assign(cible, patch);
    });
  };

  // Étape 28 : physique de l'élément choisi, réglée aux curseurs.
  const changerPhysique = (patch: Partial<Physique>) => {
    if (!element?.physique) return;
    changerElement({ physique: { ...element.physique, ...patch } as Physique });
  };

  // Étape 24 : étalonnage et flou de scène, réglages de base.
  const changerEtalonnageScene = (patch: Partial<Etalonnage>) => {
    modifier((p) => {
      if (p.contenu.type !== "scene-libre" || !p.contenu.etalonnage) return;
      Object.assign(p.contenu.etalonnage, patch);
      // Les niveaux restent dans le bon ordre.
      if (p.contenu.etalonnage.niveauBlanc - p.contenu.etalonnage.niveauNoir < 0.05)
        p.contenu.etalonnage.niveauBlanc = Math.min(1, p.contenu.etalonnage.niveauNoir + 0.05);
    });
  };
  const changerFlouScene = (patch: Partial<FlouMouvement>) => {
    modifier((p) => {
      if (p.contenu.type !== "scene-libre" || !p.contenu.flouMouvement) return;
      Object.assign(p.contenu.flouMouvement, patch);
    });
  };
  const changerEtalonnageElement = (patch: Partial<Etalonnage>) => {
    if (!element?.etalonnage) return;
    const etalonnage = { ...element.etalonnage, ...patch };
    if (etalonnage.niveauBlanc - etalonnage.niveauNoir < 0.05)
      etalonnage.niveauBlanc = Math.min(1, etalonnage.niveauNoir + 0.05);
    changerElement({ etalonnage });
  };

  // Étape 21 : caméra de scène, réglée image clé par image clé.
  const clesCamera = c.camera?.imagesCles ?? [];
  const [cleChoisie, setCleChoisie] = useState(0);
  const indexCle = Math.min(cleChoisie, Math.max(0, clesCamera.length - 1));
  const cleCamera = clesCamera[indexCle];

  const changerCamera = (patch: Partial<ImageCleCamera>) => {
    modifier((p) => {
      if (p.contenu.type !== "scene-libre" || !p.contenu.camera) return;
      const cible = p.contenu.camera.imagesCles[indexCle];
      if (cible) Object.assign(cible, patch);
    });
  };

  const ajouterCamera = () => {
    memoriser();
    modifier((p) => {
      if (p.contenu.type !== "scene-libre") return;
      p.contenu.camera = { imagesCles: [{ t: 0, x: 0, y: 0, zoom: 1, rotation: 0, courbe: "standard" }] };
    });
    setCleChoisie(0);
  };

  const ajouterCleCamera = () => {
    memoriser();
    modifier((p) => {
      if (p.contenu.type !== "scene-libre" || !p.contenu.camera) return;
      const cles = p.contenu.camera.imagesCles;
      const derniere = cles[cles.length - 1];
      cles.push({ ...(derniere ?? { x: 0, y: 0, zoom: 1, rotation: 0, courbe: "standard" as const }), t: (derniere?.t ?? 0) + 1 });
      cles.sort((a, b) => a.t - b.t);
    });
    setCleChoisie(clesCamera.length);
  };

  const retirerCleCamera = () => {
    if (clesCamera.length < 2) return;
    memoriser();
    modifier((p) => {
      if (p.contenu.type !== "scene-libre" || !p.contenu.camera) return;
      p.contenu.camera.imagesCles.splice(indexCle, 1);
    });
    setCleChoisie(0);
  };

  const retirerCamera = () => {
    memoriser();
    modifier((p) => {
      if (p.contenu.type === "scene-libre") p.contenu.camera = undefined;
    });
    setCleChoisie(0);
  };

  const ajouterTexte = () => {
    memoriser();
    const nouvelId = `texte-${Math.random().toString(36).slice(2, 8)}`;
    modifier((p) => {
      if (p.contenu.type !== "scene-libre") return;
      p.contenu.elements.push(
        nouvelElementTexte(nouvelId, Math.max(0, ...p.contenu.elements.map((e) => e.ordre)) + 1),
      );
    });
    setChoisi(nouvelId);
  };

  // Étape 22 : ajoute un émetteur de particules, poussière par défaut,
  // zone large au centre. L'effet et les réglages se changent ensuite.
  const ajouterParticules = () => {
    memoriser();
    const nouvelId = `particules-${Math.random().toString(36).slice(2, 8)}`;
    modifier((p) => {
      if (p.contenu.type !== "scene-libre") return;
      p.contenu.elements.push({
        ...nouvelElementTexte(nouvelId, Math.max(0, ...p.contenu.elements.map((e) => e.ordre)) + 1),
        type: "particules",
        texte: "Particules",
        largeur: 90,
        hauteur: 80,
        couleur: "#ffd98a",
        particules: { effet: "poussiere", graine: 1, debut: 0 },
      });
    });
    setChoisi(nouvelId);
  };

  // Étape 31 : ajoute un titre 3D, texte en couches avec épaisseur,
  // prêt à régler dans la section extrusion ci-dessous.
  const ajouterTexte3D = () => {
    memoriser();
    const nouvelId = `titre-3d-${Math.random().toString(36).slice(2, 8)}`;
    modifier((p) => {
      if (p.contenu.type !== "scene-libre") return;
      p.contenu.elements.push({
        ...nouvelElementTexte(nouvelId, Math.max(0, ...p.contenu.elements.map((e) => e.ordre)) + 1),
        texte: "TITRE 3D",
        tailleTexte: 110,
        extrusion: {
          ...EXTRUSION_DEFAUT,
          epaisseur: 48,
          couleurFace: "#efeeea",
          couleurCote: "#1f3fe0",
          imagesCles: [],
        },
      });
    });
    setChoisi(nouvelId);
  };

  // Étape 31 : ajoute une forme extrudée, étoile par défaut.
  const ajouterForme3D = () => {
    memoriser();
    const nouvelId = `forme-3d-${Math.random().toString(36).slice(2, 8)}`;
    modifier((p) => {
      if (p.contenu.type !== "scene-libre") return;
      p.contenu.elements.push({
        ...nouvelElementTexte(nouvelId, Math.max(0, ...p.contenu.elements.map((e) => e.ordre)) + 1),
        type: "forme-extrudee",
        texte: "Forme 3D",
        largeur: 36,
        hauteur: 20,
        couleur: "#e0a31f",
        extrusion: {
          ...EXTRUSION_DEFAUT,
          epaisseur: 56,
          couleurFace: "#e0a31f",
          couleurCote: "#8a5a00",
          imagesCles: [],
        },
      });
    });
    setChoisi(nouvelId);
  };

  // Réglages d'extrusion de l'élément choisi.
  const changerExtrusion = (patch: Partial<Extrusion>) => {
    if (!element) return;
    modifier((p) => {
      if (p.contenu.type !== "scene-libre") return;
      const cible = trouver(p.contenu.elements, element.id);
      if (cible)
        cible.extrusion = { ...EXTRUSION_DEFAUT, imagesCles: [], ...cible.extrusion, ...patch };
    });
  };

  // Réglages de l'émetteur choisi, valeurs du préréglage comprises.
  const changerParticules = (patch: Partial<Particules>) => {
    if (!element) return;
    modifier((p) => {
      if (p.contenu.type !== "scene-libre") return;
      const cible = trouver(p.contenu.elements, element.id);
      if (cible) cible.particules = { effet: "poussiere", graine: 1, debut: 0, ...cible.particules, ...patch };
    });
  };

  // Étape 23 : masque libre de l'élément choisi. cleMasque vaut -1 pour la
  // forme de base, sinon le rang de l'image clé réglée. pointMasque est le
  // point réglé aux curseurs.
  const [cleMasque, setCleMasque] = useState(-1);
  const [pointMasque, setPointMasque] = useState(0);
  const masque = element?.masqueLibre;
  const clesMasque = masque?.imagesCles ?? [];
  const indexCleMasque = cleMasque >= 0 && cleMasque < clesMasque.length ? cleMasque : -1;
  const pointsEdites = masque
    ? indexCleMasque >= 0
      ? clesMasque[indexCleMasque].points
      : masque.points
    : [];
  const indexPoint = Math.min(pointMasque, Math.max(0, pointsEdites.length - 1));
  const pointEdite = pointsEdites[indexPoint];

  const changerMasque = (patch: Partial<MasqueLibre>) => {
    if (!element) return;
    modifier((p) => {
      if (p.contenu.type !== "scene-libre") return;
      const cible = trouver(p.contenu.elements, element.id);
      if (cible?.masqueLibre) Object.assign(cible.masqueLibre, patch);
    });
  };

  // Remplace les points de la forme réglée, base ou image clé choisie.
  const changerPointsMasque = (points: PointMasque[]) => {
    if (!element) return;
    modifier((p) => {
      if (p.contenu.type !== "scene-libre") return;
      const cible = trouver(p.contenu.elements, element.id);
      if (!cible?.masqueLibre) return;
      if (indexCleMasque >= 0) cible.masqueLibre.imagesCles[indexCleMasque].points = points;
      else cible.masqueLibre.points = points;
    });
  };

  const ajouterCleMasque = () => {
    if (!masque) return;
    memoriser();
    const derniere = clesMasque[clesMasque.length - 1];
    changerMasque({
      imagesCles: [
        ...clesMasque,
        {
          t: (derniere?.t ?? 0) + 1,
          points: pointsEdites.map((pt) => ({ ...pt })),
          courbe: "standard" as const,
        },
      ].sort((a, b) => a.t - b.t),
    });
    setCleMasque(clesMasque.length);
  };

  // Étape 23 : déformation de l'élément choisi, même principe d'images clés.
  const [cleDeformation, setCleDeformation] = useState(-1);
  const deformation = element?.deformation;
  const clesDeformation = deformation?.imagesCles ?? [];
  const indexCleDeformation =
    cleDeformation >= 0 && cleDeformation < clesDeformation.length ? cleDeformation : -1;
  const valeursDeformationEditees = deformation
    ? indexCleDeformation >= 0
      ? clesDeformation[indexCleDeformation]
      : deformation
    : null;

  const changerDeformation = (patch: Partial<Deformation>) => {
    if (!element) return;
    modifier((p) => {
      if (p.contenu.type !== "scene-libre") return;
      const cible = trouver(p.contenu.elements, element.id);
      if (!cible?.deformation) return;
      if (indexCleDeformation >= 0) {
        const { perspective: _ignoree, imagesCles: _cles, ...reste } = patch;
        Object.assign(cible.deformation.imagesCles[indexCleDeformation], reste);
      } else {
        Object.assign(cible.deformation, patch);
      }
    });
  };

  const ajouterCleDeformation = () => {
    if (!deformation || !valeursDeformationEditees) return;
    memoriser();
    const derniere = clesDeformation[clesDeformation.length - 1];
    const v = valeursDeformationEditees;
    modifier((p) => {
      if (p.contenu.type !== "scene-libre") return;
      const cible = trouver(p.contenu.elements, element!.id);
      if (!cible?.deformation) return;
      cible.deformation.imagesCles = [
        ...cible.deformation.imagesCles,
        {
          t: (derniere?.t ?? 0) + 1,
          echelleX: v.echelleX, echelleY: v.echelleY,
          inclinaisonX: v.inclinaisonX, inclinaisonY: v.inclinaisonY,
          rotationX: v.rotationX, rotationY: v.rotationY,
          courbure: v.courbure, courbe: "standard" as const,
        },
      ].sort((a, b) => a.t - b.t);
    });
    setCleDeformation(clesDeformation.length);
  };

  // Met l'élément choisi dans un groupe neuf, à sa place : le groupe prend
  // sa position, son parent et son ordre, l'élément devient enfant centré.
  const grouper = () => {
    if (!element) return;
    memoriser();
    const groupeId = `groupe-${Math.random().toString(36).slice(2, 8)}`;
    modifier((p) => {
      if (p.contenu.type !== "scene-libre") return;
      const niveau = contenant(p.contenu.elements, element.id);
      if (!niveau) return;
      const index = niveau.findIndex((e) => e.id === element.id);
      const cible = niveau[index];
      const enfant: ElementLibre = {
        ...cible,
        x: 0,
        y: 0,
        x2: cible.x2 !== undefined ? cible.x2 - cible.x : undefined,
        y2: cible.y2 !== undefined ? cible.y2 - cible.y : undefined,
        points: cible.points.map((pt) => ({ x: pt.x - cible.x, y: pt.y - cible.y })),
        parent: undefined,
        // Étape 26 : le collage à la piste passe au groupe, pas à l'enfant.
        suivi: undefined,
      };
      niveau[index] = {
        ...nouvelElementTexte(groupeId, cible.ordre),
        type: "groupe",
        x: cible.x,
        y: cible.y,
        largeur: cible.largeur,
        hauteur: cible.hauteur,
        texte: cible.texte || "Groupe",
        parent: cible.parent,
        suivi: cible.parent ? undefined : cible.suivi,
        enfants: [enfant],
      };
      // Ceux qui suivaient l'élément suivent maintenant le groupe.
      for (const e of niveau) if (e.parent === cible.id) e.parent = groupeId;
      // Étape 25 : les expressions qui visaient l'élément visent le
      // groupe, celles de l'enfant vers l'extérieur du groupe partent,
      // car une cible doit rester au même niveau.
      for (const e of niveau)
        for (const ex of e.expressions)
          if ("cible" in ex && ex.cible === cible.id) ex.cible = groupeId;
      enfant.expressions = enfant.expressions.filter((ex) => !("cible" in ex));
    });
    setChoisi(groupeId);
  };

  // Sort l'élément choisi de son groupe, en gardant sa place à l'écran
  // (position du groupe ajoutée, sans tenir compte de sa rotation).
  const sortirDuGroupe = () => {
    if (!element || !entree?.groupeParent) return;
    memoriser();
    const groupeId = entree.groupeParent.id;
    modifier((p) => {
      if (p.contenu.type !== "scene-libre") return;
      const groupe = trouver(p.contenu.elements, groupeId);
      const niveauGroupe = contenant(p.contenu.elements, groupeId);
      if (!groupe || !niveauGroupe) return;
      const index = groupe.enfants.findIndex((e) => e.id === element.id);
      if (index < 0 || groupe.enfants.length < 2) return;
      const [sorti] = groupe.enfants.splice(index, 1);
      sorti.x += groupe.x;
      sorti.y += groupe.y;
      if (sorti.x2 !== undefined) sorti.x2 += groupe.x;
      if (sorti.y2 !== undefined) sorti.y2 += groupe.y;
      sorti.points = sorti.points.map((pt) => ({ x: pt.x + groupe.x, y: pt.y + groupe.y }));
      sorti.parent = groupe.parent;
      if (sorti.parent) sorti.suivi = undefined;
      sorti.ordre = groupe.ordre;
      for (const e of groupe.enfants) if (e.parent === sorti.id) e.parent = undefined;
      // Étape 25 : les cibles d'expressions restées dans le groupe ne
      // sont plus au même niveau, on retire ces règles des deux côtés.
      sorti.expressions = sorti.expressions.filter((ex) => !("cible" in ex));
      for (const e of groupe.enfants)
        e.expressions = e.expressions.filter(
          (ex) => !("cible" in ex && ex.cible === sorti.id),
        );
      niveauGroupe.splice(niveauGroupe.findIndex((e) => e.id === groupeId) + 1, 0, sorti);
    });
  };

  // Retire l'élément choisi sans perdre le reste : les enfants d'un groupe
  // remontent à sa place, ceux qui le suivaient deviennent libres sur place.
  const retirer = () => {
    if (!element) return;
    memoriser();
    modifier((p) => {
      if (p.contenu.type !== "scene-libre") return;
      const niveau = contenant(p.contenu.elements, element.id);
      if (!niveau) return;
      const index = niveau.findIndex((e) => e.id === element.id);
      const cible = niveau[index];
      for (const e of niveau) {
        if (e.parent === cible.id) {
          e.x += cible.x;
          e.y += cible.y;
          if (e.x2 !== undefined) e.x2 += cible.x;
          if (e.y2 !== undefined) e.y2 += cible.y;
          e.points = e.points.map((pt) => ({ x: pt.x + cible.x, y: pt.y + cible.y }));
          e.parent = cible.parent;
        }
      }
      // Étape 25 : les expressions qui visaient l'élément retiré partent
      // avec lui, au lieu de viser un élément disparu.
      for (const e of niveau)
        e.expressions = e.expressions.filter(
          (ex) => !("cible" in ex && ex.cible === cible.id),
        );
      if (cible.type === "groupe") {
        const remontes = cible.enfants.map((enfant) => ({
          ...enfant,
          x: enfant.x + cible.x,
          y: enfant.y + cible.y,
          x2: enfant.x2 !== undefined ? enfant.x2 + cible.x : undefined,
          y2: enfant.y2 !== undefined ? enfant.y2 + cible.y : undefined,
          points: enfant.points.map((pt) => ({ x: pt.x + cible.x, y: pt.y + cible.y })),
          parent: enfant.parent === cible.id ? cible.parent : enfant.parent,
          suivi: (enfant.parent === cible.id ? cible.parent : enfant.parent) ? undefined : enfant.suivi,
          expressions: enfant.expressions.filter(
            (ex) => !("cible" in ex && ex.cible === cible.id),
          ),
        }));
        niveau.splice(index, 1, ...remontes);
      } else {
        niveau.splice(index, 1);
      }
    });
    setChoisi(null);
  };

  // Dépendances d'un élément du niveau : parent et cibles d'expressions.
  // Sert à ne proposer ni parent ni cible qui créerait un cycle.
  const dependDe = (depart: ElementLibre, cherche: string, niveau: ElementLibre[]): boolean => {
    const vus = new Set<string>();
    const pile = [depart];
    while (pile.length) {
      const courant = pile.pop()!;
      if (vus.has(courant.id)) continue;
      vus.add(courant.id);
      const suites = [
        ...(courant.parent ? [courant.parent] : []),
        ...courant.expressions.flatMap((ex) => ("cible" in ex ? [ex.cible] : [])),
      ];
      if (suites.includes(cherche)) return true;
      for (const id of suites) {
        const autre = niveau.find((n) => n.id === id);
        if (autre) pile.push(autre);
      }
    }
    return false;
  };

  // Parents possibles : même niveau, pas soi-même, pas un élément qui
  // dépend déjà de l'élément choisi, parentage et expressions compris.
  const parentsPossibles = entree && element
    ? entree.niveau.filter(
        (e) => e.id !== element.id && !dependDe(e, element.id, entree.niveau),
      )
    : [];

  // Étape 25 : expressions de l'élément choisi, cibles possibles sans
  // cycle, réglage et retrait règle par règle.
  const expressions = element?.expressions ?? [];
  const ciblesPossibles = entree && element
    ? entree.niveau.filter(
        (e) => e.id !== element.id && !dependDe(e, element.id, entree.niveau),
      )
    : [];
  const ciblesAvecCles = ciblesPossibles.filter((e) => e.imagesCles.length > 0);
  const aRegle = (regle: Expression["regle"]) =>
    expressions.some((ex) => ex.regle === regle);
  const changerExpression = (index: number, patch: Record<string, unknown>) => {
    if (!element) return;
    modifier((p) => {
      if (p.contenu.type !== "scene-libre") return;
      const cible = trouver(p.contenu.elements, element.id);
      if (cible?.expressions[index])
        Object.assign(cible.expressions[index], patch);
    });
  };
  const ajouterExpression = (expression: Expression) => {
    if (!element || expressions.length >= 8) return;
    memoriser();
    changerElement({ expressions: [...expressions, expression] });
  };
  const retirerExpression = (index: number) => {
    memoriser();
    changerElement({ expressions: expressions.filter((_, i) => i !== index) });
  };

  const libelle = (e: ElementLibre) =>
    `${e.extrusion && e.type === "texte" ? "Texte 3D" : NOMS_TYPES[e.type]}${e.texte ? ` : ${e.texte.slice(0, 18)}` : ""}`;

  return (
    <>
      <label>Fond du plan</label>
      <div className="puces">
        {FONDS_3D.map((fond) => (
          <button
            key={fond}
            className={c.fond === fond ? "actif" : ""}
            onClick={() =>
              modifier((p) => {
                if (p.contenu.type === "scene-libre") p.contenu.fond = fond as Fond3D;
              })
            }
          >
            {NOMS_FONDS[fond]}
          </button>
        ))}
      </div>

      <label>Caméra de la scène</label>
      {!c.camera ? (
        <>
          <div className="puces">
            <button onClick={ajouterCamera}>Ajouter une caméra</button>
          </div>
          <p className="discret">
            Sans caméra, la vue est fixe. Avec une caméra, tu zoomes, tu te déplaces et tu tournes sur toute
            la scène, avec des images clés. La profondeur de chaque élément règle la parallaxe.
          </p>
        </>
      ) : (
        <>
          <div className="puces">
            {clesCamera.map((cle, i) => (
              <button key={i} className={i === indexCle ? "actif" : ""} onClick={() => setCleChoisie(i)}>
                {String(cle.t).replace(".", ",")} s · zoom {String(cle.zoom).replace(".", ",")}
              </button>
            ))}
            <button onClick={ajouterCleCamera}>+ Image clé</button>
          </div>
          {cleCamera ? (
            <>
              <Curseur libelle="Moment (s)" valeur={cleCamera.t} min={0} max={30} pas={0.1} memoriser={memoriser} changer={(v) => changerCamera({ t: Math.round(v * 10) / 10 })} />
              <Curseur libelle="Zoom caméra" valeur={cleCamera.zoom} min={0.5} max={4} pas={0.05} memoriser={memoriser} changer={(v) => changerCamera({ zoom: v })} />
              <Curseur libelle="Centre visé, gauche droite (%)" valeur={cleCamera.x} min={-60} max={60} pas={1} memoriser={memoriser} changer={(v) => changerCamera({ x: v })} />
              <Curseur libelle="Centre visé, haut bas (%)" valeur={cleCamera.y} min={-60} max={60} pas={1} memoriser={memoriser} changer={(v) => changerCamera({ y: v })} />
              <Curseur libelle="Rotation caméra (°)" valeur={cleCamera.rotation} min={-45} max={45} pas={1} memoriser={memoriser} changer={(v) => changerCamera({ rotation: v })} />
              <label>Vitesse pour arriver à cette image</label>
              <div className="puces">
                {COURBES_NOMS.map((courbe) => (
                  <button
                    key={courbe}
                    className={cleCamera.courbe === courbe ? "actif" : ""}
                    onClick={() => {
                      memoriser();
                      changerCamera({ courbe });
                    }}
                  >
                    {NOMS_COURBES[courbe]}
                  </button>
                ))}
              </div>
              <p className="discret">
                Une image clé au début, une à la fin : la caméra voyage entre les deux. Centre visé positif
                vers la droite fait glisser la scène vers la gauche.
              </p>
              <div className="puces">
                {clesCamera.length > 1 ? <button onClick={retirerCleCamera}>Retirer cette image clé</button> : null}
                <button className="danger" onClick={retirerCamera}>Retirer la caméra</button>
              </div>
            </>
          ) : null}
        </>
      )}

      <label>Étalonnage de la scène</label>
      {!c.etalonnage ? (
        <>
          <div className="puces">
            <button onClick={() => { memoriser(); modifier((p) => { if (p.contenu.type === "scene-libre") p.contenu.etalonnage = { ...ETALONNAGE_DEFAUT, imagesCles: [] }; }); }}>
              Ajouter un étalonnage
            </button>
          </div>
          <p className="discret">
            Contraste, saturation, température, teinte, niveaux, grain de film et vignettage sur toute la
            scène. L'IA peut aussi l'animer avec des images clés.
          </p>
        </>
      ) : c.etalonnage.imagesCles.length ? (
        <>
          <p className="discret">
            Cet étalonnage est animé par {c.etalonnage.imagesCles.length} image(s) clé(s) posée(s) par
            l'IA : les valeurs de base ne s'affichent pas, demande à l'IA de le corriger ou retire-le.
          </p>
          <div className="puces">
            <button className="danger" onClick={() => { memoriser(); modifier((p) => { if (p.contenu.type === "scene-libre") p.contenu.etalonnage = undefined; }); }}>
              Retirer l'étalonnage
            </button>
          </div>
        </>
      ) : (
        <>
          <Curseur libelle="Contraste" valeur={c.etalonnage.contraste} min={0} max={2} pas={0.05} memoriser={memoriser} changer={(v) => changerEtalonnageScene({ contraste: v })} />
          <Curseur libelle="Saturation" valeur={c.etalonnage.saturation} min={0} max={3} pas={0.05} memoriser={memoriser} changer={(v) => changerEtalonnageScene({ saturation: v })} />
          <Curseur libelle="Température, froid vers chaud" valeur={c.etalonnage.temperature} min={-1} max={1} pas={0.05} memoriser={memoriser} changer={(v) => changerEtalonnageScene({ temperature: v })} />
          <Curseur libelle="Teinte (°)" valeur={c.etalonnage.teinte} min={-180} max={180} pas={1} memoriser={memoriser} changer={(v) => changerEtalonnageScene({ teinte: v })} />
          <Curseur libelle="Niveau noir" valeur={c.etalonnage.niveauNoir} min={0} max={0.9} pas={0.01} memoriser={memoriser} changer={(v) => changerEtalonnageScene({ niveauNoir: v })} />
          <Curseur libelle="Niveau blanc" valeur={c.etalonnage.niveauBlanc} min={0.1} max={1} pas={0.01} memoriser={memoriser} changer={(v) => changerEtalonnageScene({ niveauBlanc: v })} />
          <Curseur libelle="Grain de film" valeur={c.etalonnage.grain} min={0} max={1} pas={0.05} memoriser={memoriser} changer={(v) => changerEtalonnageScene({ grain: v })} />
          <Curseur libelle="Vignettage, coins sombres" valeur={c.etalonnage.vignettage} min={0} max={1} pas={0.05} memoriser={memoriser} changer={(v) => changerEtalonnageScene({ vignettage: v })} />
          <div className="puces">
            <button className="danger" onClick={() => { memoriser(); modifier((p) => { if (p.contenu.type === "scene-libre") p.contenu.etalonnage = undefined; }); }}>
              Retirer l'étalonnage
            </button>
          </div>
        </>
      )}

      <label>Flou de mouvement de la scène</label>
      {!c.flouMouvement ? (
        <>
          <div className="puces">
            <button onClick={() => { memoriser(); modifier((p) => { if (p.contenu.type === "scene-libre") p.contenu.flouMouvement = { ...FLOU_DEFAUT, imagesCles: [] }; }); }}>
              Ajouter un flou de mouvement
            </button>
          </div>
          <p className="discret">
            Les éléments rapides laissent une traînée dans le sens de leur mouvement, comme une vraie
            caméra. Les éléments lents ou immobiles restent nets.
          </p>
        </>
      ) : c.flouMouvement.imagesCles.length ? (
        <>
          <p className="discret">
            Ce flou est animé par {c.flouMouvement.imagesCles.length} image(s) clé(s) posée(s) par l'IA :
            les valeurs de base ne s'affichent pas, demande à l'IA de le corriger ou retire-le.
          </p>
          <div className="puces">
            <button className="danger" onClick={() => { memoriser(); modifier((p) => { if (p.contenu.type === "scene-libre") p.contenu.flouMouvement = undefined; }); }}>
              Retirer le flou
            </button>
          </div>
        </>
      ) : (
        <>
          <Curseur libelle="Force du flou" valeur={c.flouMouvement.intensite} min={0} max={2} pas={0.05} memoriser={memoriser} changer={(v) => changerFlouScene({ intensite: v })} />
          <Curseur libelle="Vitesse minimum pour flouter" valeur={c.flouMouvement.seuil} min={0} max={120} pas={1} memoriser={memoriser} changer={(v) => changerFlouScene({ seuil: v })} />
          <Curseur libelle="Longueur maximum du flou" valeur={c.flouMouvement.maxFlou} min={0} max={80} pas={1} memoriser={memoriser} changer={(v) => changerFlouScene({ maxFlou: v })} />
          <div className="puces">
            <button className="danger" onClick={() => { memoriser(); modifier((p) => { if (p.contenu.type === "scene-libre") p.contenu.flouMouvement = undefined; }); }}>
              Retirer le flou
            </button>
          </div>
        </>
      )}

      <label>Éléments de la scène ({entrees.length})</label>
      <div className="puces">
        {entrees.map(({ element: e, profondeur }) => (
          <button key={e.id} className={element?.id === e.id ? "actif" : ""} onClick={() => { setChoisi(e.id); setCleMasque(-1); setPointMasque(0); setCleDeformation(-1); }}>
            {"› ".repeat(profondeur)}
            {libelle(e)}
            {e.type === "groupe" ? ` (${e.enfants.length})` : ""}
            {e.parent ? " · suit" : ""}
          </button>
        ))}
        <button onClick={ajouterTexte}>+ Texte</button>
        <button onClick={ajouterTexte3D}>+ Texte 3D</button>
        <button onClick={ajouterForme3D}>+ Forme 3D</button>
        <button onClick={ajouterParticules}>+ Particules</button>
      </div>

      {element ? (
        <>
          {element.type === "groupe" ? (
            <p className="discret">
              Groupe de {element.enfants.length} élément(s) : tes réglages ci-dessous déplacent tout le bloc
              d'un coup. Touche un enfant dans la liste pour le régler seul.
            </p>
          ) : null}
          {dansGroupe ? (
            <p className="discret">Dans le groupe {libelle(entree.groupeParent!)} : sa position est par rapport au centre du groupe.</p>
          ) : null}
          {suitQuelquUn ? (
            <p className="discret">
              Suit {libelle(entree.niveau.find((e) => e.id === element.parent) ?? element)} : sa position est
              par rapport au centre de son parent, il bouge avec lui.
            </p>
          ) : null}

          {element.type === "texte" || element.type === "compteur" || element.type === "groupe" || element.type === "forme-extrudee" ? (
            <>
              <label>
                {element.type === "compteur" ? "Légende du compteur" : element.type === "groupe" ? "Nom du groupe" : element.type === "forme-extrudee" ? "Nom de la forme" : "Texte"}
              </label>
              <input
                value={element.texte}
                maxLength={300}
                onFocus={memoriser}
                onChange={(e) => changerElement({ texte: e.target.value })}
                placeholder="Ton texte"
              />
              {element.type === "texte" || element.type === "compteur" ? (
                <Curseur
                  libelle="Taille des lettres"
                  valeur={element.tailleTexte}
                  min={20}
                  max={200}
                  pas={2}
                  memoriser={memoriser}
                  changer={(v) => changerElement({ tailleTexte: v })}
                />
              ) : null}
            </>
          ) : null}
          {element.type !== "groupe" ? (
            <label className="choix-couleur">
              Couleur
              <input
                type="color"
                value={element.couleur}
                onFocus={memoriser}
                onChange={(e) => changerElement({ couleur: e.target.value })}
              />
            </label>
          ) : null}
          <Curseur
            libelle={relatif ? "Décalage horizontal (%)" : "Position horizontale (%)"}
            valeur={element.x}
            min={relatif ? -60 : 0}
            max={relatif ? 60 : 100}
            pas={1}
            memoriser={memoriser}
            changer={(v) => changerElement({ x: v })}
          />
          <Curseur
            libelle={relatif ? "Décalage vertical (%)" : "Position verticale (%)"}
            valeur={element.y}
            min={relatif ? -60 : 0}
            max={relatif ? 60 : 100}
            pas={1}
            memoriser={memoriser}
            changer={(v) => changerElement({ y: v })}
          />
          {element.type !== "ligne" && element.type !== "fleche" && element.type !== "trace" && element.type !== "groupe" ? (
            <>
              <Curseur libelle="Largeur (%)" valeur={element.largeur} min={2} max={120} pas={1} memoriser={memoriser} changer={(v) => changerElement({ largeur: v })} />
              <Curseur libelle="Hauteur (%)" valeur={element.hauteur} min={2} max={120} pas={1} memoriser={memoriser} changer={(v) => changerElement({ hauteur: v })} />
            </>
          ) : element.type !== "groupe" ? (
            <Curseur libelle="Épaisseur du trait" valeur={element.epaisseur} min={2} max={40} pas={1} memoriser={memoriser} changer={(v) => changerElement({ epaisseur: v })} />
          ) : null}
          <Curseur libelle="Ordre d'empilement" valeur={element.ordre} min={-10} max={20} pas={1} memoriser={memoriser} changer={(v) => changerElement({ ordre: Math.round(v) })} />
          <Curseur libelle="Profondeur, parallaxe caméra" valeur={element.profondeur ?? 0} min={-2} max={2} pas={0.25} memoriser={memoriser} changer={(v) => changerElement({ profondeur: v })} />
          <p className="discret">
            Profondeur 0 : plan normal. 1 : premier plan, bouge plus fort quand la caméra se déplace. -1 :
            fond, bouge moins. -2 : collé à l'écran, parfait pour un titre fixe pendant un zoom. Sans
            caméra, elle ne change rien.
          </p>


          {element.type === "particules" ? (
            <>
              <label>Effet de particules</label>
              <div className="puces">
                {EFFETS_PARTICULES.map((effet) => (
                  <button
                    key={effet}
                    className={(element.particules?.effet ?? "poussiere") === effet ? "actif" : ""}
                    onClick={() => {
                      memoriser();
                      // Changer d'effet repart des valeurs du préréglage,
                      // la graine et le début sont gardés.
                      changerParticules({
                        effet,
                        nombre: undefined,
                        debit: undefined,
                        vitesse: undefined,
                        direction: undefined,
                        dispersion: undefined,
                        gravite: undefined,
                        vent: undefined,
                        taille: undefined,
                        opacite: undefined,
                        dureeVie: undefined,
                        balancement: undefined,
                        boucle: undefined,
                      });
                    }}
                  >
                    {NOMS_EFFETS[effet]}
                  </button>
                ))}
              </div>
              {(() => {
                const r = reglagesParticules(element);
                return (
                  <>
                    <Curseur libelle="Nombre de particules" valeur={r.nombre} min={5} max={240} pas={5} memoriser={memoriser} changer={(v) => changerParticules({ nombre: Math.round(v) })} />
                    <Curseur libelle="Débit par seconde" valeur={r.debit} min={1} max={120} pas={1} memoriser={memoriser} changer={(v) => changerParticules({ debit: Math.round(v) })} />
                    <Curseur libelle="Vitesse" valeur={r.vitesse} min={0} max={120} pas={1} memoriser={memoriser} changer={(v) => changerParticules({ vitesse: v })} />
                    <Curseur libelle="Direction (°)" valeur={r.direction} min={-180} max={180} pas={5} memoriser={memoriser} changer={(v) => changerParticules({ direction: v })} />
                    <Curseur libelle="Dispersion (°)" valeur={r.dispersion} min={0} max={360} pas={5} memoriser={memoriser} changer={(v) => changerParticules({ dispersion: v })} />
                    <Curseur libelle="Gravité" valeur={r.gravite} min={-60} max={80} pas={1} memoriser={memoriser} changer={(v) => changerParticules({ gravite: v })} />
                    <Curseur libelle="Vent" valeur={r.vent} min={-40} max={40} pas={1} memoriser={memoriser} changer={(v) => changerParticules({ vent: v })} />
                    <Curseur libelle="Taille des particules" valeur={r.taille} min={1} max={24} pas={1} memoriser={memoriser} changer={(v) => changerParticules({ taille: v })} />
                    <Curseur libelle="Durée de vie (s)" valeur={r.dureeVie} min={0.3} max={10} pas={0.1} memoriser={memoriser} changer={(v) => changerParticules({ dureeVie: Math.round(v * 10) / 10 })} />
                    <Curseur libelle="Début (s)" valeur={r.debut} min={0} max={20} pas={0.1} memoriser={memoriser} changer={(v) => changerParticules({ debut: Math.round(v * 10) / 10 })} />
                    <Curseur libelle="Graine" valeur={r.graine} min={0} max={99} pas={1} memoriser={memoriser} changer={(v) => changerParticules({ graine: Math.round(v) })} />
                    <div className="puces">
                      <button className={r.boucle ? "actif" : ""} onClick={() => { memoriser(); changerParticules({ boucle: true }); }}>
                        En boucle
                      </button>
                      <button className={!r.boucle ? "actif" : ""} onClick={() => { memoriser(); changerParticules({ boucle: false }); }}>
                        Une seule salve
                      </button>
                    </div>
                    <p className="discret">
                      La zone d'émission se règle avec Largeur et Hauteur ci-dessus. La graine change le
                      tirage : même graine, même image dans l'aperçu et dans l'export. Plafond technique
                      pour le téléphone : 240 particules par émetteur, 600 dans la scène.
                    </p>
                  </>
                );
              })()}
            </>
          ) : null}

          {["texte", "compteur", "rectangle", "cercle", "forme-extrudee"].includes(element.type) ? (
            <>
              <label>Épaisseur 3D, extrusion</label>
              {!element.extrusion && element.type !== "forme-extrudee" ? (
                <>
                  <div className="puces">
                    <button
                      onClick={() => {
                        memoriser();
                        changerExtrusion({ epaisseur: 48 });
                      }}
                    >
                      Ajouter l'épaisseur 3D
                    </button>
                  </div>
                  <p className="discret">
                    Donne une épaisseur au texte ou à la forme, avec des côtés ombrés selon la lumière
                    et une ombre au sol. L'IA peut animer l'épaisseur et les rotations avec des images
                    clés.
                  </p>
                </>
              ) : (
                (() => {
                  const ex: Extrusion = { ...EXTRUSION_DEFAUT, imagesCles: [], ...element.extrusion };
                  const formeAffichee =
                    element.type === "rectangle" ? "rectangle" : element.type === "cercle" ? "cercle" : ex.forme;
                  return (
                    <>
                      {element.type === "forme-extrudee" ? (
                        <div className="puces">
                          {FORMES_EXTRUDEES.map((forme) => (
                            <button
                              key={forme}
                              className={ex.forme === forme ? "actif" : ""}
                              onClick={() => {
                                memoriser();
                                changerExtrusion({ forme });
                              }}
                            >
                              {NOMS_FORMES_EXTRUDEES[forme]}
                            </button>
                          ))}
                        </div>
                      ) : null}
                      {element.type === "texte" || element.type === "compteur" ? (
                        <div className="puces">
                          {POLICES_EXTRUSION.map((police) => (
                            <button
                              key={police}
                              className={ex.police === police ? "actif" : ""}
                              onClick={() => {
                                memoriser();
                                changerExtrusion({ police });
                              }}
                            >
                              {NOMS_POLICES[police]}
                            </button>
                          ))}
                        </div>
                      ) : null}
                      <Curseur libelle="Épaisseur" valeur={ex.epaisseur} min={0} max={160} pas={2} memoriser={memoriser} changer={(v) => changerExtrusion({ epaisseur: v })} />
                      <Curseur libelle="Profondeur, recul vers avance" valeur={ex.profondeur} min={-60} max={60} pas={2} memoriser={memoriser} changer={(v) => changerExtrusion({ profondeur: v })} />
                      <Curseur libelle="Rotation gauche droite (°)" valeur={ex.rotationY} min={-80} max={80} pas={1} memoriser={memoriser} changer={(v) => changerExtrusion({ rotationY: v })} />
                      <Curseur libelle="Bascule haut bas (°)" valeur={ex.rotationX} min={-80} max={80} pas={1} memoriser={memoriser} changer={(v) => changerExtrusion({ rotationX: v })} />
                      <Curseur libelle="Lumière, direction (°)" valeur={ex.lumiereAngle} min={-180} max={180} pas={5} memoriser={memoriser} changer={(v) => changerExtrusion({ lumiereAngle: v })} />
                      <Curseur libelle="Lumière, force de l'ombrage" valeur={ex.lumiereIntensite} min={0} max={1} pas={0.05} memoriser={memoriser} changer={(v) => changerExtrusion({ lumiereIntensite: v })} />
                      {formeAffichee === "etoile" || formeAffichee === "polygone" ? (
                        <Curseur libelle={formeAffichee === "etoile" ? "Pointes de l'étoile" : "Côtés du polygone"} valeur={ex.branches} min={3} max={12} pas={1} memoriser={memoriser} changer={(v) => changerExtrusion({ branches: Math.round(v) })} />
                      ) : null}
                      {formeAffichee === "anneau" || formeAffichee === "etoile" ? (
                        <Curseur libelle={formeAffichee === "anneau" ? "Trou de l'anneau" : "Creux de l'étoile"} valeur={ex.rayonInterieur} min={0.15} max={0.9} pas={0.05} memoriser={memoriser} changer={(v) => changerExtrusion({ rayonInterieur: Math.round(v * 100) / 100 })} />
                      ) : null}
                      <Curseur libelle="Biseau, liseré de lumière" valeur={ex.biseau} min={0} max={24} pas={1} memoriser={memoriser} changer={(v) => changerExtrusion({ biseau: v })} />
                      <label className="choix-couleur">
                        Couleur de la face
                        <input
                          type="color"
                          value={ex.couleurFace ?? element.couleur}
                          onFocus={memoriser}
                          onChange={(e) => changerExtrusion({ couleurFace: e.target.value })}
                        />
                      </label>
                      <label className="choix-couleur">
                        Couleur des côtés
                        <input
                          type="color"
                          value={ex.couleurCote ?? ombrageCouleur(ex.couleurFace ?? element.couleur, 0.55)}
                          onFocus={memoriser}
                          onChange={(e) => changerExtrusion({ couleurCote: e.target.value })}
                        />
                      </label>
                      <Curseur
                        libelle="Ombre au sol, opacité"
                        valeur={ex.ombre?.opacite ?? 0.38}
                        min={0}
                        max={1}
                        pas={0.05}
                        memoriser={memoriser}
                        changer={(v) =>
                          changerExtrusion({
                            ombre: { couleur: "#000000", decalageX: 0, decalageY: 22, flou: 16, ...ex.ombre, opacite: v },
                          })
                        }
                      />
                      <Curseur
                        libelle="Ombre au sol, descente"
                        valeur={ex.ombre?.decalageY ?? 22}
                        min={-40}
                        max={90}
                        pas={2}
                        memoriser={memoriser}
                        changer={(v) =>
                          changerExtrusion({
                            ombre: { couleur: "#000000", decalageX: 0, decalageY: 22, flou: 16, opacite: 0.38, ...ex.ombre, decalageY: v },
                          })
                        }
                      />
                      {ex.imagesCles.length ? (
                        <p className="discret">
                          Cette extrusion est animée par {ex.imagesCles.length} image(s) clé(s) posée(s)
                          par l'IA : tes curseurs règlent les valeurs de base, l'animation passe par-dessus
                          pendant le plan.
                        </p>
                      ) : null}
                      <p className="discret">
                        Rotation gauche droite négative montre le côté droit, bascule négative montre le
                        côté bas. À 0 et 0, face de front, épaisseur cachée. La position se règle avec
                        Position horizontale et verticale ci-dessus.
                      </p>
                      {element.type !== "forme-extrudee" ? (
                        <div className="puces">
                          <button
                            className="danger"
                            onClick={() => {
                              memoriser();
                              changerElement({ extrusion: undefined });
                            }}
                          >
                            Retirer l'épaisseur 3D
                          </button>
                        </div>
                      ) : null}
                    </>
                  );
                })()
              )}
            </>
          ) : null}

          {element.type !== "groupe" ? (
            <>
              <label>Lueur et ombre portée</label>
              <div className="puces">
                <button
                  className={element.lueur ? "actif" : ""}
                  onClick={() => {
                    memoriser();
                    changerElement({ lueur: element.lueur ? undefined : { rayon: 24, intensite: 0.7 } });
                  }}
                >
                  Lueur
                </button>
                <button
                  className={element.ombre ? "actif" : ""}
                  onClick={() => {
                    memoriser();
                    changerElement({
                      ombre: element.ombre
                        ? undefined
                        : { couleur: "#000000", decalageX: 0, decalageY: 10, flou: 12, opacite: 0.45 },
                    });
                  }}
                >
                  Ombre portée
                </button>
              </div>
              {element.lueur ? (
                <>
                  <Curseur libelle="Rayon de la lueur" valeur={element.lueur.rayon} min={0} max={120} pas={2} memoriser={memoriser} changer={(v) => changerElement({ lueur: { ...element.lueur!, rayon: v } })} />
                  <Curseur libelle="Intensité de la lueur" valeur={element.lueur.intensite} min={0} max={1} pas={0.05} memoriser={memoriser} changer={(v) => changerElement({ lueur: { ...element.lueur!, intensite: v } })} />
                  <label className="choix-couleur">
                    Couleur de la lueur
                    <input
                      type="color"
                      value={element.lueur.couleur ?? element.couleur}
                      onFocus={memoriser}
                      onChange={(e) => changerElement({ lueur: { ...element.lueur!, couleur: e.target.value } })}
                    />
                  </label>
                </>
              ) : null}
              {element.ombre ? (
                <>
                  <Curseur libelle="Ombre, décalage horizontal" valeur={element.ombre.decalageX} min={-60} max={60} pas={1} memoriser={memoriser} changer={(v) => changerElement({ ombre: { ...element.ombre!, decalageX: v } })} />
                  <Curseur libelle="Ombre, décalage vertical" valeur={element.ombre.decalageY} min={-60} max={60} pas={1} memoriser={memoriser} changer={(v) => changerElement({ ombre: { ...element.ombre!, decalageY: v } })} />
                  <Curseur libelle="Flou de l'ombre" valeur={element.ombre.flou} min={0} max={80} pas={1} memoriser={memoriser} changer={(v) => changerElement({ ombre: { ...element.ombre!, flou: v } })} />
                  <Curseur libelle="Opacité de l'ombre" valeur={element.ombre.opacite} min={0} max={1} pas={0.05} memoriser={memoriser} changer={(v) => changerElement({ ombre: { ...element.ombre!, opacite: v } })} />
                  <label className="choix-couleur">
                    Couleur de l'ombre
                    <input
                      type="color"
                      value={element.ombre.couleur}
                      onFocus={memoriser}
                      onChange={(e) => changerElement({ ombre: { ...element.ombre!, couleur: e.target.value } })}
                    />
                  </label>
                </>
              ) : null}
            </>
          ) : null}


          <label>Masque libre, polygone</label>
          {!masque ? (
            <>
              <div className="puces">
                <button
                  onClick={() => {
                    memoriser();
                    changerElement({
                      masqueLibre: {
                        points: FORMES_MASQUE[2].points.map((pt) => ({ ...pt })),
                        inverser: false,
                        douceur: 0,
                        imagesCles: [],
                      },
                    });
                    setCleMasque(-1);
                    setPointMasque(0);
                  }}
                >
                  Ajouter un masque
                </button>
              </div>
              <p className="discret">
                Le masque découpe l'élément selon un polygone, en % de sa boîte.
                {element.type === "groupe"
                  ? " Sur ce groupe, il découpe tous ses enfants d'un bloc."
                  : " Il suit l'élément, son parent et la caméra."}{" "}
                L'IA peut animer le polygone point par point.
              </p>
            </>
          ) : (
            <>
              <div className="puces">
                <button className={indexCleMasque < 0 ? "actif" : ""} onClick={() => setCleMasque(-1)}>
                  Forme de base
                </button>
                {clesMasque.map((cle, i) => (
                  <button key={i} className={i === indexCleMasque ? "actif" : ""} onClick={() => setCleMasque(i)}>
                    {String(cle.t).replace(".", ",")} s
                  </button>
                ))}
                <button onClick={ajouterCleMasque}>+ Image clé</button>
              </div>
              {indexCleMasque >= 0 ? (
                <>
                  <Curseur libelle="Moment de cette forme (s)" valeur={clesMasque[indexCleMasque].t} min={0} max={30} pas={0.1} memoriser={memoriser} changer={(v) => changerMasque({ imagesCles: clesMasque.map((cle, i) => (i === indexCleMasque ? { ...cle, t: Math.round(v * 10) / 10 } : cle)) })} />
                  <label>Vitesse pour arriver à cette forme</label>
                  <div className="puces">
                    {COURBES_NOMS.map((courbe) => (
                      <button
                        key={courbe}
                        className={clesMasque[indexCleMasque].courbe === courbe ? "actif" : ""}
                        onClick={() => {
                          memoriser();
                          changerMasque({ imagesCles: clesMasque.map((cle, i) => (i === indexCleMasque ? { ...cle, courbe } : cle)) });
                        }}
                      >
                        {NOMS_COURBES[courbe]}
                      </button>
                    ))}
                  </div>
                </>
              ) : clesMasque.length ? (
                <p className="discret">
                  Ce masque est animé par {clesMasque.length} image(s) clé(s) : la forme de base ne
                  s'affiche pas, règle les formes aux moments ci-dessus.
                </p>
              ) : null}
              <label>Forme prête, remplace les points réglés</label>
              <div className="puces">
                {FORMES_MASQUE.map((forme) => (
                  <button
                    key={forme.nom}
                    onClick={() => {
                      memoriser();
                      changerPointsMasque(forme.points.map((pt) => ({ ...pt })));
                      setPointMasque(0);
                    }}
                  >
                    {forme.nom}
                  </button>
                ))}
              </div>
              <label>Points du polygone ({pointsEdites.length})</label>
              <div className="puces">
                {pointsEdites.map((_, i) => (
                  <button key={i} className={i === indexPoint ? "actif" : ""} onClick={() => setPointMasque(i)}>
                    Point {i + 1}
                  </button>
                ))}
                <button
                  onClick={() => {
                    memoriser();
                    const a = pointsEdites[pointsEdites.length - 1];
                    const b = pointsEdites[0];
                    changerPointsMasque([...pointsEdites, { x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2) }]);
                    setPointMasque(pointsEdites.length);
                  }}
                >
                  + Point
                </button>
              </div>
              {pointEdite ? (
                <>
                  <Curseur libelle={`Point ${indexPoint + 1}, gauche droite (% de la boîte)`} valeur={pointEdite.x} min={-20} max={120} pas={1} memoriser={memoriser} changer={(v) => changerPointsMasque(pointsEdites.map((pt, i) => (i === indexPoint ? { ...pt, x: v } : pt)))} />
                  <Curseur libelle={`Point ${indexPoint + 1}, haut bas (% de la boîte)`} valeur={pointEdite.y} min={-20} max={120} pas={1} memoriser={memoriser} changer={(v) => changerPointsMasque(pointsEdites.map((pt, i) => (i === indexPoint ? { ...pt, y: v } : pt)))} />
                </>
              ) : null}
              <div className="puces">
                <button className={!masque.inverser ? "actif" : ""} onClick={() => { memoriser(); changerMasque({ inverser: false }); }}>
                  Garder l'intérieur
                </button>
                <button className={masque.inverser ? "actif" : ""} onClick={() => { memoriser(); changerMasque({ inverser: true }); }}>
                  Inverser, creuser l'intérieur
                </button>
              </div>
              <Curseur libelle="Bord doux du masque" valeur={masque.douceur} min={0} max={60} pas={1} memoriser={memoriser} changer={(v) => changerMasque({ douceur: v })} />
              <p className="discret">
                Points en % de la boîte : 0 et 0 en haut à gauche, 100 et 100 en bas à droite.
                {element.type === "groupe" ? " La boîte est celle du groupe, tous les enfants sont découpés d'un bloc." : ""}
                {" "}Bord doux 0 : bord net.
              </p>
              <div className="puces">
                {pointsEdites.length > 3 ? (
                  <button
                    onClick={() => {
                      memoriser();
                      changerPointsMasque(pointsEdites.filter((_, i) => i !== indexPoint));
                      setPointMasque(0);
                    }}
                  >
                    Retirer ce point
                  </button>
                ) : null}
                {indexCleMasque >= 0 ? (
                  <button
                    onClick={() => {
                      memoriser();
                      changerMasque({ imagesCles: clesMasque.filter((_, i) => i !== indexCleMasque) });
                      setCleMasque(-1);
                    }}
                  >
                    Retirer cette image clé
                  </button>
                ) : null}
                <button
                  className="danger"
                  onClick={() => {
                    memoriser();
                    changerElement({ masqueLibre: undefined });
                    setCleMasque(-1);
                  }}
                >
                  Retirer le masque
                </button>
              </div>
            </>
          )}

          <label>Déformation</label>
          {element.type === "groupe" || element.type === "ligne" || element.type === "fleche" || element.type === "trace" || element.type === "particules" ? (
            <p className="discret">
              La déformation vaut pour un texte, un compteur, une image, un rectangle ou un cercle.
              {element.type === "groupe" ? " Pour ce groupe, déforme ses enfants ou déplace le groupe d'un bloc." : ""}
            </p>
          ) : !deformation ? (
            <>
              <div className="puces">
                <button
                  onClick={() => {
                    memoriser();
                    changerElement({ deformation: { ...DEFORMATION_DEFAUT, imagesCles: [] } });
                    setCleDeformation(-1);
                  }}
                >
                  Ajouter une déformation
                </button>
              </div>
              <p className="discret">
                Échelle non uniforme, inclinaison, perspective comme une porte qui tourne
                {element.type === "texte" || element.type === "compteur" ? ", et texte posé en arc" : ""}.
                L'IA peut l'animer avec des images clés.
              </p>
            </>
          ) : valeursDeformationEditees ? (
            <>
              <div className="puces">
                <button className={indexCleDeformation < 0 ? "actif" : ""} onClick={() => setCleDeformation(-1)}>
                  Valeurs de base
                </button>
                {clesDeformation.map((cle, i) => (
                  <button key={i} className={i === indexCleDeformation ? "actif" : ""} onClick={() => setCleDeformation(i)}>
                    {String(cle.t).replace(".", ",")} s
                  </button>
                ))}
                <button onClick={ajouterCleDeformation}>+ Image clé</button>
              </div>
              {indexCleDeformation >= 0 ? (
                <>
                  <Curseur libelle="Moment de cette image (s)" valeur={clesDeformation[indexCleDeformation].t} min={0} max={30} pas={0.1} memoriser={memoriser} changer={(v) => modifier((p) => { if (p.contenu.type !== "scene-libre") return; const cible = trouver(p.contenu.elements, element.id); if (cible?.deformation) cible.deformation.imagesCles[indexCleDeformation].t = Math.round(v * 10) / 10; })} />
                  <label>Vitesse pour arriver à cette image</label>
                  <div className="puces">
                    {COURBES_NOMS.map((courbe) => (
                      <button
                        key={courbe}
                        className={clesDeformation[indexCleDeformation].courbe === courbe ? "actif" : ""}
                        onClick={() => {
                          memoriser();
                          modifier((p) => { if (p.contenu.type !== "scene-libre") return; const cible = trouver(p.contenu.elements, element.id); if (cible?.deformation) cible.deformation.imagesCles[indexCleDeformation].courbe = courbe; });
                        }}
                      >
                        {NOMS_COURBES[courbe]}
                      </button>
                    ))}
                  </div>
                </>
              ) : clesDeformation.length ? (
                <p className="discret">
                  Cette déformation est animée par {clesDeformation.length} image(s) clé(s) : les
                  valeurs de base ne s'affichent pas, règle les images aux moments ci-dessus.
                </p>
              ) : null}
              <Curseur libelle="Échelle horizontale" valeur={valeursDeformationEditees.echelleX} min={0.2} max={2.5} pas={0.05} memoriser={memoriser} changer={(v) => changerDeformation({ echelleX: v })} />
              <Curseur libelle="Échelle verticale" valeur={valeursDeformationEditees.echelleY} min={0.2} max={2.5} pas={0.05} memoriser={memoriser} changer={(v) => changerDeformation({ echelleY: v })} />
              <Curseur libelle="Inclinaison, haut penché (°)" valeur={valeursDeformationEditees.inclinaisonX} min={-45} max={45} pas={1} memoriser={memoriser} changer={(v) => changerDeformation({ inclinaisonX: v })} />
              <Curseur libelle="Inclinaison, côté penché (°)" valeur={valeursDeformationEditees.inclinaisonY} min={-45} max={45} pas={1} memoriser={memoriser} changer={(v) => changerDeformation({ inclinaisonY: v })} />
              <Curseur libelle="Perspective, bascule haut bas (°)" valeur={valeursDeformationEditees.rotationX} min={-70} max={70} pas={1} memoriser={memoriser} changer={(v) => changerDeformation({ rotationX: v })} />
              <Curseur libelle="Perspective, porte qui tourne (°)" valeur={valeursDeformationEditees.rotationY} min={-70} max={70} pas={1} memoriser={memoriser} changer={(v) => changerDeformation({ rotationY: v })} />
              <Curseur libelle="Distance de l'œil, perspective" valeur={deformation.perspective} min={300} max={2000} pas={50} memoriser={memoriser} changer={(v) => modifier((p) => { if (p.contenu.type !== "scene-libre") return; const cible = trouver(p.contenu.elements, element.id); if (cible?.deformation) cible.deformation.perspective = v; })} />
              {element.type === "texte" || element.type === "compteur" ? (
                <Curseur libelle="Courbure, texte en arc" valeur={valeursDeformationEditees.courbure} min={-100} max={100} pas={1} memoriser={memoriser} changer={(v) => changerDeformation({ courbure: v })} />
              ) : null}
              <p className="discret">
                Perspective : plus la distance de l'œil est petite, plus l'effet est fort.
                {element.type === "texte" || element.type === "compteur"
                  ? " Courbure positive : milieu relevé, bords plus bas."
                  : " La courbure en arc vaut pour un texte ou un compteur."}
              </p>
              <div className="puces">
                {indexCleDeformation >= 0 ? (
                  <button
                    onClick={() => {
                      memoriser();
                      modifier((p) => { if (p.contenu.type !== "scene-libre") return; const cible = trouver(p.contenu.elements, element.id); if (cible?.deformation) cible.deformation.imagesCles.splice(indexCleDeformation, 1); });
                      setCleDeformation(-1);
                    }}
                  >
                    Retirer cette image clé
                  </button>
                ) : null}
                <button
                  className="danger"
                  onClick={() => {
                    memoriser();
                    changerElement({ deformation: undefined });
                    setCleDeformation(-1);
                  }}
                >
                  Retirer la déformation
                </button>
              </div>
            </>
          ) : null}

          <label>Étalonnage de cet élément</label>
          {!element.etalonnage ? (
            <>
              <div className="puces">
                <button onClick={() => { memoriser(); changerElement({ etalonnage: { ...ETALONNAGE_DEFAUT, imagesCles: [] } }); }}>
                  Ajouter un étalonnage
                </button>
              </div>
              <p className="discret">
                Contraste, saturation, température, teinte et niveaux sur cet élément seul
                {element.type === "groupe" ? ", transmis à ses enfants sans réglage propre" : ""}.
                Le grain et le vignettage se règlent au niveau de la scène.
              </p>
            </>
          ) : element.etalonnage.imagesCles.length ? (
            <>
              <p className="discret">
                Cet étalonnage est animé par {element.etalonnage.imagesCles.length} image(s) clé(s)
                posée(s) par l'IA : les valeurs de base ne s'affichent pas.
              </p>
              <div className="puces">
                <button className="danger" onClick={() => { memoriser(); changerElement({ etalonnage: undefined }); }}>
                  Retirer l'étalonnage
                </button>
              </div>
            </>
          ) : (
            <>
              <Curseur libelle="Contraste" valeur={element.etalonnage.contraste} min={0} max={2} pas={0.05} memoriser={memoriser} changer={(v) => changerEtalonnageElement({ contraste: v })} />
              <Curseur libelle="Saturation" valeur={element.etalonnage.saturation} min={0} max={3} pas={0.05} memoriser={memoriser} changer={(v) => changerEtalonnageElement({ saturation: v })} />
              <Curseur libelle="Température, froid vers chaud" valeur={element.etalonnage.temperature} min={-1} max={1} pas={0.05} memoriser={memoriser} changer={(v) => changerEtalonnageElement({ temperature: v })} />
              <Curseur libelle="Teinte (°)" valeur={element.etalonnage.teinte} min={-180} max={180} pas={1} memoriser={memoriser} changer={(v) => changerEtalonnageElement({ teinte: v })} />
              <Curseur libelle="Niveau noir" valeur={element.etalonnage.niveauNoir} min={0} max={0.9} pas={0.01} memoriser={memoriser} changer={(v) => changerEtalonnageElement({ niveauNoir: v })} />
              <Curseur libelle="Niveau blanc" valeur={element.etalonnage.niveauBlanc} min={0.1} max={1} pas={0.01} memoriser={memoriser} changer={(v) => changerEtalonnageElement({ niveauBlanc: v })} />
              <div className="puces">
                <button className="danger" onClick={() => { memoriser(); changerElement({ etalonnage: undefined }); }}>
                  Retirer l'étalonnage
                </button>
              </div>
            </>
          )}

          <label>Flou de mouvement de cet élément</label>
          {!element.flouMouvement ? (
            <>
              <div className="puces">
                <button onClick={() => { memoriser(); changerElement({ flouMouvement: { ...FLOU_DEFAUT, imagesCles: [] } }); }}>
                  Ajouter un flou de mouvement
                </button>
              </div>
              <p className="discret">
                Traînée dans le sens du mouvement quand cet élément va vite
                {element.type === "groupe" ? ", transmis à ses enfants sans réglage propre" : ""}.
                Sans réglage propre, celui de la scène s'applique.
              </p>
            </>
          ) : element.flouMouvement.imagesCles.length ? (
            <>
              <p className="discret">
                Ce flou est animé par {element.flouMouvement.imagesCles.length} image(s) clé(s) posée(s)
                par l'IA : les valeurs de base ne s'affichent pas.
              </p>
              <div className="puces">
                <button className="danger" onClick={() => { memoriser(); changerElement({ flouMouvement: undefined }); }}>
                  Retirer le flou
                </button>
              </div>
            </>
          ) : (
            <>
              <Curseur libelle="Force du flou" valeur={element.flouMouvement.intensite} min={0} max={2} pas={0.05} memoriser={memoriser} changer={(v) => changerElement({ flouMouvement: { ...element.flouMouvement!, intensite: v } })} />
              <Curseur libelle="Vitesse minimum pour flouter" valeur={element.flouMouvement.seuil} min={0} max={120} pas={1} memoriser={memoriser} changer={(v) => changerElement({ flouMouvement: { ...element.flouMouvement!, seuil: v } })} />
              <Curseur libelle="Longueur maximum du flou" valeur={element.flouMouvement.maxFlou} min={0} max={80} pas={1} memoriser={memoriser} changer={(v) => changerElement({ flouMouvement: { ...element.flouMouvement!, maxFlou: v } })} />
              <div className="puces">
                <button className="danger" onClick={() => { memoriser(); changerElement({ flouMouvement: undefined }); }}>
                  Retirer le flou
                </button>
              </div>
            </>
          )}


          <label>Ressorts et physique</label>
          <p className="discret">
            L'élément arrive en ressort jusqu'à sa place, ou tombe et rebondit
            sur son sol. Règle les valeurs, puis joue l'aperçu pour voir le résultat.
          </p>
          {!element.physique ? (
            element.suivi ? (
              <p className="discret">
                Cet élément suit un point de vidéo : retire le suivi pour poser une physique.
              </p>
            ) : (
              <div className="puces">
                <button onClick={() => { memoriser(); changerElement({ physique: { ...PHYSIQUE_RESSORT_DEFAUT } }); }}>
                  Arrivée en ressort
                </button>
                <button onClick={() => { memoriser(); changerElement({ physique: { ...PHYSIQUE_CHUTE_DEFAUT } }); }}>
                  Chute et rebonds
                </button>
              </div>
            )
          ) : (
            <>
              <div className="puces">
                <button
                  className={element.physique.mode === "ressort" ? "actif" : ""}
                  onClick={() => { memoriser(); changerElement({ physique: { ...PHYSIQUE_RESSORT_DEFAUT, debut: element.physique!.debut } }); }}
                >
                  Ressort
                </button>
                <button
                  className={element.physique.mode === "chute" ? "actif" : ""}
                  onClick={() => { memoriser(); changerElement({ physique: { ...PHYSIQUE_CHUTE_DEFAUT, debut: element.physique!.debut } }); }}
                >
                  Chute
                </button>
              </div>
              <Curseur libelle="Délai avant le départ (s)" valeur={element.physique.debut} min={0} max={10} pas={0.1} memoriser={memoriser} changer={(v) => changerPhysique({ debut: Math.round(v * 10) / 10 })} />
              {element.physique.mode === "ressort" ? (
                <>
                  <Curseur libelle="Départ, gauche droite (%)" valeur={element.physique.departX} min={-100} max={100} pas={1} memoriser={memoriser} changer={(v) => changerPhysique({ departX: v })} />
                  <Curseur libelle="Départ, haut bas (%)" valeur={element.physique.departY} min={-100} max={100} pas={1} memoriser={memoriser} changer={(v) => changerPhysique({ departY: v })} />
                  <Curseur libelle="Raideur du ressort" valeur={element.physique.raideur} min={20} max={400} pas={5} memoriser={memoriser} changer={(v) => changerPhysique({ raideur: v })} />
                  <Curseur libelle="Amortissement, petit rebondit" valeur={element.physique.amortissement} min={0.05} max={1.5} pas={0.01} memoriser={memoriser} changer={(v) => changerPhysique({ amortissement: Math.round(v * 100) / 100 })} />
                  <Curseur libelle="Masse, lourd arrive lentement" valeur={element.physique.masse} min={0.2} max={5} pas={0.1} memoriser={memoriser} changer={(v) => changerPhysique({ masse: Math.round(v * 10) / 10 })} />
                  <Curseur libelle="Taille au départ" valeur={element.physique.echelleDepart} min={0.2} max={2} pas={0.05} memoriser={memoriser} changer={(v) => changerPhysique({ echelleDepart: Math.round(v * 100) / 100 })} />
                  <Curseur libelle="Rotation au départ (°)" valeur={element.physique.rotationDepart} min={-45} max={45} pas={1} memoriser={memoriser} changer={(v) => changerPhysique({ rotationDepart: v })} />
                </>
              ) : (
                <>
                  <Curseur libelle="Hauteur de la chute (%)" valeur={element.physique.hauteur} min={0} max={100} pas={1} memoriser={memoriser} changer={(v) => changerPhysique({ hauteur: v })} />
                  <Curseur libelle="Départ, gauche droite (%)" valeur={element.physique.departX} min={-80} max={80} pas={1} memoriser={memoriser} changer={(v) => changerPhysique({ departX: v })} />
                  <Curseur libelle="Sol, point de pose (%)" valeur={element.physique.sol} min={-40} max={40} pas={1} memoriser={memoriser} changer={(v) => changerPhysique({ sol: v })} />
                  <Curseur libelle="Gravité" valeur={element.physique.gravite} min={60} max={500} pas={10} memoriser={memoriser} changer={(v) => changerPhysique({ gravite: v })} />
                  <Curseur libelle="Rebond à chaque impact" valeur={element.physique.rebond} min={0} max={0.95} pas={0.01} memoriser={memoriser} changer={(v) => changerPhysique({ rebond: Math.round(v * 100) / 100 })} />
                  <Curseur libelle="Vitesse de côté au départ" valeur={element.physique.vitesseX} min={-80} max={80} pas={1} memoriser={memoriser} changer={(v) => changerPhysique({ vitesseX: v })} />
                  <Curseur libelle="Frottement au sol" valeur={element.physique.frottement} min={0} max={1} pas={0.05} memoriser={memoriser} changer={(v) => changerPhysique({ frottement: Math.round(v * 100) / 100 })} />
                  <Curseur libelle="Écrasement à l'impact" valeur={element.physique.ecrasement} min={0} max={0.6} pas={0.01} memoriser={memoriser} changer={(v) => changerPhysique({ ecrasement: Math.round(v * 100) / 100 })} />
                </>
              )}
              <div className="puces">
                <button className="danger" onClick={() => { memoriser(); changerElement({ physique: undefined }); }}>
                  Retirer la physique
                </button>
              </div>
            </>
          )}

          <SuiviMouvement
            key={element.id}
            contenu={c}
            element={element}
            format={format}
            dureePlan={dureePlan}
            memoriser={memoriser}
            modifier={modifier}
          />

          <Rotoscopie
            key={`roto-${element.id}`}
            contenu={c}
            element={element}
            dureePlan={dureePlan}
            memoriser={memoriser}
            modifier={modifier}
            choisirElement={(id) => setChoisi(id)}
          />

          <AudioPiloteSection
            key={`audio-${element.id}`}
            contenu={c}
            element={element}
            dureePlan={dureePlan}
            debutPlan={debutPlan}
            sons={sons}
            memoriser={memoriser}
            modifier={modifier}
          />

          <label>Expressions simples</label>
          <p className="discret">
            Des règles sûres qui lient cet élément aux autres ou au plan, sans code.
            L'IA peut en poser de plus fines, ici on règle l'essentiel.
          </p>
          {expressions.map((ex, index) => (
            <div key={index}>
              <p className="discret">
                <strong>{NOMS_REGLES[ex.regle]}</strong>
                {"propriete" in ex ? `, ${NOMS_PROPRIETES[ex.propriete].toLowerCase()}` : ""}
              </p>
              {"cible" in ex ? (
                <div className="puces">
                  {(ex.regle === "decalage-cles" ? ciblesAvecCles : ciblesPossibles).map((e) => (
                    <button
                      key={e.id}
                      className={ex.cible === e.id ? "actif" : ""}
                      onClick={() => { memoriser(); changerExpression(index, { cible: e.id }); }}
                    >
                      {libelle(e)}
                    </button>
                  ))}
                </div>
              ) : null}
              {ex.regle === "suivre" ? (
                <>
                  <Curseur libelle="Retard (s)" valeur={ex.retard} min={0} max={5} pas={0.05} memoriser={memoriser} changer={(v) => changerExpression(index, { retard: Math.round(v * 20) / 20 })} />
                  <Curseur libelle="Amorti, douceur du suivi (s)" valeur={ex.amorti} min={0} max={2} pas={0.05} memoriser={memoriser} changer={(v) => changerExpression(index, { amorti: Math.round(v * 20) / 20 })} />
                  <Curseur libelle="Force du suivi" valeur={ex.force} min={0} max={1} pas={0.05} memoriser={memoriser} changer={(v) => changerExpression(index, { force: v })} />
                  <Curseur libelle="Décalage gauche droite (%)" valeur={ex.decalageX} min={-50} max={50} pas={1} memoriser={memoriser} changer={(v) => changerExpression(index, { decalageX: v })} />
                  <Curseur libelle="Décalage haut bas (%)" valeur={ex.decalageY} min={-50} max={50} pas={1} memoriser={memoriser} changer={(v) => changerExpression(index, { decalageY: v })} />
                </>
              ) : null}
              {ex.regle === "regarder" ? (
                <>
                  <Curseur libelle="Correction d'angle (°)" valeur={ex.decalageAngle} min={-180} max={180} pas={1} memoriser={memoriser} changer={(v) => changerExpression(index, { decalageAngle: v })} />
                  <Curseur libelle="Force du regard" valeur={ex.force} min={0} max={1} pas={0.05} memoriser={memoriser} changer={(v) => changerExpression(index, { force: v })} />
                </>
              ) : null}
              {ex.regle === "osciller" ? (
                <>
                  <div className="puces">
                    {(["x", "y", "rotation", "echelle", "opacite"] as const)
                      .filter((propriete) => propriete === ex.propriete
                        || !expressions.some((autre) => autre.regle === "osciller" && autre.propriete === propriete))
                      .map((propriete) => (
                        <button
                          key={propriete}
                          className={ex.propriete === propriete ? "actif" : ""}
                          onClick={() => {
                            memoriser();
                            const amplitudes = { x: 3, y: 3, rotation: 5, echelle: 0.12, opacite: 0.2 };
                            changerExpression(index, { propriete, amplitude: amplitudes[propriete] });
                          }}
                        >
                          {NOMS_PROPRIETES[propriete]}
                        </button>
                      ))}
                  </div>
                  <Curseur libelle="Amplitude" valeur={ex.amplitude} min={0} max={ex.propriete === "rotation" ? 60 : ex.propriete === "x" || ex.propriete === "y" ? 50 : 1} pas={ex.propriete === "echelle" || ex.propriete === "opacite" ? 0.01 : 0.5} memoriser={memoriser} changer={(v) => changerExpression(index, { amplitude: v })} />
                  <Curseur libelle="Période d'un aller-retour (s)" valeur={ex.periode} min={0.2} max={10} pas={0.1} memoriser={memoriser} changer={(v) => changerExpression(index, { periode: Math.round(v * 10) / 10 })} />
                  <Curseur libelle="Phase, décalage du départ" valeur={ex.phase} min={0} max={1} pas={0.05} memoriser={memoriser} changer={(v) => changerExpression(index, { phase: v })} />
                </>
              ) : null}
              {ex.regle === "boucle" ? (
                <>
                  <div className="puces">
                    <button className={ex.mode === "boucle" ? "actif" : ""} onClick={() => { memoriser(); changerExpression(index, { mode: "boucle" }); }}>
                      Recommence
                    </button>
                    <button className={ex.mode === "aller-retour" ? "actif" : ""} onClick={() => { memoriser(); changerExpression(index, { mode: "aller-retour" }); }}>
                      Aller-retour
                    </button>
                  </div>
                  <Curseur libelle="Période (s)" valeur={ex.periode} min={0.2} max={10} pas={0.1} memoriser={memoriser} changer={(v) => changerExpression(index, { periode: Math.round(v * 10) / 10 })} />
                  <Curseur libelle="Début (s)" valeur={ex.debut} min={0} max={20} pas={0.1} memoriser={memoriser} changer={(v) => changerExpression(index, { debut: Math.round(v * 10) / 10 })} />
                </>
              ) : null}
              {ex.regle === "progression" ? (
                <>
                  <div className="puces">
                    {(["opacite", "echelle", "rotation", "x", "y"] as const)
                      .filter((propriete) => propriete === ex.propriete
                        || !expressions.some((autre) => autre.regle === "progression" && autre.propriete === propriete))
                      .map((propriete) => (
                        <button
                          key={propriete}
                          className={ex.propriete === propriete ? "actif" : ""}
                          onClick={() => {
                            memoriser();
                            const valeurs = {
                              opacite: [0, 1], echelle: [0.8, 1.1], rotation: [0, 20],
                              x: [-10, 10], y: [-10, 10],
                            } as const;
                            changerExpression(index, {
                              propriete, de: valeurs[propriete][0], a: valeurs[propriete][1],
                            });
                          }}
                        >
                          {NOMS_PROPRIETES[propriete]}
                        </button>
                      ))}
                  </div>
                  <Curseur libelle="Valeur au début du plan" valeur={ex.de} min={ex.propriete === "opacite" ? 0 : ex.propriete === "echelle" ? 0 : ex.propriete === "rotation" ? -180 : -100} max={ex.propriete === "opacite" ? 1 : ex.propriete === "echelle" ? 4 : ex.propriete === "rotation" ? 180 : 100} pas={0.05} memoriser={memoriser} changer={(v) => changerExpression(index, { de: v })} />
                  <Curseur libelle="Valeur à la fin" valeur={ex.a} min={ex.propriete === "opacite" ? 0 : ex.propriete === "echelle" ? 0 : ex.propriete === "rotation" ? -180 : -100} max={ex.propriete === "opacite" ? 1 : ex.propriete === "echelle" ? 4 : ex.propriete === "rotation" ? 180 : 100} pas={0.05} memoriser={memoriser} changer={(v) => changerExpression(index, { a: v })} />
                  <Curseur libelle="Début (s)" valeur={ex.debut} min={0} max={20} pas={0.1} memoriser={memoriser} changer={(v) => changerExpression(index, { debut: Math.round(v * 10) / 10 })} />
                  {ex.duree !== undefined ? (
                    <Curseur libelle="Durée de la progression (s)" valeur={ex.duree} min={0.2} max={20} pas={0.1} memoriser={memoriser} changer={(v) => changerExpression(index, { duree: Math.round(v * 10) / 10 })} />
                  ) : (
                    <p className="discret">Sans durée propre : jusqu'à la fin du plan.</p>
                  )}
                </>
              ) : null}
              {ex.regle === "compteur-progression" ? (
                <>
                  <Curseur libelle="Début (s)" valeur={ex.debut} min={0} max={20} pas={0.1} memoriser={memoriser} changer={(v) => changerExpression(index, { debut: Math.round(v * 10) / 10 })} />
                  {ex.duree !== undefined ? (
                    <Curseur libelle="Durée (s)" valeur={ex.duree} min={0.2} max={20} pas={0.1} memoriser={memoriser} changer={(v) => changerExpression(index, { duree: Math.round(v * 10) / 10 })} />
                  ) : (
                    <p className="discret">Le compteur monte jusqu'à la fin du plan, avec ses valeurs de départ et d'arrivée.</p>
                  )}
                </>
              ) : null}
              {ex.regle === "decalage-cles" ? (
                <>
                  <Curseur libelle="Décalage (s), positif en retard" valeur={ex.decalage} min={-2} max={2} pas={0.05} memoriser={memoriser} changer={(v) => changerExpression(index, { decalage: Math.round(v * 20) / 20 })} />
                  <Curseur libelle="Force de la copie" valeur={ex.force} min={0} max={1} pas={0.05} memoriser={memoriser} changer={(v) => changerExpression(index, { force: v })} />
                </>
              ) : null}
              <div className="puces">
                <button className="danger" onClick={() => retirerExpression(index)}>
                  Retirer cette règle
                </button>
              </div>
            </div>
          ))}
          <div className="puces">
            {!aRegle("suivre") && ciblesPossibles.length ? (
              <button onClick={() => ajouterExpression({
                regle: "suivre", cible: ciblesPossibles[0].id, retard: 0.3,
                amorti: 0.4, force: 1, decalageX: 0, decalageY: 0,
              })}>
                + Suivre avec retard
              </button>
            ) : null}
            {!aRegle("regarder") && ciblesPossibles.length ? (
              <button onClick={() => ajouterExpression({
                regle: "regarder", cible: ciblesPossibles[0].id, decalageAngle: 0, force: 1,
              })}>
                + Regarder vers
              </button>
            ) : null}
            {!expressions.some((ex) => ex.regle === "osciller" && ex.propriete === "y") ? (
              <button onClick={() => ajouterExpression({
                regle: "osciller", propriete: "y", amplitude: 3, periode: 2,
                phase: 0, debut: 0, forme: "sinus",
              })}>
                + Osciller
              </button>
            ) : null}
            {!aRegle("boucle") && element.imagesCles.length ? (
              <button onClick={() => ajouterExpression({
                regle: "boucle", periode: 2, mode: "aller-retour", debut: 0,
              })}>
                + Boucler ses clés
              </button>
            ) : null}
            {!expressions.some((ex) => ex.regle === "progression" && ex.propriete === "opacite") ? (
              <button onClick={() => ajouterExpression({
                regle: "progression", propriete: "opacite", de: 0, a: 1,
                debut: 0, courbe: "lineaire",
              })}>
                + Opacité selon le plan
              </button>
            ) : null}
            {!aRegle("decalage-cles") && ciblesAvecCles.length ? (
              <button onClick={() => ajouterExpression({
                regle: "decalage-cles", cible: ciblesAvecCles[0].id, decalage: 0.2, force: 1,
              })}>
                + Copier des clés décalées
              </button>
            ) : null}
            {!aRegle("compteur-progression") && element.type === "compteur" && element.compteur ? (
              <button onClick={() => ajouterExpression({
                regle: "compteur-progression", debut: 0, courbe: "lineaire",
              })}>
                + Compteur selon le plan
              </button>
            ) : null}
          </div>

          <label>Suit un autre élément (parent)</label>
          <div className="puces">
            <button
              className={!element.parent ? "actif" : ""}
              onClick={() => {
                memoriser();
                changerElement({ parent: undefined });
              }}
            >
              Aucun
            </button>
            {parentsPossibles.map((e) => (
              <button
                key={e.id}
                className={element.parent === e.id ? "actif" : ""}
                onClick={() => {
                  memoriser();
                  changerElement({ parent: e.id, suivi: undefined });
                }}
              >
                {libelle(e)}
              </button>
            ))}
          </div>
          <p className="discret">
            Changer de parent garde les chiffres de position : ils deviennent un décalage depuis le nouveau
            parent, l'élément peut donc sauter. Règle ensuite les décalages.
          </p>

          <div className="puces">
            <button onClick={grouper}>Mettre dans un groupe</button>
            {dansGroupe && entree.groupeParent!.enfants.length > 1 ? (
              <button onClick={sortirDuGroupe}>Sortir du groupe</button>
            ) : null}
          </div>

          <p className="discret">
            {element.imagesCles.length
              ? `Cet élément a ${element.imagesCles.length} image(s) clé(s) posée(s) par l'IA : tes réglages déplacent sa base, le mouvement suit.`
              : "Cet élément ne bouge pas encore : demande à l'IA de l'animer, ou déplace-le ici."}
          </p>
          {entrees.length > 1 ? (
            <button className="danger" onClick={retirer}>
              {element.type === "groupe" ? "Retirer le groupe, garder ses enfants" : "Retirer cet élément"}
            </button>
          ) : null}
        </>
      ) : null}
    </>
  );
};
