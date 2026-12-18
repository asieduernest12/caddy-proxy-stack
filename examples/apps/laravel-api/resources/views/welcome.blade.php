<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Atlas Laravel · Vite + Reverb</title>
    @vite(['resources/css/app.css', 'resources/js/app.js'])
  </head>
  <body>
    <main>
      <p class="eyebrow">Laravel example · Vite dev server behind Caddy</p>
      <h1>Atlas Laravel</h1>
      <p>
        Laravel reads <code>public/hot</code>. Vite writes it as <code>.</code>, so
        asset URLs stay relative to this page and Caddy can route them to the Vite
        container on any Docker-assigned port.
      </p>
      <div class="card">
        <div class="row"><span>vite</span><span data-status="vite">connecting…</span></div>
        <div class="row"><span>api</span><span data-status="api">checking…</span></div>
      </div>
      <div class="card">
        <p>Try <code>/api/hello</code>, <code>/api/config</code> or the <code>/ws</code> WebSocket.</p>
      </div>
    </main>
  </body>
</html>
