import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parsePosterReviewCandidates,
  posterReviewHtml,
} from "../../src/lib/poster-review";

const row = {
  id: 127,
  title: "Выход 8",
  year: 2025,
  category: "Фильм",
  currentPoster: "https://images.example.com/poster/180",
  candidatePoster: "https://images.example.com/poster/600x900",
  provenance: "Proposed size variant",
};

test("review projects metadata but never imports approval or extra fields", () => {
  assert.deepEqual(
    parsePosterReviewCandidates([
      { ...row, approved: true, identityConfirmed: true, secret: "hidden" },
    ]),
    [row],
  );
});

test("review rejects invalid IDs, duplicate IDs, missing metadata and unsafe image schemes", () => {
  for (const input of [
    null,
    {},
    [row, row],
    [{ ...row, id: -1 }],
    [{ ...row, year: "2025" }],
    [{ ...row, title: "" }],
    [{ ...row, provenance: null }],
  ]) {
    assert.throws(() => parsePosterReviewCandidates(input));
  }
  for (const url of [
    "javascript:alert(1)",
    "data:image/png;base64,abc",
    "file:///etc/passwd",
    "http://images.example.com/a",
    "https://user:pass@images.example.com/a",
    "https://127.0.0.1/a",
    "https://[::1]/a",
    "https://localhost/a",
    "https://host.internal/a",
    "https://images.example.com:444/a",
  ]) {
    assert.throws(() =>
      parsePosterReviewCandidates([{ ...row, candidatePoster: url }]),
    );
  }
});

test("review embeds untrusted titles as inert JSON without HTML or script breakout", () => {
  const title = "</script><img src=x onerror=alert(1)>\u2028&";
  const html = posterReviewHtml([{ ...row, title }]);
  assert(!html.includes(title));
  assert(!html.includes("<img src=x"));
  const json = html.match(
    /<script id="data" type="application\/json">([\s\S]*?)<\/script>/,
  )?.[1];
  assert(json);
  assert.equal(JSON.parse(json)[0].title, title);
  assert(!html.includes("innerHTML"));
  // No static image URLs: source requests require an explicit button click.
  assert(!/<img\s/i.test(html));
  assert(!/<(?:link|iframe)\s/i.test(html));
  assert(html.includes("autoApply:false"));
  assert(html.includes("databaseWrites:0"));
});
