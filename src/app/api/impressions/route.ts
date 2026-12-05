import { NextRequest, NextResponse } from 'next/server';
import { sql, eq, and } from 'drizzle-orm';
import { db } from '@/db';
import { invalidateCatalogue } from '@/lib/data';
import { getUser } from '@/lib/auth';
import { users, movies, movieEmotions } from '@/db/schema';
import { requireImpressions, ImpressionsSchemaError } from '@/lib/movie-impressions-server';
import { parseEmotions, type CriteriaScores, type Criterion } from '@/lib/movie-impressions';
import { databaseId, readJsonObject, RequestError, requestFailure } from '@/lib/request-validation';
const headers = { 'Cache-Control': 'private, no-store' };
export async function GET(req: NextRequest) {
  try {
    const movieId = databaseId(req.nextUrl.searchParams.get('movieId'));
    const user = await getUser();
    await requireImpressions(db);
    // One statement gives a consistent aggregate/own snapshot without exposing individual votes.
    const r = await db.execute<{ snapshot: unknown }>(sql`
      select json_build_object(
        'mine', (select json_build_object('story',story,'visuals',visuals,'sound',sound,'acting',acting,'atmosphere',atmosphere) from mg_rating_details where movie_id=${movieId} and user_id=${user?.id ?? 0}),
        'emotions', coalesce((select to_json(emotions) from mg_movie_emotions where movie_id=${movieId} and user_id=${user?.id ?? 0}), '[]'::json),
        'averages', (select json_build_object('story',avg(story),'visuals',avg(visuals),'sound',avg(sound),'acting',avg(acting),'atmosphere',avg(atmosphere)) from mg_rating_details where movie_id=${movieId}),
        'detailedCount', (select count(*)::int from mg_rating_details where movie_id=${movieId}),
        'emotionCount', (select count(*)::int from mg_movie_emotions where movie_id=${movieId}),
        'emotionVotes', coalesce((select json_object_agg(emotion,n) from (select emotion,count(*)::int n from mg_movie_emotions cross join lateral unnest(emotions) emotion where movie_id=${movieId} group by emotion) e),'{}'::json)
      ) as snapshot`);
    return NextResponse.json(r.rows[0].snapshot as { mine: CriteriaScores; averages: Record<Criterion, number> }, { headers });
  } catch (e) { const response = e instanceof ImpressionsSchemaError ? NextResponse.json({ error: e.message, code: 'IMPRESSIONS_SCHEMA_NOT_READY' }, { status: 503 }) : requestFailure(e); response.headers.set('Cache-Control', 'private, no-store'); return response; }
}
export async function POST(req: NextRequest) {
  try {
    const user = await getUser();
    if (!user) throw new RequestError('Войди, чтобы сохранить впечатления', 401);
    const body = await readJsonObject(req);
    const movieId = databaseId(body.movieId);
    let emotions;
    try { emotions = parseEmotions(body.emotions); } catch (e) { throw new RequestError((e as Error).message); }
    await db.transaction(async tx => {
      await requireImpressions(tx);
      await tx.select({ id: users.id }).from(users).where(eq(users.id, user.id)).for('update');
      const [movie] = await tx.select({ id: movies.id }).from(movies).where(eq(movies.id, movieId)).for('update');
      if (!movie) throw new RequestError('Материал не найден', 404);
      if (!emotions.length) await tx.delete(movieEmotions).where(and(eq(movieEmotions.userId, user.id), eq(movieEmotions.movieId, movieId)));
      else await tx.insert(movieEmotions).values({ userId: user.id, movieId, emotions })
        .onConflictDoUpdate({ target: [movieEmotions.userId, movieEmotions.movieId], set: { emotions } });
    });
    invalidateCatalogue();
    return NextResponse.json({ ok: true }, { headers });
  } catch (e) { return requestFailure(e); }
}
