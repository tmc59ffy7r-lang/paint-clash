import * as THREE from 'three';
import { light, surroundings } from '../../src/render3/library';
import { Maker, outlineMaterial, toyMaterial, type V3 } from '../../src/render3/mesh';

/** The emblems of the interface, built like the characters and photographed once by tools/art.mjs. */
const { PI, sin, cos } = Math, GOLD = '%#ffc22a', GOLD_L = '%#ffe48c', GOLD_D = '%#d9860f', STEEL = '%#e6eefb', STEEL_L = '%#ffffff', STEEL_D = '%#93a5c4', IRON = '%#5f6a86', IRON_D = '%#454d68';
type P = [number, number];
const turn = (pts: P[], a: number, x = 0, y = 0, k = 1): P[] => pts.map(([px, py]) => [x + (px * cos(a) - py * sin(a)) * k, y + (px * sin(a) + py * cos(a)) * k]);
const at = (px: number, py: number, a: number, x: number, y: number, z: number, k = 1): V3 => { const [[qx, qy]] = turn([[px, py]], a, x, y, k); return [qx, qy, z]; };

/** A sword with its middle at (x, y), point up before turning. */
function sword(m: Maker, a: number, z: number, grip: string, k = 1, x = 0, y = 0): void {
  const p = (pts: P[], c: string, d: number, dz: number) => m.plate('root', c, turn(pts, a, x, y, k), d, [0, 0, z + dz]), r: V3 = [0, 0, a];
  p([[-0.27, -0.55], [0.27, -0.55], [0.27, 0.95], [0, 1.45], [-0.27, 0.95]], STEEL_D, 0.14, 0); p([[-0.19, -0.5], [0, -0.5], [0, 1.24], [-0.19, 0.9]], STEEL_L, 0.1, 0.08); p([[0.02, -0.5], [0.19, -0.5], [0.19, 0.9], [0.02, 1.22]], STEEL, 0.08, 0.075);
  m.cap('root', GOLD, 0.13 * k, 0.72 * k, at(0, -0.62, a, x, y, z, k), [0, 0, a + PI / 2]); for (const s of [-1, 1]) m.ball('root', GOLD_L, 0.17 * k, at(s * 0.46, -0.6, a, x, y, z, k)); m.ball('root', GOLD_L, 0.2 * k, at(0, -0.61, a, x, y, z + 0.06, k), [1, 1, 0.8]);
  m.cyl('root', grip, 0.115 * k, 0.115 * k, 0.46 * k, at(0, -0.94, a, x, y, z, k), r); for (const q of [-0.82, -0.95, -1.08]) m.ring('root', GOLD_D, 0.115 * k, 0.026 * k, at(0, q, a, x, y, z, k), [PI / 2, a, 0]); m.ball('root', GOLD, 0.19 * k, at(0, -1.27, a, x, y, z, k));
}
/** A person without a face, as on a coin. */
function bust(m: Maker, c: string, x: number, y: number, z: number, k: number): void { m.ball('root', c, 0.34 * k, [x, y + 0.5 * k, z]).ball('root', c, 0.56 * k, [x, y - 0.2 * k, z - 0.02], [1, 0.66, 0.5]); }
/** Enamel inside a metal frame. */
function badge(m: Maker, pts: P[], frame: string, lip: string, enamel: string, deep: string): void {
  const s = (k: number): P[] => pts.map(([x, y]) => [x * k, y * k]); m.plate('root', frame, s(1.16), 0.3, [0, 0, -0.1]).plate('root', lip, s(1.04), 0.1, [0, 0, 0.12]).plate('root', deep, s(0.94), 0.08, [0, 0, 0.19]).plate('root', enamel, s(0.86), 0.06, [0, 0, 0.23]);
}
/** One wing: feathers fanned from the shoulder outwards. "droop" lets it hang. */
function wing(m: Maker, s: 1 | -1, c: [string, string, string], droop: number, torn: number): void {
  const rows: [number, number, number, number][] = [[7, 1.95, 0.34, 0], [6, 1.38, 0.3, 0.16], [5, 0.86, 0.27, 0.32]];
  rows.forEach(([n, len, w, z], r) => { for (let i = 0; i < n; i++) {
    const f = i / (n - 1), a = (0.98 - f * 1.35) - droop * (0.5 + f * 0.2), l = len * (1 - f * 0.46) * (torn && (i * 3 + r) % 5 === 1 ? 0.62 : 1), x = 0.95 + f * 0.1, y = 0.42 - f * 0.62;
    const pts: P[] = [[0, -w * 0.4], [l * 0.55, -w * 0.62], [l * 0.92, -w * 0.3], [l, w * 0.12], [l * 0.8, w * 0.42], [0, w * 0.42]];
    m.plate('root', c[r], turn(pts, a, x, y).map(([px, py]) => [px * s, py] as P), 0.1, [0, 0, -0.5 + z - i * 0.022]);
  } });
  m.ball('root', c[2], 0.3, [s * 1.0, 0.3, -0.05], [1, 1.25, 0.8]);
}
function crown(m: Maker, metal: [string, string, string], velvet: string, jewels: string[], broken: boolean): void {
  const R = 0.98; m.cyl('root', metal[2], R + 0.05, R + 0.02, 0.2, [0, -0.62, 0]).cyl('root', metal[0], R, R, 0.42, [0, -0.4, 0]).ring('root', metal[1], R + 0.02, 0.075, [0, -0.2, 0], [PI / 2, 0, 0]).ring('root', metal[1], R + 0.03, 0.075, [0, -0.62, 0], [PI / 2, 0, 0]);
  m.ball('root', velvet, 0.86, [0, -0.1, 0], [1, 0.72, 1]);
  const spike = (a: number, hgt: number, w: number, snap = false) => { const x = sin(a) * R * 0.98, z = cos(a) * R * 0.98; m.plate('root', metal[0], snap ? [[-w, 0], [w, 0], [w * 0.7, hgt * 0.42], [w * 0.2, hgt * 0.3], [-w * 0.1, hgt * 0.55], [-w * 0.72, hgt * 0.36]] : [[-w, 0], [w, 0], [w * 0.28, hgt * 0.62], [0, hgt], [-w * 0.28, hgt * 0.62]], 0.11, [x, -0.24, z], [-0.14 * cos(a), a, 0]); if (!snap) m.ball('root', metal[1], 0.145, [x * 1.06, -0.24 + hgt + 0.06, z * 1.06]); };
  for (let i = -2; i <= 2; i++) spike(i * 0.72, i === 0 ? 1.28 : Math.abs(i) === 1 ? 1.0 : 0.82, i === 0 ? 0.4 : 0.34, broken && (i === 1 || i === -2)); spike(PI, 0.8, 0.34); spike(PI * 0.76, 0.8, 0.34); spike(-PI * 0.76, 0.8, 0.34);
  [0, 0.62, -0.62, 1.15, -1.15].forEach((a, i) => { const x = sin(a) * (R + 0.05), z = cos(a) * (R + 0.05), r = i ? 0.115 : 0.19; m.ball('root', metal[2], r * 1.3, [x, -0.41, z], [1, 1, 0.5], [0, a, 0]).ball('root', jewels[i % jewels.length], r, [x * 1.06, -0.41, z * 1.06], [1, 1, 0.7]).ball('root', '*#ffffff', r * 0.24, [x * 1.13 - r * 0.35, -0.41 + r * 0.4, z * 1.13]); });
  if (broken) { m.plate('root', '#150c22', [[-0.05, 0.16], [0.08, 0.2], [0.03, 0], [0.13, -0.12], [0.02, -0.42], [-0.03, -0.16], [-0.1, -0.06]], 0.05, [0.42, -0.36, 0.98], [0, 0.4, 0]); }
}
const V: P[] = [[0, 1.5], [0.44, 1.5], [0.63, 0.62], [0.82, 1.5], [1.26, 1.5], [0.86, 0], [0.4, 0]], SS: P[] = [[0.2, 1.5], [1.06, 1.5], [1.06, 1.12], [0.44, 1.12], [0.44, 0.95], [0.86, 0.95], [1.06, 0.76], [1.06, 0.2], [0.86, 0], [0, 0], [0, 0.38], [0.62, 0.38], [0.62, 0.56], [0.2, 0.56], [0, 0.75], [0, 1.3]];
const HEX: P[] = [0, 1, 2, 3, 4, 5].map((i) => [sin((i * PI) / 3) * 1.12, cos((i * PI) / 3) * 1.2]), SHIELD: P[] = [[0, 1.2], [0.5, 1.02], [1.04, 1.06], [1.02, 0.1], [0.72, -0.72], [0, -1.24], [-0.72, -0.72], [-1.02, 0.1], [-1.04, 1.06], [-0.5, 1.02]];

// ---- the shop: diamonds and coins in things to carry them
type Fill = 'gem' | 'coin';
const DIA = ['%#39cfff', '%#1ea4f2', '%#8cecff', '%#2bbcff'];
function one(m: Maker, f: Fill, x: number, y: number, z: number, k: number, i: number): void {
  const a = i * 2.4, tip = 0.5 + (i % 3) * 0.35; if (f === 'gem') m.gem('root', DIA[i % 4], 0.24 * k, 0.5 * k, [x, y + 0.08 * k, z], [tip * sin(a), a, tip * cos(a) * 0.7]);
  else { const r: V3 = [PI / 2 - 0.35 - (i % 3) * 0.28, 0, sin(a) * 0.6]; m.cyl('root', GOLD_D, 0.23 * k, 0.23 * k, 0.075 * k, [x, y, z], r).cyl('root', GOLD, 0.2 * k, 0.2 * k, 0.09 * k, [x, y, z], r).cyl('root', GOLD_L, 0.12 * k, 0.12 * k, 0.1 * k, [x, y, z], r); }
}
/** A heap with a round top, "n" pieces on a core of the same color. */
function heap(m: Maker, f: Fill, y: number, rx: number, rh: number, n: number, k: number, z = 0): void {
  m.ball('root', f === 'gem' ? '#1583d0' : '#d98a12', 1, [0, y, z], [rx * 0.9, rh * 0.86, rx * 0.66]);
  for (let i = 0; i < n; i++) { const r = Math.sqrt((i + 0.4) / n), a = i * 2.39996; one(m, f, cos(a) * r * rx, y + Math.sqrt(1 - Math.min(0.97, r * r)) * rh, z + sin(a) * r * rx * 0.72, k, i); }
}
const loose = (m: Maker, f: Fill, at: [number, number][], k = 0.95): void => at.forEach(([x, z], i) => { if (f === 'gem') one(m, f, x, 0.16, z, k, i * 3 + 1); else for (let j = 0; j <= i % 3; j++) m.cyl('root', j % 2 ? GOLD_D : GOLD, 0.22, 0.22, 0.085, [x, 0.05 + j * 0.095, z]); });
const CARRY = {
  pouch(m: Maker, f: Fill) { m.lathe('root', '#a8683a', [[0.02, 0], [0.62, 0.03], [0.9, 0.36], [0.8, 0.8], [0.44, 1.12], [0.4, 1.2], [0.62, 1.42], [0.54, 1.44]]).ring('root', '#ffd36a', 0.43, 0.07, [0, 1.17, 0], [PI / 2, 0, 0]).cap('root', '#ffd36a', 0.05, 0.3, [0.16, 0.98, 0.52], [0.4, 0, 0.3]).cap('root', '#ffd36a', 0.05, 0.22, [-0.1, 1.0, 0.52], [0.4, 0, -0.3]); m.ball('root', '#8a4fe0', 0.24, [0, 0.5, 0.82], [1, 1.1, 0.35]); heap(m, f, 1.36, 0.46, 0.3, 11, 0.86); loose(m, f, [[1.02, 0.5], [-0.98, 0.55], [0.62, 0.95]]); },
  can(m: Maker, f: Fill) { m.cyl('root', '%#c3cede', 0.84, 0.78, 1.3, [0, 0.65, 0]).cyl('root', '#7b46d6', 0.86, 0.82, 0.76, [0, 0.6, 0]).ring('root', '%#eef3fb', 0.84, 0.07, [0, 1.3, 0], [PI / 2, 0, 0]).ring('root', '%#93a0b8', 0.79, 0.06, [0, 0.05, 0], [PI / 2, 0, 0]).ring('root', '%#aab6ca', 0.95, 0.045, [0, 0.98, 0.1], [0.95, 0, 0], PI); const c = f === 'gem' ? '#35cdff' : '#ffc22a'; m.ball('root', c, 0.26, [0, 0.62, 0.78], [1, 1.2, 0.3]); m.both((s) => m.ball('root', '%#93a0b8', 0.11, [s * 0.88, 1.0, 0.05])); heap(m, f, 1.3, 0.74, 0.5, 22, 0.95); loose(m, f, [[1.12, 0.35], [-1.08, 0.5], [0.78, 0.95]]); },
  barrel(m: Maker, f: Fill) { m.lathe('root', '#b0703c', [[0.02, 0], [0.68, 0.02], [0.86, 0.4], [0.92, 0.72], [0.86, 1.05], [0.7, 1.44], [0.6, 1.45]]); for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2 + 0.2; m.cap('root', '#8a5228', 0.022, 1.0, [sin(a) * 0.885, 0.72, cos(a) * 0.885]); } for (const [y, r] of [[0.24, 0.8], [1.2, 0.81]]) m.cyl('root', IRON, r + 0.03, r + 0.03, 0.2, [0, y, 0]).ring('root', '%#a9b6d0', r + 0.03, 0.03, [0, y + 0.1, 0], [PI / 2, 0, 0]); heap(m, f, 1.4, 0.7, 0.66, 28, 1); loose(m, f, [[1.16, 0.3], [-1.14, 0.35], [0.9, 0.92], [-0.7, 1.02], [1.42, 0.72]]); },
  cart(m: Maker, f: Fill) { for (const z of [-0.42, 0.62]) m.box('root', '%#7f8aa3', [3.1, 0.09, 0.12], [0, 0.04, z], [0, 0, 0], 0.03); for (const x of [-1.2, -0.4, 0.4, 1.2]) m.box('root', '#7a4a26', [0.2, 0.07, 1.5], [x, 0, 0.1], [0, 0, 0], 0.03); m.plate('root', '#5a4a8c', [[-1.0, 0], [1.0, 0], [1.3, 0.98], [-1.3, 0.98]], 1.0, [0, 0.42, 0.1]); m.plate('root', '#6f5cb0', [[-0.84, 0], [0.84, 0], [1.04, 0.66], [-1.04, 0.66]], 0.08, [0, 0.58, 0.98]); m.box('root', GOLD, [2.86, 0.17, 1.72], [0, 1.42, 0.1], [0, 0, 0], 0.06); for (const x of [-0.86, 0.86]) m.box('root', GOLD_D, [0.14, 1.0, 0.1], [x, 0.9, 1.02], [0, 0, x > 0 ? -0.24 : 0.24], 0.04); for (const x of [-0.66, 0.66]) { m.cyl('root', IRON_D, 0.36, 0.36, 0.2, [x, 0.38, 0.98], [PI / 2, 0, 0]).cyl('root', '%#a9b6d0', 0.27, 0.27, 0.24, [x, 0.38, 0.99], [PI / 2, 0, 0]).ball('root', GOLD_L, 0.1, [x, 0.38, 1.12]); } heap(m, f, 1.42, 1.18, 0.98, 46, 1.12, 0.1); loose(m, f, [[1.62, 0.7], [-1.6, 0.8]]); },
  hoard(m: Maker, f: Fill) { heap(m, f, 0, 1.75, 1.95, 110, 1.12, -0.2); heap(m, f, 0, 1.95, 0.6, 46, 1.2, 0.55); m.cyl('root', '#7a4a26', 0.04, 0.05, 1.0, [0, 2.3, -0.2]).plate('root', '#8a3ff0', [[0, 0], [0.72, 0.16], [0.6, 0.36], [0.74, 0.56], [0, 0.6]], 0.06, [0.02, 2.22, -0.2]).ball('root', GOLD_L, 0.09, [0, 2.84, -0.2]); },
};
const BLUE_BOX = (f: Fill, how: keyof typeof CARRY, view: number, y: number) => ({ w: 300, h: 300, view, y, tilt: [0.32, -0.28, 0] as V3, build: (m: Maker) => CARRY[how](m, f) });

const EMBLEMS: Record<string, { w: number; h: number; view: number; y?: number; tilt?: V3; build: (m: Maker) => void }> = {
  'n-battle': { w: 288, h: 288, view: 2.95, y: -0.02, build: (m) => { sword(m, 0.76, -0.12, '#d8293f', 1.16); sword(m, -0.76, 0.16, '#1f9c52', 1.16); } },
  'n-shop': { w: 288, h: 288, view: 3.4, y: 0.0, tilt: [0.3, -0.42, 0], build: (m) => {
    m.box('root', '#7b46d6', [2.1, 0.96, 1.3], [0, -0.62, 0], [0, 0, 0], 0.09); for (const x of [-0.92, 0.92]) m.box('root', GOLD, [0.26, 1.02, 1.4], [x, -0.62, 0], [0, 0, 0], 0.05); m.box('root', GOLD_D, [2.24, 0.16, 1.42], [0, -0.16, 0], [0, 0, 0], 0.05).box('root', GOLD, [2.24, 0.15, 1.42], [0, -1.08, 0], [0, 0, 0], 0.05);
    m.box('root', '#7b46d6', [2.1, 1.0, 0.36], [0, 0.55, -0.72], [-0.28, 0, 0], 0.16).box('root', '#3a1d72', [1.76, 0.74, 0.2], [0, 0.52, -0.55], [-0.28, 0, 0], 0.06); for (const x of [-0.92, 0.92]) m.box('root', GOLD, [0.26, 1.08, 0.44], [x, 0.55, -0.72], [-0.28, 0, 0], 0.08); m.box('root', GOLD_L, [2.2, 0.16, 0.42], [0, 1.05, -0.86], [-0.28, 0, 0], 0.06);
    m.box('root', GOLD_L, [0.5, 0.56, 0.16], [0, -0.38, 0.72], [0, 0, 0], 0.09).ball('root', '#2b1b3d', 0.1, [0, -0.33, 0.82]).box('root', '#2b1b3d', [0.08, 0.2, 0.06], [0, -0.46, 0.81], [0, 0, 0], 0.02);
    const coin = (x: number, y: number, z: number, rx: number, rz: number) => m.cyl('root', GOLD, 0.27, 0.27, 0.1, [x, y, z], [rx, 0, rz]).cyl('root', GOLD_L, 0.18, 0.18, 0.12, [x, y, z], [rx, 0, rz]);
    m.ball('root', GOLD_D, 0.8, [0, -0.2, 0], [1.05, 0.34, 0.66]); coin(-0.6, 0.1, 0.32, 0.9, 0.3); coin(-0.2, 0.13, 0.42, 1.1, -0.2); coin(0.66, 0.1, 0.3, 0.9, -0.4); coin(-0.42, 0.28, -0.05, 0.7, 0.5); coin(0.62, 0.28, -0.12, 0.6, -0.5);
    m.gem('root', '%#35cdff', 0.36, 0.86, [0.16, 0.42, 0.2], [0.15, 0.3, -0.12]); } },
  'n-cards': { w: 288, h: 288, view: 3.15, tilt: [-0.05, 0.2, 0], build: (m) => {
    const card = (a: number, x: number, y: number, z: number, c: string, l: string, edge: string) => { const q = (w: number, h: number): P[] => turn([[-w, -h + 0.14], [-w + 0.14, -h], [w - 0.14, -h], [w, -h + 0.14], [w, h - 0.14], [w - 0.14, h], [-w + 0.14, h], [-w, h - 0.14]], a, x, y); m.plate('root', edge, q(0.72, 1.0), 0.12, [0, 0, z]).plate('root', c, q(0.58, 0.86), 0.05, [0, 0, z + 0.09]).plate('root', l, turn([[-0.5, 0.05], [0.5, 0.55], [0.5, 0.78], [-0.5, 0.78]], a, x, y), 0.02, [0, 0, z + 0.125]); };
    card(-0.5, 0.56, -0.06, -0.3, '#a53df0', '#c876ff', GOLD); card(-0.16, 0.16, 0.08, -0.04, '#ff9d1f', '#ffc04f', GOLD_L); card(0.2, -0.38, 0.0, 0.24, '#2f86f0', '#5fb1ff', STEEL);
    const a = 0.2, d = (p: P[], c: string, z: number) => m.plate('root', c, turn(p, a, -0.38, 0), 0.06, [0, 0, z]); d([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((i) => { const t = (i / 14) * PI * 2, k = 0.33; return [sin(t) * k * (cos(t) > 0 ? 1 - cos(t) * 0.75 : 1), -0.12 + cos(t) * k * (cos(t) > 0 ? 1.9 : 1)] as P; }), STEEL_L, 0.42); } },
  'n-friends': { w: 288, h: 288, view: 3.3, build: (m) => { badge(m, HEX, GOLD, GOLD_L, '#2f93f5', '#1b5cc0'); bust(m, '#bfe2ff', -0.42, 0.12, 0.26, 0.72); bust(m, '#bfe2ff', 0.42, 0.12, 0.26, 0.72); bust(m, '#ffffff', 0, -0.2, 0.5, 0.98); } },
  'n-profile': { w: 288, h: 288, view: 3.35, y: 0.02, build: (m) => { badge(m, SHIELD, STEEL_D, STEEL_L, '#8a3ff0', '#5a1fb4'); bust(m, '#ffffff', 0, -0.22, 0.42, 1.08); m.plate('root', GOLD, [[-0.4, 0], [0.4, 0], [0.5, 0.44], [0.2, 0.22], [0, 0.54], [-0.2, 0.22], [-0.5, 0.44]], 0.16, [0, 0.56, 0.5]); for (const [x, y] of [[-0.5, 1.02], [0, 1.13], [0.5, 1.02]]) m.ball('root', GOLD_L, 0.085, [x, y, 0.5]); } },
  's-gem1': { w: 300, h: 300, view: 2.75, y: 0.3, tilt: [0.35, -0.2, 0], build: (m) => { heap(m, 'gem', 0, 0.62, 0.5, 9, 1.3); loose(m, 'gem', [[0.95, 0.25], [-0.92, 0.3], [0.3, 0.85]], 1.15); } },
  's-gem2': BLUE_BOX('gem', 'pouch', 3.15, 0.68), 's-gem3': BLUE_BOX('gem', 'can', 3.3, 0.74), 's-gem4': BLUE_BOX('gem', 'barrel', 3.75, 0.88), 's-gem5': { ...BLUE_BOX('gem', 'cart', 4.35, 1.0) }, 's-gem6': BLUE_BOX('gem', 'hoard', 5.1, 0.85),
  's-coin1': BLUE_BOX('coin', 'pouch', 3.15, 0.68), 's-coin2': BLUE_BOX('coin', 'can', 3.3, 0.74), 's-coin3': BLUE_BOX('coin', 'cart', 4.35, 1.0),
  'coin': { w: 128, h: 128, view: 2.35, tilt: [0.12, -0.42, 0], build: (m) => { m.cyl('root', GOLD_D, 1, 1, 0.3, [0, 0, 0], [PI / 2, 0, 0]).cyl('root', GOLD, 0.94, 0.94, 0.36, [0, 0, 0], [PI / 2, 0, 0]).ring('root', GOLD_L, 0.86, 0.085, [0, 0, 0.18]).cyl('root', '%#f5a81c', 0.76, 0.76, 0.38, [0, 0, 0], [PI / 2, 0, 0]); m.plate('root', '#fff0a8', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((i) => { const t = (i / 14) * PI * 2, k = 0.36; return [sin(t) * k * (cos(t) > 0 ? 1 - cos(t) * 0.75 : 1), -0.12 + cos(t) * k * (cos(t) > 0 ? 1.75 : 1)] as P; }), 0.1, [0, 0, 0.22]); } },
  'gem': { w: 128, h: 128, view: 2.6, y: 0, tilt: [0.1, -0.2, 0], build: (m) => { const q = (pts: P[], c: string, z: number, d = 0.12) => m.plate('root', c, pts, d, [0, 0, z]); q([[-0.55, 0.78], [0.55, 0.78], [1.02, 0.24], [0, -0.98], [-1.02, 0.24]], '#1594e6', 0, 0.3); q([[-0.5, 0.7], [0.5, 0.7], [0.36, 0.28], [-0.36, 0.28]], '#c8f7ff', 0.2); q([[-0.58, 0.68], [-0.44, 0.28], [-0.92, 0.24]], '#7fe4ff', 0.2); q([[0.58, 0.68], [0.92, 0.24], [0.44, 0.28]], '#46c8ff', 0.2); q([[-0.36, 0.18], [0.36, 0.18], [0, -0.82]], '#5cd6ff', 0.2); q([[-0.9, 0.14], [-0.44, 0.18], [-0.1, -0.72]], '#38bdf8', 0.2); q([[0.9, 0.14], [0.1, -0.72], [0.44, 0.18]], '#1f9fee', 0.2); } },
  's-video': { w: 300, h: 300, view: 3.0, y: 0.12, tilt: [0.12, -0.3, 0], build: (m) => { m.box('root', '#7b46d6', [2.3, 1.62, 0.5], [0, 0, 0], [0, 0, 0], 0.24).box('root', GOLD, [2.0, 1.32, 0.12], [0, 0, 0.24], [0, 0, 0], 0.06).box('root', '#1c1238', [1.86, 1.18, 0.12], [0, 0, 0.29], [0, 0, 0], 0.06); m.plate('root', '#ffffff', [[-0.3, -0.38], [0.44, 0], [-0.3, 0.38]], 0.12, [0, 0, 0.44]); m.both((s) => m.cap('root', '#4a2a8c', 0.09, 0.3, [s * 0.62, -0.95, 0], [0, 0, s * 0.4]).cap('root', '%#c3cede', 0.05, 0.5, [s * 0.34, 1.05, 0], [0, 0, -s * 0.5]).ball('root', GOLD_L, 0.11, [s * 0.52, 1.32, 0])); } },
  'crest-win': { w: 960, h: 480, view: 3.5, y: 0.3, tilt: [0.16, 0, 0], build: (m) => { m.both((s) => wing(m, s, [GOLD_D, GOLD, GOLD_L], 0, 0)); crown(m, [GOLD, GOLD_L, GOLD_D], '#b3164a', ['#ff2f55', '#2fb8ff', '#36d765'], false); } },
  'crest-lose': { w: 960, h: 480, view: 3.4, y: 0.1, tilt: [0.16, 0, 0.0], build: (m) => { m.both((s) => wing(m, s, [IRON_D, IRON, '%#8893b2'], 0.95, 1)); crown(m, ['%#8a94b0', '%#b4bdd6', IRON], '#3a2a55', ['#55486e', '#46506e'], true); } },
  'crest-draw': { w: 960, h: 480, view: 3.6, y: 0.2, build: (m) => { m.both((s) => wing(m, s, ['%#6d8fc4', '%#a9c8ee', '%#e2f1ff'], 0.3, 0)); sword(m, 0.72, 0.5, '#d8293f', 0.94); sword(m, -0.72, 0.8, '#1f9c52', 0.94); } },
  'crest-vs': { w: 640, h: 560, view: 3.5, build: (m) => {
    sword(m, 0.9, -0.75, '#d8293f', 1.62); sword(m, -0.9, -0.45, '#1f9c52', 1.62);
    const put = (pts: P[], x: number, y: number, k: number) => { const lean = (g: number, dz: number, c: string, d: number) => { const cx = pts.reduce((q, p) => q + p[0], 0) / pts.length; m.plate('root', c, pts.map(([px, py]) => [x + (cx + (px - cx) * g + py * 0.16) * k, y + (0.75 + (py - 0.75) * g) * k] as P), d, [0, 0, dz]); }; lean(1.1, 0.1, '#3a1470', 0.4); lean(1, 0.42, '#ff9a14', 0.16); lean(0.93, 0.54, '#ffd84a', 0.12); }; put(V, -1.24, -0.55, 0.98); put(SS, 0.12, -0.82, 0.98); } },
};

/** Cuts the empty margin off. */
function trim(c: HTMLCanvasElement): string {
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data; let x0 = c.width, x1 = 0, y0 = c.height, y1 = 0; for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const half = Math.max(c.width / 2 - x0, x1 - c.width / 2), o = document.createElement('canvas'); o.width = Math.round(half * 2); o.height = y1 - y0 + 1; o.getContext('2d')!.drawImage(c, half - c.width / 2, -y0); return o.toDataURL('image/webp', 0.9); // stays centred
}
/** The same shape with rounded-off normals, so an outline grown from it has no gaps at hard edges. */
function smooth(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const o = g.clone(), p = o.getAttribute('position'), n = o.getAttribute('normal'), sum = new Map<string, THREE.Vector3>(), key = (i: number) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
  for (let i = 0; i < p.count; i++) { const k = key(i), v = sum.get(k) ?? new THREE.Vector3(); v.x += n.getX(i); v.y += n.getY(i); v.z += n.getZ(i); sum.set(k, v); } for (let i = 0; i < p.count; i++) { const v = sum.get(key(i))!; n.setXYZ(i, v.x, v.y, v.z); } return o;
}
export function shootEmblems(): Record<string, string> {
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }), out: Record<string, string> = {}; r.setClearColor(0, 0);
  for (const [name, e] of Object.entries(EMBLEMS)) {
    const s = new THREE.Scene(); s.environment = surroundings(r); s.environmentIntensity = 1.15; light(s); const m = new Maker(2.4); e.build(m); const g = m.build(), mat = toyMaterial('#fff2c8'), o = new THREE.Group(); mat.envMapIntensity = 1.4; mat.fx.power.value = 0.3; o.add(new THREE.Mesh(g, mat), new THREE.Mesh(smooth(g), outlineMaterial())); const front = new THREE.DirectionalLight('#fff4e0', 1.5); front.position.set(-2, 3, 10); s.add(front);
    if (e.tilt) o.rotation.set(...e.tilt); s.add(o); const c = new THREE.PerspectiveCamera(20, e.w / e.h, 1, 60), d = e.view / 2 / Math.tan((10 * PI) / 180); c.position.set(0, (e.y ?? 0) + d * 0.06, d); c.lookAt(0, e.y ?? 0, 0); r.setSize(e.w * 2, e.h * 2, false); r.render(s, c);
    const cv = document.createElement('canvas'); cv.width = e.w; cv.height = e.h; const q = cv.getContext('2d')!; q.imageSmoothingQuality = 'high'; 
    // One firm outline around the whole shape: its shadow, drawn in a ring behind it.
    const dark = document.createElement('canvas'); dark.width = e.w; dark.height = e.h; const k = dark.getContext('2d')!; k.drawImage(r.domElement, 0, 0, e.w, e.h); k.globalCompositeOperation = 'source-in'; k.fillStyle = '#1a0f26'; k.fillRect(0, 0, e.w, e.h);
    const w = e.w > 300 ? 5 : 7; for (let i = 0; i < 32; i++) q.drawImage(dark, sin((i / 16) * PI) * w, cos((i / 16) * PI) * w); q.drawImage(r.domElement, 0, 0, e.w, e.h); out[name] = name.startsWith('crest') ? trim(cv) : cv.toDataURL('image/webp', 0.9);
  }
  r.dispose(); return out;
}
