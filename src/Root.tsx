import { Composition } from "remotion";
import { EssaiDecryptage } from "./EssaiDecryptage";

// Short d'essai : 60 secondes, 1080x1920, 30 images par seconde.
// Il sert à mesurer le temps de rendu sur GitHub Actions.
export const RemotionRoot: React.FC = () => (
  <Composition
    id="EssaiDecryptage"
    component={EssaiDecryptage}
    durationInFrames={60 * 30}
    fps={30}
    width={1080}
    height={1920}
  />
);
