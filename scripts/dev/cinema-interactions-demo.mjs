// Isolated fixture server. No DB, credentials, external APIs or file browsing.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
const { outputFiles } = await build({
  entryPoints: ['scripts/dev/cinema-interactions-demo.tsx'], bundle: true, write: false,
  platform: 'browser', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' },
});
const css = (await Promise.all([
  'src/app/globals.css', 'src/styles/cinema-pages.css', 'src/styles/material-cards.css',
  'src/components/movie/material-cover.css',
  'src/components/catalog/cinema-roulette.css', 'src/components/catalog/roulette-machines.css',
].map(path => readFile(path, 'utf8')))).join('\n').replace('@import "tailwindcss";', '');
const server = createServer((req, res) => {
  if (req.url === '/bundle.js') {
    res.writeHead(200, { 'Content-Type': 'application/javascript' });
    return res.end(outputFiles[0].text);
  }
  if (req.url !== '/') { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(`<!doctype html><html lang="ru"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Кино в фокусе · Барабан</title><style>${css}
:root{--bg:#101316;--surface:#191d22;--surface2:#22282c;--text:#f3ecdf;--muted:#a9adb0;--subtle:#8d9299;--accent:#e3c38b;--border:#ffffff20;--border-hi:#ffffff38;--radius:14px;--font-golos:system-ui}
body{margin:0;background:var(--bg);color:var(--text);font:15px/1.6 system-ui}.interactions-demo{max-width:1160px;margin:auto;padding:48px 28px 80px}.interactions-demo h1{font-size:clamp(28px,4vw,48px);margin:12px 0}.interactions-demo>p{max-width:760px;color:var(--muted)}.demo-disclaimer{font-size:12px}.demo-toolbar{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin:24px 0}.interactions-demo>.film-grid{padding:6px 0}.demo-other-grid{margin-top:48px}.demo-other-grid .film-grid{max-width:420px;grid-template-columns:1fr 1fr}.demo-other-grid h2{font-size:20px;margin-bottom:16px}.interactions-demo .film-grid:not(.material-view-list):not(.material-view-compact){grid-template-columns:repeat(4,minmax(0,1fr))}@media(max-width:600px){.interactions-demo{padding:28px 18px}.interactions-demo .film-grid:not(.material-view-list):not(.material-view-compact){grid-template-columns:repeat(2,minmax(0,1fr))}}
</style><div id="root"></div><script src="/bundle.js"></script></html>`);
});
server.listen(Number(process.env.PORT ?? 3101), '0.0.0.0', () => console.log(`Cinema interactions listening on 0.0.0.0:${server.address().port}`));
