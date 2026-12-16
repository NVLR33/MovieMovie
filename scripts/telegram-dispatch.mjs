import "dotenv/config";
// One bounded run for the server's scheduler; never print secrets or raw HTTP errors.
let origin;
try {
  origin = new URL(
    process.env.SITE_URL ||
      process.env.NEXT_PUBLIC_SITE_URL ||
      "https://moviemovie.ru",
  );
} catch {
  throw new Error("Set SITE_URL to the canonical HTTPS origin.");
}

if (
  origin.protocol !== "https:" ||
  origin.pathname !== "/" ||
  origin.username ||
  origin.password ||
  origin.search ||
  origin.hash
)
  throw new Error("Set SITE_URL to the canonical HTTPS origin.");
const secret = process.env.TELEGRAM_DISPATCH_SECRET;
if (!secret || secret.length < 32 || secret.length > 256)
  throw new Error("Configure the server-only TELEGRAM_DISPATCH_SECRET.");
try {
  const response = await fetch(`${origin.origin}/api/telegram/dispatch`, {
    method: "POST",
    headers: { authorization: `Bearer ${secret}` },
    signal: AbortSignal.timeout(30000),
    redirect: "error",
  });
  const result = await response.json();
  if (!response.ok) throw new Error();
  const counters = Object.fromEntries(
    ["sent", "skipped", "retried", "deferred", "queued"]
      .filter((k) => k !== "queued" || typeof result.queued === "number")
      .map((k) => [k, Number(result[k]) || 0]),
  );
  console.log(
    JSON.stringify({
      ...counters,
      retentionQueued: Number(result.retentionQueued) || 0,
      ...(["ok", "unavailable", "disabled"].includes(result.retentionStatus)
        ? { retentionStatus: result.retentionStatus }
        : {}),
      ...(["ok", "unavailable"].includes(result.dailyStatus)
        ? { dailyStatus: result.dailyStatus }
        : {}),
    }),
  );
} catch {
  console.error(
    "Telegram dispatch failed. Check deployed route, migration, scheduler secret and connectivity. Request details are intentionally not logged.",
  );
  process.exitCode = 1;
}
