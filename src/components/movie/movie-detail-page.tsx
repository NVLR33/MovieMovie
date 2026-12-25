'use client';

import { useSearchParams } from 'next/navigation';

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
} from 'react';
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  ExternalLink,
  Eye,
  Heart,
  MessageCircle,
  MonitorPlay,
  Pencil,
  Play,
  Share2,
  Star,
} from 'lucide-react';
import type { Film as FilmType } from '@/lib/data';
import type { Data } from '../app/app-types';
import type { CriteriaScores } from '@/lib/movie-impressions';
import { formatFilmRating } from '@/lib/rating-display';
import { formatNumber as fmt } from '@/lib/format-number';
import { isSeries } from '@/lib/series';
import { materialTone, trailerSource } from '@/lib/trailers';
import IssueReportButton from '../admin/issue-report-button';
import { MobileMovieActions } from '../shell/mobile-experience';
import SectionTitle from '../shared/section-title';
import { useFavoriteIds } from '../shared/collection-context';
import { MagneticButton, MovieContextBar } from '../shared/cinema-interactions';
import FilmGrid from './film-grid';
import MaterialCover from './material-cover';
import {
  DetailDescription,
  DetailTags,
  detailTitleStyle,
} from './material-detail-parts';
import MaterialPlayer from './material-player';
import MovieComments from './movie-comments';
import MovieImpressions, {
  type MovieImpressionsHandle,
} from './movie-impressions';
import SeriesPanel from './series-panel';
import { InfoInlineLinks, TitleHeaderFacts } from './title-header-facts';
import { TrailerDialog } from './trailer-preview';

export default function MovieDetail(
  props: Omit<ComponentProps<typeof MovieDetailContent>, 'film'> & {
    film?: FilmType;
  },
) {
  if (!props.film)
    return (
      <div className="empty-state">
        <h2>История не найдена</h2>
        <button className="primary-btn" onClick={() => props.go('/catalog')}>
          К каталогу
        </button>
      </div>
    );
  return (
    <MovieDetailContent {...props} film={props.film} key={props.film.id} />
  );
}

function MovieDetailContent({
  film,
  data,
  go,
  action,
  requireAuth: requestAuth,
  share,
  onSocialShare,
  edit,
  onSeriesUpdated,
}: {
  film: FilmType;
  data: Pick<
    Data,
    | 'user'
    | 'films'
    | 'bookmarks'
    | 'ratings'
    | 'watches'
    | 'comments'
    | 'favoriteCounts'
  >;
  go: (s: string) => void;
  action: (p: Record<string, unknown>, s?: string) => Promise<boolean>;
  requireAuth: (f: () => void) => void;
  share: (f: FilmType) => void;
  onSocialShare: (f: FilmType) => void;
  edit: (f: FilmType) => void;
  onSeriesUpdated: () => Promise<void>;
}) {
  const posterAnchor = useRef<HTMLDivElement>(null);
  const searchParams = useSearchParams();
  const [reviewsOpen, setReviewsOpen] = useState(
    () => searchParams.get('discussion') === '1',
  );
  const requireAuth = (callback: () => void) => {
    if (!data.user) setReviewsOpen(false);
    requestAuth(callback);
  };
  const ratingEditor = useRef<MovieImpressionsHandle>(null);
  const focusRating = () => ratingEditor.current?.open();
  const ratingInFlight = useRef(false);

  useEffect(() => {
    fetch('/api/visit?movieId=' + film.id).catch(() => {});
  }, [film.id]);

  const saved = useMemo(
    () => data.bookmarks.some((b) => b.movieId === film.id),
    [data.bookmarks, film.id],
  );
  // ❤️ Состояние избранного
  const { ids: favoriteIds, toggle: toggleFavorite } = useFavoriteIds();
  const isFavorite = favoriteIds.has(film.id);
  const myRating = useMemo(
    () => data.ratings.find((r) => r.movieId === film.id)?.value || 0,
    [data.ratings, film.id],
  );
  const isWatched = useMemo(
    () => data.watches.some((w) => w.movieId === film.id),
    [data.watches, film.id],
  );

  const movieComments = useMemo(
    () => data.comments.filter((c) => c.movieId === film.id),
    [data.comments, film.id],
  );

  const [trailerOpen, setTrailerOpen] = useState(false);
  const related = useMemo(() => {
    const genres = new Set(
      film.genre
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean),
    );
    return data.films
      .filter(
        (f) =>
          f.id !== film.id &&
          f.genre.split(',').some((g) => genres.has(g.trim())),
      )
      .slice(0, 5);
  }, [data.films, film.id, film.genre]);

  const rate = async (criteria: CriteriaScores) => {
    if (!data.user) {
      requireAuth(() => {});
      return false;
    }
    if (ratingInFlight.current) return false;
    ratingInFlight.current = true;
    try {
      return await action(
        { action: 'rate', movieId: film.id, criteria },
        'Оценка сохранена',
      );
    } finally {
      ratingInFlight.current = false;
    }
  };

  return (
    <div
      className={`movie-detail-page ${film.title.length > 75 ? 'detail-long-title' : ''}`}
    >
      {trailerOpen && film.trailerUrl && (
        <TrailerDialog
          url={film.trailerUrl}
          title={film.title}
          close={() => setTrailerOpen(false)}
        />
      )}
      <MobileMovieActions
        title={film.title}
        rating={myRating}
        saved={saved}
        rate={focusRating}
        reviews={() => setReviewsOpen(true)}
        bookmark={() =>
          requireAuth(() =>
            action(
              { action: 'bookmark', movieId: film.id },
              saved ? 'Удалено из желаемого' : 'Добавлено в желаемое',
            ),
          )
        }
      />
      <MovieContextBar
        anchor={posterAnchor}
        title={film.title}
        rating={formatFilmRating(film)}
        saved={saved}
        bookmark={() =>
          requireAuth(() =>
            action(
              { action: 'bookmark', movieId: film.id },
              saved ? 'Удалено из желаемого' : 'Добавлено в желаемое',
            ),
          )
        }
      />
      <div className="movie-page-toolbar">
        <button className="back-link" onClick={() => go('/catalog')}>
          ← Назад в каталог
        </button>
        <span className="detail-edition-label">
          {film.category} · впечатления · обсуждение
        </span>
      </div>

      <div
        className={`detail-hero tone-${materialTone(film)}`}
        style={
          {
            '--movie-backdrop': `url(${JSON.stringify(film.backdrop || film.poster)})`,
            backgroundImage: 'none',
          } as CSSProperties
        }
      >
        {isSeries(film.category) && (
          <div className="detail-hero-tools">
            {isSeries(film.category) && (
              <SeriesPanel
                key={`${film.id}:${data.user?.id || 'guest'}`}
                title={film.title}
                movieId={film.id}
                userId={data.user?.id ?? null}
                auth={() => requireAuth(() => {})}
                onUpdated={onSeriesUpdated}
              />
            )}
          </div>
        )}
        <div className="detail-poster" ref={posterAnchor}>
          <MaterialCover
            film={film}
            preview={false}
            className="detail-series-cover"
            alt={film.title}
          />
        </div>

        <div className="detail-intro">
          <div className="detail-badges">
            <span className="eyebrow">
              <InfoInlineLinks value={film.category} param="category" go={go} />
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <InfoInlineLinks value={String(film.year)} param="year" go={go} />
            </span>
          </div>
          <h1 style={detailTitleStyle(film.title)}>{film.title}</h1>
          {film.originalTitle && film.originalTitle !== film.title && (
            <p className="original-title">{film.originalTitle}</p>
          )}

          <div className="detail-essential-meta">
            <span>
              {film.duration} мин{isSeries(film.category) ? ' / серия' : ''}
            </span>
            {film.ageRating && <span>{film.ageRating}</span>}
            {film.episodes ? <span>{film.episodes} серий</span> : null}
          </div>
          <DetailDescription key={film.id} text={film.description || ''} />
          <DetailTags
            genre={film.genre || ''}
            studio={film.studio || ''}
            go={go}
          />
        </div>
        <TitleHeaderFacts film={film} go={go} />
        <aside className="detail-ticket" aria-label="Твоё место в этой истории">
          <div className="detail-ticket-heading">
            <span className="eyebrow">ТВОЁ МЕСТО В ИСТОРИИ</span>
            <span className="detail-ticket-status">
              {isWatched
                ? 'Уже в твоей истории'
                : saved
                  ? 'В планах на вечер'
                  : 'Новая глава'}
            </span>
          </div>
          <div className="detail-rating">
            <div className="detail-community-rating">
              <span className="big-rating">
                <Star size={22} fill="currentColor" />
                {formatFilmRating(film)}
              </span>
              <span className="rating-of">
                / 10
                <br />
                <small>рейтинг сообщества</small>
              </span>
            </div>
            <div className="detail-statistics">
              <span className="detail-views">
                <Eye size={17} />
                <span>{fmt(film.views || 0)} просмотров</span>
              </span>
              <span
                className="detail-views"
                title="Сколько пользователей добавили материал в любимое"
              >
                <Heart size={17} fill="#fb7185" color="#fb7185" />
                <span>
                  {fmt(data.favoriteCounts?.[film.id] || 0)} в любимом
                </span>
              </span>
            </div>
          </div>

          <div className="detail-actions">
            {(film.playbackUrl || film.watchUrl) && (
              <div className="detail-play-actions">
                <MaterialPlayer url={film.playbackUrl} title={film.title} />
                {film.watchUrl && (
                  <a
                    className="watch-external"
                    href={film.watchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <MonitorPlay size={17} /> Где посмотреть ещё{' '}
                    <ExternalLink size={15} />
                  </a>
                )}
              </div>
            )}
            {trailerSource(film.trailerUrl) && (
              <button
                className="outline-btn"
                onClick={() => setTrailerOpen(true)}
              >
                <Play size={16} />
                Трейлер
              </button>
            )}
            <button
              className={`outline-btn detail-watch-toggle ${isWatched ? 'watched-done' : ''}`}
              onClick={() =>
                requireAuth(() =>
                  action(
                    {
                      action: isWatched ? 'unwatch' : 'watch',
                      movieId: film.id,
                    },
                    isWatched ? 'Просмотр убран' : 'Просмотр добавлен',
                  ),
                )
              }
            >
              <CheckCircle2 size={17} />
              {isWatched ? 'Просмотрено' : 'Я посмотрел'}
            </button>
          </div>
          <div
            className="detail-library-actions"
            role="group"
            aria-label="Личная коллекция"
          >
            <MagneticButton
              active={saved}
              kind="bookmark"
              className="outline-btn"
              onClick={() =>
                requireAuth(() =>
                  action(
                    { action: 'bookmark', movieId: film.id },
                    saved ? 'Удалено из желаемого' : 'Добавлено в желаемое',
                  ),
                )
              }
            >
              <Bookmark size={17} fill={saved ? 'currentColor' : 'none'} />
              {saved ? 'В желаемом' : 'В желаемое'}
            </MagneticButton>

            <MagneticButton
              active={isFavorite}
              kind="heart"
              type="button"
              className={`outline-btn detail-favorite-btn ${isFavorite ? 'is-favorite' : ''}`}
              onClick={() => toggleFavorite(film.id)}
            >
              <Heart size={17} fill={isFavorite ? 'currentColor' : 'none'} />
              {isFavorite ? 'В любимом' : 'В любимое'}
            </MagneticButton>

            <button
              type="button"
              className="square-btn"
              onClick={() => onSocialShare(film)}
              title="Поделиться в соцсетях"
              aria-label="Поделиться в соцсетях"
            >
              <Share2 size={18} />
            </button>
          </div>
        </aside>
        <div className="detail-hero-footer">
          <IssueReportButton
            key={data.user?.id || 'guest'}
            movie={film}
            signedIn={!!data.user}
            auth={() => requireAuth(() => {})}
          />
          {['admin', 'moderator'].includes(data.user?.role || '') && (
            <button
              className="outline-btn manage-film"
              onClick={() => edit(film)}
            >
              <Pencil size={16} />
              Редактировать материал
            </button>
          )}
        </div>
      </div>

      <nav className="detail-chapters" aria-label="Разделы истории">
        <a href="#story-file">
          <span>01</span>О тайтле
        </a>
        <a href="#story-verdict">
          <span>02</span>Оценка и впечатления
        </a>
        {related.length > 0 && (
          <a href="#story-related">
            <span>03</span>Дальше в кадре
          </a>
        )}
      </nav>
      <div className="detail-body-workspace">
        <div className="detail-lower">
          <div className="detail-main">
            <div className="detail-response-workspace">
              <div
                className="rating-panel-advanced"
                id="story-verdict"
                tabIndex={-1}
              >
                <MovieImpressions
                  ref={ratingEditor}
                  key={`${film.id}:${data.user?.id || 'guest'}`}
                  movieId={film.id}
                  go={go}
                  onTagsSaved={onSeriesUpdated}
                  category={film.category}
                  signedIn={!!data.user}
                  overall={myRating}
                  rating={film.rating}
                  ratingCount={film.ratingCount}
                  ratingDist={film.ratingDist}
                  auth={() => requireAuth(() => {})}
                  rate={rate}
                />
              </div>

              <div className="community-review-entry">
                <span className="detail-comment-icon">
                  <MessageCircle size={24} />
                </span>
                <div>
                  <h3>
                    Комментарии{' '}
                    <span className="detail-comment-count">
                      {movieComments.length}
                    </span>
                  </h3>
                  <p>
                    {movieComments.length
                      ? 'Впечатления зрителей, ответы и обсуждения. Спойлеры скрыты.'
                      : 'Здесь начнётся обсуждение. Поделись первым впечатлением.'}
                  </p>
                </div>
                <button
                  type="button"
                  className="outline-btn detail-comments-button"
                  aria-haspopup="dialog"
                  onClick={() => setReviewsOpen(true)}
                >
                  <MessageCircle size={17} />
                  {movieComments.length
                    ? 'Открыть комментарии'
                    : 'Написать комментарий'}
                  <ArrowRight size={16} />
                </button>
              </div>
            </div>
            <MovieComments
              open={reviewsOpen}
              close={() => setReviewsOpen(false)}
              movieId={film.id}
              comments={movieComments}
              user={data.user}
              action={action}
              requireAuth={requireAuth}
            />
          </div>
        </div>
      </div>
      {related.length > 0 && (
        <section className="home-section" id="story-related" tabIndex={-1}>
          <SectionTitle
            kicker="ТЕБЕ МОЖЕТ ПОНРАВИТЬСЯ"
            title="Похожие истории"
            link="Весь каталог"
            onClick={() => go('/catalog')}
          />
          <FilmGrid films={related} go={go} />
        </section>
      )}
    </div>
  );
}
