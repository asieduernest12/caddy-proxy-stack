# Minimal example

One nginx service behind Caddy. This is the smallest shape of a project:
`compose.yaml` holds the app, `compose.dev.yaml` adds Caddy, and
`compose.prod.yaml` hands labels to a platform proxy.

```bash
make up
make urls      # Caddy's Docker-assigned host port
make smoke
make config    # dev + prod + prod-local + dokploy
make down
```

- The wildcard site address defaults to
  `*.${COMPOSE_PROJECT_NAME}.localhost, :80`, so any subdomain works.
- Caddy publishes `:80`; Docker picks the host port. No `HTTP_PORT` needed.
- `compose.prod.yaml` has no Caddy and joins the external `coolify` network.
- `compose.dokploy.yaml` is the future Dokploy variant (`dokploy-network`).
