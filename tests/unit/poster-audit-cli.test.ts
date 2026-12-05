import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, writeFile, rm, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
const exec = promisify(execFile);

test('audit CLI saves an opt-in private source snapshot and prints only safe findings; refuses overwrite', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mm-poster-cli-'));
  try {
    const rows = [
      {
        id: 1,
        title: 'Fixture',
        year: 2025,
        category: 'Film',
        poster: 'https://example.test/a?token=PRIVATE_TEST_VALUE',
      },
    ];
    const input = join(dir, 'input.json'),
      out = join(dir, 'report');
    await writeFile(input, JSON.stringify(rows));
    const args = [
      '--import',
      'tsx',
      resolve('scripts/catalog/audit-posters.ts'),
      '--input',
      input,
      '--out',
      out,
      '--save-source',
      '--console-findings',
    ];
    const { stdout } = await exec(process.execPath, args);
    const snapshot = join(out, 'source-snapshot.json');
    assert.deepEqual(JSON.parse(await readFile(snapshot, 'utf8')), rows);
    assert.equal((await stat(snapshot)).mode & 0o777, 0o600);
    assert.equal((await stat(out)).mode & 0o777, 0o700);
    assert(!stdout.includes('PRIVATE_TEST_VALUE'));
    assert(stdout.includes('notConfirmed'));
    assert(stdout.includes('unverified'));
    assert(stdout.includes('"databaseWrites": 0'));
    const report = await readFile(join(out, 'report.json'), 'utf8');
    assert(!report.includes('PRIVATE_TEST_VALUE'));
    await assert.rejects(exec(process.execPath, args));
    assert.deepEqual(JSON.parse(await readFile(snapshot, 'utf8')), rows);
    const noSnapshot = join(dir, 'no-snapshot');
    await exec(process.execPath, [
      '--import',
      'tsx',
      resolve('scripts/catalog/audit-posters.ts'),
      '--input',
      input,
      '--out',
      noSnapshot,
    ]);
    await assert.rejects(stat(join(noSnapshot, 'source-snapshot.json')));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('portable command runs the same audit without tsx installed on the target', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mm-poster-portable-'));
  let reportDirectory: string | undefined;
  try {
    const packaged = join(dir, 'packaged');
    await exec(process.execPath, [
      'scripts/catalog/package-poster-audit.mjs',
      '--out',
      packaged,
    ]);
    const input = join(dir, 'fixture.json');
    await writeFile(
      input,
      JSON.stringify([
        {
          id: 1,
          title: 'Offline fixture',
          year: 2025,
          category: 'Film',
          poster: null,
        },
      ]),
    );
    const command = (
      await readFile(join(packaged, 'timeweb-poster-audit-command.txt'), 'utf8')
    ).replace(
      "'--database', '--check-remote',",
      `'--input', ${JSON.stringify(input)},`,
    );
    assert(!command.includes("'--database'"));
    // Run in repo cwd to resolve the already-installed pg/sharp/dotenv, like Timeweb.
    const shell = join(dir, 'run.sh');
    await writeFile(shell, command);
    const { stdout } = await exec('sh', [shell]);
    const result = JSON.parse(stdout.slice(stdout.indexOf('{')));
    reportDirectory = result.reportDirectory;
    assert.equal(result.counts.missing, 1);
    assert.equal(result.databaseWrites, 0);
    assert.equal(
      JSON.parse(
        await readFile(
          join(result.reportDirectory, 'source-snapshot.json'),
          'utf8',
        ),
      ).length,
      1,
    );
    assert.deepEqual(result.notConfirmed, [{ id: 1, status: 'missing' }]);
    // Copy damage must be rejected before the audit starts.
    await writeFile(
      shell,
      command.replace(
        /'([A-Za-z0-9+/]{120})'/,
        (_match, payload: string) =>
          `'${payload.slice(0, -1)}${payload.endsWith('A') ? 'B' : 'A'}'`,
      ),
    );
    await assert.rejects(exec('sh', [shell]));
  } finally {
    if (reportDirectory)
      await rm(resolve(reportDirectory, '..'), {
        recursive: true,
        force: true,
      });
    await rm(dir, { recursive: true, force: true });
  }
});
