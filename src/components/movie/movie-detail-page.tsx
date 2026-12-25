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
  Eye,
  Heart,
  MessageCircle,
  Pencil,
  Share2,
  Star,
} from 'lucide-react';
import type { Film as FilmType } from '@/lib/data';
import type { Data } from '../app/app-types';
import type { CriteriaScores } from '@/lib/movie-impressions';
import { formatFilmRating } from '@/lib/rating-display';
import { formatNumber as fmt } from '@/lib/format-number';
import { isSeries } from '@/lib/series';
import { materialTone } from '@/lib/trailers';
import IssueReportButton from '../admin/issue-report-button';
import { MobileMovieActions } from '../shell/mobile-experience';
import SectionTitle from '../shared/section-title';
import { useCollectionAction, useFavoriteIds } from '../shared/collection-context';
import { MagneticButton, MovieContextBar } from '../shared/cinema-interactions';
import FilmGrid from './film-grid';
import MaterialCover from './material-cover';
import { DetailDescription, DetailTags, detailTitleStyle } from './material-detail-parts';
import MaterialActionGroups, { DetailDiaryStatus } from './material-action-groups';
import MovieComments from './movie-comments';
import MovieImpressions, { type MovieImpressionsHandle } from './movie-impressions';
import SeriesPanel from './series-panel';
import { InfoInlineLinks, TitleHeaderFacts } from './title-header-facts';
import { TrailerDialog } from './trailer-preview';

export default function MovieDetail(
  props: Omit<ComponentProps<typeof MovieDetailContent>, 'film'> & { film?: FilmType },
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
  return <MovieDetailContent {...props} film={props.film} key={props.film.id} />;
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
    'user' | 'films' | 'bookmarks' | 'ratings' | 'watches' | 'comments' | 'favoriteCounts'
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
  const [reviewsOpen, setReviewsOpen] = useState(() => searchParams.get('discussion') === '1');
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
  const bookmarkAction = useCollectionAction(film.id, 'bookmark');
  const favoriteAction = useCollectionAction(film.id, 'favorite');
  const watchAction = useCollectionAction(film.id, 'watch');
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
      .filter((f) => f.id !== film.id && f.genre.split(',').some((g) => genres.has(g.trim())))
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
      return await action({ action: 'rate', movieId: film.id, criteria }, 'Оценка сохранена');
    } finally {
      ratingInFlight.current = false;
    }
  };

  return (
    <div className={`movie-detail-page ${film.title.length > 75 ? 'detail-long-title' : ''}`}>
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
        savedPending={bookmarkAction.pending}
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
        savedPending={bookmarkAction.pending}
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
        <span className="detail-edition-label">{film.category} · впечатления · обсуждение</span>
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
          <DetailTags genre={film.genre || ''} studio={film.studio || ''} go={go} />
        </div>
        <TitleHeaderFacts film={film} go={go} />
        <aside className="detail-ticket" aria-label="Просмотр и дневник зрителя">
          <div className="detail-ticket-heading">
            <span className="eyebrow">ДНЕВНИК ЗРИТЕЛЯ</span>
            <DetailDiaryStatus watched={isWatched} saved={saved} />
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
                <span>{fmt(data.favoriteCounts?.[film.id] || 0)} в любимом</span>
              </span>
            </div>
          </div>

          <MaterialActionGroups
            title={film.title}
            playbackUrl={film.playbackUrl}
            watchUrl={film.watchUrl}
            trailerUrl={film.trailerUrl}
            watched={isWatched}
            watchedPending={watchAction.pending}
            onTrailer={() => setTrailerOpen(true)}
            onWatched={() =>
              requireAuth(() =>
                action(
                  { action: isWatched ? 'unwatch' : 'watch', movieId: film.id },
                  isWatched ? 'Просмотр убран' : 'Просмотр добавлен',
                ),
              )
            }
          />
          <span className="detail-action-caption detail-library-caption" aria-hidden="true">Личные списки</span>
          <div className="detail-library-actions" role="group" aria-label="Личная коллекция">
            <MagneticButton
              active={saved}
              disabled={bookmarkAction.pending}
              aria-busy={bookmarkAction.pending}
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
              disabled={favoriteAction.pending}
              aria-busy={favoriteAction.pending}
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
          <div className="detail-action-feedback">
            <p role="status">{[bookmarkAction, favoriteAction, watchAction].some(state => state.pending) ? 'Сохраняем личные отметки…' : ''}</p>
            {([['Желаемое', bookmarkAction], ['Любимое', favoriteAction], ['Дневник', watchAction]] as const).map(([label, state]) => state.error && <p key={label} role="alert">{label}: {state.error}</p>)}
          </div>
          <a className="detail-rating-entry" href="#story-verdict">
            <Star size={16} aria-hidden="true" />
            <span>{myRating ? `Моя оценка: ${myRating} / 10` : 'Оценить и поделиться впечатлением'}</span>
            <ArrowRight size={16} aria-hidden="true" />
          </a>
        </aside>
        <div className="detail-hero-footer">
          <IssueReportButton
            key={data.user?.id || 'guest'}
            movie={film}
            signedIn={!!data.user}
            auth={() => requireAuth(() => {})}
          />
          {['admin', 'moderator'].includes(data.user?.role || '') && (
            <button className="outline-btn manage-film" onClick={() => edit(film)}>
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
              <div className="rating-panel-advanced" id="story-verdict" tabIndex={-1}>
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
                    Комментарии <span className="detail-comment-count">{movieComments.length}</span>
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
                  {movieComments.length ? 'Открыть комментарии' : 'Написать комментарий'}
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
