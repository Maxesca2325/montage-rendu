// « Mon espace » sur l'accueil : place utilisée et fichiers envoyés, avec effacement.
// Étape 11 : depuis une vidéo de l'espace, « Clips » crée un projet avec la vidéo
// entière et l'ouvre, pour en faire des clips courts dans la feuille Projet.
import { useEffect, useState } from "react";
import type { Projet } from "../../src/projet";
import { importerProjet } from "./projets";

const API = "https://qtbkxxgaxzijyhjqyorc.supabase.co/functions/v1/montage-media";

type Fichier = { chemin: string; taille: number; type: string; date: string };

const appeler = async <T,>(route: string, corps: unknown = {}): Promise<T> => {
  const r = await fetch(`${API}/${route}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-montage-cle": localStorage.getItem("montage-cle") ?? "" },
    body: JSON.stringify(corps),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.erreur === "appareil_inconnu" ? "Ce téléphone n'est plus relié à ton espace." : d.message ?? d.erreur ?? `Erreur ${r.status}`);
  return d as T;
};

const mo = (o: number) => `${(o / 1048576).toFixed(o < 10485760 ? 1 : 0).replace(".", ",")} Mo`;
const genre = (t: string) => (t.startsWith("video") ? "Vidéo" : t.startsWith("image") ? "Photo" : t.startsWith("audio") ? "Son" : "Fichier");

export const Espace: React.FC<{ ouvrir: (id: string) => void }> = ({ ouvrir }) => {
  const relie = localStorage.getItem("montage-appaire") === "1";
  const [fichiers, setFichiers] = useState<Fichier[] | null>(null);
  const [limite, setLimite] = useState(300 * 1048576);
  const [erreur, setErreur] = useState("");
  const [ouvert, setOuvert] = useState(false);

  const charger = () =>
    appeler<{ fichiers: Fichier[]; limite: number }>("fichiers")
      .then((d) => {
        setFichiers(d.fichiers);
        setLimite(d.limite);
      })
      .catch((e: Error) => setErreur(e.message));

  useEffect(() => {
    if (relie) charger();
  }, [relie]);

  const [occupe, setOccupe] = useState("");

  /** Ouvre la vidéo entière comme projet, prête à découper en clips (étape 11). */
  const faireDesClips = async (f: Fichier) => {
    setOccupe(f.chemin);
    setErreur("");
    try {
      const { url } = await appeler<{ url: string }>("lien", { chemin: f.chemin });
      const infos = await new Promise<{ duree: number; largeur: number; hauteur: number }>((resoudre, rejeter) => {
        const video = document.createElement("video");
        video.preload = "metadata";
        video.onloadedmetadata = () =>
          resoudre({ duree: video.duration, largeur: video.videoWidth, hauteur: video.videoHeight });
        video.onerror = () => rejeter(new Error("Cette vidéo n'a pas pu être lue sur ce téléphone."));
        video.src = url;
      });
      if (!Number.isFinite(infos.duree) || infos.duree <= 0) throw new Error("La durée de cette vidéo n'a pas pu être lue.");
      const projet: Projet = {
        version: 1,
        titre: "Vidéo longue à découper",
        format: infos.hauteur > infos.largeur ? "9:16" : "16:9",
        pack: "decryptage",
        couleurs: { accent: "#1f3fe0", clair: "#efeeea", sombre: "#0b0d12" },
        plans: [
          {
            id: Math.random().toString(36).slice(2, 9),
            duree: Math.min(3600, Math.round(infos.duree * 10) / 10),
            contenu: { type: "video", src: url, vitesse: 1, debutSource: 0, volume: 1, noirEtBlanc: false, zoom: false },
            imagesCles: [],
            transition: { type: "coupe", duree: 0.4 },
            flouMouvement: false,
          },
        ],
        calques: [],
        reperes: [],
      };
      ouvrir(importerProjet(projet));
    } catch (e) {
      setErreur((e as Error).message);
    } finally {
      setOccupe("");
    }
  };

  if (!relie) return null;
  const utilise = (fichiers ?? []).reduce((t, f) => t + f.taille, 0);
  const part = Math.min(1, utilise / limite);

  return (
    <section className="espace">
      <button className="espace-tete" onClick={() => setOuvert(!ouvert)}>
        <span>
          <strong>Mon espace</strong>
          <span className="discret">
            {fichiers ? `${mo(utilise)} sur ${mo(limite)} · ${fichiers.length} fichier${fichiers.length > 1 ? "s" : ""}` : "Chargement…"}
          </span>
        </span>
        <span className="discret">{ouvert ? "Masquer" : "Voir"}</span>
      </button>
      <div className="barre-envoi">
        <i style={{ width: `${Math.round(part * 100)}%`, background: part > 0.85 ? "var(--danger)" : undefined }} />
      </div>
      {erreur ? <p className="erreur-envoi">{erreur}</p> : null}
      {ouvert && fichiers ? (
        <ul className="liste-fichiers">
          {fichiers.length === 0 ? <li className="discret">Aucun fichier envoyé.</li> : null}
          {fichiers.map((f) => (
            <li key={f.chemin}>
              <span>
                <strong>{genre(f.type)}</strong>
                <span className="discret">
                  {mo(f.taille)} · {f.date ? new Date(f.date).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) : ""}
                </span>
              </span>
              {f.type.startsWith("video") ? (
                <button onClick={() => faireDesClips(f)} disabled={occupe === f.chemin}>
                  {occupe === f.chemin ? "Ouverture…" : "Clips"}
                </button>
              ) : null}
              <button
                className="effacer"
                onClick={async () => {
                  if (!window.confirm(`Effacer pour de bon ce fichier (${genre(f.type).toLowerCase()}, ${mo(f.taille)}) ? Un projet qui l'utilise ne pourra plus l'afficher.`)) return;
                  try {
                    await appeler("supprimer", { chemin: f.chemin });
                    charger();
                  } catch (e) {
                    setErreur((e as Error).message);
                  }
                }}
              >
                Effacer
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
};
