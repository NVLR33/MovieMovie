'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useSearchParams } from 'next/navigation';
import { Eye, Heart, MessageCircle, Pencil, Trash2 } from 'lucide-react';
import type { Comment, User } from '../app/app-types';
import Avatar from '../shared/avatar';
import SectionTitle from '../shared/section-title';
import { ReviewDrawer } from '../shared/cinema-interactions';
import UserTitleBadge from '../profile/user-title-badge';
import CommentComposer from './comment-composer';
import CommentEditorForm from './comment-editor';
import { useCommentEditors, type CommentEditor } from '@/hooks/use-comment-editors';
import { acknowledgeCommentDraft, appendCommentEmoji, emptyCommentDraft, updateCommentDraft } from '@/lib/comment-draft';

const subscribeHydration = () => () => {};

/** Owns the draft outside the drawer portal so closing/reopening preserves it.
 * The parent title's identity key resets this component when the movie changes. */
export default function MovieComments({
  open,
  close,
  movieId,
  comments,
  user,
  action,
  requireAuth,
}: {
  open: boolean;
  close: () => void;
  movieId: number;
  comments: Comment[];
  user: Pick<User, 'id' | 'role' | 'username' | 'avatar'> | null;
  action: (payload: Record<string, unknown>, success?: string) => Promise<boolean>;
  requireAuth: (callback: () => void) => void;
}) {
  const editorFor = useCommentEditors(user?.id, action);
  const hydrated = useSyncExternalStore(subscribeHydration, () => true, () => false);
  const target = useSearchParams()?.get('comment');
  const submittingComment = useRef(false);
  const focusedTarget = useRef('');
  useEffect(() => {
    if (!open || !hydrated) { focusedTarget.current = ''; return; }
    if (!target || !/^\d+$/.test(target) || focusedTarget.current === target) return;
    // Wait for the portal's modal to open before scrolling/focusing inside it.
    const frame = requestAnimationFrame(() => {
      const element = document.getElementById(`comment-${target}`);
      element?.scrollIntoView({ block: 'center', behavior: 'instant' });
      element?.focus({ preventScroll: true });
      if (element) focusedTarget.current = target;
    });
    return () => cancelAnimationFrame(frame);
  }, [open, hydrated, target, comments]);
  const [draft, setDraft] = useState({ ...emptyCommentDraft });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const composerInput = useRef<HTMLTextAreaElement>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  const topComments = useMemo(() => comments.filter((c) => !c.parentId), [comments]);

  const submit = async () => {
    if (draft.text.trim().length < 2 || submittingComment.current) return;
    const sent = draft;
    submittingComment.current = true;
    setPending(true);
    setError('');
    try {
      const ok = await action(
        { action: 'comment', movieId, text: sent.text, parentId: sent.parentId, spoiler: sent.spoiler },
        'Комментарий опубликован',
      );
      if (!alive.current) return;
      if (ok) setDraft(current => acknowledgeCommentDraft(current, sent));
      else setError('Не удалось подтвердить публикацию. Черновик сохранён. Проверь обсуждение перед повторной отправкой.');
    } catch {
      if (alive.current) setError('Ошибка соединения. Черновик сохранён. Проверь обсуждение перед повторной отправкой.');
    } finally {
      submittingComment.current = false;
      if (alive.current) setPending(false);
    }
  };
  const startReply = (id: number) => {
    setDraft(current => updateCommentDraft(current, { parentId: id }));
    composerInput.current?.focus({ preventScroll: true });
    document.querySelector('.comment-compose')?.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'center',
    });
  };

  return (
    <ReviewDrawer open={open && hydrated} close={close}>
      <div className="discussion">
        <SectionTitle kicker="ДЕЛИСЬ ВПЕЧАТЛЕНИЯМИ" title={`Обсуждение · ${comments.length}`} />
        <div className="comment-compose">
          <Avatar name={user?.username || 'G'} src={user?.avatar} size={40} />
          <div>
            <CommentComposer
              draft={draft}
              pending={pending}
              error={error}
              signedIn={!!user}
              replyName={comments.find(item => item.id === draft.parentId)?.author?.username}
              inputRef={composerInput}
              onChange={changes => setDraft(current => updateCommentDraft(current, changes))}
              onEmoji={emoji => setDraft(current => updateCommentDraft(current, { text: appendCommentEmoji(current.text, emoji) }))}
              onSubmit={() => requireAuth(submit)}
            />
          </div>
        </div>

        {topComments.length ? (
          topComments.map((c) => (
            <div key={c.id}>
              <CommentRow
                c={c}
                editor={editorFor(c)}
                currentUser={user}
                action={action}
                reply={() => startReply(c.id)}
                react={() => requireAuth(() => action({ action: 'react', commentId: c.id }))}
              />
              {comments
                .filter((r) => r.parentId === c.id)
                .map((r) => (
                  <div className="comment-reply" key={r.id}>
                    <CommentRow
                      c={r}
                      editor={editorFor(r)}
                      currentUser={user}
                      action={action}
                      reply={() => startReply(c.id)}
                      react={() =>
                        requireAuth(() =>
                          action({
                            action: 'react',
                            commentId: r.id,
                          }),
                        )
                      }
                    />
                  </div>
                ))}
            </div>
          ))
        ) : (
          <p className="muted">Начни разговор первым!</p>
        )}
      </div>
    </ReviewDrawer>
  );
}

export function CommentRow({
  c,
  editor,
  reply,
  react,
  currentUser,
  action,
}: {
  c: Comment;
  editor: CommentEditor;
  reply: () => void;
  react: () => void;
  currentUser: Pick<User, 'id' | 'role'> | null;
  action: (p: Record<string, unknown>, s?: string) => Promise<boolean>;
}) {
  const isOwner = !!currentUser && currentUser.id === c.author?.id;
  const editing = isOwner && editor.state.open;
  const editInput = useRef<HTMLTextAreaElement>(null);
  const editTrigger = useRef<HTMLButtonElement>(null);
  const previouslyEditing = useRef(editing);
  useEffect(() => {
    if (editing && !previouslyEditing.current) editInput.current?.focus();
    else if (!editing && previouslyEditing.current) editTrigger.current?.focus({ preventScroll: true });
    previouslyEditing.current = editing;
  }, [editing]);
  const [revealedBody, setRevealedBody] = useState('');
  const [busy, setBusy] = useState(false);

  const isModerator = currentUser?.role === 'admin' || currentUser?.role === 'moderator';

  const canDelete = isOwner || isModerator;

  const remove = async () => {
    if (busy) return;

    const confirmed = window.confirm(
      isOwner ? 'Удалить свой комментарий?' : 'Удалить комментарий пользователя?',
    );

    if (!confirmed) return;

    let reason = '';

    if (!isOwner && isModerator) {
      reason = window.prompt('Причина удаления (необязательно):') || '';
    }

    setBusy(true);

    await action(
      {
        action: 'commentDelete',
        commentId: c.id,
        reason,
      },
      'Комментарий удалён',
    );

    setBusy(false);
  };

  return (
    <div className="comment-row" id={`comment-${c.id}`} tabIndex={-1}>
      <Avatar name={c.author?.username || 'User'} src={c.author?.avatar} size={40} />

      <div className="comment-content">
        <div className="comment-by">
          <b>{c.author?.username || 'Зритель'}</b>
          <UserTitleBadge title={c.author?.displayTitle} />

          <span>{new Date(c.createdAt).toLocaleDateString('ru-RU')}</span>

          {c.editedAt && (
            <span title={`Изменено ${new Date(c.editedAt).toLocaleString('ru-RU')}`}>
              · изменено
            </span>
          )}
        </div>

        {editing ? (
          <CommentEditorForm editor={editor} inputRef={editInput} />
        ) : c.spoiler && revealedBody !== c.body ? (
          <button
            type="button"
            className="comment-spoiler-cover"
            onClick={() => setRevealedBody(c.body)}
          >
            <Eye size={17} />
            <b>В отзыве есть спойлер</b>
            <span>Нажми, чтобы прочитать</span>
          </button>
        ) : (
          <div className="comment-visible-body">
            {c.spoiler && (
              <button
                type="button"
                className="comment-spoiler-hide"
                onClick={() => setRevealedBody('')}
              >
                Скрыть спойлер
              </button>
            )}
            <p>{c.body}</p>
          </div>
        )}

        {!editing && (
          <div className="comment-buttons">
            <button onClick={react}>
              <Heart size={15} />
              {c.likes || 0}
            </button>

            <button onClick={reply}>
              <MessageCircle size={15} />
              Ответить
            </button>

            {isOwner && (
              <button
                ref={editTrigger}
                type="button"
                disabled={busy}
                onClick={editor.begin}
              >
                <Pencil size={14} />
                Изменить
              </button>
            )}

            {isModerator && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await action(
                      { action: 'commentSpoiler', commentId: c.id, spoiler: !c.spoiler },
                      c.spoiler ? 'Тег спойлера снят' : 'Отзыв скрыт под спойлером',
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Eye size={14} />
                {c.spoiler ? 'Снять тег спойлера' : 'Отметить спойлер'}
              </button>
            )}

            {canDelete && (
              <button onClick={remove} disabled={busy} className="comment-delete-btn">
                <Trash2 size={14} />
                Удалить
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
