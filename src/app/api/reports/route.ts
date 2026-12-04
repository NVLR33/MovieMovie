import { NextRequest, NextResponse } from 'next/server';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { adminAudit, issueReports, movies, users } from '@/db/schema';
import { getUser } from '@/lib/auth';
import { canModerate } from '@/lib/permissions';
import { REPORT_STATUSES, type IssueReport } from '@/lib/issue-reports';
import { parseReport, parseReportReview } from '@/lib/issue-reports-validation';
import { readJsonObject, RequestError, requestFailure } from '@/lib/request-validation';
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' } });
const failure = (e: unknown) => { const r = requestFailure(e); r.headers.set('Cache-Control', 'private, no-store'); r.headers.set('Vary', 'Cookie'); return r; };
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
async function ready(tx: Transaction | typeof db) {
  const r = await tx.execute<{ ready: boolean }>(sql`select to_regclass('public.mg_issue_reports') is not null as ready`);
  if (!r.rows[0]?.ready) throw new RequestError('Приём заявок готовится к запуску. Администратору нужно применить миграцию issue-reports.', 503);
}
export async function POST(req: NextRequest) {
  try {
    const user = await getUser();
    if (!user) throw new RequestError('Войди, чтобы сообщить об ошибке', 401);
    const input = parseReport(await readJsonObject(req));
    const result = await db.transaction(async tx => {
      await ready(tx);
      // Lock the submitter: concurrent submissions cannot bypass the persistent hourly limit.
      const [current] = await tx.select().from(users).where(eq(users.id, user.id)).for('update');
      if (!current || current.isSuspended) throw new RequestError('Аккаунт недоступен', 403);
      const [existing] = await tx.select().from(issueReports).where(and(eq(issueReports.userId, user.id), eq(issueReports.submissionId, input.submissionId)));
      if (existing) {
        if (existing.kind !== input.kind || existing.description !== input.description || existing.pagePath !== input.pagePath || existing.movieId !== input.movieId) throw new RequestError('Эта отправка уже использована. Закрой форму и создай новую заявку.', 409);
        return { id: existing.id, duplicate: true };
      }
      const [count] = await tx.select({ n: sql<number>`count(*)::int` }).from(issueReports).where(and(eq(issueReports.userId, user.id), sql`${issueReports.createdAt} > now() - interval '1 hour'`));
      if (count.n >= 5) throw new RequestError('Не больше пяти заявок в час. Попробуй позже.', 429);
      let movieTitle: string | null = null;
      if (input.movieId) {
        const [movie] = await tx.select({ title: movies.title }).from(movies).where(eq(movies.id, input.movieId)).for('share');
        if (!movie) throw new RequestError('Тайтл не найден', 404);
        movieTitle = movie.title;
      }
      const [saved] = await tx.insert(issueReports).values({ ...input, userId: user.id, movieTitle }).returning({ id: issueReports.id });
      return { id: saved.id, duplicate: false };
    });
    return json({ ok: true, ...result });
  } catch (e) { return failure(e); }
}
export async function GET(req: NextRequest) {
  try {
    const user = await getUser();
    if (!user) throw new RequestError('Войди в аккаунт', 401);
    if (!canModerate(user)) throw new RequestError('Доступно только администраторам и модераторам', 403);
    const params = req.nextUrl.searchParams, status = params.get('status') || 'new', q = (params.get('q') || '').trim();
    if (status !== 'all' && !Object.hasOwn(REPORT_STATUSES, status)) throw new RequestError('Некорректный статус');
    const rawPage = params.get('page') || '1';
    if (!/^[1-9]\d{0,4}$/.test(rawPage) || q.length > 150) throw new RequestError('Некорректные параметры поиска');
    const page = Number(rawPage), limit = 20;
    await ready(db);
    const pattern = '%' + q.replace(/[\\%_]/g, '\\$&') + '%';
    const where = sql`(${status}='all' or r.status=${status}) and (${q}='' or r.description ilike ${pattern} or r.movie_title ilike ${pattern} or u.username ilike ${pattern} or r.id::text=${q})`;
    const items = await db.execute<IssueReport>(sql`
      select r.id, r.user_id as "userId", u.username as author, r.movie_id as "movieId", r.movie_title as "movieTitle",
        r.kind, r.description, r.page_path as "pagePath", r.status, r.note, v.username as reviewer, r.version,
        r.created_at as "createdAt", r.updated_at as "updatedAt"
      from mg_issue_reports r left join mg_users u on u.id=r.user_id left join mg_users v on v.id=r.reviewer_id
      where ${where} order by r.created_at asc, r.id asc limit ${limit} offset ${(page - 1) * limit}`);
    const count = await db.execute<{ n: number }>(sql`select count(*)::int n from mg_issue_reports r left join mg_users u on u.id=r.user_id where ${where}`);
    const counts = await db.execute<{ status: string; count: number }>(sql`select status,count(*)::int as count from mg_issue_reports group by status`);
    return json({ items: items.rows, total: count.rows[0].n, pages: Math.max(1, Math.ceil(count.rows[0].n / limit)), counts: Object.fromEntries(counts.rows.map(r => [r.status, r.count])) });
  } catch (e) { return failure(e); }
}
export async function PATCH(req: NextRequest) {
  try {
    const user = await getUser();
    if (!user) throw new RequestError('Войди в аккаунт', 401);
    if (!canModerate(user)) throw new RequestError('Недостаточно прав', 403);
    const input = parseReportReview(await readJsonObject(req));
    await db.transaction(async tx => {
      await ready(tx);
      const [actor] = await tx.select().from(users).where(eq(users.id, user.id)).for('update');
      if (!canModerate(actor)) throw new RequestError('Недостаточно прав', 403);
      const [before] = await tx.select().from(issueReports).where(eq(issueReports.id, input.id)).for('update');
      if (!before) throw new RequestError('Заявка не найдена', 404);
      if (before.version !== input.version) throw new RequestError('Заявку уже изменил другой участник команды. Обнови очередь перед сохранением.', 409);
      await tx.update(issueReports).set({ status: input.status, note: input.note, reviewerId: user.id, version: before.version + 1, updatedAt: new Date() }).where(eq(issueReports.id, input.id));
      await tx.insert(adminAudit).values({ actorId: user.id, actorName: actor.username, action: 'report.review', targetType: 'issue_report', targetId: input.id, summary: `Обработка заявки #${input.id}: ${REPORT_STATUSES[input.status]}`, details: { from: before.status, to: input.status, version: before.version + 1, note: input.note } });
    });
    return json({ ok: true });
  } catch (e) { return failure(e); }
}
