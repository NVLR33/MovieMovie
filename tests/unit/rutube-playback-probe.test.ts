import assert from "node:assert/strict";
import { test } from "node:test";
import {
  appendRutubeProbe,
  rutubePlaybackProbeEvent,
  rutubeProbeReport,
  type RutubeProbeEntry,
} from "../../src/lib/rutube-playback-probe";
const sender = {} as Window,
  frame = { contentWindow: sender };
const event = (
  data: unknown,
  origin = "https://rutube.ru",
  source: MessageEventSource | null = sender,
) => ({ data, origin, source });
test("manual main-player probe trusts only exact Rutube origin AND the selected iframe", () => {
  const payload = {
    type: "player:currentTime",
    data: { time: 42.123, token: "private", videoUrl: "signed-private" },
  };
  assert.deepEqual(
    rutubePlaybackProbeEvent(event(JSON.stringify(payload)), frame),
    { type: "player:currentTime", known: true, position: 42.1 },
  );
  for (const origin of [
    "http://rutube.ru",
    "https://rutube.ru.evil.test",
    "https://www.rutube.ru",
    "null",
  ])
    assert.equal(rutubePlaybackProbeEvent(event(payload, origin), frame), null);
  assert.equal(
    rutubePlaybackProbeEvent(
      event(payload, "https://rutube.ru", {} as Window),
      frame,
    ),
    null,
  );
  assert.equal(
    rutubePlaybackProbeEvent(event(payload), { contentWindow: null }),
    null,
  );
});
test("probe strips raw data, errors, private strings and unknown fields; unknown provider event names are only names", () => {
  assert.deepEqual(
    rutubePlaybackProbeEvent(
      event({
        type: "ad:started",
        data: { email: "private", token: "private" },
      }),
      frame,
    ),
    { type: "ad:started", known: false },
  );
  assert.deepEqual(
    rutubePlaybackProbeEvent(
      event({ type: "player:error", data: { message: "private" } }),
      frame,
    ),
    { type: "player:error", known: true },
  );
  for (const data of [
    null,
    4,
    [],
    {},
    "{broken",
    "x".repeat(8193),
    { type: "account:data" },
    { type: "player:<script>" },
    { type: "player:" + "x".repeat(41) },
  ])
    assert.equal(rutubePlaybackProbeEvent(event(data), frame), null);
  assert.deepEqual(
    rutubePlaybackProbeEvent(
      event({
        type: "player:changeState",
        data: { state: "secret-user-state" },
      }),
      frame,
    ),
    { type: "player:changeState", known: true },
  );
  for (const time of [-1, NaN, Infinity, "10", 2678401])
    assert.deepEqual(
      rutubePlaybackProbeEvent(
        event({ type: "player:currentTime", data: { time } }),
        frame,
      ),
      { type: "player:currentTime", known: true },
    );
  assert.deepEqual(
    rutubePlaybackProbeEvent(
      event({ type: "player:durationChange", data: { duration: 123.456 } }),
      frame,
    ),
    { type: "player:durationChange", known: true, duration: 123.5 },
  );
});
test("probe retains bounded in-memory samples and throttles rapid consecutive progress without interpreting seeks as watches", () => {
  let entries: RutubeProbeEntry[] = [];
  for (let i = 0; i < 200; i++)
    entries = appendRutubeProbe(
      entries,
      { type: "player:currentTime", known: true, position: i * 10 },
      i * 10,
    );
  assert.equal(entries.length, 2);
  entries = appendRutubeProbe(
    entries,
    { type: "player:changeState", known: true, state: "seeking" },
    2100,
  );
  entries = appendRutubeProbe(
    entries,
    { type: "player:currentTime", known: true, position: 8000 },
    2200,
  );
  assert.equal(entries.at(-1)?.position, 8000);
  for (let i = 0; i < 100; i++)
    entries = appendRutubeProbe(
      entries,
      { type: "player:ready", known: true },
      3000 + i,
    );
  assert.equal(entries.length, 80);
  assert.equal(rutubeProbeReport(entries).viewingProof, false);
});
test("report reconstructs a sanitized allowlist and never includes identity, source URL or raw data", () => {
  const entry = {
    atMs: 42,
    type: "player:currentTime",
    known: true,
    position: 2,
    raw: "secret",
    url: "secret",
    userId: "secret",
    state: "secret",
    duration: 123,
  } as unknown as RutubeProbeEntry;
  const report = rutubeProbeReport([entry]);
  assert.deepEqual(report.events, [
    { atMs: 42, type: "player:currentTime", known: true, position: 2 },
  ]);
  assert(!JSON.stringify(report).includes("secret"));
  assert.equal(rutubeProbeReport(Array(100).fill(entry)).events.length, 80);
  assert.deepEqual(
    rutubeProbeReport([{ ...entry, type: "malformed!" }]).events,
    [],
  );
});
