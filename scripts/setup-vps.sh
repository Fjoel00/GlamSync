#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# GlamSync / AlmeriaBeauty — Instalador de Producción para VPS Ubuntu 24.04
# Configura Docker, Firewall UFW (solo 22/80/443), Fail2ban y .env seguro
# para https://app.almeriabeauty.es con HTTPS automático (Caddy + Let's Encrypt).
# ==============================================================================

DOMAIN="${1:-app.almeriabeauty.es}"
APP_DIR="/opt/glamsync"

echo "=== 1. Actualizando sistema e instalando seguridad básica (UFW + Fail2ban) ==="
apt-get update -y
apt-get install -y ca-certificates curl gnupg git ufw fail2ban openssl

echo "=== 2. Configurando Firewall UFW (solo SSH 22, HTTP 80, HTTPS 443) ==="
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable
systemctl enable --now fail2ban

echo "=== 3. Instalando Docker Engine + Docker Compose Plugin ==="
if ! command -v docker >/dev/null 2>&1; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo \
    "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu \
    $(. /etc/os-release && echo "$VERSION_CODENAME") stable" > /etc/apt/sources.list.d/docker.list
  apt-get update -y
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi

echo "=== 4. Preparando .env de producción en ${APP_DIR} ==="
mkdir -p "${APP_DIR}"
cd "${APP_DIR}"

if [ ! -f ".env" ]; then
  DB_PASS="$(openssl rand -hex 24)"
  JWT_SEC="$(openssl rand -hex 32)"
  cat > .env <<EOF
POSTGRES_USER=almeria
POSTGRES_PASSWORD=${DB_PASS}
POSTGRES_DB=almeriabeauty_db
JWT_SECRET=${JWT_SEC}
CADDY_ADDRESS=${DOMAIN}
PUBLIC_APP_URL=https://${DOMAIN}
ALLOWED_ORIGINS=https://${DOMAIN}
HTTP_PORT=80
HTTPS_PORT=443
LOAD_DEMO_DATA=false
VITE_SHOW_DEMO_LOGIN=false
SMTP_HOST=smtp.resend.com
SMTP_PORT=465
SMTP_USER=resend
SMTP_PASS=
SMTP_FROM="AlmeriaBeauty <comprobantes@almeriabeauty.es>"
BACKUP_RETENTION_DAYS=30
EOF
  chmod 600 .env
  echo "Archivo .env seguro generado en ${APP_DIR}/.env (permisos 600)."
else
  echo "Ya existe ${APP_DIR}/.env; no se sobreescribe."
fi

if [ -f "docker-compose.yml" ]; then
  echo "=== 5. Construyendo y levantando GlamSync con HTTPS en https://${DOMAIN} ==="
  docker compose up -d --build
  docker compose ps
  echo ""
  echo "LISTO! Verifica https://${DOMAIN} en tu navegador."
  echo "Siguiente paso: crea los usuarios reales con 'docker compose exec backend ... npm run users:provision'."
else
  echo "Clona tu repo privado en ${APP_DIR} y vuelve a ejecutar este script."
fi
