'use client';

import { useEffect, useRef, useState } from 'react';
import { updateCommentDraft, type CommentDraft } from '@/lib/comment-draft';
import {
  acknowledgeCommentEdit,
  createCommentEditState,
  type CommentEditState,
} from '@/lib/comment-edit';

export type CommentEditor = {
  state: CommentEditState;
  begin: () => void;
  change: (changes: Partial<Pick<CommentDraft, 'text' | 'spoiler'>>) => void;
  save: () => Promise<void>;
  cancel: () => void;
};
type EditableComment = {
  id: number;
  body: string;
  spoiler?: boolean;
  author: { id: number };
};

/** Kept above the drawer portal: local editors survive close/reopen, not a movie change. */
export function useCommentEditors(
  userId: number | undefined,
  action: (
    payload: Record<string, unknown>,
    success?: string,
  ) => Promise<boolean>,
  isBlocked: (commentId: number) => boolean = () => false,
) {
  const [states, setStates] = useState<Record<string, CommentEditState>>({});
  const latest = useRef(states);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  return (comment: EditableComment): CommentEditor => {
    const key = `${userId || 'guest'}:${comment.id}`;
    const initial = () => createCommentEditState(comment);
    const read = () => latest.current[key] || initial();
    const update = (
      transform: (state: CommentEditState) => CommentEditState,
    ) => {
      if (!alive.current) return;
      latest.current = { ...latest.current, [key]: transform(read()) };
      setStates(latest.current);
    };
    const isOwner = userId !== undefined && userId === comment.author.id;
    return {
      state: states[key] || initial(),
      begin() {
        if (!isOwner || read().pending || isBlocked(comment.id)) return;
        update(() => ({ ...initial(), open: true }));
      },
      change(changes) {
        if (!isOwner || !read().open) return;
        update((current) => ({
          ...current,
          draft: updateCommentDraft(current.draft, changes),
        }));
      },
      async save() {
        const current = read();
        if (
          !isOwner ||
          !current.open ||
          current.pending ||
          isBlocked(comment.id) ||
          current.draft.text.trim().length < 2
        )
          return;
        const sent = current.draft;
        // Update the synchronous snapshot before React renders to reject duplicate events.
        update((state) => ({ ...state, pending: true, error: '', note: '' }));
        try {
          const ok = await action(
            {
              action: 'commentEdit',
              commentId: comment.id,
              text: sent.text.trim(),
              spoiler: sent.spoiler,
            },
            'Комментарий изменён',
          );
          update((state) =>
            ok
              ? acknowledgeCommentEdit(state, sent)
              : {
                  ...state,
                  pending: false,
                  error:
                    'Не удалось подтвердить сохранение. Правки остались в редакторе. Проверь комментарий перед повторной отправкой.',
                },
          );
        } catch {
          update((state) => ({
            ...state,
            pending: false,
            error:
              'Ошибка соединения. Правки остались в редакторе. Проверь комментарий перед повторной отправкой.',
          }));
        }
      },
      cancel() {
        if (!isOwner || read().pending || isBlocked(comment.id)) return;
        update(() => initial());
      },
    };
  };
}
