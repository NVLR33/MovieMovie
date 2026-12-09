import assert from "node:assert/strict";
import { test } from "node:test";
import { YEARBOOK_CARDS } from "../../src/lib/yearbook-artwork";
import {
  YEARBOOK_METHODS,
  yearbookDirection,
  yearbookGenreWorld,
  yearbookNoun,
} from "../../src/lib/yearbook-direction";

test("Celebration chapters have ten compositions, not one reskinned ring template", () => {
  for (const theme of ["premiere", "afterglow", "matinee"] as const) {
    const directions = YEARBOOK_CARDS.map((item) =>
      yearbookDirection(item.id, theme, "Фэнтези"),
    );
    assert.equal(new Set(directions.map((item) => item.scene)).size, 10);
    assert(new Set(directions.map((item) => item.background)).size >= 7);
    for (const scene of directions)
      for (const value of [
        scene.background,
        scene.ink,
        scene.accent,
        scene.secondary,
      ])
        assert.match(value, /^#[0-9a-f]{6}$/i);
    assert.notEqual(
      directions[1].background,
      directions[4].background,
      "Cinema and paper-ticket chapters contrast in every palette",
    );
  }
});
test("Genre illustration follows the real leading genre with an honest generic fallback", () => {
  for (const [genre, world] of [
    ["Фэнтези", "portal"],
    ["Сказка", "portal"],
    ["Научная фантастика", "cosmos"],
    ["Криминал", "noir"],
    ["Ужасы", "noir"],
    ["Драма", "curtain"],
    ["Мелодрама", "curtain"],
    ["Комедия", "sunrise"],
    ["Приключения", "sunrise"],
    ["Музыка", "cinema"],
    ["", "cinema"],
  ] as const) {
    assert.equal(yearbookGenreWorld(genre), world);
    assert.equal(
      yearbookDirection("genre", "premiere", genre).scene,
      `genre-${world}`,
    );
  }
});
test("All shared-card statistics have explicit methodology outside the artwork", () => {
  for (const { id } of YEARBOOK_CARDS) assert(YEARBOOK_METHODS[id].length > 45);
  assert.match(YEARBOOK_METHODS.watches, /не отдельные эпизоды/);
  assert.match(YEARBOOK_METHODS.time, /не таймер/);
  assert.match(YEARBOOK_METHODS.movie, /текущие личные оценки/);
  assert.match(YEARBOOK_METHODS.intro, /не обозначают статистику/);
});
test("Celebration copy handles Russian count endings, including teens and zero", () => {
  for (const [count, wanted] of [
    [0, "просмотров"],
    [1, "просмотр"],
    [2, "просмотра"],
    [4, "просмотра"],
    [5, "просмотров"],
    [11, "просмотров"],
    [12, "просмотров"],
    [21, "просмотр"],
    [23, "просмотра"],
    [111, "просмотров"],
    [114, "просмотров"],
    [122, "просмотра"],
  ] as const)
    assert.equal(
      yearbookNoun(count, "просмотр", "просмотра", "просмотров"),
      wanted,
    );
});
