#!/usr/bin/env bash
# Equivalente en Linux/macOS/Git Bash de run-backend-dev.ps1.
# Inicia PostgreSQL de desarrollo en Docker y el backend contra esa base.
set -euo pipefail

dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
config="$dir/.env.dev"
compose="$dir/compose.dev.yml"

[ -f "$config" ] || { echo "Falta database/.env.dev. Copia database/.env.dev.example y configura DB_PASSWORD." >&2; exit 1; }
command -v docker >/dev/null || { echo "No se encontró Docker. Instala e inicia Docker." >&2; exit 1; }

get() { grep -E "^$1=" "$config" | tail -n1 | cut -d= -f2- | tr -d '\r' | sed 's/^[[:space:]]*//;s/[[:space:]]*$//'; }
DB_NAME="$(get DB_NAME)"; DB_USER="$(get DB_USER)"; DB_PASSWORD="$(get DB_PASSWORD)"; DB_PORT="$(get DB_PORT)"

for k in DB_NAME DB_USER DB_PASSWORD DB_PORT; do
  [ -n "${!k}" ] || { echo "Falta $k en database/.env.dev." >&2; exit 1; }
done
[ "$DB_PASSWORD" != "cambia-esta-clave" ] || { echo "Cambia DB_PASSWORD en database/.env.dev antes de iniciar PostgreSQL." >&2; exit 1; }
[[ "$DB_PORT" =~ ^[0-9]+$ ]] && [ "$DB_PORT" -ge 1 ] && [ "$DB_PORT" -le 65535 ] \
  || { echo "DB_PORT debe ser un puerto TCP entre 1 y 65535." >&2; exit 1; }

docker compose --env-file "$config" -f "$compose" up -d --wait

# Las variables solo existen para este proceso; backend/.env no se modifica.
cd "$dir/../backend"
DB_HOST=127.0.0.1 DB_PORT="$DB_PORT" DB_NAME="$DB_NAME" DB_USER="$DB_USER" \
DB_PASSWORD="$DB_PASSWORD" DB_SSLMODE=disable SPRING_PROFILES_ACTIVE=dev \
  ./mvnw spring-boot:run
