import { INK, type Palette } from '../render/pen';
import type { MatchResult } from '../sim/types';
import { feedback, h, ICON, palettes, svg } from './dom';
import { tugParts } from './tugbar';
import { save } from './save';

/** Seconds: an empty bar fills from both ends, a tense hold, then the winner sweeps the bar and the arena together. */
const POUR = 2.2, HOLD = 0.8, SWEEP = 1.0, RISE = 1.15, REST = 0;
/** The lettering of everything that is shouted at the end of a battle. */
const SHOUT = '"Luckiest Guy", "Rubik Variable", sans-serif';
const clamp = (v: number) => Math.max(0, Math.min(1, v));

interface Shard { x: number; y: number; vx: number; vy: number; r: number; vr: number; img: HTMLCanvasElement; sx: number; sy: number; s: number }
interface Drop { x: number; y: number; vx: number; vy: number; r: number; c: string; life: number }

/**
 * The moment between the battle and the results, played over the arena itself. Both colors run into an empty bar while their
 * percentages count up; then the winning color pushes the other one out, and "flood" turns the arena at the same time. The results
 * follow over that same arena.
 */
export function playFinale(host: HTMLElement, r: MatchResult, names: [string, string], headline: string, flood: () => void, done: () => void): void {
  const calm = save.reducedMotion, pal = palettes(), tie = r.winner === null, win = r.winner ?? 0, D = Math.min(2.5, window.devicePixelRatio || 1);
  const W = host.clientWidth, H = host.clientHeight, canvas = h('canvas', 'fin-canvas'); canvas.width = Math.round(W * D); canvas.height = Math.round(H * D);
  const g = canvas.getContext('2d')!, share = [r.share, 1 - r.share], low = Math.min(share[0], share[1]), total = POUR + HOLD + (tie ? 1.1 : SWEEP + RISE + REST);
  const seen = new Set<string>(), shards: Shard[] = [], drops: Drop[] = []; let time = 0, last = performance.now(), shake = 0, over = false, tick = 0;
  const once = (k: string, fn: () => void) => { if (!seen.has(k)) { seen.add(k); fn(); } };
  const bw = Math.min(W - 44, 460), bx = (W - bw) / 2, bh = 34, by = Math.round(H * 0.47), size = Math.min(44, bw * 0.12);
  const title = h('div', 'fin-title', headline); void document.fonts?.load(`40px ${SHOUT}`, '0123456789.%');
  const side = (s: 0 | 1) => h('div', `fin-side s${s}`, h('b', '', names[s]), h('span', 'fin-tw', ...[0, 1].map((i) => svg(ICON.tower, `tw s${s}${i < r.towers[s] ? '' : ' down'}`))));
  const foot = h('div', 'fin-row', side(0), side(1)); foot.style.cssText = `top:${by + bh + 12}px;left:${bx}px;width:${bw}px`; title.style.bottom = `${H - by + size + 26}px`;
  const root = h('div', 'finale', canvas, title, foot);
  const finish = () => { if (over) return; over = true; root.classList.add('off'); setTimeout(() => root.remove(), 260); done(); };

  const fill = (p: Palette) => { const q = g.createLinearGradient(0, by, 0, by + bh); q.addColorStop(0, p.light); q.addColorStop(0.3, p.base); q.addColorStop(0.7, p.base); q.addColorStop(1, p.dark); return q; };
  const edge = (x: number, wild: number, dir: number) => { for (let i = 0; i <= 12; i++) { const q = i / 12; g.lineTo(x + (Math.sin(q * 6 + time * 9) * (2 + 5 * wild) + Math.sin(q * 13 - time * 7) * (1 + 3 * wild) + Math.sin(q * Math.PI) * 5 * wild) * dir, by + bh * q); } };
  /** a, b = how far each color has come from its own end, 0..1 of the bar. */
  const bar = (a: number, b: number, wild: number) => {
    const kit = tugParts(); if (kit) { // the same metal bar as in battle, only bigger
      const m = bh * 0.17; g.beginPath(); g.roundRect(bx - 8, by - m - 4, bw + 16, bh + m * 2 + 14, 13); g.fillStyle = 'rgba(30,16,46,.45)'; g.fill(); g.beginPath(); g.roundRect(bx - 8, by - m - 4, bw + 16, bh + m * 2 + 8, 13); g.fillStyle = INK; g.fill();
      g.save(); g.beginPath(); g.roundRect(bx - 5, by - m - 1, bw + 10, bh + m * 2 + 2, 10); g.clip(); g.drawImage(kit[0], 2, 16, 20, 11, bx - 6, by - m - 1, bw + 12, m + 1); g.drawImage(kit[0], 2, 99, 20, 11, bx - 6, by + bh, bw + 12, m + 1); g.fillStyle = '#263241'; g.fillRect(bx, by, bw, bh);
      for (const [s, k] of [[1, b], [0, a]] as const) {
        if (k <= 0.001) continue; g.save(); g.beginPath(); if (k > 0.998) g.rect(bx, by, bw, bh); else { const end = s ? bx + bw : bx; g.moveTo(end, by); edge(s ? bx + bw * (1 - k) : bx + bw * k, wild, s ? -1 : 1); g.lineTo(end, by + bh); g.closePath(); } g.clip(); g.drawImage(kit[s], 2, 30, 20, 66, bx, by, bw, bh);
        if (s) { g.fillStyle = 'rgba(255,255,255,.2)'; for (let i = 0, px = bx + bw - 10; px > bx; px -= 14, i++) { g.beginPath(); g.arc(px, by + bh * (i & 1 ? 0.68 : 0.36), 2.3, 0, 7); g.fill(); } } if (k < 0.998) { g.lineWidth = 6; g.strokeStyle = '#fff'; g.stroke(); } g.restore();
      }
      g.restore(); return;
    }
    g.beginPath(); g.roundRect(bx - 5, by - 3, bw + 10, bh + 13, bh); g.fillStyle = 'rgba(30,16,46,.45)'; g.fill();
    g.beginPath(); g.roundRect(bx - 5, by - 5, bw + 10, bh + 10, bh); g.fillStyle = INK; g.fill();
    g.save(); g.beginPath(); g.roundRect(bx, by, bw, bh, bh / 2); g.clip(); const w = g.createLinearGradient(0, by, 0, by + bh); w.addColorStop(0, '#e8dcc8'); w.addColorStop(0.35, '#fffaf0'); g.fillStyle = w; g.fillRect(bx, by, bw, bh);
    for (const [s, k] of [[1, b], [0, a]] as const) {
      if (k <= 0.001) continue; const x = s ? bx + bw * (1 - k) : bx + bw * k, end = s ? bx + bw + 9 : bx - 9; g.beginPath(); g.moveTo(end, by); if (k > 0.998) g.rect(bx, by, bw, bh); else { edge(x, wild, s ? -1 : 1); g.lineTo(end, by + bh); } g.closePath(); g.fillStyle = fill(pal[s]); g.fill(); if (k < 0.998) { g.lineWidth = 3; g.strokeStyle = INK; g.stroke(); }
      if (s) { g.save(); g.clip(); g.fillStyle = 'rgba(255,255,255,.2)'; for (let i = 0, px = bx + bw - 10; px > bx; px -= 14, i++) { g.beginPath(); g.arc(px, by + bh * (i & 1 ? 0.68 : 0.36), 2.3, 0, 7); g.fill(); } g.restore(); }
    }
    g.beginPath(); g.roundRect(bx + 11, by + 5, bw - 22, 5.5, 3); g.fillStyle = 'rgba(255,255,255,.55)'; g.fill(); g.restore();
  };
  /** The bar is full: light breaks out from behind it and a ring of force runs over the arena, which is turning at the same time. */
  const blaze = (q: number) => {
    const p = pal[win], cy = by + bh / 2, k = calm ? 0.4 : Math.sin(Math.min(1, q * 1.15) * Math.PI) ** 0.6; g.save(); g.globalCompositeOperation = 'lighter'; g.translate(W / 2, cy);
    g.save(); g.scale(1, 0.42); let f = g.createRadialGradient(0, 0, 0, 0, 0, W * 0.72); f.addColorStop(0, 'rgba(255,250,215,.95)'); f.addColorStop(0.3, p.light + 'aa'); f.addColorStop(1, p.base + '00'); g.fillStyle = f; g.globalAlpha = k; g.fillRect(-W, -W, W * 2, W * 2); g.restore();
    f = g.createLinearGradient(-W * 0.62, 0, W * 0.62, 0); f.addColorStop(0, 'rgba(255,255,255,0)'); f.addColorStop(0.5, 'rgba(255,255,240,.95)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.globalAlpha = k; g.beginPath(); g.ellipse(0, 0, W * 0.62, 5 + 7 * k, 0, 0, 7); g.fill();
    if (!calm) for (const d of [0, 0.14]) { const n = clamp((q - d) / 0.55); if (n <= 0 || n >= 1) continue; const e = 1 - (1 - n) ** 3; g.globalAlpha = (1 - n) * 0.8; g.lineWidth = 16 * (1 - n) + 1; g.strokeStyle = d ? p.light : '#fffbe0'; g.beginPath(); g.ellipse(0, 0, W * 0.95 * e, W * 0.62 * e, 0, 0, 7); g.stroke(); }
    g.restore();
  };
  const place = (s: number): [number, number] => [s ? bx + bw - 2 : bx + 2, by - size * 0.62];
  const print = (q: CanvasRenderingContext2D, txt: string, s: number, x: number, y: number, k: number, color: string) => { q.save(); q.font = `400 ${size * k}px ${SHOUT}`; q.textAlign = s ? 'right' : 'left'; q.textBaseline = 'middle'; q.lineJoin = 'round'; q.lineWidth = size * k * 0.27; q.strokeStyle = INK; q.strokeText(txt, x, y); q.fillStyle = color; q.fillText(txt, x, y); q.restore(); };
  /** The loser's number breaks into the pieces it is really made of. */
  const shatter = (s: number, txt: string) => {
    const w = size * 3.6, ht = size * 1.5, src = h('canvas'); src.width = Math.ceil(w * D); src.height = Math.ceil(ht * D); const q = src.getContext('2d')!; q.scale(D, D); print(q, txt, s, s ? w - 8 : 8, ht / 2, 1, pal[s].base);
    const [px, py] = place(s), left = s ? px - w + 8 : px - 8, top = py - ht / 2, n = calm ? 4 : 9, m = calm ? 2 : 4;
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const cx = left + ((i + 0.5) * w) / n, cy = top + ((j + 0.5) * ht) / m; shards.push({ x: cx, y: cy, vx: (s ? 1 : -1) * (30 + Math.random() * 170) + (Math.random() - 0.5) * 150, vy: -170 - Math.random() * 300, r: 0, vr: (Math.random() - 0.5) * 15, img: src, sx: (i * src.width) / n, sy: (j * src.height) / m, s: 1 }); }
    for (const q of shards) { q.s = 0; } cut = [w / n, ht / m, src.width / n, src.height / m];
  };
  let cut = [1, 1, 1, 1];
  const spray = (x: number, y: number, n: number, c: string, dir = 0) => { for (let i = 0; i < (calm ? n * 0.3 : n); i++) drops.push({ x, y, vx: dir ? dir * (30 + Math.random() * 260) : (Math.random() - 0.5) * 480, vy: -80 - Math.random() * 330, r: 1.6 + Math.random() * 2.6, c, life: 0.3 + Math.random() * 0.45 }); };

  const frame = (now: number) => {
    if (over || !root.isConnected) return; requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now; if (document.hidden) return; time += dt;
    // Both run at the same pace, so nobody knows who is ahead until one of them stops.
    const run = clamp(time / POUR), pace = run * (0.55 + 0.45 * run), reach = pace * Math.max(share[0], share[1]), at = [Math.min(share[0], reach), Math.min(share[1], reach)];
    const k0 = tie ? 0 : clamp((time - POUR - HOLD) / SWEEP), k = k0 * k0 * (3 - 2 * k0), tense = run >= 1 && k0 === 0 ? clamp((time - POUR) / HOLD) : 0; const lose = 1 - win;
    if (run < 1) { const n = Math.floor(run * 26); if (n > tick) { tick = n; feedback.play('tick'); } }
    if (reach >= low && run < 1) once('stop', () => { feedback.play('thud'); shake = 3; });
    if (run >= 1) once('meet', () => { feedback.play('splat'); feedback.buzz(20); shake = 7; spray(bx + bw * share[0], by + bh / 2, 9, pal[0].base); spray(bx + bw * share[0], by + bh / 2, 9, pal[1].base); if (tie) { title.classList.add('gone'); } else feedback.play('rise', { size: 0.5 }); });
    if (k0 > 0) once('sweep', () => { feedback.play('flood'); feedback.buzz([20, 30, 60]); flood(); });
    const rise = tie ? 0 : clamp((time - POUR - HOLD - SWEEP) / RISE);
    if (k0 >= 1) once('full', () => { feedback.play('boom'); feedback.buzz(r.winner === 0 ? [40, 60, 40, 60, 90] : 60); shake = 15; shatter(lose, pct(lose)); spray(win ? bx : bx + bw, by + bh / 2, 26, pal[lose].base); spray(win ? bx : bx + bw, by + bh / 2, 14, pal[win].base); foot.children[lose].classList.add('lost'); title.classList.add('gone'); });
    if (rise > 0.6) once('leave', () => root.classList.add('leave'));
    let a = at[0], b = at[1]; if (k0 > 0) { if (win === 0) { a = share[0] + (1 - share[0]) * k; b = 1 - a; } else { b = share[1] + (1 - share[1]) * k; a = 1 - b; } const x = bx + bw * a; if (k0 < 1 && !calm) spray(x, by + Math.random() * bh, 3, pal[Math.random() < 0.6 ? lose : win].base, win ? 1 : -1); }
    shake *= Math.exp(-dt * 7); const q = calm ? 0 : shake + tense * tense * 3;
    g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); if (rise > 0) blaze(rise); g.save(); g.translate((Math.random() - 0.5) * q, (Math.random() - 0.5) * q);
    const pop = clamp(time / 0.28), grow = (pop < 1 ? 0.6 + 0.4 * (1 + 2.7 * (pop - 1) ** 3 + 1.7 * (pop - 1) ** 2) : 1) * (k0 >= 1 ? 1 + 0.1 * Math.exp(-(time - POUR - HOLD - SWEEP) * 7) : 1 + tense * 0.025); g.translate(W / 2, by + bh / 2); g.scale(grow, grow); g.translate(-W / 2, -by - bh / 2); g.globalAlpha = Math.min(1, pop * 2);
    bar(a, b, k0 > 0 && k0 < 1 ? 1 : 0.15 + tense * 0.5);
    for (const s of [0, 1]) { if (k0 >= 1 && s === lose) continue; const [x, y] = place(s), lead = run >= 1 && share[s] > low + 1e-6 ? 1.1 : 1, val = run >= 1 ? pct(s) : (at[s] * 100).toFixed(1) + '%'; print(g, val, s, x, y, lead * (k0 >= 1 ? 1.14 : 1), k0 >= 1 ? '#fff' : pal[s].base); }
    g.restore();
    for (let i = drops.length - 1; i >= 0; i--) { const d = drops[i]; d.life -= dt; if (d.life <= 0) { drops.splice(i, 1); continue; } d.vy += 820 * dt; d.x += d.vx * dt; d.y += d.vy * dt; const v = Math.hypot(d.vx, d.vy) || 1, l = Math.min(20, v * 0.045); g.globalAlpha = Math.min(1, d.life * 3); g.lineCap = 'round'; for (const [lw, c] of [[d.r, d.c], [d.r * 0.4, '#fff']] as const) { g.lineWidth = lw; g.strokeStyle = c; g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(d.x - (d.vx / v) * l, d.y - (d.vy / v) * l); g.stroke(); } g.globalAlpha = 1; }
    for (const d of shards) { d.vy += 900 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.r += d.vr * dt; if (d.y > by + bh * 0.2 && d.vy > 0 && d.s === 0 && d.x > bx && d.x < bx + bw) { d.s = 1; d.vy *= -0.45; d.vx *= 0.8; } g.save(); g.translate(d.x, d.y); g.rotate(d.r); g.drawImage(d.img, d.sx, d.sy, cut[2], cut[3], -cut[0] / 2, -cut[1] / 2, cut[0], cut[1]); g.restore(); }
    if (time > total) finish();
  };
  const shown = [Math.round(r.share * 1000) / 10]; shown[1] = Math.round((100 - shown[0]) * 10) / 10;
  function pct(s: number): string { return shown[s].toFixed(1) + '%'; }
  // One tap skips it, but only after a first look, so a tap meant for the battle cannot.
  root.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (time > 1) finish(); });
  host.append(root); requestAnimationFrame(frame);
}
