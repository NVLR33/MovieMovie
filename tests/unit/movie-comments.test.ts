import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Comment } from '../../src/components/app/app-types';
import MovieComments, { CommentRow } from '../../src/components/movie/movie-comments';
import Avatar from '../../src/components/shared/avatar';
import { formatNumber } from '../../src/lib/format-number';
import { createCommentEditState } from '../../src/lib/comment-edit';

const comment: Comment = {
  id: 10,
  movieId: 20,
  parentId: null,
  body: 'История о выборе.',
  likes: 2,
  createdAt: '2026-11-01T10:00:00Z',
  spoiler: false,
  author: { id: 1, username: 'Зритель', avatar: null, role: 'visitor' },
};
const noop = () => {};
const row = (
  currentUser: Parameters<typeof CommentRow>[0]['currentUser'],
  overrides: Partial<Comment> = {},
) =>
  renderToStaticMarkup(
    createElement(CommentRow, {
      c: { ...comment, ...overrides },
      editor: { state: createCommentEditState({ ...comment, ...overrides }), begin: noop, change: noop, save: async () => {}, cancel: noop },
      currentUser,
      mutations: { state: { pending: null, error: '' }, remove: async () => false, changeSpoiler: async () => false, react: async () => false },
      react: noop,
      reply: noop,
    }),
  );

test('guest and unrelated viewers cannot see edit, delete or moderation controls', () => {
  for (const viewer of [null, { id: 2, role: 'visitor' }]) {
    const html = row(viewer);
    assert.match(html, /История о выборе/);
    assert.match(html, /Ответить/);
    assert.doesNotMatch(html, /Изменить|Удалить|Отметить спойлер/);
  }
});

test('an open editor from another identity cannot reveal a spoiler draft', () => {
  for (const viewer of [null, { id: 2, role: 'visitor' }, { id: 2, role: 'admin' }]) {
    const html = renderToStaticMarkup(createElement(CommentRow, {
      c: { ...comment, spoiler: true },
      currentUser: viewer,
      editor: {
        state: { ...createCommentEditState({ body: 'Приватные несохранённые правки' }), open: true },
        begin: noop, change: noop, cancel: noop, save: async () => {},
      },
      mutations: { state: { pending: null, error: '' }, remove: async () => false, changeSpoiler: async () => false, react: async () => false }, react: noop, reply: noop,
    }));
    assert.doesNotMatch(html, /Приватные несохранённые правки|Редактировать отзыв/);
    assert.match(html, /В отзыве есть спойлер/);
  }
});

test('comment owners can edit/delete while moderators can moderate without impersonating the author', () => {
  const own = row({ id: 1, role: 'visitor' });
  assert.match(own, /Изменить/);
  assert.match(own, /Удалить/);
  assert.doesNotMatch(own, /Отметить спойлер/);
  for (const role of ['moderator', 'admin']) {
    const moderated = row({ id: 2, role });
    assert.match(moderated, /Удалить/);
    assert.match(moderated, /Отметить спойлер/);
    assert.doesNotMatch(moderated, />Изменить</);
  }
});

test('pending removal is named, busy and disables competing row actions', () => {
  const html = renderToStaticMarkup(createElement(CommentRow, {
    c: comment, currentUser: { id: 1, role: 'visitor' },
    editor: { state: createCommentEditState(comment), begin: noop, change: noop, cancel: noop, save: async () => {} },
    mutations: { state: { pending: 'delete', error: '' }, remove: async () => false, changeSpoiler: async () => false, react: async () => false },
    react: noop, reply: noop,
  }));
  assert.match(html, /aria-busy="true"/);
  assert.match(html, /Удаляем…/);
  assert.match(html, /Удаляем комментарий вместе с ответами/);
  assert.equal((html.match(/disabled=""/g) || []).length, 4);
});

test('row-local mutation errors are escaped and announced without hiding a visible comment', () => {
  const html = renderToStaticMarkup(createElement(CommentRow, {
    c: comment, currentUser: { id: 2, role: 'moderator' },
    editor: { state: createCommentEditState(comment), begin: noop, change: noop, cancel: noop, save: async () => {} },
    mutations: { state: { pending: null, error: '<script>bad()</script>' }, remove: async () => false, changeSpoiler: async () => false, react: async () => false },
    react: noop, reply: noop,
  }));
  assert.match(html, /role="alert">&lt;script&gt;/);
  assert.match(html, /История о выборе/);
  assert.doesNotMatch(html, /<script>|disabled=""/);
});

test('spoiler bodies stay out of the initial HTML even for the author and moderator', () => {
  for (const viewer of [null, { id: 1, role: 'visitor' }, { id: 2, role: 'moderator' }]) {
    const html = row(viewer, { spoiler: true, body: 'Секретная развязка, которую ещё не открыли' });
    assert.match(html, /В отзыве есть спойлер/);
    assert.doesNotMatch(html, /Секретная развязка/);
  }
});

test('visible reviews and author names remain escaped; edit metadata is preserved', () => {
  const html = row(null, {
    body: '<script>bad()</script>',
    editedAt: '2026-11-02T10:00:00Z',
    author: { ...comment.author, username: '<img onerror=bad()>' },
  });
  assert.match(html, /&lt;script&gt;bad\(\)&lt;\/script&gt;/);
  assert.match(html, /&lt;img onerror=bad\(\)&gt;/);
  assert.match(html, /изменено/);
  assert.doesNotMatch(html, /<script>/);
});

test('a closed discussion renders nothing and does not invoke actions or authentication during SSR', () => {
  let calls = 0;
  const html = renderToStaticMarkup(
    createElement(MovieComments, {
      open: false,
      close: noop,
      movieId: 20,
      comments: [comment],
      user: null,
      action: async () => {
        calls++;
        return true;
      },
      requireAuth: () => {
        calls++;
      },
    }),
  );
  assert.equal(html, '');
  assert.equal(calls, 0);
});

test('shared avatar preserves initials, framing, image alternative text and safe escaping', () => {
  const initials = renderToStaticMarkup(
    createElement(Avatar, { name: 'киноман', frame: 'gold', size: 40 }),
  );
  assert.match(initials, /avatar-gold/);
  assert.match(initials, /КИ/);
  assert.doesNotMatch(initials, /<img/);
  const image = renderToStaticMarkup(
    createElement(Avatar, { name: '<actor>', src: '/avatar.png' }),
  );
  assert.match(image, /alt="&lt;actor&gt;"/);
});

test('shared number formatting keeps the previous Russian count presentation', () => {
  for (const number of [0, 1, 1200, 2000000, 5.5, -10]) {
    assert.equal(formatNumber(number), new Intl.NumberFormat('ru-RU').format(number));
  }
});

test('title and discussion modules do not import the application shell or the full title editor', () => {
  for (const path of [
    'src/components/movie/movie-detail-page.tsx',
    'src/components/movie/movie-comments.tsx',
  ]) {
    const source = readFileSync(path, 'utf8');
    assert.doesNotMatch(source, /from\s+['"][^'"]*movie-go-app['"]/);
    assert.doesNotMatch(source, /from\s+['"][^'"]*\/user-titles['"]/);
  }
  const shell = readFileSync('src/components/app/movie-go-app.tsx', 'utf8');
  assert.doesNotMatch(shell, /function (?:MovieDetail|MovieDetailContent|CommentRow|Avatar)\(/);
  const page = readFileSync('src/components/movie/movie-detail-page.tsx', 'utf8');
  assert.match(page, /key=\{props\.film\.id\}/);
  assert.doesNotMatch(page, /reviewsOpen\s*&&\s*<MovieComments/);
});


test('a deep-linked open discussion defers its document portal until hydration', () => {
  const html = renderToStaticMarkup(createElement(MovieComments, {
    open: true, close() {}, movieId: 1, comments: [comment], user: null,
    action: async () => { throw Error('No write on SSR'); }, requireAuth() {},
  }));
  assert.equal(html, '');
});
