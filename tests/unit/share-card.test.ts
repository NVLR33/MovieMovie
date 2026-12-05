import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  renderShareCardSvg,
  resolveShareUrl,
  shareSocialLinks,
  shareCardDimensions,
  wrapShareText,
  SHARE_CARD_THEMES,
  type ShareContent,
} from '../../src/lib/share-card';
const movie: ShareContent = {
  type: 'movie',
  title: 'Фильм <&> «Одна история»',
  description: 'СЕКРЕТНЫЙ СЮЖЕТ',
  subtitle: '2024 · Драма · ★ 8.5',
  url: '/movie/42',
};

test('share URLs preserve real web routes and reject executable or ambiguous targets', () => {
  assert.equal(
    resolveShareUrl('/movie/42?tab=reviews', 'https://cinema.test'),
    'https://cinema.test/movie/42?tab=reviews',
  );
  assert.equal(
    resolveShareUrl('https://cinema.test/movie/42', 'https://preview.test'),
    'https://cinema.test/movie/42',
  );
  for (const value of [
    '',
    'javascript:alert(1)',
    'data:text/html,evil',
    'file:///etc/passwd',
    '//evil.test/movie',
    'https://user:pass@evil.test',
    '/\\evil.test',
    '/movie/1\n',
    'https://evil.test/a b',
  ])
    assert.equal(resolveShareUrl(value, 'https://cinema.test'), '', value);
});
test('social links encode the exact URL and public title without inventing an image upload', () => {
  const url = 'https://cinema.test/movie/42?a=1&b=2';
  const links = shareSocialLinks(url, 'Кино & друзья')!;
  const tg = new URL(links.telegram),
    vk = new URL(links.vk);
  assert.equal(tg.origin, 'https://t.me');
  assert.equal(tg.searchParams.get('url'), url);
  assert.equal(tg.searchParams.get('text'), 'Кино & друзья — moviemovie');
  assert.equal(vk.searchParams.get('url'), url);
  assert.equal(vk.searchParams.has('image'), false);
  assert.equal(shareSocialLinks('javascript:evil()', movie.title), null);
});
test('post retains the original output size and story uses its advertised dimensions', () => {
  assert.deepEqual(shareCardDimensions('post'), { width: 1080, height: 1350 });
  assert.deepEqual(shareCardDimensions('story'), { width: 1080, height: 1920 });
});
test('card lines wrap words, bound unbroken titles and preserve Unicode graphemes', () => {
  assert.deepEqual(wrapShareText('  Наш   тихий\nвечер  ', 10, 3), [
    'Наш тихий',
    'вечер',
  ]);
  assert.deepEqual(
    wrapShareText('БезПробелов'.repeat(20), 10, 2).map(
      (line) => [...line].length,
    ),
    [10, 10],
  );
  assert.equal(wrapShareText('👨‍👩‍👧‍👦'.repeat(5), 3, 1)[0], '👨‍👩‍👧‍👦👨‍👩‍👧‍👦…');
  assert.deepEqual(wrapShareText('Текст', 0, 1), []);
  assert.deepEqual(wrapShareText('', 20, 2), []);
});
test('all themes and formats render bounded escaped self-contained artwork without plot or query secrets', () => {
  const before = JSON.stringify(movie);
  for (const theme of Object.keys(
    SHARE_CARD_THEMES,
  ) as (keyof typeof SHARE_CARD_THEMES)[])
    for (const format of ['post', 'story'] as const) {
      const svg = renderShareCardSvg(movie, {
        theme,
        format,
        url: 'https://cinema.test/movie/42?secret=PRIVATE_TOKEN#fragment',
        posterData: 'data:image/png;base64,cG9zdGVy',
        logoData: 'data:image/png;base64,bG9nbw==',
      });
      assert.match(svg, /Фильм &lt;&amp;&gt;/);
      assert.match(svg, /data:image\/png;base64,cG9zdGVy/);
      assert.match(svg, /cinema.test\/movie\/42/);
      assert(!svg.includes('PRIVATE_TOKEN'));
      assert(!svg.includes('СЕКРЕТНЫЙ СЮЖЕТ'));
      assert.match(
        svg,
        new RegExp(`height="${shareCardDimensions(format).height}"`),
      );
      assert(!svg.includes('<script'));
      assert(!svg.includes('href="http'));
    }
  assert.equal(JSON.stringify(movie), before);
});
test('remote or SVG asset strings cannot be injected as executable artwork', () => {
  const svg = renderShareCardSvg(
    { ...movie, title: '"><script>alert(1)</script>' },
    {
      theme: 'paper',
      format: 'post',
      url: '',
      posterData: 'https://evil.test/track.png',
      logoData: 'data:image/svg+xml,<svg onload="alert(1)"/>',
    },
  );
  assert(!svg.includes('<script>'));
  assert(!svg.includes('evil.test'));
  assert(!svg.includes('onload='));
  assert.match(svg, /КИНО ОСТАЁТСЯ/);
  assert.match(svg, /moviemovie/);
});
test('all existing content types retain a meaningful card without an image or subtitle', () => {
  for (const type of [
    'movie',
    'collection',
    'wrapped',
    'achievement',
    'profile',
  ] as const) {
    const svg = renderShareCardSvg(
      { type, title: 'История', url: '/movie/1' },
      { theme: 'aurora', format: 'post', url: '' },
    );
    assert(!svg.includes('undefined'));
    assert(!svg.includes('NaN'));
    assert.match(svg, /История/);
  }
});
