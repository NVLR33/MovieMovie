'use client';

import { useId } from 'react';
import { Bookmark, Check, Heart } from 'lucide-react';

/** Presentation only. Auth, duplicate protection and persistence stay in quick view. */
export default function QuickCollectionActions({
  saved,
  favorite,
  busy,
  signedIn,
  onToggle,
  en = false,
}: {
  saved: boolean;
  favorite: boolean;
  busy: boolean;
  signedIn: boolean;
  onToggle: (kind: 'bookmark' | 'favorite') => void;
  en?: boolean;
}) {
  const headingId = useId();
  const helpId = useId();
  return (
    <section className="quick-collection-workspace" aria-labelledby={headingId}>
      <h3 id={headingId}>{en ? 'Personal lists' : 'Личные списки'}</h3>
      <div
        className="quick-studio-collections"
        role="group"
        aria-busy={busy}
        aria-label={en ? 'Your collections' : 'Твои коллекции'}
        aria-describedby={helpId}
      >
        <button
          type="button"
          className="quick-save"
          data-saved={saved}
          aria-pressed={saved}
          disabled={busy}
          onClick={() => onToggle('bookmark')}
        >
          <Bookmark
            size={18}
            aria-hidden="true"
            fill={saved ? 'currentColor' : 'none'}
          />
          <span>
            {saved
              ? en
                ? 'Saved'
                : 'В желаемом'
              : en
                ? 'Watch later'
                : 'Буду смотреть'}
          </span>
          {saved && <Check size={14} aria-hidden="true" />}
        </button>
        <button
          type="button"
          className="quick-favorite"
          aria-pressed={favorite}
          disabled={busy}
          onClick={() => onToggle('favorite')}
        >
          <Heart
            size={18}
            aria-hidden="true"
            fill={favorite ? 'currentColor' : 'none'}
          />
          <span>
            {favorite
              ? en
                ? 'In favorites'
                : 'В любимом'
              : en
                ? 'Add to favorites'
                : 'В любимое'}
          </span>
          {favorite && <Check size={14} aria-hidden="true" />}
        </button>
      </div>
      <p className="quick-collection-help" id={helpId}>
        {signedIn
          ? en
            ? 'Adding to a list does not mark this title as watched.'
            : 'Добавление в списки не отмечает просмотр.'
          : en
            ? 'Sign in to keep personal lists. Adding a title does not mark it as watched.'
            : 'Для личных списков понадобится вход. Добавление не отмечает просмотр.'}
      </p>
    </section>
  );
}
