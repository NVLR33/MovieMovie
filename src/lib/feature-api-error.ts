import { NextResponse } from 'next/server';
import { databaseErrorCode } from './auth-errors';
import { RequestError } from './request-validation';

export const FEATURE_SCHEMA_MESSAGE =
  'Раздел временно недоступен: база данных сайта ещё не обновлена. Администратору нужно применить SQL-миграции.';
const headers = { 'Cache-Control': 'private, no-store' };

/** Deployment failures must not be confused with empty data or expose SQL/PII. */
export function featureApiFailure(
  error: unknown,
  feature: 'birthdays' | 'site-premiere' | 'account-methods' | 'telegram',
  fallback = 'Не удалось обработать запрос. Попробуй позже.',
) {
  if (error instanceof RequestError)
    return NextResponse.json(
      { error: error.message },
      { status: error.status, headers },
    );
  const sqlState = databaseErrorCode(error);
  const missingSchema = ['42P01', '42703', '3F000'].includes(sqlState || '');
  const permissions = sqlState === '42501';
  // Never log raw errors: they may carry query parameters, email, notes or hashes.
  console.error('[FEATURE-API]', {
    feature,
    sqlState,
    reason: missingSchema ? 'schema' : permissions ? 'permissions' : 'request',
  });
  if (missingSchema)
    return NextResponse.json(
      { error: FEATURE_SCHEMA_MESSAGE, code: 'FEATURE_SCHEMA_NOT_READY' },
      { status: 503, headers },
    );
  if (permissions)
    return NextResponse.json(
      {
        error:
          'Раздел временно недоступен: серверу сайта не хватает прав доступа к базе данных. Администратору нужно проверить подключение и права серверной роли.',
        code: 'FEATURE_DATABASE_PERMISSIONS',
      },
      { status: 503, headers },
    );
  return NextResponse.json({ error: fallback }, { status: 500, headers });
}
