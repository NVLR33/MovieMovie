import { botName, searchText } from "./telegram-assistant";
export type SocialUpdate =
  | {
      id: number;
      telegramId: string;
      kind: "inline";
      queryId: string;
      query: string;
    }
  | {
      id: number;
      telegramId: string;
      kind: "group";
      chatId: string;
      command: string;
    };
const object = (v: unknown): Record<string, unknown> | null =>
  v !== null && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;
const human = (v: unknown) => Number.isSafeInteger(v) && Number(v) > 0;
export function parseSocialUpdate(
  value: unknown,
  now = Date.now(),
): SocialUpdate | null {
  const u = object(value);
  if (!u || !Number.isSafeInteger(u.update_id) || Number(u.update_id) < 0)
    return null;
  const inline = object(u.inline_query),
    sender = object(inline?.from);
  if (
    inline &&
    sender &&
    human(sender.id) &&
    sender.is_bot !== true &&
    typeof inline.id === "string" &&
    /^[A-Za-z0-9_-]{1,200}$/.test(inline.id) &&
    typeof inline.query === "string" &&
    inline.query.length <= 256
  )
    return {
      kind: "inline",
      id: Number(u.update_id),
      telegramId: String(sender.id),
      queryId: inline.id,
      query: searchText(inline.query),
    };
  const membership = object(u.my_chat_member),
    m = object(u.message ?? membership),
    chat = object(m?.chat),
    from = object(m?.from);
  if (
    !m ||
    !chat ||
    !from ||
    !human(from.id) ||
    from.is_bot === true ||
    !Number.isSafeInteger(chat.id) ||
    Number(chat.id) >= 0 ||
    !["group", "supergroup"].includes(String(chat.type)) ||
    !Number.isSafeInteger(m.date) ||
    Number(m.date) > now / 1000 + 60 ||
    now / 1000 - Number(m.date) > 86400
  )
    return null;
  if (membership) {
    const member = object(membership.new_chat_member);
    if (["left", "kicked"].includes(String(member?.status)))
      return {
        kind: "group",
        id: Number(u.update_id),
        telegramId: String(from.id),
        chatId: String(chat.id),
        command: "removed",
      };
    return null;
  }
  if (typeof m.text !== "string") return null;
  const match =
    /^\/(join|leave|random|members|help)(?:@([A-Za-z0-9_]{5,32}))?\s*$/i.exec(
      m.text,
    );
  if (
    !match ||
    (match[2] && match[2].toLowerCase() !== botName()?.toLowerCase())
  )
    return null;
  return {
    kind: "group",
    id: Number(u.update_id),
    telegramId: String(from.id),
    chatId: String(chat.id),
    command: match[1].toLowerCase(),
  };
}
export type CompanyFilm = {
  id: number;
  title: string;
  genre: string;
  year: number;
  poster: string;
  category: string;
};
/** Equal weight per person, then favour the least satisfied person. No guarantee of perfection. */
export function rankCompany(
  films: CompanyFilm[],
  profiles: { genres: Record<string, number>; seen: number[] }[],
) {
  const excluded = new Set(profiles.flatMap((p) => p.seen));
  return films
    .filter((f) => !excluded.has(f.id))
    .map((f) => {
      const genres = f.genre
        .split(",")
        .map((g) => g.trim().toLowerCase())
        .filter(Boolean);
      const scores = profiles.map((p) =>
        genres.length
          ? genres.reduce((s, g) => s + (p.genres[g] ?? 5), 0) / genres.length
          : 5,
      );
      const min = scores.length ? Math.min(...scores) : 5,
        mean = scores.length
          ? scores.reduce((a, b) => a + b, 0) / scores.length
          : 5;
      return { film: f, score: min * 0.65 + mean * 0.35 };
    })
    .sort((a, b) => b.score - a.score || a.film.id - b.film.id);
}
export function escapeHtml(v: string) {
  return v.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
}
