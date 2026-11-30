// Packs a static web export into a single Cloudflare Pages "advanced mode" _worker.js
// that serves every file from memory (with SPA fallback). Lets a deployment be created
// in one API call without the separate asset-upload flow.
// Usage: node scripts/build-pages-worker.mjs dist pages-worker/_worker.js
import fs from 'node:fs';
import path from 'node:path';

const [dir = 'dist', out = 'pages-worker/_worker.js'] = process.argv.slice(2);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json',
  '.css': 'text/css', '.png': 'image/png', '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.svg': 'image/svg+xml',
};
const TEXT = new Set(['.html', '.js', '.json', '.css', '.svg']);
const files = {};
(function walk(d) {
  for (const name of fs.readdirSync(d)) {
    const full = path.join(d, name);
    if (fs.statSync(full).isDirectory()) walk(full);
    else {
      const rel = '/' + path.relative(dir, full).split(path.sep).join('/');
      const ext = path.extname(name).toLowerCase();
      files[rel] = TEXT.has(ext)
        ? { t: TYPES[ext] ?? 'application/octet-stream', s: fs.readFileSync(full, 'utf8') }
        : { t: TYPES[ext] ?? 'application/octet-stream', b: fs.readFileSync(full).toString('base64') };
    }
  }
})(dir);

const worker = `const FILES = ${JSON.stringify(files)};
const decoded = new Map();
function body(f) {
  if (f.s !== undefined) return f.s;
  let b = decoded.get(f);
  if (!b) { const bin = atob(f.b); b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); decoded.set(f, b); }
  return b;
}
export default {
  async fetch(request) {
    const url = new URL(request.url);
    let p = decodeURIComponent(url.pathname);
    if (p.endsWith('/')) p += 'index.html';
    let f = FILES[p];
    let isIndex = p === '/index.html';
    if (!f) {
      if (/\\.[a-z0-9]+$/i.test(p)) return new Response('Not found', { status: 404 });
      f = FILES['/index.html']; isIndex = true; // client-side routes
    }
    const immutable = p.startsWith('/_expo/') || p.startsWith('/assets/');
    return new Response(body(f), {
      headers: {
        'content-type': f.t,
        'cache-control': isIndex ? 'no-cache' : immutable ? 'public, max-age=31536000, immutable' : 'public, max-age=3600',
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'strict-origin-when-cross-origin',
      },
    });
  },
};
`;
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, worker);
console.log(`${out}: ${Object.keys(files).length} files, ${(worker.length / 1024 / 1024).toFixed(2)} MB`);
