import React, { useEffect, useState } from "react";
import {
  AbsoluteFill,
  cancelRender,
  continueRender,
  delayRender,
  interpolate,
  spring,
  useCurrentFrame,
  useRemotionEnvironment,
  useVideoConfig,
} from "remotion";
import { ThreeCanvas } from "@remotion/three";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { TEXTE } from "./animations";
import { FPS, type Contenu3D, type Couleurs } from "./projet";
import { couleursScene, echelleModele, epaisseurTexteCss, flottement3D, rotation3D, tailleTexte3D } from "./scene3d";

// Étape 13 : le rendu d'un plan 3D, avec Three.js par @remotion/three.
// Ce fichier n'est chargé que quand un plan 3D joue (voir Plan3DLazy dans
// Montage.tsx) : l'éditeur reste léger pour les projets sans 3D.
// Toute l'animation vient de useCurrentFrame, jamais de l'horloge : le rendu
// image par image donne toujours le même résultat.

type ModeleCharge = {
  objet: THREE.Object3D;
  echelle: number;
  centre: [number, number, number];
};

/** Charge le modèle GLB ou GLTF du plan, ramené à la taille voulue et centré. */
const useModele = (contenu: Contenu3D): ModeleCharge | null => {
  const [modele, setModele] = useState<ModeleCharge | null>(null);
  const { isRendering } = useRemotionEnvironment();
  const lien = contenu.modele;
  const taille = contenu.taille;
  useEffect(() => {
    if (!lien) {
      setModele(null);
      return;
    }
    let vivant = true;
    const poignee = delayRender(`Chargement du modèle 3D ${lien}`);
    new GLTFLoader().load(
      lien,
      (gltf) => {
        if (!vivant) return;
        const objet = gltf.scene;
        objet.traverse((enfant) => {
          if ((enfant as THREE.Mesh).isMesh) {
            enfant.castShadow = true;
            enfant.receiveShadow = false;
          }
        });
        const boite = new THREE.Box3().setFromObject(objet);
        const tailleBoite = boite.getSize(new THREE.Vector3());
        const centre = boite.getCenter(new THREE.Vector3());
        setModele({
          objet,
          echelle: echelleModele(Math.max(tailleBoite.x, tailleBoite.y, tailleBoite.z), taille),
          centre: [centre.x, centre.y, centre.z],
        });
        continueRender(poignee);
      },
      undefined,
      (erreur) => {
        if (!vivant) return;
        // Au rendu final, un modèle illisible arrête tout avec un message clair.
        // Dans l'aperçu du téléphone, la forme choisie prend le relais pour ne
        // pas casser l'éditeur : Max voit que son lien ne marche pas.
        if (isRendering) {
          cancelRender(
            new Error(
              `Le modèle 3D n'a pas pu être chargé : ${lien}. Vérifie le lien (format GLB ou GLTF) et que le site laisse le navigateur le lire. (${String(erreur)})`,
            ),
          );
        } else {
          console.error("Modèle 3D illisible, la forme prend le relais dans l'aperçu.", erreur);
          continueRender(poignee);
        }
      },
    );
    return () => {
      vivant = false;
    };
  }, [lien, taille, isRendering]);
  return modele;
};

const GeometrieForme: React.FC<{ forme: Contenu3D["forme"] }> = ({ forme }) => {
  switch (forme) {
    case "sphere":
      return <sphereGeometry args={[1.05, 20, 14]} />;
    case "anneau":
      return <torusGeometry args={[1.05, 0.34, 20, 48]} />;
    case "pyramide":
      return <coneGeometry args={[1.25, 1.9, 4]} />;
    case "cube":
      return <boxGeometry args={[1.7, 1.7, 1.7]} />;
  }
};

// Inclinaison de départ selon la forme, pour la montrer sous son meilleur angle.
const INCLINAISON: Record<Contenu3D["forme"], number> = {
  cube: 0.2,
  sphere: 0,
  anneau: 1.15,
  pyramide: 0.15,
};

export const Plan3D: React.FC<{ contenu: Contenu3D; couleurs: Couleurs; dureeImages: number }> = ({
  contenu,
  couleurs,
  dureeImages,
}) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const vertical = height > width;
  const secondes = frame / FPS;
  const palette = couleursScene(contenu, couleurs);
  const rotation = rotation3D(secondes, contenu.vitesseRotation);
  const entree = spring({ frame, fps, config: { damping: 16, stiffness: 140 } });
  const echelleEntree = interpolate(entree, [0, 1], [0.6, 1]);
  const modele = useModele(contenu);
  const texte = contenu.texte.trim();
  const entreeTexte = spring({ frame: frame - 5, fps, config: { damping: 15, stiffness: 160 } });
  void dureeImages;

  return (
    <AbsoluteFill style={{ backgroundColor: palette.fond, overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          backgroundImage: `radial-gradient(circle at 50% 42%, ${
            contenu.fond === "clair" ? "rgba(0,0,0,0.07)" : "rgba(255,255,255,0.14)"
          } 0%, rgba(0,0,0,0) 70%)`,
        }}
      />
      <ThreeCanvas
        width={width}
        height={height}
        shadows="percentage"
        dpr={1}
        gl={{ alpha: true, antialias: true }}
        camera={{ fov: 42, position: [0, 0.4, vertical ? 7.8 : 6.2] }}
        style={{ position: "absolute", inset: 0, backgroundColor: "transparent" }}
      >
        <ambientLight intensity={0.55} />
        <directionalLight
          position={[4, 6, 4]}
          intensity={2.4}
          castShadow={contenu.ombre}
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-bias={-0.0004}
        />
        <directionalLight position={[-5, 2, 3]} intensity={0.7} color={couleurs.clair} />
        <group
          position={[0, 0.55 + flottement3D(secondes), 0]}
          rotation={[rotation.x + INCLINAISON[contenu.forme], rotation.y, 0]}
          scale={echelleEntree}
        >
          {modele ? (
            <group scale={modele.echelle}>
              <primitive object={modele.objet} position={[-modele.centre[0], -modele.centre[1], -modele.centre[2]]} />
            </group>
          ) : (
            <mesh castShadow={contenu.ombre} scale={contenu.taille}>
              <GeometrieForme forme={contenu.forme} />
              <meshStandardMaterial color={palette.forme} roughness={0.35} metalness={0.1} flatShading />
            </mesh>
          )}
        </group>
        {contenu.ombre ? (
          <mesh position={[0, -1.35, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[30, 30]} />
            <shadowMaterial opacity={0.35} />
          </mesh>
        ) : null}
      </ThreeCanvas>
      {texte ? (
        <div
          style={{
            position: "absolute",
            left: width * 0.06,
            width: width * 0.88,
            top: vertical ? height * 0.68 : height * 0.7,
            textAlign: "center",
            perspective: 900,
          }}
        >
          <div
            style={{
              fontFamily: TEXTE,
              fontWeight: 900,
              // Taille pensée pour 1080 ou 1920 de large, ramenée à la composition réelle.
              fontSize: tailleTexte3D(texte, vertical) * (vertical ? width / 1080 : width / 1920),
              lineHeight: 1.05,
              letterSpacing: 2 * (vertical ? width / 1080 : width / 1920),
              textTransform: "uppercase",
              color: palette.texte,
              textShadow: epaisseurTexteCss(palette.epaisseurTexte),
              opacity: entreeTexte,
              transform: `rotateX(14deg) rotateY(${Math.sin(rotation.y) * 10}deg) scale(${interpolate(entreeTexte, [0, 1], [0.85, 1])})`,
              transformStyle: "preserve-3d",
            }}
          >
            {texte}
          </div>
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
