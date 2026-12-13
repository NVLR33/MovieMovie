import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseSocialUpdate,
  rankCompany,
  escapeHtml,
} from "../../src/lib/telegram-social";
const now = 1795392000000;
const group = (text: string, patch = {}) => ({
  update_id: 1,
  message: {
    date: now / 1000,
    from: { id: 123 },
    chat: { id: -456, type: "supergroup" },
    text,
    ...patch,
  },
});
test("group parser only accepts explicit supported commands, addressed to this bot, from current humans", () => {
  process.env.NEXT_PUBLIC_TELEGRAM_BOT_NAME = "isolated_bot";
  assert.equal(
    parseSocialUpdate(group("/join@isolated_bot"), now)?.kind,
    "group",
  );
  assert.equal(parseSocialUpdate(group("/random"), now)?.telegramId, "123");
  for (const text of [
    "Привет, друзья",
    "/random@other_bot",
    "/join extra",
    "/start",
    "/random\nЧужой текст",
  ])
    assert.equal(parseSocialUpdate(group(text), now), null);
  for (const patch of [
    { from: { id: 1, is_bot: true } },
    { date: now / 1000 - 86401 },
    { date: now / 1000 + 61 },
    { chat: { id: 1, type: "private" } },
    { chat: { id: -1, type: "channel" } },
  ])
    assert.equal(parseSocialUpdate(group("/random", patch), now), null);
  assert.equal(
    parseSocialUpdate(
      {
        update_id: 2,
        my_chat_member: {
          date: now / 1000,
          from: { id: 123 },
          chat: { id: -456, type: "group" },
          new_chat_member: { status: "kicked" },
        },
      },
      now,
    )?.kind,
    "group",
  );
});
test("inline parser accepts only bounded query and real human; no message history is collected", () => {
  const inline = {
    update_id: 1,
    inline_query: { id: "query-123", from: { id: 123 }, query: "Интерстеллар" },
  };
  assert.equal(parseSocialUpdate(inline)?.kind, "inline");
  assert.equal(
    parseSocialUpdate({
      ...inline,
      inline_query: { ...inline.inline_query, query: "x".repeat(257) },
    }),
    null,
  );
  assert.equal(
    parseSocialUpdate({
      ...inline,
      inline_query: { ...inline.inline_query, from: { id: 123, is_bot: true } },
    }),
    null,
  );
  assert.equal(escapeHtml("<b>&\"'"), "&lt;b&gt;&amp;&quot;&#39;");
});
test("company ranking excludes the union of watched and balances people equally rather than prolific voters", () => {
  const films = [
    {
      id: 1,
      title: "Seen",
      genre: "Драма",
      year: 2000,
      poster: "",
      category: "Фильм",
    },
    {
      id: 2,
      title: "Balanced",
      genre: "Фантастика",
      year: 2000,
      poster: "",
      category: "Фильм",
    },
    {
      id: 3,
      title: "Polarising",
      genre: "Ужасы",
      year: 2000,
      poster: "",
      category: "Фильм",
    },
  ];
  const ranked = rankCompany(films, [
    { seen: [1], genres: { фантастика: 7, ужасы: 10 } },
    { seen: [], genres: { фантастика: 7, ужасы: 1 } },
  ]);
  assert.equal(ranked[0].film.id, 2);
  assert(!ranked.some((r) => r.film.id === 1));
  assert.deepEqual(rankCompany(films, [{ seen: [1, 2, 3], genres: {} }]), []);
  assert.equal(rankCompany(films, [{ seen: [], genres: {} }]).length, 3);
});
