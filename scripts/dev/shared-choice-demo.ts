// Standalone PostgreSQL-compatible in-memory fixture. Never reads DATABASE_URL or production accounts.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { sharedChoiceCommand } from '../../src/lib/shared-choice-server';
import { readJsonObject, RequestError } from '../../src/lib/request-validation';
async function main() {
const pg = new PGlite();
const db = drizzle(pg);
await pg.exec(`create table mg_users(id integer primary key,username text not null);
create table mg_movies(id integer primary key,category text default 'Фильм',duration integer default 100,episodes integer,genre text default 'Драма');
create table mg_bookmarks(id serial primary key,user_id integer not null references mg_users(id),movie_id integer not null references mg_movies(id));
create table mg_watches(id serial primary key,user_id integer not null references mg_users(id),movie_id integer not null references mg_movies(id));
create table mg_watch_rooms(id text primary key,host_id integer not null references mg_users(id),movie_id integer not null references mg_movies(id),state text default 'paused',time integer default 0,updated_at timestamp not null default now());
insert into mg_users select n,'Участник '||n from generate_series(1,3) n;
insert into mg_movies(id,duration,genre) values(1,90,'Приключения'),(2,105,'Драма'),(3,120,'Драма');
insert into mg_watches(user_id,movie_id) values(2,1);
insert into mg_bookmarks(user_id,movie_id) values(1,2),(2,1),(2,3),(3,2);`);
await pg.exec(await readFile('scripts/migrations/20261122-zzzzzzzzzzzz-shared-choice.sql', 'utf8'));
await pg.exec(await readFile('scripts/migrations/20261122-zzzzzzzzzzzzz-shared-choice-rewatch.sql', 'utf8'));
await pg.exec(await readFile('scripts/migrations/20261122-zzzzzzzzzzzzzz-shared-choice-rules.sql', 'utf8'));
await pg.exec(await readFile('scripts/migrations/20261122-zzzzzzzzzzzzzzz-shared-cinema-session.sql', 'utf8'));
const { outputFiles } = await build({ entryPoints: ['scripts/dev/shared-choice-demo.tsx'], bundle: true, write: false, platform: 'browser', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' } });
const css = (await Promise.all(['src/app/globals.css', 'src/styles/material-cards.css', 'src/components/movie/material-cover.css', 'src/components/community/shared-cinema-choice.css'].map(path => readFile(path, 'utf8')))).join('\n').replace('@import "tailwindcss";', '');
const server = createServer(async (req, res) => {
  const path = new URL(req.url ?? '/', 'http://fixture.invalid');
  if (path.pathname === '/api/rooms/choice') {
    res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'private, no-store');
    try {
      const userId = Number(req.headers['x-demo-viewer']);
      if (![1, 2, 3].includes(userId)) throw new RequestError('Выбери тестового участника', 401);
      let body: Record<string, unknown>;
      if (req.method === 'GET') body = { action: path.searchParams.has('roomId') ? 'read' : 'list', roomId: path.searchParams.get('roomId') };
      else if (req.method === 'POST') {
        let text = '';
        for await (const chunk of req) { text += chunk; if (Buffer.byteLength(text) > 65536) throw new RequestError('Слишком большой запрос', 413); }
        const request = new Request(`http://${req.headers.host}${req.url}`, { method: 'POST', headers: req.headers as HeadersInit, body: text });
        body = await readJsonObject(request);
      } else throw new RequestError('Метод не поддерживается', 405);
      const result = await db.transaction(tx => sharedChoiceCommand(tx, userId, body));
      res.end(JSON.stringify(result));
    } catch (error) {
      res.statusCode = error instanceof RequestError ? error.status : 500;
      res.end(JSON.stringify({ error: error instanceof RequestError ? error.message : 'Ошибка тестового сервера' }));
    }
    return;
  }
  if (path.pathname === '/bundle.js') { res.writeHead(200, { 'Content-Type': 'application/javascript' }); return res.end(outputFiles[0].text); }
  if (path.pathname !== '/' && path.pathname !== '/watchroom' && !/^\/room\/[a-f0-9]{32}$/.test(path.pathname)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(`<!doctype html><html lang="ru"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Общий выбор · изолированный стенд</title><style>${css}
:root{--bg:#101418;--surface:#1a2026;--surface2:#242c33;--text:#f4ede1;--muted:#b2b5b8;--accent:#e0bd82;--border:#ffffff22;--border-hi:#ffffff3a}
body{background:var(--bg);color:var(--text);font:15px/1.6 system-ui}.choice-demo{max-width:1100px;margin:auto;padding:24px}.choice-demo-banner{border:1px dashed #e0bd8270;padding:18px;margin-bottom:24px;border-radius:12px}.choice-demo-banner>b{font-size:11px;letter-spacing:1px}.choice-demo-banner p{font-size:12px;color:var(--muted)}.choice-demo-banner label{display:inline-grid;gap:4px;font-size:12px;margin:12px 12px 0 0}.choice-demo-banner :is(select,button){padding:10px;background:var(--surface2);color:var(--text);border:1px solid var(--border-hi);border-radius:7px}
</style><div id="root"></div><script>const originalFetch=window.fetch.bind(window);window.fetch=(url,options={})=>originalFetch(url,{...options,headers:{...options.headers,'x-demo-viewer':sessionStorage.getItem('demo-choice-viewer')||'1'}});</script><script src="/bundle.js"></script></html>`);
});
server.listen(Number(process.env.PORT ?? 3102), '0.0.0.0', () => console.log(`Shared choice fixture listening on 0.0.0.0:${(server.address() as { port: number }).port}`));

}
main().catch(error => { console.error(error instanceof Error ? error.message : 'Fixture failed'); process.exitCode = 1; });
