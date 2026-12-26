import { ARENA_RATIO } from '../render3/homeArena';
import { photoArena } from '../render3/portrait';
import { h, palettes } from './dom';

/**
 * The view behind the home screen: a battlefield at dusk, painted once in layers from far to near. After that only the layers
 * themselves move (clouds, fog, embers), which costs the phone next to nothing.
 */
type G = CanvasRenderingContext2D;
const { sin, cos, PI } = Math, TAU = PI * 2;
const dice = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
/** A mountain line: big shapes with smaller ones on top. Always the same for the same seed. */
const ridge = (seed: number, rough: number) => (x: number) => { let y = 0, a = 1, f = 1.6; for (let i = 0; i < 6; i++) { const p = x * f + seed * (i + 1.7), k = Math.floor(p), u = p - k, r = (n: number) => { const s = sin(n * 127.1 + seed * 311.7 + i * 74.7) * 43758.5453; return s - Math.floor(s); }; y += (r(k) * (1 - u) + r(k + 1) * u) * a; a *= rough; f *= 2.1; } return y / 2; };

function layer(cls: string, w: number, ht: number, paint: (g: G) => void): HTMLCanvasElement { const c = h('canvas', cls), d = Math.min(2, devicePixelRatio || 1); c.width = Math.round(w * d); c.height = Math.round(ht * d); const g = c.getContext('2d')!; g.scale(d, d); paint(g); return c; }
const fade = (g: G, y0: number, y1: number, s: [number, string][]) => { const q = g.createLinearGradient(0, y0, 0, y1); for (const [o, c] of s) q.addColorStop(o, c); return q; };
const glow = (g: G, x: number, y: number, r: number, s: [number, string][]) => { const q = g.createRadialGradient(x, y, 0, x, y, r); for (const [o, c] of s) q.addColorStop(o, c); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };

function sky(g: G, w: number, ht: number, hor: number): void {
  const rnd = dice(41); g.fillStyle = fade(g, 0, hor, [[0, '#0d0829'], [0.3, '#2a1558'], [0.55, '#652a7c'], [0.75, '#c0486a'], [0.9, '#f5894b'], [1, '#ffd890']]); g.fillRect(0, 0, w, ht);
  for (let i = 0; i < 110; i++) { const y = rnd() * hor * 0.5; g.fillStyle = `rgba(255,240,255,${(0.15 + rnd() * 0.75) * (1 - y / hor / 0.55)})`; g.beginPath(); g.arc(rnd() * w, y, 0.4 + rnd() * 0.9, 0, TAU); g.fill(); }
  // Light fans out from the sun, which has just reached the horizon.
  const sx = w * 0.5, sy = hor - ht * 0.045; g.save(); g.translate(sx, sy); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 17; i++) { const a = -PI + (i + 0.5 + (rnd() - 0.5) * 0.7) * (PI / 17), d = 0.018 + rnd() * 0.05, R = ht * 0.62, q = g.createRadialGradient(0, 0, 0, 0, 0, R); q.addColorStop(0, 'rgba(255,190,110,.3)'); q.addColorStop(1, 'rgba(255,120,120,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(0, 0); g.lineTo(cos(a - d) * R, sin(a - d) * R); g.lineTo(cos(a + d) * R, sin(a + d) * R); g.fill(); } g.restore();
  g.save(); g.globalCompositeOperation = 'lighter'; glow(g, sx, sy, ht * 0.34, [[0, 'rgba(255,214,130,.85)'], [0.25, 'rgba(255,150,80,.4)'], [1, 'rgba(255,90,110,0)']]); g.restore(); glow(g, sx, sy, ht * 0.062, [[0, '#fffdf0'], [0.72, '#fff0bd'], [0.8, 'rgba(255,224,150,.6)'], [1, 'rgba(255,210,130,0)']]);
}
/** Long banks of cloud, violet above and burning underneath. Drawn wider than the screen and repeating, so they can drift forever. */
function clouds(g: G, w: number, ht: number, seed: number, rows: [y: number, size: number, count: number, a: number][]): void {
  const rnd = dice(seed); for (const [y0, size, count, a] of rows) for (let i = 0; i < count; i++) {
    const cx = ((i + rnd() * 0.7) / count) * w, cy = y0 * ht + (rnd() - 0.5) * size * 0.8, len = size * (2.6 + rnd() * 2), puffs = Array.from({ length: 34 }, () => { const u = rnd() * 2 - 1, top = 1 - u * u; return [u * len, -rnd() * size * 0.55 * top, size * (0.2 + rnd() * 0.42) * (0.35 + top * 0.65)]; });
    for (const [dy, c, k] of [[0.34, y0 > 0.4 ? '255,176,120' : '236,120,150', 0.34], [0.08, '150,70,140', 0.3], [-0.16, '74,38,112', 0.34]] as const) for (const [px, py, r] of puffs) for (const wrap of [-w, 0, w]) { const x = cx + px + wrap; if (x < -r * 3 || x > w + r * 3) continue; g.save(); g.translate(x, cy + py + dy * r); g.scale(1.9, 0.62); const q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, `rgba(${c},${a * k})`); q.addColorStop(0.5, `rgba(${c},${a * k * 0.6})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(-r, -r, r * 2, r * 2); g.restore(); }
  }
}
/** One side's fortress, seen against the light. */
function castle(g: G, x: number, y: number, k: number, dir: 1 | -1, flag: string, lamp: string): void {
  g.save(); g.translate(x, y); g.scale(k * dir, k); const wall = fade(g, -120, 10, [[0, '#4a2458'], [0.6, '#3a1c52'], [1, '#54284f']]);
  const tower = (tx: number, tw: number, th: number, roof: number) => {
    g.fillStyle = wall; g.fillRect(tx - tw / 2, -th, tw, th + 12); g.fillRect(tx - tw * 0.64, -th - 5, tw * 1.28, 7); for (let i = -1; i <= 1; i++) g.fillRect(tx + i * tw * 0.46 - tw * 0.13, -th - 10, tw * 0.26, 6);
    if (roof) { g.fillStyle = '#2f1547'; g.beginPath(); g.moveTo(tx - tw * 0.72, -th - 7); g.quadraticCurveTo(tx - tw * 0.12, -th - roof * 0.5, tx, -th - roof); g.quadraticCurveTo(tx + tw * 0.12, -th - roof * 0.5, tx + tw * 0.72, -th - 7); g.fill(); g.strokeStyle = '#2f1547'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(tx, -th - roof); g.lineTo(tx, -th - roof - 13); g.stroke(); g.fillStyle = flag; g.beginPath(); g.moveTo(tx, -th - roof - 13); g.quadraticCurveTo(tx + 6, -th - roof - 15, tx + 13, -th - roof - 9.5); g.quadraticCurveTo(tx + 6, -th - roof - 8, tx, -th - roof - 6); g.fill(); }
    // The side that looks at the sun catches it.
    const round = g.createLinearGradient(tx - tw / 2, 0, tx + tw / 2, 0); round.addColorStop(0, 'rgba(18,6,38,.55)'); round.addColorStop(0.45, 'rgba(90,44,96,.15)'); round.addColorStop(0.82, 'rgba(255,150,110,.4)'); round.addColorStop(1, 'rgba(255,205,140,.8)'); g.fillStyle = round; g.fillRect(tx - tw / 2, -th, tw, th + 12); g.fillRect(tx - tw * 0.64, -th - 5, tw * 1.28, 7);
    g.fillStyle = 'rgba(20,6,40,.28)'; for (let row = 0; row * 5 < th; row++) { g.fillRect(tx - tw / 2, -th + 4 + row * 5, tw, 0.5); for (let i = 0; i < 4; i++) g.fillRect(tx - tw / 2 + ((i + (row % 2) * 0.5) * tw) / 4, -th + 4 + row * 5, 0.5, 5); }
    if (roof) { g.fillStyle = 'rgba(255,170,120,.35)'; g.beginPath(); g.moveTo(tx + tw * 0.1, -th - 7); g.quadraticCurveTo(tx + tw * 0.05, -th - roof * 0.5, tx, -th - roof); g.quadraticCurveTo(tx + tw * 0.12, -th - roof * 0.5, tx + tw * 0.72, -th - 7); g.fill(); g.fillStyle = flag; g.globalAlpha = 0.8; g.fillRect(tx - tw * 0.2, -th + 3, tw * 0.4, Math.min(20, th * 0.3)); g.beginPath(); g.moveTo(tx - tw * 0.2, -th + 2.9 + Math.min(20, th * 0.3)); g.lineTo(tx, -th + 7 + Math.min(20, th * 0.3)); g.lineTo(tx + tw * 0.2, -th + 2.9 + Math.min(20, th * 0.3)); g.fill(); g.globalAlpha = 1; }
    for (let q = 0; q < th / 22 - 0.6; q++) { g.save(); g.shadowColor = lamp; g.shadowBlur = 7; g.fillStyle = '#ffe9a8'; g.beginPath(); g.roundRect(tx - 1.6 + (q % 2 ? 3 : -2), -th + 10 + q * 22, 3.2, 6, 1.6); g.fill(); g.restore(); }
  };
  tower(-58, 18, 74, 26); tower(-30, 26, 112, 40); tower(26, 20, 84, 30); tower(2, 34, 66, 0);
  g.fillStyle = wall; g.fillRect(-92, -34, 168, 46); for (let i = 0; i < 13; i++) g.fillRect(-92 + i * 13.4, -40, 7, 7); tower(72, 20, 54, 24); g.fillStyle = '#1d0b30'; g.beginPath(); g.moveTo(40, 8); g.lineTo(40, -13); g.arc(48, -13, 8, PI, 0); g.lineTo(56, 8); g.fill(); g.save(); g.shadowColor = lamp; g.shadowBlur = 9; g.fillStyle = '#ffb25a'; g.beginPath(); g.arc(48, -8, 3.6, PI, 0); g.lineTo(51.6, 8); g.lineTo(44.4, 8); g.fill(); g.restore();
  g.fillStyle = 'rgba(255,190,130,.35)'; g.fillRect(-92, -34, 168, 1.4); g.restore();
}
/** Two armies waiting: rows of helmets and spears, tall banners between them. */
function army(g: G, x0: number, x1: number, y: number, k: number, flag: string, dark: string, light: string, seed: number): void {
  const rnd = dice(seed), dir = x1 > x0 ? 1 : -1, n = Math.round(Math.abs(x1 - x0) / (6.4 * k)); for (let row = 0; row < 3; row++) for (let i = 0; i < n; i++) {
    const x = x0 + dir * (i + (row % 2) * 0.5 + (rnd() - 0.5) * 0.4) * 6.4 * k, yy = y + row * 4.6 * k + (rnd() - 0.5) * 1.6 * k, s = k * (0.88 + rnd() * 0.24); g.strokeStyle = dark; g.lineCap = 'round'; g.lineWidth = 0.95 * s; const lean = dir * (1.6 + rnd()) * s; g.beginPath(); g.moveTo(x + 2.4 * s, yy + 4 * s); g.lineTo(x + 2.4 * s + lean, yy - 15 * s); g.stroke();
    g.fillStyle = light; g.beginPath(); g.moveTo(x + 2.4 * s + lean * 1.2, yy - 19 * s); g.lineTo(x + 1.2 * s + lean, yy - 14.6 * s); g.lineTo(x + 3.6 * s + lean, yy - 14.6 * s); g.fill();
    g.fillStyle = dark; g.beginPath(); g.arc(x, yy - 5 * s, 2.5 * s, 0, TAU); g.fill(); g.beginPath(); g.ellipse(x, yy + 2 * s, 3.8 * s, 6 * s, 0, 0, TAU); g.fill(); g.strokeStyle = light; g.globalAlpha = 0.75; g.lineWidth = 0.8 * s; g.beginPath(); g.arc(x, yy - 5 * s, 2.5 * s, dir > 0 ? -1.7 : PI + 0.2, dir > 0 ? 0.1 : PI * 1.5 + 0.15); g.stroke(); g.globalAlpha = 1;
    if (row === 1 && i % 6 === 3) { g.strokeStyle = dark; g.lineWidth = 1.3 * s; g.beginPath(); g.moveTo(x, yy + 4 * s); g.lineTo(x, yy - 36 * s); g.stroke(); g.fillStyle = flag; g.beginPath(); g.moveTo(x, yy - 36 * s); g.quadraticCurveTo(x - dir * 6 * s, yy - 38.5 * s, x - dir * 13 * s, yy - 34 * s); g.lineTo(x - dir * 9.5 * s, yy - 29 * s); g.lineTo(x - dir * 13 * s, yy - 23.500 * s); g.quadraticCurveTo(x - dir * 6 * s, yy - 26 * s, x, yy - 23 * s); g.fill(); g.fillStyle = 'rgba(255,220,170,.3)'; g.fillRect(x - (dir > 0 ? 3 * s : 0), yy - 36 * s, 3 * s, 12.5 * s); }
  }
}
function land(g: G, w: number, ht: number, hor: number, rough: (x: number) => number, y: number, amp: number, fill: CanvasGradient, rim: string): void { g.beginPath(); g.moveTo(0, ht); for (let x = 0; x <= w; x += 2) g.lineTo(x, hor + y - rough(x / w) * amp); g.lineTo(w, ht); g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = rim; g.lineWidth = 1.2; g.beginPath(); for (let x = 0; x <= w; x += 2) { const q = hor + y - rough(x / w) * amp; if (x) g.lineTo(x, q); else g.moveTo(x, q); } g.stroke(); }

/** The floating arena in the middle. It is one still picture; fire, sparks and the fountain's drops are small pieces of page on top of it, so the phone never has to draw it twice. */
function arena(): HTMLElement {
  const box = h('div', 'varena'), pic = h('canvas'), d = Math.min(2, devicePixelRatio || 1), w = Math.min(innerWidth * 1.12, innerHeight * 0.6); pic.width = Math.min(1000, Math.round(w * d)); pic.height = Math.round(pic.width / ARENA_RATIO); box.append(pic); box.style.width = `${w}px`; box.style.aspectRatio = String(ARENA_RATIO);
  const place = (e: HTMLElement, [x, y]: [number, number]) => { e.style.left = `${x * 100}%`; e.style.top = `${y * 100}%`; box.append(e); };
  // The launch picture gets its first frame before this takes the phone for a moment.
  setTimeout(() => { const [a, b] = palettes(), s = photoArena(pic.getContext('2d')!, a, b); for (const f of s.fires) place(h('div', 'vfire', h('i'), h('i'), h('i'), h('b')), f); const jet = h('div', 'vjet'); for (let i = 0; i < 12; i++) { const e = h('i'), side = i % 2 ? 1 : -1; e.style.cssText = `--x:${side * (9 + ((i * 5) % 12))}cqw;--c:${side < 0 ? a.light : b.light};--s:${0.7 + (i % 3) * 0.3}cqw;animation-delay:${-i * 0.23}s`; jet.append(e); } place(jet, s.fountain); box.classList.add('in'); }, 30);
  return box;
}
export function vista(): HTMLElement {
  const [a, b] = palettes(), w = Math.max(320, innerWidth), ht = Math.max(480, innerHeight), hor = ht * 0.5, k = Math.min(1.45, w / 390), root = h('div', 'vista'); root.setAttribute('aria-hidden', 'true');
  const far = layer('v-far', w, ht, (g) => {
    land(g, w, ht, hor, ridge(3, 0.5), 22, ht * 0.21, fade(g, hor - ht * 0.16, hor, [[0, '#7d3b78'], [1, '#e2785c']]), 'rgba(255,200,150,.4)'); land(g, w, ht, hor, ridge(8, 0.46), 24, ht * 0.12, fade(g, hor - ht * 0.09, hor + 8, [[0, '#5e2c6b'], [1, '#c05c5c']]), 'rgba(255,190,140,.45)');
    castle(g, w * 0.19, hor + 4, k * 1.25, 1, a.light, a.base); castle(g, w * 0.81, hor + 4, k * 1.25, -1, b.light, b.base);
    g.fillStyle = fade(g, hor - 34, hor + 16, [[0, 'rgba(255,170,110,0)'], [1, 'rgba(255,176,120,.55)']]); g.fillRect(0, hor - 34, w, 50);
  });
  const near = layer('v-near', w, ht, (g) => {
    const rnd = dice(17); land(g, w, ht, hor, ridge(5, 0.42), 26, 20, fade(g, hor, ht, [[0, '#6d2f55'], [0.1, '#43204f'], [0.4, '#2a1745'], [1, '#120a26']]), 'rgba(255,205,150,.65)');
    // The ground runs towards the light; each side has already colored its half.
    g.save(); g.beginPath(); g.rect(0, hor + 24, w, ht); g.clip(); for (const [x, p] of [[-0.1, a], [1.1, b]] as const) { g.save(); g.translate(w * x, hor + ht * 0.2); g.scale(1, 0.42); glow(g, 0, 0, w * 0.68, [[0, p.base + 'b0'], [0.6, p.dark + '70'], [1, p.dark + '00']]); g.restore(); }
    for (let i = 0; i < 46; i++) { const u = (i / 45) * 2 - 1; g.strokeStyle = i % 3 ? 'rgba(12,4,30,.24)' : 'rgba(255,170,120,.1)'; g.lineWidth = 1 + rnd() * 2; g.beginPath(); g.moveTo(w / 2 + u * w * 0.3, hor + 26); g.quadraticCurveTo(w / 2 + u * w * 0.9, hor + ht * 0.12 + rnd() * 10, w / 2 + u * w * 2.3, ht * 0.86); g.stroke(); }
    for (let i = 0; i < 70; i++) { const q = rnd() ** 1.6, y = hor + 34 + q * ht * 0.36, x = rnd() * w, r = (1 + q * 7) * (0.5 + rnd()); g.fillStyle = 'rgba(14,5,32,.55)'; g.beginPath(); g.ellipse(x, y + r * 0.35, r * 1.5, r * 0.5, 0, 0, TAU); g.fill(); g.fillStyle = '#4a2a5c'; g.beginPath(); g.ellipse(x, y, r, r * 0.62, rnd(), 0, TAU); g.fill(); g.fillStyle = 'rgba(255,190,140,.5)'; g.beginPath(); g.ellipse(x, y - r * 0.26, r * 0.7, r * 0.22, 0, 0, TAU); g.fill(); } g.restore();
    army(g, -4, w * 0.36, hor + 24, k, a.base, '#241038', '#ffcf96', 5); army(g, w + 4, w * 0.64, hor + 24, k, b.base, '#2a0f30', '#ffcf96', 9);
    // Spears, arrows and shields left from the last battle.
    for (const [x, y, s, r] of [[0.07, 0.71, 1.5, -0.35], [0.17, 0.665, 1.05, 0.25], [0.9, 0.675, 1.15, -0.22], [0.965, 0.72, 1.6, 0.3], [0.3, 0.63, 0.7, 0.4], [0.72, 0.632, 0.72, -0.4]]) { g.save(); g.translate(w * x, ht * y); g.scale(s * k, s * k); g.fillStyle = 'rgba(10,3,25,.5)'; g.beginPath(); g.ellipse(4, 1, 12, 3, 0, 0, TAU); g.fill(); g.rotate(r); g.strokeStyle = '#1d0d30'; g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -44); g.stroke(); g.strokeStyle = 'rgba(255,190,130,.7)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(1, -4); g.lineTo(1, -44); g.stroke(); g.fillStyle = '#1d0d30'; for (const q of [-38, -41, -44]) { g.beginPath(); g.moveTo(0, q); g.lineTo(-5, q - 7); g.lineTo(0, q - 4); g.lineTo(5, q - 7); g.fill(); } g.restore(); }
    g.fillStyle = fade(g, ht * 0.66, ht, [[0, 'rgba(14,6,34,0)'], [0.5, 'rgba(14,6,34,.72)'], [1, 'rgba(12,5,28,.96)']]); g.fillRect(0, ht * 0.66, w, ht * 0.34); g.fillStyle = fade(g, 0, ht * 0.2, [[0, 'rgba(8,3,24,.6)'], [1, 'rgba(8,3,24,0)']]);
  });
  // The clouds are soft, so a small picture stretched large looks the same and moves for a fraction of the work. One picture, repeated.
  const drift = (cls: string, seed: number, rows: Parameters<typeof clouds>[4]) => { const c = document.createElement('canvas'), z = 0.6, cw = w * 1.6; c.width = Math.round(cw * z); c.height = Math.round(hor * z); const g = c.getContext('2d')!; g.scale(z, z); clouds(g, cw, hor, seed, rows); const e = h('div', `v-cloud ${cls}`); e.style.cssText = `width:${cw * 2}px;height:${hor}px;background:url("${c.toDataURL()}") 0 0/${cw}px ${hor}px repeat-x`; return e; };
  const embers = h('div', 'v-embers', ...Array.from({ length: 16 }, (_, i) => { const e = h('i'); e.style.cssText = `left:${(i * 37 + 9) % 100}%;top:${56 + ((i * 23) % 34)}%;--s:${2 + (i % 4)}px;--x:${((i * 53) % 90) - 45}px;animation-duration:${5 + (i % 5) * 1.3}s;animation-delay:${-i * 0.9}s`; return e; }));
  root.append(layer('v-sky', w, ht, (g) => sky(g, w, ht, hor)), drift('slow', 71, [[0.36, 58 * k, 3, 0.75], [0.6, 40 * k, 4, 0.7]]), drift('quick', 29, [[0.76, 24 * k, 5, 0.75], [0.14, 74 * k, 2, 0.6]]), far, near, h('div', 'v-pulse'), h('div', 'v-fog', h('i'), h('i')), arena(), embers); return root;
}

/** The view behind the end of a battle: the same two castles from a stone terrace. Gold and full of light after a win, a cold wet night after a defeat. One still picture. */
export function backdrop(mood: 'win' | 'lose' | 'draw'): HTMLElement {
  const [a, b] = palettes(), w = Math.max(320, innerWidth), ht = Math.max(480, innerHeight), hor = ht * 0.455, k = Math.min(1.5, w / 390), edge = hor + ht * 0.035;
  return layer('rback', w, ht, (g) => {
    const rnd = dice(23); sky(g, w, ht, hor); clouds(g, w, hor, 12, [[0.3, 60 * k, 3, 0.8], [0.66, 40 * k, 4, 0.75]]); if (mood === 'lose') clouds(g, w, hor, 77, [[0.16, 90 * k, 3, 1], [0.42, 80 * k, 3, 1]]);
    land(g, w, ht, hor, ridge(3, 0.5), 22, ht * 0.19, fade(g, hor - ht * 0.16, hor, [[0, '#7d3b78'], [1, '#e2785c']]), 'rgba(255,200,150,.4)');
    castle(g, w * 0.13, hor + 6, k * 1.5, 1, a.light, a.base); castle(g, w * 0.87, hor + 6, k * 1.5, -1, mood === 'win' ? a.light : b.light, mood === 'win' ? a.base : b.base); army(g, -4, w * 0.47, hor + 10, k, a.base, '#241038', '#ffcf96', 5); army(g, w + 4, w * 0.53, hor + 10, k, mood === 'win' ? a.base : b.base, '#2a0f30', '#ffcf96', 9);
    // The terrace: big worn slabs that run towards the light, behind a low balustrade.
    g.fillStyle = fade(g, edge, ht, [[0, '#8a5a86'], [0.2, '#5b3a72'], [0.55, '#2d1a4c'], [1, '#150a2c']]); g.fillRect(0, edge, w, ht - edge); const rows = 11, Y = (r: number) => edge + (ht - edge) * (r / rows) ** 1.75, X = (u: number, y: number) => w / 2 + u * w * (0.16 + 0.5 * ((y - edge) / (ht - edge)));
    for (let r = 0; r < rows; r++) for (let i = -9; i < 9; i++) { const o = (r % 2) * 0.5, y0 = Y(r), y1 = Y(r + 1), q = rnd(); g.beginPath(); g.moveTo(X(i + o, y0), y0); g.lineTo(X(i + 1 + o, y0), y0); g.lineTo(X(i + 1 + o, y1), y1); g.lineTo(X(i + o, y1), y1); g.closePath(); g.fillStyle = q > 0.5 ? `rgba(255,190,170,${(q - 0.5) * 0.26})` : `rgba(12,4,30,${(0.5 - q) * 0.5})`; g.fill(); g.strokeStyle = 'rgba(14,4,32,.55)'; g.lineWidth = 0.8 + r * 0.22; g.stroke(); g.strokeStyle = 'rgba(255,205,180,.2)'; g.lineWidth = 0.6 + r * 0.1; g.beginPath(); g.moveTo(X(i + o, y0), y0 + 1 + r * 0.15); g.lineTo(X(i + 1 + o, y0), y0 + 1 + r * 0.15); g.stroke(); }
    const post = fade(g, edge - 24 * k, edge + 4, [[0, '#c98a94'], [0.3, '#7a4f80'], [1, '#3c2356']]); for (let x = 6; x < w; x += 15 * k) { g.fillStyle = post; g.beginPath(); g.ellipse(x, edge - 7 * k, 3.6 * k, 8 * k, 0, 0, TAU); g.fill(); } g.fillStyle = post; g.fillRect(0, edge - 19 * k, w, 5 * k); g.fillRect(0, edge - 1, w, 4 * k); g.fillStyle = 'rgba(255,214,170,.75)'; g.fillRect(0, edge - 19 * k, w, 1.3); g.fillStyle = 'rgba(255,214,170,.3)'; g.fillRect(0, edge - 1, w, 1);
    if (mood === 'win') { g.save(); g.globalCompositeOperation = 'lighter'; glow(g, w / 2, hor, ht * 0.4, [[0, 'rgba(255,196,110,.5)'], [0.5, 'rgba(255,130,90,.16)'], [1, 'rgba(255,90,110,0)']]); g.translate(w / 2, edge); g.scale(1, 0.55); glow(g, 0, 90, w * 0.7, [[0, 'rgba(255,190,120,.4)'], [1, 'rgba(255,120,110,0)']]); g.restore(); }
    else { // Same place, all warmth gone.
      g.save(); g.globalCompositeOperation = 'color'; g.globalAlpha = mood === 'lose' ? 0.9 : 0.72; g.fillStyle = mood === 'lose' ? '#4a62a8' : '#4f7fe0'; g.fillRect(0, 0, w, ht); g.globalCompositeOperation = 'multiply'; g.globalAlpha = 1; g.fillStyle = mood === 'lose' ? fade(g, 0, ht, [[0, '#46548c'], [0.45, '#8f9ed0'], [1, '#54629a']]) : '#a9bdf0'; g.fillRect(0, 0, w, ht); g.restore();
      if (mood === 'lose') for (const [x, s] of [[0.05, 1], [0.2, 0.7]] as const) { for (let i = 0; i < 26; i++) { const q = i / 26, r = (9 + q * 34) * s * k; g.save(); g.globalAlpha = 0.3 * (1 - q); glow(g, w * x + Math.sin(q * 5 + x * 9) * 9 + q * 34, hor - 92 * k - q * ht * 0.3, r, [[0, '#1b2140'], [1, 'rgba(27,33,64,0)']]); g.restore(); } glow(g, w * x, hor - 88 * k * (0.7 + s * 0.3), 26 * s * k, [[0, 'rgba(255,150,70,.7)'], [1, 'rgba(255,90,40,0)']]); }
    }
    g.fillStyle = fade(g, 0, ht * 0.3, [[0, 'rgba(14,5,36,.72)'], [1, 'rgba(14,5,36,0)']]); g.fillRect(0, 0, w, ht * 0.3); g.fillStyle = fade(g, ht * 0.5, ht, [[0, 'rgba(12,4,30,0)'], [0.45, 'rgba(12,4,30,.6)'], [1, 'rgba(12,4,30,.9)']]); g.fillRect(0, ht * 0.5, w, ht * 0.5);
  });
}
