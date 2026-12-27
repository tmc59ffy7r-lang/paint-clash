import { arenaAfter, arenaNumber, progressAt, type Arena } from '../data/arenas';
import { pairOf } from '../render/palettes';
import { t } from '../text';
import { h, kit } from './dom';
import { save } from './save';

const FILES = import.meta.glob('../assets/arenas/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const ART = Object.fromEntries(Object.entries(FILES).map(([k, v]) => [k.slice(k.lastIndexOf('/') + 1, -5), v]));
/** The painted model of an arena. */
export function diorama(a: Arena, now = false): HTMLImageElement { const e = h('img', 'dio'); e.src = ART[a.id]; e.alt = ''; e.width = 720; e.height = 780; e.draggable = false; e.decoding = 'async'; if (!now) e.loading = 'lazy'; return e; }
/** The way from this arena to the next, with the numbers. */
export function progress(n: number, a: Arena): HTMLElement { const next = arenaAfter(a), fill = h('i'); fill.style.width = `${progressAt(n, a) * 100}%`; return h('span', 'aprog', kit('cup'), h('span', 'abar', fill, h('em', '', next ? t('arena.progress', { have: n, need: next.trophies }) : String(n)))); }
export const nameOf = (a: Arena): string => t(`arena.${a.id}.name`);
export const numberOf = (a: Arena): string => t('arena.number', { n: arenaNumber(a) });
/** Sets --c1 and --c2 (both sides) for everything inside. */
export function tinted<E extends HTMLElement>(e: E, a: Arena): E { const [p, q] = pairOf(a, save.colorblind); for (const [k, v] of [['c1', p.base], ['c1l', p.light], ['c1d', p.dark], ['c1p', p.deep], ['c2', q.base], ['c2l', q.light], ['c2d', q.dark]]) e.style.setProperty(`--${k}`, v); return e; }
