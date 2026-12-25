import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMovieSessionStore } from '../../src/lib/movie-session-store';
import { blank } from '../../src/components/app/empty-data';
import type { Data } from '../../src/components/app/app-types';
import { applyPendingCollectionUpdates } from '../../src/lib/optimistic-collections';

test('each provider instance isolates account data, feedback and pending guards (no module singleton)', () => {
  const first = createMovieSessionStore(),
    second = createMovieSessionStore();
  first.setData((current) => ({ ...current, bookmarks: [{ movieId: 2 }] }));
  first.collectionFeedback.begin('1:bookmark:2');
  first.pendingActions.current.add('1:bookmark:2');
  first.refreshVersion.current++;
  assert.deepEqual(second.getSnapshot().serverData.bookmarks, []);
  assert.deepEqual(second.collectionFeedback.getSnapshot(), {});
  assert.equal(second.pendingActions.current.size, 0);
  assert.equal(second.refreshVersion.current, 0);
  assert.deepEqual(blank.bookmarks, []);
});

test('route remount subscribers reuse the same pending write and immutable snapshots', () => {
  const store = createMovieSessionStore();
  const before = store.getSnapshot();
  let firstCalls = 0,
    secondCalls = 0;
  const unsubscribe = store.subscribe(() => {
    firstCalls++;
  });
  store.setOptimisticUpdates({
    first: {
      actorId: 1,
      update: { kind: 'bookmark', movieId: 2, enabled: true, watchedAt: '' },
    },
  });
  unsubscribe();
  const afterFirstRoute = store.getSnapshot();
  const unsubscribeSecond = store.subscribe(() => {
    secondCalls++;
  });
  store.setData((current) => ({ ...current, bookmarks: [{ movieId: 2 }] }));
  store.setOptimisticUpdates({});
  unsubscribeSecond();
  assert.deepEqual(before.optimisticUpdates, {});
  assert.equal(Object.keys(afterFirstRoute.optimisticUpdates).length, 1);
  assert.equal(firstCalls, 1);
  assert.equal(secondCalls, 2);
  assert.deepEqual(store.getSnapshot().serverData.bookmarks, [{ movieId: 2 }]);
});

test('account reset cannot inherit another actor’s pending overlay', () => {
  const store = createMovieSessionStore();
  store.setOptimisticUpdates({
    first: {
      actorId: 1,
      update: { kind: 'favorite', movieId: 2, enabled: true, watchedAt: '' },
    },
  });
  store.setData({ ...blank, user: { id: 1 } as Data['user'] });
  assert.deepEqual(
    applyPendingCollectionUpdates(
      store.getSnapshot().serverData,
      store.getSnapshot().optimisticUpdates,
    ).favoriteIds,
    [2],
  );
  store.setData(blank);
  assert.deepEqual(
    applyPendingCollectionUpdates(
      store.getSnapshot().serverData,
      store.getSnapshot().optimisticUpdates,
    ).favoriteIds,
    [],
  );
  store.setData({ ...blank, user: { id: 2 } as Data['user'] });
  assert.deepEqual(
    applyPendingCollectionUpdates(
      store.getSnapshot().serverData,
      store.getSnapshot().optimisticUpdates,
    ).favoriteIds,
    [],
  );
});

test('shared refresh queue observes a trailing refresh requested by a later route', async () => {
  const store = createMovieSessionStore(),
    order: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const initial = store.refreshQueue.current.run(async () => {
    order.push('old route');
    await gate;
  });
  await Promise.resolve();
  const later = store.refreshQueue.current.run(async () => {
    order.push('new route');
  });
  release();
  await Promise.all([initial, later]);
  assert.deepEqual(order, ['old route', 'new route']);
});
