# montage-rendu

Rendu des vidéos de l'outil de montage de Max : Remotion + GitHub Actions, sans serveur ni carte.

- `src/projet.ts` : le format d'un projet (plans, sous-titres, sons, 9:16 ou 16:9) et sa vérification.
- `src/animations.tsx` : la bibliothèque d'animations du pack Décryptage et leurs réglages.
- `src/Montage.tsx` : transforme un projet en vidéo.
- `projets/` : projets d'exemple.
- `.github/workflows/rendu-projet.yml` : rend un projet et range le MP4 dans une release privée.

Vérifier un projet : `node scripts/verifier.mjs projets/exemple-decryptage.json`
