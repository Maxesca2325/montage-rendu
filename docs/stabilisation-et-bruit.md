# Stabilisation et réduction de bruit (étape 12, partie reportée)

Ces deux effets demandent FFmpeg sur la vidéo source, avant le montage. Ils ne
peuvent pas se faire proprement dans le navigateur du téléphone ni dans le
rendu Remotion : le rendu lit la vidéo telle quelle, il ne la réécrit pas.

La voie gratuite prévue est un workflow GitHub Actions, comme le rendu. Le
workflow exact est ci-dessous. Il n'est pas encore dans `.github/workflows/`
parce que l'agent qui a préparé l'étape 12 ne peut pas pousser de workflow :
c'est Lucas qui doit le poser, tel quel, dans
`.github/workflows/stabiliser-video.yml`, puis le lancer à la main depuis
l'onglet Actions de GitHub.

## Comment ça marchera pour Max

1. Dans GitHub, onglet Actions, workflow « Stabiliser et nettoyer une vidéo »,
   bouton Run workflow.
2. Coller le lien public de la vidéo à traiter (un lien signé du stockage
   convient, il doit rester valable le temps du traitement), cocher
   stabilisation et réduction de bruit selon le besoin.
3. Quand le workflow finit, télécharger le fichier `video-traitee.mp4` dans
   les artefacts du run, puis l'importer dans l'éditeur comme une vidéo
   normale. La vidéo d'origine n'est jamais modifiée ni supprimée.

## Ce que fait le workflow

- Stabilisation : `vidstabdetect` puis `vidstabtransform` de FFmpeg, en deux
  passes, si le FFmpeg du runner les contient. Sinon, repli sur le filtre
  `deshake`, plus simple. Le workflow choisit tout seul et écrit dans le
  journal lequel il a utilisé.
- Réduction de bruit image : filtre `hqdn3d`, réglage doux qui garde les
  détails du visage.
- Réduction de bruit son : filtre `afftdn`, seulement si la case son est
  cochée.
- Le son d'origine est recopié sans réencodage quand le bruit son est décoché.
- Aucun secret, aucun service payant : les runners GitHub Actions du dépôt
  font le travail, comme pour le rendu.

Limites honnêtes : la stabilisation recadre un peu l'image pour cacher les
bords, une vidéo très secouée restera secouée, et le traitement prend du
temps sur une longue vidéo. Le lien de la vidéo doit être accessible depuis
GitHub, donc public ou signé.

## Le workflow exact à poser

Fichier : `.github/workflows/stabiliser-video.yml`

```yaml
name: Stabiliser et nettoyer une vidéo

on:
  workflow_dispatch:
    inputs:
      url_video:
        description: "Lien public ou signé de la vidéo à traiter"
        required: true
        type: string
      stabiliser:
        description: "Stabiliser l'image"
        required: true
        default: true
        type: boolean
      reduire_bruit_image:
        description: "Réduire le bruit de l'image"
        required: true
        default: true
        type: boolean
      reduire_bruit_son:
        description: "Réduire le bruit du son"
        required: true
        default: false
        type: boolean

permissions:
  contents: read

jobs:
  traiter:
    runs-on: ubuntu-latest
    steps:
      - name: Installer FFmpeg
        run: |
          sudo apt-get update
          sudo apt-get install -y ffmpeg
          ffmpeg -version | head -1

      - name: Télécharger la vidéo
        env:
          URL_VIDEO: ${{ inputs.url_video }}
        run: |
          case "$URL_VIDEO" in
            https://*) ;;
            *) echo "Le lien doit commencer par https://"; exit 1 ;;
          esac
          curl -fL --max-time 900 -o entree.mp4 "$URL_VIDEO"
          ls -lh entree.mp4

      - name: Préparer les filtres image
        id: filtres
        env:
          STABILISER: ${{ inputs.stabiliser }}
          BRUIT_IMAGE: ${{ inputs.reduire_bruit_image }}
        run: |
          FILTRES=""
          if [ "$STABILISER" = "true" ]; then
            if ffmpeg -hide_banner -filters | grep -q vidstabdetect; then
              echo "Stabilisation en deux passes (vidstab)."
              ffmpeg -y -i entree.mp4 -vf vidstabdetect=shakiness=5:accuracy=15:result=transforms.trf -f null -
              FILTRES="vidstabtransform=input=transforms.trf:smoothing=30:crop=black,unsharp=5:5:0.8:3:3:0.4"
            else
              echo "vidstab absent de ce FFmpeg, repli sur deshake."
              FILTRES="deshake"
            fi
          fi
          if [ "$BRUIT_IMAGE" = "true" ]; then
            if [ -n "$FILTRES" ]; then FILTRES="$FILTRES,"; fi
            FILTRES="${FILTRES}hqdn3d=1.5:1.5:6:6"
          fi
          echo "filtres=$FILTRES" >> "$GITHUB_OUTPUT"
          echo "Filtres image : ${FILTRES:-aucun}"

      - name: Traiter la vidéo
        env:
          FILTRES: ${{ steps.filtres.outputs.filtres }}
          BRUIT_SON: ${{ inputs.reduire_bruit_son }}
        run: |
          if [ -n "$FILTRES" ]; then VF=(-vf "$FILTRES"); else VF=(); fi
          if [ "$BRUIT_SON" = "true" ]; then
            ffmpeg -y -i entree.mp4 "${VF[@]}" -af afftdn=nf=-25 -c:v libx264 -preset medium -crf 18 -c:a aac -b:a 160k video-traitee.mp4
          else
            ffmpeg -y -i entree.mp4 "${VF[@]}" -c:v libx264 -preset medium -crf 18 -c:a copy video-traitee.mp4
          fi
          ls -lh video-traitee.mp4

      - name: Garder la vidéo traitée
        uses: actions/upload-artifact@v4
        with:
          name: video-traitee
          path: video-traitee.mp4
          retention-days: 7
```

Après le premier run réussi, l'étape suivante serait de lancer ce workflow
depuis l'éditeur ou le serveur MCP, comme le rendu. Ce n'est pas fait dans
l'étape 12 : le workflow doit d'abord exister sur GitHub et être éprouvé avec
une vraie vidéo de Max.
