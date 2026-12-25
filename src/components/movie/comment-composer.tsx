'use client';

import { useId, type RefObject } from 'react';
import { Send } from 'lucide-react';
import { MAX_COMMENT_LENGTH, type CommentDraft } from '@/lib/comment-draft';

/** Controlled fields. The discussion owns the draft across drawer unmounts. */
export default function CommentComposer({
  draft,
  pending,
  error,
  signedIn,
  replyName,
  replyBlocked = '',
  inputRef,
  onChange,
  onEmoji,
  onSubmit,
}: {
  draft: CommentDraft;
  pending: boolean;
  error: string;
  signedIn: boolean;
  replyName?: string;
  replyBlocked?: string;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  onChange: (
    changes: Partial<Pick<CommentDraft, 'text' | 'spoiler' | 'parentId'>>,
  ) => void;
  onEmoji: (emoji: string) => void;
  onSubmit: () => void;
}) {
  const inputId = useId();
  const helpId = useId();
  const countId = useId();
  return (
    <form
      className="comment-compose-fields"
      onSubmit={(event) => {
        event.preventDefault();
        if (!replyBlocked) onSubmit();
      }}
    >
      {draft.parentId !== null && (
        <div className="comment-reply-context">
          <span>
            Ответ зрителю: <strong>{replyName || `#${draft.parentId}`}</strong>
          </span>
          <button
            type="button"
            onClick={() => {
              onChange({ parentId: null });
              inputRef.current?.focus();
            }}
          >
            Отменить ответ
          </button>
        </div>
      )}
      {replyBlocked && <p className="comment-compose-error" role="alert">{replyBlocked}</p>}
      <label className="comment-compose-label" htmlFor={inputId}>
        Текст отзыва
      </label>
      <textarea
        id={inputId}
        ref={inputRef}
        aria-describedby={`${helpId} ${countId}`}
        maxLength={MAX_COMMENT_LENGTH}
        value={draft.text}
        onChange={(event) => onChange({ text: event.target.value })}
        placeholder={
          draft.parentId !== null
            ? 'Напиши ответ…'
            : 'Что ты думаешь об этой истории?'
        }
      />
      <div className="comment-compose-meta">
        <p id={helpId}>
          От 2 до {MAX_COMMENT_LENGTH} символов. Закрытие комментариев не
          удаляет черновик.
        </p>
        <span className="comment-character-count" id={countId}>
          {draft.text.length} / {MAX_COMMENT_LENGTH}
        </span>
      </div>
      <details className="comment-emoji-picker">
        <summary>Добавить эмодзи</summary>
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
          ].map((emoji) => (
            <button
              key={emoji}
              type="button"
              aria-label={`Добавить эмодзи ${emoji}`}
              disabled={draft.text.length + emoji.length > MAX_COMMENT_LENGTH}
              onClick={() => onEmoji(emoji)}
            >
              {emoji}
            </button>
          ))}
        </div>
      </details>
      <label className="comment-spoiler-toggle">
        <input
          type="checkbox"
          checked={draft.spoiler}
          onChange={(event) => onChange({ spoiler: event.target.checked })}
        />
        Содержит спойлер — скрыть текст до нажатия
      </label>
      <div className="compose-footer">
        <span>
          {signedIn
            ? 'Пиши о фильме, уважай собеседников.'
            : 'Для публикации понадобится вход.'}
        </span>
        <button
          type="submit"
          className="primary-btn small"
          aria-busy={pending}
          disabled={pending || !!replyBlocked || draft.text.trim().length < 2}
        >
          <Send size={15} aria-hidden="true" />{' '}
          {pending ? 'Публикуем…' : 'Опубликовать'}
        </button>
      </div>
      <p className="comment-compose-status" role="status">
        {pending
          ? 'Публикуем отправленный текст. Новые правки останутся в черновике.'
          : ''}
      </p>
      {error && (
        <p className="comment-compose-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
