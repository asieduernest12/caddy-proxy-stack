#!/usr/bin/env bash
# Smoke test for the root stack. Discovers Caddy's Docker-assigned host port
# unless HTTP_PORT or an explicit port argument is provided.
#
# Usage: ./scripts/smoke-test.sh [port]
set -euo pipefail

COMPOSE_FILES=(-f docker-compose.local.yml)

caddy_id=$(docker compose "${COMPOSE_FILES[@]}" ps -q caddy 2>/dev/null | head -n1 || true)
PROJECT="${COMPOSE_PROJECT_NAME:-}"
if [[ -n "$caddy_id" ]]; then
  PROJECT=$(docker inspect -f '{{ index .Config.Labels "com.docker.compose.project" }}' "$caddy_id" 2>/dev/null || true)
fi
PROJECT=${PROJECT:-$(basename "$PWD" | tr '[:upper:]' '[:lower:]' | sed 's/[^a-z0-9_-]/-/g')}

PORT="${1:-${HTTP_PORT:-}}"
if [[ -z "$PORT" ]]; then
  PORT=$(docker compose "${COMPOSE_FILES[@]}" port caddy 80 2>/dev/null | head -n1 | sed 's/.*://' || true)
fi
PORT="${PORT:-80}"
BASE="http://127.0.0.1:${PORT}"

APP_HOST="${APP_HOST:-app.${PROJECT}.localhost}"
ADMIN_HOST="${ADMIN_HOST:-admin.${PROJECT}.localhost}"
API_HOST="${API_HOST:-api.${PROJECT}.localhost}"
LEGACY_HOST="${LEGACY_HOST:-legacy.${PROJECT}.localhost}"
REALTIME_HOST="${REALTIME_HOST:-realtime.${PROJECT}.localhost}"

passed=0
failed=0

pass() {
  printf 'ok   %s\n' "$1"
  passed=$((passed + 1))
}

fail() {
  printf 'FAIL %s\n' "$1"
  failed=$((failed + 1))
}

check_body() {
  local name="$1" host="$2" path="$3" needle="$4" expected="${5:-200}"
  local response body code
  response="$(curl -sS --max-time 5 -H "Host: ${host}" -w $'\n%{http_code}' "${BASE}${path}" || true)"
  code="${response##*$'\n'}"
  body="${response%$'\n'*}"
  if [[ "$code" == "$expected" && "$body" == *"$needle"* ]]; then
    pass "$name"
  else
    fail "$name (status=${code}, expected=${expected}, body=${body:0:160})"
  fi
}

check_status() {
  local name="$1" host="$2" path="$3" expected="$4"
  local code
  code="$(curl -sS --max-time 5 -o /dev/null -w '%{http_code}' -H "Host: ${host}" "${BASE}${path}" || true)"
  if [[ "$code" == "$expected" ]]; then
    pass "$name"
  else
    fail "$name (status=${code}, expected=${expected})"
  fi
}

check_sse() {
  local name="$1" host="$2" path="$3"
  local stream
  stream="$(curl -sS -N --max-time 2 -H "Host: ${host}" "${BASE}${path}" 2>/dev/null || true)"
  if [[ "$stream" == *'"service":"realtime"'* ]]; then
    pass "$name"
  else
    fail "$name (no SSE tick in first 2s: ${stream:0:160})"
  fi
}

printf 'project=%s http=%s\n' "$PROJECT" "$PORT"

# Web SPA (nginx) and same-origin path gateway
check_body "web SPA root" "$APP_HOST" "/" "Atlas"
check_body "web /healthz" "$APP_HOST" "/healthz" "ok"
check_status "web SPA fallback route" "$APP_HOST" "/some/client/route" 200
check_body "app /api/* -> api {ok: json}" "$APP_HOST" "/api/hello" '"service":"api"'
check_sse "app /events* -> realtime (SSE)" "$APP_HOST" "/events"

# Per-service subdomains
check_body "admin SSR root" "$ADMIN_HOST" "/" "Admin"
check_body "admin /healthz" "$ADMIN_HOST" "/healthz" "ok"
check_body "api direct root info" "$API_HOST" "/" '"service":"api"'
check_body "api /healthz" "$API_HOST" "/healthz" "ok"
check_body "legacy PHP root" "$LEGACY_HOST" "/" "Legacy"
check_body "legacy health.php" "$LEGACY_HOST" "/health.php" '"status":"ok"'
check_status "legacy blocks dotfiles" "$LEGACY_HOST" "/.env" 403
check_body "realtime root" "$REALTIME_HOST" "/" "Realtime"
check_body "realtime /healthz" "$REALTIME_HOST" "/healthz" "ok"
check_sse "realtime /events direct (SSE)" "$REALTIME_HOST" "/events"

printf '\n%d passed, %d failed\n' "$passed" "$failed"
if ((failed > 0)); then
  exit 1
fi
