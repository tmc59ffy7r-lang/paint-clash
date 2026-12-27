import { ARENAS, type Arena } from '../data/arenas';
import { PAIRS, type Palette } from './pen';

export type Pair = [Palette, Palette];
type HSL = [number, number, number];
export function hsl(hex: string): HSL {
  const v = parseInt(hex.slice(1), 16), r = (v >> 16) / 255, g = ((v >> 8) & 255) / 255, b = (v & 255) / 255, hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, l = (hi + lo) / 2;
  const h = !d ? 0 : hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l];
}
export function hex([h, s, l]: HSL): string { const f = (n: number) => { const k = (n + h / 30) % 12, v = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0'); }; return `#${f(0)}${f(8)}${f(4)}`; }
/** All shades of a team color, worked out from the one color in arenas.json. */
export function shades(name: string, base: string, own: Partial<Palette> = {}): Palette {
  const [h, s, l] = hsl(base), to = (ds: number, dl: number) => hex([h, Math.min(1, s * ds), Math.max(0.05, Math.min(0.95, dl))]);
  return { name, base, light: to(1, l + (1 - l) * 0.52), dark: to(1.02, l * 0.72), deep: to(0.95, l * 0.42), floor: to(0.58, l * 0.9 + 0.04), floorDeep: to(0.6, l * 0.76), ...own };
}
const pairs = new Map<string, Pair>();
/** The two team colors of an arena. The only place where an arena becomes colors. The first arena has its hand-picked shades in theme.json. */
export function pairOf(a: Arena, colorblind = false): Pair {
  if (colorblind) return PAIRS.colorblind; if (a === ARENAS[0]) return PAIRS.classic;
  let p = pairs.get(a.id); if (!p) pairs.set(a.id, (p = [shades(`${a.id}-you`, a.colors[0], a.shades?.[0]), shades(`${a.id}-foe`, a.colors[1], a.shades?.[1])])); return p;
}
