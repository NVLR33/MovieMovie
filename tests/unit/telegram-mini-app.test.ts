import assert from "node:assert/strict";
import { createHmac, createHash } from "node:crypto";
import { test } from "node:test";
import { SignJWT } from "jose";
import { sessionSecret } from "../../src/lib/auth-validation";
import {
  verifyMiniInitData,
  issueMiniToken,
  verifyMiniToken,
} from "../../src/lib/telegram-mini-auth";
import {
  duelRound,
  DUEL_ROUND_MS,
  rankedQuestions,
  publicQuestion,
  quizDate,
} from "../../src/lib/telegram-quiz";
const token = "isolated-bot",
  now = 1795392000;
const sign = (patch: Record<string, string> = {}) => {
  const p = new URLSearchParams({
    auth_date: String(now),
    user: JSON.stringify({ id: 123, first_name: "Кино" }),
    signature: "signed-third-party-field",
    ...patch,
  });
  const key = createHmac("sha256", "WebAppData").update(token).digest();
  p.set(
    "hash",
    createHmac("sha256", key)
      .update(
        [...p]
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
          .map(([k, v]) => `${k}=${v}`)
          .join("\n"),
      )
      .digest("hex"),
  );
  return p.toString();
};
test("Mini App initData validates the WebAppData HMAC, including new signed fields and signed start param", () => {
  assert.deepEqual(verifyMiniInitData(sign(), token, now), {
    telegramId: "123",
    start: null,
  });
  const id = "11111111-2222-3333-4444-555555555555";
  assert.equal(
    verifyMiniInitData(sign({ start_param: `duel_${id}` }), token, now)?.start,
    id,
  );
  assert.equal(
    verifyMiniInitData(
      sign({ user: JSON.stringify({ id: 123, first_name: "A+B & C=Д" }) }),
      token,
      now,
    )?.telegramId,
    "123",
  );
  assert.equal(verifyMiniInitData(sign(), token, now + 300)?.telegramId, "123");
});
test("Mini App rejects forged/malformed, stale/future, duplicate-key and bot identities", () => {
  for (const raw of [
    null,
    {},
    "",
    sign().replace("signature=", "signature=forged"),
    sign({ auth_date: String(now - 301) }),
    sign({ auth_date: String(now + 31) }),
    sign() + "&auth_date=" + now,
    sign({ user: "null" }),
    sign({ user: JSON.stringify({ id: "123" }) }),
    sign({ user: JSON.stringify({ id: 123, is_bot: true }) }),
    sign({ user: JSON.stringify({ id: -1 }) }),
    "x".repeat(16385),
  ])
    assert.equal(verifyMiniInitData(raw, token, now), null);
  assert.equal(verifyMiniInitData(sign(), "wrong", now), null);
});
test("Mini App token has a separate audience and no website-session id field", async () => {
  const t = await issueMiniToken({
    id: 42,
    telegramId: "123",
    sessionVersion: 3,
  });
  assert.deepEqual(await verifyMiniToken(t), {
    id: 42,
    telegramId: "123",
    sessionVersion: 3,
  });
  const payload = JSON.parse(
    Buffer.from(t.split(".")[1], "base64url").toString(),
  );
  assert.equal(payload.id, undefined);
  assert.equal(payload.aud, "telegram-mini-app");
  assert.equal(payload.exp - payload.iat, 7200);
  const key = createHash("sha256").update(sessionSecret()).digest();
  for (const bad of [
    "forged",
    await new SignJWT({ id: 42, sv: 3 })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("2h")
      .sign(key),
    await new SignJWT({ tg: "123", sv: 3 })
      .setSubject("42")
      .setProtectedHeader({ alg: "HS256" })
      .setAudience("telegram-mini-app")
      .setIssuer("moviemovie")
      .setExpirationTime("1s")
      .setIssuedAt()
      .setExpirationTime(Math.floor(Date.now() / 1000) - 1)
      .sign(key),
  ])
    assert.equal(await verifyMiniToken(bad), null);
});
const films = Array.from({ length: 8 }, (_, i) => ({
  id: i + 1,
  title: `Фильм ${i}`,
  year: 1950 + i,
  director: `Режиссёр ${i}`,
  country: `Страна ${i}`,
}));
test("ranked question snapshots use distinct titles and four actual unique catalogue answers", () => {
  const qs = rankedQuestions(films, 5, () => 0.42);
  assert.equal(qs.length, 5);
  assert.equal(new Set(qs.map((q) => q.movieId)).size, 5);
  for (const q of qs) {
    assert.equal(q.options.length, 4);
    assert.equal(new Set(q.options).size, 4);
    assert(q.correct >= 0 && q.correct < 4);
    assert.deepEqual(Object.keys(publicQuestion(q)), ["prompt", "options"]);
    assert(
      q.options.every((option) =>
        films.some((f) =>
          [String(f.year), f.director, f.country].includes(option),
        ),
      ),
    );
  }
  assert.deepEqual(rankedQuestions(films.slice(0, 3), 5), []);
  assert.deepEqual(rankedQuestions([...films, films[0]], 9), []);
});
test("duel windows are server-bounded, simultaneous and close exactly at round boundaries", () => {
  assert.equal(duelRound(null, 100), -1);
  assert.equal(duelRound(100, 99), -1);
  assert.equal(duelRound(100, 100), 0);
  assert.equal(duelRound(100, 100 + DUEL_ROUND_MS - 1), 0);
  assert.equal(duelRound(100, 100 + DUEL_ROUND_MS), 1);
  assert.equal(duelRound(100, 100 + 5 * DUEL_ROUND_MS), 5);
  assert.equal(quizDate(new Date("2026-11-23T00:10:00+05:00")), "2026-11-22");
});
