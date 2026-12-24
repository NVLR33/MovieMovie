import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import sharp from "sharp";
import { CINEMA_COLLECTIBLES } from "../../src/lib/cinema-collectibles";

test("all collectible covers have distinct, bounded low-poly artwork separate from header renders", async () => {
  assert.equal(
    new Set(CINEMA_COLLECTIBLES.map((card) => card.artwork)).size,
    10,
  );
  for (const card of CINEMA_COLLECTIBLES) {
    assert.equal(
      card.artwork,
      `/images/collectibles/${card.id}-card-low-poly.webp`,
    );
    const image = readFileSync(`public${card.artwork}`);
    assert(image.length < 150000, "keep the album lightweight");
    const metadata = await sharp(image).metadata();
    assert.equal(metadata.format, "webp");
    assert.equal(metadata.width, 800);
    assert.equal(metadata.height, 1200);
    assert.notEqual(
      card.artwork,
      `/images/collectibles/${card.id}-figurine.webp`,
    );
  }
  const face = readFileSync(
    "src/components/profile/cinema-collection.tsx",
    "utf8",
  );
  const fallback = readFileSync(
    "src/components/profile/collectible-figurine.tsx",
    "utf8",
  );
  assert(
    face.includes("src={card.artwork}"),
    "cover uses the shared artwork source",
  );
  assert(
    fallback.includes("src={collectibleById(id)!.artwork}"),
    "WebGL fallback uses the same current artwork",
  );
});
