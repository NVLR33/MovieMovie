import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  LEADERBOARD_LIMITS,
  LEADERBOARD_METRICS,
  getTopLeaders,
  getLeaderboardPodium,
  getLeaderboardSections,
  type LeaderboardMetric,
} from '../../src/lib/leaderboard';

function person(id: number) {
  return {
    id,
    minutes: id * 60,
    watches: id,
    streak: id,
    xp: id as number | null,
    ratings: id,
    gameScore: id,
  };
}
const community = Array.from({ length: 150 }, (_, index) => person(index + 1));

test('offers exactly the requested seven top sizes', () => {
  assert.deepEqual(LEADERBOARD_LIMITS, [1, 3, 5, 10, 25, 50, 100]);
});

for (const limit of LEADERBOARD_LIMITS) {
  test(`top-${limit} sorts all participants before limiting the result`, () => {
    const result = getTopLeaders(community, 'minutes', limit);
    assert.equal(result.length, limit);
    assert.equal(result[0].id, 150);
    assert.equal(result[limit - 1].id, 151 - limit);
  });
}

for (const metric of Object.keys(LEADERBOARD_METRICS) as LeaderboardMetric[]) {
  test(`${metric} uses the selected score, not the default minutes order`, () => {
    const leaders = [person(1), { ...person(2), [metric]: 10000 }, person(3)];
    assert.equal(getTopLeaders(leaders, metric, 1)[0].id, 2);
  });
}

test('ties have a deterministic order and a null XP score counts as zero', () => {
  const leaders = [
    person(3),
    { ...person(2), xp: null },
    { ...person(1), xp: 3 },
  ];
  assert.deepEqual(
    getTopLeaders(leaders, 'xp', 100).map((p) => p.id),
    [1, 3, 2],
  );
});

test('switching metric or limit does not mutate the shared application data', () => {
  const before = structuredClone(community);
  getTopLeaders(community, 'minutes', 100);
  getTopLeaders(community, 'xp', 1);
  assert.deepEqual(community, before);
});

test('small communities show only real participants, without placeholders', () => {
  assert.equal(getTopLeaders(community.slice(0, 4), 'minutes', 100).length, 4);
  assert.deepEqual(getTopLeaders([], 'minutes', 100), []);
  assert.deepEqual(getLeaderboardPodium([]), []);
});

test('top-1 podium contains only the winner with the first-place crown', () => {
  const leaders = getTopLeaders(community, 'minutes', 1);
  assert.deepEqual(getLeaderboardPodium(leaders), [
    { person: leaders[0], place: 1 },
  ]);
});

test('two-person podium preserves actual ranks and does not invent a bronze winner', () => {
  const leaders = [person(3), person(2)];
  assert.deepEqual(getLeaderboardPodium(leaders), [
    { person: leaders[1], place: 2 },
    { person: leaders[0], place: 1 },
  ]);
});

test('larger tops keep exactly the first three people on the podium in silver/gold/bronze order', () => {
  const leaders = getTopLeaders(community, 'minutes', 100);
  assert.deepEqual(
    getLeaderboardPodium(leaders).map((p) => [p.person.id, p.place]),
    [
      [149, 2],
      [150, 1],
      [148, 3],
    ],
  );
});

test('one top-100 is partitioned at the former top boundaries without duplicates or reset ranks', () => {
  const leaders = getTopLeaders(community, 'minutes', 100);
  const sections = getLeaderboardSections(leaders);
  assert.deepEqual(
    sections.map(({ limit, from, to, entries }) => [
      limit,
      from,
      to,
      entries.length,
    ]),
    [
      [1, 1, 1, 1],
      [3, 2, 3, 2],
      [5, 4, 5, 2],
      [10, 6, 10, 5],
      [25, 11, 25, 15],
      [50, 26, 50, 25],
      [100, 51, 100, 50],
    ],
  );
  const entries = sections.flatMap((section) => section.entries);
  assert.deepEqual(
    entries.map((entry) => entry.person),
    leaders,
  );
  assert.deepEqual(
    entries.map((entry) => entry.place),
    Array.from({ length: 100 }, (_, i) => i + 1),
  );
  assert.equal(new Set(entries.map((entry) => entry.person.id)).size, 100);
});

test('section boundaries handle every small or partial top and never render empty bands', () => {
  for (let size = 0; size <= 110; size++) {
    const source = community.slice(0, size);
    const before = structuredClone(source);
    const sections = getLeaderboardSections(source);
    const entries = sections.flatMap((section) => section.entries);
    assert.equal(entries.length, Math.min(size, 100));
    assert.deepEqual(
      entries.map((entry) => entry.person),
      source.slice(0, 100),
    );
    assert(sections.every((section) => section.entries.length > 0));
    for (const section of sections) {
      assert.equal(section.entries[0].place, section.from);
      assert.equal(section.entries.at(-1)?.place, section.to);
      assert(section.to <= section.limit);
    }
    assert.deepEqual(source, before);
  }
});
