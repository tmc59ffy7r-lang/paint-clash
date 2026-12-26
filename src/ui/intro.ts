import type { CardId } from '../data';
import { INK, type Palette } from '../render/pen';
import { restAnim, type Anim } from '../render3/anim';
import { t } from '../text';
import { button, cardEl, classTag, drawPortrait, h, kit, liveCanvas, modal, palettes } from './dom';

type G = CanvasRenderingContext2D;
let sheet: HTMLCanvasElement | null = null;
/** Portraits reset the canvas transform, so they are drawn on a spare canvas first. x, y = feet. */
function actor(g: G, card: CardId, x: number, y: number, size: number, a: Anim, pal: Palette, flip = false, alpha = 1): void {
  const n = Math.ceil(size * 2.2); if (!sheet || sheet.width !== n) { sheet = document.createElement('canvas'); sheet.width = sheet.height = n; }
  const q = sheet.getContext('2d')!; q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, n, n);
  drawPortrait(q, card, n, n, a, pal, flip, 0.51); g.globalAlpha = alpha; g.drawImage(sheet, x - n / 2, y - n * 0.935); g.globalAlpha = 1;
}
function floor(g: G, w: number, ht: number, border: (x: number) => number): void {
  const [you, foe] = palettes(), r = ht * 0.07;
  g.save(); g.beginPath(); g.roundRect(3, 3, w - 6, ht - 6, r); g.clip(); g.fillStyle = foe.floor; g.fillRect(0, 0, w, ht);
  g.beginPath(); g.moveTo(0, ht); for (let x = 0; x <= w; x += 4) g.lineTo(x, border(x)); g.lineTo(w, ht); g.closePath(); g.lineWidth = 5; g.strokeStyle = INK; g.stroke(); g.fillStyle = you.floor; g.fill(); g.restore();
  g.beginPath(); g.roundRect(3, 3, w - 6, ht - 6, r); g.lineWidth = 6; g.strokeStyle = INK; g.stroke();
}
const wave = (x: number, w: number, time: number) => Math.sin((x / w) * 17 + time) * 5 + Math.sin((x / w) * 7 - time * 0.7) * 6;
/** Walk, then hit in a loop. */
function fighter(time: number, wind = 0.42, every = 1.7): Anim { const a = restAnim(); a.t = time; a.stance = 1; const c = time % every; if (c < wind) a.wind = c / wind; else if (c < wind + 0.6) a.rel = (c - wind) / 0.6; return a; }
const walking = (time: number, pace = 8): Anim => { const a = restAnim(); a.t = time; a.walk = 1; a.step = time * pace; return a; };

function goal(w: number, ht: number): HTMLElement {
  return liveCanvas(w, ht, (g, cw, ch, time) => {
    const k = (time % 6) / 6, push = 0.5 + 0.42 * Math.sin(Math.min(1, k * 1.25) * Math.PI * 0.5), y0 = ch * (1 - push * 0.98) + ch * 0.02;
    const at = [0.18, 0.5, 0.79], lead = (x: number) => at.reduce((s, p) => s + Math.exp(-(((x / cw - p) / 0.07) ** 2)), 0) * ch * 0.05;
    floor(g, cw, ch, (x) => y0 + wave(x, cw, time * 1.5) + ch * 0.05 - lead(x));
    // The enemy tower runs empty, bursts, and stands again when the loop restarts.
    { const a = restAnim(); a.t = time; a.swell = Math.max(0, 1 - k * 1.5); if (k < 0.66 && time % 0.7 < 0.2) a.hit = 0.8; if (k > 0.66) a.death = Math.min(1, (k - 0.66) * 7); actor(g, 'tower', cw * 0.5, ch * 0.52, ch * 0.29, a, palettes()[1]); }
    for (const [i, c] of (['bristle', 'bigBucket', 'sponge'] as CardId[]).entries()) actor(g, c, cw * at[i], Math.max(ch * (i === 1 ? 0.92 : 0.8), y0 + ch * 0.26), ch * 0.36, k > 0.12 && k < 0.68 ? fighter(time + i * 0.4, 0.42, 1.4) : walking(time + i, c === 'bigBucket' ? 4 : 8), palettes()[0]);
  });
}
function cards(w: number, ht: number): HTMLElement {
  const scene = liveCanvas(w, ht, (g, cw, ch, time) => { const c = time % 3; floor(g, cw, ch, (x) => ch * 0.36 + wave(x, cw, time)); if (c > 1.35) { const a = c < 2.2 ? restAnim() : walking(time); a.t = time; a.spawn = Math.min(1, (c - 1.35) / 0.6); actor(g, 'bristle', cw * 0.5, ch * 0.8 - Math.max(0, c - 2.2) * ch * 0.16, ch * 0.46, a, palettes()[0]); } });
  return h('div', 'iplay', scene, h('div', 'iflow', cardEl('bristle')));
}
function classes(): HTMLElement {
  const col = (card: CardId, cls: 'tank' | 'melee' | 'ranged') => h('div', 'icol', liveCanvas(106, 104, (g, w, ht, time) => actor(g, card, w / 2, ht * 0.96, ht * 0.63, fighter(time + (cls === 'melee' ? 0.5 : cls === 'ranged' ? 1.1 : 0), card === 'needle' ? 0.8 : 0.42, 2.3), palettes()[0])), classTag(cls), h('b', '', t(`classes.${cls}.short`)), h('small', '', t(`classes.${cls}.beats`)));
  return h('div', 'icols', col('bigBucket', 'tank'), col('bristle', 'melee'), col('needle', 'ranged'));
}
function fight(w: number, ht: number): HTMLElement {
  return liveCanvas(w, ht, (g, cw, ch, time) => {
    const c = time % 7, [you, foe] = palettes(), meet = Math.min(1, c / 1.5), won = c > 4.9;
    floor(g, cw, ch, (x) => ch * (won ? 0.5 - (c - 4.9) * 0.14 * Math.exp(-(((x / cw - 0.45 - (c - 4.9) * 0.1) / 0.2) ** 2)) : 0.5) + wave(x, cw, time));
    const a = meet < 1 ? walking(time) : won ? walking(time) : fighter(c - 1.5, 0.35, 0.95); if (won && c < 5.5) { a.cheer = 1 - (c - 4.9) / 0.6; a.walk = 0; }
    const b = meet < 1 ? walking(time + 1) : fighter(c - 1.9, 0.35, 1.15); if (won) b.death = Math.min(1, (c - 4.9) / 0.6);
    if (!won || c < 5.5) actor(g, 'popper', cw * (0.9 - 0.2 * meet), ch * 0.78, ch * 0.4, b, foe, true); actor(g, 'bristle', cw * (0.12 + 0.24 * meet + (c > 5.5 ? (c - 5.5) * 0.12 : 0)), ch * 0.8, ch * 0.45, a, you);
    if (meet === 1 && !won) { const x = cw * 0.7, w2 = ch * 0.3, hp = Math.max(0, 1 - (c - 1.5) / 3.4); g.fillStyle = INK; g.fillRect(x - w2 / 2 - 3, ch * 0.24 - 3, w2 + 6, ch * 0.045 + 6); g.fillStyle = foe.base; g.fillRect(x - w2 / 2, ch * 0.24, w2 * hp, ch * 0.045); }
  });
}
function spots(w: number, ht: number): HTMLElement {
  const pw = (w - 12) / 2, scene = (good: boolean) => liveCanvas(pw, ht - 30, (g, cw, ch, time) => {
    const [you, foe] = palettes(), c = time % 4.4; floor(g, cw, ch, (x) => ch * 0.42 + wave(x, cw, time) * 0.7);
    const S = ch * 0.29, down = !good && c > 2.4, needle = down ? restAnim() : fighter(time, 0.8, 1.5); needle.t = time; if (down) needle.death = Math.min(1, (c - 2.4) / 0.5); else if (!good && c % 0.9 < 0.2) needle.hit = 1 - (c % 0.9) / 0.2;
    actor(g, 'bristle', cw * 0.5, ch * 0.38, S, fighter(time + 0.4, 0.35, 0.9), foe, true);
    if (good) { const a = fighter(time, 0.42, 1.8); if (c % 0.9 < 0.2) a.hit = 0.7; actor(g, 'bigBucket', cw * 0.5, ch * 0.7, S * 1.15, a, you); actor(g, 'needle', cw * 0.5, ch * 0.97, S * 0.9, needle, you); }
    else { if (!down || c < 2.9) actor(g, 'needle', cw * 0.5, ch * 0.68, S * 0.9, needle, you); actor(g, 'bigBucket', cw * 0.5, ch * 0.99, S * 1.1, restAnim(), you); }
  });
  return h('div', 'ispots', h('div', 'sgood', scene(true), h('b', '', t('intro.spots.good'))), h('div', 'sbad', scene(false), h('b', '', t('intro.spots.bad'))));
}

/** Short, moving slides. "play" starts the lesson, "skip" leaves for the menu. A new player sees only the goal: the lesson shows the rest. */
export function showIntro(play: () => void, skip: () => void, brief = false): void {
  const W = Math.min(400, Math.min(520, innerWidth) - 44), H = Math.max(150, Math.min(290, innerHeight * 0.34));
  const slides: [string, () => HTMLElement][] = [['goal', () => goal(W, H)], ['cards', () => cards(W, H)], ['classes', classes], ['fight', () => fight(W, H)], ['spots', () => spots(W, H)]]; if (brief) slides.length = 1;
  let i = 0, x0 = 0; const body = h('div', 'ibody'), dots = h('div', 'idots', ...slides.map(() => h('i')));
  const next = button('btn go', () => { if (i < slides.length - 1) show(i + 1); else { m.close(); play(); } }, '');
  const prev = button('kbtn iback', () => i > 0 && show(i - 1), kit('i-back')); prev.setAttribute('aria-label', t('intro.back'));
  const show = (n: number) => {
    const back = n < i; i = n; const [key, make] = slides[i];
    const page = h('div', `ipage${back ? ' back' : ''}`, h('div', 'iart', make()), h('h1', '', t(`intro.${key}.title`)), h('p', '', t(`intro.${key}.text`))); body.replaceChildren(page);
    [...dots.children].forEach((d, k) => d.classList.toggle('on', k === i)); prev.style.visibility = i ? '' : 'hidden'; next.textContent = t(i === slides.length - 1 ? 'intro.start' : 'intro.next');
  };
  const m = modal('intro', button('iskip', () => { m.close(); skip(); }, t('intro.skip')), body, brief ? null : h('div', 'inav', prev, dots), next);
  body.addEventListener('pointerdown', (e) => (x0 = e.clientX)); body.addEventListener('pointerup', (e) => { const dx = e.clientX - x0; if (dx < -50 && i < slides.length - 1) show(i + 1); else if (dx > 50 && i > 0) show(i - 1); });
  show(0);
}
