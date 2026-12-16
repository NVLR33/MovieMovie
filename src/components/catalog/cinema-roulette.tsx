'use client';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  CircleDot,
  Sparkles,
  Projector,
  Bookmark,
  Check,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  X,
  Maximize2,
} from 'lucide-react';
import type { Film } from '@/lib/data';
import { materialTone } from '@/lib/trailers';
import { catalogTokens } from '@/lib/catalog-filter';
import {
  DEFAULT_ROULETTE_FILTERS,
  ROULETTE_MODES,
  pickRoulette,
  roulettePool,
  rouletteStrip,
  type RouletteFilters,
  type RouletteMode,
} from '@/lib/roulette';
import { MediaRating } from '../movie/media-poster';
import MaterialCover from '../movie/material-cover';
import PosterReel, { POSTER_SPIN_MS, type ReelDraw } from './poster-reel';
const modes = {
  surprise: {
    icon: CircleDot,
    ru: 'Удиви меня',
    en: 'Surprise me',
    sub: 'Весь каталог',
    subEn: 'Entire catalog',
    note: 'Все истории, подходящие под твои фильтры.',
    noteEn: 'All titles matching your filters.',
  },
  unwatched: {
    icon: Sparkles,
    ru: 'Ещё не смотрел',
    en: 'Something new',
    sub: 'Без просмотренного',
    subEn: 'Exclude watched',
    note: 'Без материалов, отмеченных тобой как просмотренные.',
    noteEn: 'Excludes titles you marked as watched.',
  },
  watchlist: {
    icon: Bookmark,
    ru: 'Из «Буду смотреть»',
    en: 'From my watchlist',
    sub: 'Твои планы',
    subEn: 'Your saved plans',
    note: 'Выбираем только из твоего списка «Буду смотреть».',
    noteEn: 'Only titles from your Watch later list.',
  },
  evening: {
    icon: Projector,
    ru: 'На один вечер',
    en: 'One evening',
    sub: 'В пределах времени',
    subEn: 'Within your time limit',
    note: 'Только полнометражное кино с известной длительностью в пределах лимита. Без сериалов.',
    noteEn: 'Feature films with a known runtime within your limit. No series.',
  },
};
type Props = {
  films: Film[];
  watchedIds: ReadonlySet<number>;
  savedIds: ReadonlySet<number>;
  signedIn: boolean;
  en?: boolean;
  close: () => void;
  expand?: () => void;
  open: (id: number) => void;
  auth: () => void;
  bookmark: (id: number) => Promise<boolean>;
};

export function SpinStage({
  pool,
  getHistory,
  remember,
  savedIds,
  signedIn,
  en,
  open,
  auth,
  bookmark,
}: {
  pool: Film[];
  getHistory: () => number[];
  remember: (id: number) => void;
  savedIds: ReadonlySet<number>;
  signedIn: boolean;
  en: boolean;
  open: (id: number) => void;
  auth: () => void;
  bookmark: (id: number) => Promise<boolean>;
}) {
  const [draw, setDraw] = useState<ReelDraw | null>(null),
    [saving, setSaving] = useState(false),
    [saveError, setSaveError] = useState(false);
  const result = useRef<HTMLHeadingElement>(null),
    reel = useRef<HTMLDivElement>(null),
    spinLock = useRef(false);
  const spinning = draw?.phase === 'spinning';
  const finish = () => {
    spinLock.current = false;
    setDraw((current) => (current ? { ...current, phase: 'done' } : current));
  };
  useEffect(() => {
    if (!spinning) return;
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const changed = () => {
      if (media.matches) finish();
    };
    const timer = setTimeout(finish, POSTER_SPIN_MS + 100);
    media.addEventListener('change', changed);
    return () => {
      clearTimeout(timer);
      media.removeEventListener('change', changed);
    };
  }, [spinning, draw?.serial]);
  useEffect(() => {
    if (draw?.phase === 'done') result.current?.focus({ preventScroll: true });
  }, [draw?.phase, draw?.serial]);
  const spin = () => {
    if (spinLock.current) return;
    const previous = getHistory(),
      winner = pickRoulette(pool, previous);
    if (!winner) return;
    remember(winner.id);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    spinLock.current = !reduced && pool.length > 1;
    const bounds = reel.current?.getBoundingClientRect();
    if (bounds && (bounds.top < 0 || bounds.bottom > window.innerHeight))
      reel.current?.scrollIntoView({
        block: 'center',
        behavior: reduced ? 'instant' : 'smooth',
      });
    setSaveError(false);
    setDraw((current) => ({
      items: rouletteStrip(pool, winner),
      winner,
      phase: reduced || pool.length === 1 ? 'done' : 'spinning',
      serial: (current?.serial || 0) + 1,
    }));
  };
  const winner = draw?.winner;
  return (
    <div className="rr-stage">
      <div
        className="cinematic-reel-stage"
        ref={reel}
        data-phase={draw?.phase || 'idle'}
      >
        <PosterReel pool={pool} draw={draw} en={en} />
        {spinning && (
          <button type="button" className="reel-skip" onClick={finish}>
            {en ? 'Reveal now' : 'Показать результат'}
            <ArrowRight size={14} />
          </button>
        )}
      </div>
      <div className="rr-status" role="status" aria-live="polite">
        {spinning
          ? en
            ? 'Choosing your next story…'
            : 'Выбираем твою следующую историю…'
          : winner
            ? `${en ? 'Your story' : 'Твоя история'}: ${winner.title}`
            : en
              ? `${pool.length} matching titles · equal chances`
              : `В розыгрыше: ${pool.length} · равные шансы`}
      </div>
      {winner && !spinning ? (
        <article className="rr-result" data-winner-id={winner.id}>
          <MaterialCover
            film={winner}
            alt={winner.title}
            className="rr-result-poster"
            preview={false}
          />
          <div className="rr-result-copy">
            <span className="rr-kicker">
              <Sparkles size={12} />{' '}
              {en ? 'TONIGHT’S STORY' : 'ТВОЁ КИНО НА ВЕЧЕР'}
            </span>
            <h3 ref={result} tabIndex={-1}>
              {winner.title}
            </h3>
            <div className="rr-meta">
              <span className="rr-rating" data-tone={materialTone(winner)}>
                <MediaRating film={winner} />
              </span>
              <span>{winner.year}</span>
              <span>{winner.category}</span>
              {winner.duration > 0 && (
                <span>
                  {winner.duration} {en ? 'min' : 'мин'}
                  {!['Фильм', 'Мультфильм', 'Аниме-фильм'].includes(
                    winner.category,
                  )
                    ? en
                      ? ' / ep.'
                      : ' / серия'
                    : ''}
                </span>
              )}
            </div>
            <p>{winner.genre}</p>
            <div className="rr-result-actions">
              <button
                type="button"
                className="primary-btn"
                onClick={() => open(winner.id)}
              >
                {en ? 'Open material' : 'Открыть материал'}
                <ArrowRight size={15} />
              </button>
              <button
                type="button"
                className="outline-btn"
                disabled={saving || savedIds.has(winner.id)}
                onClick={async () => {
                  if (!signedIn) {
                    auth();
                    return;
                  }
                  setSaving(true);
                  setSaveError(false);
                  try {
                    const ok = await bookmark(winner.id);
                    setSaveError(!ok);
                  } catch {
                    setSaveError(true);
                  } finally {
                    setSaving(false);
                  }
                }}
              >
                {savedIds.has(winner.id) ? (
                  <Check size={15} />
                ) : (
                  <Bookmark size={15} />
                )}
                {saving
                  ? en
                    ? 'Saving…'
                    : 'Сохраняем…'
                  : savedIds.has(winner.id)
                    ? en
                      ? 'Saved'
                      : 'В списке'
                    : en
                      ? 'Watch later'
                      : 'Буду смотреть'}
              </button>
            </div>
            {saveError && (
              <p role="alert">
                {en
                  ? 'Could not save. Try again.'
                  : 'Не удалось сохранить. Попробуй ещё раз.'}
              </p>
            )}
          </div>
        </article>
      ) : null}
      <button
        type="button"
        className="primary-btn rr-spin"
        disabled={!pool.length || spinning || saving}
        onClick={spin}
      >
        {draw && !spinning ? <RotateCcw size={18} /> : <Shuffle size={18} />}
        {spinning
          ? en
            ? 'Choosing…'
            : 'Выбираем…'
          : draw
            ? en
              ? 'Choose again'
              : 'Выбрать ещё'
            : en
              ? 'Choose a film'
              : 'Выбрать фильм'}
      </button>
    </div>
  );
}

export function RouletteExperience({
  films,
  watchedIds,
  savedIds,
  signedIn,
  en = false,
  open,
  auth,
  bookmark,
  expand,
}: Omit<Props, 'close'>) {
  const history = useRef<Partial<Record<RouletteMode, number[]>>>({});
  const [mode, setMode] = useState<RouletteMode>('surprise');
  const [filters, setFilters] = useState<RouletteFilters>({
    ...DEFAULT_ROULETTE_FILTERS,
  });
  const pool = useMemo(
    () => roulettePool(films, mode, filters, watchedIds, savedIds, signedIn),
    [films, mode, filters, watchedIds, savedIds, signedIn],
  );
  const genres = useMemo(
    () => [...new Set(films.flatMap((f) => catalogTokens(f.genre)))].sort(),
    [films],
  );
  const categories = useMemo(
    () => [...new Set(films.map((f) => f.category))].sort(),
    [films],
  );
  const personal = !signedIn && (mode === 'unwatched' || mode === 'watchlist');
  const update = <K extends keyof RouletteFilters>(
    key: K,
    value: RouletteFilters[K],
  ) => setFilters((current) => ({ ...current, [key]: value }));
  const stageKey = JSON.stringify([
    mode,
    filters,
    pool.map((f) => [f.id, f.poster, f.title, f.rating]),
    signedIn,
  ]);
  return (
    <section
      id="cinema-roulette"
      className="cinematic-roulette"
      data-source={mode}
      aria-label={en ? 'Cinema roulette' : 'Кинорулетка'}
    >
      <header className="cinematic-roulette-heading">
        <div>
          <span className="eyebrow">
            <Sparkles size={14} />
            {en ? 'LET CHANCE DIRECT' : 'ПУСТЬ СЛУЧАЙ СТАНЕТ РЕЖИССЁРОМ'}
          </span>
          <h2>
            {en ? 'Your next great evening.' : 'Твой следующий киновечер.'}
            <em>{en ? 'One choice away.' : 'Всего один выбор.'}</em>
          </h2>
          <p>
            {en
              ? 'Stop scrolling. The whole selection has a chance — not just the posters on screen.'
              : 'Хватит листать в поисках. В выборе участвует вся подборка, а не только постеры на экране.'}
          </p>
        </div>
        {expand && (
          <button
            type="button"
            className="outline-btn reel-expand"
            onClick={expand}
          >
            <Maximize2 size={16} />
            {en ? 'Open full roulette' : 'Развернуть рулетку'}
          </button>
        )}
      </header>
      <div className="rr-controls">
        <div
          className="rr-modes"
          role="group"
          aria-label={en ? 'Title source' : 'Источник историй'}
        >
          {ROULETTE_MODES.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              data-mode={value}
              onClick={() => setMode(value)}
            >
              <span aria-hidden="true">
                {(() => {
                  const Icon = modes[value].icon;
                  return <Icon size={23} />;
                })()}
              </span>
              <b>{en ? modes[value].en : modes[value].ru}</b>
              <small>{en ? modes[value].subEn : modes[value].sub}</small>
            </button>
          ))}
        </div>
        <details className="rr-filters">
          <summary>
            <SlidersHorizontal size={14} />
            {en ? 'Fine-tune your choice' : 'Настроить выбор'}
            {(filters.category !== 'all' ||
              filters.genre !== 'all' ||
              filters.minRating > 0) &&
              ' •'}
          </summary>
          <div className="rr-filter-grid">
            <label>
              {en ? 'Format' : 'Формат'}
              <select
                aria-label={en ? 'Format' : 'Формат'}
                value={filters.category}
                onChange={(e) => update('category', e.target.value)}
              >
                <option value="all">
                  {en ? 'All formats' : 'Все форматы'}
                </option>
                {categories.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <label>
              {en ? 'Genre' : 'Жанр'}
              <select
                aria-label={en ? 'Genre' : 'Жанр'}
                value={filters.genre}
                onChange={(e) => update('genre', e.target.value)}
              >
                <option value="all">{en ? 'All genres' : 'Все жанры'}</option>
                {genres.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <label>
              {en ? 'Minimum rating' : 'Рейтинг от'}
              <select
                aria-label={en ? 'Minimum rating' : 'Рейтинг от'}
                value={filters.minRating}
                onChange={(e) => update('minRating', Number(e.target.value))}
              >
                <option value={0}>
                  {en ? 'Any / unrated' : 'Любой / без оценки'}
                </option>
                {[7, 8, 9].map((value) => (
                  <option key={value} value={value}>
                    {value}+
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="outline-btn"
              onClick={() => setFilters({ ...DEFAULT_ROULETTE_FILTERS })}
            >
              {en ? 'Reset filters' : 'Сбросить фильтры'}
            </button>
          </div>
        </details>
        <p className="rr-source-note">
          {en ? modes[mode].noteEn : modes[mode].note}
        </p>
      </div>
      {mode === 'evening' && (
        <label className="rr-runtime">
          {en ? 'Time for a film' : 'Время на фильм'}
          <select
            aria-label={en ? 'Time for a film' : 'Время на фильм'}
            value={filters.maxMinutes}
            onChange={(e) => update('maxMinutes', Number(e.target.value))}
          >
            {[90, 120, 150, 180].map((value) => (
              <option key={value} value={value}>
                {en ? 'Up to' : 'До'} {value} {en ? 'min' : 'мин'}
              </option>
            ))}
          </select>
        </label>
      )}
      {personal ? (
        <div className="rr-empty" role="status">
          <b>{en ? 'Your personal cinema' : 'Твоя личная подборка'}</b>
          <p>
            {en
              ? 'Sign in to use your watched titles and watchlist.'
              : 'Войди, чтобы использовать свои просмотры и список «Буду смотреть».'}
          </p>
          <button type="button" className="primary-btn" onClick={auth}>
            {en ? 'Sign in' : 'Войти'}
          </button>
        </div>
      ) : !pool.length ? (
        <div className="rr-empty" role="status">
          <b>
            {en ? 'No matching stories yet' : 'Пока нет подходящих историй'}
          </b>
          <p>
            {mode === 'watchlist'
              ? en
                ? 'Add titles to Watch later or relax your filters.'
                : 'Добавь материалы в «Буду смотреть» или ослабь фильтры.'
              : mode === 'unwatched'
                ? en
                  ? 'Everything matching is watched. Change the filters or mode.'
                  : 'Всё подходящее уже просмотрено. Измени фильтры или режим.'
                : mode === 'evening'
                  ? en
                    ? 'Try more time or different filters. Unknown runtimes and series are excluded.'
                    : 'Увеличь время или измени фильтры. Сериалы и материалы без длительности не участвуют.'
                  : en
                    ? 'Change your filters or add materials to the catalog.'
                    : 'Измени фильтры или добавь материалы в каталог.'}
          </p>
          <button
            type="button"
            className="outline-btn"
            onClick={() => setFilters({ ...DEFAULT_ROULETTE_FILTERS })}
          >
            {en ? 'Reset filters' : 'Сбросить фильтры'}
          </button>
        </div>
      ) : (
        <SpinStage
          key={stageKey}
          pool={pool}
          getHistory={() => history.current[mode] || []}
          remember={(id) => {
            history.current = {
              ...history.current,
              [mode]: [
                ...(history.current[mode] || []).filter((id) =>
                  pool.some((film) => film.id === id),
                ),
                id,
              ].slice(-Math.max(pool.length, 1)),
            };
          }}
          savedIds={savedIds}
          signedIn={signedIn}
          en={en}
          open={open}
          auth={auth}
          bookmark={bookmark}
        />
      )}
      <footer className="rr-footnote">
        {en
          ? 'No bets, no autoplay, no automatic watch marks. Your choice, your evening.'
          : 'Без ставок, автозапуска видео и автоматических отметок просмотра. Твой выбор, твой вечер.'}
      </footer>
    </section>
  );
}

export default function CinemaRoulette(props: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const { close, en = false } = props;
  useEffect(() => {
    const node = dialog.current,
      previous = document.activeElement,
      overflow = document.body.style.overflow;
    node?.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      node?.close();
      document.body.style.overflow = overflow;
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <dialog
      ref={dialog}
      className="cinema-roulette cinema-roulette-wide"
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const rect = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < rect.left ||
            event.clientX > rect.right ||
            event.clientY < rect.top ||
            event.clientY > rect.bottom
          )
            close();
        }
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Tab') return;
        const controls = [
          ...event.currentTarget.querySelectorAll<HTMLElement>(
            'button:not(:disabled),a[href],select:not(:disabled),summary,[tabindex="0"]',
          ),
        ].filter((node) => node.getClientRects().length > 0);
        const first = controls[0],
          last = controls.at(-1);
        if (
          first &&
          last &&
          (!controls.includes(document.activeElement as HTMLElement) ||
            (event.shiftKey
              ? document.activeElement === first
              : document.activeElement === last))
        ) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }}
    >
      <div className="reel-dialog-bar">
        <span id={id}>
          moviemovie / {en ? 'CINEMA ROULETTE' : 'КИНОРУЛЕТКА'}
        </span>
        <button
          type="button"
          className="rr-close"
          aria-label={en ? 'Close roulette' : 'Закрыть рулетку'}
          onClick={close}
        >
          <X size={20} />
        </button>
      </div>
      <RouletteExperience {...props} />
    </dialog>,
    document.body,
  );
}
