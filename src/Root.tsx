import { Composition } from "remotion";
import { Montage } from "./Montage";
import { FPS, dimensions, dureeTotale, verifierProjet, type Projet } from "./projet";
import exemple from "../projets/exemple-decryptage.json";

// Une seule composition, « Montage », qui lit le projet reçu en paramètre
// (--props au rendu). Sans paramètre, elle montre le projet d'exemple.
export const RemotionRoot: React.FC = () => (
  <Composition
    id="Montage"
    component={Montage}
    fps={FPS}
    width={1080}
    height={1920}
    durationInFrames={FPS}
    defaultProps={{ projet: exemple as unknown as Projet }}
    calculateMetadata={({ props }) => {
      const r = verifierProjet(props.projet);
      if (!r.ok) throw new Error(`Projet invalide :\n${r.erreurs.join("\n")}`);
      return {
        props: { projet: r.projet },
        ...dimensions(r.projet.format),
        durationInFrames: Math.max(1, Math.round(dureeTotale(r.projet) * FPS)),
      };
    }}
  />
);
