import http from "node:http";
import os from "node:os";

const PORT = Number(process.env.PORT ?? 3000);
const HOST = "0.0.0.0";

const escapeHtml = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );

function renderPage(req, url) {
  const rows = [
    ["Service", "admin (Node SSR frontend)"],
    ["Container hostname", os.hostname()],
    ["NODE_ENV", process.env.NODE_ENV ?? "unset"],
    ["Requested path", url.pathname],
    ["Host header", req.headers.host ?? ""],
    ["X-Forwarded-For", req.headers["x-forwarded-for"] ?? "(direct or not set)"],
    ["X-Forwarded-Proto", req.headers["x-forwarded-proto"] ?? "(direct or not set)"],
    ["Rendered at", new Date().toISOString()],
  ];

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Atlas Admin · Node SSR</title>
  <style>
    :root { color-scheme: light; --ink:#17211c; --muted:#5d6d65; --line:#d8ded8; --panel:#fffdf8; --accent:#166b4d; }
    * { box-sizing: border-box; }
    body { margin:0; background:#f5f4ef; color:var(--ink); font-family:system-ui,-apple-system,"Segoe UI",sans-serif; line-height:1.5; }
    main { width:min(780px, calc(100% - 2.5rem)); margin:0 auto; padding:3.5rem 0; }
    .eyebrow { margin:0 0 .4rem; color:var(--accent); font:600 .75rem/1.2 ui-monospace,Menlo,Consolas,monospace; letter-spacing:.12em; text-transform:uppercase; }
    h1 { margin:0 0 .75rem; font-size:clamp(2rem,4vw,2.75rem); letter-spacing:-.03em; }
    p { color:var(--muted); }
    table { width:100%; margin-top:1.5rem; border:1px solid var(--line); border-radius:.9rem; border-collapse:separate; border-spacing:0; overflow:hidden; background:var(--panel); font-size:.9rem; }
    th, td { padding:.7rem .85rem; border-bottom:1px solid var(--line); text-align:left; vertical-align:top; }
    tr:last-child th, tr:last-child td { border-bottom:0; }
    th { width:36%; color:var(--muted); font-weight:600; }
    code { font-family:ui-monospace,Menlo,Consolas,monospace; font-size:.88em; }
  </style>
</head>
<body>
  <main>
    <p class="eyebrow">Second frontend · Node server-rendered</p>
    <h1>Atlas Admin</h1>
    <p>This page is rendered by <code>admin:3000</code> and published on its own proxied host. The file is bind-mounted with <code>node --watch</code> locally and baked into the image in production.</p>
    <table>
      <tbody>
        ${rows
          .map(
            ([label, value]) =>
              `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`,
          )
          .join("\n        ")}
      </tbody>
    </table>
  </main>
</body>
</html>`;
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host || "localhost"}`);

  if (url.pathname === "/healthz") {
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
    res.end("ok\n");
    return;
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { "content-type": "text/plain; charset=utf-8" });
    res.end("method not allowed\n");
    return;
  }

  if (url.pathname !== "/") {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("not found\n");
    return;
  }

  res.writeHead(200, {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
  });
  res.end(renderPage(req, url));
});

server.listen(PORT, HOST, () => {
  console.log(`[admin] listening on http://${HOST}:${PORT}`);
});

const shutdown = () => server.close(() => process.exit(0));
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
