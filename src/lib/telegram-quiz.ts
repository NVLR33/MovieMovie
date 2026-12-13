export const DAILY_QUIZ_XP = 15;
export const DUEL_ROUND_MS = 20000;
export type RankedQuestion = {
  image?: { url: string; alt: string; theme: string };
  movieId: number;
  prompt: string;
  options: string[];
  correct: number;
  explanation: string;
};
type Film = {
  id: number;
  title: string;
  year: number;
  director: string | null;
  country: string | null;
};
function shuffle<T>(values: readonly T[], random: () => number) {
  const out = [...values];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
/** Server-only snapshots use real catalogue distractors, no invented soundtrack/frame claims. */
export function rankedQuestions(
  films: readonly Film[],
  count: number,
  random: () => number = Math.random,
): RankedQuestion[] {
  const pool = [
      ...new Map(
        films.filter((f) => f.title.trim()).map((f) => [f.id, f]),
      ).values(),
    ],
    out: RankedQuestion[] = [];
  for (const f of shuffle(pool, random)) {
    for (const mode of shuffle(
      ["year", "director", "country"] as const,
      random,
    )) {
      const field = (film: Film) =>
        mode === "year"
          ? film.year >= 1888 && film.year <= new Date().getUTCFullYear()
            ? String(film.year)
            : ""
          : (film[mode] || "").trim();
      const answer = field(f);
      if (!answer) continue;
      const others = [
        ...new Map(
          pool
            .map(field)
            .filter(
              (v) =>
                v &&
                v.toLocaleLowerCase("ru") !== answer.toLocaleLowerCase("ru"),
            )
            .map((v) => [v.toLocaleLowerCase("ru"), v]),
        ).values(),
      ];
      if (others.length < 3) continue;
      const options = shuffle(
        [answer, ...shuffle(others, random).slice(0, 3)],
        random,
      );
      const fact =
        mode === "year"
          ? "Год премьеры"
          : mode === "director"
            ? "Режиссёр"
            : "Страна производства";
      out.push({
        movieId: f.id,
        prompt: `${fact} «${f.title}»?`,
        options,
        correct: options.indexOf(answer),
        explanation: `${fact}: ${answer}. По данным каталога moviemovie.`,
      });
      break;
    }
    if (out.length === count) break;
  }
  return out.length === count ? out : [];
}
export function publicQuestion(q: RankedQuestion) {
  return {
    prompt: q.prompt,
    options: q.options,
    ...(q.image ? { image: q.image } : {}),
  };
}
export function duelRound(start: number | null, now: number) {
  if (start === null || now < start) return -1;
  return Math.min(5, Math.floor((now - start) / DUEL_ROUND_MS));
}
export function quizDate(now = new Date()) {
  return now.toISOString().slice(0, 10);
}
