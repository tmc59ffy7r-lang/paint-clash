import * as THREE from 'three';
import type { Palette } from '../render/pen';
import type { Maker } from './mesh';
import { COLS, ROWS } from '../sim/match';

const HX = COLS / 2, HZ = ROWS / 2, TAU = Math.PI * 2;
type RGB = [number, number, number];
/** What a dresser may use besides plain shapes. x and z count from the middle of the field; the field ends at 9 and 14. */
export interface Dress { m: Maker; rnd: () => number; pals: [Palette, Palette]; flame(x: number, y: number, z: number, s: number): void; vent(x: number, z: number, y: number): void }
/** Everything that makes the surroundings of one arena: colors, light, what flows past, and its own buildings and plants. */
export interface Look {
  /** Number of the floor drawing in ground.ts. */ floor: number;
  sky: string; fog: string; land: [string, string, string]; /** How steeply the land rises far away. */ rise: number;
  /** The low wall around the field. */ wall: { stones: string[]; base: string; trim: string; low?: boolean };
  /** Low, middle and bright color of what flows along the sides. */ flow: [RGB, RGB, RGB]; pace: number;
  light: { sky: string; ground: string; sun: string; power: number; back: string };
  /** Small things in the air. */ air: { tint: number; rate: number; up: number; size: number; glow: boolean };
  dress(d: Dress): void;
}
/** Runs f for the left and the right side, from the back to the front. */
const sides = (from: number, to: number, step: number, f: (s: number, z: number, i: number) => void) => { for (const s of [-1, 1]) for (let z = from, i = 0; z <= to; z += step, i++) f(s, z, i); };
const X = (s: number, out: number) => s * (HX + out);

const LOOKS: Record<string, Look> = {
  grass: {
    floor: 0, sky: '#8fd0f2', fog: '#a8dcf2', land: ['#5fae45', '#7cc455', '#4a9540'], rise: 0.55, wall: { stones: ['#cfc6b0', '#ddd5c0', '#bdb39c', '#e6dfcd'], base: '#8d8168', trim: '#ffd35a' },
    flow: [[0.12, 0.45, 0.78], [0.28, 0.66, 0.93], [0.82, 0.96, 1]], pace: 0.8, light: { sky: '#f4fbff', ground: '#8fb07a', sun: '#fff0cc', power: 3.2, back: '#bfe4ff' }, air: { tint: 0xfff3b0, rate: 0.1, up: 0.35, size: 0.11, glow: false },
    dress({ m, rnd }) {
      const G = ['#4fa53c', '#62b846', '#3f8f38', '#79c957'];
      const tree = (x: number, z: number, k: number) => { m.cyl('root', '#7a5230', 0.13 * k, 0.24 * k, 1.3 * k, [x, 0.3 * k, z]); const c = G[(rnd() * 4) | 0]; m.ball('root', c, 0.85 * k, [x, 1.5 * k, z], [1, 0.92, 1]).ball('root', G[3], 0.55 * k, [x - 0.3 * k, 1.95 * k, z + 0.25 * k]).ball('root', G[2], 0.55 * k, [x + 0.5 * k, 1.25 * k, z + 0.2 * k]); };
      const bale = (x: number, z: number, r: number) => { m.cyl('root', '#e8bd4f', 0.5, 0.5, 0.75, [x, 0, z], [0, r, Math.PI / 2]).ring('root', '#b98a2c', 0.5, 0.035, [x + Math.cos(r) * 0.18, 0, z - Math.sin(r) * 0.18], [0, r + Math.PI / 2, 0]).ring('root', '#b98a2c', 0.5, 0.035, [x - Math.cos(r) * 0.18, 0, z + Math.sin(r) * 0.18], [0, r + Math.PI / 2, 0]); };
      const flower = (x: number, z: number, c: string) => { for (let i = 0; i < 4; i++) { const a = i * 1.57; m.ball('root', c, 0.085, [x + Math.cos(a) * 0.1, -0.12, z + Math.sin(a) * 0.1], [1, 0.6, 1]); } m.ball('root', '#ffd23d', 0.07, [x, -0.08, z]); };
      sides(-15, 13, 1.35, (s, z, i) => { if (i % 3 === 0) m.ball('root', G[i % 4], 0.5 + rnd() * 0.2, [X(s, 1.45 + rnd() * 0.5), -0.35, z], [1.2, 0.9, 1.1]); flower(X(s, 1.1 + rnd() * 1.1), z + rnd(), ['#ffffff', '#ff8ab5', '#ffd84d', '#b58cff'][(rnd() * 4) | 0]); });
      // Fences, hay and an orchard on the meadow beyond the brook.
      sides(-14, 12, 1.5, (s, z) => { const x = X(s, 5.3); m.box('root', '#f3ead6', [0.16, 0.9, 0.16], [x, 0, z]).box('root', '#e6dbc2', [0.09, 0.13, 1.5], [x, 0.2, z + 0.75]).box('root', '#e6dbc2', [0.09, 0.13, 1.5], [x, -0.08, z + 0.75]); });
      for (const s of [-1, 1]) { bale(X(s, 1.75), -5.4, 0.5); bale(X(s, 1.8), 6.4, -0.4); bale(X(s, 6.6), -9, 0.2); bale(X(s, 6.9), -7.9, 1); }
      sides(-17, 12, 3.4, (s, z) => tree(X(s, 7.2 + rnd() * 2.6), z + rnd() * 2, 1.2 + rnd() * 0.6));
      for (let i = 0; i < 12; i++) { const x = -22 + i * 4 + rnd(); if (Math.abs(x) > 6) tree(x, -HZ - 6 - rnd() * 4, 1.5 + rnd()); }
      // The windmill and the old gate at the far end.
      m.cyl('root', '#d8cdb4', 0.95, 1.5, 4, [-7.4, 1.4, -HZ - 5]).lathe('root', '#8a4f33', [[0, 4.7], [0.6, 4.2], [1.25, 3.3]], [-7.4, 0, -HZ - 5]).box('root', '#6b4326', [0.7, 1.1, 0.2], [-7.4, 0.2, -HZ - 3.55]).cyl('root', '#5a3a22', 0.16, 0.16, 0.6, [-7.4, 2.9, -HZ - 3.8], [Math.PI / 2, 0, 0]);
      for (let i = 0; i < 4; i++) { const a = 0.5 + i * TAU / 4; m.box('root', '#6b4326', [0.12, 2.5, 0.1], [-7.4 + Math.cos(a) * 1.25, 2.9 + Math.sin(a) * 1.25, -HZ - 3.55], [0, 0, a - Math.PI / 2]).box('root', '#fbf3e0', [0.65, 1.9, 0.06], [-7.4 + Math.cos(a) * 1.45 - Math.sin(a) * 0.36, 2.9 + Math.sin(a) * 1.45 + Math.cos(a) * 0.36, -HZ - 3.6], [0, 0, a - Math.PI / 2]); }
      for (const s of [-1, 1]) m.cyl('root', '#c9bfa6', 1.05, 1.2, 3.6, [s * 3, 1.1, -HZ - 4.4]).cyl('root', '#ddd5c0', 1.3, 1.15, 0.5, [s * 3, 3, -HZ - 4.4]).box('root', '#ddd5c0', [0.45, 0.45, 0.4], [s * 2.4, 3.45, -HZ - 3.6]).box('root', '#ddd5c0', [0.45, 0.45, 0.4], [s * 3.5, 3.45, -HZ - 3.6]);
      m.box('root', '#bdb39c', [4.4, 2.6, 1], [0, 0.8, -HZ - 4.6]).box('root', '#6b4326', [1.7, 1.9, 0.3], [0, 0.2, -HZ - 4.05]);
    },
  },
  desert: {
    floor: 1, sky: '#ffd79a', fog: '#ffd9a0', land: ['#e0ab5e', '#efc27a', '#c98f49'], rise: 0.75, wall: { stones: ['#dcb072', '#e9c48c', '#cd9c5c', '#f0d2a0'], base: '#9a6a38', trim: '#33b6c9' },
    flow: [[0.05, 0.5, 0.6], [0.16, 0.72, 0.75], [0.8, 1, 0.95]], pace: 0.6, light: { sky: '#fff4dc', ground: '#c99a63', sun: '#ffdf9e', power: 3.5, back: '#ffc98a' }, air: { tint: 0xffe2a8, rate: 0.16, up: 0.18, size: 0.1, glow: false },
    dress({ m, rnd }) {
      const S = ['#dcab66', '#ecc383', '#c99450'];
      const palm = (x: number, z: number, k: number, lean: number) => { const n = 5; for (let i = 0; i < n; i++) m.cyl('root', i % 2 ? '#9a6b3c' : '#84582f', 0.13 * k, 0.17 * k, 0.5 * k, [x + lean * (i / n) ** 2 * 0.8 * k, (0.1 + i * 0.44) * k, z], [0, 0, -lean * 0.12 * i]); const tx = x + lean * 0.8 * k, ty = 2.35 * k; for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; for (const [q, y, r] of [[0.45, 0.12, 0.3], [0.95, -0.12, 0.9]]) m.box('root', i % 2 ? '#4f9e3e' : '#3c8636', [0.72 * k, 0.07 * k, 0.26 * k], [tx + Math.cos(a) * q * k, ty + y * k, z + Math.sin(a) * q * k], [0, -a, -r], 0.03); } m.ball('root', '#7a4a24', 0.13 * k, [tx + 0.12, ty - 0.1, z + 0.12]).ball('root', '#7a4a24', 0.13 * k, [tx - 0.12, ty - 0.12, z + 0.1]); };
      const cactus = (x: number, z: number, k: number) => { m.cap('root', '#4c9a4e', 0.2 * k, 0.9 * k, [x, 0.25 * k, z]).cap('root', '#5fb05c', 0.12 * k, 0.3 * k, [x + 0.38 * k, 0.42 * k, z]).cap('root', '#5fb05c', 0.1 * k, 0.24 * k, [x - 0.33 * k, 0.6 * k, z]).box('root', '#4c9a4e', [0.4 * k, 0.16 * k, 0.16 * k], [x + 0.2 * k, 0.25 * k, z]).box('root', '#4c9a4e', [0.34 * k, 0.14 * k, 0.14 * k], [x - 0.17 * k, 0.45 * k, z]).ball('root', '#ff6fa3', 0.1 * k, [x, 0.92 * k, z]); };
      sides(-14, 13, 1.7, (s, z, i) => { m.rock('root', S[i % 3], 0.28 + rnd() * 0.28, [X(s, 1.2 + rnd() * 0.7), -0.45, z], [1.4, 0.7, 1], [rnd() * 3, rnd() * 3, 0]); if (i % 4 === 1) cactus(X(s, 1.6 + rnd() * 0.3), z + 0.7, 0.9 + rnd() * 0.3); });
      for (const s of [-1, 1]) { palm(X(s, 1.6), -10.2, 1.05, s); palm(X(s, 1.7), 1.2, 0.9, s); palm(X(s, 5.6), -12, 1.6, -s * 0.6); palm(X(s, 5.8), -5, 1.4, s); palm(X(s, 6.2), 3, 1.5, -s * 0.5); m.cyl('root', '#d79a5a', 0.16, 0.3, 0.55, [X(s, 1.55), -0.2, -6.6]).ring('root', '#33b6c9', 0.24, 0.05, [X(s, 1.55), -0.1, -6.6], [Math.PI / 2, 0, 0]).cyl('root', '#c57d48', 0.13, 0.24, 0.42, [X(s, 1.95), -0.25, -6.1]); }
      // Market tents with striped roofs.
      for (const s of [-1, 1]) { const x = X(s, 6.8), z = -8.6; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) m.cyl('root', '#8a5a30', 0.07, 0.07, 2, [x + a, 0.4, z + b]); for (let i = 0; i < 6; i++) m.box('root', i % 2 ? '#fff3dc' : s < 0 ? '#2f7df0' : '#ff8f1f', [0.42, 0.1, 2.5], [x - 1.05 + i * 0.42, 1.55 - Math.abs(i - 2.5) * 0.12, z], [0, 0, (i - 2.5) * -0.1], 0.03); m.box('root', '#a5703c', [1.8, 0.5, 0.8], [x, -0.2, z + 0.5]).ball('root', '#ff7a45', 0.2, [x - 0.4, 0.2, z + 0.6]).ball('root', '#9bd04a', 0.2, [x + 0.1, 0.2, z + 0.7]).ball('root', '#ffcf3d', 0.2, [x + 0.5, 0.2, z + 0.5]); }
      // The great stone cat, half asleep, and two needles of rock.
      m.ball('root', '#e2b475', 2.1, [0, 1.5, -HZ - 5.6], [1.25, 0.95, 0.9]).box('root', '#e2b475', [5.6, 1.5, 2.4], [0, -0.2, -HZ - 4.6], [0, 0, 0], 0.5).both((s) => m.cyl('root', '#d3a05f', 0, 0.75, 1.3, [s * 1.5, 3.4, -HZ - 5.4], [0, 0, -s * 0.25], [1, 1, 0.6]).ball('root', '#33b6c9', 0.2, [s * 0.85, 1.9, -HZ - 3.75], [1.6, 0.35, 0.5]).box('root', '#c48f4e', [1.1, 0.12, 0.2], [s * 0.85, 2.1, -HZ - 3.75], [0, 0, s * 0.15]).box('root', '#efc88b', [1.4, 0.7, 2.6], [s * 1.8, -0.2, -HZ - 2.7], [0, 0, 0], 0.3));
      m.ball('root', '#f0cd94', 0.75, [0, 1.15, -HZ - 3.9], [1.3, 0.8, 0.7]).ball('root', '#a8713a', 0.2, [0, 1.5, -HZ - 3.4], [1.3, 0.8, 0.6]).box('root', '#33b6c9', [0.5, 1, 0.12], [0, 2.9, -HZ - 3.95], [-0.35, 0, 0]);
      for (const s of [-1, 1]) m.add('root', '#d9a662', obelisk(), [s * 6.4, 1.8, -HZ - 4.4]).gem('root', '*#6fe6ff', 0.24, 0.6, [s * 6.4, 4.7, -HZ - 4.4]);
      for (let i = 0; i < 12; i++) m.ball('root', S[i % 3], 3 + rnd() * 2, [-24 + i * 4.4, -1.6, -HZ - 11 - rnd() * 4], [1.7, 0.7, 1]);
    },
  },
  frozen: {
    floor: 2, sky: '#9fd3f5', fog: '#c2e6fa', land: ['#b9d6e8', '#d3e8f5', '#93bcd8'], rise: 0.95, wall: { stones: ['#a9cbe0', '#c1ddec', '#93b8d2', '#d8ecf7'], base: '#5f86a8', trim: '#eaf8ff' },
    flow: [[0.2, 0.62, 0.86], [0.5, 0.85, 0.97], [1, 1, 1]], pace: 0.25, light: { sky: '#eef9ff', ground: '#7fa9cc', sun: '#fdf0dc', power: 2.6, back: '#a5d8ff' }, air: { tint: 0xffffff, rate: 0.5, up: -0.7, size: 0.11, glow: false },
    dress({ m, rnd }) {
      const pine = (x: number, z: number, k: number) => { m.cyl('root', '#6b4a35', 0.12 * k, 0.16 * k, 0.6 * k, [x, 0, z]); for (let i = 0; i < 3; i++) { const r = (0.85 - i * 0.22) * k, y = (0.6 + i * 0.55) * k; m.cyl('root', i % 2 ? '#2f7d78' : '#276a6b', 0.06 * k, r, 0.8 * k, [x, y, z]).cyl('root', '#f7fcff', 0.03 * k, r * 0.62, 0.5 * k, [x, y + 0.2 * k, z]); } };
      const ice = (x: number, z: number, n: number, k: number) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU + rnd(), d = i ? 0.45 * k : 0; m.gem('root', i % 3 ? '#7fdcff' : '*#bff2ff', (0.17 + rnd() * 0.12) * k, (i ? 0.8 + rnd() * 0.6 : 2) * k, [x + Math.cos(a) * d, 0.15 * k, z + Math.sin(a) * d], [Math.sin(a) * 0.4 * (i ? 1 : 0), 0, -Math.cos(a) * 0.4 * (i ? 1 : 0)]); } };
      const drift = (x: number, z: number, r: number) => m.ball('root', '#dfeef8', r, [x, -0.5, z], [1.5, 0.7, 1.1]);
      sides(-15, 13, 1.25, (s, z) => { drift(X(s, 1.4 + rnd() * 0.7), z, 0.5 + rnd() * 0.3); drift(X(s, 5.4 + rnd() * 0.6), z + 0.5, 0.8 + rnd() * 0.4); });
      for (const s of [-1, 1]) { ice(X(s, 1.6), -9.4, 6, 0.95); ice(X(s, 1.7), 2.8, 5, 0.8); ice(X(s, 6.2), -13, 7, 1.7); pine(X(s, 1.7), -5.6, 0.85); pine(X(s, 1.6), 8.6, 0.8); pine(X(s, 1.8), -1.4, 0.65); }
      sides(-17, 12, 2.5, (s, z) => pine(X(s, 6.6 + rnd() * 3), z + rnd() * 1.6, 1.3 + rnd() * 0.7));
      // Bones of something very old, sticking out of the snow.
      for (let i = 0; i < 4; i++) m.ring('root', '#efe8d8', 0.55 - i * 0.06, 0.07, [X(-1, 1.65), -0.25, 5 + i * 0.42], [0, 0, 0], Math.PI);
      // Two halves of a castle, a frozen waterfall between them.
      for (const s of [-1, 1]) { for (const [dx, r, h] of [[2.9, 0.95, 3.4], [4.9, 0.8, 4.6], [6.6, 0.7, 2.8]]) { const x = s * dx, z = -HZ - 4.8; m.cyl('root', '#b3cfe2', r, r * 1.12, h, [x, h / 2 - 0.8, z]).cyl('root', '#d8ecf7', r * 1.2, r * 1.05, 0.35, [x, h - 0.8, z]).cyl('root', s < 0 ? '#2fb6e0' : '#2a45bd', 0.02, r * 1.15, 1.6, [x, h + 0.2, z]).ball('root', '#fbfeff', r * 0.5, [x, h + 0.35, z + 0.2], [1, 0.7, 1]).box('root', '*#ffd98a', [0.26, 0.5, 0.1], [x, h * 0.45, z + r * 1.04]); } m.box('root', '#a3c3d9', [5, 1.8, 0.9], [s * 4.6, 0, -HZ - 4.4]); }
      for (let i = 0; i < 7; i++) m.cap('root', i % 2 ? '#9fe4ff' : '#d8f6ff', 0.24, 2 + rnd(), [-1.35 + i * 0.45, 0.4 + rnd() * 0.3, -HZ - 4.6]);
      for (let i = 0; i < 12; i++) { const x = -25 + i * 4.5 + rnd(), h = 6 + rnd() * 4; m.cyl('root', '#9dc3dd', 0, 3, h, [x, h / 2 - 1.5, -HZ - 12]).cyl('root', '#ffffff', 0, 1.35, h * 0.45, [x, h * 0.775 - 1.42, -HZ - 11.9]); }
    },
  },
  volcanic: {
    floor: 3, sky: '#2a0f14', fog: '#4a1a16', land: ['#3a2a30', '#54383a', '#241a22'], rise: 1.1, wall: { stones: ['#57484f', '#685660', '#463a42', '#756069'], base: '#2c2228', trim: '#ff9a3d' },
    flow: [[0.78, 0.2, 0.08], [1, 0.46, 0.08], [1, 0.9, 0.4]], pace: 0.6, light: { sky: '#ffeadd', ground: '#a3543c', sun: '#ffd2a0', power: 2.8, back: '#ff7a45' }, air: { tint: 0xffa53a, rate: 0.34, up: 1, size: 0.13, glow: true },
    dress({ m, rnd, flame, vent }) {
      const G = ['#4a3a42', '#5b474d', '#392c34', '#685258'];
      const column = (x: number, z: number, h: number, r: number) => m.add('root', G[(rnd() * 4) | 0], hexagon(r, h), [x, h / 2 - 0.9, z], [0, rnd(), 0]);
      sides(-15, 13, 0.95, (s, z, i) => { column(X(s, 1.35 + rnd() * 0.35), z, 0.5 + rnd() * 0.7, 0.4); if (i % 2) column(X(s, 1.95 + rnd() * 0.3), z + 0.3, 0.7 + rnd() * 1.1, 0.42); if (i % 5 === 2) m.rock('root', '*#ff7a22', 0.16, [X(s, 1.05), -0.3, z], [1.6, 0.4, 1]); });
      sides(-20, 14, 1.4, (s, z, i) => { column(X(s, 5.6 + rnd()), z, 1.6 + rnd() * 2.4, 0.75); column(X(s, 7 + rnd() * 2), z + 0.6, 2.6 + rnd() * 3.4, 0.9); if (i % 6 === 1) flame(X(s, 5), 0.1, z, 0.9); });
      for (const s of [-1, 1]) { for (const z of [-11.4, -0.6, 11]) { m.cyl('root', '#3a2f36', 0.3, 0.16, 0.7, [X(s, 1.5), 0.2, z]).ring('root', '%#a58d80', 0.3, 0.05, [X(s, 1.5), 0.52, z], [Math.PI / 2, 0, 0]); flame(X(s, 1.5), 0.5, z, 0.75); } for (let i = 0; i < 4; i++) m.ring('root', '#e6d8c2', 0.6 - i * 0.07, 0.08, [X(s, 1.75), -0.3, -7.4 + i * 0.45], [0, 0, 0], Math.PI); }
      // The mountain itself, open at the top, and the forge at its foot.
      m.lathe('root', '#3d2d34', [[1.4, 7], [2, 5.6], [3.6, 3], [6.5, 0], [8, -1]], [-3.4, 0, -HZ - 10]).cyl('root', '*#ff9a2e', 1.35, 1.35, 0.3, [-3.4, 6.9, -HZ - 10]).tube('root', '*#ff7a1e', [[-3.2, 7, -HZ - 8.7], [-2.6, 5, -HZ - 7.6], [-3.1, 3, -HZ - 6.2], [-2.1, 1, -HZ - 4], [-2.3, -0.4, -HZ - 3]], 0.4); vent(-3.4, -HZ - 10, 7);
      m.box('root', '#4a3c42', [4.2, 3.4, 2], [4.8, 0.9, -HZ - 5]).box('root', '*#ff8a2a', [1.5, 1.5, 0.2], [4.8, 0.4, -HZ - 3.98], [0, 0, 0], 0.3).cyl('root', '#5b474d', 0.5, 0.65, 2.4, [6, 3.6, -HZ - 5.2]).cyl('root', '%#8a7a80', 0.7, 0.55, 0.3, [6, 4.8, -HZ - 5.2]).box('root', '%#7d7078', [1.4, 0.35, 0.6], [2.6, 0.1, -HZ - 2.8]).box('root', '%#5d535a', [0.6, 0.6, 0.5], [2.6, -0.3, -HZ - 2.8]); for (let i = 0; i < 4; i++) m.box('root', '%#30282d', [0.1, 1.5, 0.12], [4.3 + i * 0.33, 0.4, -HZ - 3.85]); flame(6, 4.9, -HZ - 5.2, 1.2);
      for (let i = 0; i < 14; i++) column(-22 + i * 3.4, -HZ - 8 - rnd() * 4, 4 + rnd() * 4, 1.3);
    },
  },
  forest: {
    floor: 4, sky: '#0f2f33', fog: '#1d5450', land: ['#245a3c', '#31734a', '#1a4533'], rise: 0.7, wall: { stones: ['#5d7a5c', '#6f8d68', '#4c684f', '#81a077'], base: '#33493a', trim: '#7bffd8' },
    flow: [[0.03, 0.42, 0.5], [0.1, 0.78, 0.8], [0.75, 1, 0.92]], pace: 0.7, light: { sky: '#dcfff2', ground: '#3d7a62', sun: '#e8ffd0', power: 2.6, back: '#6fe8ff' }, air: { tint: 0x9dffd0, rate: 0.3, up: 0.35, size: 0.12, glow: true },
    dress({ m, rnd, vent }) {
      const L = ['#2f8a4c', '#3fa35a', '#247242', '#55b866'];
      const shroom = (x: number, z: number, k: number, c: string) => { m.cyl('root', '#d8f0e2', 0.11 * k, 0.18 * k, 1 * k, [x, 0.5 * k - 0.6, z], [0, 0, 0.08]).lathe('root', '*' + c, [[0.05, 0.92], [0.6, 0.86], [0.64, 0.95], [0.48, 1.2], [0.22, 1.36], [0, 1.4]].map(([a, b]) => [a * k, b * k] as [number, number]), [x, -0.6, z]); for (let i = 0; i < 4; i++) { const q = i * 1.7; m.ball('root', '*#eafff6', 0.07 * k, [x + Math.cos(q) * 0.36 * k, 1.2 * k - 0.6, z + Math.sin(q) * 0.36 * k], [1, 0.6, 1]); } vent(x, z, k * 0.8); };
      const fern = (x: number, z: number, k: number) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + rnd(); m.box('root', L[i % 4], [0.8 * k, 0.05, 0.2 * k], [x + Math.cos(a) * 0.35 * k, -0.25 + 0.18 * k, z + Math.sin(a) * 0.35 * k], [0, -a, 0.55], 0.02); } };
      const old = (x: number, z: number, k: number) => { m.cyl('root', '#4a3a2c', 0.3 * k, 0.55 * k, 3.2 * k, [x, 0.8 * k, z], [0, 0, (rnd() - 0.5) * 0.12]); for (let i = 0; i < 4; i++) { const a = i * 1.6 + rnd(); m.tube('root', '#56442f', [[x, 0.1, z], [x + Math.cos(a) * 0.6 * k, -0.2, z + Math.sin(a) * 0.6 * k], [x + Math.cos(a) * 1.15 * k, -0.7, z + Math.sin(a) * 1.15 * k]], 0.14 * k); m.ball('root', L[i], 0.95 * k, [x + Math.cos(a) * 0.7 * k, (2.7 + (i % 2) * 0.45) * k, z + Math.sin(a) * 0.7 * k], [1, 0.75, 1]); } m.ball('root', L[3], 0.85 * k, [x, 3.4 * k, z], [1, 0.75, 1]); };
      sides(-15, 13, 1.5, (s, z, i) => { fern(X(s, 1.5 + rnd() * 0.5), z, 0.9 + rnd() * 0.3); if (i % 3 === 1) shroom(X(s, 1.7), z + 0.7, 0.75 + rnd() * 0.4, ['#38d9ff', '#c07bff', '#4dffc3'][i % 9 === 1 ? 0 : i % 9 === 4 ? 1 : 2]); m.ball('root', '#3a7a4a', 0.4, [X(s, 1.15), -0.45, z + 0.6], [1.4, 0.6, 1.2]); });
      sides(-17, 12, 3.1, (s, z) => { old(X(s, 6.6 + rnd() * 1.6), z, 1.1 + rnd() * 0.4); shroom(X(s, 5.3), z + 1.5, 1.2 + rnd() * 0.6, '#38d9ff'); });
      // Lanterns on crooked poles.
      for (const s of [-1, 1]) for (const z of [-8, 4.6]) m.cyl('root', '#4a3a2c', 0.06, 0.09, 1.7, [X(s, 1.45), 0.4, z], [0, 0, s * 0.1]).box('root', '#4a3a2c', [0.5, 0.07, 0.07], [X(s, 1.2), 1.2, z]).ball('root', '*#ffe07a', 0.17, [X(s, 0.98), 0.95, z]).cyl('root', '#33291f', 0.05, 0.17, 0.12, [X(s, 0.98), 1.13, z]);
      // The oldest tree, with a round door between its roots.
      m.cyl('root', '#54412f', 1.5, 2.6, 5, [0, 1.6, -HZ - 6]); for (let i = 0; i < 9; i++) { const a = Math.PI * (i / 8); m.tube('root', i % 2 ? '#4a3827' : '#5f4a34', [[Math.cos(a) * 1.6, 2.2, -HZ - 6 + Math.sin(a) * 1.4], [Math.cos(a) * 2.7, 0.4, -HZ - 6 + Math.sin(a) * 2.2], [Math.cos(a) * 4.3, -0.7, -HZ - 6 + Math.sin(a) * 3]], 0.42); }
      m.cyl('root', '#2c5a44', 0.95, 0.95, 0.25, [0, 0.7, -HZ - 3.7], [Math.PI / 2, 0, 0]).ring('root', '*#7bffd8', 0.95, 0.09, [0, 0.7, -HZ - 3.55]).ball('root', '%#ffd35a', 0.1, [0.5, 0.7, -HZ - 3.5]); for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU; m.ball('root', L[i % 4], 2.1, [Math.cos(a) * 3.2, 5.2 + (i % 3) * 0.6, -HZ - 6.4 + Math.sin(a) * 1.8], [1.1, 0.75, 1]); }
      for (let i = 0; i < 5; i++) m.cyl('root', '#33291f', 0.015, 0.015, 1.2, [-2.6 + i * 1.3, 3.6, -HZ - 3.9]).ball('root', '*#6ff0ff', 0.19, [-2.6 + i * 1.3, 2.95, -HZ - 3.9]);
      for (let i = 0; i < 10; i++) { const x = -23 + i * 5; if (Math.abs(x) > 5) old(x, -HZ - 9, 2.1); }
    },
  },
  royal: {
    floor: 5, sky: '#7cc0f0', fog: '#cfe4f5', land: ['#efe5d0', '#fbf4e4', '#d8cab0'], rise: 0.25, wall: { stones: ['#f3ead9', '#fff8ea', '#e6d9c2', '#fdf1da'], base: '#b99a5a', trim: '#ffc531' },
    flow: [[0.08, 0.42, 0.78], [0.2, 0.68, 0.95], [0.9, 1, 1]], pace: 0.8, light: { sky: '#ffffff', ground: '#cbb896', sun: '#fff1c4', power: 3.1, back: '#d6ecff' }, air: { tint: 0xffe28a, rate: 0.14, up: 0.3, size: 0.12, glow: true },
    dress({ m, rnd }) {
      const urn = (x: number, z: number, k: number, c: string) => { m.cyl('root', '#f6ecd9', 0.34 * k, 0.22 * k, 0.5 * k, [x, 0.05, z]).ring('root', '%#ffc531', 0.34 * k, 0.05 * k, [x, 0.3 * k, z], [Math.PI / 2, 0, 0]).ball('root', '#3f9a4a', 0.36 * k, [x, 0.5 * k, z]); for (let i = 0; i < 5; i++) m.ball('root', c, 0.09 * k, [x + Math.cos(i * 1.26) * 0.28 * k, 0.65 * k, z + Math.sin(i * 1.26) * 0.28 * k]); };
      const cone = (x: number, z: number, k: number) => m.box('root', '#e6d9c2', [0.6 * k, 0.4 * k, 0.6 * k], [x, -0.2, z]).cyl('root', '#3a8f47', 0.04, 0.42 * k, 1.6 * k, [x, 0.75 * k, z]).ball('root', '#49a654', 0.17 * k, [x, 1.6 * k, z]);
      const pillar = (x: number, z: number, h: number) => { m.box('root', '#efe3cc', [0.95, 0.4, 0.95], [x, -0.3, z]).cyl('root', '#fff8ea', 0.3, 0.36, h, [x, h / 2 - 0.1, z]).ring('root', '%#ffc531', 0.36, 0.06, [x, 0.15, z], [Math.PI / 2, 0, 0]).ring('root', '%#ffc531', 0.33, 0.06, [x, h - 0.25, z], [Math.PI / 2, 0, 0]).box('root', '#fff3dc', [0.9, 0.25, 0.9], [x, h, z]).ball('root', '%#ffc531', 0.3, [x, h + 0.36, z]); };
      const lion = (x: number, z: number, s: number) => m.box('root', '#efe3cc', [1.1, 0.7, 1.5], [x, -0.1, z]).ball('root', '%#ffc531', 0.42, [x, 0.6, z - 0.1], [0.9, 1.1, 1.2]).ball('root', '%#e0a01e', 0.42, [x - s * 0.05, 1.15, z + 0.25]).ball('root', '%#ffd35a', 0.3, [x - s * 0.08, 1.15, z + 0.45]).both((q) => m.cap('root', '%#ffc531', 0.11, 0.4, [x + q * 0.2, 0.45, z + 0.5]).ball('root', '%#e0a01e', 0.1, [x + q * 0.3, 1.5, z + 0.25]));
      sides(-13.6, 13, 2.7, (s, z, i) => { if (i % 2) cone(X(s, 1.65), z, 1); else urn(X(s, 1.6), z, 1.05, s < 0 ? '#ffd23d' : '#e8375c'); m.box('root', '#fff8ea', [0.35, 0.3, 2.5], [X(s, 1.2), -0.45, z + 1.3]); m.box('root', '#4aa052', [0.6, 0.45, 1.6], [X(s, 2), -0.4, z + 1.35], [0, 0, 0], 0.15); });
      sides(-15, 12, 3.2, (s, z) => { pillar(X(s, 5.8), z, 3.2); cone(X(s, 7.4), z + 1.6, 1.7); }); for (const s of [-1, 1]) { m.box('root', '#fff3dc', [0.9, 0.35, 28], [X(s, 5.8), 3.35, -1.4]); lion(X(s, 1.95) , -HZ - 1.4, s); }
      // The palace: steps, a red carpet and golden domes.
      for (let i = 0; i < 5; i++) m.box('root', i % 2 ? '#f3ead9' : '#fff8ea', [7 - i * 0.5, 0.35, 0.8], [0, -0.35 + i * 0.3, -HZ - 1.7 - i * 0.7]).box('root', '#c42146', [1.7, 0.37, 0.82], [0, -0.33 + i * 0.3, -HZ - 1.68 - i * 0.7]);
      m.box('root', '#fff3dc', [9.5, 3.4, 2.6], [0, 2, -HZ - 6.6]).box('root', '#8a5a1e', [1.5, 2.2, 0.2], [0, 1.9, -HZ - 5.25], [0, 0, 0], 0.4).box('root', '%#ffc531', [9.8, 0.25, 2.8], [0, 3.8, -HZ - 6.6]);
      for (const [x, r, y] of [[0, 1.7, 3.9], [-3.6, 1, 3.7], [3.6, 1, 3.7], [-6.4, 0.9, 4.2], [6.4, 0.9, 4.2]]) { if (Math.abs(x) > 5) m.cyl('root', '#fff8ea', 0.95, 1.05, 5, [x, 1.7, -HZ - 6]).box('root', x < 0 ? '#f4b81e' : '#bd1c3f', [0.7, 1.7, 0.1], [x, 2.4, -HZ - 4.95]); m.lathe('root', '%#ffc531', [[r, 0], [r * 1.08, 0.3 * r], [r * 0.85, 0.85 * r], [r * 0.35, 1.25 * r], [0.05, 1.7 * r]], [x, y, -HZ - 6.4]).ball('root', '%#ffe28a', 0.14, [x, y + 1.75 * r, -HZ - 6.4]); }
      for (let i = 0; i < 6; i++) m.box('root', i % 2 ? '#c9e6ff' : '#ffe9b8', [0.5, 1.1, 0.1], [-3.9 + i * 1.56 + (i > 2 ? 0 : 0), 2.2, -HZ - 5.27], [0, 0, 0], 0.2);
      void rnd;
    },
  },
  ruins: {
    floor: 6, sky: '#8fc9b8', fog: '#a9d6bd', land: ['#4d7d4a', '#639457', '#3d6640'], rise: 0.6, wall: { stones: ['#9a9a80', '#aeae92', '#85866e', '#bcbb9f'], base: '#5c5e4b', trim: '#3fe0cf' },
    flow: [[0.03, 0.45, 0.45], [0.1, 0.7, 0.66], [0.75, 1, 0.92]], pace: 0.5, light: { sky: '#f4fff0', ground: '#7b9468', sun: '#fff0c0', power: 3, back: '#9fffe8' }, air: { tint: 0xc9ffe0, rate: 0.16, up: 0.3, size: 0.1, glow: false },
    dress({ m, rnd, vent }) {
      const S = ['#a3a287', '#8f8f76', '#b7b598'], V = ['#4c9a4a', '#5fb055', '#3b8242'];
      const broken = (x: number, z: number, h: number) => { m.box('root', S[1], [1, 0.35, 1], [x, -0.35, z]); for (let i = 0; i < h; i++) m.cyl('root', S[i % 3], 0.34, 0.36, 0.5, [x + (rnd() - 0.5) * 0.06, i * 0.5, z], [0, rnd(), 0]); m.rock('root', S[2], 0.33, [x, h * 0.5 - 0.2, z], [1, 0.5, 1]).ball('root', V[(rnd() * 3) | 0], 0.28, [x + 0.2, h * 0.5 - 0.25, z + 0.2], [1.2, 0.6, 1]).tube('root', V[2], [[x + 0.3, h * 0.5 - 0.2, z + 0.3], [x + 0.42, h * 0.25, z + 0.3], [x + 0.3, -0.2, z + 0.42]], 0.05); };
      const leaf = (x: number, z: number, k: number) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + rnd(); m.box('root', V[i % 3], [0.9 * k, 0.06, 0.32 * k], [x + Math.cos(a) * 0.4 * k, -0.15 + 0.2 * k, z + Math.sin(a) * 0.4 * k], [0, -a, 0.6], 0.03); } };
      const head = (x: number, z: number, k: number, s: number) => m.box('root', S[0], [1.5 * k, 2.3 * k, 1.3 * k], [x, 0.4 * k, z], [0, -s * 0.5, 0], 0.4 * k).box('root', S[1], [1.4 * k, 0.3 * k, 0.4 * k], [x - s * 0.28 * k, 0.95 * k, z + 0.6 * k], [0, -s * 0.5, 0], 0.1).box('root', S[2], [0.32 * k, 0.85 * k, 0.4 * k], [x - s * 0.36 * k, 0.45 * k, z + 0.72 * k], [0, -s * 0.5, 0], 0.1).box('root', '#6b6c57', [0.75 * k, 0.12 * k, 0.2 * k], [x - s * 0.33 * k, -0.2 * k, z + 0.62 * k], [0, -s * 0.5, 0]).ball('root', V[1], 0.7 * k, [x + s * 0.2, 1.55 * k, z], [1.2, 0.4, 1]);
      const gear = (x: number, y: number, z: number, r: number) => { m.ring('root', '%#b0702f', r, r * 0.17, [x, y, z]).cyl('root', '%#c98a3f', r * 0.26, r * 0.26, 0.24, [x, y, z], [Math.PI / 2, 0, 0]); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; m.box('root', '%#b0702f', [r * 0.3, r * 0.26, 0.2], [x + Math.cos(a) * r * 1.2, y + Math.sin(a) * r * 1.2, z], [0, 0, a]); if (i % 2) m.box('root', '%#8f5a26', [r, r * 0.13, 0.12], [x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, z], [0, 0, a]); } };
      sides(-14, 13, 1.8, (s, z, i) => { if (i % 3 === 0) broken(X(s, 1.65), z, 2 + ((i * 7) % 3)); else leaf(X(s, 1.55 + rnd() * 0.4), z, 0.9 + rnd() * 0.3); m.box('root', S[i % 3], [0.6, 0.4, 0.8], [X(s, 1.35 + rnd() * 0.4), -0.5, z + 0.9], [rnd() * 0.3, rnd(), rnd() * 0.3]); });
      for (const s of [-1, 1]) { gear(X(s, 1.8), 0.1, -9.9, 0.55); gear(X(s, 1.8), 0, 3.2, 0.5); head(X(s, 6.6), -9.4, 1.7, s); head(X(s, 6.8), 1, 1.5, s); }
      sides(-16, 12, 2.6, (s, z) => { leaf(X(s, 5.4 + rnd()), z, 1.7); broken(X(s, 8.4), z + 1, 4 + ((rnd() * 4) | 0)); });
      // The temple: steps up to a door that still glows.
      for (let i = 0; i < 6; i++) m.box('root', S[i % 3], [8.4 - i * 0.55, 0.42, 0.8], [0, -0.4 + i * 0.36, -HZ - 1.8 - i * 0.65]);
      for (let i = 0; i < 3; i++) m.box('root', S[(i + 1) % 3], [7 - i * 1.5, 1.5, 3 - i * 0.6], [0, 2.4 + i * 1.45, -HZ - 7.4], [0, 0, 0], 0.15); m.box('root', '#3a4a44', [2.1, 2.5, 0.3], [0, 2.8, -HZ - 5.85]).box('root', '*#3fe0cf', [1.4, 2, 0.2], [0, 2.7, -HZ - 5.75]).ball('root', '*#d8fff8', 0.3, [0, 3, -HZ - 5.65], [1.6, 0.8, 0.4]); vent(0, -HZ - 5.6, 2.6); gear(0, 6.5, -HZ - 6.4, 0.75);
      for (const s of [-1, 1]) { broken(s * 4.6, -HZ - 3, 6); m.tube('root', V[0], [[s * 2.2, 5.2, -HZ - 5.8], [s * 2.5, 3.6, -HZ - 5.6], [s * 2.1, 1.8, -HZ - 5.6]], 0.12); m.ball('root', V[1], 0.9, [s * 2.8, 5.2, -HZ - 6.4], [1.4, 0.5, 1]); }
      for (let i = 0; i < 11; i++) m.ball('root', V[i % 3], 2.6 + rnd(), [-23 + i * 4.6, 1, -HZ - 11], [1.1, 0.9, 0.8]);
    },
  },
  celestial: {
    floor: 7, sky: '#120f3a', fog: '#2b2566', land: ['#cfc8f5', '#f2eeff', '#a59be0'], rise: 0.35, wall: { stones: ['#d9d6f0', '#efedfb', '#c0bbe2', '#fbfaff'], base: '#7d74b8', trim: '#ffe08a' },
    flow: [[0.08, 0.05, 0.32], [0.3, 0.22, 0.75], [1, 0.95, 1]], pace: 0.35, light: { sky: '#f2eeff', ground: '#7d6fd0', sun: '#e9e6ff', power: 2.7, back: '#b48cff' }, air: { tint: 0xe9dcff, rate: 0.36, up: 0.25, size: 0.12, glow: true },
    dress({ m, rnd, vent }) {
      const cloud = (x: number, y: number, z: number, k: number) => { for (let i = 0; i < 5; i++) m.ball('root', i % 2 ? '#f6f3ff' : '#ddd6ff', (0.5 + rnd() * 0.25) * k, [x + (i - 2) * 0.5 * k, y + (i % 2) * 0.22 * k, z + (rnd() - 0.5) * 0.4 * k], [1.15, 0.85, 1]); };
      const crystal = (x: number, z: number, n: number, k: number, c: string) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU + rnd(), d = i ? 0.42 * k : 0; m.gem('root', i % 3 ? c : '*' + c, (0.16 + rnd() * 0.1) * k, (i ? 0.8 + rnd() * 0.6 : 1.9) * k, [x + Math.cos(a) * d, 0.2 * k, z + Math.sin(a) * d], [Math.sin(a) * 0.4 * (i ? 1 : 0), 0, -Math.cos(a) * 0.4 * (i ? 1 : 0)]); } vent(x, z, k); };
      const spire = (x: number, z: number, h: number) => m.cyl('root', '#efedfb', 0.42, 0.6, h, [x, h / 2 - 0.8, z]).ring('root', '%#ffe08a', 0.5, 0.07, [x, h * 0.35, z], [Math.PI / 2, 0, 0]).cyl('root', '#fbfaff', 0.62, 0.45, 0.35, [x, h - 0.7, z]).cyl('root', '#5a3fc0', 0.01, 0.62, 1.7, [x, h + 0.3, z]).ball('root', '*#ffe9a8', 0.13, [x, h + 1.2, z]).box('root', '*#ffe9a8', [0.16, 0.5, 0.1], [x, h * 0.6, z + 0.5]);
      const lamp = (x: number, z: number) => m.cyl('root', '%#d9d6f0', 0.05, 0.08, 1.3, [x, 0.2, z]).ring('root', '%#ffe08a', 0.26, 0.04, [x, 1.05, z]).ring('root', '%#ffe08a', 0.26, 0.04, [x, 1.05, z], [0, Math.PI / 2, 0]).ball('root', '*#fff6d8', 0.13, [x, 1.05, z]);
      sides(-15, 13, 1.6, (s, z) => { cloud(X(s, 1.9 + rnd() * 0.3), -0.5, z, 0.75); cloud(X(s, 5.7), -0.4, z + 0.6, 1.3); });
      for (const s of [-1, 1]) { crystal(X(s, 1.65), -8.6, 6, 0.95, '#b48cff'); crystal(X(s, 1.7), 2.4, 5, 0.8, '#7fd6ff'); crystal(X(s, 6.6), -12.5, 7, 1.8, '#d59bff'); for (const z of [-12, -4.6, 6.8]) lamp(X(s, 1.3), z); }
      sides(-16, 10, 4.3, (s, z, i) => { spire(X(s, 7.4 + (i % 2)), z, 3.4 + (i % 3)); m.rock('root', '#a59be0', 0.8, [X(s, 5.2), 2.4 + (i % 2) * 1.3, z + 2], [1.3, 0.6, 1], [0.2, rnd() * 3, 0]).gem('root', '*#d59bff', 0.2, 0.9, [X(s, 5.2), 3.2 + (i % 2) * 1.3, z + 2]); });
      // The great star clock around a sleeping moon.
      const z = -HZ - 6, y = 4; m.cyl('root', '#efedfb', 2.4, 3, 0.8, [0, -0.2, z]).cyl('root', '#fbfaff', 1.5, 2, 0.9, [0, 0.5, z]).cyl('root', '%#ffe08a', 0.3, 0.5, 0.9, [0, 1.2, z]); for (const [r, a, b] of [[2.6, 0.2, 0.3], [2.25, 1.1, -0.4], [1.95, -0.7, 0.9]]) m.ring('root', r > 2.5 ? '%#ffe08a' : '%#e6e3f7', r, 0.12, [0, y, z], [a, b, 0]); m.ball('root', '*#cfe2ff', 1.15, [0, y, z]).ball('root', '*#fffbe6', 0.8, [-0.35, y + 0.2, z + 0.65]); vent(0, z, y);
      for (const s of [-1, 1]) { spire(s * 4.4, -HZ - 5, 5); spire(s * 6.6, -HZ - 6.5, 6.6); cloud(s * 3.4, -0.2, -HZ - 3.2, 1.5); cloud(s * 6.4, 0, -HZ - 3.4, 1.7); }
      for (let i = 0; i < 9; i++) cloud(-22 + i * 5.5, 0, -HZ - 11, 3);
    },
  },
};
function obelisk(): THREE.BufferGeometry { return new THREE.CylinderGeometry(0.42, 0.85, 5.2, 4, 1).rotateY(Math.PI / 4); }
function hexagon(r: number, h: number): THREE.BufferGeometry { return new THREE.CylinderGeometry(r * 0.94, r, h, 6, 1); }
export const lookOf = (arena: string): Look => LOOKS[arena] ?? LOOKS.grass;
