import { useMemo, useState } from "react";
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
  supprimerProjet,
  type Fiche,
} from "./projets";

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

const Carte: React.FC<{ fiche: Fiche; ouvrir: () => void; dupliquer: () => void; supprimer: () => void }> = ({
  fiche,
  ouvrir,
  dupliquer,
  supprimer,
}) => {
  const projet = useMemo(() => lireProjet(fiche.id), [fiche.id, fiche.maj]);
  return (
    <div className="carte-projet">
      <button className={`vignette ${fiche.format === "9:16" ? "verticale" : "horizontale"}`} onClick={ouvrir} aria-label={`Ouvrir ${fiche.titre}`}>
        {projet ? <Vignette projet={projet} /> : null}
        <span className="badge-format">{fiche.format}</span>
      </button>
      <div className="carte-infos">
        <button className="carte-titre" onClick={ouvrir}>
          <strong>{fiche.titre}</strong>
          <span className="discret">
            {duree(fiche.duree)} · {dateCourte(fiche.maj)}
          </span>
        </button>
        <div className="carte-actions">
          <button className="icone-seule" onClick={dupliquer} aria-label="Dupliquer">
            <Icone nom="dupliquer" taille={18} />
          </button>
          <button className="icone-seule danger" onClick={supprimer} aria-label="Supprimer">
            <Icone nom="supprimer" taille={18} />
          </button>
        </div>
      </div>
    </div>
  );
};

export const Accueil: React.FC<{ ouvrir: (id: string) => void }> = ({ ouvrir }) => {
  const [liste, setListe] = useState<Fiche[]>(listerProjets);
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
      {liste.length === 0 ? (
        <p className="discret vide">Aucun projet pour l'instant. Touche Nouveau projet pour commencer.</p>
      ) : (
        <div className="grille-projets">
          {liste.map((f) => (
            <Carte
              key={f.id}
              fiche={f}
              ouvrir={() => ouvrir(f.id)}
              dupliquer={() => {
                dupliquerProjet(f.id);
                rafraichir();
              }}
              supprimer={() => {
                if (!window.confirm(`Supprimer « ${f.titre} » de ce téléphone ? Les vidéos envoyées restent dans ton espace.`)) return;
                supprimerProjet(f.id);
                rafraichir();
              }}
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
