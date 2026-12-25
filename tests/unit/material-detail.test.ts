import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import {
  DetailDescription,
  DetailTags,
  detailTitleStyle,
} from '../../src/components/movie/material-detail-parts';

test('long material titles get smaller ceilings without truncating text', () => {
  const maximum = (n: number) =>
    Number.parseInt(
      (detailTitleStyle('Я'.repeat(n)) as Record<string, string>)[
        '--detail-title-max'
      ],
    );
  assert.equal(maximum(20), 38);
  assert.equal(maximum(60), 34);
  assert.equal(maximum(90), 30);
  assert.equal(maximum(150), 27);
});
test('description is initially clamped and safely escaped; empty descriptions add no space', () => {
  assert.equal(
    renderToStaticMarkup(createElement(DetailDescription, { text: '  ' })),
    '',
  );
  const html = renderToStaticMarkup(
    createElement(DetailDescription, { text: '<script>alert(1)</script>' }),
  );
  assert.match(html, /detail-synopsis-clamped/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>/);
});
test('tags deduplicate genres/studios and hide overflow behind a labelled disclosure', () => {
  const html = renderToStaticMarkup(
    createElement(DetailTags, {
      genre: 'Драма, Драма, Комедия, Аниме, История, Детектив',
      studio: 'Студия',
      go: () => {},
    }),
  );
  assert.equal((html.match(/>Драма<\/button>/g) || []).length, 1);
  assert.equal((html.match(/hidden=""/g) || []).length, 2);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /Ещё 2/);
});
test('material header keeps unrelated actions out and seasons out of the lower page', () => {
  const source = readFileSync(
    'src/components/movie/movie-detail-page.tsx',
    'utf8',
  );
  const detail = source;
  assert.doesNotMatch(
    detail,
    /CinemaSearchLink|Мнения сообщества ·|Кинозал<\/button>/,
  );
  assert.match(detail, /detail-library-actions/);
  assert.match(detail, /Открыть комментарии/);
  const series = readFileSync('src/components/movie/series-panel.tsx', 'utf8');
  assert.match(series, /aria-haspopup="dialog"/);
  assert.match(series, /element.showModal\(\)/);
  assert.match(series, /Несохранённые изменения редактора/);
});

test('detail groups separate playback from the manual diary toggle', async () => {
  const { default: MaterialActionGroups } = await import(
    '../../src/components/movie/material-action-groups'
  );
  const html = renderToStaticMarkup(
    createElement(MaterialActionGroups, {
      title: 'Фильм',
      playbackUrl: 'https://cdn.example.com/movie.mp4',
      watchUrl: 'https://example.com/watch',
      trailerUrl: 'https://cdn.example.com/trailer.mp4',
      watched: false,
      onTrailer: () => {},
      onWatched: () => {},
    }),
  );
  assert.match(html, /role="group" aria-label="Просмотр и трейлер"/);
  assert.match(html, /role="group" aria-label="Отметка в дневнике"/);
  assert.match(html, /aria-pressed="false"/);
  assert.match(html, /aria-describedby="[^"]+"/);
  assert.match(html, /запуск видео не меняет дневник/);
  assert(html.indexOf('Где посмотреть ещё') > html.indexOf('>Смотреть<'));
  assert.doesNotMatch(html, /<iframe|<video|<dialog/);
});

test('invalid or absent sources leave no empty viewing group; watched remains reversible', async () => {
  const { default: MaterialActionGroups } = await import(
    '../../src/components/movie/material-action-groups'
  );
  for (const playbackUrl of [
    undefined,
    '',
    'not-a-url',
    'https://example.com/page',
  ]) {
    const html = renderToStaticMarkup(
      createElement(MaterialActionGroups, {
        title: 'Фильм',
        playbackUrl,
        trailerUrl: 'invalid',
        watched: true,
        onTrailer: () => {},
        onWatched: () => {},
      }),
    );
    assert.doesNotMatch(
      html,
      /detail-viewing-actions|detail-play-actions|detail-trailer-button/,
    );
    assert.match(html, /aria-pressed="true"/);
    assert.match(html, /Просмотрено/);
  }
});

test('trailer-only and external-only materials retain their available action', async () => {
  const { default: MaterialActionGroups } = await import(
    '../../src/components/movie/material-action-groups'
  );
  const props = {
    title: 'Фильм',
    watched: false,
    onTrailer: () => {},
    onWatched: () => {},
  };
  const trailer = renderToStaticMarkup(
    createElement(MaterialActionGroups, {
      ...props,
      trailerUrl: 'https://cdn.example.com/trailer.mp4',
    }),
  );
  assert.match(trailer, /detail-trailer-button/);
  assert.match(trailer, /aria-haspopup="dialog"/);
  assert.doesNotMatch(trailer, /detail-play-actions/);
  const external = renderToStaticMarkup(
    createElement(MaterialActionGroups, {
      ...props,
      watchUrl: 'https://example.com/watch',
    }),
  );
  assert.match(external, /Где посмотреть ещё/);
  assert.doesNotMatch(external, />Смотреть<|detail-trailer-button/);
});

test('diary status names the saved state without implying video playback verification', async () => {
  const { DetailDiaryStatus } = await import(
    '../../src/components/movie/material-action-groups'
  );
  for (const [watched, saved, state, label] of [
    [false, false, 'unmarked', 'Ещё не отмечено'],
    [false, true, 'saved', 'В желаемом'],
    [true, false, 'watched', 'Просмотр отмечен'],
    [true, true, 'watched', 'Просмотр отмечен'],
  ] as const) {
    const html = renderToStaticMarkup(
      createElement(DetailDiaryStatus, { watched, saved }),
    );
    assert.match(html, new RegExp(`data-state="${state}"`));
    assert(html.includes(label));
  }
});
