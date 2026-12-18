SHELL := /bin/bash
COMPOSE ?= docker compose
ENV_FILE ?= .env.prod

.PHONY: hello up down destroy restart logs ps urls dev-urls env write-envs version precheck config smoke show-caddyfile prod-up prod-down prod-logs prod-config prod-local-up prod-local-down dokploy-config

hello: # show this help
	@printf '\033[1;33mcaddy-proxy-stack - available make commands\033[0m\n\n'
	@awk '/^[a-zA-Z0-9_-]+:.*#/ { n=$$0; sub(/:.*/,"",n); d=$$0; sub(/^[^#]*#[[:space:]]*/,"",d); printf "  [\033[1;36m%-16s\033[0m] [\033[0;37m%s\033[0m]\n", n, d }' Makefile

env: # create .env from .env.example if missing
	@test -f .env || (cp .env.example .env && echo "created .env from .env.example")

version: # regenerate the committed .env.version stamp from version.txt + git
	node scripts/write-env-version.mjs

write-envs: # regenerate .env.version (alias of `make version`)
	@$(MAKE) version

precheck: # run script tests and validate every Compose variant
	npm run precheck

up:
	$(COMPOSE) -f docker-compose.local.yml up -d --build

down:
	$(COMPOSE) -f docker-compose.local.yml down

destroy:
	$(COMPOSE) -f docker-compose.local.yml down -v --remove-orphans

restart:
	$(COMPOSE) -f docker-compose.local.yml restart

logs:
	$(COMPOSE) -f docker-compose.local.yml logs -f --tail=100

ps:
	$(COMPOSE) -f docker-compose.local.yml ps

urls dev-urls: # live URL table; Caddy's host port is read from Docker
	@COMPOSE_FILES="-f docker-compose.local.yml" URL_SUBDOMAINS="app admin api legacy realtime" ./scripts/urls.sh

config:
	$(COMPOSE) -f docker-compose.local.yml config -q
	$(COMPOSE) --env-file $(ENV_FILE) -f docker-compose.prod.yml config -q
	$(COMPOSE) --env-file $(ENV_FILE) -f docker-compose.dokploy.yml config -q

smoke:
	@set -a; if [ -f .env ]; then . ./.env; fi; set +a; ./scripts/smoke-test.sh

show-caddyfile:
	./scripts/show-caddyfile.sh

prod-config:
	$(COMPOSE) --env-file $(ENV_FILE) -f docker-compose.prod.yml config -q

prod-up:
	$(COMPOSE) --env-file $(ENV_FILE) -f docker-compose.prod.yml up -d --build

prod-down:
	$(COMPOSE) --env-file $(ENV_FILE) -f docker-compose.prod.yml down

prod-logs:
	$(COMPOSE) --env-file $(ENV_FILE) -f docker-compose.prod.yml logs -f --tail=100

prod-local-up: # standalone Caddy in front of the prod services, for local testing
	@docker network inspect $${COOLIFY_NETWORK:-coolify} >/dev/null 2>&1 || docker network create $${COOLIFY_NETWORK:-coolify}
	CADDY_LABEL_PREFIX=$${CADDY_LABEL_PREFIX:-$$(basename "$$PWD" | tr '[:upper:]' '[:lower:]')} \
		$(COMPOSE) --env-file $(ENV_FILE) -f docker-compose.prod.yml -f docker-compose.prod-local.yml up -d --build

prod-local-down:
	$(COMPOSE) --env-file $(ENV_FILE) -f docker-compose.prod.yml -f docker-compose.prod-local.yml down

dokploy-config:
	$(COMPOSE) -f docker-compose.dokploy.yml config -q
