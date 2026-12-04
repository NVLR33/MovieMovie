import { sql } from 'drizzle-orm';
import type { db } from '@/db';
import { RequestError } from './request-validation';
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export async function impressionsReady(tx: Transaction | typeof db) {
  const r = await tx.execute<{ ready: boolean }>(sql`select to_regclass('public.mg_rating_details') is not null and to_regclass('public.mg_movie_emotions') is not null as ready`);
  return !!r.rows[0]?.ready;
}
export class ImpressionsSchemaError extends RequestError {
  constructor() { super('Оценивание временно недоступно: администратору нужно применить миграцию movie-impressions. Прежние оценки сохранены.', 503); }
}
export async function requireImpressions(tx: Transaction | typeof db) {
  if (!await impressionsReady(tx)) throw new ImpressionsSchemaError();
}
