import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, writeFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import {
  auditPoster,
  auditPosters,
  parsePosterRecords,
  posterSource,
  posterAuditMarkdown,
} from '../../src/lib/poster-audit';
const row = {
  id: 1,
  title: 'История',
  year: 2025,
  category: 'Фильм',
  poster: '',
};
test('poster input strictly projects catalog fields and rejects bad/duplicate identities', () => {
  assert.deepEqual(parsePosterRecords([{ ...row, email: 'not exported' }]), [
    row,
  ]);
  for (const input of [
    null,
    {},
    [{ ...row, id: 0 }],
    [row, row],
    [{ ...row, poster: 42 }],
  ])
    assert.throws(() => parsePosterRecords(input));
});
test('offline audit never fetches remote URLs; internal/credential/unsupported addresses are not requested', async () => {
  let requests = 0;
  const options = {
    publicDir: 'public',
    checkRemote: false,
    remoteReader: async () => {
      requests++;
      return Buffer.from('');
    },
  };
  assert.equal((await auditPoster(row, options)).status, 'missing');
  assert.equal(
    (
      await auditPoster(
        { ...row, poster: 'https://example.test/poster.jpg?secret=1' },
        options,
      )
    ).status,
    'unverified',
  );
  for (const poster of [
    'http://127.0.0.1/a',
    'http://[::1]/a',
    'http://169.254.169.254/a',
    'http://localhost/a',
  ])
    assert.equal(
      (await auditPoster({ ...row, poster }, options)).status,
      'blocked_url',
    );
  for (const poster of [
    'javascript:alert(1)',
    'data:image/png;base64,test',
    'https://user:password@example.test/a',
    'https://example.test:444/a',
  ])
    assert.equal(
      (await auditPoster({ ...row, poster }, options)).status,
      'invalid_url',
    );
  assert.equal(requests, 0);
});
test('local files are decoded; missing, HTML, traversal and symlink escapes fail safely', async () => {
  const root = await mkdtemp(join(tmpdir(), 'poster-audit-'));
  try {
    await writeFile(
      join(root, 'poster.png'),
      await sharp({
        create: { width: 60, height: 90, channels: 3, background: '#333' },
      })
        .png()
        .toBuffer(),
    );
    await writeFile(join(root, 'wrong.jpg'), '<html>not a poster</html>');
    const options = { publicDir: root, checkRemote: false };
    const image = await auditPoster({ ...row, poster: '/poster.png' }, options);
    assert.equal(image.status, 'verified_image');
    assert.equal(image.width, 60);
    assert.equal(
      (await auditPoster({ ...row, poster: '/wrong.jpg' }, options)).status,
      'invalid_image',
    );
    assert.equal(
      (await auditPoster({ ...row, poster: '/missing.png' }, options)).status,
      'local_missing',
    );
    assert.equal(
      (await auditPoster({ ...row, poster: '/%2e%2e/private.png' }, options))
        .status,
      'blocked_url',
    );
    await symlink(join(process.cwd(), 'package.json'), join(root, 'escape'));
    assert.equal(
      (await auditPoster({ ...row, poster: '/escape' }, options)).status,
      'blocked_url',
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
test('remote reader reused once per address; failures remain uncertain, query values absent in reports', async () => {
  let count = 0;
  const findings = await auditPosters(
    [
      { ...row, poster: 'https://example.test/a?token=SECRET' },
      { ...row, id: 2, poster: 'https://example.test/a?token=SECRET' },
      { ...row, id: 3, poster: 'https://example.test/b' },
    ],
    {
      publicDir: 'public',
      checkRemote: true,
      remoteReader: async (url) => {
        count++;
        if (url.endsWith('/b')) throw new Error('PRIVATE SQL');
        return Buffer.from('test-reader');
      },
    },
    2,
  );
  assert.equal(count, 2);
  assert.deepEqual(
    findings.map((f) => f.id),
    [1, 2, 3],
  );
  assert.equal(findings[0].status, 'verified_image');
  assert.equal(findings[2].status, 'remote_check_failed');
  const report = posterAuditMarkdown(findings, true);
  assert.match(report, /ID: 1, 2/);
  assert(!JSON.stringify(findings).includes('SECRET'));
  assert(!report.includes('PRIVATE SQL'));
  assert.equal(
    posterSource('https://user:password@example.test/a?secret=1#token'),
    '[unsupported URL omitted]',
  );
});
test('markdown escapes catalog markup instead of injecting HTML', async () => {
  const report = posterAuditMarkdown(
    [
      {
        ...row,
        title: '<script>test</script>|x\ny',
        source: '',
        sourceHash: null,
        status: 'missing',
        note: 'Пусто',
      },
    ],
    false,
  );
  assert(!report.includes('<script>'));
  assert(report.includes('&lt;script&gt;'));
  await assert.rejects(() =>
    auditPosters([], { publicDir: 'public', checkRemote: false }, 0),
  );
});
