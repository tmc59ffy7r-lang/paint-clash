import type { CardId } from '../data';
import { restAnim } from '../render3/anim';
import { t } from '../text';
import { button, coins, drawPortrait, feedback, frames, h, liveCanvas, modal, palettes, svg } from './dom';
import { save } from './save';

const STAR = '<svg viewBox="0 0 64 64"><path d="M32 4l8.600 17.800 19.400 2.600-14.200 13.500 3.500 19.400L32 48 14.700 57.300l3.500-19.400L4 24.400l19.400-2.600z" fill="#ffc93c" stroke="#1b0f29" stroke-width="5" stroke-linejoin="round"/><path d="M32 13l5.500 12 12 1.700" fill="none" stroke="#fff3bf" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const CHECK = '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="27" fill="#35c25a" stroke="#1b0f29" stroke-width="5"/><path d="M19 33l9.500 9.500L46 24" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const TEAM: [CardId, number][] = [['needle', 0.92], ['bigBucket', 1.12], ['bristle', 0.95]];

/** The lesson was played to its end: a moment to be proud of, then home. "paid" = the coins that came with it, if any. */
export function graduate(paid: number, home: () => void): void {
  const calm = save.reducedMotion, pal = palettes()[0], W = Math.min(innerWidth, 460) - 36, H = Math.min(210, innerHeight * 0.25);
  const team = liveCanvas(W, H, (g, w, ht, time) => TEAM.forEach(([card, k], i) => {
    const n = Math.ceil(ht * 1.5), a = restAnim(), c = (time + 2.5 - i * 0.35) % 2.7; a.t = time; if (!calm && time > 0.6 && c < 0.9) a.cheer = 1 - c / 0.9;
    const q = stage(i, n); q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, n, n); drawPortrait(q, card, n, n, a, pal, i === 2, 0.51 * k); g.drawImage(q.canvas, w * (0.2 + i * 0.3) - n / 2, ht * 0.95 - n * 0.935);
  }));
  const spare: CanvasRenderingContext2D[] = []; function stage(i: number, n: number): CanvasRenderingContext2D { if (!spare[i]) { const c = document.createElement('canvas'); c.width = c.height = n; spare[i] = c.getContext('2d')!; } return spare[i]; }
  const list = h('div', 'glist', ...(['place', 'team', 'tower'] as const).map((k, i) => { const e = h('span', '', svg(CHECK), t(`graduate.${k}`)); e.style.setProperty('--i', String(i)); return e; }));
  const stars = h('div', 'gstars', ...[0, 1, 2].map((i) => { const e = svg(STAR) as unknown as HTMLElement; e.style.setProperty('--i', String(i)); return e; })), sky = h('canvas', 'gsky over');
  let left = false; const m = modal('grad', h('div', 'grays'), sky, h('div', 'gcol', stars, h('h1', '', h('span', '', t('graduate.tutorial')), t('graduate.done')), h('div', 'gteam', team), list, paid ? h('div', 'ggift', coins(`+${paid}`)) : null, button('btn go', () => { if (left) return; left = true; feedback.hush(); feedback.play('start'); home(); }, t('graduate.play'))));
  feedback.play('win'); feedback.buzz([40, 60, 40, 60, 90]);
  if (calm) return; for (const [s, k] of [[0.95, 0.9], [1.2, 1.05], [1.45, 1.2]]) setTimeout(() => { if (m.root.isConnected) { feedback.play('crown', { size: k }); feedback.buzz(18); } }, s * 1000);
  confetti(sky, [pal.base, pal.light, '#ffc93c', '#ffffff', '#ff6f9c', '#a77bff']);
}
interface Bit { x: number; y: number; vx: number; vy: number; a: number; va: number; w: number; c: string }
/** Two cannons from the lower corners, then a light rain that ends by itself. */
function confetti(cv: HTMLCanvasElement, colors: string[]): void {
  const g = cv.getContext('2d')!, bits: Bit[] = []; let time = 0, shots = 0, seen = false, rain = 0;
  frames((dt) => {
    if (!cv.isConnected) return !seen; seen = true; time += dt; const w = cv.clientWidth, ht = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (cv.width !== Math.round(w * d)) { cv.width = Math.round(w * d); cv.height = Math.round(ht * d); }
    const add = (x: number, y: number, vx: number, vy: number) => bits.push({ x, y, vx, vy, a: Math.random() * 6, va: (Math.random() - 0.5) * 14, w: 6 + Math.random() * 7, c: colors[(Math.random() * colors.length) | 0] });
    if (shots < 3 && time > 0.35 + shots * 0.5) { shots++; for (let i = 0; i < 40; i++) for (const s of [0, 1]) add(s * w, ht * 0.86, (s ? -1 : 1) * (60 + Math.random() * w * 1.05), -(ht * (0.75 + Math.random() * 0.75))); }
    if (time > 1.8 && time < 9 && (rain += dt * 14) > 1) { rain = 0; add(Math.random() * w, -10, (Math.random() - 0.5) * 50, 40); }
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, ht);
    for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.vx *= Math.exp(-dt * 1.3); b.vy = Math.min(150, b.vy * Math.exp(-dt * 0.9) + 620 * dt); b.x += b.vx * dt + Math.sin(time * 3 + b.a) * 0.5; b.y += b.vy * dt; b.a += b.va * dt; if (b.y > ht + 20) { bits.splice(i, 1); continue; } g.save(); g.translate(b.x, b.y); g.rotate(b.a * 0.4); g.scale(1, Math.cos(b.a)); g.fillStyle = b.c; g.fillRect(-b.w / 2, -b.w / 3, b.w, b.w * 0.66); g.restore(); }
    return time < 1 || time < 9 || bits.length > 0;
  });
}
