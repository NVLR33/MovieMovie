import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { YEARBOOK_SCENERY, yearbookMatrix } from "../../src/lib/yearbook-scene";

test("yearbook pictogram cells reconstruct real counts, including partial last cells", () => {
  for (const count of [0, 1, 3, 47, 48, 49, 98, 1000, 12345, 987654]) {
    const { unit, cells } = yearbookMatrix(count);
    assert.equal(cells.length, 48);
    assert(unit >= 1);
    assert(cells.every((fill) => fill >= 0 && fill <= 1));
    assert(
      Math.abs(cells.reduce((sum, fill) => sum + fill, 0) * unit - count) <
        0.000001,
    );
  }
  assert.equal(yearbookMatrix(49).cells[24], 0.5);
});
test("invalid pictogram inputs cannot invent completed activity", () => {
  for (const count of [NaN, Infinity, -1])
    assert(yearbookMatrix(count).cells.every((fill) => fill === 0));
});
test("original scenery is local, small WebP imagery, not remote movie art", () => {
  for (const asset of Object.values(YEARBOOK_SCENERY)) {
    assert(asset.startsWith("/yearbook/"));
    const bytes = readFileSync(`public${asset}`);
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
    assert(bytes.length < 150 * 1024);
  }
});
