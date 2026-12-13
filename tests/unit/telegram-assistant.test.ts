import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseAssistantUpdate,
  publicText,
  retryDelay,
  searchText,
  secretMatches,
  siteLink,
} from "../../src/lib/telegram-assistant";
const now = 1795392000000;
const message = {
  date: now / 1000,
  from: { id: 123 },
  chat: { id: 123, type: "private" },
  text: " Дюна ",
};
test("Telegram accepts only private human sender-bound updates; forwards do not change identity", () => {
  assert.deepEqual(parseAssistantUpdate({ update_id: 1, message }, now), {
    id: 1,
    telegramId: "123",
    text: "Дюна",
  });
  assert.equal(
    parseAssistantUpdate(
      {
        update_id: 1,
        message: { ...message, forward_origin: { sender_user: { id: 999 } } },
      },
      now,
    )?.telegramId,
    "123",
  );
  assert.equal(
    parseAssistantUpdate(
      {
        update_id: 1,
        message: { ...message, text: undefined, caption: "Дюна" },
      },
      now,
    )?.text,
    "Дюна",
  );
  for (const bad of [
    null,
    [],
    {},
    { update_id: -1, message },
    { update_id: 1, edited_message: message },
    { update_id: 1, channel_post: message },
    { update_id: 1, message: { ...message, chat: { id: 123, type: "group" } } },
    {
      update_id: 1,
      message: { ...message, chat: { id: 999, type: "private" } },
    },
    { update_id: 1, message: { ...message, from: { id: 123, is_bot: true } } },
    { update_id: 1, message: { ...message, from: { id: "123" } } },
    { update_id: 1, message: { ...message, date: now / 1000 - 86401 } },
    { update_id: 1, message: { ...message, date: now / 1000 + 61 } },
    { update_id: 1, message: { ...message, text: "x".repeat(4097) } },
  ])
    assert.equal(parseAssistantUpdate(bad, now), null);
});
test("Telegram callback identity is its sender, never the original message author; inaccessible/stale callbacks ignored", () => {
  const cb = {
    id: "callback",
    from: { id: 123 },
    data: "save:5",
    message: { ...message, from: { id: 456, is_bot: true } },
  };
  assert.deepEqual(
    parseAssistantUpdate({ update_id: 2, callback_query: cb }, now),
    { id: 2, telegramId: "123", text: "save:5", callbackId: "callback" },
  );
  for (const bad of [
    { ...cb, from: { id: 999 } },
    { ...cb, id: "" },
    { ...cb, message: undefined },
    { ...cb, message: { ...cb.message, date: 0 } },
  ])
    assert.equal(
      parseAssistantUpdate({ update_id: 2, callback_query: bad }, now),
      null,
    );
});
test("webhook/dispatch secrets are nonempty, long and compared exactly", () => {
  assert.equal(secretMatches("a".repeat(32), "a".repeat(32)), true);
  for (const [a, b] of [
    [null, undefined],
    ["", ""],
    ["short", "short"],
    ["a".repeat(32), "b".repeat(32)],
    ["é".repeat(32), "e".repeat(32)],
    ["x".repeat(257), "x".repeat(257)],
  ] as const)
    assert.equal(secretMatches(a, b), false);
});
test("delivery text is bounded and plain, search literal; links cannot leave canonical site", () => {
  assert.equal(searchText("  １００%_Дюна\u0000 "), "100%_Дюна");
  assert.equal(searchText("a".repeat(200)).length, 120);
  assert.equal(publicText("a\nb\u202ec"), "a b c");
  assert.equal(publicText("x".repeat(4000)).length, 3000);
  for (const path of [
    "//evil.test",
    "https://evil.test",
    "/unknown",
    "/movie/1\\evil",
  ])
    assert.equal(siteLink(path), null);
  assert.match(siteLink("/movie/12")!, /^https?:\/\/[^/]+\/movie\/12$/);
  assert.equal(retryDelay(1), 10);
  assert.equal(retryDelay(100), 2560);
  assert.equal(retryDelay(1, 40000), 3600);
  assert.equal(retryDelay(1, -1), 3);
});
