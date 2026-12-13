import "dotenv/config";
// Read-only operator diagnostics. Never logs provider responses/URLs/IDs/secrets.
const args = process.argv.slice(2);
if (args.length > 1 || (args.length === 1 && args[0] !== "--live"))
  throw new Error("Usage: npm run telegram:check -- [--live]");
let origin;
try {
  origin = new URL(
    process.env.SITE_URL ||
      process.env.NEXT_PUBLIC_SITE_URL ||
      "https://moviemovie.ru",
  );
  if (
    origin.protocol !== "https:" ||
    origin.pathname !== "/" ||
    origin.username ||
    origin.password ||
    origin.search ||
    origin.hash
  )
    throw new Error();
} catch {
  throw new Error("Configure canonical HTTPS SITE_URL.");
}
const bot = process.env.NEXT_PUBLIC_TELEGRAM_BOT_NAME?.replace(/^@/, "");
if (
  !bot ||
  !/^[A-Za-z0-9_]{5,32}$/.test(bot) ||
  !process.env.TELEGRAM_BOT_TOKEN
)
  throw new Error("Configure bot token and username privately.");
if (!args.length) {
  console.log(
    "Dry run: no network requests. Use --live for read-only getMe/getWebhookInfo. This cannot prove that the Timeweb scheduler runs.",
  );
} else {
  try {
    const call = async (method) => {
      const r = await fetch(
        `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`,
        {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(10000),
        },
      );
      const v = await r.json();
      if (!r.ok || v.ok !== true) throw new Error();
      return v.result;
    };
    const me = await call("getMe"),
      webhook = await call("getWebhookInfo");
    console.log(
      JSON.stringify({
        botMatches: me.username?.toLowerCase() === bot.toLowerCase(),
        canJoinGroups: me.can_join_groups === true,
        inlineEnabled: me.supports_inline_queries === true,
        webhookMatches: webhook.url === `${origin.origin}/api/telegram/webhook`,
        pendingUpdates: Number(webhook.pending_update_count) || 0,
        deliveryErrorPresent: !!webhook.last_error_date,
        socialUpdatesEnabled: ["inline_query", "my_chat_member"].every((k) =>
          webhook.allowed_updates?.includes(k),
        ),
        schedulerVerified: false,
      }),
    );
  } catch {
    console.error(
      "Telegram read-only check failed. Verify server configuration and connectivity. Provider details intentionally redacted.",
    );
    process.exitCode = 1;
  }
}
