import test from "node:test";
import assert from "node:assert/strict";
import type { Film } from "../../src/lib/data";
import { gameModes } from "../../src/lib/cinema-practice";
import {
  arcadeRules,
  buildArcadeSession,
  cinemaLetterFeedback,
  cinemaStoryClue,
  matchesCinemaGroup,
  moveCinemaTitle,
  normalizeCinemaTitle,
  parseArcadeRecords,
} from "../../src/lib/cinema-arcade";
const names = [
  "Альфа",
  "Бета",
  "Гамма",
  "Дельта",
  "Эпсилон",
  "Зета",
  "Эта",
  "Тета",
  "Йота",
  "Каппа",
  "Лямбда",
  "Омикрон",
  "Сигма",
  "Омега",
  "Новая эра",
  "Луна",
  "Пламя",
  "Маяк",
  "Волна",
  "Остров",
  "Космос",
  "Небо",
  "Земля",
  "Солнце",
];
const films = names.map(
  (name, i) =>
    ({
      id: i + 1,
      title: name,
      originalTitle: `Original ${i}`,
      description: `«${name}» — история о приключении номер ${i}. Текст уникален, но название не должно давать ответ.`,
      category: [
        "Фильм",
        "Сериал",
        "Мультфильм",
        "Аниме-фильм",
        "Мультсериал",
        "Аниме-сериал",
      ][i % 6],
      genre: ["Драма", "Комедия", "Триллер", "Фантастика"][Math.floor(i / 6)],
      year: 1980 + i,
      duration: 80 + i * 3,
      director: `Режиссёр ${i}`,
      country: `Страна ${i}`,
      poster: "/brand/moviemovie-logo.png",
      rating: 4 + i / 5,
      ratingCount: 1,
    }) as Film,
);
const rng = (seed: number) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 2 ** 32;
};
for (const mode of gameModes)
  test(`${mode.id}: bounded, distinct, deterministic real arcade puzzles`, () => {
    for (let seed = 0; seed < 10; seed++) {
      const before = JSON.stringify(films),
        session = buildArcadeSession(films, mode.id, rng(seed));
      assert(session.length > 0 && session.length <= 5);
      assert.equal(new Set(session.map((p) => p.id)).size, session.length);
      assert.deepEqual(session, buildArcadeSession(films, mode.id, rng(seed)));
      assert.equal(
        JSON.stringify(films),
        before,
        "shuffle never mutates catalogue",
      );
      assert(arcadeRules[mode.id].instruction.length > 20);
      for (const p of session) {
        assert(p.prompt && p.explanation && p.hint);
        assert(films.some((f) => f.id === p.movieId));
        if (p.kind === "quiz") {
          assert.equal(p.options!.length, mode.id === "truths" ? 3 : 4);
          assert.equal(new Set(p.options).size, p.options!.length);
          assert(p.options!.includes(p.answer));
        }
        if (p.kind === "word")
          assert(normalizeCinemaTitle(p.answer).length <= 12);
        if (p.kind === "anagram") {
          assert.equal(
            [...p.tiles!].sort().join(""),
            [...normalizeCinemaTitle(p.answer)].sort().join(""),
          );
          assert(p.tiles!.length <= 24);
        }
        if (p.kind === "timeline") {
          assert.equal(new Set(p.titles!.map((t) => t.year)).size, 4);
          const earliest = [...p.titles!].sort((a, b) => a.year - b.year)[0];
          assert.equal(p.answer, earliest.title);
          assert.notDeepEqual(
            p.titles!.map((t) => t.id),
            [...p.titles!].sort((a, b) => a.year - b.year).map((t) => t.id),
            "board needs arranging",
          );
        }
        if (p.kind === "duel") {
          assert.equal(p.titles!.length, 2);
          assert.notEqual(p.titles![0].rating, p.titles![1].rating);
          assert.equal(
            p.answer,
            [...p.titles!].sort((a, b) => b.rating - a.rating)[0].title,
          );
        }
        if (p.kind === "groups") {
          assert.equal(p.groups!.length, 2);
          const ids = p.groups!.flatMap((g) => g.ids);
          assert.equal(new Set(ids).size, ids.length);
          assert([6, 8].includes(ids.length));
          p.groups!.forEach((g, i) =>
            g.ids.forEach((id) => {
              const f = films.find((f) => f.id === id)!;
              assert(f.genre.toLowerCase().split(",").includes(g.label));
              assert(
                !f.genre
                  .toLowerCase()
                  .split(",")
                  .includes(p.groups![1 - i].label),
              );
            }),
          );
        }
      }
    }
  });
test("Six formerly four-choice modes have six distinct interactive mechanics", () => {
  const kinds = [
    "wordle",
    "hangman",
    "anagram",
    "chrono",
    "higher",
    "connections",
  ].map((mode) => buildArcadeSession(films, mode, rng(4))[0].kind);
  assert.deepEqual(kinds, [
    "word",
    "letters",
    "anagram",
    "timeline",
    "duel",
    "groups",
  ]);
});
test("Title normalisation and Wordle consume duplicate letters correctly", () => {
  assert.equal(normalizeCinemaTitle("  Ёлки-2: The End! "), "ЕЛКИ2THEEND");
  assert.deepEqual(cinemaLetterFeedback("МАЛА", "АААА"), [
    "absent",
    "exact",
    "absent",
    "exact",
  ]);
  assert.deepEqual(cinemaLetterFeedback("КИНО", "НОКИ"), [
    "present",
    "present",
    "present",
    "present",
  ]);
  assert.deepEqual(cinemaLetterFeedback("ЁЛКА", "елка"), [
    "exact",
    "exact",
    "exact",
    "exact",
  ]);
  assert.deepEqual(cinemaLetterFeedback("БАНАН", "АННАА"), [
    "present",
    "present",
    "exact",
    "exact",
    "absent",
  ]);
});
test("Descriptions redact literal titles safely, including regex metacharacters and original titles", () => {
  assert.equal(
    cinemaStoryClue({
      title: "Фильм (2)+",
      originalTitle: "The [Film]",
      description: "ФИЛЬМ (2)+ и The [Film] — одна история.",
    }),
    "эта история и эта история — одна история.",
  );
});
test("Three truth options have two real facts and exactly one explicitly false claim", () => {
  for (const p of buildArcadeSession(films, "truths", rng(6))) {
    const f = films.find((f) => f.id === p.movieId)!;
    assert.equal(p.options!.length, 3);
    assert(p.options!.includes(`Год премьеры — ${f.year}`));
    assert(p.options!.includes(`Категория — ${f.category}`));
    assert.equal(p.answer, `Хронометраж — ${f.duration + 15} мин`);
    assert(p.explanation.includes(`${f.duration} мин`));
  }
});
test("Short catalogues produce short unique sessions instead of repeated filler", () => {
  const word = buildArcadeSession([films[0]], "wordle", rng(2));
  assert.equal(word.length, 1);
  const chronology = buildArcadeSession(films.slice(0, 4), "chrono", rng(2));
  assert.equal(chronology.length, 1);
  assert.deepEqual(buildArcadeSession(films.slice(0, 3), "story"), []);
  for (const { id } of gameModes)
    assert.deepEqual(buildArcadeSession([], id), []);
  assert.deepEqual(buildArcadeSession(films, "injected"), []);
});
test("Ties and missing facts never become invented playable facts", () => {
  assert.deepEqual(
    buildArcadeSession(
      films.map((f) => ({ ...f, rating: 8 })),
      "higher",
    ),
    [],
  );
  assert.deepEqual(
    buildArcadeSession(
      films.map((f) => ({ ...f, ratingCount: 0 })),
      "higher",
    ),
    [],
  );
  assert.deepEqual(
    buildArcadeSession(
      films.map((f) => ({ ...f, year: 2000 })),
      "chrono",
    ),
    [],
  );
  assert.deepEqual(
    buildArcadeSession(
      films.map((f) => ({ ...f, year: 0 })),
      "year",
    ),
    [],
  );
  assert.deepEqual(
    buildArcadeSession(
      films.map((f) => ({ ...f, duration: 0 })),
      "duration",
    ),
    [],
  );
  assert.deepEqual(
    buildArcadeSession(
      films.map((f) => ({ ...f, genre: "Драма, Комедия" })),
      "connections",
    ),
    [],
  );
});
test("Group comparison is exact, rejects duplicates and respects token boundaries", () => {
  const groups = [
    { label: "драма", ids: [1, 2, 3] },
    { label: "комедия", ids: [4, 5, 6] },
  ];
  assert.equal(matchesCinemaGroup([3, 1, 2], groups), 0);
  assert.equal(matchesCinemaGroup([1, 1, 2], groups), -1);
  assert.equal(matchesCinemaGroup([1, 2], groups), -1);
  assert.equal(matchesCinemaGroup([1, 2, 6], groups), -1);
  const catalogue = films.map((f, i) => ({
    ...f,
    genre:
      i < 6
        ? "Драма"
        : i < 12
          ? "Мелодрама"
          : i < 18
            ? "Драма, Мелодрама"
            : "Комедия",
  }));
  for (const p of buildArcadeSession(catalogue, "connections", rng(5)))
    for (const group of p.groups!)
      for (const id of group.ids) {
        const f = catalogue.find((f) => f.id === id)!;
        assert(
          f.genre
            .toLowerCase()
            .split(",")
            .map((v) => v.trim())
            .includes(group.label),
        );
      }
});
test("Timeline move supports both directions without mutating or losing titles", () => {
  const order = [1, 2, 3, 4];
  assert.deepEqual(moveCinemaTitle(order, 3, 0), [4, 1, 2, 3]);
  assert.deepEqual(moveCinemaTitle(order, 0, 3), [2, 3, 4, 1]);
  assert.deepEqual(moveCinemaTitle(order, -1, 2), order);
  assert.deepEqual(order, [1, 2, 3, 4]);
});
test("Device records reject corrupted storage and untrusted counters", () => {
  assert.deepEqual(parseArcadeRecords("not json"), {});
  assert.deepEqual(parseArcadeRecords("null"), {});
  assert.deepEqual(
    parseArcadeRecords(
      JSON.stringify({
        wordle: { played: 2, best: 4, total: 5 },
        injected: { played: 4, best: 5, total: 5 },
        story: { played: -1, best: 6, total: 5 },
        year: { played: 1, best: 3, total: 2 },
      }),
    ),
    { wordle: { played: 2, best: 4, total: 5 } },
  );
});

test("Short titles are redacted as whole names, not as letters inside unrelated words", () => {
  assert.equal(
    cinemaStoryClue({
      title: "Я",
      originalTitle: null,
      description: "Я — история про маяк.",
    }),
    "эта история — история про маяк.",
  );
});
test("Identical story clues after title redaction never become ambiguous alternatives", () => {
  assert.deepEqual(
    buildArcadeSession(
      films.map((f) => ({
        ...f,
        description: `${f.title} — одна и та же история.`,
      })),
      "story",
      rng(7),
    ),
    [],
  );
});
test("Punctuation variants do not repeat the same normalised letter puzzle", () => {
  const session = buildArcadeSession(
    [
      { ...films[0], title: "Ёлка" },
      { ...films[1], title: "Елка!" },
      { ...films[2], title: "елка-" },
    ],
    "wordle",
    rng(2),
  );
  assert.equal(session.length, 1);
});
