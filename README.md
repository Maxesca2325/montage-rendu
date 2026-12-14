# montage-rendu

Rendu des vidéos de l'outil de montage de Max : Remotion + GitHub Actions, sans serveur ni carte.

- `src/projet.ts` : le format d'un projet (plans, sous-titres, sons, repères de temps, 9:16 ou 16:9) et sa vérification.
- `src/animations.tsx` : la bibliothèque d'animations du pack Décryptage et leurs réglages.
- `src/Montage.tsx` : transforme un projet en vidéo.
- `src/analyseSon.ts` : étape 8, détection des temps forts de la musique et des silences, alignement des coupes. Fonctions pures, testées par `scripts/test-analyse-son.mjs`.
- `src/styles.ts` : fiches de styles par niche. Étape 9, deuxième série YouTube : gaming, vlog et tests tech passent à 3 styles, nouvelles niches sport, humour et actualités avec 3 styles chacune. 9 niches, 24 styles. Compteurs par `fiche-chiffre`, zooms par images clés, effets son par calques son : aucune nouvelle animation.
- `editeur/` : l'éditeur sur téléphone. Feuille Projet : contrôle avant export, coupes automatiques (musique et silences, analyse sur le téléphone), sous-titres automatiques, export.
- `serveur/` : le serveur MCP Studio Montage (étape 7), dont l'outil `align_cuts` qui aligne les coupes sur les repères posés par l'éditeur. L'analyse audio reste côté éditeur pour rester gratuite.
- `projets/` : projets d'exemple.
- `.github/workflows/rendu-projet.yml` : rend un projet et range le MP4 dans une release privée.

Étapes faites : 1 dépôt et rendu, 2 format du projet, 3 import et timeline, 4 fiches de styles, 5 images clés et effets, 6 sous-titres et contrôle, 7 export et serveur MCP, 8 coupes sur la musique et coupe des silences, 9 fiches de styles deuxième série.

Vérifier un projet : `node scripts/verifier.mjs projets/exemple-decryptage.json`
Vérifier le nouveau style flash info : `node scripts/verifier.mjs projets/exemple-flash-info.json`
Tester l'analyse du son : `node scripts/test-analyse-son.mjs`
