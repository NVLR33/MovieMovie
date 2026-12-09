import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newCinemaSession, parseCinemaSession, sessionPosition, synchronizedSource } from '../../src/lib/shared-cinema-session';

test('cinema source accepts only canonical allowlisted synchronizable YouTube URLs', () => {
  const source = 'https://www.youtube-nocookie.com/embed/abcdefghijk';
  assert.equal(synchronizedSource('https://youtu.be/abcdefghijk?t=20'), source);
  assert.equal(synchronizedSource(source), source);
  for (const value of [null, 12, 'javascript:alert(1)', 'http://youtube.com/watch?v=abcdefghijk', 'https://youtube.com.evil.test/watch?v=abcdefghijk', 'https://user@youtube.com/watch?v=abcdefghijk', 'https://rutube.ru/video/1234/', 'https://vk.com/video1_2', '/api/rooms/choice']) assert.equal(synchronizedSource(value), null);
});
test('authoritative cinema clock projects only playing sessions, never moves backward or beyond the cap', () => {
  const session = newCinemaSession([1, 2], 10000);
  assert.equal(sessionPosition(session, 15000), 0);
  assert.equal(sessionPosition({ ...session, state: 'playing', position: 20 }, 15000), 25);
  assert.equal(sessionPosition({ ...session, state: 'playing', position: 20 }, 5000), 20);
  assert.equal(sessionPosition({ ...session, state: 'playing', position: 86399 }, 20000), 86400);
});
test('persisted cinema sessions reject corrupt queues, clocks, sources and impossible playback states', () => {
  const session = newCinemaSession([1, 2], 10000);
  assert.equal(parseCinemaSession(null), null);
  assert.deepEqual(parseCinemaSession(session), session);
  for (const value of [{}, [], { ...session, queueIds: [] }, { ...session, queueIds: [1, 1] }, { ...session, queueIds: [0] }, { ...session, index: 2 }, { ...session, index: -1 }, { ...session, revision: 0 }, { ...session, state: 'playing' }, { ...session, state: 'fake' }, { ...session, position: NaN }, { ...session, position: -1 }, { ...session, updatedAt: Infinity }, { ...session, source: 'https://evil.test' }]) assert.throws(() => parseCinemaSession(value));
});
