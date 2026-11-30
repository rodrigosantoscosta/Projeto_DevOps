#!/usr/bin/env bash
set -euo pipefail

# Garante PATH completo mesmo em sessoes SSH nao-interativas (ex.: Termux -> WSL)
if [[ -d "$HOME/.local/bin" && ":$PATH:" != *":$HOME/.local/bin:"* ]]; then
  export PATH="$HOME/.local/bin:$PATH"
fi
if [[ -s "$HOME/.nvm/nvm.sh" ]]; then
  # shellcheck disable=SC1091
  source "$HOME/.nvm/nvm.sh"
fi

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
EXTRACTOR_DIR="$ROOT_DIR/services/pdf-extractor"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"

LOG_DIR="${TMPDIR:-/tmp}"
EXTRACTOR_LOG="$LOG_DIR/projeto-devops-extractor.log"
BACKEND_LOG="$LOG_DIR/projeto-devops-backend.log"

EXTRACTOR_PID=""
BACKEND_PID=""

log_info() { printf '[INFO] %s\n' "$1"; }
log_ok()   { printf '[OK] %s\n' "$1"; }
log_warn() { printf '[AVISO] %s\n' "$1"; }
log_fail() { printf '[FALHA] %s\n' "$1" >&2; }

cleanup() {
  local exit_code=$?
  printf '\n'
  if [[ -n "$BACKEND_PID" ]] && kill -0 "$BACKEND_PID" 2>/dev/null; then
    log_info "Encerrando Backend (PID $BACKEND_PID)..."
    kill "$BACKEND_PID" 2>/dev/null || true
    wait "$BACKEND_PID" 2>/dev/null || true
  fi
  if [[ -n "$EXTRACTOR_PID" ]] && kill -0 "$EXTRACTOR_PID" 2>/dev/null; then
    log_info "Encerrando Extrator PDF (PID $EXTRACTOR_PID)..."
    kill "$EXTRACTOR_PID" 2>/dev/null || true
    wait "$EXTRACTOR_PID" 2>/dev/null || true
  fi
  exit "$exit_code"
}

trap cleanup EXIT INT TERM

is_port_open() {
  local host="$1"
  local port="$2"
  if command -v python3 >/dev/null 2>&1; then
    python3 -c "import socket, sys; s = socket.socket(); s.settimeout(1.0); sys.exit(0 if s.connect_ex(('$host', $port)) == 0 else 1)" 2>/dev/null
    return $?
  fi
  (echo >/dev/tcp/"$host"/"$port") >/dev/null 2>&1
}

wait_for_http() {
  local url="$1"
  local label="$2"
  local retries="${3:-30}"
  local i=0
  while (( i < retries )); do
    if python3 -c "import urllib.request, sys; urllib.request.urlopen('$url', timeout=2)" >/dev/null 2>&1; then
      log_ok "$label pronto ($url)"
      return 0
    fi
    sleep 1
    ((i++))
  done
  log_fail "$label nao respondeu em $url"
  return 1
}

require_cmd() {
  local cmd="$1"
  local hint="$2"
  if ! command -v "$cmd" >/dev/null 2>&1; then
    log_fail "Comando '$cmd' nao encontrado. $hint"
    exit 1
  fi
}

log_info "Validando ferramentas basicas..."
require_cmd node "Instale Node.js 20+ antes de continuar."
require_cmd npm "Instale npm antes de continuar."
require_cmd python3 "Instale Python 3.12+ e python3-venv antes de continuar."

# Se houver containers conflitantes de app rodando via Docker Compose no WSL, libera as portas mantendo o postgres
if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
  running_services="$(cd "$ROOT_DIR" && docker compose ps --services --filter status=running 2>/dev/null || true)"
  if echo "$running_services" | grep -Eq '^(backend|frontend|pdf-extractor)$'; then
    log_warn "Containers de aplicacao em execucao detectados no Docker. Parando backend/frontend/pdf-extractor para rodar nativamente..."
    (cd "$ROOT_DIR" && docker compose stop backend frontend pdf-extractor >/dev/null)
  fi
fi

# 1. Garantir PostgreSQL ativo na porta 5432
if is_port_open 127.0.0.1 5432; then
  log_ok "PostgreSQL ja esta ativo em 127.0.0.1:5432"
else
  if [[ -x /etc/init.d/postgresql ]]; then
    log_info "Iniciando servico PostgreSQL local..."
    if [[ "$(id -u)" -eq 0 ]]; then
      service postgresql start
    else
      sudo service postgresql start
    fi
    if command -v psql >/dev/null 2>&1; then
      if [[ "$(id -u)" -eq 0 ]]; then
        su - postgres -c "psql -tAc \"SELECT 1 FROM pg_roles WHERE rolname='devops'\"" | grep -q 1 || \
          su - postgres -c "psql -c \"CREATE USER devops WITH PASSWORD 'devops_local_change_me';\""
        su - postgres -c "psql -tAc \"SELECT 1 FROM pg_database WHERE datname='projeto_devops'\"" | grep -q 1 || \
          su - postgres -c "psql -c \"CREATE DATABASE projeto_devops OWNER devops;\""
      else
        sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='devops'" | grep -q 1 || \
          sudo -u postgres psql -c "CREATE USER devops WITH PASSWORD 'devops_local_change_me';"
        sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='projeto_devops'" | grep -q 1 || \
          sudo -u postgres psql -c "CREATE DATABASE projeto_devops OWNER devops;"
      fi
    fi
  elif command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
    log_info "PostgreSQL local nao instalado; subindo apenas o servico 'postgres' via Docker Compose..."
    (cd "$ROOT_DIR" && docker compose up -d postgres)
  else
    log_fail "PostgreSQL nao esta rodando na porta 5432 e nao foi possivel iniciar automaticamente."
    exit 1
  fi

  for _ in $(seq 1 30); do
    if is_port_open 127.0.0.1 5432; then
      break
    fi
    sleep 1
  done
  if ! is_port_open 127.0.0.1 5432; then
    log_fail "PostgreSQL nao ficou acessivel em 127.0.0.1:5432."
    exit 1
  fi
  log_ok "PostgreSQL ativo em 127.0.0.1:5432"
fi

# 2. Garantir backend/.env configurado para execucao local
if [[ ! -f "$BACKEND_DIR/.env" ]]; then
  log_info "Criando backend/.env padrao para execucao local..."
  cat <<'EOF' > "$BACKEND_DIR/.env"
DATABASE_URL="postgresql://devops:devops_local_change_me@localhost:5432/projeto_devops?schema=public"
PORT=3001
EXTRACTOR_URL="http://127.0.0.1:8000"
CORS_ORIGIN="http://localhost:3000"
EOF
fi

set -a
# shellcheck disable=SC1091
source "$BACKEND_DIR/.env"
set +a

# 3. Preparar ambiente virtual Python Linux sem sobrescrever .venv do Windows (se existir em /mnt/...)
if [[ -x "$EXTRACTOR_DIR/.venv/bin/python" ]]; then
  VENV_DIR="$EXTRACTOR_DIR/.venv"
elif [[ -d "$EXTRACTOR_DIR/.venv/Scripts" ]]; then
  VENV_DIR="$EXTRACTOR_DIR/venv"
else
  VENV_DIR="$EXTRACTOR_DIR/.venv"
fi

if [[ ! -x "$VENV_DIR/bin/python" ]]; then
  log_info "Criando ambiente virtual Python em ${VENV_DIR#"$ROOT_DIR/"}"
  python3 -m venv "$VENV_DIR"
fi

if ! "$VENV_DIR/bin/python" -c "import fastapi, uvicorn, pdfplumber, fitz, rapidocr_onnxruntime" >/dev/null 2>&1; then
  log_info "Instalando dependencias do Extrator PDF..."
  "$VENV_DIR/bin/pip" install --upgrade pip
  "$VENV_DIR/bin/pip" install -r "$EXTRACTOR_DIR/requirements.txt"
fi
log_ok "Extrator PDF pronto (${VENV_DIR#"$ROOT_DIR/"})"

# 4. Preparar Backend (Node.js + Prisma + Build + Migrations)
if [[ ! -d "$BACKEND_DIR/node_modules" ]]; then
  log_info "Instalando dependencias do Backend..."
  (cd "$BACKEND_DIR" && npm install)
fi

if ! ls "$BACKEND_DIR"/node_modules/.prisma/client/libquery_engine-*.so.node >/dev/null 2>&1; then
  log_info "Gerando Prisma Client para Linux..."
  (cd "$BACKEND_DIR" && npx prisma generate)
fi

log_info "Aplicando migrations Prisma..."
(cd "$BACKEND_DIR" && npx prisma migrate deploy)

if [[ ! -f "$BACKEND_DIR/dist/main.js" ]] || [[ -n "$(find "$BACKEND_DIR/src" -type f -newer "$BACKEND_DIR/dist/main.js" 2>/dev/null | head -n 1)" ]]; then
  log_info "Compilando Backend NestJS..."
  (cd "$BACKEND_DIR" && npm run build)
fi
log_ok "Backend pronto"

# 5. Preparar Frontend (garantir binarios Linux do esbuild/rollup em caso de pasta compartilhada com Windows)
if [[ ! -d "$FRONTEND_DIR/node_modules" ]] || ! (cd "$FRONTEND_DIR" && node -e "import('esbuild').then(m => m.build({stdin:{contents:'export default 1',loader:'js'},write:false})).catch(() => process.exit(1))" >/dev/null 2>&1); then
  log_info "Instalando/ajustando dependencias Linux do Frontend..."
  (cd "$FRONTEND_DIR" && npm install)
fi
log_ok "Frontend pronto"

# 6. Verificar portas antes de subir os servicos
for check_port in 8000 3001 3000; do
  if is_port_open 127.0.0.1 "$check_port"; then
    log_fail "A porta $check_port ja esta em uso em 127.0.0.1. Encerre o processo que ocupa a porta antes de rodar este script."
    exit 1
  fi
done

# 7. Subir Extrator PDF -> Backend -> Frontend
log_info "Iniciando Extrator PDF em http://127.0.0.1:8000 ..."
(
  cd "$EXTRACTOR_DIR"
  exec "$VENV_DIR/bin/uvicorn" app.main:app --host 127.0.0.1 --port 8000
) > "$EXTRACTOR_LOG" 2>&1 &
EXTRACTOR_PID=$!
wait_for_http "http://127.0.0.1:8000/health" "Extrator PDF" 30 || {
  tail -n 30 "$EXTRACTOR_LOG" >&2 || true
  exit 1
}

log_info "Iniciando Backend NestJS em http://0.0.0.0:${PORT:-3001} ..."
(
  cd "$BACKEND_DIR"
  exec node dist/main.js
) > "$BACKEND_LOG" 2>&1 &
BACKEND_PID=$!
wait_for_http "http://127.0.0.1:${PORT:-3001}/health" "Backend NestJS" 30 || {
  tail -n 30 "$BACKEND_LOG" >&2 || true
  exit 1
}

TAILSCALE_IP=""
if command -v tailscale >/dev/null 2>&1; then
  TAILSCALE_IP="$(tailscale ip -4 2>/dev/null | head -n 1 || true)"
elif command -v tailscale.exe >/dev/null 2>&1; then
  TAILSCALE_IP="$(tailscale.exe ip -4 2>/dev/null | tr -d '\r' | head -n 1 || true)"
fi

printf '\n'
log_ok "Servicos de backend ativos!"
log_info "Frontend Local: http://localhost:3000"
if [[ -n "$TAILSCALE_IP" ]]; then
  log_info "Tailscale IP detectado: http://${TAILSCALE_IP}:3000"
fi
log_info "Logs -> Extrator: $EXTRACTOR_LOG | Backend: $BACKEND_LOG"
log_info "Iniciando Frontend Vite (Ctrl+C encerra todos os servicos)..."
printf '\n'

cd "$FRONTEND_DIR"
npm run dev
