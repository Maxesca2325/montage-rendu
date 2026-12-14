#!/usr/bin/env bash
# Étape 14 : installe le service de rendu Studio Montage sur un serveur
# Oracle gratuit toujours allumé, Ubuntu LTS, Arm ou x86.
# À lancer par Max en SSH, depuis le dépôt cloné. Aucun secret dans ce script.
set -euo pipefail

DOSSIER="${DOSSIER:-/opt/studio-montage}"
UTILISATEUR="${UTILISATEUR:-montage}"

echo "Mise à jour du système et outils de base"
sudo apt-get update
sudo apt-get install -y ca-certificates curl git ffmpeg unattended-upgrades

echo "Mises à jour de sécurité automatiques"
sudo dpkg-reconfigure -f noninteractive unattended-upgrades || true

if ! command -v node >/dev/null 2>&1; then
  echo "Installation de Node 22"
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
node --version

echo "Utilisateur de service sans connexion"
if ! id "$UTILISATEUR" >/dev/null 2>&1; then
  sudo useradd --system --home "$DOSSIER" --shell /usr/sbin/nologin "$UTILISATEUR"
fi

echo "Dépôt dans $DOSSIER"
if [ ! -d "$DOSSIER/.git" ]; then
  echo "Clone le dépôt privé toi-même avec ton jeton en lecture seule, par exemple :"
  echo "  sudo git clone https://github.com/Maxesca2325/montage-rendu.git $DOSSIER"
  echo "Puis relance ce script."
  exit 1
fi

cd "$DOSSIER"
sudo chown -R "$UTILISATEUR:$UTILISATEUR" "$DOSSIER"
sudo -u "$UTILISATEUR" npm install --no-audit --no-fund
sudo -u "$UTILISATEUR" npx remotion browser ensure || true

echo "Fichier de variables, à remplir à la main"
sudo mkdir -p /etc/studio-montage
if [ ! -f /etc/studio-montage/rendu.env ]; then
  sudo tee /etc/studio-montage/rendu.env >/dev/null <<'ENV'
PORT=8787
RENDU_JETON=
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
ENV
  sudo chmod 600 /etc/studio-montage/rendu.env
  echo "Remplis /etc/studio-montage/rendu.env avant de démarrer le service."
fi

echo "Service systemd"
sudo cp docs/oracle/studio-montage-rendu.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable studio-montage-rendu
echo "Quand rendu.env est rempli : sudo systemctl start studio-montage-rendu"
echo "Journal : journalctl -u studio-montage-rendu -f"
