import { save } from './save';

/** The painted interface parts, each cut out into its own picture. Styles use them as var(--k-NAME). */
const FILES = import.meta.glob('../assets/kit/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const URLS = Object.fromEntries(Object.entries(FILES).map(([k, v]) => [k.slice(k.lastIndexOf('/') + 1, -5), v]));
const pictures = new Map<string, HTMLImageElement>();

/** File name of a part. Team parts have a second version for the color-blind palette. */
const pick = (name: string) => (save.colorblind && URLS[`${name}-cb`] ? `${name}-cb` : name);
export const kitUrl = (name: string): string => URLS[pick(name)];
/** For drawing on a canvas. Null until it has loaded. */
export function kitImage(name: string): HTMLImageElement | null {
  const n = pick(name); let i = pictures.get(n); if (!i) { i = new Image(); i.src = URLS[n]; pictures.set(n, i); } return i.complete && i.naturalWidth ? i : null;
}
export function kit(name: string, cls = ''): HTMLElement { const e = document.createElement('i'); e.className = `kit k-${name} ${cls}`; e.style.backgroundImage = `var(--k-${name})`; e.setAttribute('aria-hidden', 'true'); return e; }
/** Fills in the style variables. Runs at start and when the color-blind setting changes. */
export function applyKit(): void { const s = document.documentElement.style; for (const n of Object.keys(URLS)) if (!n.endsWith('-cb')) s.setProperty(`--k-${n}`, `url("${URLS[pick(n)]}")`); for (const n of ['tug-you', 'tug-foe', 'tug-clash', 'vs', 'splat-you', 'splat-foe']) kitImage(n); }
