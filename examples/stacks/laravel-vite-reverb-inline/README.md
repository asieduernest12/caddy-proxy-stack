# Laravel · Vite · Reverb (inline)

Recent-project shape: **Shinsenter's Laravel image** runs nginx + PHP-FPM,
and the s6 services for **Reverb** and the **queue worker** run inside the same
container (`LARAVEL_ENABLE_REVERB=1`, `LARAVEL_ENABLE_QUEUE_WORKER=1`).
A Node sidecar runs Vite on 5173 and writes `public/hot`.

```bash
make up
make urls      # Caddy's Docker-assigned port
make smoke     # HTTP + Vite HMR WebSocket + Reverb WebSocket handshake
make config    # dev + prod + prod-local + dokploy
make down
```

Caddy routes, on the wildcard `*.${COMPOSE_PROJECT_NAME}.localhost, :80`:

| Path | Target |
|---|---|
| `/@*`, `/resources/*`, `/vendor/*`, `/node_modules*`, `/build/*`, `/hmr*` | `vite:5173` |
| `/ws*` | `app:8080` (Reverb, stripped prefix) |
| everything else | `app:80` (nginx/PHP-FPM) |

`public/hot` contains exactly `.` because `vite.config.js` sets
`server.origin: '.'`. Laravel therefore emits relative asset URLs, and the
browser asks Caddy for them on whatever host port Docker assigned. No
`VITE_HMR_CLIENT_PORT` is needed: Vite's client falls back to the port in its
own script URL.

Production builds assets in the `Dockerfile` assets stage and uses
`shinsenter/laravel:php8.4`; `compose.prod.yaml` has no Caddy and joins the
external `coolify` network.
