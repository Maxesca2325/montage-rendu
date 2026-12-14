import { useState } from "react";
import { COURBES_NOMS, EFFETS_PARTICULES, FONDS_3D, type ContenuSceneLibre, type EffetParticules, type ElementLibre, type Fond3D, type ImageCleCamera, type Particules, type Plan } from "../../src/projet";
import { reglagesParticules } from "../../src/sceneLibreLogique";
import { Curseur } from "./Effets";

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

const NOMS_TYPES: Record<ElementLibre["type"], string> = {
  texte: "Texte",
  rectangle: "Rectangle",
  cercle: "Cercle",
  ligne: "Ligne",
  fleche: "Flèche",
  image: "Image",
  trace: "Tracé",
  compteur: "Compteur",
  groupe: "Groupe",
  particules: "Particules",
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
  points: [],
  texteMode: "aucun",
  texteDebut: 0,
  textePas: 0.06,
  ordre,
  profondeur: 0,
  imagesCles: [],
  enfants: [],
});

const NOMS_COURBES: Record<ImageCleCamera["courbe"], string> = {
  entree: "Entrée douce",
  sortie: "Sortie douce",
  standard: "Standard",
  lineaire: "Régulière",
};

export const ReglagesSceneLibre: React.FC<{
  contenu: ContenuSceneLibre;
  memoriser: () => void;
  modifier: (f: (p: Plan) => void) => void;
}> = ({ contenu: c, memoriser, modifier }) => {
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

  // Réglages de l'émetteur choisi, valeurs du préréglage comprises.
  const changerParticules = (patch: Partial<Particules>) => {
    if (!element) return;
    modifier((p) => {
      if (p.contenu.type !== "scene-libre") return;
      const cible = trouver(p.contenu.elements, element.id);
      if (cible) cible.particules = { effet: "poussiere", graine: 1, debut: 0, ...cible.particules, ...patch };
    });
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
        enfants: [enfant],
      };
      // Ceux qui suivaient l'élément suivent maintenant le groupe.
      for (const e of niveau) if (e.parent === cible.id) e.parent = groupeId;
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
      sorti.ordre = groupe.ordre;
      for (const e of groupe.enfants) if (e.parent === sorti.id) e.parent = undefined;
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
      if (cible.type === "groupe") {
        const remontes = cible.enfants.map((enfant) => ({
          ...enfant,
          x: enfant.x + cible.x,
          y: enfant.y + cible.y,
          x2: enfant.x2 !== undefined ? enfant.x2 + cible.x : undefined,
          y2: enfant.y2 !== undefined ? enfant.y2 + cible.y : undefined,
          points: enfant.points.map((pt) => ({ x: pt.x + cible.x, y: pt.y + cible.y })),
          parent: enfant.parent === cible.id ? cible.parent : enfant.parent,
        }));
        niveau.splice(index, 1, ...remontes);
      } else {
        niveau.splice(index, 1);
      }
    });
    setChoisi(null);
  };

  // Parents possibles : même niveau, pas soi-même, pas un élément qui suit
  // déjà l'élément choisi (sinon cycle).
  const parentsPossibles = entree
    ? entree.niveau.filter((e) => {
        if (e.id === element?.id) return false;
        let courant: ElementLibre | undefined = e;
        const vus = new Set<string>();
        while (courant?.parent && !vus.has(courant.id)) {
          if (courant.parent === element?.id) return false;
          vus.add(courant.id);
          courant = entree.niveau.find((n) => n.id === courant?.parent);
        }
        return true;
      })
    : [];

  const libelle = (e: ElementLibre) =>
    `${NOMS_TYPES[e.type]}${e.texte ? ` : ${e.texte.slice(0, 18)}` : ""}`;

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

      <label>Éléments de la scène ({entrees.length})</label>
      <div className="puces">
        {entrees.map(({ element: e, profondeur }) => (
          <button key={e.id} className={element?.id === e.id ? "actif" : ""} onClick={() => setChoisi(e.id)}>
            {"› ".repeat(profondeur)}
            {libelle(e)}
            {e.type === "groupe" ? ` (${e.enfants.length})` : ""}
            {e.parent ? " · suit" : ""}
          </button>
        ))}
        <button onClick={ajouterTexte}>+ Texte</button>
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

          {element.type === "texte" || element.type === "compteur" || element.type === "groupe" ? (
            <>
              <label>
                {element.type === "compteur" ? "Légende du compteur" : element.type === "groupe" ? "Nom du groupe" : "Texte"}
              </label>
              <input
                value={element.texte}
                maxLength={300}
                onFocus={memoriser}
                onChange={(e) => changerElement({ texte: e.target.value })}
                placeholder="Ton texte"
              />
              {element.type !== "groupe" ? (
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
                  changerElement({ parent: e.id });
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
