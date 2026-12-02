// Actual auth, account-method routes, OAuth callback + PGlite. Mock only provider HTTP,
// SMTP delivery and Next's request-cookie context. No real mail or remote database.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'node:module';
import { resolve, dirname } from 'node:path';
import { createHash, createHmac } from 'node:crypto';
import { SignJWT } from 'jose';
import { build } from 'esbuild';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { NextRequest } from 'next/server.js';
const root = process.cwd(),
  pg = new PGlite(),
  originalFetch = global.fetch,
  env = { ...process.env },
  cookies = new Map();
try {
  await pg.exec('CREATE ROLE anon;CREATE ROLE authenticated;');
  await pg.exec(
    fs.readFileSync(
      'tests/integration/fixtures/pre-economy-schema.sql',
      'utf8',
    ),
  );
  await pg.exec(fs.readFileSync('scripts/supabase/01-upgrade.sql', 'utf8'));
  for (const role of ['anon', 'authenticated'])
    for (const table of ['mg_account_identities', 'mg_account_challenges'])
      assert.equal(
        (
          await pg.query("select has_table_privilege($1,$2,'SELECT') allowed", [
            role,
            table,
          ])
        ).rows[0].allowed,
        false,
      );
  global.__methodsDb = drizzle(pg);
  global.__methodsCookies = {
    get: (name) => cookies.get(name),
    set: (name, value, options) => cookies.set(name, { value, options }),
  };
  global.__methodsMail = [];
  global.__methodsMailReady = true;
  Object.assign(process.env, {
    NODE_ENV: 'production',
    SITE_URL: 'https://moviemovie.test',
    SESSION_SECRET: 'isolated-account-methods-session-secret-2026',
    TELEGRAM_BOT_TOKEN: 'isolated-fake-bot-token',
    NEXT_PUBLIC_TELEGRAM_BOT_NAME: 'isolated_fake_bot',
    YANDEX_CLIENT_ID: 'fake-id',
    YANDEX_CLIENT_SECRET: 'fake-secret',
  });
  const built = await build({
    stdin: {
      contents:
        "export {GET,POST} from './src/app/api/account-methods/route';export {POST as auth} from './src/app/api/auth/route';export {GET as oauth} from './src/app/api/oauth/[provider]/route';export {getUser,setSession,accountSession} from './src/lib/auth';export {linkTelegram} from './src/lib/account-methods-server';",
      resolveDir: root,
      loader: 'ts',
    },
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    packages: 'external',
    plugins: [
      {
        name: 'isolated-methods',
        setup(b) {
          b.onResolve({ filter: /^@\/db$/ }, () => ({
            path: 'db',
            namespace: 'methods',
          }));
          b.onResolve({ filter: /^next\/headers$/ }, () => ({
            path: 'cookies',
            namespace: 'methods',
          }));
          b.onResolve({ filter: /account-mail$/ }, () => ({
            path: 'mail',
            namespace: 'methods',
          }));
          b.onLoad({ filter: /.*/, namespace: 'methods' }, (args) => ({
            contents:
              args.path === 'db'
                ? 'export const db=globalThis.__methodsDb;'
                : args.path === 'cookies'
                  ? 'export const cookies=async()=>globalThis.__methodsCookies;'
                  : "export const accountMailReady=()=>globalThis.__methodsMailReady;export const sendAccountCode=async(email,code)=>{if(globalThis.__methodsMailFail)throw new Error('isolated SMTP error');globalThis.__methodsMail.push({email,code});};",
            loader: 'js',
          }));
        },
      },
    ],
  });
  const filename = resolve(
      root,
      'tests/integration/account-methods-fixture.cjs',
    ),
    loaded = new Module(filename);
  loaded.paths = Module._nodeModulePaths(dirname(filename));
  loaded._compile(built.outputFiles[0].text, filename);
  const api = loaded.exports;
  const req = (path = '/api/account-methods', body, headers = {}) =>
    new NextRequest(
      'https://moviemovie.test' + path,
      body
        ? {
            method: 'POST',
            headers: { 'content-type': 'application/json', ...headers },
            body: JSON.stringify(body),
          }
        : undefined,
    );
  const post = async (body, status = 200) => {
    const response = await api.POST(req(undefined, body));
    const data = await response.json();
    assert.equal(response.status, status, JSON.stringify(data));
    assert.match(response.headers.get('cache-control'), /private.*no-store/);
    return data;
  };
  const get = async (status = 200) => {
    const response = await api.GET();
    assert.equal(response.status, status);
    return response.json();
  };
  const auth = async (body, status = 200) => {
    const response = await api.auth(req('/api/auth', body));
    const data = await response.json();
    assert.equal(response.status, status, JSON.stringify(data));
    return data;
  };
  const tg = (id) => {
    const data = {
      id,
      first_name: 'Fixture',
      auth_date: Math.floor(Date.now() / 1000),
    };
    data.hash = createHmac(
      'sha256',
      createHash('sha256').update(process.env.TELEGRAM_BOT_TOKEN).digest(),
    )
      .update(
        Object.entries(data)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, v]) => `${k}=${v}`)
          .join('\n'),
      )
      .digest('hex');
    return data;
  };
  await get(401);
  await post({ action: 'telegram', telegramData: tg(123) }, 401);
  const signed = tg(123456),
    telegramUser = (await auth({ action: 'telegram', telegramData: signed }))
      .user,
    id = telegramUser.id;
  assert.equal((await get()).needsBackup, true);
  assert.equal((await get()).email, null);
  assert.equal((await get()).telegram, true);
  const cross = await api.POST(
    req(
      undefined,
      {
        action: 'email-request',
        email: 'backup@example.test',
        password: 'backup-password',
      },
      { origin: 'https://attacker.test' },
    ),
  );
  assert.equal(cross.status, 403);
  global.__methodsMailReady = false;
  await post(
    {
      action: 'email-request',
      email: 'backup@example.test',
      password: 'backup-password',
    },
    503,
  );
  global.__methodsMailReady = true;
  await post(
    {
      action: 'email-request',
      email: 'backup@example.test',
      password: 'short',
    },
    400,
  );
  await post({
    action: 'email-request',
    email: 'Backup@Example.test',
    password: 'backup-password',
  });
  assert.equal(global.__methodsMail.length, 1);
  const code = global.__methodsMail.at(-1).code;
  const pending = (
    await pg.query('select * from mg_account_challenges where user_id=$1', [id])
  ).rows[0];
  assert.notEqual(pending.token_hash, code);
  assert(pending.password_hash.startsWith('$2'));
  assert(!JSON.stringify(await get()).includes(code));
  assert.equal((await get()).email, null);
  await auth(
    {
      action: 'login',
      email: 'backup@example.test',
      password: 'backup-password',
    },
    401,
  );
  await post(
    {
      action: 'email-request',
      email: 'backup@example.test',
      password: 'backup-password',
    },
    429,
  );
  const wrong = code === '111111' ? '222222' : '111111';
  await post({ action: 'email-confirm', code: wrong }, 400);
  assert.equal(
    (
      await pg.query(
        'select attempts from mg_account_challenges where user_id=$1',
        [id],
      )
    ).rows[0].attempts,
    1,
  );
  await post({
    action: 'email-confirm',
    code,
    userId: 999999,
    telegramId: '999',
  });
  assert.equal((await get()).needsBackup, false);
  assert.equal((await get()).email, 'backup@example.test');
  await post({ action: 'email-confirm', code }, 400);
  const original = (
    await pg.query('select username,role,xp from mg_users where id=$1', [id])
  ).rows[0];
  await auth({ action: 'logout' });
  await auth({
    action: 'login',
    email: 'backup@example.test',
    password: 'backup-password',
  });
  assert.equal((await api.getUser()).id, id);
  assert.deepEqual(
    (await pg.query('select username,role,xp from mg_users where id=$1', [id]))
      .rows[0],
    original,
  );
  // Full explicit Yandex link, bound to both OAuth state and this exact existing session.
  let provider = {
    id: '7654321',
    default_email: 'different-yandex@example.test',
    display_name: 'Fixture',
  };
  global.fetch = async (url) =>
    String(url).includes('/token')
      ? Response.json({ access_token: 'fake-token' })
      : Response.json(provider);
  const oauth = async (path, cookie = '') =>
    api.oauth(
      new NextRequest('https://moviemovie.test/api/oauth/yandex' + path, {
        headers: cookie ? { cookie } : {},
      }),
      { params: Promise.resolve({ provider: 'yandex' }) },
    );
  const intent = await post({ action: 'yandex' });
  assert.match(intent.url, /^\/api\/oauth\/yandex\?link=/);
  const started = await oauth(intent.url.split('yandex')[1]);
  const state = new URL(started.headers.get('location')).searchParams.get(
    'state',
  );
  assert(state.startsWith('link.'));
  const oauthCookie = `mg_oauth_yandex=${state}`;
  const callback = `?code=fake-code&state=${state}`;
  assert(
    new URL((await oauth(callback)).headers.get('location')).searchParams.has(
      'linkError',
    ),
  );
  const linked = await oauth(callback, oauthCookie);
  assert.equal(
    new URL(linked.headers.get('location')).searchParams.get('linked'),
    'yandex',
  );
  assert.equal((await api.getUser()).id, id);
  assert.equal((await get()).yandex, true);
  assert(
    new URL(
      (await oauth(callback, oauthCookie)).headers.get('location'),
    ).searchParams.has('linkError'),
    'Replay must not become login',
  );
  await auth({ action: 'logout' });
  const regular = await oauth(''),
    normalState = new URL(regular.headers.get('location')).searchParams.get(
      'state',
    );
  await oauth(
    `?code=fake&state=${normalState}`,
    `mg_oauth_yandex=${normalState}`,
  );
  assert.equal(
    (await api.getUser()).id,
    id,
    'Linked Yandex logs into same account even if its email differs',
  );
  const user2 = (
    await auth({
      action: 'register',
      email: 'other@example.test',
      password: 'other-password',
      username: 'OtherFixture',
    })
  ).user;
  await post({ action: 'telegram', telegramData: signed }, 409);
  assert.equal((await api.getUser()).id, user2.id);
  assert.equal((await get()).telegram, false);
  await post(
    { action: 'telegram', telegramData: { ...tg(555), hash: '0'.repeat(64) } },
    401,
  );
  await post({ action: 'telegram', telegramData: tg(555) });
  assert.equal((await get()).needsBackup, false);
  await auth({ action: 'telegram', telegramData: tg(555) });
  assert.equal((await api.getUser()).id, user2.id);
  // Occupied Yandex cannot be moved between profiles, even with a valid provider proof.
  const collision = await post({ action: 'yandex' });
  const collisionStart = await oauth(collision.url.split('yandex')[1]);
  const collisionState = new URL(
    collisionStart.headers.get('location'),
  ).searchParams.get('state');
  const collisionReply = await oauth(
    `?code=fake&state=${collisionState}`,
    `mg_oauth_yandex=${collisionState}`,
  );
  assert.equal(
    new URL(collisionReply.headers.get('location')).searchParams.get(
      'linkError',
    ),
    'account',
  );
  assert.equal((await get()).yandex, false);
  // Old session is still usable to browse, but cannot add credentials.
  const account = await api.getUser(),
    secret = new Uint8Array(
      createHash('sha256').update(process.env.SESSION_SECRET).digest(),
    );
  const old = await new SignJWT({ id: account.id, sv: account.sessionVersion })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt(Math.floor(Date.now() / 1000) - 700)
    .setExpirationTime('1d')
    .sign(secret);
  cookies.set('mg_session', { value: old });
  assert.equal((await get()).recent, false);
  await post({ action: 'telegram', telegramData: tg(777) }, 428);
  // Five invalid codes commit their counter; expiry and revoked-session binding fail closed.
  const user3 = (await auth({ action: 'telegram', telegramData: tg(888) }))
    .user;
  await post({
    action: 'email-request',
    email: 'third@example.test',
    password: 'third-password',
  });
  const third = global.__methodsMail.at(-1).code;
  for (let n = 0; n < 5; n++)
    await post(
      {
        action: 'email-confirm',
        code: third === '333333' ? '444444' : '333333',
      },
      400,
    );
  await post({ action: 'email-confirm', code: third }, 400);
  assert.equal((await get()).email, null);
  await pg.query(
    "update mg_account_challenges set created_at=now()-interval '2 minutes' where user_id=$1",
    [user3.id],
  );
  await post({
    action: 'email-request',
    email: 'third@example.test',
    password: 'third-password',
  });
  const renewed = global.__methodsMail.at(-1).code;
  await pg.query(
    'update mg_users set session_version=session_version+1 where id=$1',
    [user3.id],
  );
  await post({ action: 'email-confirm', code: renewed }, 401);
  await api.setSession(user3.id);
  await post({ action: 'email-confirm', code: renewed }, 400);
  // Explicitly expire the challenge in this fresh session, then validate no credential is attached.
  await pg.query(
    "update mg_account_challenges set created_at=now()-interval '2 minutes' where user_id=$1",
    [user3.id],
  );
  await post({
    action: 'email-request',
    email: 'third@example.test',
    password: 'third-password',
  });
  const expired = global.__methodsMail.at(-1).code;
  await pg.query(
    "update mg_account_challenges set expires_at=now()-interval '1 second' where user_id=$1",
    [user3.id],
  );
  await post({ action: 'email-confirm', code: expired }, 400);
  await pg.query('update mg_users set is_suspended=true where id=$1', [
    user3.id,
  ]);
  await get(401);
  // Independent account sessions racing for one Telegram identity cannot steal it.
  const raceUsers = (
    await pg.query(
      "insert into mg_users(email,username)values('raceone@example.test','RaceOne'),('racetwo@example.test','RaceTwo') returning id",
    )
  ).rows;
  const sessions = [];
  for (const value of raceUsers) {
    await api.setSession(value.id);
    sessions.push(await api.accountSession(await api.getUser()));
  }
  const races = await Promise.allSettled(
    raceUsers.map((value, index) =>
      api.linkTelegram(value.id, sessions[index], tg(999999)),
    ),
  );
  assert.equal(
    races.filter((result) => result.status === 'fulfilled').length,
    1,
  );
  assert.equal(
    (
      await pg.query(
        "select count(*)::int n from mg_account_identities where provider='telegram' and subject='999999'",
      )
    ).rows[0].n,
    1,
  );
  // A failed credential update leaves both the account and one-use challenge intact.
  const retryId = raceUsers[0].id;
  await api.setSession(retryId);
  await post(
    {
      action: 'email-request',
      email: 'other@example.test',
      password: 'retry-password',
    },
    409,
  );
  await post({
    action: 'email-request',
    email: 'retry@example.test',
    password: 'retry-password',
  });
  const retryCode = global.__methodsMail.at(-1).code;
  await pg.exec(`create function fail_backup_update() returns trigger language plpgsql as $$begin if NEW.id=${retryId} and NEW.password_hash is not null then raise exception 'isolated failure';end if;return NEW;end$$;
    create trigger fail_backup_update before update on mg_users for each row execute function fail_backup_update();`);
  await post({ action: 'email-confirm', code: retryCode }, 500);
  assert.equal(
    (
      await pg.query('select password_hash from mg_users where id=$1', [
        retryId,
      ])
    ).rows[0].password_hash,
    null,
  );
  assert.equal(
    (
      await pg.query(
        "select count(*)::int n from mg_account_challenges where user_id=$1 and purpose='email'",
        [retryId],
      )
    ).rows[0].n,
    1,
  );
  await pg.exec(
    'drop trigger fail_backup_update on mg_users;drop function fail_backup_update();',
  );
  await post({ action: 'email-confirm', code: retryCode });
  // Hourly limits survive changing the requested address and reloading the form.
  const limitedId = raceUsers[1].id;
  await api.setSession(limitedId);
  await post({
    action: 'email-request',
    email: 'limited@example.test',
    password: 'limited-password',
  });
  await pg.query(
    "update mg_account_challenges set sends=5,created_at=now()-interval '2 minutes' where user_id=$1 and purpose='email'",
    [limitedId],
  );
  await post(
    {
      action: 'email-request',
      email: 'another@example.test',
      password: 'limited-password',
    },
    429,
  );
  console.log(
    'PASS account methods: verified email/password and same-profile login, Telegram signatures/conflicts, explicit session-bound Yandex OAuth and same-ID login, no auto-merge, CSRF, rate/attempt/expiry controls, replay/session revocation, stale-session reauth, private projections and RLS denial.',
  );
} finally {
  global.fetch = originalFetch;
  for (const key of Object.keys(process.env))
    if (!(key in env)) delete process.env[key];
  Object.assign(process.env, env);
  for (const key of [
    '__methodsDb',
    '__methodsCookies',
    '__methodsMail',
    '__methodsMailReady',
    '__methodsMailFail',
  ])
    delete global[key];
  await pg.close();
}
