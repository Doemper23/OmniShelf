// Packs a single-bundle web export into one self-contained HTML page (scripts, fonts and
// images inlined) for sandboxed previews that allow no network and no lazy chunk loading.
// Usage: EXPO_PUBLIC_DEMO=1 OMNISHELF_SINGLE_BUNDLE=1 npx expo export -p web --output-dir dist-preview
//        node scripts/build-preview.mjs dist-preview preview/omnishelf-preview.html
import fs from 'node:fs';
import path from 'node:path';

const [dir = 'dist-preview', out = 'preview/omnishelf-preview.html'] = process.argv.slice(2);
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
const mime = { '.ttf': 'font/ttf', '.png': 'image/png', '.ico': 'image/x-icon' };

let js = scripts.map((src) => fs.readFileSync(path.join(dir, src), 'utf8')).join('\n;\n');
// Inline every asset the bundle references by absolute URL ("/assets/...").
js = js.replace(/"(\/assets\/[^"]+?\.(ttf|png))"/g, (whole, url) => {
  const file = path.join(dir, decodeURIComponent(url));
  if (!fs.existsSync(file)) return whole;
  return JSON.stringify(`data:${mime[path.extname(file)]};base64,${fs.readFileSync(file).toString('base64')}`);
});
js = js.replace(/<\/script/gi, '<\\/script');

const page = `<title>OmniShelf Preview</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap">
<style>
  :root { color-scheme: light; }
  html, body { height: 100%; background: #FFFFFF; }
  body { overflow: hidden; }
  #root { display: flex; height: 100%; flex: 1; }
</style>
<div id="root"></div>
<script>
  // The router reads location.pathname; previews are served under an arbitrary path.
  try { if (location.pathname !== '/') history.replaceState(null, '', '/' + location.hash); } catch (e) {}
</script>
<script>${js}</script>
`;
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, page);
console.log(`${out}: ${(page.length / 1024 / 1024).toFixed(2)} MB`);
