/* eslint-disable @next/next/no-img-element -- Standalone React demo, not a Next.js route. */
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TrailerSurface } from '../../src/components/movie/trailer-preview';
import { trailerSource } from '../../src/lib/trailers';

const TABOO = 'https://rutube.ru/play/embed/de17d4d3524324074959a01196931304';
function Demo() {
  const [draft, setDraft] = useState(TABOO);
  const [url, setUrl] = useState(TABOO);
  const [status, setStatus] = useState('Наведи мышь на обложку и подержи');
  const area = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = area.current!;
    const observer = new MutationObserver(() => {
      const preview = element.querySelector('.trailer-preview');
      setStatus(preview?.getAttribute('data-playing') === 'true'
        ? 'Плеер сообщил о воспроизведении'
        : preview ? 'Загружаем плеер без звука…' : 'Превью остановлено. Для повтора убери мышь и наведи снова.');
    });
    observer.observe(element, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-playing'] });
    return () => observer.disconnect();
  }, []);
  return <main>
    <p className="eyebrow">ИЗОЛИРОВАННАЯ ПРОВЕРКА · БАЗА НЕ МЕНЯЕТСЯ</p>
    <h1>Автотрейлер на обложке</h1>
    <p>Это настоящий компонент карточки с настоящим внешним плеером, не имитация.
      Наведи мышь на обложку на 650 мс. На телефоне и при настройке «уменьшить движение» автопревью не запускается.</p>
    <div ref={area} className="demo-cards">
      {[130, 210].map(width => <article key={width} style={{ width }}>
        <TrailerSurface className="demo-cover" trailerUrl={url}>
          <img src="https://www.kino-teatr.ru/movie/posters/big/6/4/124146.jpg" alt="Тестовая обложка «Табу»" />
        </TrailerSurface>
        <b>{width} px · тест превью</b>
      </article>)}
    </div>
    <p role="status">{status}</p>
    <form onSubmit={event => {
      event.preventDefault();
      const source = trailerSource(draft);
      if (!source?.hover) return setStatus('Для этого теста нужна ссылка Rutube или прямая MP4/WebM. YouTube не заменён.');
      setUrl(draft);
      setStatus('Источник выбран. Наведи мышь на обложку.');
    }}>
      <label htmlFor="url">Другой источник Rutube или прямой MP4/WebM</label>
      <input id="url" type="url" value={draft} onChange={event => setDraft(event.target.value)} />
      <button>Проверить</button>
    </form>
    <p className="note">Из этой среды Rutube вернул «видео временно недоступно».
      Этот стенд позволяет проверить запуск из твоего браузера и сети.
      Он не загружает ролики на наш сервер и не обходит ограничения провайдера.</p>
    <p className="note">Использованы autostartmute=true и autoplay=true; внутренний iframe не меньше 320 × 180 px.
      Обложки остаются узкими. Пока нет подтверждения воспроизведения, виден постер.</p>
  </main>;
}
createRoot(document.getElementById('root')!).render(<Demo />);
