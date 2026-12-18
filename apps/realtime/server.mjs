import http from "node:http";
import os from "node:os";

const PORT = Number(process.env.PORT ?? 3002);
const HOST = "0.0.0.0";

const escapeHtml = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
  });
  res.end(body);
}

function renderPage() {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Atlas Realtime</title>
  <style>
    body { margin:0; background:#10201a; color:#e3f1e8; font-family:system-ui,-apple-system,"Segoe UI",sans-serif; }
    main { width:min(760px, calc(100% - 2.5rem)); margin:0 auto; padding:4rem 0; }
    .eyebrow { color:#85d7ae; font:600 .75rem/1.2 ui-monospace,Menlo,Consolas,monospace; letter-spacing:.12em; text-transform:uppercase; }
    h1 { margin:.4rem 0 .8rem; font-size:clamp(2rem,4vw,2.75rem); letter-spacing:-.03em; }
    p { color:#a9c7b7; max-width:60ch; }
    code { padding:.1em .35em; border-radius:.35em; background:#1b3429; color:#c8f3dc; font-family:ui-monospace,Menlo,Consolas,monospace; }
    pre { margin-top:1.5rem; padding:1rem; border:1px solid #2b4c3e; border-radius:.8rem; background:#0b1712; overflow:auto; font: .8rem/1.55 ui-monospace,Menlo,Consolas,monospace; }
  </style>
</head>
<body>
  <main>
    <p class="eyebrow">Streaming service · SSE now, WebSockets same route</p>
    <h1>Atlas Realtime</h1>
    <p>Served by <code>realtime:3002</code>. Open <code>/events</code> for a server-sent event stream, or use the same path on the app host. Caddy's <code>reverse_proxy</code> forwards WebSocket upgrades automatically.</p>
    <pre>curl -N -H 'Host: ${escapeHtml(process.env.PUBLIC_HOST ?? "realtime.atlas.localhost")}' http://localhost/events</pre>
  </main>
</body>
</html>`;
}

function openEventStream(req, res) {
  res.writeHead(200, {
    "content-type": "text/event-stream; charset=utf-8",
    "cache-control": "no-cache, no-transform",
    connection: "keep-alive",
    "x-accel-buffering": "no",
  });

  let sequence = 0;
  const emit = () => {
    sequence += 1;
    const payload = {
      type: "tick",
      seq: sequence,
      service: "realtime",
      hostname: os.hostname(),
      env: process.env.NODE_ENV ?? "unset",
      time: new Date().toISOString(),
    };
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  res.write(": connected\n\n");
  emit();
  const timer = setInterval(emit, 1000);
  const cleanup = () => clearInterval(timer);
  req.on("close", cleanup);
  req.on("error", cleanup);
  res.on("error", cleanup);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host || "localhost"}`);

  if (req.method !== "GET" && req.method !== "HEAD") {
    sendJson(res, 405, { error: "method_not_allowed" });
    return;
  }

  if (url.pathname === "/healthz") {
    const body = "ok\n";
    res.writeHead(200, {
      "content-type": "text/plain; charset=utf-8",
      "content-length": Buffer.byteLength(body),
    });
    res.end(body);
    return;
  }

  if (url.pathname === "/") {
    res.writeHead(200, {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    });
    res.end(renderPage());
    return;
  }

  if (url.pathname === "/events" || url.pathname.startsWith("/events/")) {
    openEventStream(req, res);
    return;
  }

  sendJson(res, 404, { error: "not_found", path: url.pathname });
});

server.listen(PORT, HOST, () => {
  console.log(`[realtime] listening on http://${HOST}:${PORT}`);
});

const shutdown = () => server.close(() => process.exit(0));
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
