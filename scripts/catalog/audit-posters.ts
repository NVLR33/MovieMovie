import 'dotenv/config';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { databasePoolConfig } from '../../src/lib/database-config';
import {
  auditPosters,
  parsePosterRecords,
  posterAuditMarkdown,
} from '../../src/lib/poster-audit';

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help')) {
    console.log(
      'Read-only poster audit. Choose --input catalog.json OR --database. Optional: --check-remote --out reports/posters-TIMESTAMP --public-dir public --concurrency 1..4 --save-source --console-findings. No updates, replacements, trailers or playback checks.',
    );
    return;
  }
  const values: Record<string, string> = {};
  const flags = new Set<string>();
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (flags.has(arg) || Object.hasOwn(values, arg))
      throw new Error('Duplicate option');
    if (
      [
        '--database',
        '--check-remote',
        '--save-source',
        '--console-findings',
      ].includes(arg)
    )
      flags.add(arg);
    else if (
      ['--input', '--out', '--public-dir', '--concurrency'].includes(arg) &&
      args[i + 1] &&
      !args[i + 1].startsWith('--')
    )
      values[arg] = args[++i];
    else throw new Error('Invalid option. Run npm run audit:posters -- --help');
  }
  if (Boolean(values['--input']) === flags.has('--database'))
    throw new Error('Choose exactly one source: --input JSON or --database');
  const concurrency = Number(values['--concurrency'] || 2);
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 4)
    throw new Error('Concurrency must be 1–4');
  let source: unknown;
  if (values['--input'])
    source = JSON.parse(await readFile(resolve(values['--input']), 'utf8'));
  else {
    // Explicit source selection, no migration connection fallback or writes.
    const connection =
      process.env.AUDIT_DATABASE_URL || process.env.DATABASE_URL;
    if (!connection)
      throw new Error(
        'Set AUDIT_DATABASE_URL or DATABASE_URL on the machine running the audit. Never pass credentials on the command line.',
      );
    const pool = new Pool({ ...databasePoolConfig(connection), max: 1 });
    const client = await pool.connect();
    try {
      await client.query('BEGIN READ ONLY');
      await client.query("SET LOCAL statement_timeout='30s'");
      source = (
        await client.query(
          'SELECT id, title, year, category, poster FROM public.mg_movies ORDER BY id',
        )
      ).rows;
      await client.query('ROLLBACK');
    } finally {
      client.release();
      await pool.end();
    }
  }
  const rows = parsePosterRecords(source);
  const remote = flags.has('--check-remote');
  const directory = resolve(
    values['--out'] ||
      `reports/posters-${new Date().toISOString().replace(/[:.]/g, '-')}`,
  );
  // Never overwrite a prior audit or an arbitrary existing directory.
  await mkdir(directory, { recursive: false, mode: 0o700 }).catch(
    async (error) => {
      if (error.code !== 'ENOENT') throw error;
      const { dirname } = await import('node:path');
      await mkdir(dirname(directory), { recursive: true });
      await mkdir(directory, { mode: 0o700 });
    },
  );
  if (flags.has('--save-source')) {
    await writeFile(
      resolve(directory, 'source-snapshot.json'),
      JSON.stringify(rows, null, 2),
      { mode: 0o600, flag: 'wx' },
    );
    console.log(
      'Source snapshot saved privately. It contains full poster URLs; do not share it publicly.',
    );
  }
  console.log(
    `Starting read-only poster audit: ${rows.length} records, concurrency ${concurrency}. Please wait.`,
  );
  const findings = await auditPosters(
    rows,
    {
      publicDir: resolve(values['--public-dir'] || 'public'),
      checkRemote: remote,
      onProgress: (completed, total) => {
        if (completed % 10 === 0 || completed === total)
          console.log(`Checked ${completed} / ${total}`);
      },
    },
    concurrency,
  );
  await writeFile(
    resolve(directory, 'report.json'),
    JSON.stringify(
      {
        version: 1,
        generatedAt: new Date().toISOString(),
        source: values['--input'] ? 'json' : 'database',
        checkRemote: remote,
        readOnly: true,
        findings,
      },
      null,
      2,
    ),
    { mode: 0o600, flag: 'wx' },
  );
  await writeFile(
    resolve(directory, 'report.md'),
    posterAuditMarkdown(findings, remote),
    { mode: 0o600, flag: 'wx' },
  );
  const counts: Record<string, number> = {};
  for (const row of findings)
    counts[row.status] = (counts[row.status] || 0) + 1;
  console.log(
    JSON.stringify(
      {
        records: rows.length,
        checkRemote: remote,
        counts,
        ...(flags.has('--console-findings')
          ? {
              notConfirmed: findings
                .filter((row) => row.status !== 'verified_image')
                .map(({ id, status }) => ({ id, status })),
              sizeReview: findings
                .filter(
                  (row) =>
                    row.status === 'verified_image' &&
                    row.width &&
                    row.height &&
                    (row.width < 360 || row.height <= row.width),
                )
                .map(({ id, width, height }) => ({ id, width, height })),
            }
          : {}),
        reportDirectory: directory,
        databaseWrites: 0,
      },
      null,
      2,
    ),
  );
}
main().catch(() => {
  // Source errors may contain SQL, connection details, signed URLs or filesystem paths.
  console.error(
    'Poster audit failed. Check options (--help), source format, database read permissions, and a NEW report directory. No catalog changes were made. Raw errors are intentionally omitted.',
  );
  process.exitCode = 1;
});
