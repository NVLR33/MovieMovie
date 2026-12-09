import assert from "node:assert/strict";
import { test } from "node:test";
import {
  wrappedFacts,
  wrappedMinutes,
  type WrappedWatch,
} from "../../src/lib/wrapped-facts";
const watch = (
  movieId: number,
  watchedAt: string,
  extra: Partial<WrappedWatch> = {},
): WrappedWatch => ({
  movieId,
  watchedAt,
  title: `История ${movieId}`,
  poster: null,
  category: "Фильм",
  duration: 90,
  episodes: null,
  ...extra,
});
test("Wrapped derives chronological first mark and counts marks, not episodes", () => {
  const watches = [
    watch(2, "2026-06-01", { category: "Сериал", duration: 45, episodes: 10 }),
    watch(1, "2026-01-01"),
    watch(2, "2026-07-01", { category: "Сериал", duration: 45, episodes: 10 }),
  ];
  const original = structuredClone(watches),
    result = wrappedFacts(watches, [], []);
  assert.deepEqual(watches, original, "Do not mutate database rows");
  assert.equal(result.firstWatch?.id, 1);
  assert.equal(result.firstWatch?.date, "2026-01-01T00:00:00.000Z");
  assert.equal(result.standaloneMarks, 1);
  assert.equal(result.episodicMarks, 2);
  assert.deepEqual(
    result.standalonePosters?.map((item) => item.id),
    [1],
  );
  assert.deepEqual(
    result.episodicPosters?.map((item) => item.id),
    [2],
  );
  assert.deepEqual(
    result.topTime.map((item) => [item.id, item.minutes]),
    [
      [2, 900],
      [1, 90],
    ],
  );
});
test("Wrapped rating top is current own ratings intersected with watched IDs; ties deterministic", () => {
  const watches = [
    watch(8, "2026-01-01"),
    watch(3, "2026-01-01"),
    watch(3, "2026-04-01"),
  ];
  const ratings = [
    { movieId: 99, value: 10 },
    { movieId: 8, value: 9 },
    { movieId: 3, value: 9 },
  ];
  const original = structuredClone(ratings),
    result = wrappedFacts(watches, ratings, [
      { title: "Марафон", xpReward: 120 },
    ]);
  assert.equal(result.firstWatch?.id, 3);
  assert.deepEqual(
    result.topRated.map((item) => item.id),
    [3, 8],
  );
  assert.deepEqual(ratings, original);
  assert.deepEqual(result.completedChallenges, [{ title: "Марафон", xp: 120 }]);
});
test("Wrapped duration uses catalogue series totals and has no invented duration for unknown runtime", () => {
  for (const category of ["Сериал", "Мультсериал", "Аниме-сериал"])
    assert.equal(wrappedMinutes({ category, duration: 20, episodes: 12 }), 240);
  assert.equal(
    wrappedMinutes({ category: "Фильм", duration: 95, episodes: 12 }),
    95,
  );
  assert.equal(
    wrappedMinutes({ category: "Сериал", duration: 20, episodes: null }),
    20,
  );
  assert.equal(
    wrappedMinutes({ category: "Сериал", duration: 0, episodes: 12 }),
    0,
  );
});
test("Wrapped empty history has no first watch or invented top and tops stop at five", () => {
  assert.deepEqual(wrappedFacts([], [], []), {
    firstWatch: null,
    standaloneMarks: 0,
    episodicMarks: 0,
    standalonePosters: [],
    episodicPosters: [],
    topRated: [],
    topTime: [],
    completedChallenges: [],
  });
  const watches = Array.from({ length: 9 }, (_, i) =>
    watch(i + 1, "2026-01-01"),
  );
  const result = wrappedFacts(
    watches,
    watches.map((item) => ({
      movieId: item.movieId,
      value: 10 - item.movieId,
    })),
    [],
  );
  assert.deepEqual(
    result.topTime.map((item) => item.id),
    [1, 2, 3, 4, 5],
  );
  assert.equal(result.topRated.length, 5);
});
