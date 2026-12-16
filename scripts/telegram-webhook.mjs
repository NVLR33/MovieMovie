import "dotenv/config";
// Explicit operator action only. No bot token/secret is printed, even on provider errors.
const apply = process.argv.slice(2);
if (apply.length > 1 || (apply.length && apply[0] !== "--apply"))
  throw new Error("Usage: npm run telegram:setup -- [--apply]");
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
const secret = process.env.TELEGRAM_WEBHOOK_SECRET,
  dispatch = process.env.TELEGRAM_DISPATCH_SECRET;
if (
  !secret ||
  !/^[A-Za-z0-9_-]{32,256}$/.test(secret) ||
  !dispatch ||
  dispatch.length < 32 ||
  dispatch.length > 256 ||
  dispatch === secret
)
  throw new Error(
    "Configure two DIFFERENT server-only secrets (32–256 chars); webhook secret must use A-Z/a-z/0-9/_/-.",
  );
if (
  !process.env.TELEGRAM_BOT_TOKEN ||
  !/^@?[A-Za-z0-9_]{5,32}$/.test(
    process.env.NEXT_PUBLIC_TELEGRAM_BOT_NAME || "",
  )
)
  throw new Error(
    "Configure TELEGRAM_BOT_TOKEN and NEXT_PUBLIC_TELEGRAM_BOT_NAME for the same bot.",
  );
async function call(method, body) {
  try {
    const response = await fetch(
      `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10000),
        redirect: "error",
      },
    );
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error();
  } catch {
    throw new Error(
      `Telegram ${method} failed. Check bot configuration/connectivity; provider details are intentionally not logged.`,
    );
  }
}
if (!apply.length)
  console.log(
    "Dry run: configuration valid. No network requests. Apply database migrations and deploy routes first; then run with --apply.",
  );
else {
  const menu = {
    scope: { type: "all_private_chats" },
    commands: [
      ["start", "Подключить ассистента"],
      ["help", "Возможности бота"],
      ["assist", "Кинопомощник: найти, выбрать или записать"],
      ["quiz", "Вопрос дня · общая попытка с Mini App"],
      ["watchlist", "Мой список «Буду смотреть»"],
      ["random", "Что посмотреть из списка"],
      ["settings", "Уведомления и приватность"],
      ["stop", "Приостановить уведомления"],
      ["disconnect", "Отключить уведомления и публикацию оценок"],
    ].map(([command, description]) => ({ command, description })),
  };
  await call("setMyCommands", menu);
  await call("setMyCommands", { ...menu, language_code: "ru" });
  if (process.env.TELEGRAM_SOCIAL_ENABLED === "true")
    await call("setMyCommands", {
      scope: { type: "all_group_chats" },
      commands: [
        ["join", "Участвовать в подборе: согласие на учёт вкусов"],
        ["leave", "Отозвать согласие и выйти из подбора"],
        ["random", "Фильм для участвующей компании"],
        ["members", "Количество согласившихся участников"],
        ["help", "Как работает групповой подбор"],
      ].map(([command, description]) => ({ command, description })),
    });
  await call("setWebhook", {
    url: `${origin.origin}/api/telegram/webhook`,
    secret_token: secret,
    allowed_updates: [
      "message",
      "callback_query",
      ...(process.env.TELEGRAM_SOCIAL_ENABLED === "true"
        ? ["inline_query", "my_chat_member"]
        : []),
    ],
    drop_pending_updates: false,
    max_connections: 5,
  });
  if (process.env.TELEGRAM_MINI_APP_ENABLED === "true")
    await call("setChatMenuButton", {
      menu_button: {
        type: "web_app",
        text: "Кинокарман",
        web_app: { url: `${origin.origin}/telegram` },
      },
    });
  console.log(
    "Webhook and private-chat commands configured. Ensure the protected dispatch scheduler is running.",
  );
}
