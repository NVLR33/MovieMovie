import type { WrappedData } from '@/components/profile/wrapped-experience';
import { wrappedPosterSource } from './wrapped-poster';
import { YEARBOOK_SCENERY } from './yearbook-scene';

export const YEARBOOK_FORMATS = {
  story: { label: 'История', width: 1080, height: 1920 },
  post: { label: 'Публикация', width: 1080, height: 1350 },
  square: { label: 'Квадрат', width: 1080, height: 1080 },
} as const;
export type YearbookFormat = keyof typeof YEARBOOK_FORMATS;
export type YearbookCard = 'summary' | 'time' | 'genre' | 'movie' | 'achievements';
export const YEARBOOK_THEMES = [
  { id: 'premiere', label: 'Премьера', bg: '#191923', ink: '#faf8ee', muted: '#c0bdcf', accent: '#dcff7d', panel: '#30303e', sticker: '#c3afff', stickerInk: '#231b36' },
  { id: 'afterglow', label: 'Послесвечение', bg: '#e5d9ff', ink: '#282138', muted: '#625175', accent: '#282138', panel: '#f2eaff', sticker: '#ff9d79', stickerInk: '#382418' },
  { id: 'matinee', label: 'Матине', bg: '#f9a77e', ink: '#2c211f', muted: '#694c42', accent: '#2c211f', panel: '#ffd0ac', sticker: '#dcff7d', stickerInk: '#2a3219' },
] as const;
export type YearbookTheme = (typeof YEARBOOK_THEMES)[number]['id'];
export function yearbookSafeArea(format: YearbookFormat) {
  const { width, height } = YEARBOOK_FORMATS[format];
  return { width, height, left: 72, right: width - 72, top: format === 'story' ? 190 : 64, bottom: height - (format === 'story' ? 220 : 64) };
}

const number = (n: number) => n.toLocaleString('ru-RU', { maximumFractionDigits: 1 });
const font = (size: number, weight = 800) => `${weight} ${size}px "Unbounded Variable", "Golos Text Variable", Arial, sans-serif`;
function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string, r = 28) {
  ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
}
function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, color: string, maxWidth = 936, weight = 800) {
  ctx.font = font(size, weight);
  while (size > 14 && ctx.measureText(value).width > maxWidth) { size -= 1; ctx.font = font(size, weight); }
  while (value.length && ctx.measureText(value).width > maxWidth) value = value.slice(0, -2) + '…';
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = color; ctx.fillText(value, x, y);
}
function lines(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, width: number, size: number, color: string, count = 2) {
  ctx.font = font(size, 600); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.fillStyle = color;
  const result: string[] = []; let line = '';
  // Wrap at word boundaries; exceptionally long unbroken names still fit.
  for (const word of value.trim().split(/\s+/)) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= width) { line = candidate; continue; }
    if (line) result.push(line.trim());
    line = '';
    for (const c of Array.from(word)) {
      if (line && ctx.measureText(line + c).width > width) { result.push(line); line = ''; }
      line += c;
    }
  }
  if (line) result.push(line.trim());
  result.slice(0, count).forEach((row, index) => {
    if (index === count - 1 && result.length > count) {
      while (row.length && ctx.measureText(row + '…').width > width) row = row.slice(0, -1);
      row += '…';
    }
    ctx.fillText(row, x, y + index * size * 1.35);
  });
}
function burst(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, fill: string) {
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = fill; ctx.beginPath();
  for (let i = 0; i < 32; i++) { const angle = i * Math.PI / 16, r = i % 2 ? radius * .66 : radius; ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r); }
  ctx.closePath(); ctx.fill(); ctx.restore();
}
async function image(src: string): Promise<HTMLImageElement | null> {
  if (!src) return null;
  return new Promise(resolve => {
    const img = new Image(); let done = false;
    const finish = (result: HTMLImageElement | null) => { if (done) return; done = true; clearTimeout(timer); img.onload = null; img.onerror = null; resolve(result); };
    const timer = setTimeout(() => { finish(null); img.src = ''; }, 10000);
    img.onload = () => finish(img.naturalWidth && img.naturalHeight ? img : null); img.onerror = () => finish(null);
    img.referrerPolicy = 'no-referrer'; img.src = src;
  });
}
function poster(ctx: CanvasRenderingContext2D, img: HTMLImageElement | null, title: string, x: number, y: number, w: number, h: number, fill: string, ink: string) {
  ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.clip();
  if (img) {
    const ratio = Math.max(w / img.naturalWidth, h / img.naturalHeight), iw = img.naturalWidth * ratio, ih = img.naturalHeight * ratio;
    ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
  } else {
    ctx.fillStyle = fill; ctx.fillRect(x, y, w, h);
    lines(ctx, title, x + 16, y + h * .43, w - 32, Math.min(24, w / 7), ink, 3);
  }
  ctx.restore();
}

/** One composition generates both the preview and the downloadable/shareable PNG.
 * Story foreground stays clear of typical social-app top/bottom chrome. */
export async function renderYearbookArtwork(data: WrappedData, format: YearbookFormat, card: YearbookCard, theme: YearbookTheme, showName: boolean, missing: string[]): Promise<Blob> {
  await document.fonts.ready;
  await document.fonts.load('800 48px "Unbounded Variable"', 'Твой киногод moviemovie 2026').catch(() => []);
  const palette = YEARBOOK_THEMES.find(item => item.id === theme) ?? YEARBOOK_THEMES[0];
  const { width: W, height: H, left: M, right, top, bottom } = yearbookSafeArea(format);
  const square = format === 'square', story = format === 'story';
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('Canvas недоступен');
  ctx.fillStyle = palette.bg; ctx.fillRect(0, 0, W, H);
  // Abstract local sets add depth without pretending to be frames from watched films.
  if (theme === 'premiere') {
    const scenery = await image(card === 'time' ? YEARBOOK_SCENERY.portal : YEARBOOK_SCENERY.reel);
    if (scenery) {
      const layer = document.createElement('canvas');
      layer.width = W; layer.height = Math.ceil(W * 1.3 * 9 / 16);
      const light = layer.getContext('2d');
      if (light) {
        light.drawImage(scenery, -W * .15, 0, W * 1.3, layer.height);
        light.globalCompositeOperation = 'destination-in';
        const fade = light.createLinearGradient(0,0,0,layer.height);
        fade.addColorStop(0,'#0000'); fade.addColorStop(.18,'#000'); fade.addColorStop(.8,'#000'); fade.addColorStop(1,'#0000');
        light.fillStyle = fade; light.fillRect(0,0,W,layer.height);
        ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = .55;
        ctx.drawImage(layer,0,H * .24); ctx.restore();
      }
    }
  }

  ctx.save(); ctx.globalAlpha = theme === 'premiere' ? .1 : .055;
  ctx.strokeStyle = theme === 'premiere' ? '#c17bff' : palette.ink; ctx.lineWidth = 1;
  for (let x = 0; x < W; x += 72) { ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,H); ctx.stroke(); }
  for (let y = 0; y < H; y += 72) { ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(W,y); ctx.stroke(); }
  ctx.fillStyle = palette.ink;
  for (let y = 46; y < H - 46; y += 27) ctx.fillRect(W - 27, y, 4, 12);
  ctx.restore();
  // Decorative shapes may bleed; all meaningful foreground remains in the safe area.
  ctx.save(); ctx.globalAlpha = .07; ctx.strokeStyle = palette.ink; ctx.lineWidth = 2;
  for (let r = 180; r < 900; r += 80) { ctx.beginPath(); ctx.arc(W + 70, H * .28, r, 0, Math.PI * 2); ctx.stroke(); }
  ctx.restore();
  text(ctx, 'moviemovie', M, top + 29, 27, palette.ink, 400);
  box(ctx, right - 174, top, 174, 44, palette.sticker, 22);
  text(ctx, `КИНОГОД ${data.year}`, right - 158, top + 28, 16, palette.stickerInk, 144);
  const C = top + 100;
  if (card === 'summary') {
    text(ctx, 'ТВОЙ ГОД.', M, C + 62, square ? 70 : 88, palette.ink);
    text(ctx, 'ТВОЁ КИНО.', M, C + 150, square ? 70 : 88, palette.accent);
    if (showName) text(ctx, `@${data.username}`, M, C + 200, 25, palette.muted);
    const y = C + (story ? 280 : 244), gap = 18, w = (right - M - gap) / 2, h = square ? 134 : 160;
    for (const [index, value, label] of [[0, data.watches, 'ПРОСМОТРОВ'], [1, data.hours, 'ЧАСОВ КИНО']] as const) {
      const x = M + index * (w + gap); box(ctx, x, y, w, h, index ? palette.sticker : palette.panel);
      text(ctx, number(value), x + 26, y + h * .58, 64, index ? palette.stickerInk : palette.ink, w - 52);
      text(ctx, label, x + 26, y + h - 22, 17, index ? palette.stickerInk : palette.muted, w - 52);
    }
    const gy = y + h + (story ? 100 : 56);
    text(ctx, 'ЖАНР, К КОТОРОМУ ТЯНУЛО', M, gy, 17, palette.muted);
    lines(ctx, data.topGenres[0]?.name || 'Без любимого жанра', M, gy + 54, right - M, 38, palette.accent);
    if (story) {
      const ty = C + 735;
      box(ctx, M, ty, right - M, 146, palette.panel);
      text(ctx, number(data.uniqueMovies), M + 28, ty + 65, 44, palette.ink, 400);
      text(ctx, 'УНИКАЛЬНЫХ ИСТОРИЙ', M + 28, ty + 111, 16, palette.muted, 400);
      text(ctx, data.averageRating === null ? '—' : `★ ${number(data.averageRating)}`, M + 510, ty + 65, 44, palette.sticker, 380);
      text(ctx, 'СРЕДНЯЯ ОЦЕНКА', M + 510, ty + 111, 16, palette.muted, 380);
    }
    const ph = story ? 320 : square ? 176 : 220, py = bottom - ph - 66, pw = (right - M - 48) / 5;
    const movies = data.posters.slice(0, 5);
    const images = await Promise.all(movies.map(async movie => { const img = await image(wrappedPosterSource(movie)); if (!img) missing.push(movie.title); return img; }));
    movies.forEach((movie, index) => poster(ctx, images[index], movie.title, M + index * (pw + 12), py, pw, ph, palette.panel, palette.ink));
  } else if (card === 'time') {
    text(ctx, 'ВРЕМЯ В ДРУГИХ МИРАХ', M, C + 50, 28, palette.muted);
    text(ctx, number(data.hours), M - 5, C + (square ? 260 : 350), story ? 280 : 220, palette.accent);
    text(ctx, 'ЧАСОВ КИНО', M, C + (square ? 335 : 440), 57, palette.ink);
    const y = bottom - (square ? 230 : 365);
    box(ctx, M, y, right - M, square ? 150 : 230, palette.sticker);
    text(ctx, `${number(data.minutes)} минут историй`, M + 32, y + 65, 35, palette.stickerInk, right - M - 64);
    lines(ctx, `По хронометражу каталога. Примерно ${number(data.days)} суток экранных миров.`, M + 32, y + 112, right - M - 64, 21, palette.stickerInk, 2);
  } else if (card === 'genre') {
    text(ctx, 'У ТВОЕГО КИНО', M, C + 46, 45, palette.ink);
    text(ctx, 'ЕСТЬ ХАРАКТЕР.', M, C + 112, 59, palette.accent);
    const genres = data.topGenres.slice(0, 5), max = Math.max(...genres.map(item => item.count), 1);
    const y = C + 200, rowHeight = Math.min(story ? 174 : 100, (bottom - y - 75) / Math.max(genres.length, 1));
    if (!genres.length) lines(ctx, 'Пока недостаточно данных о жанрах.', M, y + 55, right - M, 36, palette.ink);
    genres.forEach((genre, i) => {
      const row = y + i * rowHeight;
      text(ctx, `0${i + 1}`, M, row + 35, 19, palette.muted, 60);
      text(ctx, genre.name, M + 70, row + 35, i === 0 ? 37 : 27, palette.ink, right - M - 180);
      text(ctx, number(genre.count), right - 85, row + 35, 25, palette.ink, 85);
      box(ctx, M + 70, row + 55, right - M - 70, 10, palette.panel, 5);
      box(ctx, M + 70, row + 55, (right - M - 70) * genre.count / max, 10, palette.accent, 5);
    });
  } else if (card === 'movie') {
    text(ctx, 'МОЙ ВЫБОР ГОДА', M, C + 40, 43, palette.ink);
    const movie = data.bestMovie, pw = square ? 252 : story ? 470 : 340, ph = pw * 1.5, py = C + 92;
    const img = await image(wrappedPosterSource(movie)); if (movie && !img) missing.push(movie.title);
    poster(ctx, img, movie?.title || 'Пока без оценённого фаворита', (W - pw) / 2, py, pw, ph, palette.panel, palette.ink);
    burst(ctx, (W + pw) / 2 - 8, py + ph * .2, square ? 62 : 86, palette.sticker);
    text(ctx, movie ? `★ ${number(movie.rating)}` : '—', (W + pw) / 2 - 50, py + ph * .2 + 10, 25, palette.stickerInk, 110);
    const titleY = Math.max(py + ph + 62, bottom - (square ? 180 : 225));
    lines(ctx, movie?.title || 'В этом году ещё нет оценённого фаворита', M, titleY, right - M, square ? 31 : 42, palette.ink, 2);
    text(ctx, 'По твоей самой высокой текущей оценке', M, bottom - 67, 18, palette.muted);
  } else {
    text(ctx, 'ТЫ НЕ ПРОСТО СМОТРЕЛ.', M, C + 50, 39, palette.ink);
    text(ctx, number(data.challengesCompleted), M, C + (square ? 260 : 370), story ? 300 : 230, palette.accent);
    text(ctx, 'ЧЕЛЛЕНДЖЕЙ ПРОЙДЕНО', M, C + (square ? 335 : 460), 40, palette.ink);
    const y = bottom - (square ? 230 : 355);
    box(ctx, M, y, right - M, square ? 150 : 220, palette.sticker);
    text(ctx, `+${number(data.challengeXP)} XP`, M + 35, y + 85, 65, palette.stickerInk, right - M - 70);
    text(ctx, 'Опыт за завершённые челленджи.', M + 35, y + 122, 17, palette.stickerInk, right - M - 70);
  }
  ctx.fillStyle = palette.muted; ctx.globalAlpha = .35; ctx.fillRect(M, bottom - 30, right - M, 1); ctx.globalAlpha = 1;
  text(ctx, card !== 'summary' && showName ? `@${data.username}` : 'ТВОЙ ГОД В КАДРЕ', M, bottom, 16, palette.muted, 620);
  text(ctx, `${data.year} / MM`, right - 155, bottom, 17, palette.ink, 155);
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Не удалось создать PNG')), 'image/png'));
}
