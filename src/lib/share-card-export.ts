import { shareCardDimensions, type ShareCardFormat } from './share-card';

async function loadImage(url: string, signal: AbortSignal) {
  signal.throwIfAborted();
  const image = new Image();
  image.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    const finish = (error?: Error | DOMException) => {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      image.onload = null;
      image.onerror = null;
      if (error) {
        image.src = '';
        reject(error);
      } else resolve();
    };
    const abort = () => finish(new DOMException('Aborted', 'AbortError'));
    const timer = setTimeout(() => finish(new Error('Image timed out')), 6500);
    image.onload = () => finish();
    image.onerror = () => finish(new Error('Image unavailable'));
    signal.addEventListener('abort', abort, { once: true });
    image.src = url;
  });
  signal.throwIfAborted();
  return image;
}

/** CORS-approved images are rasterized before embedding. No remote SVG/HTML enters the export. */
export async function shareImageData(
  url: string,
  signal: AbortSignal,
): Promise<string> {
  const image = await loadImage(url, signal);
  const scale = Math.min(
    1,
    900 / image.naturalWidth,
    1300 / image.naturalHeight,
  );
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas unavailable');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}

export async function shareCardPng(
  svg: string,
  format: ShareCardFormat,
  signal: AbortSignal,
): Promise<Blob> {
  signal.throwIfAborted();
  const url = URL.createObjectURL(
    new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
  );
  try {
    const image = await loadImage(url, signal);
    const { width, height } = shareCardDimensions(format);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas unavailable');
    context.drawImage(image, 0, 0, width, height);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (value) =>
          value ? resolve(value) : reject(new Error('PNG unavailable')),
        'image/png',
      ),
    );
    signal.throwIfAborted();
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}
