'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useSearchParams } from 'next/navigation';
import { Check, Eye, Heart, MessageCircle, Pencil, Send, Trash2 } from 'lucide-react';
import type { Comment, User } from '../app/app-types';
import Avatar from '../shared/avatar';
import SectionTitle from '../shared/section-title';
import { ReviewDrawer } from '../shared/cinema-interactions';
import UserTitleBadge from '../profile/user-title-badge';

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
  const [comment, setComment] = useState('');
  const [commentSpoiler, setCommentSpoiler] = useState(false);
  const [reply, setReply] = useState<number | null>(null);
  const topComments = useMemo(() => comments.filter((c) => !c.parentId), [comments]);

  const submit = async () => {
    if (!comment.trim() || submittingComment.current) return;
    submittingComment.current = true;
    try {
      if (
        await action(
          { action: 'comment', movieId, text: comment, parentId: reply, spoiler: commentSpoiler },
          'Комментарий опубликован',
        )
      ) {
        setComment('');
        setCommentSpoiler(false);
        setReply(null);
      }
    } finally {
      submittingComment.current = false;
    }
  };

  return (
    <ReviewDrawer open={open && hydrated} close={close}>
      <div className="discussion">
        <SectionTitle kicker="ДЕЛИСЬ ВПЕЧАТЛЕНИЯМИ" title={`Обсуждение · ${comments.length}`} />
        <div className="comment-compose">
          <Avatar name={user?.username || 'G'} src={user?.avatar} size={40} />
          <div>
            <textarea
              aria-label="Текст отзыва"
              maxLength={2000}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={
                reply ? 'Напиши ответ...' : 'Что ты думаешь об этой истории? Напиши свой отзыв...'
              }
            />
            <div className="emoji-bar">
              {[
                '😍',
                '🔥',
                '👏',
                '😂',
                '😢',
                '🤯',
                '💀',
                '👎',
                '❤️',
                '🍿',
                '⭐',
                '💯',
                '🎬',
                '😱',
                '🤔',
                '👀',
                '✨',
                '🏆',
              ].map((e) => (
                <button key={e} type="button" onClick={() => setComment((prev) => prev + e)}>
                  {e}
                </button>
              ))}
            </div>
            <label className="comment-spoiler-toggle">
              <input
                type="checkbox"
                checked={commentSpoiler}
                onChange={(e) => setCommentSpoiler(e.target.checked)}
              />
              Содержит спойлер — скрыть текст до нажатия
            </label>
            <div className="compose-footer">
              <span>
                {reply ? `Ответ на комментарий #${reply}` : 'Будь добрым к другим зрителям ✨'}
                {reply && <button onClick={() => setReply(null)}>Отмена</button>}
              </span>
              <button className="primary-btn small" onClick={() => requireAuth(submit)}>
                <Send size={15} /> Опубликовать
              </button>
            </div>
          </div>
        </div>

        {topComments.length ? (
          topComments.map((c) => (
            <div key={c.id}>
              <CommentRow
                c={c}
                currentUser={user}
                action={action}
                reply={() => {
                  setReply(c.id);
                  document.querySelector('.comment-compose')?.scrollIntoView({
                    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
                      ? 'auto'
                      : 'smooth',
                    block: 'center',
                  });
                }}
                react={() => requireAuth(() => action({ action: 'react', commentId: c.id }))}
              />
              {comments
                .filter((r) => r.parentId === c.id)
                .map((r) => (
                  <div className="comment-reply" key={r.id}>
                    <CommentRow
                      c={r}
                      currentUser={user}
                      action={action}
                      reply={() => {
                        setReply(c.id);
                        document.querySelector('.comment-compose')?.scrollIntoView({
                          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
                            ? 'auto'
                            : 'smooth',
                          block: 'center',
                        });
                      }}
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
  reply,
  react,
  currentUser,
  action,
}: {
  c: Comment;
  reply: () => void;
  react: () => void;
  currentUser: Pick<User, 'id' | 'role'> | null;
  action: (p: Record<string, unknown>, s?: string) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(c.body);
  const [spoiler, setSpoiler] = useState(!!c.spoiler);
  const [revealedBody, setRevealedBody] = useState('');
  const [busy, setBusy] = useState(false);

  const isOwner = currentUser?.id === c.author?.id;

  const isModerator = currentUser?.role === 'admin' || currentUser?.role === 'moderator';

  const canDelete = isOwner || isModerator;

  const save = async () => {
    const value = text.trim();

    if (value.length < 2 || busy) return;

    setBusy(true);

    const ok = await action(
      {
        action: 'commentEdit',
        commentId: c.id,
        text: value,
        spoiler,
      },
      'Комментарий изменён',
    );

    setBusy(false);

    if (ok) setEditing(false);
  };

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
          <div className="comment-edit-box">
            <textarea
              value={text}
              maxLength={2000}
              onChange={(e) => setText(e.target.value)}
              rows={3}
            />

            <label className="comment-spoiler-toggle">
              <input
                type="checkbox"
                checked={spoiler}
                onChange={(e) => setSpoiler(e.target.checked)}
              />
              Содержит спойлер
            </label>
            <div className="comment-edit-actions">
              <button
                className="primary-btn small"
                onClick={save}
                disabled={busy || text.trim().length < 2}
              >
                <Check size={14} />
                Сохранить
              </button>

              <button
                className="outline-btn small"
                onClick={() => {
                  setEditing(false);
                  setText(c.body);
                }}
                disabled={busy}
              >
                Отмена
              </button>
            </div>
          </div>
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
                onClick={() => {
                  setText(c.body);
                  setSpoiler(!!c.spoiler);
                  setEditing(true);
                }}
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
