# Проверки

Команды запускаются **из корня репозитория**. Нужен Node.js 22. Набор тестов не должен обращаться к production.

| Папка | Что содержит | Запуск |
| --- | --- | --- |
| `unit/` | Чистые правила, валидация, SSR и файловые контракты (`.test.ts`, `.test.mjs`) | `npm test` |
| `integration/` | Реальные API-обработчики и изолированная PGlite, HTTP-проверки, SQL-фикстуры | `npm run test:impressions`, `test:reports`, `test:wallet`, `test:auth` и другие команды из package.json |
| `browser/` | Playwright/Chromium: production UI и отдельные сетевые фикстуры | `npm run test:detail:browser`, `test:pages:browser`, `test:ui` и другие `*:browser` |
| `support/` | Подъём изолированной БД, ожидание сервера, аудит ошибок браузера, общие контракты | CI использует напрямую |

## Базовая проверка

```sh
npm test
npm run typecheck
npm run lint
npm run build
```

Сборке может потребоваться локальный `DATABASE_URL`. Для API-интеграций на PGlite (`test:impressions`, `test:reports` и т. п.) рабочая БД не используется.

## Браузерные и HTTP-сценарии

Требуют локальный production-сервер и, для сценариев с записью, БД с маркером `mm_audit_fixture`. Каноническая последовательность запуска и перечень наборов находятся в [quality workflow](../.github/workflows/quality.yml).

- `AUDIT_BASE_URL` — только локальный сервер для сценариев с фикстурами.
- `AUDIT_DATABASE_URL` — только изолированная БД; проверки запрещают произвольные адреса.
- `UI_TEST_DEPS` — необязательная внешняя папка с `playwright-core` и `@sparticuz/chromium`.
- `AUDIT_DB_DEPS` — необязательная внешняя папка с сокетным адаптером PGlite.
- CI задаёт `CATALOG_CACHE_TTL_MS=0`, потому что некоторые тесты меняют фикстуры напрямую. Отдельный `test:performance` проверяет кэш с ненулевым TTL.

Не запускайте весь список браузерных тестов параллельно на одной базе: сценарии могут менять общие фикстуры. Скриншоты и логи хранятся вне Git.

При переносе тестов обновляйте npm-команды, CI, относительные импорты, пути файловых контрактов и `resolveDir` виртуальных esbuild-фикстур. `repository-structure.test.ts` проверяет часть этих соглашений автоматически.
