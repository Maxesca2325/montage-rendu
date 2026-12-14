import { useEffect, useMemo, useState } from "react";
import { Thumbnail } from "@remotion/player";
import { Montage } from "../../src/Montage";
import { FPS, dimensions, verifierProjet, type Projet } from "../../src/projet";
import { Icone } from "./Icone";
import "./accueil.css";
import "./accueil2.css";
import { Espace } from "./Espace";
import { NICHES } from "../../src/styles";

const Trait: React.FC<{ d: string; taille?: number }> = ({ d, taille = 22 }) => (
  <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);
const PLUS = "M12 5v14M5 12h14";
const IMPORTER = "M12 3v12M7 10l5 5 5-5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5";
import {
  creerProjet,
  dupliquerProjet,
  importerProjet,
  lireProjet,
  listerProjets,
  enregistrerProjet,
  supprimerProjet,
  type Fiche,
} from "./projets";
import { fusionnerFiches, type FicheAccueil, type FicheServeur } from "../../src/projetsAccueil";
import { chargerProjetDistant, listerProjetsDistants } from "./exportRendu";

const dateCourte = (t: number) => {
  const d = new Date(t);
  const auj = new Date();
  if (d.toDateString() === auj.toDateString()) return `aujourd'hui à ${d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
};

const duree = (s: number) => (s < 60 ? `${Math.round(s)} s` : `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, "0")}`);

const Vignette: React.FC<{ projet: Projet }> = ({ projet }) => {
  const { width, height } = dimensions(projet.format);
  const images = Math.max(1, Math.round(projet.plans.reduce((t, p) => t + p.duree, 0) * FPS));
  return (
    <Thumbnail
      component={Montage}
      inputProps={{ projet }}
      compositionWidth={width}
      compositionHeight={height}
      durationInFrames={images}
      frameToDisplay={Math.min(images - 1, FPS)}
      fps={FPS}
      style={{ width: "100%", height: "100%" }}
    />
  );
};

const Carte: React.FC<{
  fiche: FicheAccueil;
  occupe: boolean;
  ouvrir: () => void;
  dupliquer: () => void;
  supprimer?: () => void;
}> = ({ fiche, occupe, ouvrir, dupliquer, supprimer }) => {
  const projet = useMemo(() => lireProjet(fiche.id), [fiche.id, fiche.maj]);
  const enLigne = fiche.source !== "local";
  const infos = [
    fiche.duree > 0 ? duree(fiche.duree) : null,
    fiche.plans ? `${fiche.plans} plan${fiche.plans > 1 ? "s" : ""}` : null,
    dateCourte(fiche.maj),
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="carte-projet">
      <button
        className={`vignette ${fiche.format === "9:16" ? "verticale" : "horizontale"}`}
        onClick={ouvrir}
        disabled={occupe}
        aria-label={`Ouvrir ${fiche.titre}`}
      >
        {projet ? (
          <Vignette projet={projet} />
        ) : (
          <span className="vignette-vide">
            <strong>{fiche.titre}</strong>
            <span>{occupe ? "Ouverture…" : "Projet en ligne"}</span>
          </span>
        )}
        <span className="badge-format">{fiche.format}</span>
        {enLigne ? <span className="badge-en-ligne">En ligne</span> : null}
      </button>
      <div className="carte-infos">
        <button className="carte-titre" onClick={ouvrir} disabled={occupe}>
          <strong>{fiche.titre}</strong>
          <span className="discret">{occupe ? "Ouverture…" : infos}</span>
        </button>
        <div className="carte-actions">
          <button className="icone-seule" onClick={dupliquer} disabled={occupe} aria-label="Dupliquer">
            <Icone nom="dupliquer" taille={18} />
          </button>
          {supprimer ? (
            <button className="icone-seule danger" onClick={supprimer} aria-label="Supprimer">
              <Icone nom="supprimer" taille={18} />
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
};

export const Accueil: React.FC<{ ouvrir: (id: string, distant?: boolean) => void }> = ({ ouvrir }) => {
  const [liste, setListe] = useState<Fiche[]>(listerProjets);
  const [serveur, setServeur] = useState<FicheServeur[]>([]);
  const [chargementServeur, setChargementServeur] = useState(true);
  const [erreurServeur, setErreurServeur] = useState("");
  const [occupe, setOccupe] = useState("");
  const [nouveau, setNouveau] = useState(false);
  const [format, setFormat] = useState<Projet["format"]>("9:16");
  const [titre, setTitre] = useState("");
  const [niche, setNiche] = useState("");
  const [style, setStyle] = useState("");
  const [rechercheNiche, setRechercheNiche] = useState("");
  const sansAccent = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const nichesVisibles = NICHES.filter((n) => {
    if (n.id === niche) return true;
    const q = sansAccent(rechercheNiche.trim());
    if (!q) return true;
    const texte = sansAccent([n.nom, ...n.sousNiches.map((x) => x.nom), ...n.styles.map((x) => x.nom)].join(" "));
    return q.split(/\s+/).every((mot) => texte.includes(mot));
  });
  const totalStyles = NICHES.reduce((t, n) => t + n.styles.length, 0);
  const ficheNiche = NICHES.find((n) => n.id === niche);
  const styleChoisi = ficheNiche?.styles.find((x) => x.id === style);
  const [message, setMessage] = useState("");
  const rafraichir = () => setListe(listerProjets());
  const listeAffichee = useMemo(() => fusionnerFiches(liste, serveur), [liste, serveur]);

  // Projets de l'espace serveur, créés par une IA en MCP : ils rejoignent
  // « Mes projets ». Si ça échoue, les projets du téléphone restent là.
  useEffect(() => {
    let vivant = true;
    listerProjetsDistants()
      .then((projets) => {
        if (vivant) setServeur(projets);
      })
      .catch(() => {
        if (vivant) {
          setErreurServeur("Les projets en ligne n'ont pas pu être chargés. Tes projets de ce téléphone sont là.");
        }
      })
      .finally(() => {
        if (vivant) setChargementServeur(false);
      });
    return () => {
      vivant = false;
    };
  }, []);

  /** Télécharge la copie serveur si elle manque ici ou si elle est plus récente. */
  const assurerCopieLocale = async (fiche: FicheAccueil): Promise<boolean> => {
    const locale = lireProjet(fiche.id);
    const serveurPlusRecent =
      fiche.source !== "local" && (!locale || (fiche.majServeur ?? 0) > (fiche.majLocal ?? 0));
    if (!serveurPlusRecent) return Boolean(locale);
    setOccupe(fiche.id);
    try {
      const rec = await chargerProjetDistant(fiche.id);
      if (!rec) return Boolean(locale);
      const maj = rec.modifieLe ? Date.parse(rec.modifieLe) : NaN;
      enregistrerProjet(rec.id, rec.projet, Number.isFinite(maj) ? maj : undefined);
      rafraichir();
      return true;
    } finally {
      setOccupe("");
    }
  };

  const ouvrirFiche = async (fiche: FicheAccueil) => {
    if (fiche.source === "local") return ouvrir(fiche.id);
    const pret = await assurerCopieLocale(fiche);
    if (!pret) {
      setMessage("Ce projet en ligne n'a pas pu être chargé. Vérifie ta connexion, puis réessaie.");
      return;
    }
    ouvrir(fiche.id, true);
  };

  const dupliquerFiche = async (fiche: FicheAccueil) => {
    const pret = await assurerCopieLocale(fiche);
    if (!pret) {
      setMessage("Ce projet en ligne n'a pas pu être chargé pour le dupliquer.");
      return;
    }
    dupliquerProjet(fiche.id);
    rafraichir();
  };

  const importer = () => {
    const entree = document.createElement("input");
    entree.type = "file";
    entree.accept = "application/json,.json";
    entree.onchange = async () => {
      const f = entree.files?.[0];
      if (!f) return;
      try {
        const r = verifierProjet(JSON.parse(await f.text()));
        if (!r.ok) return setMessage(`Projet refusé : ${r.erreurs[0]}`);
        ouvrir(importerProjet(r.projet));
      } catch {
        setMessage("Ce fichier n'est pas un projet.");
      }
    };
    entree.click();
  };

  return (
    <div className="accueil">
      <header className="accueil-tete">
        <h1>Montage</h1>
        <button className="icone-seule" onClick={importer} aria-label="Importer un projet">
          <Trait d={IMPORTER} />
        </button>
      </header>

      <button className="nouveau-projet" onClick={() => setNouveau(true)}>
        <span className="plus-rond">
          <Trait d={PLUS} taille={26} />
        </span>
        <span>
          <strong>Nouveau projet</strong>
          <span className="discret">Short en 9:16 ou vidéo longue en 16:9</span>
        </span>
      </button>

      {message ? <p className="erreur-envoi">{message}</p> : null}

      <Espace ouvrir={ouvrir} />

      <h2 className="accueil-section">Mes projets</h2>
      {erreurServeur ? <p className="discret note-serveur">{erreurServeur}</p> : null}
      {listeAffichee.length === 0 ? (
        <p className="discret vide">
          {chargementServeur
            ? "Chargement de tes projets…"
            : "Aucun projet pour l'instant. Touche Nouveau projet pour commencer."}
        </p>
      ) : (
        <div className="grille-projets">
          {listeAffichee.map((f) => (
            <Carte
              key={f.id}
              fiche={f}
              occupe={occupe === f.id}
              ouvrir={() => void ouvrirFiche(f)}
              dupliquer={() => void dupliquerFiche(f)}
              supprimer={
                f.source === "local"
                  ? () => {
                      if (!window.confirm(`Supprimer « ${f.titre} » de ce téléphone ? Les vidéos envoyées restent dans ton espace.`)) return;
                      supprimerProjet(f.id);
                      rafraichir();
                    }
                  : undefined
              }
            />
          ))}
        </div>
      )}

      {nouveau ? (
        <div className="voile" onClick={() => setNouveau(false)}>
          <div className="feuille" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Nouveau projet">
            <div className="feuille-tete">
              <span className="poignee-feuille" />
              <h2>Nouveau projet</h2>
              <button className="icone-seule" onClick={() => setNouveau(false)} aria-label="Fermer">
                <Icone nom="fermer" />
              </button>
            </div>
            <div className="feuille-corps">
              <label>Format</label>
              <div className="choix-format">
                <button className={format === "9:16" ? "actif" : ""} onClick={() => setFormat("9:16")}>
                  <span className="cadre verticale" />
                  <strong>9:16</strong>
                  <span className="discret">Shorts, Reels, TikTok</span>
                </button>
                <button className={format === "16:9" ? "actif" : ""} onClick={() => setFormat("16:9")}>
                  <span className="cadre horizontale" />
                  <strong>16:9</strong>
                  <span className="discret">YouTube, vidéo longue</span>
                </button>
              </div>
              <label>Titre</label>
              <input value={titre} onChange={(e) => setTitre(e.target.value)} placeholder="Sans titre" maxLength={120} />
              <label>Niche</label>
              <input
                className="recherche-niche"
                value={rechercheNiche}
                onChange={(e) => setRechercheNiche(e.target.value)}
                placeholder={`Chercher parmi ${NICHES.length} niches et ${totalStyles} styles`}
                aria-label="Chercher une niche ou un style"
              />
              <select
                value={niche}
                onChange={(e) => {
                  setNiche(e.target.value);
                  setStyle(NICHES.find((n) => n.id === e.target.value)?.styles[0]?.id ?? "");
                }}
              >
                <option value="">Sans style imposé</option>
                {nichesVisibles.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.nom}
                  </option>
                ))}
              </select>
              {nichesVisibles.length === 0 ? <p className="discret note-style">Aucune niche ne correspond à cette recherche.</p> : null}
              {ficheNiche ? (
                <div className="choix-style">
                  {ficheNiche.styles.map((x) => (
                    <button key={x.id} className={x.id === style ? "actif" : ""} onClick={() => setStyle(x.id)}>
                      <span className="pastilles">
                        <i style={{ background: x.palette.sombre }} />
                        <i style={{ background: x.palette.accent }} />
                        <i style={{ background: x.palette.clair }} />
                      </span>
                      <strong>{x.nom}</strong>
                      <span className="discret">{x.quand}</span>
                    </button>
                  ))}
                </div>
              ) : null}
              {styleChoisi ? <p className="discret note-style">{styleChoisi.rythme.note}</p> : null}
              <button
                className="principal large"
                style={{ marginTop: 18 }}
                onClick={() => ouvrir(creerProjet(format, titre, styleChoisi ? { niche, style } : undefined))}
              >
                Créer le projet
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
