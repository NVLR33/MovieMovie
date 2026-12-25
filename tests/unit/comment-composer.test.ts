import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import CommentComposer from '../../src/components/movie/comment-composer';
import { emptyCommentDraft } from '../../src/lib/comment-draft';

function composer(
  overrides: Partial<Parameters<typeof CommentComposer>[0]> = {},
) {
  return renderToStaticMarkup(
    createElement(CommentComposer, {
      draft: { ...emptyCommentDraft },
      pending: false,
      error: '',
      signedIn: true,
      inputRef: { current: null },
      onChange() {},
      onEmoji() {},
      onSubmit() {},
      ...overrides,
    }),
  );
}

test('composer has an associated visible label, limits/count and a compact native emoji disclosure', () => {
  const html = composer();
  const label = html.match(
    /<label class="comment-compose-label" for="([^"]+)">Текст отзыва<\/label>/,
  );
  assert(label && html.includes(`<textarea id="${label[1]}"`));
  assert.match(html, /aria-describedby="[^"]+" maxLength="2000"/);
  assert.match(html, /0 \/ 2000/);
  assert.match(html, /Закрытие комментариев не удаляет черновик/);
  assert.match(
    html,
    /<details class="comment-emoji-picker"><summary>Добавить эмодзи<\/summary>/,
  );
  assert.doesNotMatch(html, /<details[^>]+open/);
  for (const text of ['', ' ', 'x'])
    assert.match(
      composer({ draft: { ...emptyCommentDraft, text } }),
      /type="submit"[^>]+disabled=""/,
    );
});

test('pending disables publication but keeps text, spoiler and reply controls editable', () => {
  const html = composer({
    pending: true,
    draft: { ...emptyCommentDraft, text: 'Текст', parentId: 12, spoiler: true },
    replyName: 'Зритель',
  });
  assert.match(html, /aria-busy="true" disabled=""/);
  assert.match(html, /Публикуем…/);
  assert.match(html, /Новые правки останутся в черновике/);
  assert.doesNotMatch(
    html,
    /<textarea[^>]+disabled|type="checkbox"[^>]+disabled/,
  );
  assert.match(html, /Ответ зрителю: <strong>Зритель<\/strong>/);
  assert.match(html, /Отменить ответ/);
});

test('guest guidance, errors and reply names stay explicit and safely escaped', () => {
  const html = composer({
    signedIn: false,
    error: '<script>failure</script>',
    draft: { ...emptyCommentDraft, text: 'Текст', parentId: 12 },
    replyName: '<img onerror=bad()>',
  });
  assert.match(html, /Для публикации понадобится вход/);
  assert.match(html, /role="alert">&lt;script&gt;/);
  assert.match(html, /&lt;img onerror=bad\(\)&gt;/);
  assert.doesNotMatch(html, /<script>|<img/);
});

test('at the character limit emoji buttons cannot bypass maxLength', () => {
  const html = composer({
    draft: { ...emptyCommentDraft, text: 'x'.repeat(2000) },
  });
  assert.match(html, /2000 \/ 2000/);
  assert.equal(
    (html.match(/aria-label="Добавить эмодзи [^"]+" disabled=""/g) || [])
      .length,
    18,
  );
  assert.doesNotMatch(html, /type="submit"[^>]+disabled=""/);
});

test('unavailable reply target keeps text/spoiler and an explicit cancel without silently publishing at root', () => {
  const html = composer({ draft: { ...emptyCommentDraft, text: 'Мой ответ', parentId: 12, spoiler: true }, replyBlocked: 'Ветка больше недоступна. Отмени ответ.' });
  assert.match(html, /role="alert">Ветка больше недоступна/);
  assert.match(html, /Мой ответ/);
  assert.match(html, /Отменить ответ/);
  assert.match(html, /type="checkbox" checked=""/);
  assert.match(html, /type="submit"[^>]+disabled=""/);
});
