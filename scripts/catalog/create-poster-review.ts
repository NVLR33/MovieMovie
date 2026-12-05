import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { posterReviewHtml } from "../../src/lib/poster-review";

async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 4 || args[0] !== "--input" || args[2] !== "--out") {
    throw new Error(
      "Usage: npm run review:posters -- --input candidates.json --out reports/review.html",
    );
  }
  const source = JSON.parse(await readFile(resolve(args[1]), "utf8"));
  const html = posterReviewHtml(source.candidates);
  const output = resolve(args[3]);
  if (!output.endsWith(".html")) throw new Error("Expected HTML output");
  await mkdir(dirname(output), { recursive: true, mode: 0o700 });
  await writeFile(output, html, { flag: "wx", mode: 0o600 });
  console.log(
    "Created local review page. No network requests or database changes.",
  );
}
main().catch(() => {
  console.error(
    "Review page not created. Check --input candidates.json --out NEW.html and candidate format. Existing files are never overwritten.",
  );
  process.exitCode = 1;
});
