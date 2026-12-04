import { RequestError, databaseId } from './request-validation';
import { REPORT_KINDS, REPORT_STATUSES, type ReportStatus } from './issue-reports';

export function parseReport(body: Record<string, unknown>) {
  const kind = body.kind;
  if (typeof kind !== 'string' || !Object.hasOwn(REPORT_KINDS, kind)) throw new RequestError('Выбери тип ошибки');
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (description.length < 10 || description.length > 3000) throw new RequestError('Описание — от 10 до 3000 символов');
  // Only a pathname. Never collect query strings, tokens, fragments, full URLs or browser fingerprints.
  const pagePath = body.pagePath;
  if (typeof pagePath !== 'string' || pagePath.length > 300 || !/^\/(?:[A-Za-z0-9_/-])*$/.test(pagePath) || pagePath.includes('//')) throw new RequestError('Некорректный адрес страницы');
  const submissionId = body.submissionId;
  if (typeof submissionId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(submissionId)) throw new RequestError('Некорректный номер отправки');
  return { kind, description, pagePath, submissionId, movieId: body.movieId == null ? null : databaseId(body.movieId) };
}
export function parseReportReview(body: Record<string, unknown>) {
  if (typeof body.status !== 'string' || !Object.hasOwn(REPORT_STATUSES, body.status)) throw new RequestError('Некорректный статус');
  const note = typeof body.note === 'string' ? body.note.trim() : '';
  if (note.length > 1000 || (['resolved', 'dismissed'].includes(body.status) && note.length < 3)) throw new RequestError('Для закрытия укажи результат обработки (3–1000 символов)');
  return { id: databaseId(body.id), version: databaseId(body.version, 'версии'), status: body.status as ReportStatus, note };
}
