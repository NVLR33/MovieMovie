/** Lightweight, deterministic Russian text assistant. No model, network or hidden mutations. */
export type AssistantFilm = {
  id: number;
  title: string;
  originalTitle?: string | null;
  description?: string;
  genre: string;
  category: string;
  duration: number;
  year: number;
  poster?: string | null;
};
export type AssistantLibrary = {
  watched: number[];
  saved: number[];
  ratings: { movieId: number; value: number }[];
};
export type AssistantPlan = {
  kind: "search" | "recommend" | "record" | "bookmark";
  title: string;
  topic: string;
  genres: string[];
  excludedGenres: string[];
  maxMinutes: number | null;
  limit: number;
  featureOnly: boolean;
  savedOnly: boolean;
  unwatched: boolean;
  rating: number | null;
  review: string;
  pastDate: boolean;
  warnings: string[];
};
export type AssistantMatch = { film: AssistantFilm; reasons: string[] };
export const ASSISTANT_EXAMPLES = [
  "Фильмы о космосе",
  "Фантастика до двух часов, которую я не смотрел",
  "Подбери три фильма из моего «Буду смотреть»",
  "Посмотрел Дюну вторую, 9 из 10, спецэффекты топ, но затянули",
];
export function assistantNormalize(text: string) {
  return text
    .normalize("NFKC")
    .toLocaleLowerCase("ru")
    .replace(/ё/g, "е")
    .replace(/(?:^|\s)часть(?=\s|$)/gu, " ")
    .replace(/втор(?:ая|ую|ой|ое)/gu, "2")
    .replace(/перв(?:ая|ую|ой|ое)/gu, "1")
    .replace(/треть(?:я|ю|ей|е)/gu, "3")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}
const genreRules: [RegExp, string][] = [
  [/фантаст/iu, "Фантастика"],
  [/комеди/iu, "Комедия"],
  [/триллер/iu, "Триллер"],
  [/ужас/iu, "Ужасы"],
  [/(?:^|[^\p{L}])драм/iu, "Драма"],
  [/детектив/iu, "Детектив"],
  [/боевик/iu, "Боевик"],
  [/фэнтези/iu, "Фэнтези"],
  [/приключен/iu, "Приключения"],
  [/мелодрам/iu, "Мелодрама"],
];
// Small, explicit vocabulary, not a semantic model. A genre alone is never evidence
// of a plot topic: a space query needs a matching title/original title/description.
const spaceWords = [
  "космос",
  "космич",
  "космонавт",
  "астронавт",
  "межзвезд",
  "межпланет",
  "орбит",
  "марсиан",
  "space",
  "astronaut",
  "interstellar",
];
function topicStem(word: string) {
  if (word.length < 5) return word;
  return word.replace(
    /(?:иями|ами|ями|ого|ому|ыми|ими|ией|ий|ый|ой|ая|яя|ое|ее|ые|ие|ов|ев|ам|ям|ах|ях|ом|ем|а|я|ы|и|у|ю|е)$/u,
    "",
  );
}
function topicGroups(topic: string) {
  return assistantNormalize(topic)
    .split(" ")
    .filter(
      (word) =>
        word.length > 1 &&
        ![
          "про",
          "об",
          "во",
          "на",
          "по",
          "со",
          "от",
          "из",
          "за",
          "для",
          "это",
          "как",
        ].includes(word),
    )
    .map((word) =>
      spaceWords.some((prefix) => word.startsWith(prefix))
        ? spaceWords
        : [topicStem(word)],
    );
}
function topicScore(topic: string, film: AssistantFilm) {
  const groups = topicGroups(topic);
  const titles = assistantNormalize(
    `${film.title} ${film.originalTitle ?? ""}`,
  ).split(" ");
  const description = assistantNormalize(film.description ?? "").split(" ");
  let score = 0;
  for (const group of groups) {
    const has = (words: string[]) =>
      words.some((word) =>
        group.some((prefix) =>
          prefix.length < 4 ? word === prefix : word.startsWith(prefix),
        ),
      );
    if (has(titles)) score += 4;
    else if (has(description)) score += 1;
    else return 0;
  }
  return score;
}
export function parseAssistantQuery(raw: string): AssistantPlan {
  const text = raw.trim();
  if (text.length < 2 || text.length > 800)
    throw Error("Напиши запрос от 2 до 800 символов.");
  const n = assistantNormalize(text),
    warnings: string[] = [];
  const record =
    /^(?:я\s+)?(?:посмотрел[аи]?|оценил[аи]?|оцени\s|поставь\s)/iu.test(text);
  const bookmark = /^(?:добавь|отложи|сохрани)\s/iu.test(text);
  const savedOnly =
    /буду смотреть|отложенн|из (?:моего |моих )?списка|из планов/iu.test(n);
  const ratingMatch = text.match(
    /(?:^|[\s,;:—-])(\d{1,2}(?:[.,]\d+)?)\s*(?:из\s*10|\/\s*10|балл[аов]*)/iu,
  );
  let rating: number | null = null;
  if (ratingMatch) {
    rating = Number(ratingMatch[1].replace(",", "."));
    if (rating < 0.5 || rating > 10 || !Number.isInteger(rating * 2))
      throw Error("Оценка — от 0.5 до 10 с шагом 0.5. Ничего не сохранено.");
  }
  const genres: string[] = [],
    excludedGenres: string[] = [];
  for (const [pattern, label] of genreRules) {
    const hit = text.match(pattern);
    if (!hit) continue;
    const before = text.slice(Math.max(0, (hit.index ?? 0) - 12), hit.index);
    (/\b(?:без|не)\s*$/iu.test(before) ||
    /(?:^|\s)(?:без|не)\s*$/iu.test(before)
      ? excludedGenres
      : genres
    ).push(label);
  }
  const minutes = n.match(/до\s+(\d{1,3})\s*(?:минут|мин)/u);
  const hours = text
    .toLocaleLowerCase("ru")
    .match(/до\s+(\d(?:[.,]\d)?)\s*час/u);
  const maxMinutes = minutes
    ? Number(minutes[1])
    : hours
      ? Number(hours[1].replace(",", ".")) * 60
      : /до двух часов/u.test(n)
        ? 120
        : /до (?:полутора часов|полуторачасов)/u.test(n)
          ? 90
          : /до (?:одного часа|часа)/u.test(n)
            ? 60
            : null;
  if (maxMinutes !== null && (maxMinutes < 1 || maxMinutes > 600))
    throw Error("Укажи длительность от 1 до 600 минут.");
  if (/\d/u.test(n) && /до\s+\S+\s*(?:час|мин)/u.test(n) && maxMinutes === null)
    warnings.push("Не удалось разобрать длительность; уточни: «до 120 минут».");
  // Only read-only queries get topical expansion. "Отложи Космос" and "Посмотрел
  // Космос" must still identify an actual title, never a loosely related story.
  const topicPhrase =
    n
      .match(/(?:^|\s)(?:про|о|об)\s+(.+)/u)?.[1]
      .split(
        /\s+(?:до|без|котор\S*|из моего|из моих|не сериал\S*|не смотрел|не видел)(?:\s|$)/u,
      )[0]
      .trim() ?? "";
  const implicitSpace = n
    .split(" ")
    .find((word) => spaceWords.some((prefix) => word.startsWith(prefix)));
  const topic =
    !record && !bookmark
      ? topicPhrase ||
        (implicitSpace &&
        (!n.includes(" ") || /фильм|кино|подбери|посоветуй|рекомендуй/u.test(n))
          ? implicitSpace
          : "")
      : "";
  const recommend =
    !record &&
    !bookmark &&
    (topic.length > 0 ||
      savedOnly ||
      genres.length > 0 ||
      excludedGenres.length > 0 ||
      maxMinutes !== null ||
      /подбери|посоветуй|рекомендуй|что посмотреть|что нибудь|на вечер/iu.test(
        n,
      ));
  const dateText = ratingMatch
    ? text.slice(0, ratingMatch.index) +
      text.slice((ratingMatch.index ?? 0) + ratingMatch[0].length)
    : text;
  const pastDate =
    /вчера|позавчера|недел[юие]|месяц|\d{1,2}[./-]\d{1,2}|\d{4}-\d{2}-\d{2}|сегодня утром|завтра/iu.test(
      dateText,
    );
  let title = text
    .replace(/[«»“”"]/g, "")
    .replace(
      /^(?:я\s+)?(?:посмотрел[аи]?|оценил[аи]?|оцени|поставь|добавь|отложи|сохрани|найди|покажи)\s+/iu,
      "",
    )
    .replace(/^(?:вчера|сегодня|позавчера)\s+/iu, "")
    .replace(/^(?:фильм|сериал|мультфильм)\s+/iu, "");
  if (record || bookmark)
    title = title
      .split(/[,;]|\s+\d{1,2}(?:[.,]\d+)?\s*(?:из\s*10|\/\s*10|балл)/iu)[0]
      .replace(/\s+(?:вчера|сегодня|позавчера)\s*$/iu, "")
      .replace(/\s+в\s+(?:мой\s+)?(?:список|буду смотреть).*$/iu, "");
  const review =
    record && ratingMatch
      ? text
          .slice((ratingMatch.index ?? 0) + ratingMatch[0].length)
          .replace(/^[\s,;:.—-]+/u, "")
          .trim()
      : "";
  if (pastDate && record)
    warnings.push(
      "Прошедшую или указанную дату пока не записываю. Доступны оценка и отзыв; просмотр сегодня не подставляю.",
    );
  if (/без спойлер|без насилия|без убийств|не страшн|для дет/iu.test(text))
    warnings.push(
      "Возрастные и сюжетные ограничения не могу гарантировать: проверь описание и маркировку карточки.",
    );
  if (record && !ratingMatch)
    warnings.push(
      "Оценку не распознал. Для оценки напиши, например, «9 из 10». Текст без явной оценки автоматически в отзыв не превращаю.",
    );
  return {
    kind: record
      ? "record"
      : bookmark
        ? "bookmark"
        : recommend
          ? "recommend"
          : "search",
    title: title.replace(/[«»“”"]/g, "").trim(),
    topic,
    genres,
    excludedGenres,
    maxMinutes,
    limit: /(?:три|3)\s+(?:фильм|истори|вариант)/iu.test(n)
      ? 3
      : /(?:два|две|2)\s+(?:фильм|истори|вариант)/iu.test(n)
        ? 2
        : /(?:один|одну|1)\s+(?:фильм|истори|вариант)/iu.test(n)
          ? 1
          : /(?:пять|5)\s+(?:фильм|истори|вариант)/iu.test(n)
            ? 5
            : 3,
    featureOnly:
      /не сериал|без сериал|только фильм|полнометраж/iu.test(text) ||
      (!record && !bookmark && /(?:^|\s)фильм(?:ы|ов|а)?(?:\s|$)/u.test(n)),
    savedOnly,
    unwatched: /не смотрел|не вид[её]л|непросмотр|без просмотр/iu.test(text),
    rating,
    review: review.slice(0, 2000),
    pastDate,
    warnings,
  };
}
function distance(a: string, b: string) {
  if (a.length > 64 || b.length > 64 || Math.abs(a.length - b.length) > 2)
    return 99;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++)
      row[j] = Math.min(
        row[j - 1] + 1,
        prev[j] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    prev = row;
  }
  return prev[b.length];
}
export function matchAssistantFilms(
  plan: AssistantPlan,
  films: readonly AssistantFilm[],
  library: AssistantLibrary | null,
): AssistantMatch[] {
  if ((plan.savedOnly || plan.unwatched) && !library) return [];
  const watched = new Set(library?.watched),
    saved = new Set(library?.saved);
  const taste = new Map<string, number>();
  const byId = new Map(films.map((f) => [f.id, f]));
  if (plan.kind === "recommend" && library)
    for (const r of library.ratings) {
      if (r.value < 8) continue;
      const f = byId.get(r.movieId);
      for (const g of f?.genre.split(",") ?? []) {
        const k = g.trim();
        if (k) taste.set(k, (taste.get(k) ?? 0) + 1);
      }
    }
  const wanted = assistantNormalize(plan.title);
  return films
    .flatMap((f) => {
      const genres = f.genre.split(",").map((s) => s.trim());
      if (plan.kind === "recommend") {
        const topical = plan.topic ? topicScore(plan.topic, f) : 0;
        if (plan.topic && !topical) return [];
        if (
          (plan.savedOnly && !saved.has(f.id)) ||
          (plan.unwatched && watched.has(f.id)) ||
          (plan.featureOnly && /сериал/iu.test(f.category)) ||
          (plan.maxMinutes !== null &&
            (!f.duration ||
              f.duration > plan.maxMinutes ||
              /сериал/iu.test(f.category))) ||
          plan.genres.some((g) => !genres.includes(g)) ||
          plan.excludedGenres.some((g) => genres.includes(g))
        )
          return [];
        const liked = genres.filter((g) => taste.has(g));
        return [
          {
            film: f,
            score:
              topical * 100 +
              liked.reduce((n, g) => n + (taste.get(g) ?? 0), 0),
            reasons: [
              ...(plan.savedOnly ? ["Из твоего «Буду смотреть»"] : []),
              ...(plan.unwatched ? ["Нет твоей отметки просмотра"] : []),
              ...(plan.topic
                ? [
                    `Тема «${plan.topic}»: совпадение слов в названии или описании`,
                  ]
                : []),
              ...plan.genres,
              ...(plan.maxMinutes !== null
                ? [`${f.duration} мин · лимит ${plan.maxMinutes}`]
                : []),
              ...(liked.length
                ? [`Ты ставил 8–10 материалам жанра: ${liked.join(", ")}`]
                : ["Совпадает с указанными условиями; не прогноз оценки"]),
            ],
          },
        ];
      }
      if (wanted.length < 2) return [];
      const titles = [f.title, f.originalTitle ?? ""]
        .map(assistantNormalize)
        .filter(Boolean);
      const score = Math.max(
        ...titles.map((t) =>
          t === wanted
            ? 100
            : t.includes(wanted)
              ? 80
              : wanted
                    .split(" ")
                    .every((w) =>
                      t
                        .split(" ")
                        .some(
                          (tw) =>
                            tw === w || (w.length >= 5 && distance(w, tw) <= 1),
                        ),
                    )
                ? 60
                : distance(t, wanted) <= 2 && wanted.length >= 5
                  ? 40
                  : 0,
        ),
      );
      return score
        ? [
            {
              film: f,
              score,
              reasons: [
                score === 100
                  ? "Совпадение названия"
                  : score >= 60
                    ? "Проверь название, год и часть"
                    : "Возможно, опечатка — проверь фильм",
              ],
            },
          ]
        : [];
    })
    .sort((a, b) => b.score - a.score || a.film.id - b.film.id)
    .slice(0, plan.kind === "recommend" ? plan.limit : 3)
    .map(({ film, reasons }) => ({ film, reasons }));
}
