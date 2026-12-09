// Fictional fixture, never production identity/authentication.
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Film } from '../../src/lib/data';
import { SharedChoiceEntry, SharedCinemaChoice } from '../../src/components/community/shared-cinema-choice';
const films: Film[] = ['Ночной маршрут', 'Тихая орбита', 'Письма к морю'].map((title, index) => ({
  id: index + 1, title, originalTitle: null, description: 'Вымышленный тайтл стенда', category: 'Фильм', genre: index ? 'Драма' : 'Приключения',
  studio: null, mood: null, year: 2024, duration: 90 + index * 15, episodes: null, poster: '', backdrop: null, watchUrl: null, director: null, country: null, featured: false, views: 0, createdAt: new Date(0), rating: 0, ratingCount: 0, ratingDist: {},
}));
function Demo() {
  const [viewer, setViewer] = useState(() => Number(sessionStorage.getItem('demo-choice-viewer')) || 1);
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const back = () => setPath(location.pathname);
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, []);
  const go = (value: string) => { history.pushState({}, '', value); setPath(location.pathname); };
  const match = path.match(/^\/room\/([a-f0-9]{32})$/);
  return <main className="choice-demo">
    <aside className="choice-demo-banner"><b>ИЗОЛИРОВАННЫЙ СТЕНД · НЕ РАБОЧИЙ АККАУНТ</b><p>Три вымышленных тайтла. Реальный сервер раундов на временной базе в памяти: другая вкладка видит общие изменения. В «Буду смотреть» участника 2 есть «Ночной маршрут» и «Письма к морю»: можно предложить один из них в общий раунд. Участник 2 уже смотрел «Ночной маршрут» — проверь его согласие на пересмотр. После ответов всех можно выбрать один тайтл или утвердить программу и проверить команды общего просмотра YouTube. Источник задаётся вручную, доступность видео не гарантируется. После перезапуска стенда всё исчезнет. Авторизация здесь заменена выбором тестового участника; в приложении требуется настоящий вход.</p>
      <label>Участник стенда<select value={viewer} onChange={event => { sessionStorage.setItem('demo-choice-viewer', event.target.value); setViewer(Number(event.target.value)); }}>{[1, 2, 3].map(id => <option key={id} value={id}>Участник {id}</option>)}</select></label>
      <button onClick={() => go('/watchroom')}>К созданию / приглашению</button>
    </aside>
    {match ? <SharedCinemaChoice key={`${viewer}:${match[1]}`} roomId={match[1]} userId={viewer} films={films} go={go} /> : <SharedChoiceEntry key={viewer} films={films} go={go} />}
  </main>;
}
createRoot(document.getElementById('root')!).render(<Demo />);
