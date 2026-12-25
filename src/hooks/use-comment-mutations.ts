'use client';

import { useState, useSyncExternalStore } from 'react';
import {
  createCommentMutationStore,
  idleCommentMutation,
  type CommentMutationAction,
  type CommentMutationState,
} from '@/lib/comment-mutations';

type Actor = { id: number; role: string } | null;
type Target = { id: number; spoiler?: boolean; author: { id: number } };
export type CommentMutations = {
  state: CommentMutationState;
  remove: () => Promise<boolean>;
  changeSpoiler: () => Promise<boolean>;
  react: () => Promise<boolean>;
};

export function useCommentMutations(
  user: Actor,
  action: CommentMutationAction,
) {
  const [store] = useState(createCommentMutationStore);
  const states = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );
  const keyFor = (id: number) => `${user?.id ?? 'guest'}:${id}`;
  return {
    isPending: (id: number) => !!store.getSnapshot()[keyFor(id)]?.pending,
    isDeleting: (id: number) => store.getSnapshot()[keyFor(id)]?.pending === 'delete',
    forComment(comment: Target): CommentMutations {
      const key = keyFor(comment.id);
      const owner = !!user && user.id === comment.author.id;
      const moderator = user?.role === 'admin' || user?.role === 'moderator';
      return {
        state: states[key] || idleCommentMutation,
        async remove() {
          if (!owner && !moderator) return false;
          return store.run(
            key,
            'delete',
            () => {
              if (
                !window.confirm(
                  owner
                    ? 'Удалить свой комментарий и все ответы на него? Это действие нельзя отменить.'
                    : 'Удалить комментарий пользователя и все ответы на него? Это действие нельзя отменить.',
                )
              )
                return null;
              let reason = '';
              if (!owner) {
                const entered = window.prompt(
                  'Причина удаления (обязательно, до 500 символов)',
                );
                if (entered === null) return null;
                reason = entered.trim().slice(0, 500);
                if (!reason)
                  return {
                    error:
                      'Укажи причину удаления чужого комментария. Комментарий не удалён.',
                  };
              }
              return {
                payload: {
                  action: 'commentDelete',
                  commentId: comment.id,
                  reason,
                },
                success: 'Комментарий удалён',
              };
            },
            action,
          );
        },
        async react() {
          if (!user) return false;
          return store.run(key, 'reaction', () => ({ payload: { action: 'react', commentId: comment.id }, success: '' }), action);
        },
        async changeSpoiler() {
          if (!moderator) return false;
          return store.run(
            key,
            'spoiler',
            () => ({
              payload: {
                action: 'commentSpoiler',
                commentId: comment.id,
                spoiler: !comment.spoiler,
              },
              success: comment.spoiler
                ? 'Тег спойлера снят'
                : 'Отзыв скрыт под спойлером',
            }),
            action,
          );
        },
      };
    },
  };
}
