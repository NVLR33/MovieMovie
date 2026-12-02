import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getUser } from '@/lib/auth';
import { db } from '@/db';
import { movies } from '@/db/schema';
import { readRemotePoster } from '@/lib/remote-poster';

export const runtime = 'nodejs';
// Small bounded success cache, no user data. Always authenticate before consulting it.
const cache = new Map<string, { bytes: Buffer; until: number }>();
const pending = new Map<string, Promise<Buffer>>();
export async function GET(req: NextRequest) {
  if (!(await getUser())) return new NextResponse(null, { status: 401 });
  const id = Number(req.nextUrl.searchParams.get('id'));
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647)
    return new NextResponse(null, { status: 400 });
  const [movie] = await db
    .select({ poster: movies.poster })
    .from(movies)
    .where(eq(movies.id, id))
    .limit(1);
  if (!movie?.poster) return new NextResponse(null, { status: 404 });
  const source = movie.poster.trim();
  const headers = {
    'Content-Type': 'image/jpeg',
    'Cache-Control': 'private, max-age=300',
    'X-Content-Type-Options': 'nosniff',
  };
  try {
    let cached = cache.get(source);
    if (cached && cached.until <= Date.now()) {
      cache.delete(source);
      cached = undefined;
    }
    if (cached)
      return new NextResponse(new Uint8Array(cached.bytes), { headers });
    let work = pending.get(source);
    if (!work) {
      if (pending.size >= 8)
        return new NextResponse(null, {
          status: 503,
          headers: { 'Cache-Control': 'no-store' },
        });
      work = readRemotePoster(source)
        .then((bytes) => {
          cache.set(source, { bytes, until: Date.now() + 300_000 });
          while (cache.size > 24) cache.delete(cache.keys().next().value!);
          return bytes;
        })
        .finally(() => pending.delete(source));
      pending.set(source, work);
    }
    return new NextResponse(new Uint8Array(await work), { headers });
  } catch {
    return new NextResponse(null, {
      status: 502,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
