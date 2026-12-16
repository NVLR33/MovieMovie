import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { resolveSiteRoute } from "../../src/lib/site-routes";
import { ASSISTANT_HELP } from "../../src/lib/telegram-assistant";

test("retired cinema assistant is absent from app navigation, home and CSS imports", () => {
  assert.equal(resolveSiteRoute("/assistant"), null);
  for (const file of [
    "src/components/app/movie-go-app.tsx",
    "src/components/home/home-page.tsx",
    "src/app/layout.tsx",
  ])
    assert.doesNotMatch(
      readFileSync(file, "utf8"),
      /CinemaAssistant|catalog\/cinema-assistant|url: '\/assistant'/,
    );
  for (const file of [
    "src/lib/cinema-assistant.ts",
    "src/lib/cinema-assistant-server.ts",
    "src/components/catalog/cinema-assistant.tsx",
  ])
    assert.equal(existsSync(file), false, file);
});
test("Telegram help no longer advertises the experimental assistant", () => {
  assert.doesNotMatch(ASSISTANT_HELP, /\/assist|Кинопомощник/);
  assert.match(ASSISTANT_HELP, /название фильма/);
  assert.match(ASSISTANT_HELP, /\/watchlist/);
});
