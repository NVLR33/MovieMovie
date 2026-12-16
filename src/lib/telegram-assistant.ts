import { timingSafeEqual } from "node:crypto";
import { noticeHref } from "./notifications";
import { oauthSiteOrigin } from "./auth-validation";

export type BotButton = {
  text: string;
  url?: string;
  callback_data?: string;
  web_app?: { url: string };
};
export type BotReply = {
  text: string;
  reply_markup?: { inline_keyboard: BotButton[][] };
};
export type AssistantUpdate = {
  id: number;
  telegramId: string;
  text: string;
  callbackId?: string;
};
export const ASSISTANT_HELP =
  "Я кинокарман moviemovie. Пришли название фильма или перешли текст с названием — покажу до пяти совпадений из каталога. В список добавляю только по кнопке.\n\n/quiz — вопрос дня с общей наградой XP\n/watchlist — первые 10 отложенных историй\n/random — случайная история из твоего списка\n/settings — уведомления и приватность\n/stop — приостановить уведомления\n/disconnect — отключить бота и публикацию оценок\n/help — эта подсказка\n\nВ группах: /join — участвовать в подборе, /leave — выйти, /random — фильм для компании. Инлайн: введи @имя_этого_бота и название в любом чате (если функция включена администратором).\n\nЛичные переписки и пароли не читаю. Кинопомощник: /assist и запрос обычными словами. Например: «Подбери триллер до 120 минут» или «Посмотрел Интерстеллар, 9 из 10». Оценки, просмотры сегодня и отзывы сохраняются только по отдельным кнопкам подтверждения; прошлые даты пока не записываю.";
export function secretMatches(
  received: string | null,
  expected: string | undefined,
) {
  if (!received || !expected || expected.length < 32 || received.length > 256)
    return false;
  const a = Buffer.from(received),
    b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
function tgId(value: unknown): value is number {
  return (
    Number.isSafeInteger(value) && Number(value) > 0 && Number(value) < 1e16
  );
}
/** Only private human messages, never group/channel/edited/inline identities. */
export function parseAssistantUpdate(
  value: unknown,
  now = Date.now(),
): AssistantUpdate | null {
  const update = record(value);
  if (
    !update ||
    !Number.isSafeInteger(update.update_id) ||
    Number(update.update_id) < 0
  )
    return null;
  const cb = record(update.callback_query);
  const message = record(cb?.message ?? update.message),
    from = record(cb?.from ?? message?.from);
  const chat = record(message?.chat);
  if (
    !message ||
    !from ||
    !chat ||
    from.is_bot === true ||
    !tgId(from.id) ||
    chat.type !== "private" ||
    chat.id !== from.id
  )
    return null;
  if (
    !Number.isSafeInteger(message.date) ||
    Number(message.date) > now / 1000 + 60 ||
    now / 1000 - Number(message.date) > (cb ? 30 * 86400 : 86400)
  )
    return null;
  if (cb && (typeof cb.id !== "string" || cb.id.length > 200 || !cb.id))
    return null;
  const text = cb ? cb.data : (message.text ?? message.caption);
  if (typeof text !== "string" || !text.trim() || text.length > 4096)
    return null;
  return {
    id: Number(update.update_id),
    telegramId: String(from.id),
    text: text.trim(),
    ...(cb ? { callbackId: cb.id as string } : {}),
  };
}
export function botName() {
  const name = process.env.NEXT_PUBLIC_TELEGRAM_BOT_NAME?.replace(/^@/, "");
  return name && /^[A-Za-z0-9_]{5,32}$/.test(name) ? name : null;
}
export function assistantUrl() {
  const name = botName();
  return name ? `https://t.me/${name}?start=assistant` : null;
}
export function siteLink(path: string) {
  const safe = noticeHref(path);
  return safe ? oauthSiteOrigin() + safe : null;
}
export function filmButtons(id: number): BotButton[] {
  return [
    { text: "＋ Буду смотреть", callback_data: `save:${id}` },
    { text: "О фильме", url: siteLink(`/movie/${id}`)! },
  ];
}
export function searchText(text: string) {
  return text
    .normalize("NFKC")
    .replace(/[\p{Cc}\p{Cf}]/gu, "")
    .trim()
    .slice(0, 120);
}
export function publicText(text: string, length = 3000) {
  return text
    .replace(/[\p{Cc}\p{Cf}]/gu, " ")
    .trim()
    .slice(0, length);
}
export function retryDelay(attempt: number, retryAfter?: number) {
  return Math.max(
    3,
    Math.min(3600, retryAfter ?? 5 * 2 ** Math.min(attempt, 9)),
  );
}

export function miniAppButton(): BotButton[] {
  return process.env.TELEGRAM_MINI_APP_ENABLED === "true"
    ? [
        {
          text: "Открыть приложение",
          web_app: { url: oauthSiteOrigin() + "/telegram" },
        },
      ]
    : [];
}

export function miniAppUrl() {
  const name = botName();
  return process.env.TELEGRAM_MINI_APP_ENABLED === "true" && name
    ? `https://t.me/${name}?startapp`
    : null;
}
