import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  CURSOR_COLLECTION,
  DEFAULT_CURSOR,
  isCursorChoice,
  parseCursorPreference,
} from '../../src/lib/cursor-collection';
import CinemaCursor from '../../src/components/shell/cinema-cursor';
import CursorSettings from '../../src/components/shell/cursor-settings';

const css = readFileSync('src/components/shell/cinema-cursor.css', 'utf8');

test('exactly five original cursors plus the system choice; only predefined IDs are accepted', () => {
  assert.equal(CURSOR_COLLECTION.length, 5);
  assert.equal(new Set(CURSOR_COLLECTION.map((cursor) => cursor.id)).size, 5);
  assert.equal(DEFAULT_CURSOR, 'premiere');
  for (const id of [
    'system',
    ...CURSOR_COLLECTION.map((cursor) => cursor.id),
  ]) {
    assert.equal(isCursorChoice(id), true);
    assert.equal(parseCursorPreference(id), id);
  }
  assert.equal(parseCursorPreference(null), DEFAULT_CURSOR);
  assert.equal(parseCursorPreference(undefined), DEFAULT_CURSOR);
  for (const value of [
    '',
    'unknown',
    'SYSTEM',
    '../evil.svg',
    'url(https://example.test/)',
    {},
    1,
    false,
  ]) {
    assert.equal(isCursorChoice(value), false);
    assert.equal(parseCursorPreference(value), 'system');
  }
});

test('local 32px assets have valid hotspots, contrasting outlines and no scripts, links or animation', () => {
  const paths = new Set<string>();
  for (const cursor of CURSOR_COLLECTION) {
    assert(cursor.x >= 0 && cursor.x < 32 && cursor.y >= 0 && cursor.y < 32);
    let normal = '';
    for (const suffix of ['', '-pointer']) {
      const svg = readFileSync(
        `public/cursors/${cursor.id}${suffix}.svg`,
        'utf8',
      );
      assert.match(svg, /width="32" height="32" viewBox="0 0 32 32"/);
      assert.match(svg, /stroke="#ffffff"/);
      assert.match(svg, /stroke="#10151c"/);
      assert.doesNotMatch(
        svg,
        /<script|<foreignObject|<image|<animate|<filter|\bon\w+=|\bhref=|url\(/i,
      );
      assert(
        css.includes(
          `url('/cursors/${cursor.id}${suffix}.svg') ${cursor.x} ${cursor.y}`,
        ),
      );
      if (!suffix) normal = svg;
      else assert.notEqual(svg, normal);
    }
    // Geometry, not just a palette swap, differs between the five designs.
    paths.add(
      [...normal.matchAll(/\bd="([^"]+)"/g)].map((match) => match[1]).join('|'),
    );
  }
  assert.equal(paths.size, 5);
});

test('cursor CSS is progressive, pointer-capability gated and retains OS semantic states', () => {
  assert.match(
    css,
    /\(hover: hover\) and \(pointer: fine\) and \(forced-colors: none\)/,
  );
  assert.match(css, /var\(--cinema-cursor\), auto/);
  assert.match(css, /var\(--cinema-cursor-pointer\), pointer/);
  for (const native of [
    'text',
    'ew-resize',
    'auto',
    'grab',
    'grabbing',
    'progress',
    'not-allowed',
  ])
    assert(css.includes(`cursor: ${native};`));
  assert.doesNotMatch(css, /cursor:\s*none|animation:|transition:|!important/);
});

test('controller renders nothing during SSR and never creates an overlay or pointer animation loop', () => {
  assert.equal(renderToStaticMarkup(createElement(CinemaCursor)), '');
  const source = readFileSync('src/components/shell/cinema-cursor.tsx', 'utf8');
  assert.doesNotMatch(
    source,
    /addEventListener|requestAnimationFrame|createPortal|setInterval/,
  );
});

test('gallery renders six labeled native radios, real previews and a checked system SSR fallback', () => {
  const html = renderToStaticMarkup(createElement(CursorSettings));
  assert.equal((html.match(/type="radio"/g) || []).length, 6);
  assert.equal((html.match(/checked=""/g) || []).length, 1);
  assert.match(html, /aria-label="Системный курсор"[^>]+checked=""/);
  assert.match(html, /Курсор сайта/);
  for (const cursor of CURSOR_COLLECTION) {
    assert(html.includes(`aria-label="${cursor.ru}"`));
    assert(html.includes(`/cursors/${cursor.id}.svg`));
  }
  assert.match(html, /role="status">Выбрано: системный курсор/);
  assert.match(html, /сенсорных экранах/);
});

test('gallery has English labels without changing IDs or persistence semantics', () => {
  const html = renderToStaticMarkup(
    createElement(CursorSettings, { en: true }),
  );
  assert.match(html, /Cursor collection/);
  assert.match(html, /aria-label="System cursor"/);
  for (const cursor of CURSOR_COLLECTION)
    assert(html.includes(`aria-label="${cursor.en}"`));
});
