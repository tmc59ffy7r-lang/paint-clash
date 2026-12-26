import { CARDS, type CardId } from '../data';
import { restAnim } from '../render3/anim';
import { t } from '../text';
import { button, cardEl, drawPortrait, feedback, frames, h, liveCanvas, modal, palettes } from './dom';
import { save } from './save';
import { cardStats, statIcon } from './stats';

/** Seconds: the card arrives, the copies fly into it, it charges up, it bursts. */
const FEED = 0.65, GAP = 0.085, CHARGE = 0.75;
const GLOW = { uncommon: ['#eef1f8', '#aab2c4'], common: ['#a9dcff', '#3f9bff'], rare: ['#ffd9a0', '#ff8f2e'], epic: ['#eab8ff', '#a44bff'], legendary: ['#fff0a6', '#ffb92b'] } as const;
interface Bit { x: number; y: number; vx: number; vy: number; r: number; life: number; max: number; c: string; star: boolean }
interface Copy { t: number; x: number; y: number; bend: number }

/**
 * A card goes up a level. The upgrade is already paid for and saved; this only shows it: the spent copies pour into the card, it
 * shakes with light, turns over and comes out stronger, and the numbers that grew count up. A tap jumps ahead.
 */
export function playLevelUp(card: CardId, spent: number, before: { key: string; value: string }[], done: () => void): void {
  const level = save.levels[card], d = CARDS[card], calm = save.reducedMotion, glow = GLOW[d.rarity], pal = palettes()[0], after = cardStats(card);
  const grown = after.flatMap((s) => { const b = before.find((q) => q.key === s.key); return b && b.value !== s.value ? [{ key: s.key, from: b.value, to: s.value }] : []; });
  let burstAt = -1, closed = false;
  const live = liveCanvas(236, 236, (g, w, ht, time) => { const a = restAnim(), q = burstAt < 0 ? -1 : (performance.now() - burstAt) / 1000 - 0.55; a.t = time; if (q > 0 && !calm) { const c = q % 2.4; if (c < 0.9) a.cheer = 1 - c / 0.9; else if (c > 1.2 && c < 1.65) a.wind = (c - 1.2) / 0.45; else if (c >= 1.65) a.rel = (c - 1.65) / 0.75; } drawPortrait(g, card, w, ht, a, pal); });
  const el = cardEl(card, { level: true, plain: true }), lvl = el.querySelector('.lvl')!; el.querySelector('.portrait')!.replaceWith(live); lvl.textContent = String(level - 1);
  const word = t('cards.levelUp', { n: level }), title = h('h1', '', word); title.dataset.t = word; const fill = h('i'), count = h('b', '', `0/${spent}`), back = h('canvas', 'lufx'), front = h('canvas', 'lufx over'), box = h('div', 'lucard', h('div', 'luflip', el, h('div', `cback luback b-${d.rarity}`), h('i', 'luglow'))), stats = h('div', 'lustats'), foot = h('div', 'lufoot'), col = h('div', 'lucol', h('div', 'luhead', title), box, h('div', 'lubar', fill, count), stats, foot);
  const m = modal(`levelup r-${d.rarity}`, back, col, front), timers: number[] = [], later = (s: number, fn: () => void) => timers.push(window.setTimeout(() => { if (!closed) fn(); }, s * 1000));
  const bits: Bit[] = [], copies: Copy[] = [], rings: number[] = []; let time = 0, shake = 0, flash = 0, power = 0.25, W = 0, H = 0, landed = 0;
  const shown = Math.min(12, Math.max(4, spent));
  const middle = (): [number, number] => { const a = m.root.getBoundingClientRect(), b = box.getBoundingClientRect(); return [b.left - a.left + b.width / 2, b.top - a.top + b.height / 2]; };
  const spray = (n: number, v: number) => { const [x, y] = middle(); for (let i = 0; i < (calm ? 0 : n); i++) { const q = Math.random() * 6.3, s = v * (0.3 + Math.random() * 0.7), life = 0.5 + Math.random() * 0.8; bits.push({ x, y, vx: Math.cos(q) * s, vy: Math.sin(q) * s - 60, r: 2 + Math.random() * 3.5, life, max: life, c: [glow[0], glow[1], '#ffffff', '#ffe27a'][i % 4], star: i % 3 === 0 }); } };
  const fit = (c: HTMLCanvasElement) => { const D = Math.min(2, devicePixelRatio || 1); if (c.width !== Math.round(W * D)) c.width = Math.round(W * D); if (c.height !== Math.round(H * D)) c.height = Math.round(H * D); const g = c.getContext('2d')!; g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); return g; };

  const land = () => {
    landed++; const k = landed / shown; fill.style.transform = `scaleX(${k})`; count.textContent = `${Math.round(k * spent)}/${spent}`; power = 0.25 + k * 0.35; feedback.play('deal', { size: 0.8 + k * 0.9 }); feedback.buzz(8); spray(5, 190);
    box.animate([{ transform: 'scale(1.045)' }, { transform: 'none' }], 110);
  };
  const burst = () => {
    if (burstAt >= 0 || closed) return; timers.forEach(clearTimeout); timers.length = 0; copies.length = 0; burstAt = performance.now(); m.root.classList.remove('charge'); m.root.classList.add('burst'); lvl.textContent = String(level); power = 1; flash = calm ? 0.15 : 1; shake = calm ? 0 : 16; rings.push(0, -0.12); spray(90, 620);
    feedback.play(d.rarity === 'legendary' ? 'openLegendary' : 'openEpic'); feedback.play('upgrade'); feedback.buzz([40, 40, 120]);
    grown.forEach((s, i) => later(0.75 + i * 0.32, () => {
      const n = parseFloat(s.from.replace(/^\D+/, '')), to = parseFloat(s.to.replace(/^\D+/, '')), num = h('b', '', s.from), diff = Math.round((to - n) * 10) / 10, t0 = performance.now(); feedback.play('crystal', { size: 1 + i * 0.12 });
      stats.append(h('div', 'lust', statIcon(s.key), h('span', '', t(`stats.${s.key}`)), num, h('em', '', `+${diff}`))); const step = () => { const k = calm ? 1 : Math.min(1, (performance.now() - t0 - 200) / 500); num.textContent = k >= 1 ? s.to : k <= 0 ? s.from : s.to.replace(/[\d.]+/, String(Math.round(n + (to - n) * k))); if (k < 1 && num.isConnected !== false) requestAnimationFrame(step); }; step();
    }));
    later(0.9 + grown.length * 0.32 + 0.25, () => { feedback.play('coin'); foot.append(button('btn go', close, t('cards.great'))); });
  };
  const close = () => { if (closed) return; closed = true; timers.forEach(clearTimeout); m.close(); done(); };
  m.root.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (time > 0.4) burst(); });

  frames((dt) => {
    if (closed) return false; time += dt; W = m.root.clientWidth; H = m.root.clientHeight; if (!W) return true; const [cx, cy] = middle(), R = Math.max(W, H) * 0.62; let g = fit(back);
    if (shake > 0.1) { shake *= Math.exp(-dt * 8); col.style.setProperty('--shake', shake > 0.1 ? `${((Math.random() - 0.5) * shake).toFixed(1)}px ${((Math.random() - 0.5) * shake).toFixed(1)}px` : '0 0'); }
    // Behind the card: a glow and slow rays that grow with every copy.
    g.save(); g.translate(cx, cy); g.globalCompositeOperation = 'lighter'; let q = g.createRadialGradient(0, 0, 0, 0, 0, R * 0.7); q.addColorStop(0, glow[0]); q.addColorStop(0.3, glow[1] + '99'); q.addColorStop(1, glow[1] + '00'); g.fillStyle = q; g.globalAlpha = 0.25 + power * 0.5; g.fillRect(-R, -R, R * 2, R * 2);
    q = g.createRadialGradient(0, 0, 0, 0, 0, R); q.addColorStop(0, glow[0]); q.addColorStop(1, glow[0] + '00'); g.fillStyle = q; g.rotate(calm ? 0 : time * 0.16); for (let i = 0; i < 16; i++) { g.rotate(Math.PI / 8); const w = R * (i % 2 ? 0.05 : 0.11); g.globalAlpha = power * (i % 2 ? 0.2 : 0.32); g.beginPath(); g.moveTo(0, 0); g.lineTo(-w, -R); g.lineTo(w, -R); g.fill(); } g.restore();
    g = fit(front);
    // The spent copies, as small glowing cards on curved paths.
    for (let i = copies.length - 1; i >= 0; i--) {
      const c = copies[i]; c.t += dt / 0.42; if (c.t >= 1) { copies.splice(i, 1); land(); continue; } if (c.t < 0) continue; const k = c.t * c.t * (1.6 - 0.6 * c.t), at = (v: number): [number, number] => [c.x + (cx - c.x) * v + Math.sin(v * Math.PI) * c.bend, c.y + (cy - c.y) * v], [x, y] = at(k), [px, py] = at(Math.max(0, k - 0.12));
      g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = glow[1]; g.lineCap = 'round'; g.lineWidth = 14 * (1 - k * 0.5); g.globalAlpha = 0.55; g.beginPath(); g.moveTo(px, py); g.lineTo(x, y); g.stroke(); g.restore();
      g.save(); g.translate(x, y); g.rotate(c.bend * 0.01 + c.t * 5); g.scale(1 - k * 0.45, 1 - k * 0.45); g.fillStyle = '#160a2a'; g.beginPath(); g.roundRect(-17, -21, 34, 42, 7); g.fill(); q = g.createLinearGradient(0, -18, 0, 18); q.addColorStop(0, '#fff'); q.addColorStop(0.4, glow[0]); q.addColorStop(1, glow[1]); g.fillStyle = q; g.beginPath(); g.roundRect(-14, -18, 28, 36, 5); g.fill(); g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.moveTo(0, -10); g.quadraticCurveTo(8, 2, 6, 5); g.arc(0, 5, 6, 0, Math.PI); g.quadraticCurveTo(-8, 2, 0, -10); g.fill(); g.restore();
    }
    for (let i = rings.length - 1; i >= 0; i--) { rings[i] += dt * 1.5; const k = rings[i]; if (k >= 1) { rings.splice(i, 1); continue; } if (k < 0 || calm) continue; const e = 1 - (1 - k) ** 3; g.globalAlpha = 1 - k; g.strokeStyle = i ? glow[0] : '#fff'; g.lineWidth = 20 * (1 - k) + 1; g.beginPath(); g.arc(cx, cy, R * 0.85 * e, 0, 7); g.stroke(); }
    let n = 0; for (const b of bits) { b.life -= dt; if (b.life <= 0) continue; bits[n++] = b; b.vy += 420 * dt; b.vx *= Math.exp(-dt * 1.6); b.vy *= Math.exp(-dt * 1.2); b.x += b.vx * dt; b.y += b.vy * dt; g.globalAlpha = Math.min(1, (b.life / b.max) * 2); g.fillStyle = b.c; g.beginPath(); if (b.star) for (let i = 0; i < 8; i++) { const r = b.r * (i & 1 ? 0.6 : 2.4); g.lineTo(b.x + Math.cos((i * Math.PI) / 4) * r, b.y + Math.sin((i * Math.PI) / 4) * r); } else g.arc(b.x, b.y, b.r, 0, 7); g.fill(); } bits.length = n;
    // Light is sucked in while it charges.
    if (m.root.classList.contains('charge') && !calm) { power = Math.min(1, power + dt * 0.6); g.strokeStyle = glow[0]; g.lineCap = 'round'; for (let i = 0; i < 18; i++) { const a = i * 2.4 + 0.3, k = (time * 1.7 + i * 0.377) % 1, r = R * 0.62 * (1 - k); g.globalAlpha = k * 0.85; g.lineWidth = 3; g.beginPath(); g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.lineTo(cx + Math.cos(a) * (r + 26), cy + Math.sin(a) * (r + 26)); g.stroke(); } }
    if (flash > 0.02) { flash *= Math.exp(-dt * 5.5); g.globalAlpha = Math.min(1, flash); g.fillStyle = '#fffdf0'; g.fillRect(0, 0, W, H); } g.globalAlpha = 1; return true;
  });
  if (calm) { later(0.3, burst); return; }
  feedback.play('swish'); requestAnimationFrame(() => { const w = m.root.clientWidth, ht = m.root.clientHeight; for (let i = 0; i < shown; i++) { const s = i % 2 ? 1 : -1; copies.push({ t: -(FEED + i * GAP) / 0.42, x: w / 2 + s * (w * 0.5 + 30), y: ht * (0.62 + 0.4 * ((i * 0.37) % 1)), bend: s * (30 + ((i * 53) % 70)) }); } });
  later(FEED + shown * GAP + 0.42, () => { m.root.classList.add('charge'); feedback.play('rise', { size: 0.5 }); feedback.buzz([20, 20, 20, 20, 20, 20, 30]); }); later(FEED + shown * GAP + 0.42 + CHARGE, burst);
}
