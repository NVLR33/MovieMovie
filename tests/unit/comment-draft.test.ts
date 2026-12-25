import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  acknowledgeCommentDraft,
  appendCommentEmoji,
  emptyCommentDraft,
  updateCommentDraft,
} from '../../src/lib/comment-draft';

test('comment edits create immutable, monotonically revised snapshots; no-ops keep identity', () => {
  const initial = { ...emptyCommentDraft };
  const sent = updateCommentDraft(initial, {
    text: 'Текст',
    spoiler: true,
    parentId: 12,
  });
  assert.equal(initial.text, '');
  assert.equal(sent.revision, 1);
  assert.equal(updateCommentDraft(sent, { text: 'Текст' }), sent);
  assert.deepEqual(
    { ...sent, revision: 0 },
    { text: 'Текст', spoiler: true, parentId: 12, revision: 0 },
  );
});

test('acknowledging an unchanged comment clears text, spoiler and reply only for that revision', () => {
  const sent = updateCommentDraft(emptyCommentDraft, {
    text: 'Отправлено',
    spoiler: true,
    parentId: 12,
  });
  const result = acknowledgeCommentDraft(sent, sent);
  assert.deepEqual(result, {
    ...emptyCommentDraft,
    revision: sent.revision + 1,
  });
  assert.equal(sent.text, 'Отправлено');
});

test('text, spoiler or reply changes made while sending survive the old successful response', () => {
  const sent = updateCommentDraft(emptyCommentDraft, {
    text: 'Отправлено',
    spoiler: true,
    parentId: 12,
  });
  for (const changes of [
    { text: 'Новый черновик' },
    { spoiler: false },
    { parentId: null },
    { parentId: 15 },
  ]) {
    const current = updateCommentDraft(sent, changes);
    assert.equal(acknowledgeCommentDraft(current, sent), current);
  }
});

test('editing then restoring identical text is still a new draft, not the sent snapshot', () => {
  const sent = updateCommentDraft(emptyCommentDraft, { text: 'Текст' });
  const current = updateCommentDraft(
    updateCommentDraft(sent, { text: 'Правка' }),
    { text: 'Текст' },
  );
  assert.equal(current.text, sent.text);
  assert.equal(acknowledgeCommentDraft(current, sent), current);
});

test('emoji insertion respects the textarea/server limit without splitting surrogate pairs', () => {
  assert.equal(appendCommentEmoji('Текст', '🔥'), 'Текст🔥');
  assert.equal(appendCommentEmoji('x'.repeat(1998), '🔥').length, 2000);
  assert.equal(appendCommentEmoji('x'.repeat(1999), '🔥'), 'x'.repeat(1999));
  assert.equal(appendCommentEmoji('x'.repeat(2000), '❤️'), 'x'.repeat(2000));
});
