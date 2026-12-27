import type { Pair } from '../render/palettes';
import { hsl, hex } from '../render/palettes';
import { PAIRS, type Palette } from '../render/pen';
import { palettes } from './arenas';
import { save } from './save';

/** The painted interface parts, each cut out into its own picture. Styles use them as var(--k-NAME). */
const FILES = import.meta.glob('../assets/kit/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const URLS = Object.fromEntries(Object.entries(FILES).map(([k, v]) => [k.slice(k.lastIndexOf('/') + 1, -5), v]));
/** Parts in a team color. They are painted in the colors of the first arena and dyed for every other one; the color-blind pair has its own set. */
const TEAM = ['tug-you', 'tug-foe', 'tug-clash', 'plate-you', 'plate-foe', 'pool-you', 'pool-foe', 'splat-you', 'splat-foe', 'level-you', 'level-foe', 'victory-you', 'strip-you', 'defeat-foe'].filter((n) => URLS[n]);
const ON_CANVAS = ['tug-you', 'tug-foe', 'tug-clash', 'vs', 'splat-you', 'splat-foe'];
const pictures = new Map<string, HTMLImageElement>(), dyed = new Map<string, string>();

const pick = (name: string): string => (save.colorblind && URLS[`${name}-cb`] ? `${name}-cb` : name);
const key = (name: string, pair: Pair) => `${pair[0].name}/${name}`;
/** The address of a part in today's colors. Until its dyed version is ready this is the original. */
const url = (name: string): string => dyed.get(key(name, palettes())) ?? URLS[pick(name)];
function image(src: string): HTMLImageElement { let i = pictures.get(src); if (!i) { i = new Image(); i.src = src; pictures.set(src, i); } return i; }
/** For drawing on a canvas. Null until it has loaded. */
export function kitImage(name: string): HTMLImageElement | null { const i = image(url(name)); return i.complete && i.naturalWidth ? i : null; }
export function kit(name: string, cls = ''): HTMLElement { const e = document.createElement('i'); e.className = `kit k-${name} ${cls}`; e.style.backgroundImage = `var(--k-${name})`; e.setAttribute('aria-hidden', 'true'); return e; }

/** Moves one hue to another color and keeps all light, shadow and gold around it. */
function dye(d: Uint8ClampedArray, pair: Pair): void {
  const seen = new Map<number, number>(), jobs = [0, 1].map((s) => ({ from: hsl(PAIRS.classic[s].base), to: hsl(pair[s].base) }));
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue; const k = ((d[i] >> 2) << 12) | ((d[i + 1] >> 2) << 6) | (d[i + 2] >> 2); let c = seen.get(k);
    if (c === undefined) {
      const [h, s, l] = hsl('#' + ((1 << 24) | (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]).toString(16).slice(1)); c = -1;
      const j = s > 0.12 ? (h > 85 && h < 175 ? jobs[0] : h > 325 || h < 24 ? jobs[1] : null) : null;
      if (j) { const lit = l < j.from[2] ? (l / j.from[2]) * j.to[2] : 1 - ((1 - l) / (1 - j.from[2])) * (1 - j.to[2]), turn = h - j.from[0]; c = parseInt(hex([(j.to[0] + (((turn + 540) % 360) - 180) * 0.4 + 360) % 360, Math.min(1, (s / j.from[1]) * j.to[1]), lit]).slice(1), 16); }
      seen.set(k, c);
    }
    if (c >= 0) { d[i] = c >> 16; d[i + 1] = (c >> 8) & 255; d[i + 2] = c & 255; }
  }
}
async function prepare(pair: Pair, ready: (name: string) => void): Promise<void> {
  // All at once: the browser saves a picture only when it has a quiet moment, and one after the other that adds up.
  await Promise.all(TEAM.map(async (n) => {
    const k = key(n, pair); if (dyed.has(k)) return; const src = image(URLS[n]); try { await src.decode(); } catch { return; }
    const c = document.createElement('canvas'); c.width = src.naturalWidth; c.height = src.naturalHeight; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(src, 0, 0); const p = g.getImageData(0, 0, c.width, c.height); dye(p.data, pair); g.putImageData(p, 0, 0);
    const b = await new Promise<Blob | null>((r) => c.toBlob(r)); if (b && !dyed.has(k)) { const u = URL.createObjectURL(b); dyed.set(k, u); await image(u).decode().catch(() => {}); ready(n); }
  }));
}
const own = (p: Palette) => p.name === PAIRS.classic[0].name || p.name === PAIRS.colorblind[0].name;
/** Fills in the style variables. Runs at start and whenever the colors change. */
export function applyKit(): void {
  const s = document.documentElement.style, write = (names: string[]) => { for (const n of names) s.setProperty(`--k-${n}`, `url("${url(n)}")`); }, pair = palettes();
  write(Object.keys(URLS).filter((n) => !n.endsWith('-cb'))); for (const n of ON_CANVAS) kitImage(n);
  if (!own(pair[0])) void prepare(pair, (n) => { if (palettes()[0].name === pair[0].name) write([n]); });
}
