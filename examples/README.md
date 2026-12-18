# Runnable examples

Four Compose stacks built from the shared demo apps in [`apps/`](apps/) and
routed through the same `caddy-docker-proxy` pattern as the root template.
Every stack can run at the same time as the others: Caddy publishes `:80` and
Docker assigns the host port, and each stack gets its own Compose project
namespace.

All apps and hosts are placeholders (`atlas`, `*.localhost`, `*.example.com`).
There are no real credentials, domains, or data.

| Stack | Shape | Reverb | Vite |
|---|---|---|---|
| [`minimal`](stacks/minimal/) | one nginx service | — | — |
| [`laravel-vite-reverb-inline`](stacks/laravel-vite-reverb-inline/) | Shinsenter Laravel + Vite sidecar | s6 service inside the app container | Node sidecar |
| [`laravel-vite-reverb-split`](stacks/laravel-vite-reverb-split/) | app + Reverb + queue + Vite | separate container | Node sidecar |
| [`spring-angular`](stacks/spring-angular/) | Spring Boot + Angular CLI + Postgres | native Spring WebSocket | Angular CLI |

## Shared apps

| App | Stack | Used by |
|---|---|---|
| [`laravel-api`](apps/laravel-api/) | Laravel 13, PHP 8.4, Reverb, Vite frontend | both Laravel stacks |
| [`spring-api`](apps/spring-api/) | Spring Boot 4.2, Java 21, WebMVC + WebSocket + DevTools | `spring-angular` |
| [`angular-app`](apps/angular-app/) | Angular 22 standalone, dev server + nginx production build | `spring-angular` |
| [`minimal-web`](apps/minimal-web/) | nginx static page | `minimal` |

## Common layout

Every stack has the same files:

```text
compose.yaml              # shared services
compose.dev.yaml          # Caddy + dev servers + bind mounts
compose.prod.yaml         # platform proxy (Coolify), no Caddy, no ports
compose.prod-local.yaml   # adds Caddy to the prod stack for local tests
compose.dokploy.yaml      # future Dokploy variant (dokploy-network)
.env.example
.env.prod.example
Makefile                  # includes ../../mk/stack.mk
README.md
```

`examples/mk/stack.mk` provides the same targets everywhere:

| Target | Purpose |
|---|---|
| `make up` | Start the development stack with `--wait` |
| `make down` / `make destroy` | Stop, or stop and delete volumes |
| `make ps` / `make logs` / `make restart` | Inspect or operate the stack |
| `make urls` / `make dev-urls` | Live URL table using `docker compose port caddy 80` |
| `make smoke` | HTTP, Vite HMR and/or WebSocket handshake checks |
| `make config` | Validate dev, prod, prod-local and dokploy variants |
| `make prod-up` / `make prod-down` / `make prod-logs` | Operate the platform overlay with `.env.prod` |
| `make prod-local-up` / `make prod-local-down` | Prod services plus a standalone Caddy |
| `make dokploy-config` | Validate the future Dokploy variant |

## Quick start

```bash
cd examples/stacks/laravel-vite-reverb-inline
cp .env.example .env        # optional; defaults work
make up
make urls
make smoke
make down
```

`make urls` prints the project wildcard host and subdomains with the actual
Docker-assigned port, for example:

```text
NAME           URL                                                        STATUS
info           project=laravel-vite-reverb-inline http=32772              docker-assigned port
laravel-vite-reverb-inline http://laravel-vite-reverb-inline.localhost:32772  up (200)
app            http://app.laravel-vite-reverb-inline.localhost:32772      up (200)
api            http://api.laravel-vite-reverb-inline.localhost:32772      up (200)
ws             http://ws.laravel-vite-reverb-inline.localhost:32772       up (200)
lan            http://10.0.4.15:32772                                     up (200)
```

## Laravel stacks

Both use `shinsenter/laravel:dev-php8.4`, which already runs nginx + PHP-FPM,
Composer, and the s6 services for Reverb, queue and scheduler. No custom Laravel
Dockerfile is needed in development.

- **Inline:** `LARAVEL_ENABLE_REVERB=1` and `LARAVEL_ENABLE_QUEUE_WORKER=1`; the
  app container runs web + Reverb + queue, like recent Laravel setups.
- **Split:** the app has those switches off; `reverb` and `queue` run in
  `shinsenter/php:8.4-cli` containers sharing the source and vendor volume.

Vite runs in a `node:22-alpine` sidecar in both. `vite.config.js` is borrowed
from the recent projects:

```js
server: {
  host: true,
  allowedHosts: ['*'],
  origin: '.',        // laravel-vite-plugin writes public/hot as "."
  hmr: { path: '/hmr/' },  // no host/clientPort: Vite uses its script URL port
}
```

Caddy routes `/@*`, `/resources/*`, `/vendor/*`, `/node_modules*`, `/build/*`
and `/hmr*` to Vite, `/ws*` to Reverb, and the rest to Laravel. Because the hot
file is `.`, Laravel emits relative asset URLs; because `hmr.host` and
`hmr.clientPort` are unset, Vite's client uses the host and Docker-assigned port
it was served from. No `VITE_HMR_CLIENT_PORT` is needed.

Verify the hot file:

```bash
docker compose -f compose.yaml -f compose.dev.yaml exec -T app od -c public/hot
# 0000000   .
```

## Spring + Angular

`spring-angular` runs the Angular CLI dev server with HMR and the Spring API
behind `/api/*` and `/ws*`. Caddy owns the wildcard host. Production builds both
images; nginx is the single public entrypoint and joins the external `coolify`
network.

## Platform overlays

- **Coolify (default prod):** `compose.prod.yaml` has no Caddy and no host
  ports. Public services join the external `coolify` network and carry
  `caddy_*` labels. Set `CADDY_LABEL_PREFIX=caddy` to match the platform proxy.
- **Local prod test:** `compose.prod-local.yaml` adds a standalone Caddy that
  publishes 80/443 and serves HTTPS with its internal CA. Use `*.localhost`
  domains in `.env.prod`; `make prod-local-up` creates the `coolify` network if
  needed and overrides the label prefix to the project name. Open the HTTPS URL
  from `docker compose ... port caddy 443` with `curl -k`.
- **Dokploy (future):** `compose.dokploy.yaml` attaches public services to the
  external `dokploy-network`; Dokploy's Traefik proxy injects routing labels
  from its domain UI. The file is validated but has not been deployed.

## Version stamp

Every Laravel stack can consume the repository `.env.version` (mounted at
`/var/www/.env.version`). Regenerate it with `npm run write-envs` at the
repository root. It contains `TAG_VERSION`, `TAG_HASH`, `TAG_TIME` and the
`APP_*` / `VITE_*` aliases.
