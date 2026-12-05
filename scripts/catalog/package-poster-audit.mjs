// Builds a portable paste command; never accesses production, network or secrets.
import { build } from 'esbuild';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
if (args.length !== 2 || args[0] !== '--out') {
  throw new Error(
    'Usage: node scripts/catalog/package-poster-audit.mjs --out NEW-directory',
  );
}
const directory = resolve(args[1]);
const bundle = await build({
  entryPoints: ['scripts/catalog/audit-posters.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  external: ['pg', 'sharp', 'dotenv/config'],
  write: false,
  minify: true,
});
const code = Buffer.from(bundle.outputFiles[0].contents);
const hash = createHash('sha256').update(code).digest('hex');
const payload = gzipSync(code, { level: 9 }).toString('base64');
const lines = payload
  .match(/.{1,120}/g)
  .map((line) => `  '${line}'`)
  .join(',\n');
const command = `node --input-type=commonjs <<'MM_POSTER_AUDIT'
// Portable read-only audit. Payload = gzip/base64 of the accompanying CJS source.
// No downloads, package installs, database writes or changes to the running app.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const payload = [
${lines}
].join('');
const code = require('node:zlib').gunzipSync(Buffer.from(payload, 'base64'));
if (crypto.createHash('sha256').update(code).digest('hex') !== '${hash}') {
  throw new Error('Copy error: audit payload checksum mismatch. Nothing executed.');
}
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-poster-audit-'));
fs.chmodSync(temporary, 0o700);
const report = path.join(temporary, 'report');
process.argv = ['node', 'poster-audit', '--database', '--check-remote', '--concurrency', '1', '--save-source', '--console-findings', '--out', report];
new Function('require', code.toString('utf8'))(require);
MM_POSTER_AUDIT
`;
await mkdir(directory, { recursive: false, mode: 0o700 });
await writeFile(
  resolve(directory, 'timeweb-poster-audit-command.txt'),
  command,
  { flag: 'wx', mode: 0o600 },
);
await writeFile(resolve(directory, 'timeweb-poster-audit.cjs'), code, {
  flag: 'wx',
  mode: 0o600,
});
await writeFile(
  resolve(directory, 'SHA256.txt'),
  hash + '  timeweb-poster-audit.cjs\n',
  { flag: 'wx', mode: 0o600 },
);
console.log('Portable command and matching source saved to', directory);
