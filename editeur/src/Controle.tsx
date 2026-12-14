// Contrôle avant export dans l'éditeur (étape 6) : les mêmes règles que le workflow de rendu.
import { useMemo } from "react";
import type { Projet } from "../../src/projet";
import { controlerProjet } from "../../src/regles";
import { controlerStyle } from "../../src/styles";

export const Controle: React.FC<{ projet: Projet }> = ({ projet }) => {
  const liste = useMemo(() => [...controlerProjet(projet), ...controlerStyle(projet)], [projet]);
  const erreurs = liste.filter((a) => a.niveau === "erreur").length;
  return (
    <section className="controle">
      <strong>
        {liste.length === 0
          ? "Contrôle avant export : rien à corriger"
          : erreurs
            ? `Contrôle avant export : ${erreurs} erreur${erreurs > 1 ? "s" : ""} bloque${erreurs > 1 ? "nt" : ""} le rendu`
            : `Contrôle avant export : ${liste.length} point${liste.length > 1 ? "s" : ""} à revoir`}
      </strong>
      {liste.length ? (
        <ul>
          {liste.map((a, i) => (
            <li key={i} className={a.niveau === "erreur" ? "erreur" : ""}>
              {a.message}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
};
