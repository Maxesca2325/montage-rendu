# montage-rendu

Rendu des vidéos de l'outil de montage de Max : Remotion + GitHub Actions, sans serveur ni carte.

- `src/projet.ts` : le format d'un projet (plans, sous-titres, sons, repères de temps, 9:16 ou 16:9) et sa vérification.
- `src/animations.tsx` : la bibliothèque d'animations du pack Décryptage et leurs réglages.
- `src/Montage.tsx` : transforme un projet en vidéo.
- `src/analyseSon.ts` : étape 8, détection des temps forts de la musique et des silences, alignement des coupes. Fonctions pures, testées par `scripts/test-analyse-son.mjs`.
- `src/styles.ts` : fiches de styles par niche. Étape 10, toutes les autres niches : pubs et commerce, documentaire et histoire, mariage, immobilier, fitness et santé, musique et clips, podcasts et interviews, voyage, animaux, finance et business, mode, enfants et famille, religion et inspiration, cinéma et séries, science et nature. 24 niches, 58 styles, 2 ou 3 styles par niche. Aucune nouvelle animation : la bibliothèque existante suffit. Dans Nouveau projet, une recherche filtre les niches et les styles.
- `editeur/` : l'éditeur sur téléphone. Feuille Projet : contrôle avant export, coupes automatiques (musique et silences, analyse sur le téléphone), sous-titres automatiques, export.
- `serveur/` : le serveur MCP Studio Montage (étape 7), dont l'outil `align_cuts` qui aligne les coupes sur les repères posés par l'éditeur. L'analyse audio reste côté éditeur pour rester gratuite.
- `projets/` : projets d'exemple.
- `.github/workflows/rendu-projet.yml` : rend un projet et range le MP4 dans une release privée.

Étapes faites : 1 dépôt et rendu, 2 format du projet, 3 import et timeline, 4 fiches de styles, 5 images clés et effets, 6 sous-titres et contrôle, 7 export et serveur MCP, 8 coupes sur la musique et coupe des silences, 9 fiches de styles deuxième série, 10 toutes les niches et leurs styles (24 niches, 58 styles).

Vérifier un projet : `node scripts/verifier.mjs projets/exemple-decryptage.json`
Vérifier le style flash info : `node scripts/verifier.mjs projets/exemple-flash-info.json`
Vérifier un style de l'étape 10 : `node scripts/verifier.mjs projets/exemple-pub-directe.json`
Tester l'analyse du son : `node scripts/test-analyse-son.mjs`
