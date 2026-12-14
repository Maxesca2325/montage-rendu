import { useEffect, useRef, useState } from "react";
import {
  FOURNISSEURS_VOIX,
  coutEstimeCredits,
  type FournisseurVoix,
  type VoixOff as Voix,
} from "../../src/voixOff";
import { codeAppareil } from "./stockage";
import { Icone } from "./Icone";
import "./voix-off.css";

// Voix off AI33PRO, devenu OpenSpeaker : le texte devient une voix, posee
// comme calque son a la tete de lecture. La cle API reste sur le serveur
// (variable AI33PRO_API_KEY dans Vercel) : l'editeur ne la voit jamais, il
// appelle les routes /api/voix-off du serveur avec le code de l'appareil.
// Chaque generation depense les credits du compte de Max : le cout estime
// est affiche et confirme avant de generer.

export type VoixOffGeneree = {
  url: string;
  duree: number;
  texte: string;
  voixId: string;
  nomVoix: string;
  volume: number;
  fondu: number;
  note: string;
};

async function appeler<T>(chemin: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("x-montage-cle", codeAppareil());
  if (init.body) headers.set("content-type", "application/json");
  const reponse = await fetch(chemin, { ...init, headers });
  const corps = (await reponse.json().catch(() => ({}))) as T & { message?: string };
  if (!reponse.ok) throw new Error(corps.message ?? `Erreur ${reponse.status}`);
  return corps;
}

const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const VoixOff: React.FC<{ ajouter: (generee: VoixOffGeneree) => void }> = ({ ajouter }) => {
  const [configure, setConfigure] = useState<boolean | null>(null);
  const [messageConfig, setMessageConfig] = useState("");
  const [credits, setCredits] = useState<number | null>(null);
  const [fournisseur, setFournisseur] = useState<FournisseurVoix>("edge");
  const [langue, setLangue] = useState<"fr" | "ht" | "">("fr");
  const [recherche, setRecherche] = useState("");
  const [voix, setVoix] = useState<Voix[]>([]);
  const [voixChoisie, setVoixChoisie] = useState<Voix | null>(null);
  const [etatVoix, setEtatVoix] = useState<"pret" | "cherche" | "erreur">("pret");
  const [texte, setTexte] = useState("");
  const [vitesse, setVitesse] = useState(1);
  const [volume, setVolume] = useState(1);
  const [fondu, setFondu] = useState(0);
  const [confirmation, setConfirmation] = useState(false);
  const [generation, setGeneration] = useState<"pret" | "en_cours" | "erreur">("pret");
  const [erreur, setErreur] = useState("");
  const [generee, setGeneree] = useState<VoixOffGeneree | null>(null);
  const [enEcoute, setEnEcoute] = useState<string | null>(null);
  const lecteur = useRef<HTMLAudioElement | null>(null);
  const requeteVoix = useRef(0);

  const cout = voixChoisie && texte.trim() ? coutEstimeCredits(texte.trim(), voixChoisie.id) : 0;

  useEffect(() => {
    let vivant = true;
    void (async () => {
      try {
        const etat = await appeler<{ configure: boolean; message: string }>("/api/voix-off/etat");
        if (!vivant) return;
        setConfigure(etat.configure);
        setMessageConfig(etat.message);
        if (etat.configure) {
          const solde = await appeler<{ credits: number | null }>("/api/voix-off/credits").catch(() => null);
          if (vivant && solde) setCredits(solde.credits);
        }
      } catch {
        if (vivant) {
          setConfigure(false);
          setMessageConfig("Le serveur ne répond pas pour la voix off. Réessaie dans un moment.");
        }
      }
    })();
    return () => {
      vivant = false;
      lecteur.current?.pause();
    };
  }, []);

  const chercherVoix = async (f: FournisseurVoix, l: "fr" | "ht" | "", mots: string) => {
    const numero = ++requeteVoix.current;
    setEtatVoix("cherche");
    setErreur("");
    try {
      const params = new URLSearchParams({ fournisseur: f });
      if (l) params.set("langue", l);
      if (mots.trim()) params.set("recherche", mots.trim());
      const resultat = await appeler<{ voix: Voix[] }>(`/api/voix-off/voix?${params.toString()}`);
      if (numero !== requeteVoix.current) return;
      setVoix(resultat.voix);
      setEtatVoix("pret");
    } catch (e) {
      if (numero !== requeteVoix.current) return;
      setVoix([]);
      setEtatVoix("erreur");
      setErreur(e instanceof Error ? e.message : "La liste des voix n'a pas pu être lue.");
    }
  };

  useEffect(() => {
    if (configure) void chercherVoix(fournisseur, langue, "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configure, fournisseur, langue]);

  const ecouter = (cle: string, url: string) => {
    if (enEcoute === cle) {
      lecteur.current?.pause();
      setEnEcoute(null);
      return;
    }
    lecteur.current?.pause();
    const audio = new Audio(url);
    audio.volume = Math.min(1, volume);
    audio.onended = () => setEnEcoute(null);
    audio.onerror = () => {
      setEnEcoute(null);
      setErreur("Cet aperçu n'a pas pu être lu ici.");
    };
    lecteur.current = audio;
    setEnEcoute(cle);
    void audio.play().catch(() => setEnEcoute(null));
  };

  const generer = async () => {
    if (!voixChoisie || !texte.trim()) return;
    if (!confirmation) {
      setConfirmation(true);
      return;
    }
    setConfirmation(false);
    setGeneration("en_cours");
    setErreur("");
    setGeneree(null);
    try {
      const creation = await appeler<{ tacheId: string }>("/api/voix-off/generer", {
        method: "POST",
        body: JSON.stringify({ texte: texte.trim(), voixId: voixChoisie.id, vitesse }),
      });
      for (let essai = 0; essai < 100; essai++) {
        await attendre(3000);
        const etat = await appeler<{
          etat: string;
          url?: string;
          duree?: number;
          note?: string;
          message?: string;
        }>(`/api/voix-off/tache?tache=${encodeURIComponent(creation.tacheId)}`);
        if (etat.etat === "termine" && etat.url) {
          setGeneree({
            url: etat.url,
            duree: etat.duree ?? 0,
            texte: texte.trim(),
            voixId: voixChoisie.id,
            nomVoix: voixChoisie.nom,
            volume,
            fondu,
            note: etat.note ?? "",
          });
          setGeneration("pret");
          return;
        }
        if (etat.etat === "erreur") throw new Error(etat.message || "La génération a échoué.");
      }
      throw new Error("La génération prend trop de temps. Elle continue chez OpenSpeaker, réessaie plus tard sans régénérer le même texte tout de suite.");
    } catch (e) {
      setGeneration("erreur");
      setErreur(e instanceof Error ? e.message : "La génération n'a pas marché.");
    }
  };

  if (configure === null) {
    return (
      <div className="voix-off">
        <label>Voix off AI33PRO</label>
        <p className="discret">Vérification du serveur…</p>
      </div>
    );
  }

  if (!configure) {
    return (
      <div className="voix-off">
        <label>Voix off AI33PRO</label>
        <p className="discret">{messageConfig}</p>
      </div>
    );
  }

  return (
    <div className="voix-off">
      <label>Voix off AI33PRO</label>
      <p className="discret">
        Écris le texte, choisis une voix, génère : la voix off se pose à la tête de lecture.
        {credits !== null ? ` Solde de ton compte OpenSpeaker : ${Math.round(credits).toLocaleString("fr-FR")} crédits.` : ""}
      </p>

      <div className="voix-off-choix">
        <select
          value={fournisseur}
          onChange={(e) => {
            setFournisseur(e.target.value as FournisseurVoix);
            setVoixChoisie(null);
          }}
          aria-label="Fournisseur de voix"
        >
          {FOURNISSEURS_VOIX.map((f) => (
            <option key={f.id} value={f.id}>
              {f.nom}
            </option>
          ))}
        </select>
        <div className="banque-categories voix-off-langues">
          {(
            [
              ["fr", "Français"],
              ["ht", "Créole"],
              ["", "Toutes"],
            ] as const
          ).map(([id, nom]) => (
            <button
              key={id || "toutes"}
              className={langue === id ? "actif" : ""}
              onClick={() => {
                setLangue(id);
                setVoixChoisie(null);
              }}
            >
              {nom}
            </button>
          ))}
        </div>
      </div>

      <div className="banque-recherche">
        <input
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && void chercherVoix(fournisseur, langue, recherche)}
          placeholder="Chercher une voix par son nom"
          aria-label="Chercher une voix"
        />
        <button onClick={() => void chercherVoix(fournisseur, langue, recherche)} disabled={etatVoix === "cherche"}>
          Chercher
        </button>
      </div>

      {etatVoix === "cherche" ? <p className="discret">Lecture des voix…</p> : null}
      {etatVoix === "pret" && voix.length === 0 ? (
        <p className="discret">
          Aucune voix trouvée ici pour ce choix. Essaie un autre fournisseur, ou Toutes les langues.
        </p>
      ) : null}
      <ul className="banque-liste voix-off-liste">
        {voix.slice(0, 30).map((v) => (
          <li key={v.id} className={`banque-son ${voixChoisie?.id === v.id ? "voix-choisie" : ""}`}>
            {v.apercu ? (
              <button className="banque-ecoute" onClick={() => ecouter(v.id, v.apercu)} aria-label={`Écouter ${v.nom}`}>
                <Icone nom={enEcoute === v.id ? "pause" : "lecture"} taille={18} />
              </button>
            ) : null}
            <button
              className="voix-off-nom"
              onClick={() => {
                setVoixChoisie(v);
                setConfirmation(false);
              }}
            >
              <strong>{v.nom}</strong>
              <span className="discret">
                {[v.langue, v.genre].filter(Boolean).join(" · ") || v.fournisseur}
              </span>
            </button>
            {voixChoisie?.id === v.id ? <span className="voix-off-coche">Choisie</span> : null}
          </li>
        ))}
      </ul>

      <label>Texte à dire</label>
      <textarea
        value={texte}
        onChange={(e) => {
          setTexte(e.target.value);
          setConfirmation(false);
        }}
        rows={4}
        maxLength={20000}
        placeholder="Écris ici ce que la voix doit dire, en français ou en créole."
        aria-label="Texte à dire"
      />
      <p className="discret">
        {texte.trim().length} caractères
        {voixChoisie ? ` · coût estimé : ${cout.toLocaleString("fr-FR")} crédits OpenSpeaker` : " · choisis une voix pour voir le coût estimé"}
      </p>

      <label>Vitesse de la voix : {vitesse.toFixed(2).replace(".", ",")}</label>
      <input type="range" min={0.5} max={1.5} step={0.05} value={vitesse} onChange={(e) => setVitesse(Number(e.target.value))} className="banque-volume" aria-label="Vitesse de la voix" />
      <label>Volume dans le montage : {Math.round(volume * 100)} %</label>
      <input type="range" min={0} max={2} step={0.1} value={volume} onChange={(e) => setVolume(Number(e.target.value))} className="banque-volume" aria-label="Volume de la voix off" />
      <label>Fondu au début et à la fin : {fondu.toFixed(1).replace(".", ",")} s</label>
      <input type="range" min={0} max={10} step={0.5} value={fondu} onChange={(e) => setFondu(Number(e.target.value))} className="banque-volume" aria-label="Fondu de la voix off" />

      {erreur ? <p className="banque-erreur">{erreur}</p> : null}

      {generee ? (
        <div className="voix-off-resultat">
          <p className="discret">
            Voix off prête{generee.duree > 0 ? `, ${generee.duree.toFixed(1).replace(".", ",")} s` : ""}. Écoute-la, puis ajoute-la au montage.
            {generee.note ? ` ${generee.note}` : ""}
          </p>
          <div className="voix-off-actions">
            <button onClick={() => ecouter("generee", generee.url)}>
              <Icone nom={enEcoute === "generee" ? "pause" : "lecture"} taille={16} /> Écouter
            </button>
            <button
              className="voix-off-ajouter"
              onClick={() => {
                lecteur.current?.pause();
                setEnEcoute(null);
                ajouter({ ...generee, volume, fondu });
              }}
            >
              <Icone nom="plus" taille={16} /> Ajouter au montage
            </button>
          </div>
        </div>
      ) : (
        <button
          className="voix-off-generer"
          disabled={!voixChoisie || !texte.trim() || generation === "en_cours"}
          onClick={() => void generer()}
        >
          {generation === "en_cours"
            ? "Génération en cours…"
            : confirmation
              ? `Confirmer : générer pour environ ${cout.toLocaleString("fr-FR")} crédits`
              : "Générer la voix off"}
        </button>
      )}
      {confirmation && generation !== "en_cours" ? (
        <p className="discret">Chaque génération dépense les crédits de ton compte OpenSpeaker. Touche encore pour confirmer.</p>
      ) : null}
    </div>
  );
};
