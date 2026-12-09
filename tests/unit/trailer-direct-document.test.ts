import assert from 'node:assert/strict';
import { test } from 'node:test';
import { directTrailerDocument, needsIsolatedTrailerDocument } from '../../src/lib/direct-trailer-document';

test('isolated referrer policy is limited to the exact reported media host', () => {
  for (const host of ['kino-teatr.ru', 'www.kino-teatr.ru']) assert(needsIsolatedTrailerDocument(`https://${host}/video/59138/video_59138_4df8.mp4`));
  for (const url of ['https://kino-teatr.ru.evil.test/x.mp4', 'https://sub.kino-teatr.ru/x.mp4', 'https://media.example.test/x.mp4', 'https://youtu.be/dQw4w9WgXcQ', 'https://rutube.ru/video/abc/', 'https://www.kino-teatr.ru/video/59138/']) assert.equal(needsIsolatedTrailerDocument(url), false);
});

test('direct trailer document is script-free, muted/lazy for hover and controlled for manual playback', () => {
  const url = 'https://www.kino-teatr.ru/video/59138/video_59138_4df8.mp4';
  const preview = directTrailerDocument(url, true), manual = directTrailerDocument(url, false);
  for (const doc of [preview, manual]) {
    assert(doc.includes('<meta name="referrer" content="no-referrer">'));
    assert(!/<script|onerror|onload|autoplay|crossorigin/i.test(doc));
    assert(doc.includes(url), 'The original URL is not rewritten or proxied');
  }
  assert(preview.includes('muted preload="none"')); assert(preview.includes('object-fit:cover'));
  assert(manual.includes('controls preload="metadata"')); assert(manual.includes('object-fit:contain'));
});

test('direct media document validates URLs and escapes attribute content', () => {
  for (const invalid of ['javascript:alert(1)', 'http://media.example.test/x.mp4', 'https://youtu.be/dQw4w9WgXcQ', 'https://user:pass@media.example.test/x.mp4']) assert.throws(() => directTrailerDocument(invalid, true));
  const escaped = directTrailerDocument('https://media.example.test/x.mp4?key="test"&x=\'quote\'&tag=<script>', true);
  assert(escaped.includes('&amp;')); assert(escaped.includes('%27quote%27')); 
  assert(!escaped.includes('<script>'));
  assert.equal((escaped.match(/<video /g) ?? []).length, 1);
});
