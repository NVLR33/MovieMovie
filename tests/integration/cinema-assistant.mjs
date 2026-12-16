// Retirement guard: the old API has no database, auth or executable draft imports.
import assert from "node:assert/strict";
import Module from "node:module";
import { resolve, dirname } from "node:path";
import { build } from "esbuild";
const built = await build({
  entryPoints: ["src/app/api/cinema-assistant/route.ts"],
  bundle: true,
  write: false,
  platform: "node",
  format: "cjs",
  packages: "external",
  metafile: true,
});
assert.deepEqual(Object.keys(built.metafile.inputs), [
  "src/app/api/cinema-assistant/route.ts",
]);
const file = resolve("tests/integration/retired-assistant-fixture.cjs");
const loaded = new Module(file);
loaded.paths = Module._nodeModulePaths(dirname(file));
loaded._compile(built.outputFiles[0].text, file);
for (const body of [
  { action: "query", text: "фильмы о космосе" },
  { action: "confirm", id: "f".repeat(32), movieId: 1, value: 10 },
  null,
]) {
  const response = await loaded.exports.POST(
    new Request("http://localhost/api/cinema-assistant", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );
  assert.equal(response.status, 410);
  assert.match(response.headers.get("cache-control"), /private.*no-store/);
  assert.match((await response.json()).error, /отключён/);
}
console.log(
  "PASS retired cinema assistant: query and confirmation always return 410/no-store; no database/auth/draft execution dependencies or production writes.",
);
