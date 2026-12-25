import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import QuickCollectionActions from '../../src/components/movie/quick-collection-actions';

function controls(
  overrides: Partial<Parameters<typeof QuickCollectionActions>[0]> = {},
) {
  return renderToStaticMarkup(
    createElement(QuickCollectionActions, {
      saved: false,
      favorite: false,
      busy: false,
      signedIn: true,
      onToggle: () => {},
      ...overrides,
    }),
  );
}

test('quick lists have a visible heading and an accessible description separate from playback', () => {
  const html = controls();
  const heading = html.match(/<h3 id="([^"]+)">Личные списки<\/h3>/);
  const help = html.match(/<p class="quick-collection-help" id="([^"]+)">/);
  assert(heading && help);
  assert(html.includes(`aria-labelledby="${heading[1]}"`));
  assert(html.includes(`aria-describedby="${help[1]}"`));
  assert.match(
    html,
    /role="group" aria-busy="false" aria-label="Твои коллекции"/,
  );
  assert.match(html, /Добавление в списки не отмечает просмотр/);
  assert.equal((html.match(/aria-pressed="false"/g) || []).length, 2);
  assert.doesNotMatch(html, /<a|<video|<iframe|<dialog/);
});

test('each selected quick-list state has a name, pressed state and visible check', () => {
  const html = controls({ saved: true, favorite: true });
  assert.equal((html.match(/aria-pressed="true"/g) || []).length, 2);
  assert.match(html, /В желаемом/);
  assert.match(html, /В любимом/);
  assert.equal((html.match(/lucide-check/g) || []).length, 2);
  const mixed = controls({ saved: true });
  assert.equal((mixed.match(/aria-pressed="true"/g) || []).length, 1);
  assert.match(mixed, /В любимое/);
});

test('busy quick-list controls disable both actions without dropping their current state', () => {
  const html = controls({ saved: true, busy: true });
  assert.match(html, /aria-busy="true"/);
  assert.equal((html.match(/disabled=""/g) || []).length, 2);
  assert.match(html, /data-saved="true" aria-pressed="true"/);
  assert.match(html, /В желаемом/);
});

test('guest quick-list controls explain sign-in but remain available to open the existing auth flow', () => {
  const html = controls({ signedIn: false });
  assert.match(html, /Для личных списков понадобится вход/);
  assert.match(html, /Добавление не отмечает просмотр/);
  assert.doesNotMatch(html, /disabled=""/);
  assert.match(html, /Буду смотреть/);
});

test('English favorites distinguish adding from the selected state and preserve guest guidance', () => {
  const off = controls({ en: true, signedIn: false });
  assert.match(off, /Personal lists/);
  assert.match(off, /Watch later/);
  assert.match(off, /Add to favorites/);
  assert.match(off, /Sign in to keep personal lists/);
  const on = controls({ en: true, saved: true, favorite: true });
  assert.match(on, /Saved/);
  assert.match(on, /In favorites/);
  assert.doesNotMatch(on, /Add to favorites/);
});
