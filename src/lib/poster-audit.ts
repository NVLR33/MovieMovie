import { createHash } from 'node:crypto';
import { realpath, readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import sharp from 'sharp';
import {
  readRemotePoster,
  remotePosterUrl,
  publicPosterAddress,
} from './remote-poster';
import { isIP } from 'node:net';
import { MAX_IMAGE_BYTES } from './image-storage';

export type PosterRecord = {
  id: number;
  title: string;
  year: number;
  category: string;
  poster: string | null;
};
export type PosterFinding = {
  id: number;
  title: string;
  year: number;
  category: string;
  status:
    | 'missing'
    | 'invalid_url'
    | 'blocked_url'
    | 'local_missing'
    | 'invalid_image'
    | 'verified_image'
    | 'unverified'
    | 'remote_check_failed';
  source: string;
  sourceHash: string | null;
  note: string;
  width?: number;
  height?: number;
};
export type AuditOptions = {
  publicDir: string;
  checkRemote: boolean;
  remoteReader?: (url: string) => Promise<Buffer>;
  onProgress?: (completed: number, total: number) => void;
};
export function parsePosterRecords(value: unknown): PosterRecord[] {
  if (!Array.isArray(value) || value.length > 100000)
    throw new Error('Input must be an array of at most 100000 catalog records');
  const ids = new Set<number>();
  return value.map((row) => {
    if (
      !row ||
      typeof row !== 'object' ||
      !Number.isSafeInteger(row.id) ||
      row.id < 1 ||
      ids.has(row.id) ||
      typeof row.title !== 'string' ||
      row.title.length > 1000 ||
      !Number.isInteger(row.year) ||
      typeof row.category !== 'string' ||
      row.category.length > 200 ||
      !(
        row.poster === null ||
        (typeof row.poster === 'string' && row.poster.length <= 100000)
      )
    )
      throw new Error(
        'Invalid catalog record (id/title/year/category/poster), or duplicate id',
      );
    ids.add(row.id);
    return {
      id: row.id,
      title: row.title,
      year: row.year,
      category: row.category,
      poster: row.poster,
    };
  });
}
/** Never put signed query strings, credentials, or fragments into reports. */
export function posterSource(raw: string): string {
  try {
    const url = new URL(raw, 'https://local.invalid');
    if (
      !['https:', 'http:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      raw.length > 4096
    )
      return '[unsupported URL omitted]';
    return `${url.origin === 'https://local.invalid' ? '' : url.origin}${url.pathname}${url.search ? '?[redacted]' : ''}`;
  } catch {
    return '[invalid URL omitted]';
  }
}
export async function auditPoster(
  row: PosterRecord,
  options: AuditOptions,
): Promise<PosterFinding> {
  const raw = row.poster?.trim() || '';
  const base = {
    id: row.id,
    title: row.title,
    year: row.year,
    category: row.category,
    source: raw ? posterSource(raw) : '',
    sourceHash: raw ? createHash('sha256').update(raw).digest('hex') : null,
  };
  const result = (
    status: PosterFinding['status'],
    note: string,
    extra = {},
  ): PosterFinding => ({ ...base, status, note, ...extra });
  if (!raw) return result('missing', 'Обложка не указана.');
  if (/[\u0000-\u0020\\]/.test(raw) || raw.length > 4096)
    return result(
      'invalid_url',
      'Неподдерживаемый адрес; исходное значение не включено в отчёт.',
    );
  if (raw.startsWith('/') && !raw.startsWith('//')) {
    let file: string;
    try {
      const decoded = decodeURIComponent(raw.split(/[?#]/)[0]);
      if (
        decoded.includes('\\') ||
        decoded.split('/').some((part) => part === '..' || part === '.')
      )
        return result('blocked_url', 'Переходы между каталогами запрещены.');
      const url = new URL(raw, 'https://local.invalid');
      const path = decodeURIComponent(url.pathname);
      const root = await realpath(options.publicDir);
      file = await realpath(resolve(root, '.' + path));
      if (!file.startsWith(root + sep))
        return result(
          'blocked_url',
          'Путь выходит за public, включая символические ссылки.',
        );
    } catch {
      return result(
        'local_missing',
        'Файл не найден в public на машине проверки. Динамический маршрут или другой сервер требуют ручной проверки.',
      );
    }
    try {
      const { stat } = await import('node:fs/promises');
      const info = await stat(file);
      if (!info.isFile() || info.size > MAX_IMAGE_BYTES)
        return result(
          'invalid_image',
          'Не обычный файл или превышен лимит 4 МиБ.',
        );
      const metadata = await sharp(await readFile(file), {
        limitInputPixels: 20000000,
        animated: false,
      }).metadata();
      if (!['jpeg', 'png', 'webp', 'avif'].includes(metadata.format || ''))
        return result(
          'invalid_image',
          'Формат вне поддерживаемых JPEG/PNG/WebP/AVIF; нужна ручная проверка.',
        );
      await sharp(file, { limitInputPixels: 20000000, animated: false })
        .resize({ width: 32, height: 32, fit: 'inside' })
        .raw()
        .toBuffer();
      return result(
        'verified_image',
        'Локальное изображение декодируется. Соответствие фильму не проверено.',
        { width: metadata.width, height: metadata.height },
      );
    } catch {
      return result(
        'invalid_image',
        'Не удалось декодировать изображение в пределах лимитов.',
      );
    }
  }
  let url: URL;
  try {
    url = remotePosterUrl(raw);
  } catch {
    return result(
      'invalid_url',
      'Нужен HTTP(S) URL без учётных данных, нестандартного порта и пробелов.',
    );
  }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    (isIP(host) && !publicPosterAddress(host))
  )
    return result('blocked_url', 'Внутренний адрес не запрашивался.');
  if (!options.checkRemote)
    return result(
      'unverified',
      'Удалённая проверка выключена. Наличие URL не доказывает доступность.',
    );
  try {
    // Existing reader checks and pins public DNS at EVERY redirect, bounds bytes,
    // time, pixels and decoding; does not forward cookies or authorization.
    let dimensions: { width: number; height: number } | undefined;
    if (options.remoteReader) await options.remoteReader(raw);
    else
      await readRemotePoster(raw, 0, (value) => {
        dimensions = value;
      });
    return result(
      'verified_image',
      'С сервера проверки получено декодируемое изображение. Соответствие фильму и доступность в браузере/регионе требуют проверки.',
      dimensions,
    );
  } catch {
    return result(
      'remote_check_failed',
      'Не удалось подтвердить изображение: возможны HTTP-ошибка, HTML вместо картинки, DNS/сеть, блокировка, лимит или неподдерживаемый формат. Не удалять автоматически.',
    );
  }
}
export async function auditPosters(
  rows: PosterRecord[],
  options: AuditOptions,
  concurrency = 2,
) {
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 4)
    throw new Error('Concurrency must be 1–4');
  const findings: PosterFinding[] = new Array(rows.length);
  // A shared URL is fetched once, but every catalog material retains its own row.
  const checks = new Map<string, Promise<PosterFinding>>();
  let cursor = 0;
  let completed = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, rows.length) }, async () => {
      while (cursor < rows.length) {
        const index = cursor++,
          row = rows[index],
          key = row.poster?.trim() || '';
        let check = checks.get(key);
        if (!check) {
          check = auditPoster(row, options);
          checks.set(key, check);
        }
        findings[index] = {
          ...(await check),
          id: row.id,
          title: row.title,
          year: row.year,
          category: row.category,
        };
        options.onProgress?.(++completed, rows.length);
      }
    }),
  );
  return findings;
}
const cell = (text: unknown) =>
  String(text)
    .replace(/[|\r\n]/g, ' ')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
export function posterAuditMarkdown(
  findings: PosterFinding[],
  remote: boolean,
) {
  const counts: Record<string, number> = {};
  for (const item of findings)
    counts[item.status] = (counts[item.status] || 0) + 1;
  const groups = new Map<string, number[]>();
  for (const item of findings)
    if (item.sourceHash)
      groups.set(item.sourceHash, [
        ...(groups.get(item.sourceHash) || []),
        item.id,
      ]);
  const duplicates = [...groups.values()].filter((ids) => ids.length > 1);
  return `# Аудит обложек\n\nМатериалов: ${findings.length}. Удалённая проверка: ${remote ? 'включена' : 'выключена'}.\n\nТолько чтение: каталог не изменялся. verified_image — технически декодируемая картинка, а не подтверждение правильного постера. Сетевая ошибка не доказывает, что ссылка сломана у зрителя.\n\n## Сводка\n\n${Object.entries(
    counts,
  )
    .map(([key, count]) => `- ${key}: ${count}`)
    .join(
      '\n',
    )}\n\n## Повторяющиеся адреса\n\n${duplicates.length ? duplicates.map((ids) => `- ID: ${ids.join(', ')} — проверить вручную; одинаковая обложка не всегда ошибка.`).join('\n') : 'Не обнаружены.'}\n\n## Все материалы\n\n| ID | Название | Год | Формат | Статус | Источник (без query) | Примечание |\n|---|---|---|---|---|---|---|\n${findings.map((f) => `| ${f.id} | ${cell(f.title)} | ${f.year} | ${cell(f.category)} | ${f.status} | ${cell(f.source)} | ${cell(f.note)} |`).join('\n')}\n`;
}
