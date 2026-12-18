#!/usr/bin/env bash
# Lightweight smoke test for an example stack.
#
# Usage: smoke-example.sh <host> <port> [--insecure]
#
# Uses curl --resolve so the public hostname does not need DNS entries.
# Environment:
#   HEALTH_PATH  HTTP path expected to return 200 (default /)
#   VITE=1       also check the Vite client and its HMR WebSocket handshake
#   WS_PATH      extra WebSocket path to handshake, for example /ws
set -euo pipefail

HOST="${1:?usage: smoke-example.sh <host> <port> [--insecure]}"
PORT="${2:?usage: smoke-example.sh <host> <port> [--insecure]}"
SCHEME=http
CURL_FLAGS=(-sS --max-time 10 --resolve "${HOST}:${PORT}:127.0.0.1")
if [ "${3:-}" = "--insecure" ]; then
  SCHEME=https
  CURL_FLAGS+=(-k)
fi
BASE="${SCHEME}://${HOST}:${PORT}"
HEALTH_PATH="${HEALTH_PATH:-/}"
VITE="${VITE:-0}"
WS_PATH="${WS_PATH:-}"

passed=0
failed=0

pass() { printf 'ok   %s\n' "$1"; passed=$((passed + 1)); }
fail() { printf 'FAIL %s\n' "$1"; failed=$((failed + 1)); }

check_body() {
  local name="$1" path="$2" needle="${3:-}"
  local out code body
  out="$(curl "${CURL_FLAGS[@]}" -L -w $'\n%{http_code}' "${BASE}${path}" || true)"
  code="${out##*$'\n'}"
  body="${out%$'\n'*}"
  if [[ "$code" == "200" && ( -z "$needle" || "$body" == *"$needle"* ) ]]; then
    pass "$name ($code)"
  else
    fail "$name (status=${code:-000}, expected 200${needle:+, body containing '$needle'})"
    printf '     body: %s\n' "${body:0:200}"
  fi
}

ws_handshake() {
  local name="$1" path="$2" protocol="${3:-}"
  local key code
  key="$(dd if=/dev/urandom bs=16 count=1 2>/dev/null | base64 | tr -d '\n')"
  code="$(curl "${CURL_FLAGS[@]}" -o /dev/null -w '%{http_code}' \
    -H 'Connection: Upgrade' -H 'Upgrade: websocket' \
    -H 'Sec-WebSocket-Version: 13' -H "Sec-WebSocket-Key: ${key}" \
    ${protocol:+-H "Sec-WebSocket-Protocol: ${protocol}"} \
    --max-time 5 "${BASE}${path}" || true)"
  if [[ "$code" == "101" ]]; then
    pass "$name (101)"
  else
    fail "$name (status=${code:-000}, expected 101)"
  fi
}

echo "base=${BASE}"

check_body "root page" "/"
check_body "health ${HEALTH_PATH}" "$HEALTH_PATH"

if [[ "$VITE" == "1" ]]; then
  check_body "vite client" "/@vite/client" "vite"
  ws_handshake "vite HMR websocket" "/hmr/" "vite-hmr"
fi

if [[ -n "$WS_PATH" ]]; then
  ws_handshake "websocket ${WS_PATH}" "$WS_PATH"
fi

printf '\n%d passed, %d failed\n' "$passed" "$failed"
if ((failed > 0)); then
  exit 1
fi
