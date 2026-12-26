import type { Rarity } from '../data';
import { t } from '../text';
import { chestPicture } from './chestArt';
import { button, cardEl, coins, feedback, frames, gems, h, kit, modal } from './dom';
import type { ChestTier, Loot } from './rewards';
import { save, upgradeNeeds } from './save';

const { sin, cos, PI, random, max, min, pow, abs, exp } = Math;
const TAU = PI * 2, clamp = (v: number) => max(0, min(1, v)), rnd = (a: number, b: number) => a + random() * (b - a);
const inQ = (k: number) => k * k, outC = (k: number) => 1 - pow(1 - k, 3), back = (k: number) => 1 + 2.7 * pow(k - 1, 3) + 1.7 * pow(k - 1, 2);
const bounce = (k: number) => { const n = 7.5625, d = 2.75; if (k < 1 / d) return n * k * k; if (k < 2 / d) return n * (k -= 1.5 / d) * k + 0.75; if (k < 2.5 / d) return n * (k -= 2.25 / d) * k + 0.9375; return n * (k -= 2.625 / d) * k + 0.984375; };

type Kind = 'dot' | 'chip' | 'star' | 'shard' | 'streak' | 'smoke' | 'drop' | 'coin';
interface P { k: Kind; x: number; y: number; vx: number; vy: number; g: number; life: number; max: number; r: number; c: string; a: number; va: number; front: boolean; /** Pulled towards the chest instead of flying freely. */ pull: number; drag: number }
/** Chest transform, in units of the chest size. "cam" zooms the whole scene, "light" is the strength of the inner glow. */
/** "yaw" turns the chest itself. */
interface Pose { x: number; y: number; r: number; sx: number; sy: number; light: number; cam: number; yaw: number }
const still = (): Pose => ({ x: 0, y: 0, r: 0, sx: 1, sy: 1, light: 0, cam: 1, yaw: 0 });

/** Everything the four openings share: particles, light, shake and drawing helpers. Origin = middle of the chest, unit = chest size. */
class Stage {
  ps: P[] = []; shake = 0; flash = 0; flashC = '#fff'; time = 0; rings: { t: number; d: number; r: number; c: string; w: number }[] = [];
  g!: CanvasRenderingContext2D; u = 200; w = 0; h = 0; calm = false; /** The charge is on hold until the next tap. */ waiting = false;
  add(k: Kind, x: number, y: number, vx: number, vy: number, o: Partial<P> = {}): void { if (this.ps.length > 340) return; const life = o.life ?? 1; this.ps.push({ k, x, y, vx, vy, g: 0, r: 0.03, c: '#fff', a: rnd(0, TAU), va: rnd(-4, 4), front: true, pull: 0, drag: 0, ...o, life, max: life }); }
  burst(k: Kind, n: number, v: number, colors: string[], o: Partial<P> = {}): void { for (let i = 0; i < (this.calm ? n / 4 : n); i++) { const a = rnd(0, TAU), q = v * rnd(0.35, 1); this.add(k, 0, -0.12, cos(a) * q, sin(a) * q * 0.9 - v * 0.25, { g: 2.2, r: rnd(0.02, 0.055), life: rnd(0.8, 1.7), c: colors[(random() * colors.length) | 0], ...o }); } }
  ring(r: number, c: string, d = 0.6, w = 0.05): void { this.rings.push({ t: 0, d, r, c, w }); }
  hit(s: number, f = 0, c = '#fff'): void { if (!this.calm) { this.shake = max(this.shake, s); this.flash = max(this.flash, f); } else this.flash = max(this.flash, f * 0.3); this.flashC = c; }
  update(dt: number): void {
    this.time += dt; this.shake *= exp(-dt * 7); this.flash *= exp(-dt * 5); let n = 0;
    for (const p of this.ps) {
      p.life -= dt; if (p.life <= 0) continue;
      if (p.pull) { const d = Math.hypot(p.x, p.y) || 1; p.vx += (-p.x / d) * p.pull * dt; p.vy += (-p.y / d) * p.pull * dt; if (d < 0.1) continue; }
      const q = exp(-p.drag * dt); p.vx *= q; p.vy = p.vy * q + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt; this.ps[n++] = p;
    }
    this.ps.length = n; for (const r of this.rings) r.t += dt; this.rings = this.rings.filter((r) => r.t < r.d);
  }
  draw(front: boolean): void {
    const g = this.g, u = this.u;
    if (!front) for (const r of this.rings) { const k = r.t / r.d; g.globalAlpha = 1 - k; g.strokeStyle = r.c; g.lineWidth = u * r.w * (1 - k * 0.7); g.beginPath(); g.ellipse(0, 0, u * r.r * outC(k), u * r.r * outC(k), 0, 0, TAU); g.stroke(); }
    for (const p of this.ps) {
      if (p.front !== front) continue; const r = p.r * u, x = p.x * u, y = p.y * u; g.globalAlpha = min(1, (p.life / p.max) * 2.2) * (p.k === 'smoke' ? 0.35 : 1); g.fillStyle = p.c;
      if (p.k === 'dot') { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
      else if (p.k === 'smoke') { g.beginPath(); g.arc(x, y, r * (2 - p.life / p.max), 0, TAU); g.fill(); }
      else if (p.k === 'streak') { const v = Math.hypot(p.vx, p.vy) || 1, l = min(0.3, v * 0.09) * u; g.strokeStyle = p.c; g.lineWidth = r; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x - (p.vx / v) * l, y - (p.vy / v) * l); g.stroke(); }
      else { g.save(); g.translate(x, y); g.rotate(p.a); g.beginPath();
        if (p.k === 'chip') g.rect(-r, -r * 0.45, r * 2, r * 0.9);
        else if (p.k === 'star') for (let i = 0; i < 8; i++) { const q = i & 1 ? r * 0.32 : r * 1.5, a = (i * PI) / 4; g.lineTo(cos(a) * q, sin(a) * q); }
        else if (p.k === 'shard') { g.moveTo(0, -r * 1.7); g.lineTo(r * 0.8, 0); g.lineTo(0, r * 1.7); g.lineTo(-r * 0.8, 0); }
        else if (p.k === 'coin') g.ellipse(0, 0, r * max(0.15, abs(cos(p.a * 2))), r, 0, 0, TAU);
        else { g.moveTo(0, -r * 1.6); g.quadraticCurveTo(r * 1.1, 0, r * 0.8, r * 0.6); g.arc(0, r * 0.6, r * 0.8, 0, PI); g.quadraticCurveTo(-r * 1.1, 0, 0, -r * 1.6); }
        g.fill(); g.restore(); }
    }
    g.globalAlpha = 1;
  }
  glow(r: number, c: string, a: number, y = 0): void { const g = this.g, q = g.createRadialGradient(0, y * this.u, 0, 0, y * this.u, r * this.u); q.addColorStop(0, c); q.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = clamp(a); g.fillStyle = q; g.fillRect(-r * this.u, (y - r) * this.u, r * 2 * this.u, r * 2 * this.u); g.globalAlpha = 1; }
  rays(n: number, r: number, c: string, a: number, turn: number, wide = 0.5): void { const g = this.g; g.save(); g.rotate(turn); const q = g.createRadialGradient(0, 0, 0, 0, 0, r * this.u); q.addColorStop(0, c); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.globalAlpha = clamp(a); for (let i = 0; i < n; i++) { const b = (i * TAU) / n, d = (PI / n) * wide * (i & 1 ? 0.6 : 1); g.beginPath(); g.moveTo(0, 0); g.lineTo(cos(b - d) * r * this.u, sin(b - d) * r * this.u); g.lineTo(cos(b + d) * r * this.u, sin(b + d) * r * this.u); g.fill(); } g.restore(); g.globalAlpha = 1; }
  bolt(a: number, r0: number, r1: number, c: string): void { const g = this.g, u = this.u; for (const [w, col] of [[0.05, c], [0.018, '#fff']] as const) { g.strokeStyle = col; g.lineWidth = w * u; g.lineJoin = 'round'; g.beginPath(); let s = 7; for (let i = 0; i <= 6; i++) { s = (s * 16807 + a * 99991) % 2147; const r = r0 + ((r1 - r0) * i) / 6, j = i && i < 6 ? ((s % 100) / 100 - 0.5) * 0.24 : 0; g.lineTo(cos(a + j) * r * u, sin(a + j) * r * u); } g.stroke(); } }
}

/** One opening. Times in seconds. Each tier is staged differently; none of them knows what is inside. */
interface Show {
  /** The charge stops at each of these points and waits for another tap. The last tap opens it. */
  gates: number[];
  arriveSec: number; chargeSec: number; colors: string[]; sound: 'openCommon' | 'openRare' | 'openEpic' | 'openLegendary';
  arrive(k: number, s: Stage): Pose;
  idle(t: number, s: Stage): Pose;
  /** beat(n) is true once, when the charge passes the n-th of "beats" marks. */
  charge(k: number, s: Stage, beat: (at: number) => boolean, art: HTMLElement): Pose;
  open(s: Stage): void;
  /** Light and scenery behind the chest. "lit" goes 0..1 after the lid is off. */
  back(s: Stage, charge: number, lit: number): void;
}
const WOOD = ['#d79a5c', '#b97440', '#8f5a30'], ICE = ['#bfe6ff', '#4fb2ff', '#ffffff'], VIO = ['#d9a3ff', '#b04bff', '#ff9df2', '#ffffff'], GOLD = ['#ffc93c', '#fff0a0', '#f0a21c', '#ffffff'];

const SHOWS: Record<ChestTier, Show> = {
  // Wood: falls on the floor, rattles, and the lid flips off. Quick and homely.
  common: {
    gates: [0.5], arriveSec: 0.6, chargeSec: 0.8, colors: WOOD, sound: 'openCommon',
    arrive(k, s) { const b = bounce(k); if (k > 0.36 && !s.rings.length && k < 0.42) { s.ring(0.8, 'rgba(255,240,200,.8)', 0.4); for (let i = 0; i < 9; i++) s.add('smoke', rnd(-0.4, 0.4), 0.42, rnd(-0.7, 0.7), rnd(-0.25, 0), { r: rnd(0.05, 0.1), life: 0.6, c: '#ffe7bd', drag: 3 }); s.hit(0.02); feedback.play('thud'); } const q = k > 0.36 ? exp(-(k - 0.36) * 9) * sin((k - 0.36) * 30) * 0.16 : 0; return { ...still(), y: -3 * (1 - b), sx: 1 + q, sy: 1 - q }; },
    idle(t) { const n = t % 1.6, q = n < 0.35 ? sin(n * 36) * 0.05 * (1 - n / 0.35) : 0; return { ...still(), r: q, light: 0.1 }; },
    charge(k, s, beat) { for (const at of [0.05, 0.3, 0.55, 0.8]) if (beat(at)) { feedback.play('thud', { size: 1.6 - at }); feedback.buzz(12); s.burst('chip', 4, 0.7, WOOD, { r: 0.025 }); } const n = (k * 3) % 1; return { ...still(), y: -abs(sin(n * PI)) * 0.1 * (0.6 + k), r: sin(k * 40) * 0.09, sx: 1 + (n < 0.15 ? 0.08 : 0), sy: 1 - (n < 0.15 ? 0.1 : 0), light: k * 0.5 }; },
    open(s) { s.burst('chip', 26, 1.7, WOOD); s.burst('dot', 16, 1.2, ['#ffe9a8', '#ffc93c']); s.ring(1.1, 'rgba(255,233,168,.9)', 0.5); s.hit(0.02, 0.25, '#ffe9a8'); },
    back(s, c, lit) { s.glow(1.5, 'rgba(255,214,140,.9)', 0.25 + c * 0.2 + lit * 0.35); },
  },
  // Steel: slides in under searchlights, three latches snap open one after the other, light fans out.
  rare: {
    gates: [0.32, 0.6], arriveSec: 0.7, chargeSec: 1.35, colors: ICE, sound: 'openRare',
    arrive(k, s) { if (k > 0.75 && k < 0.8 && !s.rings.length) { s.ring(0.9, 'rgba(160,215,255,.8)', 0.4); feedback.play('thud', { size: 0.8 }); } const e = back(clamp(k)); return { ...still(), x: -2.2 * (1 - e), r: (1 - e) * 0.25, yaw: (1 - e) * 2.4, light: 0.1 }; },
    idle(t) { return { ...still(), yaw: sin(t * 1.1) * 0.22, y: sin(t * 2.4) * 0.012, light: 0.3 + sin(t * 3) * 0.12 }; },
    charge(k, s, beat, art) { [0.12, 0.4, 0.68].forEach((at, i) => { if (beat(at)) { art.classList.add(`u${i}`); feedback.play('latch', { size: 0.9 + i * 0.18 }); feedback.buzz(14); s.ring(0.5 + i * 0.2, '#bfe6ff', 0.35, 0.03); for (let q = 0; q < 6; q++) s.add('streak', -0.24 + i * 0.24, 0, rnd(-1.4, 1.4), rnd(-1.4, 0.2), { r: 0.014, life: 0.35, c: '#fff' }); s.hit(0.012); } }); const p = k > 0.8 ? (k - 0.8) / 0.2 : 0; return { ...still(), sy: 1 - p * 0.14, sx: 1 + p * 0.07, y: p * 0.05, light: 0.3 + k * 0.7, cam: 1 + k * 0.06 }; },
    open(s) { for (let i = 0; i < 34; i++) { const a = -PI / 2 + rnd(-1.1, 1.1), v = rnd(1.4, 3.4); s.add('streak', 0, -0.05, cos(a) * v, sin(a) * v, { r: rnd(0.012, 0.03), life: rnd(0.4, 0.9), c: ICE[(random() * 3) | 0], drag: 1.6, front: false }); } s.burst('star', 14, 1.6, ICE, { g: 0.6 }); s.ring(1.7, '#bfe6ff', 0.7, 0.06); s.hit(0.022, 0.45, '#d9f0ff'); },
    back(s, c, lit) {
      const g = s.g, u = s.u; for (const q of [-1, 1]) { const a = -PI / 2 + q * (0.62 + 0.18 * sin(s.time * 1.1 + q)) * (1 - lit * 0.5); g.save(); g.translate(q * -1.1 * u, 1.3 * u); g.rotate(a + PI / 2 + q * 0.12); const f = g.createLinearGradient(0, 0, 0, -3.4 * u); f.addColorStop(0, 'rgba(150,210,255,.55)'); f.addColorStop(1, 'rgba(150,210,255,0)'); g.fillStyle = f; g.globalAlpha = 0.5 + c * 0.4; g.beginPath(); g.moveTo(-0.06 * u, 0); g.lineTo(0.06 * u, 0); g.lineTo(0.55 * u, -3.4 * u); g.lineTo(-0.55 * u, -3.4 * u); g.fill(); g.restore(); } g.globalAlpha = 1;
      s.glow(1.4, 'rgba(90,170,255,.9)', 0.3 + c * 0.3 + lit * 0.3); if (lit) s.rays(11, 2.6, 'rgba(190,230,255,.8)', lit * 0.5, sin(s.time * 0.4) * 0.3, 0.7);
    },
  },
  // Crystal: hovers in the dark, swallows energy from the whole room, goes silent for a moment, then shatters the silence.
  epic: {
    gates: [0.3, 0.62], arriveSec: 0.9, chargeSec: 2.1, colors: VIO, sound: 'openEpic',
    arrive(k, s) { if (random() < 0.7) { const a = rnd(0, TAU); s.add('shard', cos(a) * 1.4, sin(a) * 1.4, 0, 0, { pull: 5, r: rnd(0.02, 0.05), life: 1, c: VIO[(random() * 3) | 0] }); } const e = outC(k); return { ...still(), y: -0.08 * e, sx: e, sy: e * (2 - e), yaw: (1 - e) * 9, light: k * 0.4 }; },
    idle(t, s) { if (random() < 0.25) { const a = rnd(0, TAU); s.add('dot', cos(a) * 1.1, sin(a) * 1.1, -sin(a) * 0.7, cos(a) * 0.7, { pull: 1.6, r: 0.016, life: 1.4, c: VIO[(random() * 3) | 0], front: random() < 0.5 }); } return { ...still(), yaw: sin(t * 0.8) * 0.4, y: -0.08 + sin(t * 2) * 0.035, r: sin(t * 1.3) * 0.03, light: 0.45 + sin(t * 4) * 0.15 }; },
    charge(k, s, beat) {
      [0, 0.32].forEach((at, i) => { if (beat(at)) { feedback.play('crystal', { size: 1 + i * 0.35 }); s.burst('shard', 9 + i * 6, 1.5 + i * 0.6, VIO, { g: 1, drag: 1, r: 0.03, life: 0.8 }); s.ring(0.8 + i * 0.4, '#d9a3ff', 0.5, 0.05); s.hit(0.02, 0.2, '#d9a3ff'); feedback.buzz([14, 20, 14]); } });
      if (beat(0.63)) feedback.play('rise', { size: 1.05 });
      const dead = k > 0.86; // the breath before the blast
      if (!dead) for (let i = 0; i < (s.waiting ? (random() < 0.3 ? 1 : 0) : 1 + k * 4); i++) { const a = rnd(0, TAU), r = rnd(1.2, 2); s.add(random() < 0.3 ? 'shard' : 'streak', cos(a) * r, sin(a) * r, -sin(a) * 1.8, cos(a) * 1.8, { pull: 6 + k * 8, r: rnd(0.014, 0.03), life: 1.1, c: VIO[(random() * 4) | 0], front: random() < 0.5 }); }
      if (beat(0.68) || beat(0.78)) { feedback.buzz(16); s.hit(0.014, 0.12, '#d9a3ff'); }
      if (beat(0.86)) { s.ps.length = 0; s.ring(0.05, '#fff', 0.1); }
      const j = dead ? 0 : k * k * 0.03, q = dead ? (k - 0.86) / 0.14 : 0;
      return { ...still(), x: rnd(-j, j), y: -0.08 - k * 0.1 + rnd(-j, j), r: sin(k * 60) * 0.03 * k, sx: 1 + k * 0.08 - q * 0.32, sy: 1 + k * 0.08 - q * 0.32, light: dead ? 0.1 : 0.45 + k * 0.55, cam: 1 + k * 0.14 };
    },
    open(s) { s.burst('shard', 46, 3, VIO, { g: 0.5, drag: 1.4, life: 1.5, r: 0.05 }); s.burst('dot', 30, 2.2, VIO, { g: 0.2, drag: 1 }); s.ring(2.4, '#ff9df2', 0.7, 0.1); s.ring(1.6, '#fff', 0.45, 0.05); s.ring(3, '#b04bff', 1, 0.05); s.hit(0.05, 0.8, '#efc7ff'); feedback.buzz([50, 40, 30]); },
    back(s, c, lit) { const dead = c > 0.86 && !lit; s.glow(1.7, 'rgba(176,75,255,.95)', dead ? 0.1 : 0.4 + c * 0.35 + lit * 0.3); if (c > 0.15 && !dead && !lit) { const n = Math.floor(s.time * 14); for (let i = 0; i < 1 + c * 3; i++) if ((n * 7 + i * 3) % 4 < 3) s.bolt(((n * 2.399 + i * 2.1) % TAU), 0.42, 0.7 + c * 0.7, 'rgba(200,120,255,.9)'); } if (lit) { s.rays(9, 2.8, 'rgba(222,150,255,.75)', lit * 0.6, s.time * 0.25, 0.8); for (let i = 0; i < 3; i++) { const g = s.g; g.globalAlpha = lit * 0.5; g.strokeStyle = VIO[i]; g.lineWidth = s.u * 0.018; g.beginPath(); g.ellipse(0, 0, s.u * (0.85 + i * 0.16), s.u * (0.24 + i * 0.05), s.time * (0.5 + i * 0.2) + i, 0, TAU); g.stroke(); } s.g.globalAlpha = 1; } },
  },
  // Gold: one golden drop falls into the dark, a pool spreads, the chest rises out of it. Three heartbeats of light. Then sunrise.
  legendary: {
    gates: [0.26, 0.51, 0.71], arriveSec: 2, chargeSec: 2.7, colors: GOLD, sound: 'openLegendary',
    arrive(k, s) {
      if (k < 0.3) { if (s.ps.length < 1) s.add('drop', 0, -2, 0, 0.6, { g: 9, r: 0.09, life: 0.62, c: '#ffc93c', a: 0, va: 0 }); return { ...still(), sx: 0, sy: 0 }; }
      if (k < 0.34 && !s.rings.length) { feedback.play('drip'); s.ring(1.5, '#ffc93c', 0.9, 0.05); s.ring(0.9, '#fff0a0', 0.6, 0.04); for (let i = 0; i < 18; i++) s.add('drop', 0, 0.4, rnd(-1.2, 1.2), rnd(-2.4, -0.8), { g: 6, r: rnd(0.02, 0.045), life: 0.8, c: GOLD[(random() * 3) | 0] }); }
      const e = outC(clamp((k - 0.36) / 0.64)); return { ...still(), yaw: (1 - e) * 4.4, y: 0.55 * (1 - e), sx: 0.55 + 0.45 * e, sy: e, light: e * 0.5, cam: 1.18 - 0.18 * e };
    },
    idle(t, s) { if (random() < 0.3) s.add('star', rnd(-0.8, 0.8), rnd(-0.6, 0.5), 0, -0.15, { r: rnd(0.012, 0.03), life: 0.9, c: GOLD[(random() * 4) | 0], front: random() < 0.6 }); return { ...still(), yaw: sin(t * 0.9) * 0.3, y: sin(t * 1.8) * 0.02, light: 0.55 + sin(t * 2.6) * 0.15 }; },
    charge(k, s, beat) {
      [0.02, 0.29, 0.54].forEach((at, i) => { if (beat(at)) { feedback.play('beat', { size: i }); feedback.buzz([20, 60, 14]); s.ring(0.9 + i * 0.45, i === 2 ? '#fff' : '#ffc93c', 0.8, 0.06); s.hit(0.014 + i * 0.01, 0.12 + i * 0.1, '#ffe07a'); s.burst('coin', 5 + i * 5, 1.4 + i * 0.4, GOLD); } });
      if (beat(0.74)) feedback.play('rise', { size: 0.45 });
      if (k > 0.7) for (let i = 0; i < 3; i++) s.add('streak', rnd(-0.5, 0.5), 0.45, rnd(-0.1, 0.1), rnd(-3.6, -2), { r: rnd(0.01, 0.025), life: 0.6, c: GOLD[(random() * 3) | 0], front: random() < 0.4 });
      const p = [0.02, 0.29, 0.54].reduce((a, at) => { const q = (k - at) / 0.2; return q > 0 && q < 1 ? max(a, sin(q * PI)) : a; }, 0), up = clamp((k - 0.7) / 0.3);
      return { ...still(), y: -0.16 * inQ(up), sx: 1 + p * 0.1 - up * 0.04, sy: 1 + p * 0.07 + up * 0.05, r: up * rnd(-0.02, 0.02), light: 0.5 + p * 0.3 + up * 0.5, cam: 1 + k * 0.24 };
    },
    open(s) { s.burst('coin', 46, 2.7, GOLD, { g: 2.6, life: 1.9, r: 0.045 }); s.burst('star', 34, 2.6, GOLD, { g: 0.3, drag: 1.2, life: 1.8 }); s.burst('drop', 20, 2.2, GOLD); s.ring(3.2, '#fff0a0', 1.1, 0.12); s.ring(2.2, '#fff', 0.7, 0.07); s.hit(0.045, 1, '#fff6d2'); feedback.buzz([60, 50, 40, 50, 90]); },
    back(s, c, lit) {
      const g = s.g, u = s.u, pool = s.time > 0.6 ? outC(clamp((s.time - 0.6) / 1.1)) : 0; if (pool) { g.globalAlpha = 0.9; const f = g.createRadialGradient(0, 0.46 * u, 0, 0, 0.46 * u, u * 1.05); f.addColorStop(0, '#fff0a0'); f.addColorStop(0.55, '#ffc93c'); f.addColorStop(0.8, '#c9780e'); f.addColorStop(1, 'rgba(120,60,0,0)'); g.fillStyle = f; g.beginPath(); g.ellipse(0, 0.46 * u, u * pool * (0.98 + sin(s.time * 2) * 0.015), u * 0.2 * pool, 0, 0, TAU); g.fill(); g.globalAlpha = 1; }
      s.rays(12, 3.4, 'rgba(255,214,90,.75)', pool * (0.18 + c * 0.3 + lit * 0.45), s.time * 0.16, 0.62); if (lit) s.rays(8, 2.4, 'rgba(255,255,230,.8)', lit * 0.4, -s.time * 0.22, 0.4); s.glow(1.6, 'rgba(255,196,60,.95)', pool * (0.35 + c * 0.35 + lit * 0.3));
      if (lit && random() < 0.35 && !s.calm) s.add('coin', rnd(-1.6, 1.6), -2.4, rnd(-0.1, 0.1), rnd(0.3, 0.9), { r: rnd(0.018, 0.035), life: 3.2, c: GOLD[(random() * 3) | 0], front: false });
    },
  },
};

/** How cards leave each chest: tossed out, shot along a beam, spun out of the crystal, or lowered from the light. */
const ENTER: Record<ChestTier, (dx: number, dy: number) => Keyframe[]> = {
  common: (dx, dy) => [{ transform: `translate(${dx}px, ${dy}px) scale(.15) rotate(${rnd(-50, 50)}deg)`, opacity: 0 }, { transform: `translate(${dx * 0.4}px, ${dy * 0.55 - 40}px) scale(1.12)`, opacity: 1, offset: 0.45 }, { transform: 'translateY(0) scale(1.1, .88)', offset: 0.78 }, { transform: 'none' }],
  rare: (dx, dy) => [{ transform: `translate(${dx}px, ${dy}px) scale(.1, 1.5)`, opacity: 0, filter: 'brightness(3)' }, { transform: 'translateY(-10px) scale(.94, 1.12)', opacity: 1, filter: 'brightness(1.8)', offset: 0.5 }, { transform: 'none', filter: 'none' }],
  epic: (dx, dy) => [{ transform: `translate(${dx}px, ${dy}px) rotate(-400deg) scale(.05)`, opacity: 0 }, { transform: `translate(${dx * 0.5 - dy * 0.3}px, ${dy * 0.5}px) rotate(-150deg) scale(.7)`, opacity: 1, offset: 0.4 }, { transform: 'rotate(8deg) scale(1.1)', offset: 0.82 }, { transform: 'none' }],
  legendary: () => [{ transform: 'translateY(-70vh) scale(1.25)', opacity: 0, filter: 'brightness(2.4)' }, { transform: 'translateY(-16px) scale(1.12)', opacity: 1, filter: 'brightness(1.5)', offset: 0.62 }, { transform: 'none', filter: 'none' }],
};
const HOLD: Record<Rarity, number> = { uncommon: 0.28, common: 0.36, rare: 0.6, epic: 1.2, legendary: 2.25 };

/** Plays the opening of a chest whose contents were already decided and saved. Every tap takes it one step further; once it is awake it can be skipped. */
export function openChest(tier: ChestTier, loot: Loot, done: () => void, /** The chest was already on screen and has just been tapped. */ awake = false, /** Name to show instead of the tier's. */ name?: string): void {
  const show = SHOWS[tier], s = new Stage(), beam = { common: '255,214,140', rare: '170,225,255', epic: '255,140,245', legendary: '255,226,120' }[tier]; s.calm = save.reducedMotion;
  const backCv = h('canvas', 'cv'), frontCv = h('canvas', 'cv front'), art = h('div', 'chestart big'), flash = h('div', 'cflash'), head = h('div', 'chead', h('b', '', name ?? t(`shop.chest.${tier}`)), h('small', '', name ? '' : t(`shop.tier.${tier}`)));
  const box = chestPicture(tier, min(300, innerHeight * 0.38)), latch = [0, 0, 0]; art.append(box.el); let lift = 0;
  const hint = h('p', 'hint', t(`shop.taps.${tier}.0`)), pips = h('div', 'tapmarks', ...Array.from({ length: show.gates.length + 1 }, () => h('i'))), row = h('div', `loot n${loot.cards.length + 1}`), spot = h('div', 'spot'), foot = h('div', 'cfoot'), skip = button('btn plain skip', () => finish(), t('shop.skip'), kit('i-fwd2'));
  const m = modal(`chestopen t-${tier}`, backCv, art, frontCv, head, spot, row, hint, pips, foot, flash, skip); skip.hidden = true; m.root.dataset.stage = 'arrive';
  type Phase = 'arrive' | 'idle' | 'charge' | 'hold' | 'open' | 'reveal' | 'done';
  /** Taps so far, how far the charge is, and a tap that came early. */
  let taps = 0, charge = 0, early = false;
  let phase: Phase = 'arrive', at = 0, lit = 0, lidK = 0, next = 0, wait = 0, chestY = 0.4, chestK = 1; const hitMarks = new Set<number>();
  const go = (p: Phase) => { phase = p; at = 0; m.root.dataset.stage = p; };
  const tapped = () => {
    taps++; pips.children[taps - 1]?.classList.add('on'); hint.classList.add('off'); skip.hidden = false; go('charge'); feedback.play('pick'); art.animate([{ filter: 'brightness(1.7)' }, { filter: 'none' }], 180);
  };
  const pop = () => { hint.remove(); pips.remove(); go('open'); art.classList.add('u0', 'u1', 'u2', 'isopen'); show.open(s); feedback.play(show.sound); feedback.buzz(40); };

  // Every card and the coins get a fixed place first, so nothing moves around while they arrive.
  const items = loot.cards.map((l) => {
    const face = cardEl(l.card), back = h('div', `cback b-${l.rarity}`), flip = h('div', 'flip', face, back), need = upgradeNeeds(l.card), have = save.copies[l.card], full = need && have >= need.copies;
    const bar = h('div', `cbar${full ? ' full' : ''}`, h('i'), h('span', '', need ? (full ? t('shop.ready') : t('shop.need', { have, need: need.copies })) : t('shop.maxed'))); (bar.firstChild as HTMLElement).style.width = need ? min(100, (have / need.copies) * 100) + '%' : '100%';
    return { rarity: l.rarity, el: h('div', `lootcard r-${l.rarity} wait${l.isNew ? ' first' : ''}`, flip, h('b', '', t('shop.copies', { n: l.copies })), bar, l.isNew ? h('span', 'newtag', t('cards.newTag')) : null) };
  });
  const purse = h('div', 'lootcard money wait', coins(`+${loot.coins}`, 'huge'), loot.gems ? gems(`+${loot.gems}`, 'huge') : null); row.append(...items.map((i) => i.el), purse);

  const show1 = (i: number, fast: boolean) => {
    const it = items[i], el = it?.el ?? purse; el.classList.remove('wait'); el.classList.add('got');
    if (fast || save.reducedMotion) return;
    const r = el.getBoundingClientRect(), c = art.getBoundingClientRect(), dx = c.left + c.width / 2 - r.left - r.width / 2, dy = c.top + c.height * 0.45 - r.top - r.height / 2;
    if (!it) { feedback.play('coin'); el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(.2)`, opacity: 0 }, { transform: 'scale(1.15)', opacity: 1, offset: 0.7 }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.8,.3,1)' }); return; }
    const flip = el.querySelector<HTMLElement>('.flip')!, top = it.rarity === 'legendary', epic = it.rarity === 'epic' || top, ms0 = top ? 2300 : 1250, W = m.root.getBoundingClientRect(), sx = W.left + W.width / 2 - r.left - r.width / 2, sy = W.top + W.height * 0.52 - r.top - r.height / 2;
    if (epic) {
      // The best cards stop in the middle, face down, before turning over.
      // A legendary card hangs there longer, trembling, before its gold breaks through.
      el.style.zIndex = '6'; const word = h('b', 'sword', t(`rarity.${it.rarity}`)); spot.replaceChildren(h('i', 'srays'), word); spot.className = `spot on r-${it.rarity}`; setTimeout(() => (spot.className = `spot r-${it.rarity}`), ms0 * 0.78); s.ring(1.4, top ? '#ffd75a' : '#ff9df2', 0.7, 0.05); s.hit(0.012); if (top) { feedback.play('beat', { size: 1.4 }); setTimeout(() => phase === 'reveal' && feedback.play('rise', { size: 0.55 }), 420); }
      el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(.2)`, opacity: 0 }, { transform: `translate(${sx}px, ${sy}px) scale(${top ? 2 : 1.9})`, opacity: 1, offset: top ? 0.16 : 0.28, easing: 'ease-out' }, ...(top ? [0.24, 0.29, 0.34, 0.38, 0.42].map((offset, k) => ({ transform: `translate(${sx + (k % 2 ? 5 : -5) * (0.5 + k * 0.25)}px, ${sy}px) rotate(${k % 2 ? 2 : -2}deg) scale(${2 + k * 0.03})`, offset })) : []), { transform: `translate(${sx}px, ${sy}px) scale(${top ? 2.4 : 2.05})`, offset: top ? 0.56 : 0.6, easing: 'ease-out' }, { transform: `translate(${sx}px, ${sy}px) scale(${top ? 2.3 : 2.05})`, offset: 0.8, easing: 'cubic-bezier(.5,0,.3,1)' }, { transform: 'none' }], { duration: ms0 }).onfinish = () => { el.style.zIndex = ''; };
      flip.animate([{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(180deg)', offset: top ? 0.44 : 0.36 }, { transform: top ? 'rotateY(-360deg)' : 'rotateY(0)', offset: top ? 0.58 : 0.6 }, { transform: top ? 'rotateY(-360deg)' : 'none' }], { duration: ms0, easing: 'ease-in-out' });
      setTimeout(() => { if (el.isConnected && phase === 'reveal') { feedback.play(top ? 'revealLegendary' : 'revealEpic'); feedback.buzz(top ? [40, 40, 40, 40, 120] : [25, 30, 45]); s.hit(top ? 0.05 : 0.025, top ? 0.8 : 0.4, top ? '#fff3c0' : '#ffd9f6'); s.ring(2.6, top ? '#ffe27a' : '#ff9df2', 0.8, 0.09); s.burst(top ? 'coin' : 'shard', top ? 50 : 26, top ? 3 : 2.3, top ? GOLD : VIO, { g: 1.6, drag: 0.8 }); word.classList.add('on'); spot.classList.add('burst'); el.classList.add('shine'); } else el.classList.add('shine'); }, ms0 * 0.5);
    } else {
      const rare = it.rarity === 'rare', ms = (rare ? 560 : 400) * (tier === 'legendary' ? 1.25 : 1);
      el.animate(ENTER[tier](dx, dy), { duration: ms, easing: 'cubic-bezier(.2,.75,.3,1)' });
      if (rare) { flip.animate([{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(180deg)', offset: 0.35 }, { transform: 'none' }], { duration: ms, easing: 'ease-in-out' }); setTimeout(() => el.classList.add('shine'), ms * 0.7); }
      feedback.play(rare ? 'revealRare' : 'reveal');
    }
  };
  const summary = () => { go('done'); skip.remove(); head.classList.add('sum'); head.firstElementChild!.textContent = t('shop.got'); foot.append(button('btn go', () => { m.close(); done(); }, t('shop.done'))); };
  const finish = () => { if (phase === 'done') return; if (phase !== 'reveal' && phase !== 'open') pop(); go('reveal'); row.getAnimations({ subtree: true }).forEach((a) => { if (a.effect?.getComputedTiming().endTime !== Infinity) a.finish(); }); while (next <= items.length) show1(next++, true); items.forEach((i) => i.rarity !== 'common' && i.el.classList.add('shine')); lidK = lit = 1; summary(); };
  m.root.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (phase === 'arrive' || phase === 'idle' || phase === 'hold') tapped();
    else if (phase === 'charge') early = true;
    else if (phase === 'reveal') { row.getAnimations({ subtree: true }).forEach((q) => { if (q.effect?.getComputedTiming().endTime !== Infinity) q.finish(); }); spot.className = 'spot'; wait = 0; } // next card now
  });

  if (awake) { go('idle'); s.time = 2; tapped(); }
  const fit = () => { const d = min(2, devicePixelRatio || 1); for (const c of [backCv, frontCv]) { const w = Math.round(c.clientWidth * d), q = Math.round(c.clientHeight * d); if (c.width !== w || c.height !== q) { c.width = w; c.height = q; } } s.w = backCv.width; s.h = backCv.height; return d; };
  frames((dt) => {
    if (!m.root.isConnected) return false;
    at += dt; const d = fit(), size = art.offsetWidth; let p: Pose = still(), c = 0;
    if (phase === 'arrive') { const k = min(1, at / (s.calm ? 0.25 : show.arriveSec)); p = s.calm ? still() : show.arrive(k, s); if (k >= 1) go('idle'); }
    else if (phase === 'idle') p = s.calm ? still() : show.idle(at, s);
    else if (phase === 'charge' || phase === 'hold') {
      const stop = show.gates[taps - 1] ?? 1; s.waiting = phase === 'hold'; if (phase === 'charge') charge = min(stop, charge + dt / (s.calm ? 0.5 : show.chargeSec)); c = charge; p = show.charge(c, s, (b) => { if (c < b || hitMarks.has(b)) return false; hitMarks.add(b); return true; }, art); if (s.calm) p = { ...still(), light: c };
      if (phase === 'hold') { const q = 1 + sin(at * 5.5) * 0.014; p.sx *= q; p.sy *= 2 - q; }
      else if (c >= 1) pop();
      else if (c >= stop) { art.classList.add(`s${taps}`); if (early) { early = false; tapped(); } else { go('hold'); hint.textContent = t(`shop.taps.${tier}.${taps}`); hint.classList.remove('off'); } }
    }
    else {
      lit = min(1, lit + dt * 3); lidK = min(1, lidK + dt / (tier === 'legendary' ? 0.9 : 0.5)); const q = min(1, lidK * 1.4); p = { ...still(), sx: 1 + 0.2 * exp(-q * 6) * cos(q * 14), sy: 1 - 0.2 * exp(-q * 6) * cos(q * 14), light: 1, y: tier === 'common' || tier === 'rare' ? 0 : sin(s.time * 2) * 0.02 };
      if (phase === 'open' && at > (tier === 'legendary' ? 0.75 : 0.42)) { go('reveal'); wait = 0.12; }
      if (phase === 'reveal') { wait -= dt; if (wait <= 0) { if (next <= items.length) { wait = (s.calm ? 0.15 : items[next] ? HOLD[items[next].rarity] : 0.35) * (tier === 'legendary' ? 1.1 : 1); show1(next++, false); } else summary(); } }
      // The chest steps back to make room for the cards.
      const e = 1 - exp(-dt * 6); chestY += (0.17 - chestY) * e; chestK += (0.62 - chestK) * e;
    }
    s.update(dt);
    const H = m.root.clientHeight, W = m.root.clientWidth, cx = W / 2, cy = H * chestY, sh = s.shake * size, ox = rnd(-sh, sh), oy = rnd(-sh, sh), cam = p.cam;
    art.style.transform = `translate(${cx + p.x * size + ox}px, ${cy + p.y * size * chestK + oy}px) translate(-50%, -50%) rotate(${p.r}rad) scale(${p.sx * chestK * cam}, ${p.sy * chestK * cam})`;
    // The lid strains against its lock while the energy builds, then flies open and swings back a little.
    latch.forEach((v, i) => { latch[i] = v + ((art.classList.contains(`u${i}`) ? 1 : 0) - v) * (1 - exp(-dt * 18)); }); lift += ((phase === 'charge' || phase === 'hold' ? c * 0.07 * (0.6 + 0.4 * sin(s.time * 31)) : 0) - lift) * min(1, dt * 14);
    Object.assign(box.pose, { t: s.time, open: lidK > 0 ? back(clamp(lidK)) : s.calm ? 0 : lift, latch, charge: phase === 'charge' || phase === 'hold' ? c : lidK > 0 ? 1 : 0, yaw: p.yaw }); box.draw(); art.style.setProperty('--light', p.light.toFixed(2));
    s.u = size * d * chestK * cam;
    for (const [cv, front] of [[backCv, false], [frontCv, true]] as const) { const g = (s.g = cv.getContext('2d')!); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.translate((cx + ox) * d, (cy + oy) * d); if (!front) show.back(s, phase === 'charge' || phase === 'hold' ? c : 0, lit); s.draw(front);
      // Light pours out of the open chest: a soft cone behind the lid, a thin veil in front of it.
      if (lit) { const u = s.u, top = -3.4 * u, wide = (0.95 + 0.05 * sin(s.time * 3)) * u, q = g.createLinearGradient(0, 0.1 * u, 0, top); q.addColorStop(0, `rgba(${beam},${front ? 0.32 : 0.75})`); q.addColorStop(1, `rgba(${beam},0)`); g.globalCompositeOperation = 'lighter'; g.globalAlpha = lit; g.fillStyle = q; for (const k of [1, 0.6]) { g.beginPath(); g.moveTo(-0.3 * u * k, 0.02 * u); g.lineTo(0.3 * u * k, 0.02 * u); g.lineTo(wide * k, top); g.lineTo(-wide * k, top); g.fill(); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; } }
    flash.style.background = s.flashC; flash.style.opacity = String(min(1, s.flash));
  });
}
