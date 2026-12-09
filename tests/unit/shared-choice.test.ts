import assert from 'node:assert/strict';
import { test } from 'node:test';
import { acceptedChoiceVote, mutualChoiceIds, sharedChoiceReference, sharedChoicePath, validChoiceId } from '../../src/lib/shared-choice';

test('shared choice invitations require an explicit shared route and exact same origin', () => {
  const id = 'a'.repeat(32), origin = 'https://movies.example';
  assert(validChoiceId(id));
  assert(!validChoiceId('a'.repeat(31)));
  assert(!validChoiceId('A'.repeat(32)));
  assert.equal(sharedChoiceReference(id, origin), id);
  assert.equal(sharedChoiceReference(sharedChoicePath(id), origin), id);
  assert.equal(sharedChoiceReference(`${origin}${sharedChoicePath(id)}`, origin), id);
  for (const value of [`/room/${id}`, `https://evil.example${sharedChoicePath(id)}`, `https://user@movies.example${sharedChoicePath(id)}`, '/room/abcd?shared=1', `https://movies.example.evil/room/${id}?shared=1`])
    assert.equal(sharedChoiceReference(value, origin), null);
});

test('only unanimous explicit yes qualifies; missing, false and outsider ballots never imply consent', () => {
  const votes = [
    { userId: 1, movieId: 10, accept: true }, { userId: 2, movieId: 10, accept: true },
    { userId: 1, movieId: 11, accept: true }, { userId: 2, movieId: 11, accept: false },
    { userId: 1, movieId: 12, accept: true }, { userId: 99, movieId: 12, accept: true },
  ];
  const before = JSON.stringify(votes);
  assert.deepEqual(mutualChoiceIds([10, 11, 12], [1, 2], votes), [10]);
  assert.deepEqual(mutualChoiceIds([10], [], votes), []);
  assert.deepEqual(mutualChoiceIds([], [1, 2], votes), []);
  assert.deepEqual(mutualChoiceIds([11], [1, 2], votes), []);
  assert.equal(JSON.stringify(votes), before);
});


test('watched titles need explicit per-title consent, not just a yes or a blanket truthy value', () => {
  assert.equal(acceptedChoiceVote({ accept: true, watched: false }), true);
  assert.equal(acceptedChoiceVote({ accept: true, watched: true }), false);
  assert.equal(acceptedChoiceVote({ accept: true, watched: true, rewatch: false }), false);
  assert.equal(acceptedChoiceVote({ accept: true, watched: true, rewatch: true }), true);
  assert.equal(acceptedChoiceVote({ accept: false, watched: true, rewatch: true }), false);
});

test('a late watch removes an old yes from unanimity unless that voter consented to rewatch', () => {
  const votes = [
    { userId: 1, movieId: 10, accept: true },
    { userId: 2, movieId: 10, accept: true, watched: true, rewatch: false },
    { userId: 1, movieId: 11, accept: true },
    { userId: 2, movieId: 11, accept: true, watched: true, rewatch: true },
  ];
  assert.deepEqual(mutualChoiceIds([10, 11], [1, 2], votes), [11]);
});
