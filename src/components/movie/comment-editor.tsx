'use client';

import { useId, type RefObject } from 'react';
import { Check } from 'lucide-react';
import { MAX_COMMENT_LENGTH } from '@/lib/comment-draft';
import type { CommentEditor as EditorController } from '@/hooks/use-comment-editors';

export default function CommentEditor({
  editor,
  inputRef,
}: {
  editor: EditorController;
  inputRef: RefObject<HTMLTextAreaElement | null>;
}) {
  const id = useId(),
    helpId = useId();
  const { draft, pending, error, note } = editor.state;
  return (
    <form
      className="comment-edit-box"
      onSubmit={(event) => {
        event.preventDefault();
        void editor.save();
      }}
    >
      <label className="comment-compose-label" htmlFor={id}>
        Редактировать отзыв
      </label>
      <textarea
        id={id}
        ref={inputRef}
        aria-describedby={helpId}
        value={draft.text}
        maxLength={MAX_COMMENT_LENGTH}
        onChange={(event) => editor.change({ text: event.target.value })}
        rows={3}
      />
      <div className="comment-compose-meta" id={helpId}>
        <p>
          От 2 до {MAX_COMMENT_LENGTH} символов. Закрытие комментариев не
          удаляет правки.
        </p>
        <span className="comment-character-count">
          {draft.text.length} / {MAX_COMMENT_LENGTH}
        </span>
      </div>
      <label className="comment-spoiler-toggle">
        <input
          type="checkbox"
          checked={draft.spoiler}
          onChange={(event) => editor.change({ spoiler: event.target.checked })}
        />
        Содержит спойлер
      </label>
      <div className="comment-edit-actions">
        <button
          type="submit"
          className="primary-btn small"
          aria-busy={pending}
          disabled={pending || draft.text.trim().length < 2}
        >
          <Check size={14} aria-hidden="true" />
          {pending ? 'Сохраняем…' : 'Сохранить'}
        </button>
        <button
          type="button"
          className="outline-btn small"
          onClick={editor.cancel}
          disabled={pending}
        >
          Отмена
        </button>
      </div>
      <p className="comment-compose-status" role="status">
        {pending
          ? 'Сохраняем отправленные правки. Новые изменения останутся в редакторе.'
          : note}
      </p>
      {error && (
        <p className="comment-compose-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
