// Local, read-only demo of the production cover. No DB or provider proxying.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
const { outputFiles } = await build({
  entryPoints: ['scripts/dev/trailer-preview-demo.tsx'], bundle: true, write: false,
  platform: 'browser', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' },
});
const css = await readFile('src/styles/material-cards.css', 'utf8') + await readFile('src/components/movie/material-cover.css', 'utf8');
const sample = await readFile('tests/browser/fixtures/hover-motion.mp4');
const server = createServer((req, res) => {
  if (req.url === '/bundle.js') {
    res.writeHead(200, { 'Content-Type': 'application/javascript' });
    return res.end(outputFiles[0].text);
  }
  if (req.url === '/sample-trailer.mp4') {
    res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': sample.length, 'Cache-Control': 'no-store' });
    return res.end(sample);
  }
  if (req.url !== '/') { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(`<!doctype html><html lang="ru"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Проверка автотрейлеров</title><style>${css}
*{box-sizing:border-box}body{margin:0;background:#0a0d0e;color:#ecefea;font:16px/1.6 system-ui}
main{max-width:880px;padding:32px;margin:auto}h1{line-height:1.2}p{color:#b8bfbc}.eyebrow{color:#d8ff9b;font-size:12px}
.demo-cards{display:flex;gap:32px;align-items:flex-start;flex-wrap:wrap;margin:32px 0}
.demo-cover{display:block;position:relative;width:100%;aspect-ratio:2/3;overflow:hidden;border-radius:16px;border:1px solid #a5d5af;background:#17221b}
.demo-poster{position:relative;display:grid;place-items:center;height:100%;padding:14px;text-align:center}.demo-cover>img{width:100%;height:100%;object-fit:cover}.note{font-size:13px}article b{display:block;margin-top:12px;font-size:13px}
.demo-actions{display:flex;flex-wrap:wrap;gap:12px;margin:14px 0}.demo-manual{overflow:auto;margin:16px 0}.demo-manual :is(video,iframe){display:block;width:100%;min-width:320px;height:340px;border:0;background:#111}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#151b18;padding:16px;border-radius:8px;max-height:360px;overflow:auto;font-size:12px}h2{font-size:21px;margin-top:32px}details{margin:24px 0}form{display:flex;flex-wrap:wrap;gap:12px}label{width:100%}input{min-width:0;flex:1;background:#151b18;border:1px solid #4a5d50;color:white;padding:12px;border-radius:8px}button{border:0;background:#d8ff9b;padding:12px;border-radius:8px;cursor:pointer}
</style><div id="root"></div><script src="/bundle.js"></script></html>`);
});
const port = Number(process.env.PORT || 3100);
server.listen(port, '0.0.0.0', () => console.log(`Trailer demo listening on 0.0.0.0:${server.address().port}`));
