import { sql } from "drizzle-orm";
import { db } from "@/db";
import { RequestError, databaseId } from "./request-validation";
import { databaseErrorCode } from "./auth-errors";
import type { RankedQuestion } from "./telegram-quiz";
type Tx = Pick<Parameters<Parameters<typeof db.transaction>[0]>[0], "execute">;
export type QuizMedia = {
  id: number;
  movie_id: number;
  url: string;
  alt_text: string;
  theme: string;
};
export async function approvedFrames(tx: Tx = db): Promise<QuizMedia[]> {
  const ready = await tx.execute(
    sql`SELECT to_regclass('public.mg_tg_quiz_media') AS name`,
  );
  if (!ready.rows[0]?.name) return [];
  try {
    return (
      await tx.execute(
        sql`SELECT id,movie_id,url,alt_text,theme FROM mg_tg_quiz_media WHERE enabled ORDER BY id LIMIT 1000`,
      )
    ).rows as QuizMedia[];
  } catch (error) {
    if (databaseErrorCode(error) === "42P01") return [];
    throw error;
  }
}
export function frameQuestions(
  media: QuizMedia[],
  films: { id: number; title: string }[],
  random: () => number,
): RankedQuestion[] {
  const unique = [
    ...new Map(
      films.map((f) => [f.title.trim().toLocaleLowerCase(), f]),
    ).values(),
  ];
  if (unique.length < 4) return [];
  return media.flatMap((m) => {
    const answer = films.find((f) => f.id === m.movie_id);
    if (!answer) return [];
    const distractors = unique
      .filter(
        (f) =>
          f.title.trim().toLocaleLowerCase() !==
          answer.title.trim().toLocaleLowerCase(),
      )
      .map((f) => f.title);
    for (let i = distractors.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [distractors[i], distractors[j]] = [distractors[j], distractors[i]];
    }
    const options = [answer.title, ...distractors.slice(0, 3)];
    for (let i = options.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [options[i], options[j]] = [options[j], options[i]];
    }
    return [
      {
        movieId: answer.id,
        prompt: "Из какого фильма этот кадр?",
        options,
        correct: options.indexOf(answer.title),
        explanation: `Это «${answer.title}». Кадр из проверенной администратором медиатеки.`,
        image: { url: m.url, alt: m.alt_text, theme: m.theme },
      },
    ];
  });
}
export async function mediaAdmin(
  userId: number,
  body: Record<string, unknown>,
) {
  const account = await db.execute(
    sql`SELECT 1 FROM mg_users WHERE id=${userId} AND role='admin' AND NOT is_suspended`,
  );
  if (!account.rows.length)
    throw new RequestError(
      "Только администратор может подтверждать медиатеку",
      403,
    );
  if (body.action === "quiz-media-list")
    return {
      media: (
        await db.execute(
          sql`SELECT q.*,m.title FROM mg_tg_quiz_media q JOIN mg_movies m ON m.id=q.movie_id ORDER BY q.id DESC LIMIT 100`,
        )
      ).rows,
    };
  if (body.action === "quiz-media-disable") {
    await db.execute(
      sql`UPDATE mg_tg_quiz_media SET enabled=false WHERE id=${databaseId(body.id)}`,
    );
    return { ok: true };
  }
  if (body.rightsConfirmed !== true)
    throw new RequestError("Подтверди проверку прав и правильность кадра");
  const movieId = databaseId(body.movieId),
    url = typeof body.url === "string" ? body.url.trim() : "",
    alt = typeof body.alt === "string" ? body.alt.trim() : "",
    rights = typeof body.rights === "string" ? body.rights.trim() : "",
    theme =
      typeof body.theme === "string" ? body.theme.trim() : "Кино по кадрам";
  if (url.length > 2048 || /[\\\s\p{Cc}]/u.test(url))
    throw new RequestError("Нужен безопасный HTTPS URL изображения");
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password)
      throw new Error();
  } catch {
    throw new RequestError("Нужен безопасный HTTPS URL изображения");
  }
  if (
    alt.length < 10 ||
    alt.length > 300 ||
    rights.length < 10 ||
    rights.length > 1000 ||
    !theme ||
    theme.length > 80
  )
    throw new RequestError(
      "Заполни описание кадра, тему и основание использования",
    );
  const film = await db.execute(
    sql`SELECT id FROM mg_movies WHERE id=${movieId}`,
  );
  if (!film.rows.length) throw new RequestError("Фильм не найден", 404);
  await db.execute(
    sql`INSERT INTO mg_tg_quiz_media(movie_id,url,alt_text,rights_note,theme,approved_by)VALUES(${movieId},${url},${alt},${rights},${theme},${userId})`,
  );
  return { ok: true };
}
