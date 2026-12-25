'use client';

import Link from 'next/link';
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Compass,
  Gamepad2,
  Globe2,
  Heart,
  MessageCircle,
  Orbit,
  Palette,
  Play,
  Sparkles,
  Star,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import type { Film } from '@/lib/data';
import { matchesCatalogMood } from '@/lib/catalog-moods';
import { JOURNEY_STEPS } from '@/lib/welcome-journey';
import { updateJourney, useJourneyPreferences } from './journey-preferences';
import MaterialCover from '../movie/material-cover';

const moods = [
  {
    id: 'cozy',
    name: 'Выдохнуть',
    detail: 'Немного тепла после длинного дня.',
    icon: Heart,
  },
  {
    id: 'mind',
    name: 'Удивиться',
    detail: 'История, которую захочется обдумать.',
    icon: Sparkles,
  },
  {
    id: 'popcorn',
    name: 'Увлечься',
    detail: 'Приключение за пределами привычного.',
    icon: Compass,
  },
] as const;
const paths = [
  {
    id: 'world',
    title: 'Искатель',
    icon: Globe2,
    text: 'Открывай страны через их кино. Твои реальные просмотры постепенно наполнят личную географию.',
    href: '/world',
    label: 'Исследовать кино-карту',
  },
  {
    id: 'collections',
    title: 'Собиратель',
    icon: Bookmark,
    text: 'Возвращайся к любимым жанрам, собирай коллекции и открывай свой зрительский почерк.',
    href: '/collab',
    label: 'Посмотреть подборки',
  },
  {
    id: 'games',
    title: 'Игрок',
    icon: Gamepad2,
    text: 'Проверяй киноинтуицию в мини-играх. Или просто выбирай следующую историю — игровой режим не обязателен.',
    href: '/games',
    label: 'Заглянуть в мини-игры',
  },
] as const;
const connections = [
  {
    title: 'Общие истории',
    text: 'В публичных профилях видны общие фильмы. С них проще начать разговор.',
    icon: Users,
  },
  {
    title: 'Разные взгляды',
    text: 'Сравнение вкусов помогает заметить совпадения и различия. Здесь нет единственной правильной оценки.',
    icon: Star,
  },
  {
    title: 'Кино вместе',
    text: 'Друзья, переписка и совместные подборки превращают впечатление в разговор.',
    icon: MessageCircle,
  },
];

export default function GuestWelcome({
  films,
  auth,
  signedIn = false,
}: {
  films: Film[];
  auth: () => void;
  signedIn?: boolean;
}) {
  const [mood, setMood] = useState<(typeof moods)[number]['id']>('cozy');
  const [step, setStep] = useState(0);
  const [saved, setSaved] = useState(false);
  const [watched, setWatched] = useState(false);
  const [path, setPath] = useState(0);
  const [connection, setConnection] = useState(0);
  const preferences = useJourneyPreferences();
  const visited = [...new Set([...preferences.visited, step])];
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();
  const film = films.find((item) => matchesCatalogMood(item, mood));
  const activeMood = moods.find((item) => item.id === mood)!;
  const chooseStep = (index: number) => {
    setStep(index);
    updateJourney((current) => ({
      ...current,
      visited: [...current.visited, step, index],
    }));
  };
  const navigateTab = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    const next =
      event.key === 'ArrowRight'
        ? (index + 1) % 4
        : event.key === 'ArrowLeft'
          ? (index + 3) % 4
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? 3
              : null;
    if (next === null) return;
    event.preventDefault();
    chooseStep(next);
    tabs.current[next]?.focus();
  };
  const next = (index: number) => {
    chooseStep(index);
    tabs.current[index]?.focus();
  };
  return (
    <div className="guest-welcome">
      <header className="welcome-hero">
        <div className="welcome-hero-copy">
          <span className="eyebrow">
            <i /> НЕ ПРОСТО КАТАЛОГ. ТВОЯ КИНОВСЕЛЕННАЯ.
          </span>
          <h1>
            Здесь кино
            <br />
            становится
            <br />
            <em>твоей историей.</em>
          </h1>
          <p>
            Находи истории по настроению. Собирай впечатления. Замечай, как
            далеко тебя завело любопытство.
          </p>
          <div className="welcome-actions">
            <a
              className="primary-btn"
              href="#welcome-journey"
              onClick={() => chooseStep(0)}
            >
              Небольшое путешествие <ArrowDown size={17} />
            </a>
            <Link className="outline-btn" href="/catalog">
              Сразу в каталог <ArrowUpRight size={16} />
            </Link>
          </div>
          <span className="welcome-reassurance">
            Без регистрации для знакомства. Без обязательных заданий.
          </span>
        </div>
        <div
          className="welcome-universe"
          aria-label="От одной истории к личной киновселенной"
        >
          <div className="welcome-orbit welcome-orbit-one" />
          <div className="welcome-orbit welcome-orbit-two" />
          <span className="welcome-star welcome-star-one" />
          <span className="welcome-star welcome-star-two" />
          <span className="welcome-star welcome-star-three" />
          <div className="welcome-orbit-label welcome-label-one">
            <Compass size={16} /> Открывай
          </div>
          <div className="welcome-orbit-label welcome-label-two">
            <Bookmark size={16} /> Сохраняй
          </div>
          <div className="welcome-orbit-label welcome-label-three">
            <Sparkles size={16} /> Расти в своём темпе
          </div>
          <div className="welcome-ticket">
            <div className="welcome-ticket-head">
              <Clapperboard size={20} />
              <span>
                ТВОЙ БИЛЕТ В <span className="brand-name">moviemovie</span>
              </span>
              <span>01</span>
            </div>
            <div className="welcome-ticket-art" aria-hidden="true">
              <div />
              <Play size={38} fill="currentColor" />
              <span>
                ЕЩЁ ОДНА ИСТОРИЯ.
                <br />
                ЕЩЁ ОДНА ЧАСТЬ ТЕБЯ.
              </span>
            </div>
            <div className="welcome-ticket-bottom">
              <span>ЗРИТЕЛЬ</span>
              <b>Главная роль — твоя.</b>
              <small>Место не ограничено. Темп выбираешь ты.</small>
            </div>
            <div className="welcome-ticket-stub">
              <span>ОТ ЛЮБОПЫТСТВА</span>
              <ArrowRight size={18} />
              <span>К ОТКРЫТИЯМ</span>
            </div>
          </div>
        </div>
      </header>

      <div className="welcome-contents" aria-label="Что внутри знакомства">
        <span>ВНУТРИ</span>
        <a href="#welcome-idea">
          Идея <ArrowDown size={12} />
        </a>
        <a href="#welcome-journey">
          Попробовать <ArrowDown size={12} />
        </a>
        <a href="#welcome-possibilities">
          Возможности <ArrowDown size={12} />
        </a>
        <span className="welcome-contents-note">
          Не экскурсия по кнопкам. Знакомство с ощущением.
        </span>
      </div>

      <section
        className="welcome-idea"
        id="welcome-idea"
        aria-labelledby={`${id}-idea`}
      >
        <div>
          <span className="eyebrow">
            ЗАЧЕМ ПОЯВИЛСЯ <span className="brand-name">moviemovie</span>
          </span>
          <h2 id={`${id}-idea`}>
            А что, если
            <br />
            сайт — тоже <em>приключение?</em>
          </h2>
        </div>
        <div className="welcome-idea-story">
          <p>
            Всё начинается с простого желания: чтобы место о кино не
            заканчивалось на поисковой строке. Чтобы на него хотелось
            возвращаться — за открытием, маленькой радостью, ощущением движения.
          </p>
          <p>
            Так устроена идея moviemovie: знакомые действия складываются в игру.
            История становится записью в дневнике, новые страны — открытиями, а
            впечатления — поводом найти своих.
          </p>
          <p className="welcome-idea-note">
            <Heart size={17} /> Не нужно смотреть больше ради цифр. Хочется,
            чтобы ты получал больше от того, что уже любишь.
          </p>
        </div>
      </section>

      <section
        className="welcome-journey"
        id="welcome-journey"
        tabIndex={-1}
        aria-labelledby={`${id}-journey`}
      >
        <header className="welcome-section-heading">
          <div>
            <span className="eyebrow">ЧЕТЫРЕ МАЛЕНЬКИХ ОТКРЫТИЯ</span>
            <h2 id={`${id}-journey`}>Попробуй это чувство.</h2>
            <p>
              Нажимай, исследуй, меняй решение. Это безопасный пример — действия
              здесь не меняют аккаунт.
            </p>
          </div>
          <div
            className="welcome-journey-count"
            aria-label={`Открыто глав: ${visited.length} из 4`}
          >
            <b>{String(visited.length).padStart(2, '0')}</b>
            <span>
              / 04
              <br />
              главы знакомства
            </span>
          </div>
        </header>
        <div
          className="welcome-step-tabs"
          role="tablist"
          aria-label="Главы знакомства"
        >
          {JOURNEY_STEPS.map((chapter, index) => (
            <button
              type="button"
              key={chapter.id}
              ref={(node) => {
                tabs.current[index] = node;
              }}
              role="tab"
              id={`${id}-tab-${index}`}
              aria-selected={step === index}
              aria-controls={`${id}-panel`}
              tabIndex={step === index ? 0 : -1}
              onClick={() => chooseStep(index)}
              onKeyDown={(e) => navigateTab(e, index)}
            >
              <span>
                {visited.includes(index) ? (
                  <Check size={14} />
                ) : (
                  String(index + 1).padStart(2, '0')
                )}
              </span>
              <b>{chapter.title}</b>
            </button>
          ))}
        </div>
        <div
          className="welcome-demo"
          role="tabpanel"
          id={`${id}-panel`}
          aria-labelledby={`${id}-tab-${step}`}
          tabIndex={0}
        >
          <div className="welcome-demo-copy">
            <span className="eyebrow">
              ГЛАВА 0{step + 1} /{' '}
              {step === 0
                ? 'ЛЮБОПЫТСТВО'
                : step === 1
                  ? 'ПАМЯТЬ'
                  : step === 2
                    ? 'ДВИЖЕНИЕ'
                    : 'СВОИ ЛЮДИ'}
            </span>
            <h3>{JOURNEY_STEPS[step].title}.</h3>
            <p>{JOURNEY_STEPS[step].caption}</p>
            <div className="welcome-demo-explanation">
              {step === 0
                ? 'Не обязательно знать название. Начни с ощущения, а каталог поможет сузить круг.'
                : step === 1
                  ? 'Отложи находку на потом или отметь то, что посмотрел. Со временем записи расскажут о тебе больше любого списка предпочтений.'
                  : step === 2
                    ? 'Просмотры и оценки открывают достижения и оформление. Кино-карта, коллекции и мини-игры — разные маршруты, а не список обязательств.'
                    : 'Совпасть можно на одном фильме. А дальше — обсудить, поспорить об оценке или открыть что-то друг для друга.'}
            </div>
            <span className="welcome-demo-label">
              <Orbit size={14} /> Демонстрация · без опыта, трат и записей в
              аккаунте
            </span>
          </div>
          <div className="welcome-demo-playground">
            {step === 0 && (
              <>
                <span className="welcome-control-label">
                  КАКОГО ВЕЧЕРА ХОЧЕТСЯ?
                </span>
                <div
                  className="welcome-choice-row"
                  role="group"
                  aria-label="Настроение вечера"
                >
                  {moods.map((option) => (
                    <button
                      type="button"
                      key={option.id}
                      aria-pressed={mood === option.id}
                      onClick={() => setMood(option.id)}
                    >
                      <option.icon size={15} />
                      {option.name}
                    </button>
                  ))}
                </div>
                <div className="welcome-film-preview" aria-live="polite">
                  {film ? (
                    <>
                      <MaterialCover
                        film={film}
                        className="welcome-film-poster"
                        preview={false}
                        badges={false}
                      />
                      <div>
                        <span className="eyebrow">ИЗ НАСТОЯЩЕГО КАТАЛОГА</span>
                        <h4>{film.title}</h4>
                        <p>
                          {film.year} · {film.category}
                        </p>
                        <Link href={`/movie/${film.id}`}>
                          Познакомиться с историей <ArrowUpRight size={14} />
                        </Link>
                      </div>
                    </>
                  ) : (
                    <div>
                      <Sparkles size={27} />
                      <h4>{activeMood.name} — хорошее начало.</h4>
                      <p>
                        В этой части каталога пока нет историй. Можно сменить
                        настроение или посмотреть весь каталог.
                      </p>
                    </div>
                  )}
                </div>
                <p className="welcome-mood-detail">{activeMood.detail}</p>
                <Link
                  className="welcome-text-link"
                  href={`/catalog?mood=${mood}`}
                >
                  Открыть это настроение в каталоге <ArrowRight size={15} />
                </Link>
              </>
            )}
            {step === 1 && (
              <>
                <span className="welcome-control-label">
                  МАЛЕНЬКИЙ ДЕМО-ДНЕВНИК
                </span>
                <div className="welcome-diary-card">
                  <span className="welcome-demo-poster" aria-hidden="true">
                    <Clapperboard size={34} />
                  </span>
                  <div>
                    <small>УЧЕБНЫЙ ПРИМЕР · НЕ ФИЛЬМ ИЗ КАТАЛОГА</small>
                    <h4>Твоя следующая история</h4>
                    <p>
                      {watched
                        ? 'В демо-дневнике появилась первая запись.'
                        : saved
                          ? 'Находка ждёт подходящего вечера.'
                          : 'Пока чистый лист. И это хорошее начало.'}
                    </p>
                  </div>
                </div>
                <div className="welcome-diary-actions">
                  <button
                    type="button"
                    aria-pressed={saved}
                    onClick={() => setSaved(!saved)}
                  >
                    <Bookmark size={16} />
                    {saved ? 'Отложено в примере' : 'Отложить в примере'}
                  </button>
                  <button
                    type="button"
                    aria-pressed={watched}
                    onClick={() => setWatched(!watched)}
                  >
                    <CheckCircle2 size={16} />
                    {watched
                      ? 'Просмотр отмечен в примере'
                      : 'Отметить просмотр в примере'}
                  </button>
                </div>
                <div className="welcome-diary-feedback" role="status">
                  {watched ? (
                    <>
                      <CheckCircle2 size={17} /> Первая запись! В настоящем
                      дневнике она станет частью твоего прогресса.
                    </>
                  ) : (
                    'Можно передумать: нажми ещё раз, чтобы отменить действие в примере.'
                  )}
                </div>
              </>
            )}
            {step === 2 && (
              <>
                <span className="welcome-control-label">
                  КАКОЙ ПУТЬ ТЕБЕ БЛИЖЕ?
                </span>
                <div
                  className="welcome-choice-row"
                  role="group"
                  aria-label="Маршрут зрителя"
                >
                  {paths.map((option, index) => (
                    <button
                      type="button"
                      key={option.id}
                      aria-pressed={path === index}
                      onClick={() => setPath(index)}
                    >
                      <option.icon size={15} />
                      {option.title}
                    </button>
                  ))}
                </div>
                <div className="welcome-path-preview" aria-live="polite">
                  <div className="welcome-path-symbol">
                    {path === 0 ? (
                      <Globe2 size={58} />
                    ) : path === 1 ? (
                      <Bookmark size={58} />
                    ) : (
                      <Gamepad2 size={58} />
                    )}
                    <span>
                      <Sparkles size={14} /> ЛЮБОПЫТСТВО → ОТКРЫТИЕ
                    </span>
                  </div>
                  <h4>{paths[path].title}</h4>
                  <p>{paths[path].text}</p>
                  <Link className="welcome-text-link" href={paths[path].href}>
                    {paths[path].label} <ArrowUpRight size={15} />
                  </Link>
                </div>
              </>
            )}
            {step === 3 && (
              <>
                <span className="welcome-control-label">ЧТО НАС СБЛИЖАЕТ</span>
                <div
                  className="welcome-connection-choices"
                  role="group"
                  aria-label="Способы быть вместе"
                >
                  {connections.map((option, index) => (
                    <button
                      type="button"
                      key={option.title}
                      aria-pressed={connection === index}
                      onClick={() => setConnection(index)}
                    >
                      <option.icon size={18} />
                      <span>{option.title}</span>
                      <ChevronRight size={14} />
                    </button>
                  ))}
                </div>
                <p
                  className="welcome-connection-description"
                  aria-live="polite"
                >
                  {connections[connection].text}
                </p>
                <Link className="welcome-text-link" href="/leaderboard">
                  Познакомиться с сообществом <ArrowRight size={15} />
                </Link>
              </>
            )}
          </div>
        </div>
        <footer className="welcome-demo-footer">
          <span>Ты ничего не обязан завершать. Даже это знакомство.</span>
          <div>
            <button
              type="button"
              className="outline-btn small"
              disabled={step === 0}
              onClick={() => next(step - 1)}
            >
              <ChevronLeft size={15} /> Назад
            </button>
            {step < 3 ? (
              <button
                type="button"
                className="primary-btn small"
                onClick={() => next(step + 1)}
              >
                Дальше <ChevronRight size={15} />
              </button>
            ) : (
              <Link className="primary-btn small" href="/catalog">
                Начать своё открытие <ArrowRight size={15} />
              </Link>
            )}
          </div>
        </footer>
      </section>

      <section
        className="welcome-possibilities"
        id="welcome-possibilities"
        aria-labelledby={`${id}-possibilities`}
      >
        <header className="welcome-section-heading">
          <div>
            <span className="eyebrow">ЗА ПРЕДЕЛАМИ ПЕРВОГО ПРОСМОТРА</span>
            <h2 id={`${id}-possibilities`}>Есть куда увлечься.</h2>
          </div>
          <p>
            Выбирай то, что радует.
            <br />
            Остальное спокойно подождёт.
          </p>
        </header>
        <div className="welcome-feature-grid">
          {[
            {
              icon: Globe2,
              title: 'Личная география',
              text: 'Кино-карта мира и глобус твоих открытий.',
              href: '/world',
              tag: 'ИССЛЕДОВАТЬ',
            },
            {
              icon: Trophy,
              title: 'Видимый прогресс',
              text: 'Достижения, небольшие цели и зрительский путь.',
              href: '/achievements',
              tag: 'РАСТИ',
            },
            {
              icon: Palette,
              title: 'Место с твоим характером',
              text: 'Кинодневник, живые плитки и оформление профиля.',
              href: '/profile',
              tag: 'СОЗДАВАТЬ',
            },
            {
              icon: Heart,
              title: 'Истории и люди',
              text: 'Подборки, общие фильмы и новые точки соприкосновения.',
              href: '/collab',
              tag: 'ДЕЛИТЬСЯ',
            },
          ].map((feature) => (
            <Link
              className="welcome-feature"
              href={feature.href}
              key={feature.title}
            >
              <div>
                <feature.icon size={23} />
                <ArrowUpRight size={17} />
              </div>
              <small>{feature.tag}</small>
              <h3>{feature.title}</h3>
              <p>{feature.text}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="welcome-guidance" aria-labelledby={`${id}-guidance`}>
        <Compass size={26} />
        <div>
          <span className="eyebrow">НЕМНОГО СВЕТА ПО ДОРОГЕ</span>
          <h2 id={`${id}-guidance`}>Подсказки — только если захочешь.</h2>
          <p>
            Короткая заметка по делу в начале раздела. Никаких всплывающих окон,
            таймеров и обязательной экскурсии. Выключить можно прямо в
            подсказке.
          </p>
        </div>
        <button
          type="button"
          className="outline-btn"
          aria-pressed={preferences.hints}
          onClick={() =>
            updateJourney((current) => ({
              ...current,
              hints: !current.hints,
              dismissed: current.hints ? current.dismissed : [],
            }))
          }
        >
          {preferences.hints ? <Check size={16} /> : <Compass size={16} />}{' '}
          {preferences.hints ? 'Подсказки включены' : 'Включить подсказки'}
        </button>
      </section>

      <section className="welcome-finale">
        <span className="eyebrow">НЕ ПРОЙТИ САЙТ. ПРОЖИТЬ СВОЮ ИСТОРИЮ.</span>
        <h2>
          Начни с любопытства.
          <br />
          <em>Остальное появится по пути.</em>
        </h2>
        <p>
          Каталог открыт без аккаунта. Вход нужен, чтобы сохранять находки,
          вести дневник и накапливать свой настоящий прогресс.
        </p>
        <div className="welcome-actions">
          {signedIn ? (
            <Link className="primary-btn" href="/profile">
              Вернуться к своему пути <ArrowRight size={17} />
            </Link>
          ) : (
            <button type="button" className="primary-btn" onClick={auth}>
              Войти и начать <Zap size={17} />
            </button>
          )}
          <Link className="outline-btn" href="/discover">
            Пока просто осмотрюсь <ArrowUpRight size={16} />
          </Link>
        </div>
        <small>
          Этот путеводитель всегда доступен по ссылке «Знакомство с сайтом»
          внизу страницы.
        </small>
      </section>
    </div>
  );
}
