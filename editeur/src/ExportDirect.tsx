import { useEffect, useMemo, useState } from "react";
import type { Projet } from "../../src/projet";
import { controlerProjet } from "../../src/regles";
import { controlerStyle } from "../../src/styles";
import { Icone } from "./Icone";
import { lancerRendu, statutRendu, type StatutRendu } from "./exportRendu";

const formatMo = (octets?: number) =>
  octets ? `${(octets / (1024 * 1024)).toFixed(1)} Mo` : "";

export const ExportDirect: React.FC<{ projet: Projet; verifOk: boolean }> = ({
  projet,
  verifOk,
}) => {
  const [depuis, setDepuis] = useState<string | null>(null);
  const [statut, setStatut] = useState<StatutRendu | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const erreursControle = useMemo(
    () =>
      [...controlerProjet(projet), ...controlerStyle(projet)].filter(
        (a) => a.niveau === "erreur",
      ).length,
    [projet],
  );

  useEffect(() => {
    if (!depuis) return;
    if (statut && (statut.etat === "termine" || statut.etat === "echec")) return;
    let actif = true;
    const verifier = async () => {
      try {
        const s = await statutRendu(depuis);
        if (actif) setStatut(s);
      } catch (e) {
        if (actif) setErreur((e as Error).message);
      }
    };
    const t = setInterval(() => void verifier(), 5000);
    return () => {
      actif = false;
      clearInterval(t);
    };
  }, [depuis, statut?.etat]);

  const demarrer = async () => {
    setEnvoi(true);
    setErreur(null);
    setStatut(null);
    try {
      const r = await lancerRendu(projet);
      setDepuis(r.depuis);
      setStatut({ etat: "en_attente", conclusion: null });
    } catch (e) {
      setErreur((e as Error).message);
    } finally {
      setEnvoi(false);
    }
  };

  const enCours = envoi || statut?.etat === "en_attente" || statut?.etat === "en_cours";

  return (
    <section className="export-direct">
      <button
        className="principal large"
        onClick={demarrer}
        disabled={!verifOk || erreursControle > 0 || enCours}
      >
        <Icone nom="dupliquer" taille={18} />{" "}
        {envoi
          ? "Envoi du rendu..."
          : statut?.etat === "en_attente"
            ? "En attente de GitHub..."
            : statut?.etat === "en_cours"
              ? "Rendu en cours..."
              : "Lancer le rendu MP4"}
      </button>

      {erreur ? <p className="erreur-texte">{erreur}</p> : null}

      {statut?.etat === "en_attente" || statut?.etat === "en_cours" ? (
        <p className="discret">
          {statut.etat === "en_attente"
            ? "Rendu envoyé. GitHub prépare la machine (compte 2 à 3 minutes)."
            : "Rendu en cours sur GitHub Actions."}
          {statut.runUrl ? (
            <>
              {" "}
              <a href={statut.runUrl} target="_blank" rel="noreferrer">
                Suivre sur GitHub
              </a>
            </>
          ) : null}
        </p>
      ) : null}

      {statut?.etat === "termine" ? (
        <div className="rendu-pret">
          <p>
            <strong>MP4 prêt</strong>
            {statut.taille ? ` (${formatMo(statut.taille)})` : ""}
          </p>
          {statut.mp4Url ? (
            <a className="principal large lien-bouton" href={statut.mp4Url} target="_blank" rel="noreferrer">
              Télécharger le MP4
            </a>
          ) : null}
          {statut.releaseUrl ? (
            <p className="discret">
              <a href={statut.releaseUrl} target="_blank" rel="noreferrer">
                Voir la release sur GitHub
              </a>
            </p>
          ) : null}
        </div>
      ) : null}

      {statut?.etat === "echec" ? (
        <p className="erreur-texte">
          Le rendu a échoué ({statut.conclusion ?? "erreur"}).{" "}
          {statut.runUrl ? (
            <a href={statut.runUrl} target="_blank" rel="noreferrer">
              Voir le détail sur GitHub
            </a>
          ) : null}
        </p>
      ) : null}
    </section>
  );
};
