# Spring Boot · Angular

Recent-project shape: Angular CLI dev server with HMR, Spring Boot API,
Postgres, and one Caddy owner on a wildcard host.

```bash
make up
make urls
make smoke     # HTTP + native WebSocket handshake
make down
```

Caddy routes `/api/*` and `/ws*` to `api:8080`; everything else goes to the
Angular dev server through `{{upstreams 4200}}`.

- Caddy publishes `:80`; Docker assigns the host port and `make urls` reads it.
- The site default is `*.${COMPOSE_PROJECT_NAME}.localhost, :80`.
- `compose.prod.yaml` builds both apps, keeps nginx as the single public
  entrypoint, and joins the external `coolify` network without a Caddy
  container.
- `compose.dokploy.yaml` is the future Dokploy variant (`dokploy-network`).
