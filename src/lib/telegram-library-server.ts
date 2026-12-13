import { db } from "@/db";
import { users } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { databaseId, RequestError } from "./request-validation";
import { executeSiteAction } from "./site-action-server";

export async function miniLibrary(userId: number) {
  const [bookmarks, watches, favorites, ratings] = await Promise.all([
    db.execute(
      sql`SELECT movie_id AS "movieId" FROM mg_bookmarks WHERE user_id=${userId}`,
    ),
    db.execute(
      sql`SELECT DISTINCT movie_id AS "movieId" FROM mg_watches WHERE user_id=${userId}`,
    ),
    db.execute(
      sql`SELECT movie_id AS "movieId" FROM mg_favorites WHERE user_id=${userId}`,
    ),
    db.execute(
      sql`SELECT movie_id AS "movieId",value FROM mg_ratings WHERE user_id=${userId}`,
    ),
  ]);
  return {
    bookmarks: bookmarks.rows.map((r) => Number(r.movieId)),
    watches: watches.rows.map((r) => Number(r.movieId)),
    favorites: favorites.rows.map((r) => Number(r.movieId)),
    ratings: ratings.rows as { movieId: number; value: number }[],
  };
}
export async function miniFilmAction(
  userId: number,
  body: Record<string, unknown>,
) {
  if (
    typeof body.command !== "string" ||
    ![
      "watch",
      "unwatch",
      "rate",
      "bookmark",
      "favorite",
      "unfavorite",
    ].includes(String(body.command))
  )
    throw new RequestError("Недоступное действие");
  if (body.command === "bookmark" && typeof body.saved !== "boolean")
    throw new RequestError("Укажи состояние списка");
  const movieId = databaseId(body.movieId);
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user || user.isSuspended)
    throw new RequestError("Аккаунт недоступен", 401);
  // No client userId/role, unrelated profile/admin fields or arbitrary commands.
  const response = await executeSiteAction(user, {
    action: body.command,
    movieId,
    saved: body.saved,
    value: body.value,
    criteria: body.criteria,
    timeZone: body.timeZone,
  });
  const result = await response.json();
  if (!response.ok)
    throw new RequestError(
      result.error || "Не удалось сохранить",
      response.status,
    );
  return { ...result, library: await miniLibrary(userId) };
}
