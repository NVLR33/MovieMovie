# moviemovie

Кинокаталог и сообщество: профили, оценки и отзывы, достижения, сезоны/эпизоды,
кино-карта мира, питомец и экономика попкорна. Next.js / React / PostgreSQL / Drizzle.

## Локальный запуск

```sh
npm ci
cp .env.example .env # заполнить серверные переменные локально, не коммитить секреты
npm run dev -- --hostname 0.0.0.0
```

Нужны PostgreSQL `DATABASE_URL` и `SESSION_SECRET`. Для **пустой** БД:
`npx tsx scripts/setup-db.ts`, затем `npm run db:migrate`. Не запускайте setup-db
вместо контролируемых миграций на production. Автоматическое заполнение каталога отключено.

## База и Supabase

- [Готовый единый SQL для существующей БД](scripts/supabase/01-upgrade.sql)
- [Полная инструкция и GitHub Actions](scripts/supabase/README.md)
- [Проверка всех систем: что хранится и что меняется](docs/database-systems-audit.md)

Перед выкладкой: backup → миграции → проверки → приложение. Обычный push не меняет БД.
Пароли/ключи задаются только через env/secret-хранилище, не через исходники или чат.

## Проверки

```sh
npm test
npm run test:live   # SSE, чат, URL-only и Storage на локальных адаптерах
npm run test:suggestions # полный цикл предложений и атомарная модерация на изолированной БД
npm run test:wallet # настоящие API + изолированная локальная PGlite, без рабочей БД
npm run typecheck
npm run lint
npm run build      # требует DATABASE_URL окружения
```

## Навигация по проекту

- [Telegram Mini App: создание в BotFather, запуск, уведомления, игры и безопасность](docs/telegram-mini-app.md)
- [Telegram-бот: подключение, согласия и эксплуатация](docs/telegram-assistant.md)
- [Карта папок, границы модулей и оставшийся технический долг](docs/project-structure.md)
- [Полный указатель документации по разделам](docs/README.md)
- [Где находятся компоненты интерфейса](src/components/README.md)
- [Тесты: unit, API/БД, браузерные проверки и инфраструктура](tests/README.md)
- [Скрипты: каталог, ресурсы, база данных](scripts/README.md)
- [Правила изменений и проверок](CONTRIBUTING.md)
