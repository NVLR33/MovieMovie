import { emptyCommentDraft, type CommentDraft } from './comment-draft';

export type CommentEditState = {
  open: boolean;
  draft: CommentDraft;
  pending: boolean;
  error: string;
  note: string;
};

export function createCommentEditState(comment: {
  body: string;
  spoiler?: boolean;
}): CommentEditState {
  return {
    open: false,
    draft: {
      ...emptyCommentDraft,
      text: comment.body,
      spoiler: !!comment.spoiler,
    },
    pending: false,
    error: '',
    note: '',
  };
}

/** A saved snapshot can close only its own unchanged editor. */
export function acknowledgeCommentEdit(
  current: CommentEditState,
  sent: CommentDraft,
): CommentEditState {
  const newer = current.draft.revision !== sent.revision;
  return {
    ...current,
    open: newer,
    pending: false,
    error: '',
    note: newer
      ? 'Отправленные правки сохранены. Новые изменения в поле ещё не сохранены.'
      : '',
  };
}
