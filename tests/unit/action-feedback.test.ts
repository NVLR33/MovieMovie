import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  collectionFeedbackKey,
  createActionFeedbackStore,
} from '../../src/lib/action-feedback';

test('feedback guard synchronously excludes duplicate requests through refresh and clears old errors on retry', () => {
  const store = createActionFeedbackStore();
  assert.equal(store.begin('1:bookmark:2'), true);
  assert.equal(store.begin('1:bookmark:2'), false);
  assert.equal(store.getSnapshot()['1:bookmark:2'].pending, true);
  store.finish('1:bookmark:2', 'Проверь список');
  assert.equal(store.getSnapshot()['1:bookmark:2'].error, 'Проверь список');
  assert.equal(store.begin('1:bookmark:2'), true);
  assert.equal(store.getSnapshot()['1:bookmark:2'].error, '');
  store.finish('1:bookmark:2');
  assert.deepEqual(store.getSnapshot()['1:bookmark:2'], {
    pending: false,
    error: '',
  });
});

test('feedback identity separates actor, movie and kind, including guests', () => {
  const keys = [
    collectionFeedbackKey(null, 2, 'bookmark'),
    collectionFeedbackKey(1, 2, 'bookmark'),
    collectionFeedbackKey(2, 2, 'bookmark'),
    collectionFeedbackKey(1, 3, 'bookmark'),
    collectionFeedbackKey(1, 2, 'favorite'),
  ];
  assert.equal(new Set(keys).size, keys.length);
  const store = createActionFeedbackStore();
  for (const key of keys) assert.equal(store.begin(key), true);
  for (const key of keys) assert.equal(store.begin(key), false);
});

test('feedback snapshots are stable between writes, immutable and scoped to one shell', () => {
  const store = createActionFeedbackStore(),
    other = createActionFeedbackStore();
  const initial = store.getSnapshot();
  assert.equal(initial, store.getSnapshot());
  store.begin('1:watch:3');
  const pending = store.getSnapshot();
  store.finish('1:watch:3');
  assert.deepEqual(initial, {});
  assert.equal(pending['1:watch:3'].pending, true);
  assert.deepEqual(other.getSnapshot(), {});
});

test('unsubscribed views receive no late mutation callbacks', () => {
  const store = createActionFeedbackStore();
  let calls = 0;
  const unsubscribe = store.subscribe(() => {
    calls++;
  });
  store.begin('1:watch:3');
  unsubscribe();
  store.finish('1:watch:3', 'offline');
  assert.equal(calls, 1);
  assert.equal(store.getSnapshot()['1:watch:3'].pending, false);
});
