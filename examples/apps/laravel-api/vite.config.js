import { defineConfig } from 'vite';
import laravel from 'laravel-vite-plugin';

// Borrowed from recent Laravel projects:
// - origin '.' makes laravel-vite-plugin write public/hot as exactly "."
// - no hmr.host/clientPort: Vite's client falls back to the host/port it was
//   loaded from, which is Caddy's Docker-assigned port
// - hmr.path must match the Caddy route (/hmr* -> Vite)
export default defineConfig({
  plugins: [
    laravel({
      input: ['resources/css/app.css', 'resources/js/app.js'],
      refresh: true,
    }),
  ],
  server: {
    host: true,
    allowedHosts: ['*'],
    origin: '.',
    hmr: { path: '/hmr/' },
    watch: { usePolling: true, interval: 300 },
  },
});
