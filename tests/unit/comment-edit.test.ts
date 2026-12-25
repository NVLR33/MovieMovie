import assert from 'node:assert/strict';
import { test } from 'node:test';
import { updateCommentDraft } from '../../src/lib/comment-draft';
import {
  acknowledgeCommentEdit,
  createCommentEditState,
} from '../../src/lib/comment-edit';

test('editor initialization copies the published text/spoiler without opening or writing anything', () => {
  const state = createCommentEditState({ body: 'Текст', spoiler: true });
  assert.equal(state.draft.text, 'Текст');
  assert.equal(state.draft.spoiler, true);
  assert.equal(state.draft.parentId, null);
  assert.equal(state.open, false);
  assert.equal(state.pending, false);
  assert.equal(state.error, '');
});

test('an unchanged saved editor closes and clears only its pending/error feedback', () => {
  const current = {
    ...createCommentEditState({ body: 'Текст' }),
    open: true,
    pending: true,
    error: 'Старая ошибка',
  };
  const saved = acknowledgeCommentEdit(current, current.draft);
  assert.equal(saved.open, false);
  assert.equal(saved.pending, false);
  assert.equal(saved.error, '');
  assert.equal(saved.note, '');
  assert.equal(saved.draft, current.draft);
  assert.equal(current.pending, true);
});

test('new text, spoiler and edit-then-revert revisions stay open after an older save', () => {
  const sent = createCommentEditState({ body: 'Текст' }).draft;
  const changes = [
    updateCommentDraft(sent, { text: 'Новые правки' }),
    updateCommentDraft(sent, { spoiler: true }),
    updateCommentDraft(updateCommentDraft(sent, { text: 'Правка' }), {
      text: 'Текст',
    }),
  ];
  for (const draft of changes) {
    const saved = acknowledgeCommentEdit(
      { open: true, draft, pending: true, error: '', note: '' },
      sent,
    );
    assert.equal(saved.open, true);
    assert.equal(saved.pending, false);
    assert.equal(saved.draft, draft);
    assert.match(saved.note, /Новые изменения в поле ещё не сохранены/);
  }
});
