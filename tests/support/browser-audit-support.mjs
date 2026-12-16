import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

/** A rendered SSR section is not proof that the authenticated snapshot has loaded. */
export async function waitForAppReady(page) {
  await page.locator('.app-shell[data-hud-busy="false"]').waitFor();
}

/** Optional request latency to exercise SSR/session races without replaying server responses. */
export async function delaySessionSnapshots(context) {
  const ms = Number(process.env.AUDIT_SESSION_DELAY_MS || 0);
  if (!Number.isFinite(ms) || ms < 0 || ms > 5000)
    throw new Error('AUDIT_SESSION_DELAY_MS must be between 0 and 5000');
  if (!ms) return;
  await context.route('**/api/data', async (route) => {
    // Delay the original browser request, not a second APIRequestContext fetch.
    // The latter can race navigation/teardown and reject with ECONNRESET.
    await delay(ms);
    await route.continue();
  });
}

/** Diagnostic files contain disposable local fixtures, never production sessions. */
export async function browserAudit(page, name) {
  const context = page.context();
  const root = resolve(
    process.env.RUNNER_TEMP || '/tmp',
    'mm-browser-artifacts',
    name,
  );
  const recent = [];
  const record = (entry) => {
    recent.push({ at: new Date().toISOString(), ...entry });
    if (recent.length > 80) recent.shift();
  };
  page.on('pageerror', (error) =>
    record({ kind: 'pageerror', message: error.message }),
  );
  page.on('requestfailed', (request) =>
    record({
      kind: 'requestfailed',
      url: request.url(),
      error: request.failure()?.errorText,
    }),
  );
  page.on('response', (response) => {
    if (response.url().includes('/api/'))
      record({
        kind: 'response',
        status: response.status(),
        url: response.url(),
      });
  });
  await context.tracing.start({ screenshots: true, snapshots: true });
  let stage = 'setup';
  return {
    stage(value) {
      stage = value;
    },
    async finish(error) {
      if (!error) {
        await context.tracing.stop();
        return;
      }
      // Never replace the original assertion with an error while gathering evidence.
      try {
        await mkdir(root, { recursive: true });
        const state = await page
          .evaluate(() => ({
            url: location.href,
            busy: document
              .querySelector('.app-shell')
              ?.getAttribute('data-hud-busy'),
            headings: [...document.querySelectorAll('h1,h2,h3')].map(
              (node) => node.textContent,
            ),
            alerts: [...document.querySelectorAll('[role="alert"]')].map(
              (node) => node.textContent,
            ),
          }))
          .catch(() => null);
        await writeFile(
          resolve(root, 'failure.json'),
          JSON.stringify(
            { stage, error: String(error.stack || error), state, recent },
            null,
            2,
          ),
        );
        await page
          .screenshot({
            path: resolve(root, 'failure.png'),
            fullPage: true,
            timeout: 10000,
          })
          .catch(() => {});
        const html = await page.content().catch(() => null);
        if (html !== null)
          await writeFile(resolve(root, 'failure.html'), html).catch(() => {});
        await context.tracing.stop({ path: resolve(root, 'trace.zip') });
        console.error(
          `Browser audit failed at "${stage}"; diagnostics: ${root}`,
        );
      } catch (diagnosticError) {
        console.error(
          'Could not collect browser diagnostics:',
          diagnosticError.message,
        );
      }
    },
  };
}
