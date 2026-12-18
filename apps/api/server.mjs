import http from "node:http";
import os from "node:os";

const PORT = Number(process.env.PORT ?? 3001);
const HOST = "0.0.0.0";
const startedAt = Date.now();

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
  });
  res.end(body);
}

function meta() {
  return {
    hostname: os.hostname(),
    env: process.env.NODE_ENV ?? "unset",
    uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
  };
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

  if (url.pathname === "/api/health") {
    sendJson(res, 200, { status: "ok", service: "api", ...meta() });
    return;
  }

  if (url.pathname === "/api/hello") {
    const rawName = (url.searchParams.get("name") ?? "world").trim();
    const name = rawName.slice(0, 80) || "world";
    sendJson(res, 200, {
      message: `Hello, ${name}!`,
      service: "api",
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
      ...meta(),
    });
    return;
  }

  if (url.pathname === "/") {
    sendJson(res, 200, {
      service: "api",
      message: "Atlas API — reachable at api.<domain> or via app.<domain>/api/*",
      endpoints: ["/healthz", "/api/health", "/api/hello?name=Atlas", "/"],
      ...meta(),
    });
    return;
  }

  sendJson(res, 404, {
    error: "not_found",
    path: url.pathname,
    endpoints: ["/healthz", "/api/health", "/api/hello?name=Atlas"],
  });
});

server.listen(PORT, HOST, () => {
  console.log(`[api] listening on http://${HOST}:${PORT}`);
});

const shutdown = () => server.close(() => process.exit(0));
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
