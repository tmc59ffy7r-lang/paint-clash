import { CARDS, CLASSES, type CardId, type Rarity, type UnitClass } from '../data';
import { Feedback } from '../audio/feedback';
import { photoFine, photograph } from '../render3/portrait';
import { PAIRS, type Palette } from '../render/pen';
import { restAnim, type Anim } from '../render3/anim';
import { t } from '../text';
import { kit } from './kit';
import { save } from './save';

export const feedback = new Feedback();
export const palettes = (): [Palette, Palette] => PAIRS[save.colorblind ? 'colorblind' : 'classic'];

type Kid = Node | string | null | undefined | false;
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); if (cls) e.className = cls; for (const k of kids) if (k) e.append(k); return e;
}
export function button(cls: string, on: () => void, ...kids: Kid[]): HTMLButtonElement {
  const b = h('button', cls, ...kids); b.type = 'button'; b.addEventListener('click', () => { feedback.unlock(); feedback.play('tap'); on(); }); return b;
}
export { kit };
export function svg(markup: string, cls = 'ico'): HTMLElement { const s = h('span', cls); s.innerHTML = markup; s.setAttribute('aria-hidden', 'true'); return s; }

const S = 'stroke="#2b1b3d" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"';
export const ICON = {
  aim: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="2.6"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/><path d="M12 1v6M12 17v6M1 12h6M17 12h6" stroke="currentColor" stroke-width="2.6"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><path d="M7 10V7a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="3"/><rect x="4" y="10" width="16" height="11" rx="3" fill="currentColor"/><circle cx="12" cy="15.5" r="2" fill="#2b1b3d"/></svg>',
  gem: `<svg viewBox="0 0 24 24"><path d="M6.4 3.6h11.2l4.6 6L12 21.4 1.8 9.6z" fill="#35c9ff" ${S}/><path d="M6.4 3.6 8 9.6h8l1.6-6z" fill="#c9f6ff"/><path d="M1.8 9.6H8l4 11.8z" fill="#1c9fe6"/><path d="M22.2 9.6H16l-4 11.8z" fill="#1577c4"/><path d="m6.4 3.6-4.6 6H8z" fill="#7fe4ff"/><path d="m5.6 7.4 1.6-2.2" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/><path d="M6.4 3.6h11.2l4.6 6L12 21.4 1.8 9.6z" fill="none" ${S}/></svg>`,
  coin: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" fill="#ffc93c" ${S}/><path d="M12 6.5c1.4 2.4 4 3.6 4 6.4a4 4 0 0 1-8 0c0-2.8 2.6-4 4-6.4z" fill="#e09a1c"/></svg>`,
  gear: `<svg viewBox="0 0 24 24"><path d="M10.3 2.5h3.4l.6 2.7 2 .9 2.4-1.5 2.4 2.4-1.5 2.4.9 2 2.7.6v3.400l-2.7.6-.9 2 1.5 2.4-2.4 2.4-2.4-1.5-2 .9-.6 2.700h-3.400l-.6-2.7-2-.9-2.4 1.5-2.4-2.4 1.5-2.4-.9-2-2.7-.6v-3.400l2.7-.6.9-2-1.5-2.4 2.4-2.4 2.4 1.5 2-.9z" transform="translate(1.3 .4) scale(.89)" fill="#fff4dd" ${S}/><circle cx="12" cy="12.3" r="3.2" fill="#b79bff" ${S}/></svg>`,
  bot: `<svg viewBox="0 0 24 24"><path d="M12 6V3" ${S}/><circle cx="12" cy="2.8" r="1.6" fill="#ffc93c"/><rect x="3.5" y="6.5" width="17" height="13" rx="4" fill="#dfe4ee" ${S}/><circle cx="9" cy="12.5" r="1.9" fill="#2b1b3d"/><circle cx="15" cy="12.5" r="1.9" fill="#2b1b3d"/><path d="M9.5 16.300h5" ${S}/></svg>`,
  pause: `<svg viewBox="0 0 24 24"><rect x="5" y="4" width="5" height="16" rx="1.5" fill="#fff4dd"/><rect x="14" y="4" width="5" height="16" rx="1.5" fill="#fff4dd"/></svg>`,
  shop: `<svg viewBox="0 0 24 24"><path d="M4 10v10h16V10" fill="#fff4dd" ${S}/><path d="M3 4h18l1 5a3.3 3.3 0 0 1-6.6.4A3.4 3.4 0 0 1 12 12a3.4 3.4 0 0 1-3.4-2.600A3.3 3.3 0 0 1 2 9z" fill="#ff8570" ${S}/><rect x="9.5" y="14" width="5" height="6" fill="#ffc93c" ${S}/></svg>`,
  battle: `<svg viewBox="0 0 24 24"><path d="M3 21l8.5-8.5" stroke="#2b1b3d" stroke-width="6" stroke-linecap="round"/><path d="M3 21l8.5-8.5" stroke="#d99a5b" stroke-width="2.6" stroke-linecap="round"/><path d="M10 9l5 5 3-1.500c4-2.5 4-7 3.5-10-3-.5-7.5-.5-10 3.500z" fill="#35c25a" ${S}/><path d="M9 10l5 5" stroke="#2b1b3d" stroke-width="5" stroke-linecap="round"/><path d="M9 10l5 5" stroke="#dfe4ee" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  cards: `<svg viewBox="0 0 24 24"><rect x="3" y="5" width="11" height="15" rx="2.5" transform="rotate(-12 8 12)" fill="#ff9d8d" ${S}/><rect x="9.5" y="4" width="11.5" height="16" rx="2.5" transform="rotate(8 15 12)" fill="#fff4dd" ${S}/><path d="M15.5 8c1 1.7 2.8 2.6 2.8 4.500a2.8 2.8 0 0 1-5.6 0c0-1.9 1.8-2.8 2.8-4.500z" fill="#35c25a"/></svg>`,
  drop: `<svg viewBox="0 0 24 28"><path d="M12 2c2 6 9.5 8.5 9.5 15.500a9.5 9.5 0 0 1-19 0C2.5 10.5 10 8 12 2z" fill="#ffc93c" ${S}/><path d="M6.5 16c0 3 1.5 5 3.5 6" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".85"/></svg>`,
  home: '<svg viewBox="0 0 24 24"><path d="M12 2.6 1.8 11.4l2 2.2L5 12.6V21h5.4v-5.6h3.2V21H19v-8.4l1.2 1 2-2.2z" fill="#fff" stroke="#2b1b3d" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  offline: '<svg viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round"><path d="M2.5 9.5a14 14 0 0 1 5-3.2M21.5 9.5a14 14 0 0 0-9-3.9M6 13.6a9 9 0 0 1 4-2.2M18 13.6a9 9 0 0 0-2.4-1.6M9.5 17a4 4 0 0 1 5 0M4 3l16 18"/></g></svg>',
  close: `<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="#2b1b3d" stroke-width="4" stroke-linecap="round"/></svg>`,
  friends: `<svg viewBox="0 0 24 24"><circle cx="16.5" cy="8" r="3.600" fill="#ff9d8d" ${S}/><path d="M11 20c0-4 2-6.500 5.500-6.500S22 16 22 20z" fill="#ff9d8d" ${S}/><circle cx="8.500" cy="8.500" r="4.200" fill="#35c25a" ${S}/><path d="M2 21c0-4.500 2.500-7 6.500-7s6.500 2.500 6.500 7z" fill="#35c25a" ${S}/></svg>`,
  globe: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.500" fill="#8fd0ff" ${S}/><path d="M5 6.500c3 0 5 1 5 3s-3 2-3 4 2 2 2 4-1 2-1 3M14 3c-1 2 0 3.500 2 4s4 0 5 2M21 14c-2-1-5-1-5 1.500s2 2 1 4.500" fill="#35c25a" stroke="#2b1b3d" stroke-width="1.800" stroke-linejoin="round"/></svg>`,
  whatsapp: `<svg viewBox="0 0 24 24"><path d="M12 2.500a9.500 9.500 0 0 0-8.200 14.300L2.500 21.500l4.800-1.300A9.500 9.500 0 1 0 12 2.500z" fill="#fff"/><path d="M8.300 7.200c.5-.5 1.100-.3 1.400.4l.5 1.200c.2.500 0 .900-.4 1.300-.3.300-.3.500-.1.900.8 1.400 1.800 2.300 3.200 2.900.4.200.6.100.9-.2.400-.5.700-.8 1.300-.5l1.200.6c.6.300.8.700.5 1.400-.5 1.100-1.500 1.600-2.700 1.500-3.300-.4-6.700-3.900-7-7-.1-1 .400-1.800 1.200-2.500z" fill="#128c4b"/></svg>`,
  qr: `<svg viewBox="0 0 24 24" fill="none" stroke="#2b1b3d" stroke-width="2.600"><rect x="3" y="3" width="7" height="7" rx="1.500"/><rect x="14" y="3" width="7" height="7" rx="1.500"/><rect x="3" y="14" width="7" height="7" rx="1.500"/><path d="M14 14h3v3M21 14v3M14 21h3M20.500 20.500v.5"/></svg>`,
  scan: `<svg viewBox="0 0 24 24" fill="none" stroke="#2b1b3d" stroke-width="2.800" stroke-linecap="round"><path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3M6 12h12"/></svg>`,
  tower: `<svg viewBox="0 0 24 28"><path d="M7 19l-2.500 7M17 19l2.500 7M12 19v7" fill="none" stroke="#2b1b3d" stroke-width="3" stroke-linecap="round"/><path class="jar" d="M5 8h14l-1 12H6z"/><path class="lvlp" d="M5 8h14l-1 12H6z"/><path d="M5 8h14l-1 12H6z" fill="none" stroke="#2b1b3d" stroke-width="2.200" stroke-linejoin="round"/><path class="cap" d="M2.500 8.500C7 7.500 10 5 12 1.500 14 5 17 7.500 21.500 8.500z" stroke="#2b1b3d" stroke-width="2.200" stroke-linejoin="round"/><circle cx="9.600" cy="13" r="1.500" fill="#2b1b3d"/><circle cx="14.400" cy="13" r="1.500" fill="#2b1b3d"/><path class="xx" d="M4 5l16 18M20 5L4 23" fill="none" stroke="#fff" stroke-width="3.200" stroke-linecap="round"/></svg>`,
  trophy: `<svg viewBox="0 0 24 24"><path d="M6 5H2.500c0 4 1.500 6.500 5 7M18 5h3.500c0 4-1.500 6.500-5 7" fill="none" stroke="#2b1b3d" stroke-width="4"/><path d="M6 5H2.500c0 4 1.500 6.500 5 7M18 5h3.500c0 4-1.500 6.500-5 7" fill="none" stroke="#ffb01f" stroke-width="1.800"/><path d="M5.500 2h13c.4 7-1.300 12-6.500 12.500C6.800 14 5.100 9 5.500 2z" fill="#ffc93c" ${S}/><path d="M10.500 14.500h3V18h3.500v4H7v-4h3.500z" fill="#e08a12" ${S}/><path d="M8.300 4.500c0 3 .5 5 1.700 6.500" fill="none" stroke="#fff3c0" stroke-width="1.800" stroke-linecap="round"/></svg>`,
  me: `<svg viewBox="0 0 24 24"><path d="M3 22c0-6 3.500-9 9-9s9 3 9 9z" fill="#35c25a" ${S}/><circle cx="12" cy="7.500" r="5" fill="#ffe0b8" ${S}/></svg>`,
  crown: `<svg viewBox="0 0 24 24"><path d="M3 18L2 7l5.5 4L12 4l4.5 7L22 7l-1 11z" fill="#ffc93c" ${S}/></svg>`,
};

const W = 'fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"';
/** Class badges and stat icons. They take the text color of whatever they sit in. */
export const CLASS_ICON: Record<UnitClass, string> = {
  tank: '<svg viewBox="0 0 24 24"><path d="M12 2.500c3 2 5.500 2.700 8.500 2.700.6 8-2.200 13.500-8.500 16.300C5.700 18.700 2.900 13.200 3.500 5.200 6.500 5.200 9 4.500 12 2.500z" fill="currentColor"/></svg>',
  melee: `<svg viewBox="0 0 24 24"><path d="M20.500 3.500L10 14M5.500 11l7.500 7.500M8.500 15.500l-5 5" ${W} stroke-width="3.600"/></svg>`,
  ranged: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="6" ${W}/><path d="M12 2v5M12 17v5M2 12h5M17 12h5" ${W}/></svg>`,
  support: '<svg viewBox="0 0 24 24"><path d="M12 21C5 16 2 12 2 8a5.300 5.300 0 0 1 10-2.500A5.300 5.300 0 0 1 22 8c0 4-3 8-10 13zM10.500 7.500v3h-3v3h3v3h3v-3h3v-3h-3v-3z" fill="currentColor" fill-rule="evenodd"/></svg>',
  building: '<svg viewBox="0 0 24 24"><path d="M3 21V9l3 2V6l3.500 2.500L12 3l2.500 5.500L18 6v5l3-2v12h-6v-5H9v5z" fill="currentColor"/></svg>',
  spell: '<svg viewBox="0 0 24 24"><path d="M12 1.500l2.600 7.900 7.900 2.600-7.900 2.600L12 22.500l-2.600-7.900L1.500 12l7.900-2.600z" fill="currentColor"/></svg>',
};
export const STAT_ICON: Record<string, string> = {
  hp: '<svg viewBox="0 0 24 24"><path d="M12 21C5 16 2 12 2 8a5.300 5.300 0 0 1 10-2.500A5.300 5.300 0 0 1 22 8c0 4-3 8-10 13z" fill="currentColor"/></svg>',
  damage: '<svg viewBox="0 0 24 24"><path d="M12 1l2.500 6L20 4l-1.500 6L24 12l-5.500 2L20 20l-5.500-3L12 23l-2.500-6L4 20l1.500-6L0 12l5.500-2L4 4l5.500 3z" fill="currentColor"/></svg>',
  range: `<svg viewBox="0 0 24 24"><path d="M2 12h20M6.500 7L2 12l4.500 5M17.500 7L22 12l-4.500 5" ${W}/></svg>`,
  speed: `<svg viewBox="0 0 24 24"><path d="M4 5l7 7-7 7M12.500 5l7 7-7 7" ${W} stroke-width="3.600"/></svg>`,
  interval: `<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8.500" ${W}/><path d="M12 8.500V13l3 2M9 1.800h6" ${W}/></svg>`,
  siege: `<svg viewBox="0 0 24 24"><path d="M2 20h20M5 16l3-5 3 4 3-7 5 8M12 3v3M18 4l-2 3M6 4l2 3" ${W} stroke-width="2.800"/></svg>`,
  paint: '<svg viewBox="0 0 24 24"><path d="M12 2c2 5 8 8 8 13a8 8 0 0 1-16 0c0-5 6-8 8-13z" fill="currentColor"/></svg>',
  radius: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.500" ${W}/><path d="M12 12h9" ${W}/></svg>`,
  duration: `<svg viewBox="0 0 24 24"><path d="M6 2.500h12M6 21.500h12M7 3c0 5 10 6 10 9s-10 4-10 9M17 3c0 5-10 6-10 9s10 4 10 9" ${W} stroke-width="2.600"/></svg>`,
  slow: `<svg viewBox="0 0 24 24"><path d="M12 2v20M3.500 7l17 10M20.500 7l-17 10" ${W}/></svg>`,
  shield: '<svg viewBox="0 0 24 24"><path d="M12 2.500c3 2 5.500 2.700 8.500 2.700.6 8-2.200 13.500-8.500 16.300C5.700 18.700 2.900 13.200 3.500 5.200 6.500 5.200 9 4.500 12 2.500z" fill="currentColor"/></svg>',
};
export const fmt = (n: number) => String(Math.round(n * 10) / 10);
/** Colored pill or badge for a class. */
export function classTag(cls: UnitClass, label = true): HTMLElement { const e = h('span', `cls${label ? '' : ' only'}`, svg(CLASS_ICON[cls]), label ? t(`classes.${cls}.name`) : null); e.style.setProperty('--cls', CLASSES[cls].color); if (!label) e.setAttribute('aria-label', t(`classes.${cls}.name`)); return e; }

/** 12,450 and 641K: always short enough for its frame. */
export const short = (n: number): string => (n < 1e5 ? n.toLocaleString('en-US') : n < 1e6 ? `${Math.floor(n / 1e3)}K` : `${(Math.floor(n / 1e4) / 100).toFixed(2)}M`);
export function coins(n: number | string, cls = ''): HTMLElement { return h('span', `coins ${cls}`, kit('coin', 'ico'), h('b', '', String(n))); }

export function gems(n: number | string, cls = ''): HTMLElement { return h('span', `coins gems ${cls}`, kit('gem', 'ico'), h('b', '', String(n))); }

const DPR = () => Math.min(3, window.devicePixelRatio || 1);
/** Draws a card picture. Swarms show as a gang. "flip" looks the other way. */
export function drawPortrait(g: CanvasRenderingContext2D, card: CardId, w: number, ht: number, anim: Anim, pal = palettes()[0], flip = false, zoom = 1): void {
  const d = CARDS[card], s = Math.min(w, ht) * 1.06 * zoom, x = (w - s) / 2, y = ht - s * 1.0, yaw = flip ? -0.42 : 0.3, one = (px: number, py: number, k: number, p: number) => photograph(g, card, pal, x + (px * s) - (k * s) / 2, y + py * s - k * s, k * s, { ...anim, t: anim.t + p, step: anim.step + p }, yaw, d.flying, d.kind === 'building');
  if (card === 'droplets') for (const [ox, oy, k, p] of [[0.22, 0.6, 0.5, 1], [0.5, 0.54, 0.5, 2.2], [0.79, 0.6, 0.5, 5.2], [0.23, 0.95, 0.58, 3.1], [0.78, 0.95, 0.58, 4.4], [0.5, 1.0, 0.64, 0.3]]) one(ox, oy, k, p);
  else if (d.count === 2) for (const [ox, oy, k, p] of [[0.29, 0.86, 0.72, 1.4], [0.7, 1.02, 0.8, 0.3]]) one(ox, oy, k, p);
  else if (d.count > 1) for (const [ox, oy, k, p] of [[0.25, 0.66, 0.6, 1], [0.76, 0.6, 0.6, 2.2], [0.5, 1.02, 0.76, 0.3]]) one(ox, oy, card === 'quills' ? k * 1.25 : k, p);
  else one(0.5, 1, 1, 0);
}
const still = new Map<string, HTMLCanvasElement>();
export function portrait(card: CardId, w: number, ht: number): HTMLCanvasElement {
  const c = h('canvas', 'portrait'), d = DPR(); c.width = Math.round(w * d); c.height = Math.round(ht * d);
  const key = [card, c.width, c.height, palettes()[0].name].join(); let q = still.get(key); if (!q) { q = h('canvas'); q.width = c.width; q.height = c.height; const a = restAnim(); a.t = 0.55; drawPortrait(q.getContext('2d')!, card, c.width, c.height, a); still.set(key, q); } c.getContext('2d')!.drawImage(q, 0, 0); return c;
}
/** The light behind a character on its card, by rarity. */
const GLOW: Record<Rarity, string> = { uncommon: '#e4ecff', common: '#8accff', rare: '#ffb866', epic: '#e59bff', legendary: '#ffe08a' };
const drawn = new Map<string, HTMLCanvasElement>();
interface Order { card: CardId; w: number; ht: number; key: string; for: HTMLCanvasElement[] }
/** Pictures still to be taken: what is on the screen comes first, the rest is done bit by bit in quiet moments.
 * The slower the phone, the longer the pauses; where a picture takes really long, only what is on the screen is made. */
const orders = new Map<string, Order>(); let working = false, rested = 0, took = 0, began = 0;
function work(): void {
  if (document.getElementById('boot')) { setTimeout(work, 200); return; } // nothing may disturb the opening
  const t0 = performance.now(); if (began) { took = took ? took * 0.6 + (t0 - began) * 0.4 : t0 - began; began = 0; } // measured up to the next frame, so the graphics chip's share counts
  const list = [...orders.values()], seen = (o: Order) => o.for.some((c) => c.isConnected && !c.closest('[data-idle]'));
  do { let o = list.find(seen); if (!o) { if (took > 90 || t0 - rested < Math.max(160, took * 14) || document.querySelector('.battle, .modal')) { if (took > 90) { setTimeout(work, 250); return; } break; } rested = performance.now(); o = list[0]; } if (!o) break; began ||= t0; list.splice(list.indexOf(o), 1); orders.delete(o.key);
    const q = h('canvas'); q.width = o.w; q.height = o.ht; drawFine(q.getContext('2d')!, o.card, o.w, o.ht); drawn.set(o.key, q); for (const c of o.for) { c.getContext('2d')!.drawImage(q, 0, 0); c.classList.remove('soon'); }
  } while (performance.now() - t0 < 7);
  if (orders.size) requestAnimationFrame(work); else working = false;
}
/** The picture itself: 174 wide, 163 high. Groups are one character several times. */
function drawFine(g: CanvasRenderingContext2D, card: CardId, w: number, ht: number): void {
  const d = CARDS[card], s = w, one = h('canvas'), q = one.getContext('2d')!; one.width = one.height = s; photoFine(q, card, palettes()[0], GLOW[d.rarity], 0, 0, s); g.imageSmoothingQuality = 'high';
  const put = (x: number, y: number, k: number, dark = 0) => { const z = s * k, px = x * w - z / 2, py = y * ht - z * 0.5; if (!dark) { g.drawImage(one, px, py, z, z); return; } const c = h('canvas'), e = c.getContext('2d')!; c.width = c.height = Math.max(1, Math.round(z)); e.imageSmoothingQuality = 'high'; e.drawImage(one, 0, 0, c.width, c.height); e.globalCompositeOperation = 'source-atop'; e.fillStyle = `rgba(30,12,60,${dark})`; e.fillRect(0, 0, c.width, c.height); g.drawImage(c, px, py); };
  if (card === 'droplets') { for (const [x, y, k, n] of [[0.2, 0.34, 0.44, 0.34], [0.8, 0.34, 0.44, 0.34], [0.5, 0.26, 0.44, 0.3], [0.17, 0.72, 0.54, 0.12], [0.83, 0.72, 0.54, 0.12]]) put(x, y, k, n); put(0.5, 0.68, 0.8); }
  else if (d.count === 2) { put(0.28, 0.42, 0.72, 0.26); put(0.62, 0.58, 0.98); } else if (d.count > 2) { put(0.22, 0.36, 0.62, 0.28); put(0.8, 0.36, 0.62, 0.28); put(0.5, 0.62, 0.92); } else put(0.5, 0.52, 1);
}
/** The detailed picture of a card. Taking one costs a moment, so new ones are made one after another while the screen stays quick. */
export function cardPicture(card: CardId): HTMLCanvasElement {
  const c = h('canvas', 'portrait art'), d = DPR(), w = (c.width = Math.round(98 * d)), ht = (c.height = Math.round((98 * d * 163) / 174)), key = [card, w, palettes()[0].name].join(), had = drawn.get(key); if (had) { c.getContext('2d')!.drawImage(had, 0, 0); return c; }
  c.classList.add('soon'); const o = orders.get(key); if (o) o.for.push(c); else orders.set(key, { card, w, ht, key, for: [c] }); if (!working) { working = true; requestAnimationFrame(work); } return c;
}
/** A canvas that keeps animating while it is on the page. */
export function liveCanvas(w: number, ht: number, draw: (g: CanvasRenderingContext2D, w: number, h: number, t: number) => void): HTMLCanvasElement {
  const c = h('canvas', 'live'), d = Math.min(2, DPR()); c.width = Math.round(w * d); c.height = Math.round(ht * d); c.style.width = w + 'px'; c.style.height = ht + 'px';
  const g = c.getContext('2d')!; const t0 = performance.now(); let seen = false;
  const loop = () => { if (!c.isConnected) { if (seen) return; } else { seen = true; if (c.offsetParent && !c.closest('[data-idle]')) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); draw(g, c.width, c.height, (performance.now() - t0) / 1000); } } requestAnimationFrame(loop); };
  requestAnimationFrame(loop); return c;
}
export interface CardOpts { /** In battle: the whole character, quiet and quick to read. */ plain?: boolean; level?: boolean; badge?: boolean; w?: number }
export function cardEl(card: CardId, o: CardOpts = {}): HTMLElement {
  const def = CARDS[card], e = h('div', `card r-${def.rarity}`); e.dataset.card = card; e.style.setProperty('--cls', CLASSES[def.cls].color);
  const face = h('div', 'face', o.plain ? portrait(card, 78, 78) : cardPicture(card)); if (o.plain) e.classList.add('plain');
  e.append(face, h('div', 'cost', kit('drop', 'dropico'), h('b', '', String(def.cost))), h('div', 'cname', t(`card.${card}.name`)), classTag(def.cls, false));
  // Better cards carry more light: a sheen, then a glow with sparks, then a turning ring of rays.
  const lux = { uncommon: [], common: ['sheen'], rare: ['aura', 'sheen'], epic: ['aura', 'sheen', 'spk a', 'spk b'], legendary: ['aura', 'halo', 'sheen', 'foil', 'spk a', 'spk b', 'spk c'] }[def.rarity]; e.append(...lux.map((k) => h('i', k)));
  if (o.level) e.append(h('div', 'lvl', String(save.levels[card])));
  return e;
}
/** Runs once per frame until it returns false. */
export function frames(fn: (dt: number, t: number) => boolean | void): void { let last = performance.now(); const t0 = last; const loop = (n: number) => { const dt = Math.min(0.05, (n - last) / 1000); last = n; if (fn(dt, (n - t0) / 1000) !== false) requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
export function modal(cls: string, ...kids: Kid[]): { root: HTMLElement; close: () => void } {
  const root = h('div', `modal ${cls}`, ...kids); document.getElementById('app')!.append(root); requestAnimationFrame(() => root.classList.add('on'));
  return { root, close: () => { root.classList.remove('on'); root.style.pointerEvents = 'none'; setTimeout(() => root.remove(), 220); } };
}
export function toast(text: string): void { document.querySelector('.toast')?.remove(); const e = h('div', 'toast', text); document.getElementById('app')!.append(e); setTimeout(() => e.remove(), 1700); }
