export type TelegramWidgetState = 'loading' | 'ready' | 'failed';
type CallbackHost = typeof globalThis & {
  MovieGoTelegramAuth?: (data: unknown) => void;
};
/** The widget supplies an untrusted signed payload. Only /api/auth verifies it. */
export function mountTelegramLogin(
  host: HTMLElement,
  botName: string,
  onAuth: (data: unknown) => void,
  onState: (state: TelegramWidgetState) => void,
) {
  const target = globalThis as CallbackHost;
  let disposed = false;
  const callback = (data: unknown) => {
    if (!disposed && target.MovieGoTelegramAuth === callback) onAuth(data);
  };
  target.MovieGoTelegramAuth = callback;
  const script = host.ownerDocument.createElement('script');
  script.async = true;
  script.src = 'https://telegram.org/js/telegram-widget.js?22';
  for (const [key, value] of Object.entries({
    'data-telegram-login': botName,
    'data-size': 'large',
    'data-radius': '12',
    'data-request-access': 'write',
    'data-userpic': 'false',
    'data-onauth': 'MovieGoTelegramAuth(user)',
  }))
    script.setAttribute(key, value);
  const timer = setTimeout(() => {
    if (!disposed) onState('failed');
  }, 8000);
  script.onload = () => {
    clearTimeout(timer);
    if (!disposed) onState(host.querySelector('iframe') ? 'ready' : 'failed');
  };
  script.onerror = () => {
    clearTimeout(timer);
    if (!disposed) onState('failed');
  };
  host.replaceChildren(script);
  return () => {
    disposed = true;
    clearTimeout(timer);
    script.onload = null;
    script.onerror = null;
    const ownsCallback = target.MovieGoTelegramAuth === callback;
    if (ownsCallback) delete target.MovieGoTelegramAuth;
    if (ownsCallback || host.contains(script)) host.replaceChildren();
  };
}
