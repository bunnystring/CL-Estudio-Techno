export const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
export const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export const ICON = {
  play: '<svg viewBox="0 0 24 24"><path d="M7 4l14 8-14 8z"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="2"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><rect x="5" y="4" width="5" height="16" rx="1"/><rect x="14" y="4" width="5" height="16" rx="1"/></svg>',
};

let toastTimer = 0;
export function toast(msg: string) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove('on'), 2600);
}

export function stepButtons(cls: string, attrs = ''): string {
  return Array.from({ length: 16 }, (_, i) =>
    `<button class="${cls}${i % 4 === 0 ? ' b' : ''}" data-i="${i}" ${attrs}aria-label="Paso ${i + 1}"></button>`).join('');
}
