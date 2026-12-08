// Read-only fixture using production components. All titles/posters are fictional.
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Film } from '../../src/lib/data';
import FilmGrid from '../../src/components/movie/film-grid';
import CatalogRoulette from '../../src/components/catalog/catalog-roulette';
import CinemaRoulette from '../../src/components/catalog/cinema-roulette';
import { MaterialViewControls } from '../../src/components/movie/material-view';

const names = ['После полуночи', 'Орбита тишины', 'Последний рейс', 'Свет в окне', 'За горизонтом', 'Город дождя', 'Тёплый север', 'Письма к морю'];
const films: Film[] = names.map((title, index) => {
  const color = ['#af7455', '#4b797f', '#b89d63', '#736d99', '#647c58', '#546e92', '#996878', '#678b88'][index];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600" viewBox="0 0 400 600"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${color}"/><stop offset="1" stop-color="#0c1421"/></linearGradient></defs><rect width="400" height="600" fill="url(#g)"/><circle cx="${120 + index * 17}" cy="210" r="125" fill="none" stroke="#e5cfa0" stroke-opacity=".5" stroke-width="2"/><path d="M0 460 L200 180 L400 460Z" fill="#0c1421" fill-opacity=".45"/><text x="32" y="52" fill="#f0dfbc" font-family="monospace" font-size="12" letter-spacing="4">MOVIEMOVIE / STUDY ${index + 1}</text><text x="32" y="510" fill="#fff2df" font-family="sans-serif" font-size="25">${title}</text><text x="32" y="550" fill="#e7d3b2" font-family="monospace" font-size="12">A FICTIONAL CINEMA STORY</text></svg>`;
  return { id: index + 1, title, originalTitle: null, description: 'Вымышленный тайтл для проверки интерфейса. Данные каталога не используются.', category: index === 1 ? 'Сериал' : 'Фильм', genre: index % 2 ? 'Драма' : 'Приключения', studio: null, mood: null, year: 2024, duration: 90 + index * 5, episodes: null, poster: `data:image/svg+xml,${encodeURIComponent(svg)}`, backdrop: null, watchUrl: null, director: null, country: null, featured: false, views: 0, createdAt: new Date(0), rating: 7 + index / 10, ratingCount: 12, ratingDist: {} };
});
function Demo() {
  const [signedIn, setSignedIn] = useState(true);
  const [roulette, setRoulette] = useState(false);
  const [message, setMessage] = useState('');
  const [saved, setSaved] = useState(new Set([1, 3, 5]));
  const [short, setShort] = useState(false);
  const [mounted, setMounted] = useState(true);
  return <main className="interactions-demo">
    <p className="eyebrow">MOVIEMOVIE / INTERACTION STUDIES</p>
    <h1>История в центре внимания.</h1>
    <p>Наведи на постер или выбери его клавишей Tab. Затем открой рулетку и выбери «Барабан».</p>
    <p className="demo-disclaimer">Изолированный стенд · вымышленные постеры и тайтлы · без базы и внешней сети. Избранное и «Буду смотреть» здесь только в памяти.</p>
    <div className="demo-toolbar">
      <button className="primary-btn" onClick={() => setRoulette(true)}>Открыть рулетку</button>
      <button className="outline-btn" onClick={() => setShort(value => !value)}>Изменить подборку</button>
      <button className="outline-btn" onClick={() => setMounted(value => !value)}>Показать / скрыть сетку</button>
      <button className="outline-btn" onClick={() => setSignedIn(value => !value)}>{signedIn ? 'Режим гостя' : 'Режим пользователя'}</button>
      <MaterialViewControls />
    </div>
    <p role="status">{message || 'Выбери историю — никаких переходов со стенда.'}</p>
    {mounted && <FilmGrid films={short ? films.slice(0, 2) : films} selectable go={url => setMessage(`Выбран материал ${url}`)} />}
    <section className="demo-inline-roulette"><h2>Рулетка внутри подборки</h2><p>Только первые два вымышленных тайтла — отдельная выборка.</p>
      <CatalogRoulette films={films.slice(0, 2)} savedIds={saved} signedIn={signedIn} en={false}
        open={id => setMessage(`Выбран тайтл №${id}`)} auth={() => {}}
        bookmark={async id => { setSaved(current => new Set([...current, id])); return true; }} />
    </section>
    <section className="demo-other-grid"><h2>Независимая подборка</h2><FilmGrid films={films.slice(6)} go={() => setMessage('Выбран тайтл из второй подборки')} /></section>
    {roulette && <CinemaRoulette films={short ? films.slice(0, 2) : films} watchedIds={new Set([2])} savedIds={saved} signedIn={signedIn}
      close={() => setRoulette(false)} open={id => { setMessage(`Выбран тайтл №${id}`); setRoulette(false); }} auth={() => {}}
      bookmark={async id => { setSaved(current => new Set([...current, id])); return true; }} />}
  </main>;
}
createRoot(document.getElementById('root')!).render(<Demo />);
