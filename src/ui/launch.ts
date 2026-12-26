import { CONFIG } from '../data';
import { t } from '../text';
import { feedback, frames, h, palettes } from './dom';
import { save } from './save';

/** Seconds the launch takes at least: a cold start, and coming back after a while. */
const COLD = 2.1, WARM = 1.15, OPEN = 0.75;
/** Away for longer than this counts as opening the game again. */
const AWAY_MS = 45000;
const clamp = (v: number) => Math.max(0, Math.min(1, v)), out = (k: number) => 1 - (1 - k) ** 3, inOut = (k: number) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);

/** One team's paint, from its own end of the screen up to "edge", with a wet, rolling border and drops flying off it. */
function sea(g: CanvasRenderingContext2D, w: number, ht: number, edge: number, top: boolean, time: number, wild: number, c: { base: string; light: string; deep: string }): void {
  const s = top ? 1 : -1, y = (x: number) => edge + s * ((Math.sin(x * 0.019 + time * 2.6 * s) * 13 + Math.sin(x * 0.043 - time * 3.7) * 6 + Math.sin(x * 0.0087 + time * 1.3) * 16) * wild);
  const band = (off: number, fill: string | CanvasGradient) => { const e = top ? -30 : ht + 30; g.beginPath(); g.moveTo(-10, e); for (let x = -10; x <= w + 14; x += 7) g.lineTo(x, y(x) + off * s); g.lineTo(w + 14, e); g.closePath(); g.fillStyle = fill; g.fill(); };
  const fill = g.createLinearGradient(0, edge, 0, edge - s * ht * 0.5); fill.addColorStop(0, c.base); fill.addColorStop(1, c.deep);
  band(7, '#1b0f29'); band(0, c.light); band(-9, fill);
  g.fillStyle = 'rgba(255,255,255,.3)'; for (let i = 0; i < 6; i++) { const x = ((i * 0.19 + 0.06 + time * 0.012 * s) % 1.1) * w, r = 5 + ((i * 7) % 6); g.beginPath(); g.ellipse(x, y(x) - s * (26 + ((i * 31) % 40)), r * 2.4, r * 0.7, 0, 0, 7); g.fill(); }
}

interface Drop { x: number; y: number; vx: number; vy: number; r: number; c: string }
/**
 * The paint that covers the screen. "gap" 0 = both colors meet in the middle, 1 = the screen is free.
 * Used by the launch and by the way from the lesson to the home screen.
 */
function curtain(host: HTMLElement): { draw: (dt: number, time: number, gap: number, wild?: number) => void; burst: () => void } {
  const cv = h('canvas', 'lpaint'); host.prepend(cv); const g = cv.getContext('2d')!, [you, foe] = palettes(), drops: Drop[] = []; let flash = 0;
  return {
    draw(dt, time, gap, wild = 1) {
      const w = host.clientWidth, ht = host.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (cv.width !== Math.round(w * d) || cv.height !== Math.round(ht * d)) { cv.width = Math.round(w * d); cv.height = Math.round(ht * d); }
      g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, ht); const mid = ht / 2, half = gap * (mid + 60);
      if (gap < 1) { sea(g, w, ht, mid - half, true, time, wild, foe); sea(g, w, ht, mid + half, false, time, wild, you); }
      for (let i = drops.length - 1; i >= 0; i--) { const q = drops[i]; q.vy += 1300 * dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.y > ht + 40) { drops.splice(i, 1); continue; } g.beginPath(); g.arc(q.x, q.y, q.r, 0, 7); g.fillStyle = q.c; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#1b0f29'; g.stroke(); g.beginPath(); g.arc(q.x - q.r * 0.3, q.y - q.r * 0.35, q.r * 0.25, 0, 7); g.fillStyle = '#ffffffaa'; g.fill(); }
      if (flash > 0.02) { flash *= Math.exp(-dt * 7); g.globalAlpha = flash * 0.8; g.fillStyle = '#fff8e0'; g.fillRect(0, 0, w, ht); g.globalAlpha = 1; }
    },
    burst() { const w = host.clientWidth, ht = host.clientHeight; flash = 1; for (let i = 0; i < 46; i++) { const a = Math.random() * 6.3, v = 200 + Math.random() * 620; drops.push({ x: w / 2 + Math.cos(a) * 60, y: ht / 2 + Math.sin(a) * 40, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 260, r: 4 + Math.random() * 11, c: i % 2 ? you.base : foe.base }); } },
  };
}

/**
 * The launch: the icon in the middle, both colors rising towards it while the game loads. When everything is ready they
 * crash together, the icon jumps, and the paint pulls apart with the home screen behind it.
 */
export async function launch(ready: Promise<unknown>, cold: boolean): Promise<void> {
  let host = document.getElementById('boot'); if (!host) { host = h('div'); host.id = 'boot'; const i = h('img') as HTMLImageElement; i.src = './icons/icon-512.png'; i.alt = ''; i.onerror = () => i.remove(); host.append(i, h('i')); document.body.append(host); }
  const root = host, bar = root.querySelector<HTMLElement>('i')!, icon = root.querySelector('img'), calm = save.reducedMotion, least = (cold ? COLD : WARM) * (calm ? 0.5 : 1);
  let done = false; void ready.finally(() => (done = true));
  if (calm) { root.classList.add('still'); await Promise.all([ready, new Promise((r) => setTimeout(r, least * 1000))]); root.classList.add('gone'); setTimeout(() => root.remove(), 380); return; }
  const name = h('b', 'lname', CONFIG.gameName), says = h('span', 'lsay', t('launch.loading')), glow = h('div', 'lglow'), paint = curtain(root); icon?.before(glow); root.append(name, says); root.classList.add('live');
  let k = 0, time = 0, hit = -1, over = false;
  await new Promise<void>((finish) => frames((dt) => {
    if (over) return false; time += dt;
    if (hit < 0) {
      // The bar slows down near the end until everything is really there.
      const goal = Math.min(done ? 1 : 0.9, time / least); k += (goal - k) * (1 - Math.exp(-dt * 14)); if (goal === 1 && k > 0.985) k = 1; bar.style.setProperty('--k', String(k)); root.style.setProperty('--hum', String(k));
      paint.draw(dt, time, 1 - 0.62 * inOut(k), 0.7 + k * 0.5);
      if (k === 1) { hit = 0; root.classList.add('hit'); feedback.play('riser', { size: 0.25 }); }
      return true;
    }
    const was = hit; hit += dt; const meet = clamp(hit / 0.2), open = clamp((hit - 0.34) / OPEN);
    if (was < 0.2 && hit >= 0.2) { paint.burst(); feedback.play('clash', { size: 0.6 }); feedback.buzz([20, 30, 50]); }
    if (was < 0.34 && hit >= 0.34) { root.classList.add('open'); finish(); }
    paint.draw(dt, time, open ? inOut(open) : 0.38 * (1 - meet * meet), 1.2);
    if (open < 1) return true; over = true; root.remove(); return false;
  }));
}

/** Coming back after a while plays the short launch, unless something is going on. */
export function relaunch(busy: () => boolean): void {
  let left = 0; document.addEventListener('visibilitychange', () => { if (document.hidden) { left = Date.now(); return; } if (left && Date.now() - left > AWAY_MS && !busy() && !document.getElementById('boot')) void launch(Promise.resolve(), false); left = 0; });
}

/** Paint closes over the screen, "swap" changes what is behind it, and the paint opens again. */
export function sweep(swap: () => void): void {
  if (save.reducedMotion) { swap(); return; }
  const host = h('div', 'sweep'); document.body.append(host); const paint = curtain(host); let time = 0, swapped = false; feedback.play('wave');
  frames((dt) => { time += dt; const shut = clamp(time / 0.5), open = clamp((time - 0.62) / OPEN); if (shut === 1 && !swapped) { swapped = true; swap(); } paint.draw(dt, time, open ? inOut(open) : 1 - out(shut), 1.1); if (open < 1) return true; host.remove(); return false; });
}
