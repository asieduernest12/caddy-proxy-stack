# Caddy Proxy Stack

A small, runnable GitHub template for putting multiple frontend and backend services behind [caddy-docker-proxy](https://github.com/lucaslorentz/caddy-docker-proxy), configured with Docker Compose labels instead of a hand-written Caddyfile.

It demonstrates:

- A **base / local / prod** Compose overlay split with shared service definitions.
- Five deliberately different workloads behind one proxy: static SPA (nginx), Node SSR frontend, Node JSON API, PHP/Apache backend, and a Node SSE/WebSocket-ready streaming service.
- Same-origin path routing (`/api/*`, `/events*`) as well as per-service hostnames.
- Label patterns for `encode`, `reverse_proxy` options, named matchers, dotfile blocking, and global Caddy options.
- Project-scoped prefixes that default to the Compose project name, so multiple Git worktrees or parallel stacks can run at the same time on one Docker daemon without sharing images, networks, volumes, or Caddy label names.
- Automatic HTTPS in production and HTTP-only `*.localhost` hosts in local development.
- **Four consolidated examples** in [`examples/`](examples/): a minimal single-service stack; Shinsenter Laravel + Vite + Reverb with Reverb inline or split; and Spring Boot + Angular. Each has dev, platform-production (Coolify), local-production and future Dokploy Compose variants.
- Smoke-test scripts and CI that prove the proxy is actually routing, including Vite HMR and WebSocket handshakes.

No real domains, credentials, or client data are included. All names use the `atlas.localhost` / `example.com` placeholders.

---

## Architecture

```text
                             ┌──────────────────────────────────────────────┐
  Browser / curl ── 80/443 ─▶│ caddy  (caddy-docker-proxy)                  │
                             │ reads Docker labels, builds Caddy config     │
                             └───────┬──────────────┬──────────────┬────────┘
                                     │              │              │
              app.atlas.localhost    │              │              │
              ├─ /            ───────┼──────────────┼──────────────┼──▶ web       (nginx, :8080)
              ├─ /api/*       ───────┼──────────────┼──────────────┼──▶ api       (Node,  :3001)
              └─ /events*     ───────┼──────────────┼──────────────┼──▶ realtime  (Node,  :3002)
                                     │              │              │
              admin.atlas.localhost  │              │              └────▶ admin    (Node SSR, :3000)
              api.atlas.localhost    │              └───────────────────▶ api      (Node,     :3001)
              legacy.atlas.localhost │                                  └─▶ legacy   (PHP,      :80)
              realtime.atlas.localhost
```

Only the Caddy container publishes host ports. Every other service uses `expose` and is reachable only on the private `edge` network.

| Service | Stack | Internal port | Local host | Route demonstrated |
|---|---|---|---|---|
| `web` | nginx serving a static SPA | 8080 | `app.atlas.localhost` | `{{upstreams 8080}}`, SPA fallback, `handle` subroutes for `/api/*` and `/events*` |
| `admin` | Node 22 HTTP SSR frontend | 3000 | `admin.atlas.localhost` | Second frontend on its own host, `encode zstd gzip` |
| `api` | Node 22 JSON API | 3001 | `api.atlas.localhost` | Direct API host plus same-origin use via `web`'s `/api/*` route |
| `legacy` | PHP 8.3 on Apache | 80 | `legacy.atlas.localhost` | Named matcher `@dotfiles` + `respond ... 403` before `reverse_proxy` |
| `realtime` | Node 22 SSE stream | 3002 | `realtime.atlas.localhost` | `flush_interval -1` for unbuffered streaming; same route also mounted at `/events*` on `app` |
| `caddy` | `lucaslorentz/caddy-docker-proxy:2.10-alpine` (`CADDY_IMAGE` override) | 80 / 443 | — | Watches the Docker socket and generates the Caddy config from labels. The consolidated examples default to the `serfriz/...` security image used by recent projects. |

The `app` host is both a static SPA and a same-origin gateway: the page calls `/api/health`, `/api/hello`, and `/events` without CORS, while Caddy sends those paths to other containers. This mirrors the common production shape where one domain fronts a frontend plus one or more APIs.

---

## Quick start

Requirements:

- Docker Engine 24+ with Compose v2 (`docker compose version`)
- `make` and `bash` (or run the underlying `docker compose` commands directly)
- `*.localhost` hostnames, which modern browsers and most Linux/macOS resolvers resolve to loopback automatically

```bash
cp .env.example .env        # optional; defaults work as-is
make up                     # docker compose -f docker-compose.local.yml up -d --build
make ps                     # all six containers should become healthy
make smoke                  # ./scripts/smoke-test.sh
```

Open (`<project>` and `<port>` come from `make urls`):

- `http://app.<project>.localhost:<port>` — static SPA with live API and SSE checks
- `http://admin.<project>.localhost:<port>` — server-rendered Node frontend
- `http://api.<project>.localhost:<port>` — direct API
- `http://legacy.<project>.localhost:<port>` — PHP backend
- `http://realtime.<project>.localhost:<port>` — streaming service

If `*.localhost` does not resolve in your environment, add entries to `/etc/hosts` or test with `curl`:

```bash
curl -s -H 'Host: app.<project>.localhost' http://127.0.0.1:<port>/api/hello?name=Atlas
```

Caddy publishes on a Docker-assigned host port. Run `make urls` to see the actual port, or `make smoke` to test it.

Useful commands:

| Command | What it does |
|---|---|
| `make up` / `make down` | Start or stop the local stack |
| `make destroy` | Stop the local stack and delete its volumes and network |
| `make logs` / `make ps` | Follow logs or inspect container health |
| `make urls` / `make dev-urls` | Live URL table; Caddy's host port comes from Docker |
| `make smoke` | Run 15 HTTP checks against the running local stack |
| `make show-caddyfile` | Print the Caddyfile generated from Docker labels |
| `make config` | Validate local, production and Dokploy Compose files |
| `make prod-up` / `make prod-down` / `make prod-logs` | Operate the production overlay using `.env.prod` |
| `make prod-config` | Validate the production overlay without starting it |

The smoke test exercises more than container health: it checks host routing, same-origin cross-service `handle` routes, the SSE stream through both `app` and `realtime`, SPA fallback, and the dotfile `403` rule (15 assertions).

By default, every prefix follows the Compose project name. Compose derives it from the directory basename (lowercased), so this checkout automatically gets a `caddy-proxy-stack` namespace with nothing hard-coded in `.env`. Use `-p <name>` or set `COMPOSE_PROJECT_NAME` to choose a different one.

---

## Consolidated examples

The root stack stays a proxy playground. [`examples/`](examples/) is the project
starter set: four stacks shaped like recent projects. All of them use
Docker-assigned Caddy ports and a project wildcard host, so they can run at the
same time without editing ports.

| Stack | Shape | What it demonstrates |
|---|---|---|
| [`minimal`](examples/stacks/minimal/) | one nginx service | smallest project: `*.${COMPOSE_PROJECT_NAME}.localhost, :80` |
| [`laravel-vite-reverb-inline`](examples/stacks/laravel-vite-reverb-inline/) | Shinsenter Laravel + Vite sidecar | Reverb and queue as s6 services inside the app container (single-container shape) |
| [`laravel-vite-reverb-split`](examples/stacks/laravel-vite-reverb-split/) | app + Reverb + queue + Vite | cross-container routing by service name |
| [`spring-angular`](examples/stacks/spring-angular/) | Spring Boot + Angular CLI | wildcard owner, `/api/*` + `/ws*`, Postgres |

```bash
cd examples/stacks/laravel-vite-reverb-inline
make up          # no HTTP_PORT needed
make urls        # reads Caddy's Docker-assigned port
make smoke       # HTTP + Vite HMR + Reverb WebSocket handshake
make config      # dev, prod, prod-local and dokploy variants
make destroy
```

Laravel examples use Shinsenter's Laravel image (nginx + PHP-FPM + s6 hooks)
and a Node sidecar for Vite. `public/hot` contains exactly `.` because Vite
sets `server.origin: '.'`; Laravel then emits relative asset URLs that Caddy
routes back to Vite on whatever port Docker assigned.

Shared apps live in [`examples/apps/`](examples/apps/): `laravel-api`,
`spring-api`, `angular-app`, and `minimal-web`. Every stack is driven by
[`examples/mk/stack.mk`](examples/mk/stack.mk) and has the same file set:
`compose.yaml`, `compose.dev.yaml`, `compose.prod.yaml` (platform),
`compose.prod-local.yaml` (Caddy for local prod tests), `compose.dokploy.yaml`
(future), env examples, a Makefile and a README. See
[`examples/README.md`](examples/README.md).

---

## Running multiple instances concurrently (Git worktrees)

Yes: this is the default. Caddy publishes `:80` and Docker assigns the host
port, so two worktrees never fight over 80/8080/8081/…

| Resource | Default | Override |
|---|---|---|
| Containers | `<project>-<service>-1` (Compose) | `COMPOSE_PROJECT_NAME` / `-p` |
| Caddy host port | Docker-assigned | publish a fixed port in your own override |
| Images | `<project>/<service>:<tag>` | `IMAGE_PREFIX` |
| Project network | `<project>-edge` | `EDGE_NETWORK` |
| Caddy volumes | `<project>_caddy_data`, … | `COMPOSE_PROJECT_NAME` / `-p` |
| Caddy label keys | `<project>_0`, … | `CADDY_LABEL_PREFIX` |

Each stack's Caddy runs with
`--label-prefix=${CADDY_LABEL_PREFIX:-${COMPOSE_PROJECT_NAME:-caddy}}`.
caddy-docker-proxy reads labels from every container on the daemon, not only
containers on its ingress network, so a project-scoped prefix is what stops two
proxies from parsing each other's site blocks. Images, networks, and volumes are
already namespaced by Compose.

### Worktree setup

Directory names give each checkout its own project name:

```text
/srv/atlas-main/         -> project atlas-main
/srv/atlas-feature-auth/ -> project atlas-feature-auth
```

```bash
# In each worktree:
make up
make urls

# From one worktree, inspect another project:
COMPOSE_PROJECT_NAME=atlas-main make show-caddyfile
COMPOSE_PROJECT_NAME=atlas-main make down
```

Both stacks can keep the same style of hostname because `*.localhost`
resolves to loopback and each Caddy has a different host port. `make urls`
prints the actual ports.

Notes:

- `COMPOSE_PROJECT_NAME` must be lowercase letters, digits, hyphens, and
  underscores, starting with a letter or digit (Compose enforces this).
- If two worktrees share a basename, set `COMPOSE_PROJECT_NAME` in each `.env`
  or pass `-p`.
- Keep `EDGE_NETWORK`, `IMAGE_PREFIX`, and `CADDY_LABEL_PREFIX` unique unless
  sharing is deliberate.
- `docker compose ... down -v` removes only the current project's resources.
- Only pin a host port if you need a stable one; then give each stack a
  different port.

---

## Repository layout

```text
.
├─ docker-compose.base.yml          # shared service library (never run directly)
├─ docker-compose.local.yml         # Caddy (:80 dynamic) + local hosts
├─ docker-compose.prod.yml          # Coolify/platform proxy, no Caddy, no ports
├─ docker-compose.prod-local.yml    # adds Caddy to the prod stack for local tests
├─ docker-compose.dokploy.yml       # future Dokploy variant
├─ .env.example / .env.prod.example
├─ .env.version                     # generated deploy stamp (committed)
├─ version.txt                      # version source
├─ package.json                     # release + precheck scripts
├─ Makefile
├─ scripts/
│  ├─ urls.sh                       # live URL table from Docker-assigned ports
│  ├─ smoke-test.sh                 # Host-header checks for the root stack
│  ├─ show-caddyfile.sh
│  ├─ write-env-version.mjs         # regenerates .env.version
│  └─ write-env-version.test.mjs
├─ apps/                            # root playground services
│  ├─ web/ admin/ api/ legacy/ realtime/
├─ examples/
│  ├─ README.md
│  ├─ mk/stack.mk                   # shared Make targets for every example stack
│  ├─ apps/                         # laravel-api, spring-api, angular-app, minimal-web
│  ├─ stacks/
│  │  ├─ minimal/
│  │  ├─ laravel-vite-reverb-inline/
│  │  ├─ laravel-vite-reverb-split/
│  │  └─ spring-angular/
│  │     # each: compose.yaml + compose.dev.yaml + compose.prod.yaml
│  │     #        + compose.prod-local.yaml + compose.dokploy.yaml
│  │     #        + .env examples + Makefile + README
│  └─ scripts/
│     ├─ urls.sh                    # wrapper around the root URL script
│     └─ smoke-example.sh           # HTTP + optional Vite/WebSocket handshake
└─ .github/workflows/
   ├─ prechecks.yml                 # script tests, compose validation, root smoke
   └─ version-bump.yml              # commit-and-tag-version on main/staging
```

---

## How the Compose overlays work

### `docker-compose.base.yml`

The shared service library:

- Application services with `image: ${IMAGE_PREFIX:-${COMPOSE_PROJECT_NAME:-caddy-proxy-stack}}/<name>:${TAG:-local}`, `expose`, and healthchecks.
- The `caddy` service: `CADDY_LABEL_PREFIX` set from `CADDY_LABEL_PREFIX` (default: Compose project name), explicit `CADDY_INGRESS_NETWORKS`, polling/throttle intervals, `/data` and `/config` volumes, and a read-only Docker socket.
- The `edge` network, named `<project>-edge` unless `EDGE_NETWORK` is set, plus `caddy_data` / `caddy_config` volumes.

### `docker-compose.local.yml`

- Caddy publishes `":80"`; Docker assigns the host port.
- Site addresses are explicit `http://…`, so local development needs no certificate authority.
- Hostnames derive from `COMPOSE_PROJECT_NAME` (for example `api.<project>.localhost`).
- Source bind mounts and `node --watch` keep the demo services live.

### `docker-compose.prod.yml`

- No Caddy container and no published ports: Coolify's platform proxy handles ingress.
- Services join the external `coolify` network.
- `CADDY_LABEL_PREFIX` defaults to `caddy`, matching caddy-docker-proxy's upstream default; every public service carries its own `caddy_0…` labels.
- Domains are required via `${APP_DOMAIN:?…}`-style expressions; `restart: always`.

### `docker-compose.prod-local.yml`

Adds a standalone Caddy with `ports: [":80"]` to the production services so the
platform label shape can be tested locally. Run it with
`CADDY_LABEL_PREFIX=<project>` and `*.localhost` domains.

### `docker-compose.dokploy.yml`

Future Dokploy variant: attaches public services to the external
`dokploy-network`; Dokploy's Traefik proxy injects routing labels from its
domain UI. Kept as a validated stub until a Dokploy instance is available.

---

## Label anatomy

With `caddy-docker-proxy`, labels are converted into Caddyfile directives. Dots create nesting, the `caddy_0` prefix isolates one site block, and numeric suffixes isolate/order repeated directives. See the [official label conversion docs](https://github.com/lucaslorentz/caddy-docker-proxy#labels-to-caddyfile-conversion).

Prefix expression used throughout this template:

```text
${CADDY_LABEL_PREFIX:-${COMPOSE_PROJECT_NAME:-caddy}}
```

- If `CADDY_LABEL_PREFIX` is set, it wins. Otherwise Compose's project name is used (derived from the directory basename, `.env`'s `COMPOSE_PROJECT_NAME`, or `-p`), with `caddy` only as a last-resort literal fallback.
- The same expression is used as the key prefix on every service label, and the Caddy service passes it to caddy-docker-proxy as `CADDY_DOCKER_LABEL_PREFIX`. For a directory named `atlas-main`, labels resolve to `atlas-main_0`, `atlas-main_0.reverse_proxy`, `atlas-main.email`, and so on.
- Labels are written in **list form** (`- "key=value"`) because Compose interpolates values, not map keys. The generated Caddyfile does not include the prefix; it is only how caddy-docker-proxy discovers its labels.

### Wildcard default for a single owner service

When one service owns the site (the common shape in recent projects), keep the
project wildcard and let path or host matchers do the rest:

```yaml
labels:
  - "${CADDY_LABEL_PREFIX:-${COMPOSE_PROJECT_NAME:-caddy}}_0=${CADDY_APP_DOMAIN:-*.${COMPOSE_PROJECT_NAME:-atlas}.localhost, :80}"
  - "${CADDY_LABEL_PREFIX:-${COMPOSE_PROJECT_NAME:-caddy}}_0.reverse_proxy={{upstreams 80}}"
```

`*.${COMPOSE_PROJECT_NAME}.localhost` catches every subdomain and `:80` is also
a catch-all for direct IP/LAN access. `CADDY_APP_DOMAIN` can override the whole
site address. The multi-service root demo below uses one explicit host per
service instead.

### One host, multiple services

On the `web` service in `docker-compose.local.yml`:

```yaml
labels:
  - "${CADDY_LABEL_PREFIX:-${COMPOSE_PROJECT_NAME:-caddy}}_0=http://${APP_HOST:-app.atlas.localhost}"
  - "${CADDY_LABEL_PREFIX:-${COMPOSE_PROJECT_NAME:-caddy}}_0.handle_0=/api/*"
  - "${CADDY_LABEL_PREFIX:-${COMPOSE_PROJECT_NAME:-caddy}}_0.handle_0.reverse_proxy=api:3001"
  - "${CADDY_LABEL_PREFIX:-${COMPOSE_PROJECT_NAME:-caddy}}_0.handle_1=/events*"
  - "${CADDY_LABEL_PREFIX:-${COMPOSE_PROJECT_NAME:-caddy}}_0.handle_1.reverse_proxy=realtime:3002"
  - "${CADDY_LABEL_PREFIX:-${COMPOSE_PROJECT_NAME:-caddy}}_0.reverse_proxy={{upstreams 8080}}"
```

With the project name `atlas-main`, that becomes `atlas-main_0`, `atlas-main_0.handle_0`, etc. at runtime. Generated Caddyfile (verified from the running container):

```caddyfile
http://app.atlas.localhost {
	handle /api/* {
		reverse_proxy api:3001
	}
	handle /events* {
		reverse_proxy realtime:3002
	}
	reverse_proxy 172.18.0.5:8080
}
```

- `handle` blocks in Caddy are mutually exclusive, so `/api/*` and `/events*` are matched before the fallback `reverse_proxy`.
- `{{upstreams PORT}}` is a caddy-docker-proxy template function that returns the address(es) of **the container/service carrying the label**, on ingress networks, with port `PORT`. That is why `web`'s own SPA uses `{{upstreams 8080}}`.
- When a `handle` block must target a **different** service, use its Compose DNS name on the shared network (`api:3001`, `realtime:3002`). All services here join `edge`, so Docker's embedded DNS resolves those names.
- Keep each whole `key=value` label string double-quoted in YAML, especially when the value contains spaces (`zstd gzip`, `@dotfiles 403`) or template braces (`{{upstreams 8080}}`).

### Per-service host, compression, and streaming

```yaml
# admin
- "${CADDY_LABEL_PREFIX:-${COMPOSE_PROJECT_NAME:-caddy}}_0=http://${ADMIN_HOST:-admin.atlas.localhost}"
- "${CADDY_LABEL_PREFIX:-${COMPOSE_PROJECT_NAME:-caddy}}_0.encode=zstd gzip"
- "${CADDY_LABEL_PREFIX:-${COMPOSE_PROJECT_NAME:-caddy}}_0.reverse_proxy={{upstreams 3000}}"

# realtime
- "${CADDY_LABEL_PREFIX:-${COMPOSE_PROJECT_NAME:-caddy}}_0=http://${REALTIME_HOST:-realtime.atlas.localhost}"
- "${CADDY_LABEL_PREFIX:-${COMPOSE_PROJECT_NAME:-caddy}}_0.reverse_proxy={{upstreams 3002}}"
- "${CADDY_LABEL_PREFIX:-${COMPOSE_PROJECT_NAME:-caddy}}_0.reverse_proxy.flush_interval=-1"
```

`flush_interval -1` disables response buffering, which is what SSE and long-lived streams need. Caddy's `reverse_proxy` also handles WebSocket upgrades automatically, so the same route can serve WebSockets if you replace or extend the realtime app.

### Named matcher: block dotfiles

On `legacy`:

```yaml
labels:
  - "${CADDY_LABEL_PREFIX:-${COMPOSE_PROJECT_NAME:-caddy}}_0=http://${LEGACY_HOST:-legacy.atlas.localhost}"
  - "${CADDY_LABEL_PREFIX:-${COMPOSE_PROJECT_NAME:-caddy}}_0.@dotfiles.path_regexp=/.*\\.(env|ini|log|sh|ya?ml|json|lock|git.*|svn.*|hg.*|docker.*|compose.*|caddy.*|conf.*|config.*)$$"
  - "${CADDY_LABEL_PREFIX:-${COMPOSE_PROJECT_NAME:-caddy}}_0.respond_1=@dotfiles 403"
  - "${CADDY_LABEL_PREFIX:-${COMPOSE_PROJECT_NAME:-caddy}}_0.reverse_proxy={{upstreams 80}}"
```

The `$$` before the closing quote is Compose's escape for a literal `$` (the regex end anchor); the runtime Docker label contains a single `$`, verified with `docker inspect`. This becomes:

```caddyfile
http://legacy.atlas.localhost {
	@dotfiles {
		path_regexp /.*\.(env|ini|log|sh|ya?ml|json|lock|git.*|svn.*|hg.*|docker.*|compose.*|caddy.*|conf.*|config.*)$
	}
	respond @dotfiles 403
	reverse_proxy 172.18.0.6:80
}
```

A subtle correctness detail: Caddy's fast `path` matcher is a literal/wildcard prefix matcher, **not** a regular expression matcher. A regex needs `path_regexp` (or `path_regexp <name> <pattern>`). An earlier draft used `@dotfiles.path`; the stack still started, but `/.env` returned `404` instead of `403`. Use `path_regexp` when matching extensions.

Dotfile blocking is defense in depth, not a secrets strategy. Do not place `.env`, backups, dumps, or credentials under a webroot, and remember this rule is currently attached only to `legacy` to demonstrate the matcher. Apply equivalent matchers or application-level rules to any service that serves files.

### Global options on the proxy container

When you run your own Caddy (local dev or `prod-local`), global options go on the
Caddy service itself. In platform production the platform proxy owns them.

```yaml
caddy:
  labels:
    - "${CADDY_LABEL_PREFIX:-${COMPOSE_PROJECT_NAME:-caddy}}.email=${ACME_EMAIL:-internal@localhost}"
```

With project name `atlas-main`, the key resolves to `atlas-main.email`, which
caddy-docker-proxy canonicalizes into a top-level Caddyfile option:

```caddyfile
{
	email ops@example.com
}
```

### Label prefix overrides and multiple proxies

Project isolation is on by default: each Compose project uses its project name as the Caddy label prefix. Override it by setting `CADDY_LABEL_PREFIX` in the environment or `.env`:

```bash
CADDY_LABEL_PREFIX=shared-ingress docker compose -f docker-compose.local.yml up -d
```

- Every Caddy instance with prefix `A` ignores labels starting with prefix `B`. Multiple local stacks should normally keep distinct prefixes, which `COMPOSE_PROJECT_NAME`/`-p` gives you automatically.
- If two Caddy instances should deliberately share one set of labels, give both the same `CADDY_LABEL_PREFIX`.
- Setting `CADDY_LABEL_PREFIX=caddy` restores the upstream plugin default. Use that when an existing platform-owned proxy reads `caddy_*` labels, and only when no other independent stack shares the daemon with default labels.
- Do not confuse `CADDY_LABEL_PREFIX` with `CADDY_INGRESS_NETWORKS`: the prefix decides which labels this proxy parses at all, while the ingress network decides which container IPs `{{upstreams}}` may return.

### Compose interpolation gotchas

- Map-form **values** are interpolated by Compose (`site: "http://${APP_HOST}"`), but map-form **keys** are not. Because label keys here depend on an environment variable, all labels use list form (`- "key=value"`).
- Nested defaults (`${OUTER:-${INNER:-fallback}}`) work in Docker Compose v2 (tested with v2.26.1). That is what chains `CADDY_LABEL_PREFIX` → `COMPOSE_PROJECT_NAME` → `caddy`. `-p <name>` and `COMPOSE_PROJECT_NAME` are both visible to interpolation here.
- For a literal `$` in a label value, escape it as `$$` so Compose does not treat it as interpolation. This is required for the regex end anchor in the dotfile matcher.
- In YAML double-quoted strings, backslashes are escapes: write `\\.` to produce `\.` in the regex. Single-quoted YAML (`'/.*\.(env|...)$'`) also works, but list labels are simplest kept double-quoted with the `=` delimiter after the key expression.
- `{{upstreams PORT}}` only resolves addresses of the resource that owns the label. For a different container, use `service:port` on a shared Docker network.
- `CADDY_INGRESS_NETWORKS` controls upstream address discovery, **not** label scanning: caddy-docker-proxy reads labels from all containers visible on the Docker socket. Keeping `edge` explicit avoids its best-effort ingress network auto-detection failing in larger stacks, and keeping the label prefix project-scoped prevents cross-stack config collisions.

---

## Adding or changing a service

1. Add the container under `services` in `docker-compose.base.yml` with an `image` (using `${IMAGE_PREFIX:-${COMPOSE_PROJECT_NAME:-caddy-proxy-stack}}/<name>:${TAG:-local}`), `expose`, `networks: [edge]`, and a `healthcheck`.
2. Give it a deterministic service name/port; other services reach it as `<service>:<port>`.
3. In `docker-compose.local.yml`, add `extends` and list-form local labels:

   ```yaml
   labels:
     - "${CADDY_LABEL_PREFIX:-${COMPOSE_PROJECT_NAME:-caddy}}_0=http://${MY_HOST:-my.atlas.localhost}"
     - "${CADDY_LABEL_PREFIX:-${COMPOSE_PROJECT_NAME:-caddy}}_0.reverse_proxy={{upstreams PORT}}"
   ```

4. In `docker-compose.prod.yml`, add `extends`, `restart: always`, and production labels with the same prefix expression:

   ```yaml
   labels:
     - "${CADDY_LABEL_PREFIX:-${COMPOSE_PROJECT_NAME:-caddy}}_0=${MY_DOMAIN:?set MY_DOMAIN in .env.prod}"
     - "${CADDY_LABEL_PREFIX:-${COMPOSE_PROJECT_NAME:-caddy}}_0.reverse_proxy={{upstreams PORT}}"
   ```

5. For a same-origin path on an existing host, add a `handle_N` + `handle_N.reverse_proxy` pair on that host's service instead of a new hostname, using the same label prefix expression on both keys.
6. Add the hostname to `.env.example`, `.env.prod.example`, `scripts/smoke-test.sh`, and this README. For a new host port, update the `.env` examples and `Makefile`/CI port assumptions too.
7. Run `make config`, `make up`, and `make smoke`.

Docker DNS names and `handle` subroutes are matched before the host's fallback `reverse_proxy`. If two services claim the same site address, caddy-docker-proxy will generate two blocks for the same host; pick one owner service per host and route to the others via `handle` blocks.

---

## Production notes

Coolify is the default production target:

```bash
cp .env.prod.example .env.prod
# set real domains, APP_URL, secrets and CADDY_LABEL_PREFIX=caddy
make prod-config
make prod-up
```

- There is no Caddy container and no host port to publish. Coolify's
  caddy-docker-proxy discovers the labels through the external `coolify`
  network.
- `CADDY_LABEL_PREFIX` must match the platform proxy's `--label-prefix`
  (upstream default: `caddy`).
- Point DNS at the Coolify host. TLS is the platform's job.
- Repeat volume references per service in prod files: Coolify inspects them
  without resolving `extends`.
- Do not set `container_name`; let Compose generate names.
- Keep the Caddy admin API unpublished in any local prod test (`2019`).

Local production-like test:

```bash
# use *.localhost domains in .env.prod for this
make prod-local-up
docker compose --env-file .env.prod -f docker-compose.prod.yml -f docker-compose.prod-local.yml port caddy 443
curl -k --resolve app.example.com:<port>:127.0.0.1 https://app.example.com:<port>/
make prod-local-down
```

Dokploy, when available, uses `docker-compose.dokploy.yml` instead: public
services join the external `dokploy-network` and Dokploy's Traefik proxy injects
routing labels.

---

## Security: the Docker socket

`caddy-docker-proxy` needs to read container labels and event streams, which requires access to `/var/run/docker.sock`. This template mounts it as `:ro`, but be aware:

- Access to the Docker API is effectively root-equivalent on the host. A read-only mount flag is not a hard security boundary: the socket is still a writable IPC endpoint for API requests.
- A compromised Caddy container or a malicious image label processed by the proxy can affect anything the Docker daemon controls.
- Prefer running the proxy on a dedicated host or rootless Docker, and restrict who can create containers on that daemon.
- For stronger isolation, put a filtering socket proxy in front of `/var/run/docker.sock` and expose only the Docker API endpoints caddy-docker-proxy needs (containers, events, networks, services/tasks as applicable), or use a dedicated Docker context/socket.

Other hardening already in the template:

- Application services are not published to the host; only Caddy binds host ports.
- The Caddy admin API is not published.
- `CADDY_INGRESS_NETWORKS` is explicit instead of relying on auto-detection.
- The production overlay fails fast if required domains/ACME email are missing rather than silently falling back to localhost.
- Demo services contain no authentication or real data and should be replaced, not exposed as-is.

---

## Verified behavior

Exercised with Docker 26.1.5, Docker Compose v2.26.1, caddy-docker-proxy 2.10,
and Shinsenter Laravel / PHP images:

- **Root local stack:** six containers healthy, Caddy on a Docker-assigned port,
  generated Caddyfile matched the project-derived hosts, and
  `scripts/smoke-test.sh` passed 15/15 checks.
- **`minimal`:** wildcard `*.minimal.localhost` served the single nginx service
  on the assigned port; smoke passed 2/2.
- **`laravel-vite-reverb-inline`:** Shinsenter Laravel + Vite sidecar;
  `public/hot` was exactly `.`, the Vite HMR WebSocket and Reverb WebSocket both
  returned `101 Switching Protocols` through Caddy, and smoke passed 5/5.
- **`laravel-vite-reverb-split`:** same checks with Vite, Reverb and queue in
  separate containers; Caddy routed by service name and smoke passed 5/5.
- **`spring-angular`:** Angular CLI dev server + Spring API behind the wildcard
  host; `/api/health` and the native `/ws` WebSocket handshake passed (3/3).
- **Concurrency:** the inline and split Laravel stacks ran simultaneously on
  different Docker-assigned ports with separate containers, networks, volumes,
  images and Caddy label prefixes; both smoke tests passed.
- **Compose validation:** dev, prod, prod-local and dokploy variants validate for
  every example stack. The Coolify and Dokploy overlays were validated, not
  deployed to live platforms.

---

## Versioning and release automation

`version.txt` is the version source and `package.json` mirrors it.

```bash
npm run write-envs   # regenerate committed .env.version
npm run release      # commit-and-tag-version (use -- -p on staging)
npm run unrelease    # undo the last bump/tag
npm run precheck     # script tests + validate all Compose variants
```

`.env.version` contains canonical `TAG_HASH`, `TAG_VERSION`, `TAG_TIME` plus
`APP_*` (Laravel/Spring) and `VITE_*` (Vite) aliases. The Laravel examples mount
it at `/var/www/.env.version`.

Workflows:

- `.github/workflows/version-bump.yml` bumps, commits, and pushes tags on pushes
  to `main` (stable) or `staging` (prerelease).
- `.github/workflows/prechecks.yml` runs the script tests, validates Compose
  variants, starts the root stack, and smoke-tests it.

---

## License

MIT — see [LICENSE](LICENSE). Use this repository as a GitHub template or copy the parts you need.
