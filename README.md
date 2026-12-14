# montage-rendu

Rendu des vidéos de l'outil de montage de Max : Remotion + GitHub Actions, sans serveur ni carte.

- `src/projet.ts` : le format d'un projet (plans, sous-titres, sons, repères de temps, 9:16 ou 16:9) et sa vérification.
- `src/animations.tsx` : la bibliothèque d'animations du pack Décryptage et leurs réglages.
- `src/Montage.tsx` : transforme un projet en vidéo.
- `src/analyseSon.ts` : étape 8, détection des temps forts de la musique et des silences, alignement des coupes. Fonctions pures, testées par `scripts/test-analyse-son.mjs`.
- `src/clips.ts` : étape 11, candidats de clips depuis les parties parlées, les sous-titres et les temps forts, création d'un projet clip (même fichier, `debutSource`, sous-titres recalés) et changement de format. Fonctions pures, testées par `scripts/test-clips.mjs`. Le champ `recadrage` d'un plan (fond `plein`, `flou` ou `couleur`, décalage `x` et `y` du sujet) est dans `src/projet.ts` et rendu dans `src/Montage.tsx`.
- `src/styles.ts` : fiches de styles par niche. Étape 10, toutes les autres niches : pubs et commerce, documentaire et histoire, mariage, immobilier, fitness et santé, musique et clips, podcasts et interviews, voyage, animaux, finance et business, mode, enfants et famille, religion et inspiration, cinéma et séries, science et nature. 24 niches, 58 styles, 2 ou 3 styles par niche. Aucune nouvelle animation : la bibliothèque existante suffit. Dans Nouveau projet, une recherche filtre les niches et les styles.
- `editeur/` : l'éditeur sur téléphone. Feuille Projet : contrôle avant export, clips depuis une vidéo longue (segments proposés ou choisis à la main, chaque clip devient un projet séparé), changement de format en copie ou en place, coupes automatiques (musique et silences, analyse sur le téléphone), sous-titres automatiques, export. Depuis Mon espace, le bouton Clips d'une vidéo l'ouvre comme projet à découper. Le recadrage et le fond de chaque plan vidéo ou image se règlent dans Modifier.
- `serveur/` : le serveur MCP Studio Montage (étape 7), dont `align_cuts` (étape 8), `make_clips` et `change_format` (étape 11). L'analyse audio reste côté éditeur pour rester gratuite. Lire et écrire les projets demande `SUPABASE_SERVICE_ROLE_KEY` dans Vercel.
- `projets/` : projets d'exemple.
- `.github/workflows/rendu-projet.yml` : rend un projet et range le MP4 dans une release privée.

Étapes faites : 1 dépôt et rendu, 2 format du projet, 3 import et timeline, 4 fiches de styles, 5 images clés et effets, 6 sous-titres et contrôle, 7 export et serveur MCP, 8 coupes sur la musique et coupe des silences, 9 fiches de styles deuxième série, 10 toutes les niches et leurs styles (24 niches, 58 styles), 11 clips depuis une vidéo longue et changement de format (recadrage avec fond flouté, couleur du projet ou plein cadre, sujet décalable).

Vérifier un projet : `node scripts/verifier.mjs projets/exemple-decryptage.json`
Vérifier le style flash info : `node scripts/verifier.mjs projets/exemple-flash-info.json`
Vérifier un style de l'étape 10 : `node scripts/verifier.mjs projets/exemple-pub-directe.json`
Tester l'analyse du son : `node scripts/test-analyse-son.mjs`
Tester les clips et le recadrage : `node scripts/test-clips.mjs`
