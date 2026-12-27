import type { Feedback } from '../audio/feedback';
import { COLS } from '../sim/match';
import type { SimEvent, Unit } from '../sim/types';
import type { Fx } from './fx';

type MagicEvent = Extract<SimEvent, { type: 'magic' }>;
export interface MagicStage { fx: Fx; fb: Feedback; col: number; foe: number; bump(amount: number, freeze?: number): void; at(u: Unit | null): { x: number; y: number; z: number; tall: number } | null }
const R = Math.random;

/** What every special power of the arena cards looks and sounds like at the moment it happens. */
export function showMagic(e: MagicEvent, s: MagicStage): void {
  const { fx, fb, col } = s, { x, y, r } = e, pan = { pan: x / COLS }, v = s.at(e.unit), tall = v?.tall ?? 1.6, z = v?.z ?? 0;
  const rise = (n: number, tints: number[], w = 0.9, size = 0.24) => { for (let i = 0; i < n * fx.density; i++) fx.add('dot', x + (R() - 0.5) * w * 2, y + (R() - 0.5) * w, { z: z + R() * tall * 0.6, vz: 1.4 + R() * 2, size, grow: -0.25, life: 0.7, fade: 0.8, tint: tints[i % tints.length] }); };
  const inward = (n: number, rad: number, tints: number[]) => { for (let i = 0; i < n * fx.density; i++) { const a = R() * 6.3; fx.add('dot', x + Math.cos(a) * rad, y + Math.sin(a) * rad, { z: z + 0.4 + R() * tall * 0.8, vx: -Math.cos(a) * rad * 2.2, vy: -Math.sin(a) * rad * 2.2, size: 0.28, life: 0.42, tint: tints[i % tints.length] }); } };
  switch (e.kind) {
    case 'pounce': fx.ring(x, y, r, 0xffffff, 0.28); fx.ring(x, y, r * 0.7, col, 0.42); fx.crack(x, y, r * 1.2); fx.puff(x, y, 8, 1); fx.splash(x, y, col, 3.2, 9); s.bump(2.2, 0.03); fb.play('slam', { ...pan, size: 0.7 }); break;
    case 'grow': rise(12, [0x9ce05a, 0xffffff, 0x5fae3c]); fx.ring(x, y, 1.6, 0x9ce05a, 0.45); fx.add('chev', x, y, { z: tall, vz: 1.6, size: 0.8, life: 0.6, fade: 0.5, tint: 0xbff07a }); fb.play('bubble', pan); break;
    case 'breed': fx.puff(x, y, 7, 0.9, 0xe6c88a); fx.ring(x, y, 1, col, 0.35); fx.splash(x, y, col, 2.4, 6); fb.play('bubble', pan); break;
    case 'mirage': for (const q of [-1.3, 0, 1.3]) { fx.puff(x + q, y, 7, 1.2, 0xe9d8ff); fx.add('glow', x + q, y, { z: 1, size: 2.4, grow: 3, life: 0.3, fade: 1, tint: col }); } fx.ring(x, y, 2.2, 0xffffff, 0.4); fb.play('varnish', pan); break;
    case 'freeze': fx.ring(x, y, 1.3, 0xdff8ff, 0.3); for (let i = 0; i < 9 * fx.density; i++) { const a = R() * 6.3; fx.add('flake', x, y, { z: z + 0.7, vx: Math.cos(a) * 3, vy: Math.sin(a) * 3, vz: 1.5 + R() * 2.5, g: 8, size: 0.32, life: 0.7, spin: 4, tint: 0xdff8ff }); } fb.play('frost', pan); break;
    case 'rebirth': fx.add('glow', x, y, { z: 0.8, size: 4.5, grow: -4, life: 0.5, fade: 1, tint: 0xff8a2a }); inward(16, 1.8, [0xffc53a, 0xff6a2a]); fx.ring(x, y, 1.4, 0xffb03a, 0.5); fb.play('breath', pan); break;
    case 'hatch': fx.add('glow', x, y, { z: 1, size: 5, grow: 8, life: 0.35, fade: 1, tint: 0xffc53a }); fx.ring(x, y, 2.6, 0xff8a2a, 0.5); fx.ring(x, y, 1.6, 0xffffff, 0.35); rise(22, [0xffd35a, 0xff6a2a, 0xffffff], 1.2, 0.34); for (let i = 0; i < 9 * fx.density; i++) fx.add('white', x, y, { z: 0.5, vx: R() * 7 - 3.5, vy: R() * 7 - 3.5, vz: 3 + R() * 4, g: 15, size: 0.22, spin: 9, life: 0.9, tint: 0xf0a03a }); s.bump(3, 0.03); fb.play('openEpic', pan); break;
    case 'root': fx.ring(x, y, 1.2, 0xffffff, 0.35); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28; fx.add('dot', x + Math.cos(a) * 1.3, y + Math.sin(a) * 1.3, { z: 0.8, vx: -Math.cos(a) * 3, vy: -Math.sin(a) * 3, size: 0.26, life: 0.35, tint: 0xffffff }); } fb.play('throw', pan); break;
    case 'finish': fx.add('slash', x, y, { z: z + 0.9, size: 2.8, grow: 4, life: 0.24, fade: 0.8, angle: 0.7, tint: 0xffe27a }); fx.add('slash', x, y, { z: z + 0.9, size: 2.8, grow: 4, life: 0.24, fade: 0.8, angle: 2.3, tint: 0xffffff }); fx.stars(x, y, 0.9, 8, 0xffe27a); s.bump(2.5, 0.045); fb.play('sweep', pan); break;
    case 'mint': fx.ring(x, y, 1.5, 0xd58bff, 0.45); for (let i = 0; i < 9 * fx.density; i++) fx.add('drop', x + (R() - 0.5) * 0.7, y + 0.5, { z: 0.7, vx: R() * 2 - 1, vy: R() * 1.4, vz: 3 + R() * 2.5, g: 7, size: 0.36, life: 0.75, tint: i & 1 ? 0xe27cff : 0xffffff }); fb.play('heal', pan); break;
    case 'landing': fx.ring(x, y, r, 0xffffff, 0.35); fx.ring(x, y, r * 1.2, 0xffd84d, 0.5); fx.crack(x, y, r * 1.5); fx.puff(x, y, 14, 1.6); fx.splash(x, y, col, 4.5, 16); for (let i = 0; i < 10 * fx.density; i++) fx.add('white', x + R() * 2 - 1, y, { z: 1.6, vx: R() * 5 - 2.5, vy: R() * 4 - 2, vz: 2 + R() * 3, g: 4, drag: 2, sway: 0.4, size: 0.26, spin: 5, life: 1.2, tint: i & 1 ? 0xf7f3ea : 0xcdbfa6 }); s.bump(6, 0.06); fb.play('boom', { ...pan, size: 0.8 }); fb.buzz(25); break;
    case 'reflect': fx.add('glow', x, y, { z: 0.9, size: 2.6, grow: 4, life: 0.2, fade: 1, tint: 0xffffff }); fx.ring(x, y, 1.5, 0xe9f6ff, 0.35); if (v) { const n = 14; for (let i = 0; i <= n; i++) fx.add('dot', x + ((v.x - x) * i) / n, y + ((v.y - y) * i) / n, { z: 0.9 + ((v.z + tall * 0.5 - 0.9) * i) / n, size: 0.3, grow: -0.5, life: 0.26, tint: i & 1 ? 0xffffff : col }); fx.stars(v.x, v.y, 0.5, 4, 0xffffff); } fb.play('hit', { ...pan, size: 0.7 }); fb.play('varnish', pan); break;
    case 'loot': fx.stars(x, y, 0.8, 6, 0xffd84d); for (let i = 0; i < 8 * fx.density; i++) fx.add(i & 1 ? 'star' : 'drop', x, y, { z: 0.8, vx: R() * 3 - 1.5, vy: R() * 3 - 1.5, vz: 3 + R() * 2, g: 8, size: 0.32, life: 0.7, tint: i & 1 ? 0xffd84d : 0xe27cff }); fb.play('heal', pan); break;
    case 'raise': fx.ring(x, y, 1.6, 0x4fe6cf, 0.5); if (v) { fx.add('glow', v.x, v.y, { z: 0.6, size: 3.4, grow: 4, life: 0.5, fade: 1, tint: 0x4fe6cf }); for (let i = 0; i < 16 * fx.density; i++) { const a = R() * 6.3; fx.add('dot', v.x + Math.cos(a) * 0.8, v.y + Math.sin(a) * 0.8, { z: 0, vz: 2 + R() * 2.4, size: 0.28, grow: -0.25, life: 0.7, tint: i & 1 ? 0x4fe6cf : 0xc9fff4 }); } fx.crack(v.x, v.y, 1.5); } fb.play('wisp', pan); break;
    case 'blink': for (let i = 0; i < 12 * fx.density; i++) { const a = R() * 6.3; fx.add(i % 3 ? 'dot' : 'star', x + Math.cos(a) * 0.4, y + Math.sin(a) * 0.4, { z: z + 0.3 + R() * tall * 0.8, vx: Math.cos(a) * 2, vy: Math.sin(a) * 2, size: 0.3, grow: -0.3, life: 0.5, tint: i & 1 ? 0xe9efff : col }); } fx.add('slash', x, y, { z: z + 0.9, size: 1.9, grow: 2, life: 0.25, fade: 0.8, angle: -1.5, tint: 0xe9efff }); fb.play('swish', pan); break;
    case 'clone': fx.ring(x, y, 1.3, 0xffffff, 0.4); fx.add('glow', x, y, { z: 1, size: 2.8, grow: 4, life: 0.4, fade: 1, tint: 0xf4f0dc }); fx.stars(x, y, 0.8, 7, 0xf4f0dc); inward(10, 1.2, [0xffffff, col]); fb.play('wisp', pan); break;
    case 'cloak': rise(10, [0xffffff, col], 0.7, 0.2); fx.stars(x, y, 0.7, 4, 0xffffff); break;
    case 'reveal': fx.ring(x, y, 1.2, col, 0.3); fx.puff(x, y, 5, 0.9); fx.stars(x, y, 0.6, 5, 0xffffff); fb.play('swish', pan); break;
  }
}
