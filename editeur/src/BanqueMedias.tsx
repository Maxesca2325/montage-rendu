import { useEffect, useRef, useState } from "react";
import { chercherMedias, type MediaBanque } from "../../src/banqueMedias";
import { Icone } from "./Icone";
import "./banque-medias.css";

// Banque d'images et de vidéos libres (Openverse, Wikimedia Commons,
// Internet Archive, licences CC0 et domaine public, sans compte ni clé) :
// chercher par mot, voir l'aperçu, ajouter comme plan dans le montage.
// Voir src/banqueMedias.ts.

export const BanqueMedias: React.FC<{
  ajouter: (media: MediaBanque, duree: number) => void;
}> = ({ ajouter }) => {
  const [type, setType] = useState<"image" | "video">("image");
  const [mot, setMot] = useState("");
  const [medias, setMedias] = useState<MediaBanque[]>([]);
  const [etat, setEtat] = useState<"pret" | "cherche" | "erreur">("pret");
  const [erreur, setErreur] = useState("");
  const [duree, setDuree] = useState(4);
  const requeteEnCours = useRef(0);

  const chercher = async (mots: string, typeCherche: "image" | "video") => {
    const numero = ++requeteEnCours.current;
    setEtat("cherche");
    setErreur("");
    try {
      const trouves = await chercherMedias(mots, typeCherche, 12);
      if (numero !== requeteEnCours.current) return;
      setMedias(trouves);
      setEtat("pret");
    } catch (e) {
      if (numero !== requeteEnCours.current) return;
      setMedias([]);
      setErreur(e instanceof Error ? e.message : "La recherche n'a pas marché. Réessaie.");
      setEtat("erreur");
    }
  };

  // Au premier affichage : des images d'archive, pour montrer la banque.
  useEffect(() => {
    void chercher("trenches 1916", "image");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const lancerRecherche = () => {
    const mots = mot.trim();
    if (!mots) return;
    void chercher(mots, type);
  };

  const changerType = (nouveau: "image" | "video") => {
    setType(nouveau);
    setDuree(nouveau === "image" ? 4 : 6);
    const mots = mot.trim() || "trenches 1916";
    void chercher(mots, nouveau);
  };

  return (
    <div className="banque-medias">
      <p className="discret">
        Images et vidéos libres, licences CC0 et domaine public : utilisables dans tes vidéos, même
        commerciales, sans crédit obligatoire. Le média ajouté devient un plan, après le plan touché par
        la tête de lecture.
      </p>
      <div className="banque-onglets" role="tablist" aria-label="Type de média">
        <button className={type === "image" ? "actif" : ""} onClick={() => changerType("image")}>
          Images
        </button>
        <button className={type === "video" ? "actif" : ""} onClick={() => changerType("video")}>
          Vidéos
        </button>
      </div>
      <div className="banque-recherche">
        <input
          value={mot}
          onChange={(e) => setMot(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && lancerRecherche()}
          placeholder="Chercher, par exemple trenches 1916, Verdun, ocean"
          aria-label="Chercher une image ou une vidéo libre"
        />
        <button onClick={lancerRecherche} disabled={!mot.trim() || etat === "cherche"}>
          Chercher
        </button>
      </div>
      <label>Durée du plan ajouté : {duree} s</label>
      <input
        type="range"
        min={1}
        max={30}
        step={1}
        value={duree}
        onChange={(e) => setDuree(Number(e.target.value))}
        aria-label="Durée du plan ajouté"
        className="banque-volume"
      />
      {etat === "cherche" ? <p className="discret">Recherche en cours…</p> : null}
      {etat === "erreur" ? <p className="banque-erreur">{erreur}</p> : null}
      {etat === "pret" && medias.length === 0 ? (
        <p className="discret">
          Aucun média libre trouvé pour ces mots. Essaie des mots plus simples, en anglais, ou l'autre onglet.
        </p>
      ) : null}
      <ul className="banque-grille">
        {medias.map((media) => (
          <li key={media.id} className="banque-carte">
            {media.type === "video" ? (
              <video src={media.url} poster={media.apercu || undefined} controls muted playsInline preload="metadata" />
            ) : (
              <img src={media.apercu || media.url} alt={media.titre} loading="lazy" />
            )}
            <strong>{media.titre}</strong>
            <span className="discret">
              {media.licence.toUpperCase()} · {media.source}
              {media.largeur > 0 ? ` · ${media.largeur}×${media.hauteur}` : ""}
              {media.duree > 0 ? ` · ${Math.round(media.duree)} s` : ""}
              {media.auteur ? ` · ${media.auteur}` : ""}
            </span>
            <button className="banque-ajouter" onClick={() => ajouter(media, duree)}>
              <Icone nom="plus" taille={16} /> Ajouter
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};
