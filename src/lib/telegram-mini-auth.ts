import { createHmac, createHash, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { sessionSecret } from "./auth-validation";

/** Mini App initData is NOT Login Widget data. Never trust initDataUnsafe. */
export function verifyMiniInitData(
  raw: unknown,
  token: string,
  now = Date.now() / 1000,
) {
  if (typeof raw !== "string" || !raw || raw.length > 16384 || !token)
    return null;
  try {
    const query = new URLSearchParams(raw),
      keys = [...query.keys()];
    if (new Set(keys).size !== keys.length) return null;
    const hash = query.get("hash"),
      date = query.get("auth_date");
    if (!hash || !/^[a-f0-9]{64}$/i.test(hash) || !date || !/^\d+$/.test(date))
      return null;
    const age = now - Number(date);
    if (!Number.isFinite(age) || age < -30 || age > 300) return null;
    query.delete("hash");
    const check = [...query]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${k}=${v}`)
      .join("\n");
    const key = createHmac("sha256", "WebAppData").update(token).digest();
    const expected = createHmac("sha256", key).update(check).digest();
    if (!timingSafeEqual(expected, Buffer.from(hash, "hex"))) return null;
    const user = JSON.parse(query.get("user") || "null");
    if (
      !user ||
      !Number.isSafeInteger(user.id) ||
      user.id <= 0 ||
      user.is_bot === true
    )
      return null;
    const start = query.get("start_param");
    return {
      telegramId: String(user.id),
      ...(start === "daily" ? { daily: true } : {}),
      start:
        start && /^duel_[a-f0-9-]{36}$/.test(start) ? start.slice(5) : null,
    };
  } catch {
    return null;
  }
}
const key = () => createHash("sha256").update(sessionSecret()).digest();
export async function issueMiniToken(user: {
  id: number;
  telegramId: string;
  sessionVersion: number;
}) {
  return new SignJWT({ tg: user.telegramId, sv: user.sessionVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(user.id))
    .setAudience("telegram-mini-app")
    .setIssuer("moviemovie")
    .setIssuedAt()
    .setExpirationTime("2h")
    .sign(key());
}
export async function verifyMiniToken(token: string) {
  try {
    const { payload: p } = await jwtVerify(token, key(), {
      algorithms: ["HS256"],
      audience: "telegram-mini-app",
      issuer: "moviemovie",
    });
    if (
      !p.sub ||
      !/^[1-9]\d{0,9}$/.test(p.sub) ||
      Number(p.sub) > 2147483647 ||
      typeof p.tg !== "string" ||
      !/^[1-9]\d{0,15}$/.test(p.tg) ||
      !Number.isInteger(p.sv)
    )
      return null;
    return {
      id: Number(p.sub),
      telegramId: p.tg,
      sessionVersion: Number(p.sv),
    };
  } catch {
    return null;
  }
}
