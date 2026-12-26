# Документация проекта

Начните с [карты проекта](project-structure.md). Все инструкции ниже сгруппированы по назначению; исторические аудиты описывают состояние на момент их написания, а не обещание текущего поведения.

[Запуск](../README.md) · [Тесты](../tests/README.md) · [Скрипты](../scripts/README.md) · [Правила изменений](../CONTRIBUTING.md)

## Эксплуатация, безопасность и интеграции

- [Кинокарман 2: каталог, групповой бот, inline, реванши и медиатека](telegram-social.md)

- [Очистка общих уведомлений сайта и Mini App, миграция и проверки](notification-inbox.md)

- [Кинокарман: полная инструкция Telegram Mini App, квиз и дуэли](telegram-mini-app.md)
- [Telegram-ассистент: уведомления, поиск и список на вечер](telegram-assistant.md)
- [Запасные способы входа](account-methods.md)
- [Privacy-conscious Yandex.Metrika](analytics.md)
- [Личная киностудия: вход и регистрация](auth-studio.md)
- [Вход через Яндекс, Telegram и почту](auth-troubleshooting.md)
- [MovieMovie: проверка БД по всем текущим системам](database-systems-audit.md)
- [Внешний просмотр материалов](external-playback.md)
- [Новые разделы показывают ошибку после обновления приложения](feature-recovery.md)
- [Private issue reports](issue-reports.md)
- [Компактный интерфейс, SSE и изображения](live-ui-storage.md)
- [Low-budget performance: Timeweb application + Supabase PostgreSQL](performance-timeweb-supabase.md)

## Каталог, тайтлы и просмотр

- [Один тег каталога на день](catalog-day-tags.md)
- [Каталог: быстрый выбор и наглядные фильтры](catalog-discovery.md)
- [Массовый подбор MP4 с Кино-Театр.ру](kino-trailer-discovery.md)
- [Компактные страницы фильмов и сериалов](material-detail-layout.md)
- [Criterion ratings and viewing impressions](movie-impressions.md)
- [Комментарии: форма, ответы и безопасный черновик](movie-comments.md)
- [Действия зрителя: списки, обсуждение и впечатления](material-action-lifecycle.md)
- [Полная предложка и модерация материалов](movie-suggestions.md)
- [Этап 1: аудит обложек без изменения каталога](poster-audit.md)
- [Быстрый взгляд: кинокарточка перед сеансом](quick-view-studio.md)
- [Библиотека рейтингов](ranking-library.md)
- [Переключение сезонов на странице сериала](series-navigation.md)
- [Трейлеры материалов](trailers.md)
- [Viewer mood tags](viewer-mood-tags.md)

## Профиль и личное кино

- [Коллекция курсоров: пять форм и системный указатель](cursor-collection.md)

- [Коллекция киноартефактов и первая 3D-статуэтка](cinema-collectibles.md)

- [Личный кинопаспорт](cinema-passport.md)
- [My cinema year](cinema-year.md)
- [Киногод: дизайн карточек и экспорт в сторис](yearbook.md)
- [Кинематографичные подборки](collection-showcase.md)
- [Friend and public profiles](friend-profiles.md)
- [Орбита воспоминаний](memory-orbit.md)
- [Personal cinema: diary and owned shelves](personal-cinema.md)
- [Студия оформления профиля и управление картами](profile-appearance-studio.md)
- [Profile identity studio](profile-identity.md)
- [Личный профиль: живые плитки](profile-live-tiles.md)
- [Share studio](share-studio.md)

## Сообщество и игровые функции

- [Совместный выбор кино: первый серверный раунд](shared-cinema-choice.md)

- [Достижения: четыре уровня и подробный учёт сериалов](achievements.md)
- [Personal birthdays and the month constellation](birthdays.md)
- [Conversations and two-view cinema comparison](cinema-conversations.md)
- [Кино-Эволюция и кино-карта мира](cinema-evolution-and-world.md)
- [Cinema pet workspace](cinema-pet-workspace.md)
- [Games, trophy cabinet and challenge calendar](cinema-play.md)
- [Together: public ballots and local cinema preparation](cinema-together.md)
- [City discovery, episodic covers and own-profile hover repair](city-series-covers.md)
- [Community cinema: people, rankings and public diaries](community-cinema.md)
- [Нижний блок главной: «Кино лучше вместе»](community-section.md)
- [Город в верхней панели и отдельная афиша](location-showtimes.md)
- [Попкорн: кошелёк, задания и бюджет](popcorn-economy.md)
- [День премьеры moviemovie](site-premiere.md)
- [Недельный Кинопульс](weekly-cinema-pulse.md)
- [Third-party map data](world-map-attribution.md)

## Интерфейс, навигация и оформление

- [Ambient Canvas](ambient-canvas.md)
- [moviemovie: название и исходный логотип](branding.md)
- [Cinema HUD — личный командный центр](cinema-hud.md)
- [Discovery journeys: world atlas and local showtimes](cinema-journeys.md)
- [Cinema spaces, next chapter: catalog and story pages](cinema-pages.md)
- [Cinematic poster roulette](cinema-roulette.md)
- [Контекстный каталог и микро-взаимодействия](contextual-cinema-ui.md)
- [Cinema spaces: moviemovie experience redesign](frame-design.md)
- [Уведомления и меню пользователя](header-account.md)
- [Мобильный интерфейс: навигация и быстрые действия](mobile-experience.md)
- [Адаптивность и публичные профили](responsive-profile-repairs.md)
- [Sidebar, header and site footer](shell-navigation.md)
- [Единый центр настроек](site-settings.md)
- [Карточки, а не редизайн сайта](visual-design-system.md)
- [Guest welcome and quiet journey guide](welcome-journey.md)

## Архитектура, проверки и развитие

- [Центр управления MovieMovie](admin-workspace.md)
- [Browser CI: session readiness and failure evidence](browser-ci-stability.md)
- [Аудит кода, зависимостей и маршрутов — 22.11.2026](code-audit-2026-11-22.md)
- [Аудит вёрстки и загрузки оформления](design-audit.md)
- [Аудит истории GitHub и полного CI MovieMovie](github-history-audit.md)
- [Семь идей: оценка, модернизация и порядок развития](product-roadmap.md)
- [Карта проекта и правила структуры](project-structure.md)

- [Чек-лист выпуска совместного просмотра](shared-cinema-release-checklist.md) — реальное видео в двух браузерах, миграции, RLS и границы проверок.

- [Умные напоминания Telegram](telegram-retention.md) — добровольные стрик/годовщина/социальные поводы, лимиты и выкладка на Timeweb.

- [Отключённый экспериментальный кинопомощник](cinema-assistant.md) — удаление интерфейса и безопасная обработка старых ссылок/кнопок; обычный каталог и Telegram-бот сохранены.

- [Массовая выдача десяти карточек по кинодневникам](cinema-collectibles-backfill.md).
