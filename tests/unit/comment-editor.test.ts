import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import CommentEditor from '../../src/components/movie/comment-editor';
import {
  createCommentEditState,
  type CommentEditState,
} from '../../src/lib/comment-edit';

function editor(overrides: Partial<CommentEditState> = {}) {
  return renderToStaticMarkup(
    createElement(CommentEditor, {
      editor: {
        state: {
          ...createCommentEditState({ body: 'Правки' }),
          open: true,
          ...overrides,
        },
        begin() {},
        change() {},
        save: async () => {},
        cancel() {},
      },
      inputRef: { current: null },
    }),
  );
}

test('inline edit has a visible associated label, current text and server-aligned limits', () => {
  const html = editor();
  const label = html.match(
    /<label class="comment-compose-label" for="([^"]+)">Редактировать отзыв<\/label>/,
  );
  assert(label && html.includes(`<textarea id="${label[1]}"`));
  assert.match(html, /maxLength="2000"/);
  assert.match(html, /6 \/ 2000/);
  assert.match(html, /Закрытие комментариев не удаляет правки/);
  assert.doesNotMatch(html, /disabled=""/);
});

test('saving locks save/cancel but leaves text and spoiler editable', () => {
  const html = editor({ pending: true });
  assert.match(html, /aria-busy="true" disabled=""/);
  assert.equal((html.match(/disabled=""/g) || []).length, 2);
  assert.match(html, /Сохраняем…/);
  assert.match(html, /Новые изменения останутся в редакторе/);
  assert.doesNotMatch(
    html,
    /<textarea[^>]+disabled|type="checkbox"[^>]+disabled/,
  );
});

test('too-short drafts cannot save and newer-edit feedback remains separate from errors', () => {
  const state = createCommentEditState({ body: 'x' });
  const html = editor({
    draft: state.draft,
    note: 'Новые правки ещё не сохранены.',
  });
  assert.match(html, /type="submit"[^>]+disabled=""/);
  assert.equal((html.match(/disabled=""/g) || []).length, 1);
  assert.match(html, /role="status">Новые правки ещё не сохранены/);
});

test('draft and local errors are escaped instead of becoming markup', () => {
  const state = createCommentEditState({
    body: '<script>bad()</script>',
    spoiler: true,
  });
  const html = editor({ draft: state.draft, error: '<img onerror=bad()>' });
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /role="alert">&lt;img onerror=bad\(\)&gt;/);
  assert.match(html, /type="checkbox" checked=""/);
  assert.doesNotMatch(html, /<script>|<img/);
});
