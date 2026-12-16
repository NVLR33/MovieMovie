import test from "node:test";
import assert from "node:assert/strict";
import {
  assistantNormalize,
  parseAssistantQuery as parse,
  matchAssistantFilms as match,
  type AssistantFilm,
} from "../../src/lib/cinema-assistant";
const films: AssistantFilm[] = [
  {
    id: 1,
    title: "Дюна",
    genre: "Фантастика, Драма",
    category: "Фильм",
    duration: 155,
    year: 2021,
  },
  {
    id: 2,
    title: "Дюна: Часть вторая",
    genre: "Фантастика, Приключения",
    category: "Фильм",
    duration: 166,
    year: 2024,
  },
  {
    id: 3,
    title: "Прибытие",
    originalTitle: "Arrival",
    genre: "Фантастика, Драма",
    category: "Фильм",
    duration: 116,
    year: 2016,
  },
  {
    id: 4,
    title: "Сериал",
    genre: "Фантастика",
    category: "Сериал",
    duration: 45,
    year: 2020,
  },
  {
    id: 5,
    title: "Короткая комедия",
    genre: "Комедия",
    category: "Фильм",
    duration: 90,
    year: 2020,
  },
  {
    id: 6,
    title: "Без длительности",
    genre: "Фантастика",
    category: "Фильм",
    duration: 0,
    year: 2022,
  },
  {
    id: 7,
    title: "Драма",
    genre: "Драма",
    category: "Фильм",
    duration: 100,
    year: 2022,
  },
];
const library = {
  watched: [1, 3],
  saved: [2, 3, 5],
  ratings: [{ movieId: 3, value: 9 }],
};
test("explicit record becomes a proposal with the actual rating and verbatim trailing review", () => {
  const p = parse(
    "Посмотрел вчера Дюну вторую, 9 из 10, спецэффекты топ, но затянули",
  );
  assert.equal(p.kind, "record");
  assert.equal(p.rating, 9);
  assert.equal(p.review, "спецэффекты топ, но затянули");
  assert(p.pastDate);
  assert.equal(match(p, films, library)[0].film.id, 2);
  assert.equal(parse("Посмотрел Прибытие, 8,5/10, Отлично!").rating, 8.5);
  assert.equal(
    parse("Посмотрел Прибытие, 8,5/10, Отлично!").pastDate,
    false,
    "A rating fraction is not a past date",
  );
});
test("no fabricated score, review, or historical watch", () => {
  const p = parse("Посмотрел Прибытие");
  assert.equal(p.rating, null);
  assert.equal(p.review, "");
  for (const date of ["вчера", "позавчера", "12.10.2026", "завтра"])
    assert(parse(`Посмотрел ${date} Прибытие, 9 из 10`).pastDate);
  for (const score of ["0", "11", "8.3", "9.75"])
    assert.throws(() => parse(`Посмотрел Прибытие, ${score}/10`));
  for (const query of ["", "а", "а".repeat(801)])
    assert.throws(() => parse(query));
});
test("natural constraints respect own data, unknown runtime and serial totals", () => {
  const p = parse("Фантастика до двух часов, которую я не смотрел");
  assert.equal(p.maxMinutes, 120);
  assert(p.unwatched);
  assert.deepEqual(p.genres, ["Фантастика"]);
  assert.deepEqual(match(p, films, library), []);
  assert.deepEqual(
    match(p, films, null),
    [],
    "Never pretend a guest has no watches",
  );
  assert.deepEqual(
    match(p, films, { watched: [], saved: [], ratings: [] }).map(
      (m) => m.film.id,
    ),
    [3],
  );
});
test("watchlist isolation and recommendations use only explicit own high ratings", () => {
  const p = parse("Подбери три фильма из моего «Буду смотреть»");
  assert(p.savedOnly);
  assert.equal(p.limit, 3);
  assert.deepEqual(
    match(p, films, library).map((m) => m.film.id),
    [3, 2, 5],
  );
  assert(match(p, films, library)[0].reasons.some((r) => r.includes("8–10")));
  assert.deepEqual(
    match(p, films, { watched: [], saved: [5], ratings: [] }).map(
      (m) => m.film.id,
    ),
    [5],
  );
});
test("genre exclusions and feature-only are real filters, not keyword decoration", () => {
  const p = parse("Подбери фантастику без драмы, не сериал");
  assert.deepEqual(p.excludedGenres, ["Драма"]);
  assert.deepEqual(
    match(p, films, library).map((m) => m.film.id),
    [2, 6],
  );
  assert.deepEqual(parse("Мелодрама на вечер").genres, ["Мелодрама"]);
});
test("title matching supports original titles, a bounded typo and ordinal sequel names", () => {
  assert.equal(match(parse("Arrival"), films, null)[0].film.id, 3);
  assert.equal(match(parse("Прибытиее"), films, null)[0].film.id, 3);
  assert.equal(assistantNormalize("Дюна: Часть вторая"), "дюна 2");
  assert.deepEqual(
    match(parse("Произвольный неизвестный фильм"), films, null),
    [],
  );
  assert.deepEqual(match(parse("%_' OR 1=1 --"), films, null), []);
  assert.equal(parse("Отложи Прибытие").kind, "bookmark");
});

test("fractional hours are parsed before punctuation normalization", () => {
  assert.equal(parse("Подбери комедию до 1.5 часов").maxMinutes, 90);
  assert.equal(parse("Подбери комедию до 1,5 часов").maxMinutes, 90);
});

test("common title prefixes and quoted watchlist destination are not title words", () => {
  assert.equal(match(parse("Найди фильм Прибытие"), films, null)[0].film.id, 3);
  assert.equal(
    match(parse("Добавь Прибытие в «Буду смотреть»"), films, library)[0].film
      .id,
    3,
  );
});

const thematicFilms: AssistantFilm[] = [
  {
    id: 11,
    title: "Дальний путь",
    description:
      "Космический корабль отправляется в экспедицию на орбиту далёкой планеты.",
    genre: "Фантастика, Драма",
    category: "Фильм",
    duration: 110,
    year: 2024,
  },
  {
    id: 12,
    title: "Пилот",
    description: "Астронавт возвращается домой после долгой миссии.",
    genre: "Драма",
    category: "Фильм",
    duration: 95,
    year: 2023,
  },
  {
    id: 13,
    title: "Другая фантастика",
    description: "Робот живёт в небольшом земном городе.",
    genre: "Фантастика",
    category: "Фильм",
    duration: 90,
    year: 2022,
  },
  {
    id: 14,
    title: "Орбитальная станция",
    description: "Экипаж спасает станцию.",
    genre: "Фантастика",
    category: "Сериал",
    duration: 40,
    year: 2024,
  },
  {
    id: 15,
    title: "Домой",
    originalTitle: "Space Journey",
    genre: "Приключения",
    category: "Фильм",
    duration: 150,
    year: 2020,
  },
  {
    id: 16,
    title: "Друг",
    description: "Собака помогает человеку найти дорогу домой.",
    genre: "Драма",
    category: "Фильм",
    duration: 100,
    year: 2021,
  },
];
test("the screenshot query searches real descriptions, not the literal phrase or genre alone", () => {
  for (const query of [
    "фильмы о космосе",
    "Найди фильмы про космос",
    "Покажи космические фильмы",
    "Кино с космонавтами",
    "Космос",
  ]) {
    const plan = parse(query);
    assert.equal(plan.kind, "recommend", query);
    const matches = match(plan, thematicFilms, null);
    assert(
      matches.some((m) => m.film.id === 11),
      query,
    );
    if (plan.featureOnly)
      assert(
        matches.some((m) => m.film.id === 12),
        query,
      );
    assert(
      !matches.some((m) => m.film.id === 13),
      "Sci-fi alone does not establish a space theme",
    );
    if (plan.featureOnly) assert(!matches.some((m) => m.film.id === 14));
    assert(
      matches.every((m) =>
        m.reasons.some((r) => r.includes("названии или описании")),
      ),
    );
  }
});
test("topic filters combine with genre, runtime and owner-only history/watchlist", () => {
  const own = { watched: [11], saved: [11, 12], ratings: [] };
  assert.deepEqual(
    match(
      parse("Фильмы о космосе до двух часов, которые я не смотрел"),
      thematicFilms,
      own,
    ).map((m) => m.film.id),
    [12],
  );
  assert.deepEqual(
    match(
      parse("Фантастика про космос до двух часов"),
      thematicFilms,
      null,
    ).map((m) => m.film.id),
    [11],
  );
  assert.deepEqual(
    match(parse("Фильмы о космосе без драмы"), thematicFilms, null).map(
      (m) => m.film.id,
    ),
    [15],
  );
  assert.deepEqual(
    match(
      parse("Подбери из моего Буду смотреть фильмы о космосе"),
      thematicFilms,
      { watched: [], saved: [12], ratings: [] },
    ).map((m) => m.film.id),
    [12],
  );
  assert.deepEqual(
    match(parse("Фильмы о космосе, которые я не смотрел"), thematicFilms, null),
    [],
  );
});
test("other explicit topics use words in metadata, with no unrelated fallback", () => {
  assert.deepEqual(
    match(parse("Фильмы о собаках"), thematicFilms, null).map((m) => m.film.id),
    [16],
  );
  assert.deepEqual(
    match(parse("Фильмы про роботов"), thematicFilms, null).map(
      (m) => m.film.id,
    ),
    [13],
  );
  assert.deepEqual(
    match(parse("Фильмы про драконов"), thematicFilms, null),
    [],
  );
  assert.deepEqual(
    match(parse("Фильмы про космос и драконов"), thematicFilms, null),
    [],
  );
});
test("topics never broaden explicit mutations into a different film", () => {
  for (const query of [
    "Отложи Космос",
    "Посмотрел Космос, 9/10",
    "Посмотрел фильм о космосе, 9/10",
  ]) {
    const plan = parse(query);
    assert.equal(plan.topic, "");
    assert.deepEqual(match(plan, thematicFilms, library), []);
  }
  assert.equal(match(parse("Найди фильм Прибытие"), films, null)[0].film.id, 3);
});
