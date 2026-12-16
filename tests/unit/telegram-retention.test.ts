import test from "node:test";
import assert from "node:assert/strict";
import {
  retentionAffinity,
  retentionStreak,
} from "../../src/lib/telegram-retention";
import { passportStats } from "../../src/lib/cinema-passport";
const now = new Date("2030-06-15T18:00:00Z");
const watches = Array.from({ length: 14 }, (_, i) => ({
  movieId: i + 1,
  watchedAt: new Date(Date.UTC(2030, 5, 14 - i, 12)).toISOString(),
}));
test("retention streak uses the actual UTC passport, never ratings or button clicks", () => {
  assert.equal(passportStats([], watches, now.getTime()).streak, 14);
  assert.deepEqual(retentionStreak(watches, now), { days: 14, hours: 6 });
  assert.equal(
    retentionStreak(
      [...watches, { movieId: 30, watchedAt: now.toISOString() }],
      now,
    ),
    null,
  );
  assert.equal(
    retentionStreak(watches.slice(1), now),
    null,
    "Yesterday is necessary",
  );
  assert.equal(
    retentionStreak(watches.slice(0, 2), now),
    null,
    "At least three days",
  );
});
test("streak window is the last twelve UTC hours, respects midnight, future and invalid watches", () => {
  assert.equal(retentionStreak(watches, new Date("2030-06-15T11:00Z")), null);
  assert.equal(retentionStreak(watches, new Date("2030-06-16T00:00Z")), null);
  assert.deepEqual(
    retentionStreak(
      [
        ...watches,
        { movieId: 99, watchedAt: "invalid" },
        { movieId: 98, watchedAt: "2031-01-01" },
      ],
      now,
    ),
    { days: 14, hours: 6 },
  );
  assert.equal(
    retentionStreak(
      [
        { movieId: 1, watchedAt: "2030-06-12" },
        { movieId: 1, watchedAt: "2030-06-13" },
        { movieId: 1, watchedAt: "2030-06-14" },
      ],
      now,
    ),
    null,
    "Latest per material matches existing passport semantics",
  );
});
test("social affinity requires ten real common scores, states a score agreement not certainty", () => {
  assert.equal(retentionAffinity(9, 0), null);
  assert.equal(retentionAffinity(10, 0.5), 95);
  assert.equal(retentionAffinity(10, 0), 100);
  assert.equal(retentionAffinity(10, 2), null);
  for (const bad of [NaN, Infinity, -1, 10])
    assert.equal(retentionAffinity(10, bad), null);
  assert.equal(retentionAffinity(10.5, 0), null);
});
