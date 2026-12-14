import { useState } from "react";
import { FONDS_3D, type ContenuSceneLibre, type ElementLibre, type Fond3D, type Plan } from "../../src/projet";
import { Curseur } from "./Effets";

// Étape 18 : retouche d'une scène libre dans l'éditeur. Liste des éléments,
// toucher un élément, régler texte, couleur, position et taille. Les images
// clés posées par l'IA restent intactes : on déplace la base, le mouvement
// suit. Simple d'abord, pas un After Effects dans le navigateur.

const NOMS_TYPES: Record<ElementLibre["type"], string> = {
  texte: "Texte",
  rectangle: "Rectangle",
  cercle: "Cercle",
  ligne: "Ligne",
  fleche: "Flèche",
  image: "Image",
  trace: "Tracé",
  compteur: "Compteur",
};

const NOMS_FONDS: Record<Fond3D, string> = {
  sombre: "Fond sombre",
  clair: "Fond clair",
  accent: "Fond accent",
};

export const ReglagesSceneLibre: React.FC<{
  contenu: ContenuSceneLibre;
  memoriser: () => void;
  modifier: (f: (p: Plan) => void) => void;
}> = ({ contenu: c, memoriser, modifier }) => {
  const [choisi, setChoisi] = useState<string | null>(c.elements[0]?.id ?? null);
  const element = c.elements.find((e) => e.id === choisi) ?? c.elements[0];

  const changerElement = (patch: Partial<ElementLibre>) => {
    if (!element) return;
    modifier((p) => {
      if (p.contenu.type !== "scene-libre") return;
      const cible = p.contenu.elements.find((e) => e.id === element.id);
      if (cible) Object.assign(cible, patch);
    });
  };

  const ajouterTexte = () => {
    memoriser();
    const nouvelId = `texte-${Math.random().toString(36).slice(2, 8)}`;
    modifier((p) => {
      if (p.contenu.type !== "scene-libre") return;
      p.contenu.elements.push({
        id: nouvelId,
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
        ordre: Math.max(0, ...p.contenu.elements.map((e) => e.ordre)) + 1,
        imagesCles: [],
      });
    });
    setChoisi(nouvelId);
  };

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

      <label>Éléments de la scène ({c.elements.length})</label>
      <div className="puces">
        {c.elements.map((e) => (
          <button key={e.id} className={element?.id === e.id ? "actif" : ""} onClick={() => setChoisi(e.id)}>
            {NOMS_TYPES[e.type]}
            {e.texte ? ` : ${e.texte.slice(0, 18)}` : ""}
          </button>
        ))}
        <button onClick={ajouterTexte}>+ Texte</button>
      </div>

      {element ? (
        <>
          {element.type === "texte" || element.type === "compteur" ? (
            <>
              <label>{element.type === "compteur" ? "Légende du compteur" : "Texte"}</label>
              <input
                value={element.texte}
                maxLength={300}
                onFocus={memoriser}
                onChange={(e) => changerElement({ texte: e.target.value })}
                placeholder="Ton texte"
              />
              <Curseur
                libelle="Taille des lettres"
                valeur={element.tailleTexte}
                min={20}
                max={200}
                pas={2}
                memoriser={memoriser}
                changer={(v) => changerElement({ tailleTexte: v })}
              />
            </>
          ) : null}
          <label className="choix-couleur">
            Couleur
            <input
              type="color"
              value={element.couleur}
              onFocus={memoriser}
              onChange={(e) => changerElement({ couleur: e.target.value })}
            />
          </label>
          <Curseur libelle="Position horizontale (%)" valeur={element.x} min={0} max={100} pas={1} memoriser={memoriser} changer={(v) => changerElement({ x: v })} />
          <Curseur libelle="Position verticale (%)" valeur={element.y} min={0} max={100} pas={1} memoriser={memoriser} changer={(v) => changerElement({ y: v })} />
          {element.type !== "ligne" && element.type !== "fleche" && element.type !== "trace" ? (
            <>
              <Curseur libelle="Largeur (%)" valeur={element.largeur} min={2} max={120} pas={1} memoriser={memoriser} changer={(v) => changerElement({ largeur: v })} />
              <Curseur libelle="Hauteur (%)" valeur={element.hauteur} min={2} max={120} pas={1} memoriser={memoriser} changer={(v) => changerElement({ hauteur: v })} />
            </>
          ) : (
            <Curseur libelle="Épaisseur du trait" valeur={element.epaisseur} min={2} max={40} pas={1} memoriser={memoriser} changer={(v) => changerElement({ epaisseur: v })} />
          )}
          <Curseur libelle="Ordre d'empilement" valeur={element.ordre} min={-10} max={20} pas={1} memoriser={memoriser} changer={(v) => changerElement({ ordre: Math.round(v) })} />
          <p className="discret">
            {element.imagesCles.length
              ? `Cet élément a ${element.imagesCles.length} image(s) clé(s) posée(s) par l'IA : tes réglages déplacent sa base, le mouvement suit.`
              : "Cet élément ne bouge pas encore : demande à l'IA de l'animer, ou déplace-le ici."}
          </p>
          {c.elements.length > 1 ? (
            <button
              className="danger"
              onClick={() => {
                memoriser();
                modifier((p) => {
                  if (p.contenu.type !== "scene-libre") return;
                  p.contenu.elements = p.contenu.elements.filter((e) => e.id !== element.id);
                });
                setChoisi(null);
              }}
            >
              Retirer cet élément
            </button>
          ) : null}
        </>
      ) : null}
    </>
  );
};
