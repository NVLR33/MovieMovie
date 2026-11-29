import { CINEMA_CARD_THEMES, escapeCardXml } from './cinema-card-art';

export type ShareContent = {
  type: 'movie' | 'collection' | 'wrapped' | 'achievement' | 'profile';
  title: string;
  description?: string;
  url: string;
  image?: string;
  subtitle?: string;
};
export type ShareCardFormat = 'post' | 'story';
export type ShareCardTheme = keyof typeof CINEMA_CARD_THEMES;
export const SHARE_CARD_THEMES = CINEMA_CARD_THEMES;
export const SHARE_CONTENT_LABELS: Record<ShareContent['type'], string> = {
  movie: 'КИНОНАХОДКА',
  collection: 'КОЛЛЕКЦИЯ ИСТОРИЙ',
  wrapped: 'МОЙ КИНОГОД',
  achievement: 'МОЁ ДОСТИЖЕНИЕ',
  profile: 'КИНОПРОФИЛЬ',
};
export function shareCardDimensions(format: ShareCardFormat) {
  return { width: 1080, height: format === 'story' ? 1920 : 1350 };
}
/** Only ordinary public web links. No executable schemes, credentials or implicit external hosts. */
export function resolveShareUrl(value: string, origin: string) {
  if (!value || /[\u0000-\u0020\u007f\\]/.test(value) || value.startsWith('//'))
    return '';
  try {
    const url = new URL(value, origin);
    return ['http:', 'https:'].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url.href
      : '';
  } catch {
    return '';
  }
}
export function shareSocialLinks(url: string, title: string) {
  if (!resolveShareUrl(url, url)) return null;
  return {
    telegram: `https://t.me/share/url?${new URLSearchParams({ url, text: `${title} — moviemovie` })}`,
    vk: `https://vk.com/share.php?${new URLSearchParams({ url })}`,
  };
}
const graphemes = (value: string) =>
  [...new Intl.Segmenter('ru', { granularity: 'grapheme' }).segment(value)].map(
    (part) => part.segment,
  );
/** Bounded, Unicode-safe lines. Full titles stay available in the dialog and shared link. */
export function wrapShareText(value: string, limit: number, maxLines: number) {
  if (limit < 1 || maxLines < 1) return [];
  const chars = graphemes(value.replace(/\s+/g, ' ').trim());
  const lines: string[] = [];
  while (chars.length && lines.length < maxLines) {
    if (chars.length <= limit) {
      lines.push(chars.splice(0).join(''));
      break;
    }
    const last = lines.length === maxLines - 1;
    let cut = last ? limit - 1 : limit;
    if (!last) {
      const space = chars.slice(0, cut + 1).lastIndexOf(' ');
      if (space > limit / 2) cut = space;
    }
    lines.push(chars.splice(0, cut).join('').trimEnd() + (last ? '…' : ''));
    while (chars[0] === ' ') chars.shift();
  }
  return lines;
}
/** Self-contained SVG: only rasterized PNG data is embedded; never user markup or remote image URLs. */
export function renderShareCardSvg(
  content: ShareContent,
  options: {
    theme: ShareCardTheme;
    format: ShareCardFormat;
    url: string;
    posterData?: string;
    logoData?: string;
  },
) {
  const c = SHARE_CARD_THEMES[options.theme],
    { width, height } = shareCardDimensions(options.format);
  const story = options.format === 'story',
    x = story ? 220 : 300,
    y = story ? 260 : 200,
    w = story ? 640 : 480,
    h = story ? 960 : 720;
  const titleY = story ? 1348 : 997;
  const xml = escapeCardXml;
  const text = (
    value: string,
    tx: number,
    ty: number,
    size: number,
    color: string,
    weight = 500,
    centered = false,
  ) => {
    // Explicit line width also bounds unusually wide glyphs in long unbroken names.
    const length = Math.min(
      920,
      Math.max(size, graphemes(value).length * size * 0.61),
    );
    return `<text x="${tx}" y="${ty}" font-size="${size}" fill="${color}" font-weight="${weight}" ${centered ? `text-anchor="middle" textLength="${length}" lengthAdjust="spacingAndGlyphs"` : ''}>${xml(value)}</text>`;
  };
  const png = (data?: string) =>
    data?.startsWith('data:image/png;base64,') ? xml(data) : '';
  const poster = png(options.posterData),
    logo = png(options.logoData);
  let address = '';
  try {
    const url = new URL(options.url);
    address = `${url.host}${url.pathname}`;
  } catch {
    /* Invalid links are not printed. */
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs><radialGradient id="glow"><stop stop-color="${c.accent}" stop-opacity=".2"/><stop offset="1" stop-color="${c.background}" stop-opacity="0"/></radialGradient><clipPath id="poster"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="24"/></clipPath></defs>
  <rect width="${width}" height="${height}" fill="${c.background}"/>
  <circle cx="850" cy="${story ? 650 : 350}" r="800" fill="url(#glow)"/>
  <rect x="32" y="32" width="1016" height="${height - 64}" rx="28" fill="none" stroke="${c.muted}" stroke-opacity=".25"/>
  <g font-family="Arial, sans-serif">
  ${logo ? `<image href="${logo}" x="72" y="66" width="210" height="78" preserveAspectRatio="xMidYMid meet"/>` : text('moviemovie', 72, 112, 34, c.ink, 800)}
  ${text(SHARE_CONTENT_LABELS[content.type], 650, 112, 19, c.muted, 700)}
  <rect x="${x - 16}" y="${y - 16}" width="${w + 32}" height="${h + 32}" rx="34" fill="${c.panel}" stroke="${c.accent}" stroke-opacity=".4"/>
  ${poster ? `<image href="${poster}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" clip-path="url(#poster)"/>` : `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="24" fill="${c.panel}"/>${text('КИНО ОСТАЁТСЯ', 540, y + h / 2 - 25, 25, c.accent, 700, true)}${text('В ИСТОРИЯХ', 540, y + h / 2 + 25, 25, c.accent, 700, true)}`}
  ${wrapShareText(content.title, 32, 3)
    .map((line, i) => text(line, 540, titleY + i * 57, 44, c.ink, 800, true))
    .join('')}
  ${wrapShareText(content.subtitle || '', 62, 2)
    .map((line, i) =>
      text(line, 540, titleY + 166 + i * 30, 23, c.muted, 500, true),
    )
    .join('')}
  <path d="M72 ${height - 142}H1008" stroke="${c.muted}" stroke-opacity=".3"/>
  ${text('У КАЖДОГО СВОЁ КИНО', 72, height - 91, 19, c.accent, 700)}
  ${text(wrapShareText(address, 55, 1)[0] || 'moviemovie', 540, height - 51, 19, c.muted, 500, true)}
  </g></svg>`;
}
