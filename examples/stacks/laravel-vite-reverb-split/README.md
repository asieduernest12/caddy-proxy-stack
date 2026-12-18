# Laravel · Vite · Reverb (split)

Same Shinsenter Laravel runtime as the inline example, but **Reverb**, the
**queue worker**, and **Vite** each run in their own container:

| Service | Image | Role |
|---|---|---|
| `app` | `shinsenter/laravel:dev-php8.4` | nginx + PHP-FPM on 80 |
| `reverb` | `shinsenter/php:8.4-cli` | `php artisan reverb:start` on 8080 |
| `queue` | `shinsenter/php:8.4-cli` | `php artisan queue:work redis` |
| `vite` | `node:22-alpine` | dev server + HMR on 5173 |

```bash
make up
make urls
make smoke
make down
```

Caddy routes `/@*`, `/resources/*`, `/vendor/*`, `/node_modules*`, `/build/*`
and `/hmr*` to `vite:5173`, `/ws*` to `reverb:8080`, and everything else to
`app:80`. Cross-container targets use service names; `{{upstreams PORT}}` only
resolves the container that carries the label.

`public/hot` is still written as `.` by Vite (`server.origin: '.'`) into the
shared source mount, so Laravel emits relative asset URLs on the Docker-assigned
Caddy port.

Production uses `Dockerfile` for the web app and `Dockerfile.cli` for Reverb /
queue, joins the external `coolify` network, and runs no Caddy container.
