import { isDatabaseId } from '@/lib/request-validation';
import { ExpiringResource } from '@/lib/expiring-resource';
import { boundedInteger } from '@/lib/database-config';
import { movieReadFields } from '@/lib/movie-read-fields';
import { cache } from 'react';
import { impressionsReady } from '@/lib/movie-impressions-server';
import type { ViewingEmotion } from '@/lib/movie-impressions';
import { summarizeRatings } from '@/lib/rating-summary';
import { db } from '@/db';
import { users, movies, watches, ratings, comments, bookmarks, friendships, notifications, gameScores, favorites, seriesSeasons } from '@/db/schema';
import { eq, desc, sql } from 'drizzle-orm';

export async function ensureSeed() {
  // Автозаполнение (seed) отключено для продакшена.
  return;
}

// [DATA:DURATION] Count full title time for series/anime titles.
export function getTitleMinutes(film:{duration:number;episodes:number|null;category:string}){
  const episodic = ['Сериал','Мультсериал','Аниме-сериал'].includes(film.category);
  return episodic ? film.duration * (film.episodes || 1) : film.duration;
}

// Only public catalogue fields live here. Never cache getUser() or /api/data responses.
const resources = globalThis as typeof globalThis & { __mgCatalogue?: ExpiringResource<Film[]> };
const catalogue = resources.__mgCatalogue ??= new ExpiringResource<Film[]>();
const catalogueTtl = () => boundedInteger(process.env.CATALOG_CACHE_TTL_MS, 15000, 0, 60000, 'CATALOG_CACHE_TTL_MS');
export function invalidateCatalogue() { catalogue.invalidate(); }

// Aggregate public tags only; never expose identities or individual responses.
// Older installations without impressions tables keep their catalogue available.
async function loadEmotionTags(movieId?: number) {
  if (!await impressionsReady(db)) return new Map<number, Partial<Record<ViewingEmotion, number>>>();
  const result = await db.execute<{ movieId: number; votes: Partial<Record<ViewingEmotion, number>> }>(sql`
    select movie_id as "movieId", json_object_agg(emotion, n) as votes from (
      select movie_id, emotion, count(distinct user_id)::int n from mg_movie_emotions
      cross join lateral unnest(emotions) emotion
      ${movieId === undefined ? sql`` : sql`where movie_id=${movieId}`}
      group by movie_id, emotion
    ) counts group by movie_id`);
  return new Map(result.rows.map(row => [row.movieId, row.votes]));
}

async function loadOverview(movieId?: number) {
  const [films, favoriteGroups, ratingGroups, seasonGroups, emotionTags] = await Promise.all([
    db.select(movieReadFields).from(movies).where(movieId === undefined ? undefined : eq(movies.id, movieId)).orderBy(desc(movies.createdAt)),
    db.select({ movieId: favorites.movieId, count: sql<number>`count(*)::int` })
      .from(favorites).where(movieId === undefined ? undefined : eq(favorites.movieId, movieId)).groupBy(favorites.movieId),
    db.select({ movieId: ratings.movieId, value: ratings.value, count: sql<number>`count(*)::int` })
      .from(ratings).where(movieId === undefined ? undefined : eq(ratings.movieId, movieId)).groupBy(ratings.movieId, ratings.value),
    db.select({movieId:seriesSeasons.movieId,count:sql<number>`count(*)::int`}).from(seriesSeasons).where(movieId === undefined ? undefined : eq(seriesSeasons.movieId, movieId)).groupBy(seriesSeasons.movieId),
    loadEmotionTags(movieId),
  ]);
  const seasonMap = new Map(seasonGroups.map(row=>[row.movieId,row.count]));
  const favoriteMap = new Map(favoriteGroups.map(row => [row.movieId, row.count]));
  const scoreMap = summarizeRatings(ratingGroups);

  return films.map(m => {
    const s = scoreMap.get(m.id);
    return { ...m, emotionVotes: emotionTags.get(m.id) || {}, seasonCount:seasonMap.get(m.id) ?? null, favoriteCount: favoriteMap.get(m.id) || 0, rating: s?.average || 0, ratingCount: s?.count || 0, ratingDist: s?.dist || {} };
  });
}

// Single-flight across simultaneous requests; request-local React cache also shares SEO/page reads.
export const getOverview = cache(() => catalogue.get(() => loadOverview(), catalogueTtl()));
// Detail SSR/SEO must not scan or serialize the entire catalogue. Fresh, request-scoped only.
export const getFilmOverview = cache(async (id: number) => isDatabaseId(id) ? (await loadOverview(id))[0] ?? null : null);

export type Film = {
  id: number;
  title: string;
  originalTitle: string | null;
  description: string;
  category: string;
  genre: string;
  studio: string | null;
  mood: string | null;
  emotionVotes?: Partial<Record<ViewingEmotion, number>>;
  year: number;
  ageRating?: string | null;
  duration: number;
  episodes: number | null;
  seasonCount?: number | null;
  seriesCatalogComplete?: boolean | null;
  poster: string;
  backdrop: string | null;
  watchUrl: string | null;
  playbackUrl?: string | null;
  trailerUrl?: string | null;
  director: string | null;
  cast?: string | null;
  franchise?: string;
  festivalRecognized?: boolean;
  country: string | null;
  featured: boolean | null;
  views: number | null;
  createdAt: Date;
  rating: number;
  ratingCount: number;
  favoriteCount?: number;
  ratingDist: Record<string, number>;
};

export { db, users, movies, watches, ratings, comments, bookmarks, friendships, notifications, gameScores, eq, desc, sql };
