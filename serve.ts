// Sunset Strikers — tiny static file server.
//
// Serves this repository's root on http://localhost:8080 so the game
// can be played offline in a desktop browser. Node 22, standard
// library only. No build step, no dependencies.
//
// Usage:
//   node serve.ts
//   # then open http://localhost:8080

import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = 8080;
const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)));

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
};

/** Map a request path to a file under ROOT, or null when it escapes. */
function resolveFile(urlPath: string): string | null {
  const clean = decodeURIComponent(urlPath.split(/[?#]/)[0] ?? '/');
  const rel = clean === '/' ? 'game/index.html' : normalize(clean).replace(/^[/\\]+/, '');
  const full = join(ROOT, rel);
  if (!full.startsWith(ROOT + sep) && full !== ROOT) return null;
  // The game lives in game/, but it is also served at the root: a
  // request for a file that is not at the repo root falls back to
  // the same path under game/ (so /src/main.js finds game/src/main.js).
  const candidates = [full, join(ROOT, 'game', rel)];
  for (const candidate of candidates) {
    if (!existsSync(candidate)) continue;
    if (statSync(candidate).isDirectory()) {
      const index = join(candidate, 'index.html');
      if (existsSync(index)) return index;
      continue;
    }
    return candidate;
  }
  return null;
}

const server = createServer((req, res) => {
  const file = req.url === undefined ? null : resolveFile(req.url);
  console.log(`${new Date().toISOString()} ${req.method ?? ''} ${req.url ?? ''} -> ${file === null ? '404' : '200'}`);
  if (file === null) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('404 not found\n');
    return;
  }
  const headers = { 'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream' };
  if (req.method === 'HEAD') {
    res.writeHead(200, headers);
    res.end();
    return;
  }
  res.writeHead(200, headers);
  createReadStream(file).pipe(res);
});

server.listen(PORT, () => {
  console.log(`Sunset Strikers served at http://localhost:${PORT}`);
});
