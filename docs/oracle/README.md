# Étape 14 : passage sur Oracle, préparation

But : quand le compte Oracle de Max passe la vérification, le rendu MP4 quitte
GitHub Actions pour un serveur Oracle gratuit toujours allumé. Le serveur MCP
et l'éditeur restent sur Vercel, le stockage reste sur Supabase. Seul le rendu
change de maison, donc aucun projet ni aucun rush ne bouge.

## Ce que Max doit faire lui-même

1. Créer le compte Oracle Cloud à son nom, avec sa carte pour la vérification.
   Personne d'autre ne peut le faire à sa place. Choisir la région la plus
   proche proposée à l'inscription, elle ne se change pas après.
2. Créer une instance gratuite toujours allumée, forme Arm Ampere A1, dans la
   limite gratuite du compte. La passation vise 2 processeurs et 12 Go de
   mémoire. Ubuntu LTS comme image. Garder la clé SSH téléchargée à la
   création, elle ne se retélécharge pas.
3. Ouvrir seulement le port SSH dans le pare-feu Oracle au départ. Le service
   de rendu écoute en local derrière un tunnel ou un reverse proxy HTTPS,
   jamais en clair sur internet.
4. Se connecter en SSH et lancer `docs/oracle/installer.sh` depuis le dépôt
   cloné. Le script installe Node 22, FFmpeg, Chromium pour Remotion, clone
   le dépôt privé avec un jeton en lecture seule donné par Max sur le serveur
   seulement, installe les dépendances et pose le service systemd.
5. Remplir `/etc/studio-montage/rendu.env` sur le serveur, à la main, avec les
   variables listées plus bas. Aucune valeur dans le dépôt ni dans le chat.
6. Lancer le test de rendu décrit plus bas, comparer le MP4 avec un rendu
   GitHub Actions du même projet, puis basculer comme décrit dans le plan.

## Variables, par leur nom seulement

- `PORT` : port local du service de rendu.
- `RENDU_JETON` : jeton partagé entre le serveur MCP et le service de rendu.
  Max le crée sur le serveur, le copie dans Vercel lui-même, jamais dans le chat.
- `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` : mêmes valeurs que dans Vercel,
  pour lire les projets et déposer les MP4 rendus.
- `GITHUB_TOKEN` : seulement si le service doit encore lire le dépôt privé ou
  publier des releases pendant la transition. À retirer après la bascule.

## Plan de bascule depuis GitHub Actions

1. Le service Oracle rend en parallèle, sans rien changer pour Max. Chaque
   export part aux deux endroits sur un projet d'essai, on compare durée,
   poids et image.
2. Quand les rendus Oracle sont bons, le serveur MCP envoie les exports au
   service Oracle en premier, GitHub Actions reste le secours si Oracle ne
   répond pas.
3. Après une période sans échec, GitHub Actions ne sert plus qu'aux workflows
   ponctuels, par exemple la stabilisation FFmpeg de l'étape 12.
4. Retour arrière : remettre GitHub Actions en premier dans le serveur MCP.
   Aucune donnée à déplacer, les projets et les MP4 vivent dans Supabase.

## Test de rendu sur le serveur

```bash
cd /opt/studio-montage
node scripts/verifier.mjs projets/exemple-decryptage.json
npx remotion render Montage /tmp/test-oracle.mp4 --props=projets/exemple-decryptage.json
ls -lh /tmp/test-oracle.mp4
```

Le test est bon si le MP4 existe, se lit, et montre la même vidéo que le rendu
GitHub Actions du même exemple. Noter le temps de rendu dans ce fichier après
la première mesure réelle, aucun chiffre avant de l'avoir mesuré.

## Limites honnêtes

- Rien n'est testé sur un vrai serveur Oracle : le compte n'existe pas encore.
- Les limites gratuites Oracle peuvent changer. Vérifier au moment de créer
  l'instance que la forme choisie reste dans l'offre gratuite toujours allumée.
- Un serveur toujours allumé demande des mises à jour système régulières.
  Le script pose les mises à jour de sécurité automatiques d'Ubuntu.
- Remotion reste en licence gratuite pour Max seul. Si l'outil sert un jour à
  des clients ou au public, revoir la licence avant la bascule.
