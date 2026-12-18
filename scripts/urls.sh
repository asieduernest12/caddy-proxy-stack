#!/usr/bin/env bash
# Print a live URL table for a Compose project.
#
# The Caddy host port is read back from Docker, so it works with
# `ports: - ":80"` where Docker assigns the port.
#
# Environment:
#   COMPOSE              Compose command (default: "docker compose")
#   COMPOSE_FILES        Compose file arguments (default: "-f docker-compose.local.yml")
#   CADDY_SERVICE        Service that publishes ports (default: caddy)
#   HTTP_PORT/HTTPS_PORT Fallback ports when the container is not running
#   URL_DOMAIN           Base domain (default: <compose project>.localhost)
#   URL_SUBDOMAINS       Extra host labels (default: "app api admin")
#   URL_EXTRA_HOSTS      Additional full hostnames
#   URL_HTTPS            "1" to add HTTPS rows when a 443 port exists
set -uo pipefail

COMPOSE=${COMPOSE:-docker compose}
COMPOSE_FILES=${COMPOSE_FILES:--f docker-compose.local.yml}
CADDY_SERVICE=${CADDY_SERVICE:-caddy}
URL_HTTPS=${URL_HTTPS:-0}

read -r -a compose_args <<< "$COMPOSE_FILES"
compose() { $COMPOSE "${compose_args[@]}" "$@"; }

caddy_id=$(compose ps -q "$CADDY_SERVICE" 2>/dev/null | head -n1)
project=${COMPOSE_PROJECT_NAME:-}
if [[ -n "$caddy_id" ]]; then
  project=$(docker inspect -f '{{ index .Config.Labels "com.docker.compose.project" }}' "$caddy_id" 2>/dev/null || true)
fi
if [[ -z "$project" ]]; then
  project=$(basename "$PWD" | tr '[:upper:]' '[:lower:]' | sed 's/[^a-z0-9_-]/-/g')
fi

http_port=$(compose port "$CADDY_SERVICE" 80 2>/dev/null | head -n1 | sed 's/.*://')
http_port=${http_port:-${HTTP_PORT:-80}}
https_port=$(compose port "$CADDY_SERVICE" 443 2>/dev/null | head -n1 | sed 's/.*://')
https_port=${https_port:-${HTTPS_PORT:-}}
[[ "$https_port" == "0" ]] && https_port=

domain=${URL_DOMAIN:-${project}.localhost}
hosts="$domain"
for sub in ${URL_SUBDOMAINS:-app api admin}; do
  hosts="$hosts $sub.$domain"
done
[[ -n "${URL_EXTRA_HOSTS:-}" ]] && hosts="$hosts $URL_EXTRA_HOSTS"

if [[ -t 1 ]]; then
  esc=$'\033'; bold="${esc}[1;33m"; green="${esc}[1;32m"; red="${esc}[1;31m"; dim="${esc}[0;37m"; reset="${esc}[0m"
else
  bold=''; green=''; red=''; dim=''; reset=''
fi

check() {
  local url=$1 code
  code=$(curl -skL --max-time 3 -o /dev/null -w '%{http_code}' "$url" 2>/dev/null || true)
  case "${code:-000}" in
    2??|3??) printf '%s%s%s' "$green" "up (${code})" "$reset" ;;
    *) printf '%s%s%s' "$red" "down (${code:-000})" "$reset" ;;
  esac
}

lan=$(ip -4 route get 1.1.1.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p' | head -n1)
if [[ -z "$lan" ]]; then
  lan=$(hostname -I 2>/dev/null | tr ' ' '\n' | grep -E '^[0-9]+(\.[0-9]+){3}$' | grep -v '^127\.' | head -n1)
fi

printf '%b%-14s %-58s %s%b\n' "$bold" 'NAME' 'URL' 'STATUS' "$reset"
printf '%-14s %-58s ' 'info' "project=${project} http=${http_port}${https_port:+ https=${https_port}}"
printf '%b%s%b\n' "$dim" 'docker-assigned port' "$reset"

for host in $hosts; do
  url="http://${host}:${http_port}"
  printf '%-14s %-58s ' "${host%%.*}" "$url"
  check "$url"
  printf '\n'
done

if [[ "$URL_HTTPS" == "1" && -n "$https_port" ]]; then
  for host in $hosts; do
    url="https://${host}:${https_port}"
    printf '%-14s %-58s ' "https:${host%%.*}" "$url"
    check "$url"
    printf '\n'
  done
fi

if [[ -n "$lan" ]]; then
  url="http://${lan}:${http_port}"
  printf '%-14s %-58s ' 'lan' "$url"
  check "$url"
  printf '\n'
fi
