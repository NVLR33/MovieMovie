import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

// The helpers are ESM shared with the standalone Playwright scripts, not app code.
const support = () =>
  import(
    pathToFileURL(resolve('tests/support/browser-audit-support.mjs')).href
  );
async function temporary(t: TestContext) {
  const root = await mkdtemp(resolve(tmpdir(), 'mm-browser-audit-unit-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}
function env(t: TestContext, key: string, value: string) {
  const before = process.env[key];
  process.env[key] = value;
  t.after(() => {
    if (before === undefined) delete process.env[key];
    else process.env[key] = before;
  });
}

test('browser readiness waits for the hydrated idle shell, not an SSR heading', async () => {
  const { waitForAppReady } = await support();
  const calls: string[] = [];
  await waitForAppReady({
    locator: (selector: string) => {
      calls.push(selector);
      return {
        waitFor: async () => {
          calls.push('waited');
        },
      };
    },
  });
  assert.deepEqual(calls, ['.app-shell[data-hud-busy="false"]', 'waited']);
});

test('session latency is opt-in, bounded and never substitutes fixture data', async (t) => {
  const { delaySessionSnapshots } = await support();
  env(t, 'AUDIT_SESSION_DELAY_MS', '0');
  let handler: ((route: unknown) => Promise<void>) | undefined;
  const context = {
    route: async (pattern: string, callback: typeof handler) => {
      assert.equal(pattern, '**/api/data');
      handler = callback;
    },
  };
  await delaySessionSnapshots(context);
  assert.equal(handler, undefined);
  for (const invalid of ['-1', '6000', 'NaN', 'Infinity']) {
    process.env.AUDIT_SESSION_DELAY_MS = invalid;
    await assert.rejects(delaySessionSnapshots(context), /between 0 and 5000/);
  }
  process.env.AUDIT_SESSION_DELAY_MS = '1';
  await delaySessionSnapshots(context);
  const calls: string[] = [];
  await handler!({
    continue: async () => {
      calls.push('continue original browser request');
    },
  });
  assert.deepEqual(calls, ['continue original browser request']);
});

test('failed browser audit preserves stage, bounded evidence and trace despite screenshot/HTML failure', async (t) => {
  const { browserAudit } = await support();
  const root = await temporary(t);
  env(t, 'RUNNER_TEMP', root);
  t.mock.method(console, 'error', () => {});
  const listeners = new Map<string, (value: unknown) => void>();
  const traces: unknown[] = [];
  const page = {
    context: () => ({
      tracing: {
        start: async (options: unknown) => {
          traces.push(options);
        },
        stop: async (options: { path: string }) => {
          traces.push(options);
          await writeFile(options.path, 'trace fixture');
        },
      },
    }),
    on: (name: string, callback: (value: unknown) => void) =>
      listeners.set(name, callback),
    evaluate: async () => ({
      url: 'http://127.0.0.1:3000/user/1',
      busy: 'false',
      alerts: ['Retry'],
    }),
    screenshot: async () => {
      throw new Error('Screenshot unavailable');
    },
    content: async () => {
      throw new Error('Page closed');
    },
  };
  const audit = await browserAudit(page, 'unit');
  audit.stage('manual retry');
  for (let i = 0; i < 100; i++)
    listeners.get('response')!({
      url: () => `/api/profile?id=${i}`,
      status: () => 503,
    });
  await audit.finish(new Error('Original assertion'));
  const report = JSON.parse(
    await readFile(
      resolve(root, 'mm-browser-artifacts/unit/failure.json'),
      'utf8',
    ),
  );
  assert.equal(report.stage, 'manual retry');
  assert.match(report.error, /Original assertion/);
  assert.equal(report.recent.length, 80);
  assert.equal(report.recent[0].url, '/api/profile?id=20');
  assert.equal(traces.length, 2);
  assert.equal(
    await readFile(
      resolve(root, 'mm-browser-artifacts/unit/trace.zip'),
      'utf8',
    ),
    'trace fixture',
  );
});

test('successful audit discards the trace rather than writing failure artifacts', async (t) => {
  const { browserAudit } = await support();
  const root = await temporary(t);
  env(t, 'RUNNER_TEMP', root);
  const stops: unknown[] = [];
  const audit = await browserAudit(
    {
      on: () => {},
      context: () => ({
        tracing: {
          start: async () => {},
          stop: async (options: unknown) => {
            stops.push(options);
          },
        },
      }),
    },
    'success',
  );
  await audit.finish();
  assert.deepEqual(stops, [undefined]);
  await assert.rejects(
    readFile(resolve(root, 'mm-browser-artifacts/success/failure.json')),
    { code: 'ENOENT' },
  );
});

test('responsive fixture only reads existing production stylesheets', () => {
  const source = readFileSync('tests/browser/responsive-ui.mjs', 'utf8');
  const styles = [...source.matchAll(/fs\.readFileSync\('(src\/[^']+\.css)'/g)]
    .map((match) => match[1]);
  assert(styles.includes('src/components/catalog/cinema-roulette.css'));
  assert(styles.includes('src/components/movie/material-cover.css'));
  for (const path of styles)
    assert.doesNotThrow(() => readFileSync(path), `Missing fixture CSS: ${path}`);
});

// Execute the actual workflow function with a synthetic npm command. This checks
// pipefail, annotation escaping and exit propagation without contacting GitHub.
const workflow = readFileSync('.github/workflows/quality.yml', 'utf8');
const runner = workflow
  .slice(
    workflow.indexOf('          run_suite() {'),
    workflow.indexOf('          export AUDIT_DB_DEPS'),
  )
  .replace(/^ {10}/gm, '');
for (const exit of [0, 7])
  test(`CI suite runner propagates npm exit ${exit} and encodes annotation text`, async (t) => {
    const root = await temporary(t);
    await writeFile(
      resolve(root, 'npm'),
      `#!/bin/sh\nprintf 'fixture 50%%\\nassertion failed\\n'\nexit ${exit}\n`,
      { mode: 0o755 },
    );
    const result = spawnSync(
      'bash',
      ['-c', `set -euo pipefail\n${runner}\nrun_suite fixture\n`],
      {
        encoding: 'utf8',
        env: {
          ...process.env,
          RUNNER_TEMP: root,
          PATH: `${root}:${process.env.PATH}`,
        },
      },
    );
    assert.equal(result.status, exit ? 1 : 0, result.stderr);
    assert.equal(
      await readFile(resolve(root, 'audit-fixture.log'), 'utf8'),
      'fixture 50%\nassertion failed\n',
    );
    if (exit)
      assert.match(
        result.stdout,
        /::error title=Isolated browser\/HTTP suite failed::fixture failed\.%0Afixture 50%25%0Aassertion failed/,
      );
    else assert(!result.stdout.includes('::error'));
  });


test('CI production browser suites use the URL of the server they start', () => {
  const step = workflow.slice(
    workflow.indexOf('      - name: Exercise production HTTP routes'),
    workflow.indexOf('      - uses: actions/upload-artifact', workflow.indexOf('      - name: Exercise production HTTP routes')),
  );
  const base = step.match(/^          AUDIT_BASE_URL: (http:\/\/127\.0\.0\.1:\d+)$/m)?.[1];
  assert(base, 'explicit shared URL overrides standalone browser defaults');
  const port = step.match(/npm start -- --hostname 0\.0\.0\.0 --port (\d+)/)?.[1];
  assert.equal(new URL(base).port, port);
  assert(step.includes('run_suite test:pet:progression:browser'));
  assert(step.includes('run_suite test:collection:browser'));
});
