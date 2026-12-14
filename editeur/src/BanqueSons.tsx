import { useEffect, useRef, useState } from "react";
import { CATEGORIES_SONS, chercherSons, type SonBanque } from "../../src/banqueSons";
import { Icone } from "./Icone";
import "./banque-sons.css";

// Banque de sons gratuite (Openverse, licences CC0 et domaine public, sans
// compte ni clé) : chercher par mot ou par catégorie, écouter l'aperçu, puis
// ajouter le son au projet à la tête de lecture. Voir src/banqueSons.ts.

export const BanqueSons: React.FC<{
  ajouter: (son: SonBanque, volume: number) => void;
}> = ({ ajouter }) => {
  const [mot, setMot] = useState("");
  const [categorie, setCategorie] = useState<string>("whoosh");
  const [sons, setSons] = useState<SonBanque[]>([]);
  const [etat, setEtat] = useState<"pret" | "cherche" | "erreur">("pret");
  const [erreur, setErreur] = useState("");
  const [volume, setVolume] = useState(1);
  const [enEcoute, setEnEcoute] = useState<string | null>(null);
  const lecteur = useRef<HTMLAudioElement | null>(null);
  const requeteEnCours = useRef(0);

  const chercher = async (mots: string) => {
    const numero = ++requeteEnCours.current;
    setEtat("cherche");
    setErreur("");
    try {
      const trouves = await chercherSons(mots, 20);
      if (numero !== requeteEnCours.current) return;
      setSons(trouves);
      setEtat("pret");
    } catch (e) {
      if (numero !== requeteEnCours.current) return;
      setSons([]);
      setErreur(e instanceof Error ? e.message : "La recherche n'a pas marché. Réessaie.");
      setEtat("erreur");
    }
  };

  // Au premier affichage : les whoosh, les sons les plus utilisés au montage.
  useEffect(() => {
    void chercher("whoosh");
    return () => {
      lecteur.current?.pause();
      lecteur.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const choisirCategorie = (id: string, requete: string) => {
    setCategorie(id);
    setMot("");
    void chercher(requete);
  };

  const lancerRecherche = () => {
    const mots = mot.trim();
    if (!mots) return;
    setCategorie("");
    void chercher(mots);
  };

  const ecouter = (son: SonBanque) => {
    if (enEcoute === son.id) {
      lecteur.current?.pause();
      setEnEcoute(null);
      return;
    }
    lecteur.current?.pause();
    const audio = new Audio(son.url);
    audio.volume = Math.min(1, volume);
    audio.onended = () => setEnEcoute(null);
    audio.onerror = () => {
      setEnEcoute(null);
      setErreur("Ce son n'a pas pu être lu ici. Essaie le suivant.");
    };
    lecteur.current = audio;
    setEnEcoute(son.id);
    void audio.play().catch(() => setEnEcoute(null));
  };

  return (
    <div className="banque-sons">
      <p className="discret">
        Sons gratuits Openverse, licences CC0 et domaine public : utilisables dans tes vidéos, même
        commerciales, sans crédit obligatoire. Écoute, puis ajoute : le son commence à la tête de lecture.
      </p>
      <div className="banque-recherche">
        <input
          value={mot}
          onChange={(e) => setMot(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && lancerRecherche()}
          placeholder="Chercher un son, par exemple whoosh, pop, pluie"
          aria-label="Chercher un son"
        />
        <button onClick={lancerRecherche} disabled={!mot.trim() || etat === "cherche"}>
          Chercher
        </button>
      </div>
      <div className="banque-categories">
        {CATEGORIES_SONS.map((c) => (
          <button
            key={c.id}
            className={categorie === c.id ? "actif" : ""}
            onClick={() => choisirCategorie(c.id, c.requete)}
          >
            {c.nom}
          </button>
        ))}
      </div>
      <label>Volume du son ajouté : {Math.round(volume * 100)} %</label>
      <input
        type="range"
        min={0}
        max={2}
        step={0.1}
        value={volume}
        onChange={(e) => setVolume(Number(e.target.value))}
        aria-label="Volume du son ajouté"
        className="banque-volume"
      />
      {etat === "cherche" ? <p className="discret">Recherche en cours…</p> : null}
      {etat === "erreur" ? <p className="banque-erreur">{erreur}</p> : null}
      {etat === "pret" && sons.length === 0 ? (
        <p className="discret">Aucun son gratuit trouvé pour ces mots. Essaie un mot plus simple, en anglais si possible.</p>
      ) : null}
      <ul className="banque-liste">
        {sons.map((son) => (
          <li key={son.id} className="banque-son">
            <button
              className="banque-ecoute"
              onClick={() => ecouter(son)}
              aria-label={enEcoute === son.id ? `Arrêter ${son.titre}` : `Écouter ${son.titre}`}
            >
              <Icone nom={enEcoute === son.id ? "pause" : "lecture"} taille={18} />
            </button>
            <div className="banque-texte">
              <strong>{son.titre}</strong>
              <span className="discret">
                {son.duree > 0 ? `${son.duree.toFixed(1).replace(".", ",")} s · ` : ""}
                {son.licence.toUpperCase()}
                {son.auteur ? ` · ${son.auteur}` : ""}
              </span>
            </div>
            <button
              className="banque-ajouter"
              onClick={() => {
                lecteur.current?.pause();
                setEnEcoute(null);
                ajouter(son, volume);
              }}
            >
              <Icone nom="plus" taille={16} /> Ajouter
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};
