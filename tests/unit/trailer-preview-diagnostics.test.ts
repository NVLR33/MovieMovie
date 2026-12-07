import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rutubeDiagnosticEvent, trailerDiagnosticReport, type TrailerDiagnosticEntry } from '../../src/lib/trailer-preview-diagnostics';
import { trailerSource } from '../../src/lib/trailers';

const sender = {} as Window;
const frame = { contentWindow: sender };
const event = (data: unknown, origin = 'https://rutube.ru', source: MessageEventSource | null = sender) => ({ data, origin, source });

test('diagnostics accept only the exact Rutube iframe and origin', () => {
  const data = { type: 'player:ready' };
  assert.equal(rutubeDiagnosticEvent(event(data, 'https://rutube.ru.evil.test'), frame), null);
  assert.equal(rutubeDiagnosticEvent(event(data, 'https://rutube.ru', {} as Window), frame), null);
  assert.equal(rutubeDiagnosticEvent(event(data, 'https://rutube.ru', null), frame), null);
  assert.equal(rutubeDiagnosticEvent(event(data), { contentWindow: null }), null);
  assert.deepEqual(rutubeDiagnosticEvent(event(data), frame), data);
});

test('diagnostics discard malformed, oversized and unknown messages', () => {
  for (const data of [null, [], 4, '{invalid', 'x'.repeat(8193), { type: 'account:data', token: 'secret' }, { type: 'player:changeState', data: { state: 'arbitrary sensitive string' } }])
    assert.equal(rutubeDiagnosticEvent(event(data), frame), null);
});

test('diagnostics retain playback evidence without retaining raw provider metadata', () => {
  assert.deepEqual(rutubeDiagnosticEvent(event(JSON.stringify({ type: 'player:currentTime', data: { time: 1.2345, videoUrl: 'private', account: 'private' } })), frame), { type: 'player:currentTime', time: 1.2 });
  assert.deepEqual(rutubeDiagnosticEvent(event({ type: 'player:changeState', data: { state: 'buffering', account: 'private' } }), frame), { type: 'player:changeState', state: 'buffering' });
  assert.deepEqual(rutubeDiagnosticEvent(event({ type: 'player:ready', data: { clientId: 'private' } }), frame), { type: 'player:ready' });
});

test('diagnostics validate playback timestamps', () => {
  for (const time of [undefined, '1', -1, NaN, Infinity])
    assert.equal(rutubeDiagnosticEvent(event({ type: 'player:currentTime', data: { time } }), frame), null);
});

test('provider errors retain only safe short codes, not messages/URLs', () => {
  assert.deepEqual(rutubeDiagnosticEvent(event({ type: 'player:error', data: { code: 403, text: 'secret' } }), frame), { type: 'player:error', code: '403' });
  for (const code of ['https://example.test/?token=secret', 'x'.repeat(41)])
    assert.deepEqual(rutubeDiagnosticEvent(event({ type: 'player:error', data: { code } }), frame), { type: 'player:error', code: 'unknown' });
});

test('reports are bounded and exclude signed source URLs and accidental raw event properties', () => {
  const conditions = { visible: true, desktopPointer: true, reducedMotion: false, saveData: false, autoplayPermission: null };
  const entries = Array.from({ length: 70 }, (_, atMs) => ({ atMs, scope: 'cover', type: 'player:ready', rawPayload: 'secret' })) as TrailerDiagnosticEntry[];
  const report = trailerDiagnosticReport(trailerSource('https://cdn.example.test/a.mp4?token=secret')!, conditions, entries);
  assert.deepEqual(report.source, { kind: 'video', host: 'cdn.example.test' });
  assert.equal(report.events.length, 60);
  assert.equal(report.events[0].atMs, 10);
  assert(!JSON.stringify(report).includes('secret'));
  assert.equal(trailerDiagnosticReport(null, conditions, []).source, null);
});
