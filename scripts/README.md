# Утилиты проекта

Запускаются из корня репозитория. Предпочитайте npm-команды: их имена не изменились после перегруппировки файлов.

## Без записи в рабочую БД

| Команда | Реализация | Назначение |
| --- | --- | --- |
| `npm run audit:posters -- --help` | `catalog/audit-posters.ts` | Read-only аудит постеров; локальный JSON или явный режим БД |
| `npm run review:posters -- …` | `catalog/create-poster-review.ts` | Подготовка review найденных проблем |
| `npm run package:posters-audit -- …` | `catalog/package-poster-audit.mjs` | Сборка переносимой команды аудита |
| См. инструкцию запуска | `catalog/discover-kino-trailers.mjs` | Read-only поиск кандидатов трейлеров; см. [инструкцию](../docs/kino-trailer-discovery.md) |
| `npm run brand:assets` | `assets/generate-brand-assets.mjs` | Локальная генерация бренд-ресурсов |
| `npm run map:generate` | `assets/generate-world-map.ts` | Локальная генерация геометрии карты |
| `npm run db:bundle` | `generate-supabase.ts` | Генерация SQL-файлов из истории миграций; сама БД не меняется |
| `npm run db:status` | `migrate-db.ts --status` | Проверка статуса миграций |
| `npm run db:verify` | `verify-db.ts` | Проверка структуры БД |
| `npm run collection:backfill -- --dry-run` | `backfill-cinema-collectibles.ts` | Отчёт по недостающим карточкам для существующих дневников, без записи |

## Операции, требующие отдельного внимания

- `npm run db:migrate` применяет ожидающие миграции к указанной БД.
- `npm run collection:backfill -- --apply --confirm=cinema-collectibles` выдаёт только недостающие карточки 001–010; сначала отчёт и [инструкция](../docs/cinema-collectibles-backfill.md).
- `npx tsx scripts/setup-db.ts` предназначен для **новой пустой** БД, не для обновления production.
- `npm run images:migrate` переносит inline-изображения; сначала читайте [инструкцию](../docs/live-ui-storage.md) и проверяйте dry-run/параметры.
- `setup-storage.ts` и `setup-trailer-storage.ts` меняют настройки хранилища.

Не запускайте операции записи как часть уборки репозитория. Нужны явное назначение окружения, backup и проверка результата. Секреты задаются через env, не сохраняются в исходниках.

## Файлы, которые нельзя просто «объединить»

`migrations/` — история миграций с именами и контрольными суммами. `supabase/` — производный SQL и проверки для владельца окружения. Их назначение разное; одинаковые SQL-фрагменты здесь не означают ненужное дублирование. Подробности: [инструкция БД](supabase/README.md).

## Telegram-ассистент

- `npm run telegram:setup` — проверка bot-конфига без сети;
  `-- --apply` **меняет webhook и меню существующего бота**.
- `npm run telegram:dispatch` — один защищённый HTTP-запуск очереди с серверными env;
  предназначен для планировщика, не браузера.
- `npm run test:telegram` и `npm run test:telegram:browser` — изолированные проверки,
  без реальных сообщений. Запуск и миграция: [инструкция](../docs/telegram-assistant.md).

`npm run telegram:check` — dry-run; с `-- --live` выполняет только getMe и
getWebhookInfo и печатает безопасные итоговые флаги. Не отправляет сообщения и
не подтверждает работу планировщика. Группы/inline и новая миграция:
[Кинокарман 2](../docs/telegram-social.md).
