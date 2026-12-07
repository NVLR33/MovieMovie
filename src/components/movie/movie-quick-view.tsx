'use client';
import { trapDialogFocus } from '@/lib/dialog-focus';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { quickViewFacts, quickViewGenres } from '@/lib/quick-view';
import './movie-quick-view.css';
import {
  ArrowUpRight,
  Bookmark,
  Heart,
  Play,
  Star,
  X,
  Check,
  AlertCircle,
  Clapperboard,
  ChevronDown,
  Film as FilmIcon,
} from 'lucide-react';
import type { Film } from '@/lib/data';
import { formatFilmRating } from '@/lib/rating-display';
import { trailerSource } from '@/lib/trailers';
import MaterialCover from './material-cover';

const MARKER = 'moviemovieQuickView';
const locationKey = () => location.pathname + location.search;
function readMarker() {
  const marker = history.state?.[MARKER];
  return marker?.path === locationKey() &&
    Number.isSafeInteger(marker.id) &&
    marker.id > 0
    ? (marker.id as number)
    : null;
}
export function useMovieQuickView() {
  const [id, setId] = useState<number | null>(null);
  const background = useRef<{ x: number; y: number; path: string } | null>(
    null,
  );
  useEffect(() => {
    // A reload loads the real background route, not an orphaned modal history entry.
    if (history.state?.[MARKER]) {
      const state = { ...history.state };
      delete state[MARKER];
      history.replaceState(state, '');
    }
    let frame = 0;
    const pop = () => {
      const next = readMarker(),
        marker = history.state?.[MARKER];
      if (next && Number.isFinite(marker.x) && Number.isFinite(marker.y))
        background.current = { x: marker.x, y: marker.y, path: marker.path };
      setId(next);
      // Next/browser history restoration runs in the same turn. Restore the
      // background after that and after the native modal unlocks the document.
      const position = background.current;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          if (position && locationKey() === position.path)
            window.scrollTo({
              left: position.x,
              top: position.y,
              behavior: 'instant',
            });
        });
      });
    };
    window.addEventListener('popstate', pop);
    return () => {
      window.removeEventListener('popstate', pop);
      cancelAnimationFrame(frame);
    };
  }, []);
  const discard = () => {
    background.current = null;
    if (history.state?.[MARKER]) {
      const state = { ...history.state };
      delete state[MARKER];
      history.replaceState(state, '');
    }
    setId(null);
  };
  return {
    id,
    open(next: number) {
      if (!readMarker())
        background.current = { x: scrollX, y: scrollY, path: locationKey() };
      const state = {
        ...history.state,
        [MARKER]: { id: next, ...background.current, path: locationKey() },
      };
      if (readMarker()) history.replaceState(state, '');
      else history.pushState(state, '');
      setId(next);
    },
    close() {
      setId(null);
      if (readMarker()) history.back();
    },
    discard,
  };
}
export default function MovieQuickView({
  film,
  saved,
  favorite,
  signedIn,
  action,
  auth,
  close,
  full,
  en = false,
}: {
  film: Film | undefined;
  saved: boolean;
  favorite: boolean;
  signedIn: boolean;
  action: (payload: Record<string, unknown>) => Promise<boolean>;
  auth: () => void;
  close: () => void;
  full: () => void;
  en?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    errorBox = useRef<HTMLDivElement>(null),
    title = useId();
  const [trailer, setTrailer] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const pending = useRef(false),
    alive = useRef(true);
  const [expandedGenres, setExpandedGenres] = useState(false);
  useEffect(() => {
    alive.current = true;
    const element = dialog.current!,
      previous = document.activeElement as HTMLElement | null,
      overflow = document.body.style.overflow;
    element.showModal();
    document.body.style.overflow = 'hidden';
    window.dispatchEvent(new Event('mg-trailer-preview'));
    return () => {
      alive.current = false;
      element.close();
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
      else
        document.getElementById('main-content')?.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    if (error) errorBox.current?.focus();
  }, [error]);
  const mutate = async (kind: 'bookmark' | 'favorite') => {
    if (pending.current || !film) return;
    if (!signedIn) {
      auth();
      return;
    }
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const ok = await action({
        action: kind === 'favorite' && favorite ? 'unfavorite' : kind,
        movieId: film.id,
      });
      if (!ok && alive.current)
        setError(
          en
            ? 'Could not save. Your collection has not been confirmed; please try again.'
            : 'Не удалось подтвердить сохранение. Проверь состояние коллекции и попробуй ещё раз.',
        );
    } catch {
      if (alive.current)
        setError(
          en
            ? 'Connection error. Please try again.'
            : 'Ошибка соединения. Попробуй ещё раз.',
        );
    } finally {
      pending.current = false;
      if (alive.current) setBusy(false);
    }
  };
  const genres = quickViewGenres(film?.genre || ''),
    facts = film ? quickViewFacts(film, en) : [];
  const content = (
    <dialog
      ref={dialog}
      className="movie-quick-view quick-studio"
      onKeyDown={trapDialogFocus}
      aria-labelledby={title}
      onCancel={(event) => {
        event.preventDefault();
        if (trailer) setTrailer(false);
        else close();
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const r = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < r.left ||
          event.clientX > r.right ||
          event.clientY < r.top ||
          event.clientY > r.bottom
        )
          close();
      }}
    >
      <header className="quick-studio-header">
        <span className="eyebrow">
          <Clapperboard size={15} aria-hidden="true" />
          {en ? 'BEFORE THE SCREENING' : 'ДО НАЧАЛА СЕАНСА'}
        </span>
        <button
          type="button"
          className="quick-view-close"
          autoFocus
          aria-label={en ? 'Close preview' : 'Закрыть быстрый просмотр'}
          onClick={close}
        >
          <X size={21} />
        </button>
      </header>
      {film ? (
        <>
          <div className="quick-studio-layout">
            <aside
              className="quick-studio-art"
              aria-label={
                en ? 'Poster and audience rating' : 'Постер и оценка зрителей'
              }
            >
              <div
                className="quick-studio-glow"
                aria-hidden="true"
                style={{
                  backgroundImage: `url(${JSON.stringify(film.backdrop || film.poster)})`,
                }}
              />
              <MaterialCover
                film={film}
                className="quick-view-poster"
                preview={false}
                badges={false}
              />
              <div className="quick-studio-score">
                <Star size={19} aria-hidden="true" />
                <b>
                  {formatFilmRating(film)}
                  <small>{formatFilmRating(film) !== '—' ? ' / 10' : ''}</small>
                </b>
                <span>
                  {formatFilmRating(film) !== '—'
                    ? `${en ? 'Audience votes' : 'Оценок зрителей'}: ${film.ratingCount}`
                    : en
                      ? 'No audience ratings yet'
                      : 'Пока без оценок зрителей'}
                </span>
              </div>
              <span className="quick-studio-art-note" aria-hidden="true">
                moviemovie / {en ? 'QUICK LOOK' : 'БЫСТРЫЙ ВЗГЛЯД'}
              </span>
            </aside>
            <div className="quick-view-copy">
              <div className="quick-view-meta">
                <span>{film.category}</span>
                {film.year > 0 && <span>{film.year}</span>}
                {film.ageRating && <span>{film.ageRating}</span>}
              </div>
              <h2 id={title}>{film.title}</h2>
              {film.originalTitle && film.originalTitle !== film.title && (
                <p className="quick-view-original">{film.originalTitle}</p>
              )}
              {!!genres.length && (
                <div
                  className="quick-view-genres"
                  aria-label={en ? 'Genres' : 'Жанры'}
                >
                  {(expandedGenres ? genres : genres.slice(0, 4)).map(
                    (genre) => (
                      <span key={genre}>{genre}</span>
                    ),
                  )}
                  {genres.length > 4 && (
                    <button
                      type="button"
                      aria-expanded={expandedGenres}
                      onClick={() => setExpandedGenres((value) => !value)}
                    >
                      {expandedGenres
                        ? en
                          ? 'Fewer genres'
                          : 'Скрыть жанры'
                        : `${en ? 'More' : 'Ещё'} ${genres.length - 4}`}
                    </button>
                  )}
                </div>
              )}
              <section
                className="quick-studio-story"
                aria-label={en ? 'Synopsis' : 'О чём история'}
              >
                <h3>
                  {en ? 'A little about the story' : 'Немного об истории'}
                </h3>
                <QuickSynopsis
                  text={
                    film.description ||
                    (en
                      ? 'More about this title on its full page.'
                      : 'Подробнее об этой истории — в полной карточке.')
                  }
                  en={en}
                />
              </section>
              {!!facts.length && (
                <dl className="quick-studio-facts">
                  {facts.map((fact) => (
                    <div key={fact.label}>
                      <dt>{fact.label}</dt>
                      <dd>{fact.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              <div
                className="quick-studio-collections"
                aria-busy={busy}
                aria-label={en ? 'Your collections' : 'Твои коллекции'}
              >
                <button
                  type="button"
                  className="quick-save"
                  data-saved={saved}
                  aria-pressed={saved}
                  disabled={busy}
                  onClick={() => void mutate('bookmark')}
                >
                  <Bookmark size={18} fill={saved ? 'currentColor' : 'none'} />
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
                  onClick={() => void mutate('favorite')}
                >
                  <Heart size={18} fill={favorite ? 'currentColor' : 'none'} />
                  <span>
                    {favorite
                      ? en
                        ? 'Favorite'
                        : 'В любимом'
                      : en
                        ? 'Favorite'
                        : 'В любимое'}
                  </span>
                  {favorite && <Check size={14} aria-hidden="true" />}
                </button>
              </div>
              <p className="quick-studio-status" role="status">
                {busy
                  ? en
                    ? 'Saving your choice… You can close this preview.'
                    : 'Сохраняем твой выбор… Просмотр можно закрыть.'
                  : ''}
              </p>
              {error && (
                <div
                  className="quick-view-error"
                  ref={errorBox}
                  role="alert"
                  tabIndex={-1}
                >
                  <AlertCircle size={17} />
                  <p>{error}</p>
                </div>
              )}
            </div>
          </div>
          <footer className="quick-studio-footer">
            <div className="quick-view-actions">
              <a
                className="primary-btn"
                href={`/movie/${film.id}`}
                onClick={(event) => {
                  if (
                    event.button !== 0 ||
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey
                  )
                    return;
                  event.preventDefault();
                  full();
                }}
              >
                {en ? 'Full movie page' : 'Полная карточка'}
                <ArrowUpRight size={17} />
              </a>
              {trailerSource(film.trailerUrl) && (
                <button
                  type="button"
                  className="outline-btn"
                  onClick={() => setTrailer(true)}
                >
                  <Play size={16} />
                  {en ? 'Trailer' : 'Трейлер'}
                </button>
              )}
            </div>
            <p className="quick-view-footnote">
              {en
                ? 'Just looking does not mark this title as watched. Close to return to your feed.'
                : 'Быстрый взгляд не отмечает просмотр. Закрой окно, чтобы вернуться к ленте.'}
            </p>
          </footer>
          {trailer && film.trailerUrl && (
            <QuickTrailer
              url={film.trailerUrl}
              title={film.title}
              en={en}
              close={() => setTrailer(false)}
            />
          )}
        </>
      ) : (
        <div className="quick-studio-empty">
          <FilmIcon size={36} />
          <h2 id={title}>{en ? 'Title unavailable' : 'История недоступна'}</h2>
          <p>
            {en
              ? 'The catalog may have changed. Close this preview to keep exploring.'
              : 'Каталог мог измениться. Закрой просмотр и продолжай открывать кино.'}
          </p>
          <button type="button" className="outline-btn" onClick={close}>
            {en ? 'Back to browsing' : 'Вернуться к выбору'}
          </button>
        </div>
      )}
    </dialog>
  );
  return typeof document === 'undefined'
    ? null
    : createPortal(content, document.body);
}

function QuickSynopsis({ text, en }: { text: string; en: boolean }) {
  const [expanded, setExpanded] = useState(false),
    [overflow, setOverflow] = useState(false);
  const ref = useRef<HTMLParagraphElement>(null),
    id = useId();
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    let alive = true;
    const measure = () => {
      if (alive)
        setOverflow(
          node.scrollHeight >
            parseFloat(getComputedStyle(node).lineHeight) * 4 + 2,
        );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    void document.fonts.ready.then(measure);
    return () => {
      alive = false;
      observer.disconnect();
    };
  }, [text]);
  return (
    <>
      <p
        id={id}
        ref={ref}
        className="quick-view-description"
        data-expanded={expanded}
      >
        {text}
      </p>
      {overflow && (
        <button
          className="quick-studio-reveal"
          type="button"
          aria-controls={id}
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded
            ? en
              ? 'Show less'
              : 'Свернуть описание'
            : en
              ? 'Read synopsis'
              : 'Читать описание'}
          <ChevronDown size={15} />
        </button>
      )}
    </>
  );
}

function QuickTrailer({
  url,
  title,
  en,
  close,
}: {
  url: string;
  title: string;
  en: boolean;
  close: () => void;
}) {
  const source = trailerSource(url),
    ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.querySelector('button')?.focus({ preventScroll: true });
    ref.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    return () => {
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  if (!source) return null;
  return (
    <section
      className="quick-view-trailer"
      ref={ref}
      aria-label={`${en ? 'Trailer' : 'Трейлер'}: ${title}`}
    >
      <button type="button" onClick={close}>
        <X size={16} />
        {en ? 'Close trailer' : 'Закрыть трейлер'}
      </button>
      {source.kind === 'video' ? (
        <video src={source.url} controls playsInline preload="metadata" />
      ) : (
        <iframe
          title={`${en ? 'Trailer' : 'Трейлер'}: ${title}`}
          src={source.url}
          allow="fullscreen; picture-in-picture"
          allowFullScreen
          sandbox="allow-scripts allow-same-origin allow-presentation"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      )}
    </section>
  );
}
