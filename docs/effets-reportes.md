# Suppression du fond et suivi de mouvement (étape 12, partie reportée)

L'étape 12 demandait aussi la suppression du fond et le suivi de mouvement par
des modèles libres. Ils ne sont pas livrés, et voici pourquoi, honnêtement.

## Suppression du fond sans fond vert

Retirer le fond d'une vidéo filmée sans fond vert demande un modèle de
segmentation, par exemple MediaPipe Selfie Segmentation ou MODNet. Les deux
sont gratuits, mais les embarquer proprement demande :

- charger le modèle et son moteur dans l'éditeur ou dans le rendu, ce qui
  alourdit l'éditeur sur le téléphone de Max et ralentit chaque aperçu ;
- traiter chaque image de la vidéo, ce qui, sur un téléphone, prendrait très
  longtemps pour une vidéo de plus de quelques secondes ;
- vérifier le résultat sur de vraies vidéos de Max, ce qui n'a pas pu être
  fait pendant cette étape.

Livrer une version bancale qui découpe mal les cheveux et les mains ne sert à
rien. En attendant, le fond vert livré dans l'étape 12 couvre le cas propre :
filmer devant un mur vert ou bleu uni, ou un drap tendu bien éclairé, puis
retirer la couleur dans l'éditeur.

Voie future, quand Max voudra : un workflow GitHub Actions comme celui de la
stabilisation (`docs/stabilisation-et-bruit.md`), qui fait tourner un modèle
libre de suppression de fond sur le runner, gratuitement, et rend une vidéo
avec fond transparent ou fond remplacé, à réimporter dans l'éditeur. Le
téléphone ne calcule rien, seul le temps d'attente du workflow compte.

## Suivi de mouvement

Suivre un visage ou un objet pour y accrocher un texte ou un masque demande
soit un modèle de détection, soit OpenCV. OpenCV.js est très lourd à charger
sur un téléphone, et un modèle de visage pose les mêmes questions de poids et
de vérification que la suppression du fond.

En attendant, les images clés de l'étape 5 font le travail à la main : dans
Modifier, section Mouvement, le plan se déplace, grandit et tourne entre le
début et la fin. Pour suivre un sujet qui bouge lentement, deux images clés
suffisent souvent.

Voie future : la même que la suppression du fond, un workflow GitHub Actions
qui analyse la vidéo, suit le sujet et renvoie les positions image par image.
L'éditeur pourrait ensuite transformer ces positions en images clés du plan.
À décider avec Max après l'étape 12, selon le besoin réel.
