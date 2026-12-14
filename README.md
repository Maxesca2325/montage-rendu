# montage-rendu

Rendu des vidéos de l'outil de montage de Max : Remotion + GitHub Actions, sans serveur ni carte.

- `src/projet.ts` : le format d'un projet (plans, sous-titres, sons, repères de temps, 9:16 ou 16:9) et sa vérification.
- `src/animations.tsx` : la bibliothèque d'animations du pack Décryptage et leurs réglages.
- `src/Montage.tsx` : transforme un projet en vidéo.
- `src/analyseSon.ts` : étape 8, détection des temps forts de la musique et des silences, alignement des coupes. Fonctions pures, testées par `scripts/test-analyse-son.mjs`.
- `src/clips.ts` : étape 11, candidats de clips depuis les parties parlées, les sous-titres et les temps forts, création d'un projet clip (même fichier, `debutSource`, sous-titres recalés) et changement de format. Fonctions pures, testées par `scripts/test-clips.mjs`. Le champ `recadrage` d'un plan (fond `plein`, `flou` ou `couleur`, décalage `x` et `y` du sujet) est dans `src/projet.ts` et rendu dans `src/Montage.tsx`.
- `src/effetsAvances.ts` : étape 12, effets avancés. LUT nommées en recettes de filtres (cinéma chaud, cinéma froid, vintage, noir profond, vif, pastel, coucher de soleil, nuit bleue), masques de formes simples (rectangle, cercle, bande, bord doux, inversion) en dégradés CSS, fond vert par matrice de couleur SVG (couleur clé, tolérance, douceur, fond de remplacement). Les champs `lut`, `masque` et `fondVert` d'un plan sont dans `src/projet.ts`, le rendu dans `src/Montage.tsx`, les réglages dans le panneau Modifier de l'éditeur. Fonctions pures, testées par `scripts/test-effets-avances.mjs`.
- `docs/stabilisation-et-bruit.md` : étape 12, stabilisation et réduction de bruit par FFmpeg. Le workflow GitHub Actions exact y est prêt à poser dans `.github/workflows/stabiliser-video.yml` (l'agent de l'étape ne pouvait pas pousser de workflow), avec le mode d'emploi pour Max.
- `docs/effets-reportes.md` : étape 12, suppression du fond sans fond vert et suivi de mouvement reportés, avec les raisons et la voie future gratuite par GitHub Actions.
- `src/styles.ts` : fiches de styles par niche. Étape 10, toutes les autres niches : pubs et commerce, documentaire et histoire, mariage, immobilier, fitness et santé, musique et clips, podcasts et interviews, voyage, animaux, finance et business, mode, enfants et famille, religion et inspiration, cinéma et séries, science et nature. 24 niches, 58 styles, 2 ou 3 styles par niche. Aucune nouvelle animation : la bibliothèque existante suffit. Dans Nouveau projet, une recherche filtre les niches et les styles.
- `editeur/` : l'éditeur sur téléphone. Feuille Projet : contrôle avant export, clips depuis une vidéo longue (segments proposés ou choisis à la main, chaque clip devient un projet séparé), changement de format en copie ou en place, coupes automatiques (musique et silences, analyse sur le téléphone), sous-titres automatiques, export. Depuis Mon espace, le bouton Clips d'une vidéo l'ouvre comme projet à découper. Le recadrage et le fond de chaque plan vidéo ou image se règlent dans Modifier.
- `serveur/` : le serveur MCP Studio Montage (étape 7), dont `align_cuts` (étape 8), `make_clips` et `change_format` (étape 11), `set_plan_effects` (étape 12). L'analyse audio reste côté éditeur pour rester gratuite. Lire et écrire les projets demande `SUPABASE_SERVICE_ROLE_KEY` dans Vercel.
- `projets/` : projets d'exemple.
- `.github/workflows/rendu-projet.yml` : rend un projet et range le MP4 dans une release privée.

Étapes faites : 1 dépôt et rendu, 2 format du projet, 3 import et timeline, 4 fiches de styles, 5 images clés et effets, 6 sous-titres et contrôle, 7 export et serveur MCP, 8 coupes sur la musique et coupe des silences, 9 fiches de styles deuxième série, 10 toutes les niches et leurs styles (24 niches, 58 styles), 11 clips depuis une vidéo longue et changement de format (recadrage avec fond flouté, couleur du projet ou plein cadre, sujet décalable), 12 effets avancés (LUT nommées, masques rectangle, cercle et bande avec bord doux et inversion, fond vert avec couleur clé, tolérance, douceur et fond de remplacement, outil MCP `set_plan_effects` ; stabilisation et réduction de bruit préparées en workflow FFmpeg dans `docs/`, suppression du fond par modèle et suivi de mouvement reportés, voir `docs/effets-reportes.md`).

Vérifier un projet : `node scripts/verifier.mjs projets/exemple-decryptage.json`
Vérifier le style flash info : `node scripts/verifier.mjs projets/exemple-flash-info.json`
Vérifier un style de l'étape 10 : `node scripts/verifier.mjs projets/exemple-pub-directe.json`
Tester l'analyse du son : `node scripts/test-analyse-son.mjs`
Tester les clips et le recadrage : `node scripts/test-clips.mjs`
Vérifier les effets avancés : `node scripts/verifier.mjs projets/exemple-effets-avances.json`
Tester les effets avancés : `node scripts/test-effets-avances.mjs`
