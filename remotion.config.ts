import { Config } from "@remotion/cli/config";

Config.setVideoImageFormat("jpeg");
Config.setCodec("h264");
Config.setPixelFormat("yuv420p");
// Étape 13 : les plans 3D (Three.js) ont besoin du moteur graphique « angle »
// dans Chromium, sinon la scène 3D reste noire au rendu sur GitHub Actions.
// C'est la recommandation de la documentation Remotion pour @remotion/three.
Config.setChromiumOpenGlRenderer("angle");
