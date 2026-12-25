export const MAX_COMMENT_LENGTH = 2000;

export type CommentDraft = {
  text: string;
  spoiler: boolean;
  parentId: number | null;
  revision: number;
};

export const emptyCommentDraft: CommentDraft = {
  text: '',
  spoiler: false,
  parentId: null,
  revision: 0,
};

export function updateCommentDraft(
  current: CommentDraft,
  changes: Partial<Pick<CommentDraft, 'text' | 'spoiler' | 'parentId'>>,
): CommentDraft {
  const next = { ...current, ...changes };
  if (
    next.text === current.text &&
    next.spoiler === current.spoiler &&
    next.parentId === current.parentId
  )
    return current;
  return { ...next, revision: current.revision + 1 };
}

/** A response acknowledges one immutable snapshot, never edits made after sending. */
export function acknowledgeCommentDraft(
  current: CommentDraft,
  sent: CommentDraft,
): CommentDraft {
  return current.revision === sent.revision
    ? { ...emptyCommentDraft, revision: current.revision + 1 }
    : current;
}

/** Match textarea/server UTF-16 limits without cutting an emoji in half. */
export function appendCommentEmoji(text: string, emoji: string): string {
  return text.length + emoji.length <= MAX_COMMENT_LENGTH ? text + emoji : text;
}
