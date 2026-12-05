import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { parseReport, parseReportReview } from '../../src/lib/issue-reports-validation';
import { REPORT_STATUSES } from '../../src/lib/issue-reports';
const base = () => ({ kind: 'other', description: '  Подробное описание проблемы  ', pagePath: '/catalog', submissionId: randomUUID() });
test('report parser trims text and accepts title/general reports without trusting extra fields', () => {
  const value = parseReport({ ...base(), movieId: 12, status: 'resolved', userId: 999 });
  assert.equal(value.movieId, 12); assert.equal(value.description, 'Подробное описание проблемы'); assert(!('status' in value)); assert(!('userId' in value));
  assert.equal(parseReport(base()).movieId, null);
});
test('report parser rejects query strings, tokens, absolute and protocol-relative paths', () => {
  for (const pagePath of ['//evil.test', 'https://evil.test/a', '/oauth?code=secret', '/profile#private', '/x\\y', '', '/a//b', '/%2f%2fevil']) assert.throws(() => parseReport({ ...base(), pagePath }));
});
test('report parser requires useful bounded descriptions, known kinds and submission identifiers', () => {
  for (const extra of [{ description: 'tiny' }, { description: 'x'.repeat(3001) }, { kind: 'unknown' }, { kind: '__proto__' }, { submissionId: 'bad' }, { movieId: -1 }]) assert.throws(() => parseReport({ ...base(), ...extra }));
});
test('review parser requires resolution reasons and validates optimistic versions', () => {
  for (const status of Object.keys(REPORT_STATUSES)) assert.equal(parseReportReview({ id: 1, version: 1, status, note: 'Проверено' }).status, status);
  for (const extra of [{ note: '' }, { note: 'x'.repeat(1001) }, { version: 0 }, { version: 1.5 }, { status: '__proto__' }]) assert.throws(() => parseReportReview({ id: 1, version: 1, status: 'resolved', note: 'Готово', ...extra }));
  assert.equal(parseReportReview({ id: 1, version: 2, status: 'in_progress' }).note, '');
});
