import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CINEMA_COLLECTIBLES,
  COLLECTIBLE_RARITIES,
  collectibleProgress,
  validateCollectibleSlots,
} from "../../src/lib/cinema-collectibles";
const rows = (n: number, genre = "Фантастика", category = "Фильм") =>
  Array.from({ length: n }, (_, i) => ({ movieId: i + 1, genre, category }));
test("collection starts locked, four distinct original works and readable rarity materials", () => {
  const state = collectibleProgress([]);
  assert.equal(new Set(CINEMA_COLLECTIBLES.map((c) => c.id)).size, 4);
  assert.equal(new Set(CINEMA_COLLECTIBLES.map((c) => c.rarity)).size, 4);
  assert.equal(
    new Set(Object.values(COLLECTIBLE_RARITIES).map((r) => r.material)).size,
    4,
  );
  for (const card of CINEMA_COLLECTIBLES) {
    assert.equal(state[card.id].eligible, false);
    assert.equal(state[card.id].current, 0);
  }
});
test("counts distinct diary materials, not watch rows or fuzzy genre substrings", () => {
  const input = rows(3, "Драма, Триллер");
  assert.equal(collectibleProgress(input)["neon-pursuit"].eligible, true);
  assert.equal(
    collectibleProgress([...input.slice(0, 2), ...input.slice(0, 2)])[
      "neon-pursuit"
    ].eligible,
    false,
  );
  assert.equal(
    collectibleProgress(rows(3, "Не триллер"))["neon-pursuit"].current,
    0,
  );
  assert.equal(
    collectibleProgress(rows(5, " фАнТаСтИкА , Драма"))["orbital-relic"]
      .eligible,
    true,
  );
  assert.equal(collectibleProgress(rows(4))["orbital-relic"].eligible, false);
  assert.equal(collectibleProgress(rows(1))["first-ticket"].eligible, true);
});
test("legendary requires both unique count and category variety; progress is capped", () => {
  assert.equal(
    collectibleProgress(rows(100))["golden-projector"].eligible,
    false,
  );
  const diverse = rows(20).map((r, i) => ({
    ...r,
    category: ["Фильм", "Сериал", "Мультфильм", "Аниме-сериал", "Аниме-фильм"][
      i % 5
    ],
  }));
  assert.equal(collectibleProgress(diverse)["golden-projector"].eligible, true);
  assert.equal(
    collectibleProgress(diverse.slice(0, 19))["golden-projector"].eligible,
    false,
  );
  assert.equal(collectibleProgress(rows(100))["first-ticket"].current, 1);
});
test("header allows zero to three explicit, unique, known items in caller order", () => {
  assert.deepEqual(validateCollectibleSlots([]), []);
  assert.deepEqual(
    validateCollectibleSlots(["orbital-relic", "first-ticket"]),
    ["orbital-relic", "first-ticket"],
  );
  for (const value of [
    null,
    {},
    "first-ticket",
    ["unknown"],
    [1],
    ["first-ticket", "first-ticket"],
    CINEMA_COLLECTIBLES.map((c) => c.id),
  ])
    assert.throws(() => validateCollectibleSlots(value));
});
