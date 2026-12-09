/** Delegated, local focus treatment. Does not intercept clicks or trailer pointer events. */
export function connectCardSpotlight(group: HTMLElement, dwellMs = 220) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let selected: HTMLElement | null = null;
  const pointer = matchMedia('(hover: hover) and (pointer: fine)');
  const card = (target: EventTarget | null) => {
    const element = target instanceof Element ? target.closest<HTMLElement>('.film-card') : null;
    return element?.parentElement === group ? element : null;
  };
  const clear = () => {
    clearTimeout(timer);
    selected?.removeAttribute('data-spotlight');
    selected = null;
    group.removeAttribute('data-spotlight-active');
  };
  const select = (element: HTMLElement) => {
    clear();
    if (!element.isConnected || element.parentElement !== group) return;
    selected = element;
    element.setAttribute('data-spotlight', 'true');
    group.setAttribute('data-spotlight-active', 'true');
  };
  const over = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || !pointer.matches) return;
    const next = card(event.target);
    if (!next || next === card(event.relatedTarget)) return;
    // Keyboard focus keeps priority until it leaves the group.
    if (card(document.activeElement)?.matches(':focus-visible, :has(:focus-visible)')) return;
    clear();
    timer = setTimeout(() => select(next), dwellMs);
  };
  const out = (event: PointerEvent) => {
    if (card(event.target) === card(event.relatedTarget)) return;
    const focused = card(document.activeElement);
    if (focused?.matches(':focus-visible, :has(:focus-visible)')) select(focused);
    else clear();
  };
  const focus = (event: FocusEvent) => {
    const next = card(event.target);
    if (next?.matches(':focus-visible, :has(:focus-visible)')) select(next);
  };
  const blur = (event: FocusEvent) => { if (card(event.target) !== card(event.relatedTarget)) clear(); };
  const key = (event: KeyboardEvent) => { if (event.key === 'Escape') clear(); };
  group.addEventListener('pointerover', over);
  group.addEventListener('pointerout', out);
  group.addEventListener('focusin', focus);
  group.addEventListener('focusout', blur);
  group.addEventListener('keydown', key);
  window.addEventListener('blur', clear);
  document.addEventListener('visibilitychange', clear);
  document.addEventListener('scroll', clear, true);
  pointer.addEventListener('change', clear);
  return () => {
    clear();
    group.removeEventListener('pointerover', over);
    group.removeEventListener('pointerout', out);
    group.removeEventListener('focusin', focus);
    group.removeEventListener('focusout', blur);
    group.removeEventListener('keydown', key);
    window.removeEventListener('blur', clear);
    document.removeEventListener('visibilitychange', clear);
    document.removeEventListener('scroll', clear, true);
    pointer.removeEventListener('change', clear);
  };
}
