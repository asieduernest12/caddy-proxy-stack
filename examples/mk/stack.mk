# Shared Make targets for examples/stacks/*.
#
# Each stack Makefile sets a few variables and includes this file:
#
#   STACK := laravel-vite-reverb-inline
#   URL_SUBDOMAINS := app api ws
#   HEALTH_PATH := /api/health
#   VITE := 1
#   WS_PATH := /ws
#   include ../../mk/stack.mk

SHELL := /bin/bash
COMPOSE ?= docker compose
STACK ?= $(notdir $(CURDIR))

ENV_FILE ?= .env.prod
CONFIG_ENV ?= .env.prod.example
DEV_FILES := -f compose.yaml -f compose.dev.yaml
PROD_FILES := -f compose.yaml -f compose.prod.yaml
PROD_LOCAL_FILES := $(PROD_FILES) -f compose.prod-local.yaml
DOKPLOY_FILES := -f compose.yaml -f compose.dokploy.yaml

HEALTH_PATH ?= /
VITE ?= 0
WS_PATH ?=
URL_SUBDOMAINS ?= app api ws

.PHONY: hello up down destroy restart logs ps urls dev-urls config smoke prod-config prod-up prod-down prod-logs prod-local-up prod-local-down dokploy-config

hello: # show this help
	@printf '\033[1;33m%s - available make commands\033[0m\n\n' "$(STACK)"
	@awk '/^[a-zA-Z0-9_-]+:.*#/ { n=$$0; sub(/:.*/,"",n); d=$$0; sub(/^[^#]*#[[:space:]]*/,"",d); printf "  [\033[1;36m%-16s\033[0m] [\033[0;37m%s\033[0m]\n", n, d }' $(MAKEFILE_LIST)

up: # start the development stack on a Docker-assigned Caddy port
	$(COMPOSE) $(DEV_FILES) up -d --build --wait

down: # stop the development stack
	$(COMPOSE) $(DEV_FILES) down

destroy: # stop and delete the development volumes
	$(COMPOSE) $(DEV_FILES) down -v --remove-orphans

restart:
	$(COMPOSE) $(DEV_FILES) restart

logs:
	$(COMPOSE) $(DEV_FILES) logs -f --tail=100

ps:
	$(COMPOSE) $(DEV_FILES) ps

urls dev-urls: # live URL table; Caddy's host port is read from Docker
	@COMPOSE_FILES="$(DEV_FILES)" URL_SUBDOMAINS="$(URL_SUBDOMAINS)" ../../scripts/urls.sh

config: # validate dev, prod, prod-local and dokploy compose files
	$(COMPOSE) $(DEV_FILES) config -q
	$(COMPOSE) --env-file $(CONFIG_ENV) $(PROD_FILES) config -q
	$(COMPOSE) --env-file $(CONFIG_ENV) $(PROD_LOCAL_FILES) config -q
	$(COMPOSE) $(DOKPLOY_FILES) config -q

smoke: # HTTP (+ optional Vite/WebSocket) smoke test through Caddy
	@set -a; [ -f .env ] && . ./.env; set +a; \
	port=$$($(COMPOSE) $(DEV_FILES) port caddy 80 2>/dev/null | head -n1 | sed 's/.*://'); \
	port=$${port:-$${HTTP_PORT:-80}}; \
	host=$${APP_HOST:-app.$${COMPOSE_PROJECT_NAME:-$$(basename $$PWD | tr '[:upper:]' '[:lower:]')}.localhost}; \
	HEALTH_PATH="$(HEALTH_PATH)" VITE="$(VITE)" WS_PATH="$(WS_PATH)" ../../scripts/smoke-example.sh "$$host" "$$port"

prod-config:
	$(COMPOSE) --env-file $(ENV_FILE) $(PROD_FILES) config -q

prod-up:
	$(COMPOSE) --env-file $(ENV_FILE) $(PROD_FILES) up -d --build

prod-down:
	$(COMPOSE) --env-file $(ENV_FILE) $(PROD_FILES) down

prod-logs:
	$(COMPOSE) --env-file $(ENV_FILE) $(PROD_FILES) logs -f --tail=100

prod-local-up: # prod services + a standalone Caddy with Docker-assigned ports
	@set -a; [ -f $(ENV_FILE) ] && . ./$(ENV_FILE); set +a; \
	docker network inspect $${COOLIFY_NETWORK:-coolify} >/dev/null 2>&1 || docker network create $${COOLIFY_NETWORK:-coolify}; \
	CADDY_LABEL_PREFIX=$${CADDY_LABEL_PREFIX_OVERRIDE:-$$(basename $$PWD | tr '[:upper:]' '[:lower:]')} \
		$(COMPOSE) --env-file $(ENV_FILE) $(PROD_LOCAL_FILES) up -d --build

prod-local-down:
	$(COMPOSE) --env-file $(ENV_FILE) $(PROD_LOCAL_FILES) down

dokploy-config:
	$(COMPOSE) $(DOKPLOY_FILES) config -q
