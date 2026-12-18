#!/usr/bin/env bash
set -euo pipefail

COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.local.yml}"

docker compose -f "$COMPOSE_FILE" exec -T caddy \
  sh -c 'find /config -name Caddyfile.autosave -exec cat {} +'
