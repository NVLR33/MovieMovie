'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { BarChart3, X } from 'lucide-react';
import { ANALYTICS_CONSENT_KEY, analyticsHostAllowed, analyticsPage, openAnalyticsPreferences, parseAnalyticsConsent, type AnalyticsConsent, type AnalyticsGoal } from '@/lib/analytics';
import { MetrikaClient } from '@/lib/analytics-client';
import { trapDialogFocus } from '@/lib/dialog-focus';
import './site-analytics.css';
let sessionConsent: AnalyticsConsent | null = null;
function readConsent() {
  if (sessionConsent !== null) return sessionConsent;
  try { return parseAnalyticsConsent(localStorage.getItem(ANALYTICS_CONSENT_KEY)); } catch { return 'unknown'; }
}
export function AnalyticsSettingsButton({ en = false }: { en?: boolean }) {
  return <button type="button" className="analytics-settings-button" aria-haspopup="dialog" onClick={openAnalyticsPreferences}><BarChart3 size={14} />{en ? 'Analytics preferences' : 'Настройки аналитики'}</button>;
}
function Preferences({ consent, choose, close, available }: { available: boolean; consent: AnalyticsConsent; choose: (value: AnalyticsConsent) => void; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!, previous = document.activeElement as HTMLElement | null, overflow = document.body.style.overflow;
    dialog.showModal(); document.body.style.overflow = 'hidden';
    return () => { dialog.close(); document.body.style.overflow = overflow; if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  return <dialog ref={ref} className="analytics-dialog" aria-labelledby="analytics-title" onKeyDown={trapDialogFocus} onCancel={e => { e.preventDefault(); close(); }}>
    <header><BarChart3 size={22} /><h2 id="analytics-title">Аналитика без лишнего</h2><button type="button" aria-label="Закрыть настройки аналитики" onClick={close}><X size={20} /></button></header>
    <p>Яндекс.Метрика помогает понять, какие публичные разделы и функции сайта полезны: посещения, поиск, открытие тайтла, добавление в желаемое и сохранение оценки.</p>
    <ul><li>Не подключаем Вебвизор, запись форм, карту кликов и электронную коммерцию.</li><li>Не передаём тексты поиска, чатов, отзывов и заявок, email, ID аккаунта и параметры ссылок.</li><li>Не учитываем личные страницы, переписку, комнаты, вход и админ-панель.</li></ul>
    <p>Метрика — внешний сервис Яндекса: после разрешения он получает технические данные браузера и сети и может использовать cookies. Без разрешения счётчик не загружается. Сайт работает и без аналитики.</p>
    <p>Выбор хранится только в этом браузере. Отозвать разрешение можно здесь в любой момент; уже отправленная статистика автоматически не удаляется.</p>
    <p role="status">Сейчас: {consent === 'accepted' ? 'разрешена' : consent === 'declined' ? 'выключена' : 'не включена — выбор ещё не сделан'}.</p>
    {!available && <p>В этой среде счётчик отключён: локальная версия, предпросмотр или запрет в конфигурации сайта.</p>}
    <div className="analytics-actions"><button type="button" onClick={() => choose('declined')}>Не разрешать</button><button type="button" onClick={() => choose('accepted')}>Разрешить аналитику</button></div>
  </dialog>;
}
export default function SiteAnalytics({ siteOrigin = 'https://moviemovie.ru' }: { siteOrigin?: string }) {
  const pathname = usePathname();
  const [consent, setConsent] = useState<AnalyticsConsent>('unknown'), [available, setAvailable] = useState(false), [preferences, setPreferences] = useState(false);
  const current = useRef<AnalyticsConsent>('unknown'), client = useRef<MetrikaClient | null>(null), path = useRef(pathname);
  useEffect(() => {
    const enabled = process.env.NODE_ENV === 'production' && process.env.NEXT_PUBLIC_METRIKA_ENABLED !== 'false' && analyticsHostAllowed(location.hostname, siteOrigin);
    // Browser-only consent/host state, deliberately absent from server HTML.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAvailable(enabled);
    current.current = readConsent(); setConsent(current.current);
    if (enabled) { client.current = new MetrikaClient(siteOrigin); client.current.context(current.current, path.current); }
    const sync = () => { current.current = readConsent(); setConsent(current.current); client.current?.context(current.current, path.current); };
    const storage = (e: StorageEvent) => { if (e.key === ANALYTICS_CONSENT_KEY || e.key === null) { sessionConsent = null; sync(); } };
    const open = () => setPreferences(true);
    const goal = (e: Event) => client.current?.goal((e as CustomEvent<AnalyticsGoal>).detail);
    window.addEventListener('storage', storage); window.addEventListener('moviemovie:analytics-consent', sync);
    window.addEventListener('moviemovie:analytics-preferences', open); window.addEventListener('moviemovie:analytics-goal', goal);
    return () => { client.current?.destroy(); client.current = null; window.removeEventListener('storage', storage); window.removeEventListener('moviemovie:analytics-consent', sync); window.removeEventListener('moviemovie:analytics-preferences', open); window.removeEventListener('moviemovie:analytics-goal', goal); };
  }, [siteOrigin]);
  useEffect(() => { path.current = pathname; client.current?.context(current.current, pathname); }, [pathname]);
  const choose = (value: AnalyticsConsent) => {
    sessionConsent = value;
    try { localStorage.setItem(ANALYTICS_CONSENT_KEY, value); } catch { /* Session-only choice when storage is restricted. */ }
    current.current = value; setConsent(value); setPreferences(false); client.current?.context(value, path.current);
    window.dispatchEvent(new Event('moviemovie:analytics-consent'));
  };
  return <>{available && consent === 'unknown' && analyticsPage(pathname) && !preferences && <aside className="analytics-banner" aria-label="Выбор аналитики"><div><strong><BarChart3 size={16} />Поможешь сделать сайт лучше?</strong><p>Разрешить Яндекс.Метрику и аналитические cookies для статистики публичных страниц и функций? Без записи экрана и содержимого форм. Это необязательно.</p></div><div className="analytics-actions"><button type="button" onClick={() => setPreferences(true)}>Подробнее</button><button type="button" onClick={() => choose('declined')}>Не разрешать</button><button type="button" onClick={() => choose('accepted')}>Разрешить</button></div></aside>}{preferences && <Preferences available={available} consent={consent} choose={choose} close={() => setPreferences(false)} />}</>;
}
