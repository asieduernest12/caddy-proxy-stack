<?php
declare(strict_types=1);

$hostname = gethostname() ?: 'unknown';
$env = getenv('APP_ENV') ?: 'local';
$forwardedFor = $_SERVER['HTTP_X_FORWARDED_FOR'] ?? '(direct or not set)';
$host = $_SERVER['HTTP_HOST'] ?? 'unknown';
$generatedAt = gmdate('c');
?>
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Atlas Legacy · PHP/Apache</title>
    <style>
      :root { color-scheme: light; --ink:#1e2119; --muted:#666a5c; --line:#dedccf; --panel:#fffdf6; --accent:#8a4f12; }
      * { box-sizing:border-box; }
      body { margin:0; background:#f6f3e9; color:var(--ink); font-family:system-ui,-apple-system,"Segoe UI",sans-serif; line-height:1.5; }
      main { width:min(760px, calc(100% - 2.5rem)); margin:0 auto; padding:3.5rem 0; }
      .eyebrow { margin:0 0 .4rem; color:var(--accent); font:600 .75rem/1.2 ui-monospace,Menlo,Consolas,monospace; letter-spacing:.12em; text-transform:uppercase; }
      h1 { margin:0 0 .75rem; font-size:clamp(2rem,4vw,2.75rem); letter-spacing:-.03em; }
      p { color:var(--muted); }
      dl { display:grid; grid-template-columns:minmax(10rem, 16rem) 1fr; margin:1.5rem 0 0; border:1px solid var(--line); border-radius:.9rem; overflow:hidden; background:var(--panel); font-size:.9rem; }
      dt, dd { margin:0; padding:.7rem .85rem; border-bottom:1px solid var(--line); }
      dt { color:var(--muted); font-weight:600; }
      dt:last-of-type, dd:last-of-type { border-bottom:0; }
      code { padding:.1em .35em; border:1px solid var(--line); border-radius:.35em; background:#f1efe4; font-family:ui-monospace,Menlo,Consolas,monospace; font-size:.88em; }
    </style>
  </head>
  <body>
    <main>
      <p class="eyebrow">Legacy backend · PHP <?= htmlspecialchars(PHP_VERSION, ENT_QUOTES, 'UTF-8') ?> on Apache</p>
      <h1>Atlas Legacy</h1>
      <p>This service represents a PHP/Laravel-style backend running on port 80. It is proxied on its own host and blocks dotfiles before they reach Apache.</p>
      <dl>
        <dt>Service</dt><dd>legacy (PHP/Apache)</dd>
        <dt>Container hostname</dt><dd><?= htmlspecialchars($hostname, ENT_QUOTES, 'UTF-8') ?></dd>
        <dt>Host header</dt><dd><code><?= htmlspecialchars($host, ENT_QUOTES, 'UTF-8') ?></code></dd>
        <dt>X-Forwarded-For</dt><dd><code><?= htmlspecialchars($forwardedFor, ENT_QUOTES, 'UTF-8') ?></code></dd>
        <dt>APP_ENV</dt><dd><?= htmlspecialchars($env, ENT_QUOTES, 'UTF-8') ?></dd>
        <dt>Rendered at (UTC)</dt><dd><?= htmlspecialchars($generatedAt, ENT_QUOTES, 'UTF-8') ?></dd>
      </dl>
    </main>
  </body>
</html>
