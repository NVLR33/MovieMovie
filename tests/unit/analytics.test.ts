import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ANALYTICS_CONSENT_KEY, METRIKA_COUNTER_ID, analyticsHostAllowed, analyticsPage, analyticsReferrer, analyticsSiteOrigin, parseAnalyticsConsent } from '../../src/lib/analytics';
import { MetrikaClient } from '../../src/lib/analytics-client';

test('analytics only allows public routes and never returns queries, hashes, titles or account identifiers', () => {
  assert.deepEqual(analyticsPage('/catalog?search=private@example.test#secret'), { path: '/catalog', title: 'moviemovie · Каталог' });
  assert.deepEqual(analyticsPage('/movie/123?token=secret'), { path: '/movie/123', title: 'moviemovie · Тайтл' });
  for (const path of ['/profile', '/watchlist', '/favorites', '/wrapped', '/user/123', '/compare/123', '/chat', '/room/private', '/admin', '/api/auth', '/oauth/yandex', '/birthdays', '/friends', '/unknown', '//evil.test', 'https://evil.test/catalog', '/movie/01', '/movie/2147483648']) assert.equal(analyticsPage(path), null, path);
});
test('analytics host, referrer and consent parsing fail closed', () => {
  assert.equal(METRIKA_COUNTER_ID, 114880730); assert.equal(ANALYTICS_CONSENT_KEY, 'mg_analytics_consent_v1');
  for (const host of ['localhost', '127.0.0.1', '3012-test.e2b.app', 'moviemovie.ru.evil.test']) assert.equal(analyticsHostAllowed(host), false);
  assert.equal(analyticsSiteOrigin('https://cinema.example/path?secret=value'), 'https://cinema.example');
  assert.equal(analyticsSiteOrigin('https://user:secret@cinema.example'), null);
  assert.equal(analyticsSiteOrigin('http://cinema.example'), null);
  assert(analyticsHostAllowed('cinema.example', 'https://cinema.example'));
  assert(!analyticsHostAllowed('3012-fixture.e2b.app', 'https://3012-fixture.e2b.app'));
  assert(analyticsHostAllowed('moviemovie.ru')); assert(analyticsHostAllowed('www.moviemovie.ru'));
  assert.equal(analyticsReferrer('https://example.test/private?email=secret#code'), 'https://example.test/');
  assert.equal(analyticsReferrer('https://moviemovie.ru/api/oauth?code=secret'), '');
  assert.equal(analyticsReferrer('javascript:secret'), '');
  assert.equal(parseAnalyticsConsent('accepted'), 'accepted'); assert.equal(parseAnalyticsConsent('declined'), 'declined');
  for (const value of [null, 'true', 'unknown', 'malformed']) assert.equal(parseAnalyticsConsent(value), 'unknown');
});
test('Metrika lifecycle: opt-in only, safe hits/goals, deduplication, private-route pause, revoke and stale load protection', () => {
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, 'window'), oldDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const calls: unknown[][] = [], scripts: { onload: (() => void) | null; onerror: (() => void) | null; removed?: boolean; src?: string; referrerPolicy?: string; remove: () => void }[] = [];
  const location = new URL('https://moviemovie.ru/catalog?search=private@example.test#secret');
  const fakeWindow = { location, ym: (...args: unknown[]) => calls.push(args) };
  const fakeDocument = { referrer: 'https://source.test/private?token=secret', createElement: () => { const el = { onload: null, onerror: null, remove() { this.removed = true; }, removed: false }; return el; }, head: { appendChild: (el: typeof scripts[number]) => scripts.push(el) } };
  Object.defineProperty(globalThis, 'window', { configurable: true, value: fakeWindow });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: fakeDocument });
  try {
    const client = new MetrikaClient();
    client.context('unknown', '/catalog'); client.goal('search'); client.context('declined', '/catalog');
    assert.equal(scripts.length, 0); assert.equal(calls.length, 0);
    client.context('accepted', '/profile'); assert.equal(scripts.length, 0);
    client.context('accepted', '/catalog'); client.context('accepted', '/catalog'); assert.equal(scripts.length, 1);
    assert.equal(scripts[0].referrerPolicy, 'no-referrer'); assert(scripts[0].src?.includes('114880730'));
    scripts[0].onload?.(); assert.equal(calls[0][1], 'init');
    const config = calls[0][2] as Record<string, unknown>;
    for (const feature of ['webvisor', 'clickmap', 'trackLinks', 'accurateTrackBounce', 'trackHash', 'ecommerce']) assert.equal(config[feature], false);
    assert.equal(config.defer, true); assert.equal(config.url, 'https://moviemovie.ru/catalog'); assert.equal(config.referrer, 'https://source.test/');
    assert.equal(calls.filter(c => c[1] === 'hit').length, 1);
    client.context('accepted', '/catalog'); client.goal('search'); // skip goals when query/hash exists
    assert.equal(calls.filter(c => c[1] === 'reachGoal').length, 0);
    location.search = ''; location.hash = ''; client.goal('search');
    assert.deepEqual(calls.at(-1), [114880730, 'reachGoal', 'search']);
    client.goal('private-user' as 'search'); assert.equal(calls.filter(c => c[1] === 'reachGoal').length, 1);
    client.context('accepted', '/admin'); const paused = calls.length; client.goal('rating_save'); assert.equal(calls.length, paused); assert.equal(calls.at(-1)?.[1], 'destruct');
    location.pathname = '/movie/7'; client.context('accepted', '/movie/7');
    assert.equal(scripts.length, 1); assert.equal(calls.at(-1)?.[2], 'title_open');
    client.context('declined', '/movie/7'); const revoked = calls.length; client.goal('rating_save'); assert.equal(calls.length, revoked);
    assert(!JSON.stringify(calls).includes('secret')); assert(!JSON.stringify(calls).includes('private@example.test'));
    client.destroy();
    const late = new MetrikaClient(); late.context('accepted', '/catalog'); const load = scripts.at(-1)?.onload; late.context('declined', '/catalog'); const n = calls.length; load?.(); assert.equal(calls.length, n);
    assert(scripts.at(-1)?.removed); late.destroy();
  } finally {
    if (oldWindow) Object.defineProperty(globalThis, 'window', oldWindow); else Reflect.deleteProperty(globalThis, 'window');
    if (oldDocument) Object.defineProperty(globalThis, 'document', oldDocument); else Reflect.deleteProperty(globalThis, 'document');
  }
});
