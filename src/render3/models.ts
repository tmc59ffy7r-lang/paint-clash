import type { CardId } from '../data';
import { clamp01, easeIn, easeOut, elastic, swing, type Anim } from './anim';
import { Maker, type Joints, type V3 } from './mesh';

export interface Colors { base: string; light: string; dark: string; deep: string }
export interface Model {
  /** Height in tiles, for health bars and the size in card pictures. */ tall: number;
  /** How far the menus zoom out for wide models. */ wide?: number;
  detail?: number;
  build: (m: Maker, c: Colors) => void;
  pose: (j: Joints, a: Anim) => void;
}
const { sin, cos, abs, max, min, PI } = Math;
const SKIN = '#f3b98c', STEEL = '%#cfd8ea', IRON = '%#7d86a3', GOLD = '%#ffc845', WOOD = '#9c6136', DARK = '#33243f', LEATHER = '#7a4a2e', CREAM = '#fff1d6', BONE = '#efe3c8', STONE = '#8d86a3', STONE_D = '#645d7c', STONE_L = '#b3acc6';

// ------------------------------------------------------------------ shared bodies

/** Legs, body, head and two arms. "h" is the hip height, shoulders sit "up" above it. */
function human(m: Maker, o: { hip: number; up: number; head: number; side: number; leg: string; foot: string; legR?: number; stance?: number; handR?: V3 }): void {
  const st = o.stance ?? 0.17, r = o.legR ?? 0.1;
  m.bone('hips', 'root', [0, o.hip, 0]).bone('body', 'hips', [0, 0, 0]).bone('head', 'body', [0, o.head, 0]).bone('armR', 'body', [-o.side, o.up, 0]).bone('armL', 'body', [o.side, o.up, 0]).bone('legR', 'root', [-st, o.hip, 0]).bone('legL', 'root', [st, o.hip, 0]);
  for (const k of ['legR', 'legL']) m.cap(k, o.leg, r, o.hip * 0.35, [0, -o.hip * 0.42, 0]).ball(k, o.foot, r * 1.45, [0, -o.hip + r * 0.8, r * 0.7], [1, 0.75, 1.5]);
}
function arm(m: Maker, id: string, sleeve: string, hand: string, r: number, len: number): void { m.cap(id, sleeve, r, len * 0.55, [0, -len * 0.42, 0]).ball(id, hand, r * 1.35, [0, -len, 0]); }
/** Walk, breathe, run. Everything else is added on top. */
function walk(j: Joints, a: Anim, amp = 1, bounce = 0.07): void {
  const s = sin(a.step), w = a.walk, br = sin(a.t * 2.6);
  j.legR.rx = -s * 0.85 * w * amp; j.legL.rx = s * 0.85 * w * amp; j.legR.y = max(0, cos(a.step)) * 0.09 * w; j.legL.y = max(0, -cos(a.step)) * 0.09 * w;
  j.hips.y = abs(cos(a.step)) * bounce * w + br * 0.012 * (1 - w); j.body.rx = 0.1 * w + 0.2 * a.run * w; j.body.rz = s * 0.05 * w; j.body.sy = 1 + br * 0.02; j.body.ry = -s * 0.14 * w;
  j.armR.rx = s * 0.6 * w * amp; j.armL.rx = -s * 0.6 * w * amp; j.armR.rz = -0.16 - br * 0.02; j.armL.rz = 0.16 + br * 0.02;
  j.head.rx = -0.06 * w + br * 0.025; j.head.ry = s * 0.07 * w;
}
/** Overhead chop with the right arm; the second blow comes from the side, the third is a full spin. */
function chop(j: Joints, a: Anim, reach = 1): void {
  const k = swing(a), up = max(0, -k), hit = max(0, k);
  if (a.combo === 1) { j.armR.rx = j.armR.rx * (1 - up - hit) - 1.45 * (up + hit); j.armR.rz += -1.5 * up + 1.1 * hit; j.body.ry += -0.75 * up + 0.8 * hit; }
  else { j.armR.rx = j.armR.rx * (1 - up) - 2.75 * up - 1.0 * hit; j.body.rx += -0.22 * up + 0.42 * hit * reach; j.body.ry += -0.4 * up + 0.3 * hit; }
  if (a.combo === 2) j.root.ry += hit > 0 && a.rel < 0.6 ? 0 : 0;
  j.hips.z += 0.12 * hit - 0.06 * up; j.hips.y -= 0.06 * hit; j.head.rx += -0.18 * up + 0.14 * hit; j.armL.rx += -0.5 * hit; j.armL.rz += 0.5 * up;
}
function spin(j: Joints, a: Anim): void { if (a.special > 0) { const k = 1 - a.special; j.root.ry += easeOut(clamp01(k * 1.25)) * PI * 2; j.armR.rx = -1.5; j.armR.rz = -0.5; j.root.y += sin(clamp01(k * 1.25) * PI) * 0.16; } }
/** Throw with the right hand. */
function toss(j: Joints, a: Anim): void { const k = swing(a), up = max(0, -k), hit = max(0, k); j.armR.rx = j.armR.rx * (1 - up - hit) - 2.9 * up - 1.0 * hit; j.body.rx += -0.3 * up + 0.4 * hit; j.body.ry += -0.5 * up + 0.4 * hit; j.head.rx += -0.12 * up; j.hips.z += 0.08 * hit; j.armL.rx += -0.9 * up + 0.4 * hit; }
/** Two hands on a long weapon, kicks back when it fires. */
function aimPose(j: Joints, a: Anim, low = 0.25): void {
  const k = swing(a), up = max(0, -k), hit = max(0, k), hold = min(1, a.stance + a.wind * 2);
  j.armR.rx = -1.0 * low * 2 - (1.55 - low * 2) * hold; j.armR.rz = 0.1; j.armR.ry = 0.12; j.armL.rx = -0.9 - 0.75 * hold; j.armL.rz = -0.5; j.armL.ry = 0;
  j.body.rx += 0.1 * hold - 0.32 * hit; j.hips.z -= 0.14 * hit; j.head.rx += 0.1 * up - 0.12 * hit; j.body.sy += 0.05 * up;
}

// ------------------------------------------------------------------ the cast

export const MODELS: Record<CardId, Model> = {
  bristle: {
    tall: 1.95, wide: 1.25,
    build(m, c) {
      human(m, { hip: 0.52, up: 0.5, head: 0.62, side: 0.36, leg: IRON, foot: STEEL, legR: 0.12 });
      m.cyl('body', c.base, 0.3, 0.36, 0.55, [0, 0.27, 0], [0, 0, 0], [1, 1, 0.82]).cyl('body', c.dark, 0.375, 0.42, 0.16, [0, -0.02, 0], [0, 0, 0], [1, 1, 0.84]).ring('body', LEATHER, 0.335, 0.045, [0, 0.1, 0], [PI / 2, 0, 0], PI * 2, [1, 0.84, 1]).box('body', GOLD, [0.16, 0.13, 0.06], [0, 0.1, 0.3]).box('body', c.light, [0.12, 0.34, 0.05], [0, 0.34, 0.275]);
      m.both((s) => m.ball('body', STEEL, 0.19, [s * 0.36, 0.5, 0], [1.1, 0.85, 1]).ring('body', GOLD, 0.17, 0.025, [s * 0.38, 0.44, 0], [PI / 2, 0, 0]));
      arm(m, 'armR', c.dark, STEEL, 0.095, 0.4); arm(m, 'armL', c.dark, STEEL, 0.095, 0.4);
      // helmet
      m.cyl('head', STEEL, 0.29, 0.33, 0.42, [0, 0.2, 0]).ball('head', STEEL, 0.29, [0, 0.4, 0], [1, 0.7, 1]).box('head', '#1d1226', [0.44, 0.13, 0.12], [0, 0.22, 0.255]).ball('head', '*#fff6c9', 0.045, [0.1, 0.225, 0.315]).ball('head', '*#fff6c9', 0.045, [-0.1, 0.225, 0.315]).box('head', GOLD, [0.07, 0.46, 0.06], [0, 0.25, 0.31]).ring('head', GOLD, 0.32, 0.032, [0, 0.03, 0], [PI / 2, 0, 0]);
      m.cap('head', c.base, 0.09, 0.3, [0, 0.67, -0.08], [-0.9, 0, 0]).ball('head', c.light, 0.1, [0, 0.79, -0.24]).ball('head', c.dark, 0.085, [0, 0.62, -0.32]);
      // brush
      m.bone('brush', 'armR', [0, -0.42, 0.04]).cyl('brush', WOOD, 0.055, 0.055, 1.25, [0, 0, 0.35], [PI / 2, 0, 0]).cyl('brush', GOLD, 0.15, 0.13, 0.2, [0, 0, 0.98], [PI / 2, 0, 0], [1.5, 1, 1]).box('brush', c.dark, [0.5, 0.2, 0.3], [0, 0, 1.2]).box('brush', c.base, [0.56, 0.24, 0.26], [0, 0, 1.38], [0, 0, 0], 0.11).ball('brush', c.light, 0.1, [0.14, 0.09, 1.46]).ball('brush', GOLD, 0.08, [0, 0, -0.3]);
    },
    pose(j, a) { walk(j, a); const k = swing(a), q = 1 - min(1, abs(k) * 1.6); j.armR.rz -= 0.3 * q; j.brush.ry = -0.45 * q; j.brush.rx = -0.55 + 0.08 * sin(a.t * 2.6); j.brush.rx += max(0, k) * 0.55 + max(0, -k) * 0.5; chop(j, a, 1.2); spin(j, a); if (a.special > 0) j.brush.rx = 0; },
  },
  droplets: {
    tall: 0.85, detail: 0.7,
    build(m, c) {
      m.bone('b', 'root', [0, 0.06, 0]).bone('tip', 'b', [0, 0.55, 0]).bone('fR', 'root', [-0.13, 0.08, 0.05]).bone('fL', 'root', [0.13, 0.08, 0.05]);
      m.lathe('b', c.base, [[0, 0], [0.2, 0.02], [0.31, 0.14], [0.33, 0.28], [0.27, 0.43], [0.16, 0.57], [0.08, 0.66]]).cyl('tip', c.base, 0.0, 0.105, 0.26, [0.02, 0.16, -0.03], [-0.25, 0, -0.1]).ball('b', c.light, 0.075, [-0.16, 0.42, 0.18]);
      m.eyes('b', 0.32, 0.27, 0.105, 0.09, 0.35, c.deep).box('b', '#1d1226', [0.17, 0.05, 0.05], [0, 0.17, 0.3], [0, 0, 0.12]).box('b', '#ffffff', [0.04, 0.05, 0.03], [0.04, 0.165, 0.325]);
      m.both((s) => m.ball(s > 0 ? 'fL' : 'fR', c.dark, 0.09, [0, 0, 0], [1, 0.7, 1.4]).ball('b', c.dark, 0.075, [s * 0.34, 0.26, 0.08], [0.8, 1.2, 0.8]));
    },
    pose(j, a) {
      const h = abs(sin(a.step)) * a.walk, i = sin(a.t * 5) * (1 - a.walk), k = swing(a);
      j.b.y = h * 0.26 + max(0, k) * 0.2; j.b.sy = 0.88 + h * 0.3 + i * 0.05 - max(0, -k) * 0.25; j.b.sx = j.b.sz = 1.1 - h * 0.18 - i * 0.04 + max(0, -k) * 0.16; j.b.rx = 0.12 * a.walk + max(0, k) * 0.7 - max(0, -k) * 0.35; j.b.z = max(0, k) * 0.2; j.tip.rx = -0.25 * a.walk - cos(a.step * 2) * 0.35 * a.walk + i * 0.2 - k * 0.4; j.fR.rx = sin(a.step) * a.walk; j.fL.rx = -sin(a.step) * a.walk; j.fR.y = j.fL.y = h * 0.16;
    },
  },
  bigBucket: {
    tall: 2.75, wide: 1.35,
    build(m, c) {
      m.bone('hips', 'root', [0, 0.45, 0]).bone('body', 'hips', [0, 0, 0]).bone('head', 'body', [0, 1.4, 0]).bone('armR', 'body', [-0.88, 0.95, 0]).bone('armL', 'body', [0.88, 0.95, 0]).bone('legR', 'root', [-0.36, 0.5, 0]).bone('legL', 'root', [0.36, 0.5, 0]);
      for (const k of ['legR', 'legL']) m.cyl(k, IRON, 0.17, 0.2, 0.4, [0, -0.18, 0]).box(k, STEEL, [0.42, 0.22, 0.58], [0, -0.39, 0.08], [0, 0, 0], 0.1);
      m.lathe('body', STEEL, [[0, 0], [0.6, 0], [0.66, 0.06], [0.86, 1.4], [0.94, 1.44], [0.94, 1.52], [0.84, 1.54], [0.8, 1.4]]).ring('body', c.base, 0.715, 0.055, [0, 0.42, 0], [PI / 2, 0, 0]).ring('body', c.base, 0.835, 0.055, [0, 1.18, 0], [PI / 2, 0, 0]);
      m.box('body', c.base, [0.82, 0.5, 0.16], [0, 0.8, 0.69], [-0.13, 0, 0], 0.12);
      m.both((s) => m.ball('body', '#ffffff', 0.17, [s * 0.24, 0.95, 0.77], [1, 1.1, 0.6]).ball('body', '#1d1226', 0.09, [s * 0.22, 0.93, 0.88], [1, 1.1, 0.5]).box('body', DARK, [0.4, 0.1, 0.12], [s * 0.25, 1.15, 0.84], [0, 0, s * 0.28]));
      m.box('body', '#1d1226', [0.44, 0.13, 0.1], [0, 0.66, 0.74]).box('body', '#ffffff', [0.1, 0.08, 0.06], [-0.1, 0.69, 0.79]).box('body', '#ffffff', [0.1, 0.08, 0.06], [0.1, 0.63, 0.79]);
      m.cyl('head', c.dark, 0.82, 0.8, 0.08, [0, 0.02, 0]).ball('head', c.base, 0.76, [0, 0.04, 0], [1, 0.34, 1]).ball('head', c.light, 0.16, [-0.3, 0.2, 0.25], [1, 0.6, 1]).ball('head', c.light, 0.09, [0.25, 0.24, 0.05]).cap('head', c.base, 0.12, 0.42, [0.5, -0.2, 0.72], [-0.12, 0, 0]).cap('head', c.base, 0.1, 0.16, [-0.62, -0.08, 0.6], [-0.12, 0, 0]);
      m.ring('body', IRON, 0.98, 0.045, [0, 1.35, 0], [0.5, 0, 0], PI);
      for (const k of ['armR', 'armL']) m.ball(k, IRON, 0.22).cap(k, STEEL, 0.15, 0.34, [0, -0.34, 0]).ball(k, c.dark, 0.33, [0, -0.78, 0.04], [1, 0.95, 1.1]).ring(k, GOLD, 0.2, 0.05, [0, -0.52, 0], [PI / 2, 0, 0]);
    },
    pose(j, a) {
      const s = sin(a.step), w = a.walk, b = sin(a.t * 2), k = swing(a), up = max(0, -k), hit = max(0, k);
      j.legR.rx = -s * 0.6 * w; j.legL.rx = s * 0.6 * w; j.hips.y = abs(cos(a.step)) * 0.08 * w + b * 0.012; j.body.rz = s * 0.13 * w; j.body.rx = 0.05 * w - 0.2 * up + 0.35 * hit; j.head.rz = -s * 0.12 * w - b * 0.02; j.head.rx = cos(a.step) * 0.08 * w - 0.15 * hit;
      j.armR.rx = s * 0.5 * w; j.armL.rx = -s * 0.5 * w; j.armR.rz = -0.35; j.armL.rz = 0.35;
      j.armR.rx += -2.9 * up - 0.9 * hit; j.armL.rx += -2.9 * up - 0.9 * hit; j.armR.rz += 0.5 * (up + hit); j.armL.rz -= 0.5 * (up + hit); j.hips.y += up * 0.14 - hit * 0.16;
      if (a.guard > 0) { j.armR.rx -= 1.3 * a.guard; j.armL.rx -= 1.3 * a.guard; j.armR.rz += 0.6 * a.guard; j.armL.rz -= 0.6 * a.guard; }
      if (a.death > 0) { j.root.rx = easeIn(clamp01(a.death * 1.6)) * 1.75; j.head.sy = 1 + a.death; }
    },
  },
  popper: {
    tall: 1.75, wide: 1.1,
    build(m, c) {
      human(m, { hip: 0.42, up: 0.44, head: 0.55, side: 0.3, leg: '#6a4a8c', foot: '#f6f1ff', legR: 0.1 });
      m.cyl('body', c.base, 0.23, 0.3, 0.5, [0, 0.24, 0], [0, 0, 0], [1, 1, 0.85]).box('body', '#6a4a8c', [0.4, 0.26, 0.4], [0, 0.03, 0]).box('body', LEATHER, [0.12, 0.62, 0.05], [0, 0.26, 0.25], [0, 0, 0.75]).ball('body', '#ffc93c', 0.09, [-0.12, 0.38, 0.28]).ball('body', '#6cc8ff', 0.09, [0.02, 0.25, 0.3]).ball('body', '#ff8ad1', 0.09, [0.15, 0.12, 0.28]);
      arm(m, 'armR', c.dark, SKIN, 0.08, 0.36); arm(m, 'armL', c.dark, SKIN, 0.08, 0.36);
      m.ball('head', SKIN, 0.32, [0, 0.26, 0], [1, 0.95, 0.95]).both((s) => m.ball('head', SKIN, 0.08, [s * 0.32, 0.24, 0])).ball('head', '#f7c9a4', 0.035, [0, 0.19, 0.31]);
      for (const [x, y, z, q, e] of [[0, 0.62, 0.02, -0.1, 0], [-0.17, 0.56, 0.04, 0, 0.5], [0.17, 0.56, 0.04, 0, -0.5], [0, 0.55, -0.2, -0.8, 0], [-0.24, 0.42, -0.14, -0.4, 1.1], [0.24, 0.42, -0.14, -0.4, -1.1], [0.08, 0.6, 0.14, 0.5, -0.2]]) m.cyl('head', '#ff9d3c', 0, 0.14, 0.36, [x, y, z], [q, 0, e]); m.ball('head', '#ff9d3c', 0.325, [0, 0.31, -0.05], [1, 0.9, 1]).cyl('head', c.base, 0.318, 0.33, 0.1, [0, 0.42, 0.01], [0.08, 0, 0]).both((s) => m.ring('head', GOLD, 0.085, 0.028, [s * 0.1, 0.45, 0.31], [-0.15, 0, 0]).ball('head', '*#c9f3ff', 0.075, [s * 0.1, 0.45, 0.3], [1, 1, 0.45])).cap('head', c.dark, 0.045, 0.2, [0.1, 0.38, -0.42], [1.2, 0, 0.3]);
      m.eyes('head', 0.225, 0.26, 0.12, 0.085).box('head', '#7a1f2d', [0.15, 0.06, 0.05], [0, 0.085, 0.29]).box('head', '#ffffff', [0.06, 0.04, 0.04], [0, 0.105, 0.31]).both((s) => m.ball('head', '#ffb0a0', 0.05, [s * 0.2, 0.16, 0.25]));
      m.bone('bal', 'armR', [0, -0.42, 0.04]).ball('bal', c.base, 0.27, [0, -0.24, 0], [1, 1.12, 1]).ball('bal', c.light, 0.07, [-0.12, -0.17, 0.19]).cyl('bal', c.dark, 0.02, 0.07, 0.08, [0, 0.06, 0]);
      m.ball('armL', '#ffc93c', 0.16, [0, -0.5, 0.05], [1, 1.12, 1]);
    },
    pose(j, a) { walk(j, a, 1.1, 0.12); const b = sin(a.t * 4.2); j.hips.y += max(0, b) * 0.05 * (1 - a.walk); toss(j, a); const g = a.wind === 0 && a.rel < 1 ? (a.rel < 0.08 ? 1 : clamp01((a.rel - 0.45) * 2.2)) : 1; j.bal.sx = j.bal.sy = j.bal.sz = max(0.02, g * (1 + b * 0.05)); },
  },
  needle: {
    tall: 1.9, wide: 1.25,
    build(m, c) {
      human(m, { hip: 0.56, up: 0.5, head: 0.6, side: 0.27, leg: '#3b3050', foot: LEATHER, legR: 0.085 });
      m.cyl('body', '#54466e', 0.2, 0.25, 0.56, [0, 0.27, 0], [0, 0, 0], [1, 1, 0.85]).ring('body', c.base, 0.21, 0.07, [0, 0.53, 0], [PI / 2, 0, 0]).lathe('body', c.dark, [[0.22, 0.56], [0.33, 0.3], [0.46, -0.3], [0.42, -0.3], [0.2, 0.5]], [0, 0, -0.06]).box('body', GOLD, [0.1, 0.1, 0.05], [0, 0.5, 0.27]);
      arm(m, 'armR', '#54466e', LEATHER, 0.072, 0.38); arm(m, 'armL', '#54466e', LEATHER, 0.072, 0.38);
      m.ball('head', SKIN, 0.24, [0, 0.2, 0.03]).ball('head', c.base, 0.3, [0, 0.24, -0.04], [1, 1.02, 1]).ball('head', '#2a1c38', 0.235, [0, 0.2, 0.1], [1, 1, 0.9]).cyl('head', c.base, 0, 0.17, 0.32, [0, 0.49, -0.2], [-1.0, 0, 0]);
      m.ball('head', '*#ffffff', 0.055, [-0.09, 0.22, 0.31], [1.2, 0.75, 0.5]).ring('head', GOLD, 0.085, 0.024, [0.09, 0.22, 0.31]).ball('head', '*#9ff0ff', 0.07, [0.09, 0.22, 0.29], [1, 1, 0.5]).box('head', c.dark, [0.3, 0.13, 0.12], [0, 0.07, 0.25], [0, 0, 0], 0.05);
      m.bone('pen', 'armR', [0.04, -0.42, 0.05]).cyl('pen', '#2f2442', 0.06, 0.075, 0.9, [0, 0.03, 0.18], [PI / 2, 0, 0]).cyl('pen', GOLD, 0.075, 0.075, 0.09, [0, 0.03, 0.62], [PI / 2, 0, 0]).cyl('pen', STEEL, 0.02, 0.055, 0.42, [0, 0.03, 0.87], [PI / 2, 0, 0]).ball('pen', '*' + c.light, 0.035, [0, 0.03, 1.09]).cyl('pen', IRON, 0.05, 0.05, 0.3, [0, 0.16, 0.2], [PI / 2, 0, 0]).ball('pen', '*#9ff0ff', 0.045, [0, 0.16, 0.36]).box('pen', WOOD, [0.09, 0.2, 0.26], [0, -0.05, -0.32]);
    },
    pose(j, a) { walk(j, a, 0.9, 0.04); aimPose(j, a); j.pen.rx = 1.57 + (j.armR.rx + 1.57) * -1; j.pen.rx = -j.armR.rx - j.body.rx * 0.6; const k = max(0, swing(a)); j.pen.z = -0.16 * k; j.pen.y = 0; },
  },
  roller: {
    tall: 1.75, wide: 1.2,
    build(m, c) {
      m.bone('drum', 'root', [0, 0.42, 0.42]).bone('car', 'root', [0, 0.5, -0.1]).bone('body', 'car', [0, 0.3, -0.08]).bone('head', 'body', [0, 0.45, 0]).bone('armR', 'body', [-0.23, 0.34, 0.03]).bone('armL', 'body', [0.23, 0.34, 0.03]);
      m.cyl('drum', c.base, 0.42, 0.42, 1.2, [0, 0, 0], [0, 0, PI / 2]).cyl('drum', c.dark, 0.2, 0.2, 1.3, [0, 0, 0], [0, 0, PI / 2]); for (let i = 0; i < 7; i++) { const q = (i * PI * 2) / 7; m.box('drum', i & 1 ? c.light : c.dark, [1.18, 0.09, 0.12], [0, cos(q) * 0.4, sin(q) * 0.4], [q, 0, 0], 0.04); }
      m.both((s) => m.box('car', IRON, [0.09, 0.16, 0.78], [s * 0.68, 0.0, 0.3], [0.12, 0, 0]).cyl('car', IRON, 0.16, 0.16, 0.1, [s * 0.36, -0.34, -0.42], [0, 0, PI / 2]).cyl('car', DARK, 0.2, 0.2, 0.08, [s * 0.36, -0.32, -0.42], [0, 0, PI / 2]));
      m.box('car', IRON, [1.4, 0.12, 0.12], [0, 0.03, -0.08]).box('car', WOOD, [0.58, 0.2, 0.7], [0, 0.05, -0.26], [0, 0, 0], 0.09).cyl('car', '%#5d6684', 0.09, 0.11, 0.4, [0.24, 0.22, -0.55], [-0.5, 0, 0]);
      m.cyl('body', LEATHER, 0.19, 0.23, 0.42, [0, 0.2, 0]).box('body', c.base, [0.42, 0.1, 0.3], [0, 0.36, 0], [0, 0, 0], 0.05).ball('head', '#9ccf5a', 0.25, [0, 0.17, 0], [1.05, 0.95, 1]).both((s) => m.cyl('head', '#86b94a', 0, 0.09, 0.34, [s * 0.35, 0.2, -0.04], [0, 0, -s * 1.25])).ball('head', c.dark, 0.265, [0, 0.24, -0.03], [1.03, 0.85, 1.03]);
      m.both((s) => m.ring('head', GOLD, 0.095, 0.03, [s * 0.11, 0.2, 0.22]).ball('head', '*#c9f3ff', 0.085, [s * 0.11, 0.2, 0.2], [1, 1, 0.5])).box('head', '#ffffff', [0.24, 0.07, 0.05], [0, 0.03, 0.23]).cap('head', c.base, 0.06, 0.3, [0.12, 0.3, -0.4], [1.3, 0, 0.4]);
      arm(m, 'armR', LEATHER, '#9ccf5a', 0.07, 0.36); arm(m, 'armL', LEATHER, '#9ccf5a', 0.07, 0.36);
    },
    pose(j, a) { const s = sin(a.step * 3), k = swing(a); j.drum.rx = a.step * 2.2; j.car.y = s * 0.025 * a.walk; j.car.rx = -0.05 * a.walk - 0.2 * a.run + max(0, k) * 0.3; j.body.rx = 0.3 + 0.25 * a.run + max(0, k) * 0.3 + sin(a.t * 3) * 0.03; j.armR.rx = j.armL.rx = -1.35; j.armR.rz = -0.15; j.armL.rz = 0.15; if (a.cheer > 0) j.armR.rx = -2.9; j.head.ry = sin(a.t * 1.3) * 0.18 * (1 - a.run); j.root.z = max(0, k) * 0.2 - max(0, -k) * 0.2; },
  },
  sponge: {
    tall: 1.6, wide: 1.05,
    build(m, c) {
      m.bone('body', 'root', [0, 0.3, 0]).bone('armR', 'body', [-0.46, 0.5, 0.05]).bone('armL', 'body', [0.46, 0.5, 0.05]).bone('legR', 'root', [-0.22, 0.32, 0]).bone('legL', 'root', [0.22, 0.32, 0]);
      const Y = '#ffcf4a', YD = '#e3a127'; m.box('body', Y, [0.96, 0.94, 0.56], [0, 0.5, 0], [0, 0, 0], 0.17).box('body', c.base, [1.0, 0.3, 0.6], [0, 0.11, 0], [0, 0, 0], 0.13);
      for (const [x, y, r] of [[-0.34, 0.8, 0.07], [0.33, 0.62, 0.055], [-0.36, 0.42, 0.05], [0.18, 0.88, 0.05], [0.37, 0.86, 0.04], [-0.12, 0.9, 0.035]]) m.ball('body', YD, r, [x, y, 0.27], [1, 1, 0.35]); for (const [x, y, r] of [[-0.2, 0.7, 0.08], [0.25, 0.5, 0.07], [0.1, 0.8, 0.05]]) m.ball('body', YD, r, [x, y, -0.27], [1, 1, 0.35]); m.ball('body', YD, 0.09, [0.2, 0.96, 0], [1, 0.3, 1]).ball('body', YD, 0.07, [-0.2, 0.96, 0.08], [1, 0.3, 1]);
      m.eyes('body', 0.62, 0.28, 0.16, 0.12, 0.4, '#6e4312').tube('body', '#6e4312', [[-0.16, 0.3, 0.3], [0, 0.37, 0.32], [0.16, 0.3, 0.3]], 0.032);
      for (const k of ['armR', 'armL']) m.cap(k, YD, 0.085, 0.22, [0, -0.17, 0]).ball(k, c.base, 0.19, [0, -0.4, 0.03]).ring(k, c.dark, 0.11, 0.04, [0, -0.26, 0], [PI / 2, 0, 0]);
      for (const k of ['legR', 'legL']) m.cap(k, YD, 0.085, 0.1, [0, -0.1, 0]).ball(k, DARK, 0.15, [0, -0.24, 0.07], [1, 0.65, 1.35]);
    },
    pose(j, a) {
      const s = sin(a.step), w = a.walk, k = swing(a), b = sin(a.t * 2.4), g = 1 + a.swell * 0.42 + a.special * 0.12; j.legR.rx = -s * 0.8 * w; j.legL.rx = s * 0.8 * w; j.body.y = abs(cos(a.step)) * 0.09 * w; j.body.rz = s * 0.12 * w;
      j.body.sx = g * (1 + max(0, -k) * 0.1); j.body.sz = g * (1 + a.swell * 0.25); j.body.sy = g * (1 + b * 0.02 - max(0, -k) * 0.12); j.body.rx = 0.4 * max(0, k); j.armR.rz = -0.4; j.armL.rz = 0.4; j.armR.rx = s * 0.6 * w; j.armL.rx = -s * 0.6 * w;
      const q = a.combo ? j.armL : j.armR; q.rx += max(0, -k) * 1.2 - max(0, k) * 1.75; j.body.ry = (a.combo ? -1 : 1) * k * 0.5; if (a.guard) j.body.sz *= 1 - 0.15 * a.guard;
    },
  },
  paperPlane: {
    tall: 0.9, wide: 1.45,
    build(m, c) {
      m.bone('b', 'root', [0, 0.35, 0]).bone('head', 'b', [0, 0.22, -0.1]);
      const wing = (s: number) => { m.plate('b', '#fffaf0', [[0, 0.95], [0.72, -0.6], [0.16, -0.5]], 0.035, [0, 0.06, 0], [PI / 2, s < 0 ? PI : 0, 0]); };
      wing(1); wing(-1); m.both((s) => m.plate('b', c.base, [[0.38, 0.14], [0.72, -0.6], [0.5, -0.57]], 0.05, [0, 0.07, 0], [PI / 2, s < 0 ? PI : 0, 0]));
      m.plate('b', '#e6dccb', [[0.95, 0.06], [-0.5, 0.06], [-0.42, -0.28]], 0.05, [0, 0.04, 0], [0, -PI / 2, 0]).plate('b', c.base, [[-0.3, 0.05], [-0.62, 0.05], [-0.7, 0.42], [-0.52, 0.4]], 0.045, [0, 0.06, 0], [0, -PI / 2, 0]).cyl('b', LEATHER, 0.17, 0.2, 0.14, [0, 0.14, -0.1]);
      m.ball('head', SKIN, 0.19, [0, 0.14, 0]).ball('head', LEATHER, 0.205, [0, 0.18, -0.03], [1.02, 0.9, 1.02]).both((s) => m.ring('head', GOLD, 0.07, 0.022, [s * 0.075, 0.15, 0.17]).ball('head', '*#c9f3ff', 0.062, [s * 0.075, 0.15, 0.155], [1, 1, 0.5])).cap('head', c.base, 0.05, 0.34, [0.04, 0.05, -0.32], [1.4, 0, 0.2]).box('head', '#ffffff', [0.1, 0.035, 0.03], [0, 0.03, 0.18]);
    },
    pose(j, a) { const b = sin(a.t * 3), k = swing(a); j.b.y = b * 0.07; j.b.rz = sin(a.t * 1.9) * 0.16 + sin(a.step * 0.5) * 0.12 * a.walk; j.b.rx = 0.16 * a.walk + max(0, k) * 0.5 - max(0, -k) * 0.45; j.b.z = -max(0, k) * 0.16; j.head.rx = -j.b.rx * 0.5; j.head.rz = -j.b.rz * 0.6; if (a.death > 0) { j.root.rz = a.death * 7; } },
  },
  fountain: {
    tall: 1.9, wide: 1.15,
    build(m, c) {
      m.bone('top', 'root', [0, 1.3, 0]).bone('w1', 'root', [0, 0.32, 0]).bone('w2', 'root', [0, 0.95, 0]).bone('jet', 'top', [0, 0.1, 0]);
      m.cyl('root', STONE_D, 0.86, 0.95, 0.14, [0, 0.07, 0]).lathe('root', STONE, [[0.6, 0.1], [0.8, 0.16], [0.86, 0.4], [0.76, 0.42], [0.7, 0.26], [0, 0.24]]); for (let i = 0; i < 8; i++) { const q = (i * PI) / 4; m.box('root', i & 1 ? STONE_L : STONE, [0.3, 0.2, 0.12], [sin(q) * 0.85, 0.3, cos(q) * 0.85], [0, q, 0], 0.05); }
      m.cyl('w1', c.base, 0.72, 0.72, 0.06).cyl('root', STONE_L, 0.13, 0.22, 0.75, [0, 0.62, 0]).lathe('root', STONE, [[0.1, 0.86], [0.42, 0.95], [0.46, 1.06], [0.38, 1.06], [0.3, 0.98], [0, 0.96]]).cyl('w2', c.base, 0.38, 0.38, 0.05, [0, 0.08, 0]).cyl('root', STONE_L, 0.08, 0.1, 0.34, [0, 1.15, 0]);
      m.ball('top', c.base, 0.27, [0, 0.12, 0], [1, 1.05, 1]).ball('top', c.light, 0.06, [-0.12, 0.27, 0.16]).eyes('top', 0.14, 0.22, 0.11, 0.09, 0.3, c.deep); for (let i = 0; i < 5; i++) { const q = PI + (i - 2) * 1.05; m.tube('jet', c.base, [[0, 0.3, 0], [sin(q) * 0.2, 0.52, cos(q) * 0.2], [sin(q) * 0.36, 0.3, cos(q) * 0.36], [sin(q) * 0.4, -0.3, cos(q) * 0.4]], 0.04); m.ball('jet', c.light, 0.06, [sin(q) * 0.3, 0.38, cos(q) * 0.3]); }
    },
    pose(j, a) { const b = sin(a.t * 4), k = swing(a); j.jet.ry = sin(a.t * 1.3) * 0.25; j.jet.sy = 1 + b * 0.1 + max(0, k) * 0.6; j.jet.sx = j.jet.sz = 1 - b * 0.05; j.top.y = b * 0.03 + max(0, k) * 0.14; j.top.sy = 1 - max(0, -k) * 0.2; j.w1.y = sin(a.t * 3) * 0.015; j.w2.ry = a.t; },
  },
  varnish: {
    tall: 1.7, wide: 1.0,
    build(m, c) { m.bone('b', 'root', [0, 0.06, 0]).lathe('b', '%#e9b949', [[0, 0], [0.5, 0], [0.56, 0.08], [0.56, 0.75], [0.48, 0.9], [0.24, 0.98]]).box('b', CREAM, [0.72, 0.42, 0.5], [0, 0.42, 0.33], [0, 0, 0], 0.08).box('b', c.base, [0.74, 0.12, 0.5], [0, 0.42, 0.345], [0, 0, 0], 0.05).cyl('b', WOOD, 0.26, 0.24, 0.24, [0, 1.06, 0]).cyl('b', IRON, 0.29, 0.29, 0.09, [0, 0.97, 0]).cyl('b', WOOD, 0.06, 0.05, 0.55, [0, 1.4, 0]).ball('b', GOLD, 0.11, [0, 1.68, 0]).ball('b', '*#fff6cf', 0.09, [-0.36, 0.72, 0.4]).ball('b', '*#fff6cf', 0.05, [0.4, 0.2, 0.42]).cap('b', '%#ffd97a', 0.08, 0.24, [0.42, 0.55, 0.32]).cap('b', '%#ffd97a', 0.07, 0.36, [-0.3, 0.78, 0.36]); },
    pose(j, a) { j.b.rz = sin(a.t * 1.6) * 0.06; j.b.y = abs(sin(a.t * 1.6)) * 0.04; },
  },
  paintBomb: {
    tall: 1.75, wide: 1.05,
    build(m, c) { m.bone('b', 'root', [0, 0.66, 0]).bone('fuse', 'b', [0.14, 0.72, 0]).ball('b', DARK, 0.62).cyl('b', c.base, 0.625, 0.625, 0.24, [0, -0.06, 0]).cyl('b', c.light, 0.632, 0.632, 0.05, [0, -0.06, 0]).cyl('b', IRON, 0.19, 0.22, 0.2, [0.1, 0.62, 0], [0, 0, -0.15]).tube('fuse', WOOD, [[0, 0, 0], [0.03, 0.14, 0], [0.17, 0.2, 0.03], [0.22, 0.32, 0.05]], 0.04).ball('fuse', '*#ffdf6b', 0.12, [0.24, 0.38, 0.06]).ball('fuse', '*#ffffff', 0.065, [0.24, 0.4, 0.1]).ball('b', '#6b5a80', 0.12, [-0.28, 0.4, 0.34], [1.3, 0.9, 0.6], [0, 0, 0.6]).eyes('b', 0.27, 0.5, 0.17, 0.11, 0.45, '#ffffff'); },
    pose(j, a) { const b = sin(a.t * 3); j.b.sx = j.b.sz = 1 + b * 0.02; j.b.sy = 1 - b * 0.02; j.b.rz = sin(a.t * 2) * 0.07; const f = 1 + abs(sin(a.t * 17)) * 0.3; j.fuse.sx = j.fuse.sy = j.fuse.sz = 0.9 + f * 0.1; },
  },
  frostCan: {
    tall: 1.75, wide: 0.95,
    build(m, c) { m.bone('b', 'root', [0, 0.04, 0]).cyl('b', '%#bfe6ff', 0.42, 0.42, 0.95, [0, 0.52, 0]).cyl('b', c.base, 0.432, 0.432, 0.22, [0, 0.3, 0]).ring('b', STEEL, 0.41, 0.05, [0, 0.05, 0], [PI / 2, 0, 0]).lathe('b', STEEL, [[0.42, 1.0], [0.38, 1.12], [0.16, 1.22], [0, 1.22]]).cyl('b', '#ffffff', 0.12, 0.13, 0.2, [0, 1.3, 0]).ball('b', '*#d5f6ff', 0.06, [0, 1.34, 0.13]); for (let i = 0; i < 3; i++) m.box('b', '#ffffff', [0.075, 0.46, 0.05], [0, 0.72, 0.42], [0, 0, (i * PI) / 3], 0.02); for (const [x, y, z, r] of [[-0.4, 0.08, 0.2, 0.22], [0.42, 0.1, 0.12, 0.26], [0.1, 0.06, 0.46, 0.18], [-0.12, 0.08, -0.4, 0.24]]) m.gem('b', '#a9ecff', r * 0.55, r * 2.4, [x, y + 0.16, z], [z * 0.6, 0, -x * 0.7]); },
    pose(j, a) { j.b.rz = sin(a.t * 14) * 0.02 + sin(a.t * 1.7) * 0.05; },
  },
  // ---- new arrivals from the deep
  cinders: {
    tall: 0.8, wide: 1.35, detail: 0.7,
    build(m, c) {
      m.bone('b', 'root', [0, 0.4, 0]).bone('wR', 'b', [-0.17, 0.08, -0.05]).bone('wL', 'b', [0.17, 0.08, -0.05]).bone('fl', 'b', [0, 0.2, -0.04]);
      m.ball('b', '#4a2c46', 0.24, [0, 0, 0], [1, 1, 0.95]).ball('b', c.base, 0.17, [0, -0.09, 0.08], [1, 0.9, 1]).both((s) => m.cyl('b', '#4a2c46', 0, 0.08, 0.24, [s * 0.15, 0.24, 0], [0, 0, -s * 0.35]).ball('b', '*#ffd34a', 0.075, [s * 0.09, 0.05, 0.2], [1, 1.1, 0.6]).ball('b', '#2a0e10', 0.03, [s * 0.085, 0.05, 0.245]).cyl('b', '#ffffff', 0.0, 0.025, 0.07, [s * 0.05, -0.1, 0.22], [PI, 0, 0]).cap('b', '#4a2c46', 0.035, 0.07, [s * 0.08, -0.25, 0.02]));
      m.cyl('fl', '*#ff8a2a', 0, 0.13, 0.34, [0, 0.13, 0]).cyl('fl', '*#ffd34a', 0, 0.075, 0.22, [0, 0.1, 0.05]).cyl('fl', '*#ff5a2a', 0, 0.08, 0.24, [0.09, 0.08, -0.04], [0, 0, -0.4]).cyl('fl', '*#ff5a2a', 0, 0.08, 0.24, [-0.09, 0.08, -0.04], [0, 0, 0.4]);
      m.both((s) => m.plate(s > 0 ? 'wL' : 'wR', c.dark, [[0, 0], [s * 0.3, 0.24], [s * 0.62, 0.12], [s * 0.5, -0.02], [s * 0.42, -0.16], [s * 0.26, -0.08], [s * 0.12, -0.18]], 0.03).cap(s > 0 ? 'wL' : 'wR', '#4a2c46', 0.028, 0.34, [s * 0.16, 0.13, 0], [0, 0, -s * 0.9]));
    },
    pose(j, a) { const f = sin(a.t * 17), k = swing(a); j.wR.ry = f * 0.75; j.wL.ry = -f * 0.75; j.wR.rz = -f * 0.25; j.wL.rz = f * 0.25; j.b.y = sin(a.t * 3.1) * 0.07 - f * 0.025; j.b.rx = 0.25 * a.walk + k * 0.5; j.b.z = max(0, k) * 0.32 - max(0, -k) * 0.14; j.fl.sy = 1 + sin(a.t * 13) * 0.18; j.fl.rx = -0.45 * a.walk; j.fl.sx = 1 + sin(a.t * 11 + 1) * 0.1; },
  },
  frostling: {
    tall: 1.65, wide: 1.05,
    build(m, c) {
      human(m, { hip: 0.36, up: 0.42, head: 0.5, side: 0.25, leg: '#5a7fb8', foot: '#dff4ff', legR: 0.085 });
      m.lathe('body', c.base, [[0.42, -0.24], [0.36, 0.0], [0.24, 0.4], [0.14, 0.5], [0, 0.5]]).ring('body', '#9adcf7', 0.4, 0.07, [0, -0.22, 0], [PI / 2, 0, 0]).ring('body', '#9adcf7', 0.2, 0.085, [0, 0.47, 0], [PI / 2, 0, 0]).gem('body', '*#c8f4ff', 0.08, 0.26, [0, 0.3, 0.27], [0.15, 0, 0]).both((s) => m.gem('body', '#dff8ff', 0.1, 0.42, [s * 0.3, 0.56, -0.08], [0, 0, -s * 0.7]).gem('body', '#b9ecff', 0.08, 0.32, [s * 0.36, 0.45, 0.05], [0, 0, -s * 1.1]));
      arm(m, 'armR', c.dark, '#a8dcf5', 0.075, 0.32); arm(m, 'armL', c.dark, '#a8dcf5', 0.075, 0.32); m.both((s) => m.ring(s > 0 ? 'armL' : 'armR', '#9adcf7', 0.085, 0.045, [0, -0.24, 0], [PI / 2, 0, 0]));
      m.ball('head', '#a8dcf5', 0.27, [0, 0.22, 0]).ball('head', c.base, 0.31, [0, 0.27, -0.07], [1.02, 1, 0.96]).ring('head', '#9adcf7', 0.27, 0.06, [0, 0.24, 0.06], [0.1, 0, 0]).cyl('head', c.base, 0, 0.2, 0.42, [0, 0.62, -0.12], [-0.4, 0, 0]).gem('head', '#dff8ff', 0.09, 0.3, [0, 0.86, -0.25]).eyes('head', 0.23, 0.22, 0.1, 0.075).box('head', '#48648f', [0.1, 0.03, 0.03], [0, 0.09, 0.26]);
      m.bone('staff', 'armR', [0, -0.34, 0.04]).cyl('staff', '#7fa6cf', 0.04, 0.045, 1.05, [0, 0.1, 0]).gem('staff', '*#9fe9ff', 0.14, 0.5, [0, 0.82, 0]).gem('staff', '#dff8ff', 0.07, 0.26, [0.13, 0.66, 0], [0, 0, -0.6]).gem('staff', '#dff8ff', 0.07, 0.26, [-0.13, 0.66, 0], [0, 0, 0.6]);
    },
    pose(j, a) { walk(j, a); const k = swing(a), up = max(0, -k), hit = max(0, k); j.armR.rx = j.armR.rx * 0.3 - 0.75 - 1.5 * up - 0.7 * hit; j.armR.rz = -0.45; j.staff.rx = -j.armR.rx * (1 - hit * 0.45); j.staff.rz = 0.3; j.body.rx += -0.15 * up + 0.3 * hit; j.armL.rx += -0.8 * (up + hit); j.head.rx += -0.12 * up; },
  },
  skyhook: {
    tall: 1.75, wide: 1.2,
    build(m, c) {
      human(m, { hip: 0.42, up: 0.46, head: 0.52, side: 0.38, leg: '#5b4a3a', foot: DARK, legR: 0.125, stance: 0.2 });
      m.ball('body', c.base, 0.4, [0, 0.22, 0], [1, 0.95, 0.85]).box('body', LEATHER, [0.13, 0.72, 0.06], [0, 0.26, 0.31], [0, 0, -0.7]).ring('body', LEATHER, 0.37, 0.05, [0, 0.0, 0], [PI / 2, 0, 0]).box('body', GOLD, [0.15, 0.13, 0.06], [0, 0, 0.36]).both((s) => m.ball('body', '#8a6a4a', 0.17, [s * 0.34, 0.47, 0], [1.1, 0.8, 1.1])); m.cyl('body', IRON, 0.2, 0.2, 0.14, [0, 0.25, -0.36], [PI / 2, 0, 0]).ring('body', WOOD, 0.13, 0.045, [0, 0.25, -0.42]);
      arm(m, 'armR', SKIN, LEATHER, 0.1, 0.38); arm(m, 'armL', SKIN, LEATHER, 0.1, 0.38);
      m.ball('head', SKIN, 0.25, [0, 0.18, 0]).ball('head', '#d9772e', 0.24, [0, 0.03, 0.1], [1.05, 0.95, 0.8]).cyl('head', '#d9772e', 0.13, 0.02, 0.24, [0, -0.17, 0.16], [0.15, 0, 0]).ball('head', '#e79f74', 0.07, [0, 0.16, 0.26]).eyes('head', 0.24, 0.19, 0.095, 0.065, 0.2, '#d9772e').cyl('head', c.dark, 0.2, 0.27, 0.2, [0, 0.4, 0]).ring('head', c.base, 0.27, 0.05, [0, 0.31, 0], [PI / 2, 0, 0]);
      m.bone('gun', 'armR', [0.08, -0.4, 0.06]).box('gun', WOOD, [0.16, 0.18, 0.75], [0, 0.02, 0.1], [0, 0, 0], 0.06).cyl('gun', IRON, 0.11, 0.09, 0.42, [0, 0.05, 0.56], [PI / 2, 0, 0]).bone('hook', 'gun', [0, 0.05, 0.8]).cyl('hook', STEEL, 0.035, 0.035, 0.4, [0, 0, 0.06], [PI / 2, 0, 0]).cyl('hook', STEEL, 0, 0.1, 0.22, [0, 0, 0.34], [PI / 2, 0, 0]).both((s) => m.cyl('hook', STEEL, 0.0, 0.04, 0.2, [s * 0.1, 0, 0.2], [-PI / 2, 0, s * 0.7]));
    },
    pose(j, a) { walk(j, a, 0.8, 0.06); aimPose(j, a, 0.35); const up = min(1, a.stance + a.wind * 2) * 0.45; j.armR.rx -= up * 0.55; j.armL.rx -= up * 0.55; j.gun.rx = -j.armR.rx - up * 0.8; const g = a.wind === 0 && a.rel < 1 ? clamp01((a.rel - 0.5) * 2) : 1; j.hook.sx = j.hook.sy = j.hook.sz = max(0.01, g); j.head.rx -= up * 0.4; },
  },
  shade: {
    tall: 1.75, wide: 1.1,
    build(m, c) {
      m.bone('body', 'root', [0, 0.62, 0]).bone('head', 'body', [0, 0.48, 0.03]).bone('armR', 'body', [-0.3, 0.36, 0.02]).bone('armL', 'body', [0.3, 0.36, 0.02]).bone('tail', 'body', [0, 0.05, -0.05]);
      m.lathe('body', '#3a2a55', [[0.36, -0.1], [0.32, 0.12], [0.25, 0.4], [0.12, 0.5], [0, 0.5]]).ring('body', c.base, 0.23, 0.075, [0, 0.45, 0], [PI / 2, 0, 0]).lathe('tail', '#3a2a55', [[0.37, 0.0], [0.3, -0.22], [0.16, -0.42], [0.03, -0.6]]).lathe('tail', '#5a3f86', [[0.385, 0.05], [0.37, -0.08], [0.35, -0.1]]).cap('body', c.base, 0.07, 0.42, [0.12, 0.36, -0.34], [0.9, 0, 0.25]).cap('body', c.dark, 0.06, 0.36, [-0.06, 0.32, -0.36], [1.1, 0, -0.2]);
      m.ball('head', '#2b1d42', 0.31, [0, 0.17, 0], [1, 1.05, 1]).cyl('head', '#2b1d42', 0, 0.2, 0.4, [0, 0.44, -0.16], [-0.8, 0, 0]).ball('head', '#0f0818', 0.25, [0, 0.15, 0.1], [1, 0.95, 0.9]).both((s) => m.ball('head', '*#d58bff', 0.07, [s * 0.1, 0.19, 0.31], [1.35, 0.7, 0.5], [0, 0, s * 0.4])).ring('head', '#5a3f86', 0.255, 0.04, [0, 0.16, 0.12]);
      for (const k of ['armR', 'armL']) { m.cap(k, '#3a2a55', 0.08, 0.2, [0, -0.17, 0]).ball(k, '#1a1028', 0.1, [0, -0.36, 0]); m.bone(k + 'k', k, [0, -0.36, 0.02]).cyl(k + 'k', GOLD, 0.05, 0.05, 0.12, [0, 0, 0], [PI / 2, 0, 0]).plate(k + 'k', '%#d9c8ff', [[0, 0.08], [0.09, 0.2], [0.11, 0.48], [-0.02, 0.72], [-0.05, 0.3], [-0.05, 0.08]], 0.04, [0, 0, 0], [PI / 2, 0, 0]); }
    },
    pose(j, a) {
      const b = sin(a.t * 2.8), k = swing(a), up = max(0, -k), hit = max(0, k), w = a.walk; j.body.y = b * 0.06; j.body.rx = 0.3 * w + 0.25 * a.run - 0.2 * up + 0.45 * hit; j.tail.rx = 0.5 * w + 0.2 * b; j.tail.rz = sin(a.t * 3.3) * 0.12; j.head.rx = -j.body.rx * 0.6;
      const L = a.combo === 1; const f = L ? j.armL : j.armR, o = L ? j.armR : j.armL, sg = L ? -1 : 1; j.armR.rx = -0.7 - w * -0.9; j.armL.rx = -0.7 - w * -0.9; j.armR.rz = -0.35; j.armL.rz = 0.35; f.rx += -1.7 * up - 0.8 * hit; f.rz += sg * (-0.7 * up + 0.9 * hit); o.rx += 0.6 * hit; j.body.ry = sg * (-0.6 * up + 0.8 * hit); j.body.z = 0.2 * hit; j.armRk.rx = j.armLk.rx = 0.35;
      if (a.leap > 0) { j.armR.rx = j.armL.rx = 0.9; j.body.rx = 0.9; }
    },
  },
  digger: {
    tall: 1.55, wide: 1.2,
    build(m, c) {
      m.bone('body', 'root', [0, 0.3, 0]).bone('head', 'body', [0, 0.52, 0.08]).bone('armR', 'body', [-0.36, 0.38, 0.08]).bone('armL', 'body', [0.36, 0.38, 0.08]).bone('legR', 'root', [-0.2, 0.3, 0]).bone('legL', 'root', [0.2, 0.3, 0]);
      const F = '#6d4d63', FL = '#b58b8f'; m.ball('body', F, 0.42, [0, 0.24, 0], [1, 1.02, 0.95]).ball('body', FL, 0.31, [0, 0.18, 0.17], [1, 1, 0.8]).box('body', c.base, [0.14, 0.64, 0.05], [0.18, 0.3, 0.36], [-0.05, 0, 0.12]).box('body', c.base, [0.14, 0.64, 0.05], [-0.18, 0.3, 0.36], [-0.05, 0, -0.12]).ring('body', c.dark, 0.41, 0.055, [0, 0.08, 0], [PI / 2, 0, 0]);
      m.ball('head', F, 0.29, [0, 0.14, 0]).cyl('head', FL, 0.09, 0.2, 0.28, [0, 0.07, 0.3], [PI / 2, 0, 0]).ball('head', '#ff8fa0', 0.105, [0, 0.09, 0.46]).both((s) => m.ball('head', '#1d1226', 0.05, [s * 0.13, 0.2, 0.25]).ball('head', '*#ffffff', 0.016, [s * 0.12, 0.22, 0.295]).cyl('head', '#d8b0b0', 0.006, 0.01, 0.26, [s * 0.18, 0.07, 0.4], [0, 0, PI / 2 + s * 0.2])).box('head', '#ffffff', [0.12, 0.09, 0.04], [0, -0.06, 0.4], [0, 0, 0], 0.02);
      m.ball('head', GOLD, 0.31, [0, 0.21, -0.03], [1.02, 0.85, 1.05]).ring('head', GOLD, 0.3, 0.035, [0, 0.2, -0.02], [PI / 2 - 0.1, 0, 0]).cyl('head', IRON, 0.1, 0.1, 0.1, [0, 0.38, 0.24], [PI / 2 - 0.3, 0, 0]).ball('head', '*#fff3a8', 0.09, [0, 0.39, 0.29], [1, 1, 0.5]);
      for (const k of ['armR', 'armL']) { m.cap(k, F, 0.12, 0.16, [0, -0.15, 0]).ball(k, FL, 0.17, [0, -0.36, 0.05]); for (const i of [-1, 0, 1]) m.cyl(k, STEEL, 0, 0.06, 0.32, [i * 0.1, -0.5, 0.16], [2.4, 0, i * 0.2]); } for (const k of ['legR', 'legL']) m.cap(k, F, 0.11, 0.06, [0, -0.1, 0]).ball(k, FL, 0.14, [0, -0.23, 0.08], [1, 0.6, 1.5]);
    },
    pose(j, a) { const s = sin(a.step), w = a.walk, k = swing(a), up = max(0, -k), hit = max(0, k); j.legR.rx = -s * 0.8 * w; j.legL.rx = s * 0.8 * w; j.body.y = abs(cos(a.step)) * 0.08 * w; j.body.rz = s * 0.13 * w; j.body.rx = 0.12 * w - 0.2 * up + 0.45 * hit; j.armR.rx = -0.5 + s * 0.5 * w; j.armL.rx = -0.5 - s * 0.5 * w; j.armR.rz = -0.3; j.armL.rz = 0.3; const both = a.combo === 0; j.armR.rx += -2 * up - 0.9 * hit; if (both) j.armL.rx += -2 * up - 0.9 * hit; else j.body.ry = -0.4 * up + 0.5 * hit; j.head.rx = -0.2 * hit + sin(a.t * 6) * 0.02; j.body.z = 0.15 * hit; },
  },
  ramhorn: {
    tall: 1.75, wide: 1.4,
    build(m, c) {
      m.bone('body', 'root', [0, 0.62, 0]).bone('head', 'body', [0, 0.28, 0.6]).bone('tail', 'body', [0, 0.15, -0.72]); for (const [k, x, z] of [['f1', -0.32, 0.42], ['f2', 0.32, 0.42], ['b1', -0.3, -0.48], ['b2', 0.3, -0.48]] as const) m.bone(k, 'root', [x, 0.55, z]).cap(k, '#6a4a52', 0.13, 0.2, [0, -0.18, 0]).cyl(k, DARK, 0.13, 0.15, 0.16, [0, -0.46, 0.02]);
      m.ball('body', '#8b6068', 0.52, [0, 0.1, 0.12], [0.92, 0.9, 1.15]).ball('body', '#7a525b', 0.44, [0, 0.06, -0.38], [0.95, 0.9, 1.05]).ball('body', '#c9a58f', 0.46, [0, 0.24, 0.24], [1.02, 0.82, 0.9]).box('body', c.base, [0.92, 0.5, 0.6], [0, 0.22, -0.18], [0, 0, 0], 0.2).box('body', c.light, [0.18, 0.52, 0.62], [0, 0.23, -0.18], [0, 0, 0], 0.08).both((s) => m.ball('body', STEEL, 0.17, [s * 0.44, 0.24, 0.14], [0.6, 1, 1]).cyl('body', GOLD, 0, 0.07, 0.2, [s * 0.56, 0.26, 0.14], [0, 0, -s * 1.5]));
      m.ball('head', '#8b6068', 0.3, [0, 0, 0.06], [0.95, 0.95, 1.1]).ball('head', '#c9a58f', 0.2, [0, -0.11, 0.28], [1, 0.8, 1]).both((s) => m.ball('head', '#3a2028', 0.035, [s * 0.08, -0.08, 0.46]).ball('head', '*#ffdf4a', 0.06, [s * 0.16, 0.07, 0.29], [1.2, 0.8, 0.6]).box('head', '#4a2f38', [0.17, 0.06, 0.09], [s * 0.15, 0.15, 0.3], [0, 0, s * 0.45], 0.025)).box('head', STEEL, [0.4, 0.2, 0.22], [0, 0.24, 0.14], [-0.35, 0, 0], 0.07);
      m.both((s) => m.tube('head', BONE, [[s * 0.2, 0.22, 0.02], [s * 0.46, 0.34, -0.14], [s * 0.6, 0.1, -0.12], [s * 0.54, -0.1, 0.12], [s * 0.42, -0.06, 0.36]], 0.095).cyl('head', BONE, 0, 0.09, 0.22, [s * 0.38, -0.02, 0.45], [1.3, 0, 0])).ring('head', GOLD, 0.07, 0.02, [0, -0.17, 0.47]); m.cap('tail', '#7a525b', 0.05, 0.22, [0, -0.08, -0.08], [0.6, 0, 0]).ball('tail', c.dark, 0.1, [0, -0.22, -0.18]);
    },
    pose(j, a) {
      const s = sin(a.step), c = cos(a.step), w = a.walk, k = swing(a), up = max(0, -k), hit = max(0, k), r = 0.75 + 0.45 * a.run; j.f1.rx = -s * r * w; j.f2.rx = -sin(a.step + 0.7 * (1 - a.run) * 3) * r * w; j.b1.rx = s * r * w; j.b2.rx = sin(a.step + 0.7 * (1 - a.run) * 3) * r * w; j.body.y = abs(c) * 0.09 * w + sin(a.t * 2.4) * 0.012; j.body.rx = s * 0.1 * w * a.run - 0.22 * up + 0.16 * hit; j.body.z = -0.18 * up + 0.38 * hit; j.head.rx = 0.25 + 0.35 * a.run + 0.55 * up - 0.75 * hit + sin(a.t * 2.4) * 0.03; j.tail.ry = sin(a.t * 5) * 0.4;
      if (up > 0) j.f1.rx += sin(a.t * 14) * 0.5 * up;
    },
  },
  gravel: {
    tall: 2.5, wide: 1.35,
    build(m, c) {
      m.bone('hips', 'root', [0, 0.62, 0]).bone('body', 'hips', [0, 0, 0]).bone('head', 'body', [0, 1.18, 0.22]).bone('armR', 'body', [-0.82, 0.98, 0.02]).bone('armL', 'body', [0.82, 0.98, 0.02]).bone('legR', 'root', [-0.33, 0.6, 0]).bone('legL', 'root', [0.33, 0.6, 0]);
      for (const k of ['legR', 'legL']) m.rock(k, STONE_D, 0.26, [0, -0.14, 0], [1, 1, 1]).rock(k, STONE, 0.32, [0, -0.42, 0.05], [1, 0.62, 1.2]);
      m.rock('body', STONE_D, 0.48, [0, 0.16, 0], [1.05, 0.8, 0.9]).rock('body', STONE, 0.78, [0, 0.78, -0.04], [1.12, 0.86, 0.86], [0.2, 0.3, 0]).rock('body', STONE_L, 0.36, [-0.46, 1.16, -0.08], [1.1, 0.8, 1]).rock('body', STONE_L, 0.33, [0.5, 1.14, -0.05], [1.1, 0.8, 1], [0, 1, 0]).ball('body', '#5f9a4e', 0.3, [-0.44, 1.34, -0.1], [1.15, 0.35, 1.05]).ball('body', '#5f9a4e', 0.22, [0.52, 1.32, -0.02], [1.15, 0.35, 1.1]);
      m.gem('body', '*' + c.light, 0.15, 0.5, [0, 0.98, 0.62], [1.5, 0, 0]).gem('body', c.base, 0.13, 0.5, [0.3, 1.38, -0.42], [-0.6, 0, -0.3]).gem('body', c.base, 0.16, 0.7, [-0.08, 1.42, -0.5], [-0.6, 0, 0.1]).gem('body', c.dark, 0.11, 0.4, [-0.38, 1.3, -0.5], [-0.7, 0, 0.5]).box('body', c.base, [0.13, 0.86, 0.08], [-0.33, 0.74, 0.6], [-0.2, 0, -0.62], 0.03).box('body', c.base, [0.13, 0.86, 0.08], [0.33, 0.74, 0.6], [-0.2, 0, 0.62], 0.03);
      m.rock('head', STONE, 0.33, [0, 0.14, 0.05], [1.08, 0.86, 1]).box('head', STONE_D, [0.6, 0.15, 0.22], [0, 0.26, 0.24], [0.15, 0, 0], 0.04).both((s) => m.ball('head', '*#ffe08a', 0.06, [s * 0.13, 0.13, 0.35])).box('head', STONE_L, [0.4, 0.16, 0.2], [0, -0.06, 0.25], [0, 0, 0], 0.05);
      for (const k of ['armR', 'armL']) m.rock(k, STONE_D, 0.25, [0, -0.2, 0]).rock(k, STONE, 0.27, [0, -0.52, 0.03], [1, 1.1, 1]).rock(k, STONE_L, 0.38, [0, -0.93, 0.08], [1, 0.9, 1.05], [0.4, 0.2, 0]).ring(k, c.base, 0.24, 0.06, [0, -0.68, 0.04], [PI / 2, 0, 0]);
    },
    pose(j, a) { const s = sin(a.step), w = a.walk, k = swing(a), up = max(0, -k), hit = max(0, k), b = sin(a.t * 1.7); j.legR.rx = -s * 0.55 * w; j.legL.rx = s * 0.55 * w; j.hips.y = abs(cos(a.step)) * 0.07 * w + b * 0.012; j.body.rz = s * 0.1 * w; j.body.rx = 0.12 - 0.3 * up + 0.4 * hit; j.armR.rx = s * 0.45 * w; j.armL.rx = -s * 0.45 * w; j.armR.rz = -0.2; j.armL.rz = 0.2; if (a.combo === 1) { j.armR.rx += -2.8 * up - 0.7 * hit; j.body.ry = -0.4 * up + 0.4 * hit; } else { for (const q of [j.armR, j.armL]) q.rx += -2.9 * up - 0.75 * hit; } j.hips.y -= 0.16 * hit; j.head.rx = b * 0.03 - 0.2 * hit; if (a.guard) { j.armR.rx -= 1.1 * a.guard; j.armL.rx -= 1.1 * a.guard; j.armR.rz += 0.5 * a.guard; j.armL.rz -= 0.5 * a.guard; } },
  },
  wispKeeper: {
    tall: 1.95, wide: 1.1,
    build(m, c) {
      m.bone('body', 'root', [0, 0.5, 0]).bone('head', 'body', [0, 0.62, 0.02]).bone('armR', 'body', [-0.28, 0.46, 0]).bone('armL', 'body', [0.28, 0.46, 0]).bone('hem', 'body', [0, 0, 0]);
      m.lathe('hem', CREAM, [[0.44, -0.46], [0.36, -0.2], [0.28, 0.08]]).ring('hem', c.base, 0.43, 0.06, [0, -0.42, 0], [PI / 2, 0, 0]).lathe('body', CREAM, [[0.3, 0.04], [0.27, 0.25], [0.2, 0.5], [0, 0.58]]).ring('body', c.base, 0.285, 0.055, [0, 0.1, 0], [PI / 2, 0, 0]).lathe('body', c.base, [[0.36, 0.3], [0.31, 0.44], [0.16, 0.56]]).ball('body', GOLD, 0.065, [0, 0.42, 0.29]);
      m.cap('armR', CREAM, 0.085, 0.16, [0, -0.15, 0]).cyl('armR', CREAM, 0.08, 0.14, 0.2, [0, -0.26, 0]).ball('armR', '#c9a0dc', 0.085, [0, -0.38, 0]).cap('armL', CREAM, 0.085, 0.16, [0, -0.15, 0]).cyl('armL', CREAM, 0.08, 0.14, 0.2, [0, -0.26, 0]).ball('armL', '#c9a0dc', 0.085, [0, -0.38, 0]);
      m.ball('head', '#c9a0dc', 0.25, [0, 0.2, 0]).ball('head', '#f4f0ff', 0.27, [0, 0.27, -0.06], [1.05, 0.95, 1]).cap('head', '#f4f0ff', 0.1, 0.44, [0, 0.02, -0.26], [0.15, 0, 0]).both((s) => m.cyl('head', '#c9a0dc', 0, 0.06, 0.32, [s * 0.32, 0.22, -0.04], [0, 0, -s * 1.15]).tube('head', '#efe3c8', [[s * 0.13, 0.42, 0.02], [s * 0.26, 0.56, -0.02], [s * 0.24, 0.74, 0.02]], 0.035)).eyes('head', 0.19, 0.2, 0.095, 0.07).box('head', '#7a4a8c', [0.08, 0.025, 0.03], [0, 0.07, 0.24]).ball('head', '*' + c.light, 0.05, [0, 0.36, 0.22]);
      m.bone('staff', 'armR', [0, -0.38, 0.04]).cyl('staff', WOOD, 0.036, 0.042, 1.4, [0, 0.18, 0]).tube('staff', WOOD, [[0, 0.86, 0], [0.02, 1.06, 0.1], [0, 1.08, 0.28]], 0.034).bone('lamp', 'staff', [0, 1.02, 0.28]).cyl('lamp', GOLD, 0.05, 0.13, 0.08, [0, -0.08, 0]).ball('lamp', '*#fff2a8', 0.13, [0, -0.23, 0]).cyl('lamp', GOLD, 0.13, 0.09, 0.06, [0, -0.36, 0]).both((s) => m.cyl('lamp', GOLD, 0.012, 0.012, 0.24, [s * 0.12, -0.22, 0])).ball('lamp', '*' + c.light, 0.06, [0, -0.23, 0.08]);
    },
    pose(j, a) { const b = sin(a.t * 2.2), s = sin(a.step), w = a.walk, k = swing(a), up = max(0, -k), hit = max(0, k); j.body.y = b * 0.02 + abs(cos(a.step)) * 0.05 * w; j.hem.rx = -0.1 * w; j.hem.rz = s * 0.1 * w; j.body.rx = 0.08 * w + 0.2 * hit - 0.1 * up; j.armR.rx = -0.8 - 1.2 * up - 0.5 * hit; j.armR.rz = -0.5; j.staff.rx = -j.armR.rx - j.body.rx - 0.3 * hit; j.staff.rz = 0.36; j.armL.rx = -0.3 - 0.9 * (up + hit) - a.special * 2; j.armL.rz = 0.25; j.lamp.rz = sin(a.t * 2.5) * 0.16; j.lamp.sx = j.lamp.sy = j.lamp.sz = 1 + a.special * 0.35; j.head.rx = b * 0.03; j.staff.y = a.special * 0.16; },
  },
  thumper: {
    tall: 1.7, wide: 1.25,
    build(m, c) {
      human(m, { hip: 0.42, up: 0.5, head: 0.58, side: 0.38, leg: '#5e4a80', foot: LEATHER, legR: 0.12, stance: 0.2 });
      m.ball('body', '#d88c5a', 0.36, [0, 0.24, -0.06], [1.02, 1.02, 0.9]).ring('body', LEATHER, 0.32, 0.05, [0, 0.5, 0], [1.2, 0, 0]).cyl('body', c.base, 0.4, 0.4, 0.42, [0, 0.2, 0.4], [PI / 2 - 0.35, 0, 0]).cyl('body', CREAM, 0.37, 0.37, 0.05, [0, 0.29, 0.6], [PI / 2 - 0.35, 0, 0]).ring('body', GOLD, 0.39, 0.045, [0, 0.28, 0.585], [-0.35, 0, 0]).ring('body', GOLD, 0.4, 0.04, [0, 0.12, 0.22], [-0.35, 0, 0]).ball('body', c.dark, 0.13, [0, 0.305, 0.63], [1, 1, 0.2], [-0.35, 0, 0]);
      arm(m, 'armR', '#d88c5a', '#d88c5a', 0.105, 0.36); arm(m, 'armL', '#d88c5a', '#d88c5a', 0.105, 0.36); m.both((s) => { const k = s > 0 ? 'armL' : 'armR'; m.ring(k, GOLD, 0.115, 0.035, [0, -0.26, 0], [PI / 2, 0, 0]).cyl(k, WOOD, 0.035, 0.04, 0.5, [0, -0.38, 0.2], [PI / 2, 0, 0]).ball(k, c.light, 0.13, [0, -0.38, 0.48]); });
      m.ball('head', '#d88c5a', 0.29, [0, 0.2, 0.02], [1.05, 0.95, 1]).ball('head', '#efb58a', 0.17, [0, 0.1, 0.2], [1.15, 0.75, 0.8]).eyes('head', 0.27, 0.24, 0.115, 0.08).box('head', '#7a1f2d', [0.2, 0.09, 0.05], [0, 0.07, 0.33]).box('head', '#ffffff', [0.15, 0.035, 0.04], [0, 0.1, 0.345]).both((s) => m.cyl('head', '#d88c5a', 0, 0.09, 0.26, [s * 0.33, 0.25, -0.04], [0, 0, -s * 1.3])); for (const [x, q] of [[-0.12, 0.3], [0, 0], [0.12, -0.3]]) m.cyl('head', c.base, 0, 0.09, 0.4, [x, 0.6, -0.04], [-0.15, 0, q]); m.ring('head', c.dark, 0.27, 0.05, [0, 0.4, 0], [PI / 2, 0, 0]);
    },
    pose(j, a) { walk(j, a, 0.9, 0.1); const k = swing(a), up = max(0, -k), hit = max(0, k), d = a.t * 7, q = a.special; j.armR.rx = -1.05 - max(0, sin(d)) * 0.7; j.armL.rx = -1.05 - max(0, -sin(d)) * 0.7; j.armR.rz = 0.25; j.armL.rz = -0.25; j.armR.rx -= 1.5 * up + 1.6 * q; j.armL.rx -= 1.5 * up + 1.6 * q; j.body.rx += -0.2 * up + 0.4 * hit; j.head.rx += abs(sin(d)) * 0.12; j.hips.z = 0.2 * hit; j.hips.y += q * 0.15; },
  },
  slagheart: {
    tall: 2.45, wide: 1.35,
    build(m, c) {
      const R = '#3d2a35', RL = '#594052', L = '*#ff8a1f', Y = '*#ffd44a'; m.bone('hips', 'root', [0, 0.58, 0]).bone('body', 'hips', [0, 0, 0]).bone('core', 'body', [0, 0.74, 0.44]).bone('head', 'body', [0, 1.26, 0.14]).bone('armR', 'body', [-0.78, 1.0, 0]).bone('armL', 'body', [0.78, 1.0, 0]).bone('legR', 'root', [-0.32, 0.58, 0]).bone('legL', 'root', [0.32, 0.58, 0]);
      for (const k of ['legR', 'legL']) m.cyl(k, L, 0.15, 0.17, 0.3, [0, -0.15, 0]).rock(k, R, 0.32, [0, -0.38, 0.05], [1, 0.66, 1.15]);
      m.ball('body', L, 0.6, [0, 0.66, 0], [1.06, 1, 0.8]).rock('body', R, 0.42, [-0.42, 1.0, 0], [1.05, 0.85, 1.15]).rock('body', R, 0.42, [0.42, 1.0, 0], [1.05, 0.85, 1.15], [0, 1, 0]).rock('body', RL, 0.36, [-0.44, 0.46, 0.14], [0.9, 1.1, 1]).rock('body', RL, 0.36, [0.44, 0.46, 0.14], [0.9, 1.1, 1], [0, 1, 0]).rock('body', R, 0.6, [0, 0.72, -0.3], [1.1, 1, 0.6]).rock('body', R, 0.34, [0, 0.18, 0.06], [1.3, 0.7, 1.1]).ring('core', c.base, 0.27, 0.075, [0, 0, 0.04]).ball('core', Y, 0.22, [0, 0, 0], [1, 1, 0.7]).ball('core', '*#ffffff', 0.1, [0, 0, 0.12]);
      m.both((s) => m.cyl('body', IRON, 0.13, 0.16, 0.42, [s * 0.36, 1.42, -0.3], [-0.25, 0, -s * 0.15]).cyl('body', L, 0.1, 0.1, 0.04, [s * 0.39, 1.63, -0.36], [-0.25, 0, 0]).ring('body', c.base, 0.15, 0.04, [s * 0.37, 1.5, -0.33], [PI / 2 - 0.25, 0, 0]));
      m.rock('head', R, 0.32, [0, 0.14, 0.04], [1.05, 0.92, 1]).both((s) => m.ball('head', Y, 0.07, [s * 0.13, 0.17, 0.3], [1.3, 0.75, 0.6], [0, 0, s * 0.35]).cyl('head', c.base, 0, 0.09, 0.34, [s * 0.26, 0.38, -0.02], [0, 0, -s * 0.5])).box('head', L, [0.28, 0.07, 0.1], [0, -0.01, 0.29], [0, 0, 0], 0.02);
      for (const k of ['armR', 'armL']) m.cyl(k, L, 0.13, 0.13, 0.5, [0, -0.3, 0]).rock(k, RL, 0.24, [0, -0.12, 0]).rock(k, R, 0.36, [0, -0.78, 0.06], [1, 1, 1.05]).ring(k, c.base, 0.22, 0.06, [0, -0.52, 0.02], [PI / 2, 0, 0]).ball(k, L, 0.13, [0, -0.85, 0.34], [1.3, 0.6, 0.6]);
    },
    pose(j, a) { const s = sin(a.step), w = a.walk, k = swing(a), up = max(0, -k), hit = max(0, k), b = sin(a.t * 2); j.legR.rx = -s * 0.55 * w; j.legL.rx = s * 0.55 * w; j.hips.y = abs(cos(a.step)) * 0.07 * w; j.body.rz = s * 0.1 * w; j.body.rx = 0.08 * w - 0.25 * up + 0.4 * hit; const g = 1 + max(0, sin(a.t * 3.4)) * 0.14 + a.special * 0.5; j.core.sx = j.core.sy = j.core.sz = g; j.armR.rz = -0.3; j.armL.rz = 0.3; j.armR.rx = s * 0.45 * w + (a.combo === 1 ? 0 : -2.5 * up - 1.0 * hit); j.armL.rx = -s * 0.45 * w + (a.combo === 1 ? -2.5 * up - 1.0 * hit : 0); j.body.ry = (a.combo === 1 ? -1 : 1) * (-0.4 * up + 0.5 * hit); j.head.rx = b * 0.03; if (a.special > 0) { j.armR.rz -= a.special * 0.6; j.armL.rz += a.special * 0.6; j.body.rx -= a.special * 0.2; } if (a.guard) { j.armR.rx -= a.guard; j.armL.rx -= a.guard; } },
  },
  inkwyrm: {
    tall: 1.5, wide: 1.7,
    build(m, c) {
      m.bone('body', 'root', [0, 0.6, 0]).bone('neck', 'body', [0, 0.16, 0.5]).bone('head', 'neck', [0, 0.36, 0.34]).bone('jaw', 'head', [0, -0.08, 0.08]).bone('wR', 'body', [-0.3, 0.26, 0.12]).bone('wL', 'body', [0.3, 0.26, 0.12]).bone('t1', 'body', [0, 0, -0.55]).bone('t2', 't1', [0, 0, -0.5]);
      const B = '#4b3c86', BL = '#a99be0', D = '#332765'; m.ball('body', B, 0.42, [0, 0, 0], [0.95, 0.9, 1.5]).ball('body', BL, 0.34, [0, -0.13, 0.08], [0.9, 0.8, 1.5]).box('body', c.base, [0.5, 0.2, 0.4], [0, 0.32, -0.08], [0, 0, 0], 0.09).both((s) => m.cap('body', D, 0.1, 0.14, [s * 0.3, -0.34, -0.22], [0.5, 0, 0]).cap('body', D, 0.085, 0.1, [s * 0.28, -0.32, 0.36], [0.5, 0, 0]));
      m.cap('neck', B, 0.2, 0.36, [0, 0.16, 0.14], [0.75, 0, 0]).ball('neck', BL, 0.14, [0, 0.08, 0.26], [0.9, 1.5, 0.7], [0.75, 0, 0]).ball('head', B, 0.27, [0, 0.05, 0.06], [1, 0.9, 1.1]).box('head', B, [0.34, 0.2, 0.36], [0, 0.02, 0.36], [0.08, 0, 0], 0.09).box('jaw', BL, [0.29, 0.1, 0.38], [0, -0.03, 0.24], [0.15, 0, 0], 0.04).box('jaw', '*#ff9a3a', [0.18, 0.03, 0.22], [0, 0.03, 0.24], [0.15, 0, 0], 0.01);
      m.both((s) => m.ball('head', '*#ffe65a', 0.075, [s * 0.17, 0.12, 0.25], [0.7, 0.9, 1]).ball('head', '#1d1226', 0.035, [s * 0.205, 0.12, 0.29]).box('head', D, [0.12, 0.05, 0.22], [s * 0.16, 0.21, 0.25], [0.2, 0, s * 0.35], 0.02).cyl('head', BONE, 0, 0.075, 0.42, [s * 0.17, 0.3, -0.18], [-0.9, 0, -s * 0.2]).ball('head', D, 0.03, [s * 0.09, 0.09, 0.54]).cyl('head', '#ffffff', 0, 0.025, 0.09, [s * 0.1, -0.1, 0.48], [PI, 0, 0]));
      for (const [b, y, z, r] of [['neck', 0.42, 0.08, 0.09], ['neck', 0.22, -0.08, 0.1], ['body', 0.44, 0.24, 0.12], ['body', 0.42, -0.34, 0.12], ['t1', 0.24, -0.16, 0.1], ['t2', 0.17, -0.1, 0.08]] as const) m.cyl(b, c.base, 0, r, r * 2.4, [0, y, z], [-0.5, 0, 0]);
      m.cyl('t1', B, 0.31, 0.19, 0.62, [0, 0, -0.18], [PI / 2, 0, 0]).cyl('t2', B, 0.19, 0.06, 0.66, [0, 0, -0.26], [PI / 2, 0, 0]).plate('t2', c.base, [[0, 0.02], [0.2, -0.16], [0, -0.42], [-0.2, -0.16]], 0.05, [0, 0, -0.5], [PI / 2, 0, 0]);
      m.both((s) => { const k = s > 0 ? 'wL' : 'wR'; m.plate(k, c.base, [[0, 0.12], [s * 0.5, 0.34], [s * 1.12, 0.22], [s * 0.98, -0.12], [s * 0.76, -0.4], [s * 0.6, -0.22], [s * 0.4, -0.5], [s * 0.24, -0.26], [0, -0.42]], 0.04, [0, 0, 0], [PI / 2, 0, 0]).tube(k, D, [[0, 0.03, 0.12], [s * 0.5, 0.05, 0.36], [s * 1.14, 0.03, 0.23]], 0.05).tube(k, D, [[s * 0.5, 0.05, 0.35], [s * 0.7, 0.04, 0], [s * 0.76, 0.03, -0.4]], 0.03).tube(k, D, [[s * 0.35, 0.05, 0.26], [s * 0.4, 0.04, -0.1], [s * 0.4, 0.03, -0.48]], 0.03); });
    },
    pose(j, a) { const f = sin(a.t * 6.5), k = swing(a), up = max(0, -k), hit = max(0, k); j.wR.rz = -f * 0.6 + 0.1; j.wL.rz = f * 0.6 - 0.1; j.body.y = -f * 0.08 + sin(a.t * 1.7) * 0.05; j.body.rx = -0.1 + 0.18 * a.walk; j.neck.rx = -0.35 * up + 0.45 * hit + sin(a.t * 1.7) * 0.06; j.head.rx = 0.25 - 0.3 * up + 0.05 * hit; j.jaw.rx = 0.05 + 0.75 * hit + 0.2 * up; j.t1.ry = sin(a.t * 2.3) * 0.25; j.t2.ry = sin(a.t * 2.3 - 0.9) * 0.4; j.body.z = -0.15 * hit; if (a.death > 0) { j.wR.rz = -1; j.wL.rz = 1; j.root.rz = a.death * 1.4; } },
  },
  inkMortar: {
    tall: 1.55, wide: 1.2,
    build(m, c) {
      m.bone('gun', 'root', [0, 0.55, 0]).bone('barrel', 'gun', [0, 0.18, 0]).cyl('root', STONE_D, 0.86, 0.96, 0.2, [0, 0.1, 0]).cyl('root', STONE, 0.7, 0.8, 0.22, [0, 0.29, 0]); for (let i = 0; i < 7; i++) { const q = (i * PI * 2) / 7; m.box('root', i & 1 ? STONE_L : STONE, [0.34, 0.24, 0.2], [sin(q) * 0.82, 0.24, cos(q) * 0.82], [0, q, 0], 0.06); }
      m.cyl('gun', WOOD, 0.52, 0.56, 0.16, [0, -0.08, 0]).ring('gun', c.base, 0.54, 0.05, [0, -0.02, 0], [PI / 2, 0, 0]).both((s) => m.box('gun', WOOD, [0.14, 0.42, 0.5], [s * 0.44, 0.16, 0], [0, 0, 0], 0.06).cyl('gun', GOLD, 0.11, 0.11, 0.09, [s * 0.53, 0.22, 0], [0, 0, PI / 2]));
      m.lathe('barrel', IRON, [[0, -0.36], [0.24, -0.33], [0.36, -0.12], [0.37, 0.25], [0.33, 0.62], [0.42, 0.68], [0.43, 0.8], [0.31, 0.82], [0.28, 0.5]]).ring('barrel', c.base, 0.375, 0.05, [0, 0.12, 0], [PI / 2, 0, 0]).ring('barrel', GOLD, 0.36, 0.035, [0, 0.42, 0], [PI / 2, 0, 0]).cyl('barrel', '#140b1e', 0.29, 0.29, 0.03, [0, 0.74, 0]).ball('barrel', c.base, 0.23, [0, 0.72, 0], [1, 0.4, 1]); m.ball('root', c.base, 0.2, [0.62, 0.5, 0.42]).ball('root', c.dark, 0.18, [0.8, 0.46, 0.18]).ball('root', c.light, 0.05, [0.57, 0.6, 0.56]);
    },
    pose(j, a) { const k = swing(a), up = max(0, -k), hit = max(0, k); j.gun.ry = a.turn; j.barrel.rx = 0.62 + 0.12 * up; j.barrel.sy = 1 - 0.12 * up - 0.22 * hit; j.barrel.sx = j.barrel.sz = 1 + 0.1 * up + 0.12 * hit; j.barrel.y = -0.12 * hit; j.gun.sy = 1 - 0.12 * hit; },
  },
  bubblePit: {
    tall: 1.35, wide: 1.25,
    build(m, c) {
      m.bone('goo', 'root', [0, 0.66, 0]).bone('b1', 'goo', [-0.24, 0.05, 0.14]).bone('b2', 'goo', [0.26, 0.05, -0.1]).bone('b3', 'goo', [0.05, 0.05, 0.36]).lathe('root', IRON, [[0.4, 0.06], [0.72, 0.16], [0.92, 0.42], [0.86, 0.66], [0.8, 0.72], [0.92, 0.76], [0.92, 0.84], [0.74, 0.84], [0.7, 0.6]]).ring('root', c.base, 0.9, 0.05, [0, 0.45, 0], [PI / 2, 0, 0]); for (let i = 0; i < 3; i++) { const q = (i * PI * 2) / 3 + 0.5; m.cap('root', IRON, 0.1, 0.12, [sin(q) * 0.6, 0.12, cos(q) * 0.6], [cos(q) * -0.4, 0, sin(q) * 0.4]); } for (let i = 0; i < 6; i++) { const q = (i * PI) / 3; m.rock('root', i & 1 ? STONE : STONE_D, 0.2, [sin(q) * 0.92, 0.1, cos(q) * 0.92], [1.1, 0.8, 1], [i, i, 0]); }
      m.both((s) => m.ring('root', GOLD, 0.15, 0.04, [s * 0.98, 0.56, 0], [0, 0, 0]).ball('root', '*#ffe08a', 0.09, [s * 0.25, 0.5, 0.86], [1.2, 0.9, 0.5])).box('root', '#1d1226', [0.4, 0.09, 0.08], [0, 0.31, 0.86], [0.3, 0, 0], 0.03);
      m.cyl('goo', c.base, 0.74, 0.74, 0.06).ball('goo', c.light, 0.1, [0.4, 0.03, 0.28], [1, 0.3, 1]).ball('b1', c.base, 0.24).ball('b1', c.light, 0.06, [-0.08, 0.13, 0.14]).ball('b2', c.base, 0.19).ball('b2', c.light, 0.05, [-0.06, 0.1, 0.11]).ball('b3', c.dark, 0.14);
    },
    pose(j, a) { for (const [k, o, s] of [['b1', 0, 1.6], ['b2', 2.1, 2.1], ['b3', 4, 2.6]] as const) { const q = ((a.t * s * 0.45 + o) % 1 + 1) % 1, g = q < 0.85 ? easeOut(q / 0.85) : max(0.01, 1 - (q - 0.85) / 0.15); j[k].sx = j[k].sz = g; j[k].sy = g * (1 + a.special * 0.8); j[k].y = q * 0.1; } j.goo.sy = 1 + a.special; j.goo.y = a.special * 0.12; j.goo.ry = sin(a.t) * 0.3; },
  },
  chillTotem: {
    tall: 1.95, wide: 0.95,
    build(m, c) {
      const I = '#8fd8f5', IL = '#d9f6ff', ID = '#5a9ccc'; m.bone('mid', 'root', [0, 0.2, 0]).bone('top', 'mid', [0, 0.86, 0]).bone('orb', 'top', [0, 0.86, 0]).cyl('root', STONE_D, 0.62, 0.72, 0.2, [0, 0.1, 0]); for (let i = 0; i < 6; i++) { const q = (i * PI) / 3 + 0.3; m.gem('root', i & 1 ? I : IL, 0.13, 0.5 + (i % 3) * 0.12, [sin(q) * 0.55, 0.3, cos(q) * 0.55], [cos(q) * 0.45, 0, -sin(q) * 0.45]); }
      m.box('mid', ID, [0.78, 0.82, 0.74], [0, 0.42, 0], [0, 0, 0], 0.12).box('mid', c.base, [0.86, 0.14, 0.82], [0, 0.84, 0], [0, 0, 0], 0.06).both((s) => m.ball('mid', '*#ffffff', 0.09, [s * 0.18, 0.52, 0.36], [1.2, 0.8, 0.5], [0, 0, -s * 0.3]).box('mid', IL, [0.3, 0.1, 0.12], [s * 0.19, 0.66, 0.38], [0, 0, s * 0.25], 0.04)).box('mid', '#24466a', [0.42, 0.14, 0.08], [0, 0.26, 0.36], [0, 0, 0], 0.03).both((s) => m.cyl('mid', '#ffffff', 0, 0.04, 0.12, [s * 0.12, 0.25, 0.41], [PI, 0, 0]));
      m.box('top', I, [0.62, 0.56, 0.6], [0, 0.32, 0], [0, 0, 0], 0.12).both((s) => m.ball('top', '#1d2f52', 0.075, [s * 0.14, 0.38, 0.29], [1, 1.2, 0.5]).ball('top', '*#c9f4ff', 0.03, [s * 0.14, 0.4, 0.33]).plate('top', c.base, [[0, 0], [s * 0.34, 0.26], [s * 0.42, 0.02], [s * 0.3, -0.16]], 0.08, [s * 0.3, 0.3, 0])).ball('top', '#1d2f52', 0.07, [0, 0.2, 0.3], [1.3, 0.8, 0.4]).ring('orb', c.light, 0.22, 0.03, [0, 0.05, 0], [1.2, 0, 0]).gem('orb', '*#b9f0ff', 0.15, 0.44, [0, 0.12, 0]);
    },
    pose(j, a) { j.orb.y = sin(a.t * 2.4) * 0.05; j.orb.ry = a.t * 1.6; j.top.ry = sin(a.t * 0.8) * 0.16; j.mid.sy = 1 + sin(a.t * 2) * 0.008; },
  },
  thornwall: {
    tall: 1.45, wide: 1.3,
    build(m, c) {
      m.bone('b', 'root', [0, 0, 0]); const V = '#4e7a3d', VD = '#365a32'; for (const [x, h, q] of [[-0.62, 0.9, 0.12], [-0.21, 1.2, 0.03], [0.21, 1.15, -0.04], [0.62, 0.88, -0.12]]) m.cyl('b', WOOD, 0.17, 0.2, h, [x, h / 2, 0], [0, 0, q]).cyl('b', '#c98f58', 0, 0.17, 0.24, [x - q * h * 0.5, h + 0.1, 0], [0, 0, q]);
      m.box('b', IRON, [1.55, 0.13, 0.42], [0, 0.36, 0], [0, 0, 0], 0.04).box('b', IRON, [1.55, 0.13, 0.42], [0, 0.78, 0], [0, 0, 0], 0.04).tube('b', V, [[-0.85, 0.05, 0.25], [-0.4, 0.55, 0.3], [0.1, 0.3, 0.32], [0.5, 0.85, 0.28], [0.85, 0.5, 0.2]], 0.075).tube('b', VD, [[0.85, 0.05, 0.22], [0.35, 0.45, 0.3], [-0.2, 0.92, 0.28], [-0.8, 0.7, 0.2]], 0.07).tube('b', V, [[-0.8, 0.1, -0.25], [0, 0.7, -0.3], [0.8, 0.2, -0.25]], 0.07);
      for (const [x, y, q, z] of [[-0.55, 0.45, 0.6, 0.36], [-0.1, 0.42, -0.3, 0.4], [0.28, 0.6, 0.5, 0.38], [0.62, 0.8, -0.6, 0.34], [-0.42, 0.88, 0.2, 0.36], [0.05, 0.75, -0.2, 0.38], [0.6, 0.25, -0.5, 0.32]]) m.cyl('b', BONE, 0, 0.055, 0.3, [x, y, z], [1.2, 0, q]); m.box('b', c.base, [0.5, 0.56, 0.1], [0, 0.62, 0.36], [0, 0, 0], 0.09).box('b', c.light, [0.34, 0.12, 0.05], [0, 0.66, 0.42], [0, 0, 0.6], 0.04).box('b', c.light, [0.34, 0.12, 0.05], [0, 0.66, 0.42], [0, 0, -0.6], 0.04);
    },
    pose(j, a) { j.b.rx = -0.16 * a.hit; j.b.sx = 1 + 0.06 * a.hit; j.b.rz = sin(a.t * 26) * 0.03 * a.hit; },
  },
  sinker: {
    tall: 1.9, wide: 1.1,
    build(m, c) { m.bone('b', 'root', [0, 0.9, 0]).cyl('b', IRON, 0.5, 0.34, 0.5, [0, 0.12, 0]).lathe('b', STEEL, [[0, -0.86], [0.12, -0.6], [0.36, -0.14], [0.34, -0.1]]).cyl('b', IRON, 0.36, 0.5, 0.18, [0, 0.46, 0]).ring('b', c.base, 0.49, 0.07, [0, 0.24, 0], [PI / 2, 0, 0]).ring('b', GOLD, 0.2, 0.06, [0, 0.72, 0]).cyl('b', c.base, 0.12, 0.2, 0.12, [0, 0.57, 0]); for (let i = 0; i < 3; i++) m.ring('b', c.dark, 0.13 + i * 0.075, 0.035, [0, -0.62 + i * 0.17, 0], [PI / 2 + 0.25, 0, 0]); m.eyes('b', 0.12, 0.42, 0.15, 0.09, 0.45, '#1d1226'); for (let i = 0; i < 4; i++) { const q = (i * PI) / 2 + 0.78; m.box('b', c.base, [0.07, 0.34, 0.3], [sin(q) * 0.52, 0.42, cos(q) * 0.52], [0, q, 0], 0.03); } },
    pose(j, a) { j.b.ry = sin(a.t * 1.4) * 0.5; j.b.y = sin(a.t * 2.6) * 0.06; },
  },
  rumble: {
    tall: 1.75, wide: 1.2,
    build(m, c) { m.bone('b', 'root', [0, 0, 0]).bone('fist', 'root', [0, 0.72, 0]); for (let i = 0; i < 9; i++) { const q = (i * PI * 2) / 9; m.rock('b', i % 3 ? STONE : STONE_D, 0.2 + (i % 3) * 0.05, [sin(q) * 0.66, 0.12, cos(q) * 0.66], [1.1, 0.9 + (i % 2) * 0.6, 1], [i, i * 2, 0]); } m.cyl('b', c.base, 0.6, 0.66, 0.1, [0, 0.05, 0]).cyl('fist', STONE_D, 0.24, 0.3, 0.6, [0, -0.35, 0]).ring('fist', c.base, 0.29, 0.07, [0, -0.2, 0], [PI / 2, 0, 0]).box('fist', STONE, [0.76, 0.62, 0.62], [0, 0.26, 0], [0, 0, 0], 0.14); for (let i = 0; i < 4; i++) m.box('fist', i & 1 ? STONE_L : STONE, [0.19, 0.36, 0.24], [-0.285 + i * 0.19, 0.36, 0.3], [0, 0, 0], 0.07); m.box('fist', STONE_L, [0.24, 0.2, 0.46], [0.36, 0.1, 0.26], [0, -0.6, 0], 0.08).box('fist', '*' + c.light, [0.05, 0.3, 0.04], [-0.1, 0.16, 0.33], [0, 0, 0.5], 0.01).box('fist', '*' + c.light, [0.05, 0.22, 0.04], [0.04, 0.0, 0.33], [0, 0, -0.5], 0.01); },
    pose(j, a) { const q = (a.t * 0.8) % 1, h = q < 0.6 ? easeOut(q / 0.6) : 1 - easeIn((q - 0.6) / 0.4); j.fist.y = h * 0.28; const s = q < 0.12 ? (0.12 - q) * 1.4 : 0; j.fist.sy = 1 - s; j.b.sy = 1 + s * 2; },
  },
  whirlpool: {
    tall: 1.5, wide: 1.2,
    build(m, c) { m.bone('b', 'root', [0, 0.05, 0]).bone('s1', 'b', [0, 0.12, 0]).bone('s2', 'b', [0, 0.45, 0]).bone('s3', 'b', [0, 0.8, 0]); const arm3 = (b: string, R: number, r: number, col: string) => { for (let i = 0; i < 3; i++) m.ring(b, i ? col : c.light, R, r, [0, 0, 0], [PI / 2, 0, (i * PI * 2) / 3], 1.75); }; m.cyl('b', c.deep, 0.16, 0.1, 0.9, [0, 0.45, 0]); arm3('s1', 0.36, 0.13, c.base); arm3('s2', 0.56, 0.15, c.base); arm3('s3', 0.78, 0.16, c.base); m.ball('s3', '#ffffff', 0.09, [0.76, 0.12, 0]).ball('s3', '#ffffff', 0.07, [-0.6, 0.12, 0.45]).ball('s2', '#ffffff', 0.06, [0, 0.12, -0.56]).ball('b', '*#ffffff', 0.1, [0, 1.0, 0]).ball('s3', c.light, 0.1, [-0.2, 0.4, 0.3]).ball('s3', c.base, 0.08, [0.3, 0.55, -0.1]); },
    pose(j, a) { j.s1.ry = a.t * 5; j.s2.ry = a.t * 3.6; j.s3.ry = a.t * 2.4; j.b.rx = 0.18 + sin(a.t) * 0.05; j.b.rz = cos(a.t) * 0.06; },
  },
  sparkJar: {
    tall: 1.7, wide: 0.95,
    build(m, c) { m.bone('b', 'root', [0, 0.04, 0]).bone('bolt', 'b', [0, 0.55, 0.1]).cyl('b', IRON, 0.5, 0.54, 0.18, [0, 0.09, 0]).lathe('b', '#8f7fd8', [[0.44, 0.18], [0.5, 0.3], [0.5, 0.86], [0.36, 1.02], [0.3, 1.04]]).cyl('b', GOLD, 0.33, 0.33, 0.14, [0, 1.09, 0]).cyl('b', WOOD, 0.24, 0.28, 0.2, [0, 1.24, 0]).ring('b', c.base, 0.505, 0.055, [0, 0.3, 0], [PI / 2, 0, 0]).ring('b', c.base, 0.505, 0.055, [0, 0.86, 0], [PI / 2, 0, 0]).both((s) => m.cyl('b', IRON, 0.03, 0.03, 0.34, [s * 0.16, 1.42, 0], [0, 0, -s * 0.35]).ball('b', '*#fff7b0', 0.085, [s * 0.23, 1.6, 0])); m.plate('bolt', '*#ffe94a', [[0.06, 0.34], [-0.2, -0.02], [-0.03, 0.0], [-0.1, -0.34], [0.2, 0.08], [0.03, 0.05]], 0.1, [0, 0, 0.42]).ball('b', '#c9bcff', 0.08, [-0.28, 0.78, 0.38], [0.8, 1.6, 0.5]); },
    pose(j, a) { const z = sin(a.t * 19) * sin(a.t * 5); j.bolt.sx = j.bolt.sy = 1 + z * 0.12; j.bolt.rz = z * 0.08; j.b.rz = z * 0.025; },
  },
  warPaint: {
    tall: 1.5, wide: 1.15,
    build(m, c) { m.bone('b', 'root', [0, 0.02, 0]).bone('fl', 'b', [0, 0.72, 0]).lathe('b', '#b5633c', [[0, 0], [0.42, 0], [0.62, 0.24], [0.62, 0.5], [0.48, 0.68], [0.56, 0.76], [0.56, 0.84], [0.44, 0.84]]).cyl('b', c.base, 0.47, 0.47, 0.06, [0, 0.76, 0]).ring('b', CREAM, 0.63, 0.04, [0, 0.36, 0], [PI / 2, 0, 0]); for (let i = 0; i < 8; i++) { const q = (i * PI) / 4; m.box('b', c.base, [0.2, 0.09, 0.05], [sin(q) * 0.615, 0.5, cos(q) * 0.615], [0, q, i & 1 ? 0.6 : -0.6], 0.02); } m.cyl('b', WOOD, 0.045, 0.045, 0.8, [0.22, 1.02, 0], [0, 0, -0.42]).box('b', c.base, [0.2, 0.28, 0.12], [0.42, 1.42, 0], [0, 0, -0.42], 0.05); m.cyl('fl', '*' + c.base, 0, 0.26, 0.7, [-0.1, 0.36, 0]).cyl('fl', '*' + c.light, 0, 0.15, 0.46, [-0.1, 0.28, 0.1]).cyl('fl', '*' + c.base, 0, 0.13, 0.4, [-0.3, 0.24, 0], [0, 0, 0.35]).cyl('fl', '*' + c.base, 0, 0.12, 0.36, [0.1, 0.22, 0.06], [0, 0, -0.3]); },
    pose(j, a) { j.fl.sy = 1 + sin(a.t * 11) * 0.12; j.fl.sx = 1 + sin(a.t * 9 + 1) * 0.07; j.fl.rz = sin(a.t * 4) * 0.08; },
  },
  stickyJam: {
    tall: 1.45, wide: 1.0,
    build(m, c) { m.bone('b', 'root', [0, 0.02, 0]).bone('drip', 'b', [0, 0.9, 0]); const J = '#d62a6e', JL = '#ff6fa5'; m.lathe('b', J, [[0, 0], [0.4, 0], [0.52, 0.12], [0.54, 0.62], [0.42, 0.8], [0.36, 0.86]]).ball('b', JL, 0.09, [-0.28, 0.58, 0.4], [0.8, 1.8, 0.5]).ring('b', STEEL, 0.4, 0.05, [0, 0.88, 0], [PI / 2, 0, 0]).lathe('b', '#fff6ec', [[0.56, 0.84], [0.5, 0.98], [0.4, 1.02], [0, 1.08]]); for (let i = 0; i < 8; i++) { const q = (i * PI) / 4; m.box('b', '#d8343c', [0.13, 0.05, 0.13], [sin(q) * 0.34, 1.03, cos(q) * 0.34], [0, q, 0], 0.02).ball('b', '#d8343c', 0.07, [sin(q) * 0.54, 0.86, cos(q) * 0.54], [1, 0.8, 1]); } m.ring('b', c.base, 0.43, 0.06, [0, 0.95, 0], [PI / 2, 0, 0]).ball('b', c.base, 0.1, [0.1, 0.95, 0.44], [1.5, 0.8, 0.6]).ball('b', c.base, 0.1, [-0.1, 0.95, 0.44], [1.5, 0.8, 0.6]).box('b', CREAM, [0.46, 0.3, 0.05], [0, 0.36, 0.52], [0, 0, 0], 0.04).ball('b', J, 0.09, [0, 0.36, 0.55], [1, 1, 0.4]); for (const [x, y, z] of [[0.4, 0.05, 0.42], [-0.45, 0.04, 0.3], [0.05, 0.05, 0.62]]) m.ball('b', J, 0.17, [x, y, z], [1.4, 0.5, 1.2]); m.cap('drip', J, 0.06, 0.3, [0.4, -0.2, 0.28]).cap('drip', J, 0.05, 0.2, [-0.36, -0.14, 0.34]); },
    pose(j, a) { j.b.rz = sin(a.t * 5) * 0.06; j.b.sy = 1 + sin(a.t * 7) * 0.03; j.drip.sy = 1 + sin(a.t * 4) * 0.25; },
  },
  tinkerToad: {
    tall: 1.55, wide: 1.25,
    build(m, c) {
      const G = '#7fa04a', GL = '#c9d68a', GD = '#58763a'; human(m, { hip: 0.36, up: 0.42, head: 0.5, side: 0.4, leg: GD, foot: G, legR: 0.13, stance: 0.22 });
      m.ball('body', G, 0.44, [0, 0.24, 0], [1.05, 0.95, 0.9]).ball('body', GL, 0.34, [0, 0.2, 0.14], [1, 0.95, 0.8]).box('body', LEATHER, [0.5, 0.52, 0.07], [0, 0.12, 0.38], [-0.08, 0, 0], 0.05).ring('body', LEATHER, 0.43, 0.05, [0, 0.12, 0], [PI / 2, 0, 0], PI * 2, [1.02, 0.9, 1]).box('body', c.base, [0.2, 0.16, 0.05], [0, 0.22, 0.43], [0, 0, 0], 0.03).cyl('body', STEEL, 0.03, 0.03, 0.24, [0.17, 0.12, 0.44]).box('body', c.base, [0.12, 0.6, 0.06], [0.24, 0.36, 0.3], [-0.2, 0, 0.12], 0.03);
      arm(m, 'armR', G, GL, 0.1, 0.36); arm(m, 'armL', G, GL, 0.1, 0.36);
      m.ball('head', G, 0.34, [0, 0.14, 0.04], [1.2, 0.8, 1]).ball('head', GL, 0.29, [0, 0.02, 0.12], [1.2, 0.55, 0.95]).box('head', '#3b4a22', [0.46, 0.03, 0.05], [0, 0.09, 0.39], [0, 0, 0], 0.01).both((s) => m.ball('head', G, 0.14, [s * 0.2, 0.36, 0.08]).cyl('head', GOLD, 0.14, 0.14, 0.12, [s * 0.2, 0.38, 0.17], [PI / 2, 0, 0]).ball('head', '*#a9ecff', 0.105, [s * 0.2, 0.38, 0.22], [1, 1, 0.4]).ball('head', GD, 0.05, [s * 0.34, 0.2, 0.18])).cap('head', LEATHER, 0.045, 0.5, [0, 0.36, -0.12], [0, 0, PI / 2]);
      m.bone('wr', 'armR', [0, -0.38, 0.04]).cyl('wr', STEEL, 0.055, 0.055, 0.8, [0, 0, 0.32], [PI / 2, 0, 0]).both((s) => m.box('wr', STEEL, [0.1, 0.1, 0.26], [s * 0.13, 0, 0.86], [0, s * 0.25, 0], 0.03)).box('wr', STEEL, [0.34, 0.11, 0.12], [0, 0, 0.71], [0, 0, 0], 0.03).cyl('wr', c.base, 0.075, 0.075, 0.24, [0, 0, 0.04], [PI / 2, 0, 0]);
      m.cyl('body', WOOD, 0.04, 0.04, 0.7, [0.1, 0.4, -0.42], [0, 0, 0.6]).box('body', IRON, [0.34, 0.18, 0.18], [-0.12, 0.72, -0.42], [0, 0, 0.6], 0.04);
    },
    pose(j, a) { walk(j, a, 1, 0.11); const k = swing(a), q = 1 - min(1, abs(k) * 1.6); j.wr.rx = -0.7 * q + max(0, k) * 0.4; chop(j, a, 1.1); if (a.special > 0) { const s = sin(a.special * PI * 4); j.armR.rx = -1.6 - 0.7 * s; j.body.rx = 0.25; } },
  },
  rustMoth: {
    tall: 1.0, wide: 1.7, detail: 0.85,
    build(m, c) {
      const W = '#c9652a', WD = '#7c3a1c', F = '#f1dfc0'; m.bone('b', 'root', [0, 0.45, 0]).bone('wR', 'b', [-0.14, 0.12, -0.06]).bone('wL', 'b', [0.14, 0.12, -0.06]);
      m.ball('b', '#8a5636', 0.2, [0, -0.2, -0.06], [0.9, 1.5, 0.9]).ring('b', c.base, 0.17, 0.05, [0, -0.2, -0.05], [PI / 2, 0, 0]).ball('b', F, 0.24, [0, 0.06, 0.02], [1.15, 0.8, 1]).ball('b', F, 0.19, [0, 0.28, 0.06]).both((s) => m.ball('b', '*' + c.base, 0.09, [s * 0.09, 0.29, 0.2], [1, 1, 0.6]).ball('b', '#15240f', 0.045, [s * 0.09, 0.29, 0.25]).tube('b', WD, [[s * 0.06, 0.44, 0.06], [s * 0.16, 0.64, 0.12], [s * 0.3, 0.72, 0.18]], 0.028).ball('b', W, 0.05, [s * 0.3, 0.72, 0.18]));
      m.both((s) => { const w = s > 0 ? 'wL' : 'wR'; m.plate(w, W, [[0, 0], [s * 0.35, 0.42], [s * 0.86, 0.5], [s * 0.8, 0.1], [s * 0.4, -0.06]], 0.035).plate(w, '#e08a3e', [[0, -0.02], [s * 0.46, -0.06], [s * 0.62, -0.32], [s * 0.36, -0.5], [s * 0.1, -0.24]], 0.035).ball(w, CREAM, 0.12, [s * 0.58, 0.28, 0.025], [1, 1, 0.2]).ball(w, WD, 0.065, [s * 0.58, 0.28, 0.045], [1, 1, 0.3]).ball(w, c.base, 0.07, [s * 0.38, -0.26, 0.03], [1, 1, 0.3]).cap(w, WD, 0.028, 0.72, [s * 0.42, 0.42, 0], [0, 0, -s * 1.15]); });
    },
    pose(j, a) { const f = sin(a.t * 17), k = swing(a); j.wL.ry = 0.35 - f * 0.65; j.wR.ry = -0.35 + f * 0.65; j.b.y = sin(a.t * 3) * 0.08 - f * 0.03; j.b.rx = 0.2 * a.walk + 0.5 * max(0, k) - 0.3 * max(0, -k); j.b.z = 0.2 * max(0, k); },
  },
  strawMan: {
    tall: 1.95, wide: 1.35,
    build(m, c) {
      const S = '#e5bd57', SD = '#b98a30', B = '#c79a63'; m.bone('b', 'root', [0, 0, 0]).bone('top', 'b', [0, 0.75, 0]).bone('head', 'top', [0, 0.62, 0]); m.cyl('b', WOOD, 0.07, 0.09, 1.2, [0, 0.6, 0]).rock('b', STONE, 0.2, [0.12, 0.06, 0.06]).rock('b', STONE_D, 0.17, [-0.14, 0.05, 0.02]).cyl('top', WOOD, 0.055, 0.055, 1.5, [0, 0.42, 0], [0, 0, PI / 2]);
      m.cyl('top', c.base, 0.26, 0.38, 0.62, [0, 0.24, 0], [0, 0, 0], [1, 1, 0.8]).box('top', c.light, [0.2, 0.2, 0.05], [0.2, 0.04, 0.3], [0, 0.3, 0.2], 0.02).cyl('top', '#fff6ec', 0.2, 0.2, 0.05, [0, 0.27, 0.29], [PI / 2 - 0.14, 0, 0]).cyl('top', '#d8343c', 0.15, 0.15, 0.06, [0, 0.27, 0.3], [PI / 2 - 0.14, 0, 0]).cyl('top', '#fff6ec', 0.09, 0.09, 0.07, [0, 0.27, 0.305], [PI / 2 - 0.14, 0, 0]).cyl('top', '#d8343c', 0.045, 0.045, 0.08, [0, 0.27, 0.31], [PI / 2 - 0.14, 0, 0]).ring('top', SD, 0.33, 0.04, [0, 0.02, 0], [PI / 2, 0, 0], PI * 2, [1, 0.82, 1]);
      m.both((s) => { m.cap('top', c.base, 0.12, 0.3, [s * 0.42, 0.42, 0], [0, 0, PI / 2]); for (let i = 0; i < 5; i++) m.cyl('top', i & 1 ? S : SD, 0.01, 0.035, 0.28, [s * 0.76, 0.42 + (i - 2) * 0.045, (i % 2) * 0.06 - 0.03], [0, 0, -s * (PI / 2 - (i - 2) * 0.3)]); }); for (let i = 0; i < 8; i++) { const q = (i * PI) / 4; m.cyl('top', i & 1 ? S : SD, 0.035, 0.01, 0.26, [sin(q) * 0.3, -0.16, cos(q) * 0.24], [cos(q) * 0.25, 0, -sin(q) * 0.25]); }
      m.ball('head', B, 0.29, [0, 0.16, 0], [1, 1.05, 0.95]).both((s) => m.cyl('head', DARK, 0.065, 0.065, 0.04, [s * 0.11, 0.2, 0.265], [PI / 2, 0, 0]).ball('head', '#ffffff', 0.02, [s * 0.09, 0.22, 0.29])).tube('head', '#4a2a1c', [[-0.15, 0.07, 0.25], [0, 0.0, 0.28], [0.17, 0.1, 0.24]], 0.02); for (const x of [-0.09, 0.0, 0.09]) m.box('head', '#4a2a1c', [0.018, 0.08, 0.02], [x, 0.02 + abs(x) * 0.4, 0.285]); m.cyl('head', c.dark, 0.45, 0.48, 0.05, [0, 0.36, 0], [0.08, 0, 0.1]).cyl('head', c.dark, 0.06, 0.26, 0.42, [0.03, 0.58, -0.02], [0.1, 0, 0.18]).ring('head', LEATHER, 0.26, 0.04, [0, 0.41, 0], [PI / 2, 0, 0]); for (let i = 0; i < 5; i++) m.cyl('head', S, 0.01, 0.03, 0.2, [(i - 2) * 0.12, 0.28, -0.2], [-0.5, 0, (i - 2) * 0.3]);
    },
    pose(j, a) { j.top.rz = sin(a.t * 1.8) * 0.07 + sin(a.t * 30) * 0.06 * a.hit; j.head.rz = sin(a.t * 2.4 + 1) * 0.12; j.head.ry = sin(a.t * 1.3) * 0.25; if (a.special > 0) { j.top.ry = sin(a.special * PI * 4) * 0.7; j.top.y = 0.1 * sin(a.special * PI); } },
  },
  snapJar: {
    tall: 0.95, wide: 1.35,
    build(m, c) {
      m.bone('b', 'root', [0, 0, 0]).bone('jR', 'b', [-0.06, 0.1, 0]).bone('jL', 'b', [0.06, 0.1, 0]); m.cyl('b', IRON, 0.66, 0.72, 0.1, [0, 0.05, 0]).lathe('b', c.base, [[0, 0.08], [0.24, 0.08], [0.36, 0.24], [0.35, 0.42], [0.25, 0.54], [0.28, 0.6]]).cyl('b', c.dark, 0.3, 0.3, 0.09, [0, 0.63, 0]).ball('b', c.light, 0.07, [-0.2, 0.4, 0.27], [0.8, 1.5, 0.6]).cyl('b', GOLD, 0.15, 0.15, 0.05, [0, 0.72, 0.02], [0.3, 0, 0]).ball('b', '#4d8a3a', 0.13, [0.62, 0.08, 0.34], [1.6, 0.3, 0.8]).ball('b', '#6fae4a', 0.12, [-0.6, 0.08, 0.36], [1.5, 0.3, 0.9]);
      m.both((s) => { const k = s > 0 ? 'jL' : 'jR'; for (let i = 0; i <= 6; i++) { const q = -PI / 2 + (i * PI) / 6, x = s * cos(q) * 0.7, z = sin(q) * 0.62; m.cyl(k, STEEL, 0, 0.075, 0.26, [x, 0.17, z]).ball(k, IRON, 0.085, [x, 0.04, z]); if (i < 6) { const q2 = q + PI / 12; m.box(k, IRON, [0.09, 0.11, 0.38], [s * cos(q2) * 0.69, 0.04, sin(q2) * 0.61], [0, s * (PI / 2 - q2) + (s > 0 ? PI / 2 : -PI / 2), 0], 0.03); } } });
    },
    pose(j, a) { const k = a.death > 0 ? min(1, a.death * 6) : 0; j.jL.rz = 0.2 + 1.25 * k + sin(a.t * 3) * 0.03; j.jR.rz = -0.2 - 1.25 * k - sin(a.t * 3) * 0.03; },
  },
  boomerangLynx: {
    tall: 1.75, wide: 1.2,
    build(m, c) {
      const F = '#b9b1ab', FL = '#f1ebe2', FD = '#6c625f'; human(m, { hip: 0.5, up: 0.44, head: 0.54, side: 0.27, leg: F, foot: FL, legR: 0.095 });
      m.lathe('body', LEATHER, [[0.34, -0.16], [0.27, 0.04], [0.26, 0.36], [0.14, 0.5], [0, 0.5]]).ring('body', '#4a2a1c', 0.28, 0.045, [0, 0.04, 0], [PI / 2, 0, 0]).box('body', GOLD, [0.12, 0.1, 0.05], [0, 0.04, 0.29], [0, 0, 0], 0.02).ring('body', c.base, 0.2, 0.08, [0, 0.47, 0], [PI / 2, 0, 0]).box('body', c.base, [0.14, 0.44, 0.05], [0.12, 0.42, -0.32], [0.5, 0, 0.2], 0.03).both((s) => m.ball('body', c.dark, 0.12, [s * 0.27, 0.42, 0], [1.1, 0.8, 1])).cap('body', F, 0.07, 0.16, [0, -0.1, -0.36], [0.9, 0, 0]).ball('body', FD, 0.085, [0, -0.02, -0.46]);
      arm(m, 'armR', F, FL, 0.08, 0.38); arm(m, 'armL', F, FL, 0.08, 0.38);
      m.ball('head', F, 0.28, [0, 0.2, 0], [1.08, 0.95, 0.98]).ball('head', FL, 0.17, [0, 0.1, 0.18], [1.3, 0.8, 0.8]).ball('head', '#d98a80', 0.045, [0, 0.16, 0.31], [1.2, 0.8, 0.8]).eyes('head', 0.27, 0.22, 0.12, 0.068, 0.2, '#4d4543').both((s) => m.cyl('head', F, 0.02, 0.13, 0.32, [s * 0.19, 0.5, -0.02], [0, 0, -s * 0.28]).cyl('head', FD, 0, 0.035, 0.18, [s * 0.255, 0.71, -0.02], [0, 0, -s * 0.28]).cyl('head', FL, 0, 0.1, 0.24, [s * 0.31, 0.04, 0.06], [0, 0, -s * 2.1]).ball('head', FD, 0.045, [s * 0.2, 0.38, 0.16], [1.6, 0.5, 0.6]));
      m.bone('bo', 'armR', [0, -0.42, 0.04]).both((s) => m.box('bo', WOOD, [0.15, 0.06, 0.52], [s * 0.17, 0, 0.18], [0, s * 0.72, 0], 0.03).box('bo', c.base, [0.155, 0.065, 0.16], [s * 0.34, 0, 0.36], [0, s * 0.72, 0], 0.03));
    },
    pose(j, a) { walk(j, a); toss(j, a); j.bo.rx = -0.4; const s = a.rel < 0.75 ? 0.01 : 1; j.bo.sx = j.bo.sy = j.bo.sz = s; },
  },
  trojanDuck: {
    tall: 2.0, wide: 1.45,
    build(m, c) {
      const Y = '#f2bb35', YD = '#c98a1f'; m.bone('b', 'root', [0, 0.42, 0]).bone('head', 'b', [0, 0.92, 0.42]).bone('lid', 'b', [0.62, 0.46, 0]).bone('wF', 'root', [0, 0.24, 0.45]).bone('wB', 'root', [0, 0.24, -0.45]);
      m.ball('b', Y, 0.66, [0, 0.42, 0], [0.98, 0.88, 1.2]).cyl('b', Y, 0, 0.3, 0.5, [0, 0.72, -0.76], [-0.9, 0, 0]).box('b', WOOD, [0.98, 0.14, 1.3], [0, 0.02, 0], [0, 0, 0], 0.05); for (const y of [0.2, 0.5, 0.78]) m.ring('b', YD, 0.655 - abs(y - 0.42) * 0.3, 0.025, [0, y, 0], [PI / 2, 0, 0], PI * 2, [0.99, 1.2, 1]);
      m.box('b', c.base, [1.32, 0.1, 0.5], [0, 0.86, -0.04], [0, 0, 0], 0.05).both((s) => m.box('b', c.base, [0.07, 0.42, 0.5], [s * 0.655, 0.68, -0.04], [0, 0, -s * 0.12], 0.03).box('b', GOLD, [0.08, 0.06, 0.52], [s * 0.68, 0.48, -0.04], [0, 0, -s * 0.12], 0.02)).box('lid', DARK, [0.05, 0.24, 0.36], [0, -0.16, 0.1], [0, 0, 0.1], 0.02).ball('lid', '#ffffff', 0.05, [0.03, -0.12, 0.17]).ball('lid', '#ffffff', 0.05, [0.03, -0.12, 0.03]);
      m.cyl('head', Y, 0.24, 0.32, 0.4, [0, -0.02, -0.06], [0.2, 0, 0]).ball('head', Y, 0.37, [0, 0.34, 0.02]).box('head', '#f07a24', [0.42, 0.1, 0.38], [0, 0.26, 0.42], [0.06, 0, 0], 0.05).box('head', '#d65f16', [0.34, 0.07, 0.3], [0, 0.17, 0.38], [0.16, 0, 0], 0.03).eyes('head', 0.42, 0.3, 0.17, 0.085, 0.5, '#8a5a10').ring('head', c.base, 0.29, 0.06, [0, 0.0, -0.03], [PI / 2 + 0.2, 0, 0]);
      for (const w of ['wF', 'wB']) m.both((s) => { m.cyl(w, WOOD, 0.25, 0.25, 0.14, [s * 0.56, 0, 0], [0, 0, PI / 2]).ring(w, IRON, 0.25, 0.035, [s * 0.56, 0, 0], [0, PI / 2, 0]).ball(w, GOLD, 0.075, [s * 0.65, 0, 0]).box(w, LEATHER, [0.16, 0.07, 0.42], [s * 0.565, 0, 0], [0, 0, 0], 0.02).box(w, LEATHER, [0.16, 0.42, 0.07], [s * 0.565, 0, 0], [0, 0, 0], 0.02); });
    },
    pose(j, a) { const k = swing(a), up = max(0, -k), hit = max(0, k); j.wF.rx = j.wB.rx = a.step * 1.4; j.b.y = abs(sin(a.step * 1.4)) * 0.04 * a.walk; j.b.rx = -0.16 * up + 0.24 * hit; j.b.z = -0.14 * up + 0.34 * hit; j.head.rx = -0.35 * up + 0.5 * hit; j.head.rz = sin(a.step * 0.7) * 0.07 * a.walk; j.head.ry = sin(a.t * 1.2) * 0.12 * (1 - a.walk); },
  },
  ballistaBeetle: {
    tall: 1.6, wide: 1.45,
    build(m, c) {
      const S = '#1f6b7a', SD = '#123f4c'; m.bone('b', 'root', [0, 0.36, 0]).bone('gun', 'b', [0, 0.78, -0.05]).bone('str', 'gun', [0, 0.12, 0.42]);
      m.ball('b', S, 0.62, [0, 0.14, -0.1], [1, 0.8, 1.15]).box('b', SD, [0.04, 0.12, 1.2], [0, 0.6, -0.12], [0, 0, 0], 0.02).both((s) => m.tube('b', c.base, [[s * 0.24, 0.55, 0.34], [s * 0.36, 0.56, -0.1], [s * 0.26, 0.42, -0.6]], 0.055)).ball('b', SD, 0.32, [0, 0.06, 0.62], [1.1, 0.8, 0.8]).eyes('b', 0.14, 0.86, 0.15, 0.08, 0.5, SD).both((s) => m.tube('b', SD, [[s * 0.12, 0.0, 0.84], [s * 0.26, 0.04, 1.06], [s * 0.1, 0.02, 1.16]], 0.045)).ring('b', LEATHER, 0.62, 0.05, [0, 0.16, -0.05], [0, 0, 0], PI, [1.02, 0.84, 1]);
      for (let i = 0; i < 6; i++) { const s = i < 3 ? -1 : 1, z = ((i % 3) - 1) * 0.42; m.bone('l' + i, 'b', [s * 0.5, 0, z]).tube('l' + i, SD, [[0, 0, 0], [s * 0.24, 0.1, 0], [s * 0.36, -0.32, 0.03]], 0.055); }
      m.box('gun', WOOD, [0.22, 0.16, 1.2], [0, 0.02, 0.1], [0, 0, 0], 0.05).box('gun', IRON, [0.28, 0.2, 0.12], [0, 0.02, 0.6], [0, 0, 0], 0.03).cyl('gun', WOOD, 0.12, 0.18, 0.22, [0, -0.14, 0]).both((s) => m.tube('gun', '#7a4a2e', [[0, 0.06, 0.62], [s * 0.36, 0.08, 0.6], [s * 0.66, 0.08, 0.34]], 0.055).ball('gun', GOLD, 0.06, [s * 0.66, 0.08, 0.34]).tube('gun', '#f3ead8', [[s * 0.66, 0.08, 0.34], [0, 0.12, -0.1]], 0.014)).cyl('str', WOOD, 0.04, 0.04, 0.9, [0, 0, 0], [PI / 2, 0, 0]).cyl('str', STEEL, 0, 0.1, 0.26, [0, 0, 0.56], [PI / 2, 0, 0]).box('str', c.base, [0.2, 0.02, 0.2], [0, 0, -0.38], [0, 0, 0], 0.01);
    },
    pose(j, a) { const k = swing(a), up = max(0, -k), hit = max(0, k); for (let i = 0; i < 6; i++) { const s = i < 3 ? -1 : 1; j['l' + i].ry = sin(a.step * 1.6 + (i % 2) * PI) * 0.4 * a.walk * s; j['l' + i].rz = s * max(0, cos(a.step * 1.6 + (i % 2) * PI)) * 0.25 * a.walk; } j.b.y = abs(sin(a.step * 1.6)) * 0.03 + sin(a.t * 2.4) * 0.012; j.gun.rx = -0.12 - 0.14 * up + 0.05 * hit; j.gun.z = -0.2 * hit; j.str.z = -0.2 * up; const s = hit > 0.15 ? 0.01 : 1; j.str.sx = j.str.sy = j.str.sz = s; },
  },
  stoneCoat: {
    tall: 1.75, wide: 1.2,
    build(m, c) { m.bone('b', 'root', [0, 0, 0]).bone('r1', 'b', [0, 0.45, 0]).bone('r2', 'b', [0, 0.95, 0]).bone('tr', 'b', [0.5, 1.45, 0.2]); m.cyl('b', STONE_L, 0.34, 0.42, 1.0, [0, 0.5, 0]).cyl('b', STONE, 0.44, 0.36, 0.2, [0, 1.08, 0]); for (let i = 0; i < 6; i++) { const q = (i * PI) / 3; m.box('b', STONE_L, [0.2, 0.18, 0.12], [sin(q) * 0.38, 1.25, cos(q) * 0.38], [0, q, 0], 0.03); } m.box('b', DARK, [0.14, 0.24, 0.05], [0, 0.66, 0.37], [0, 0, 0], 0.04).ring('b', c.base, 0.42, 0.05, [0, 0.14, 0], [PI / 2, 0, 0]); for (const [k, n, R] of [['r1', 6, 0.66], ['r2', 5, 0.62]] as const) for (let i = 0; i < n; i++) { const q = (i * PI * 2) / n; m.box(k, i & 1 ? STONE : STONE_L, [0.38, 0.24, 0.17], [sin(q) * R, (i % 2) * 0.1, cos(q) * R], [0, q, 0], 0.05).box(k, '*#ffd977', [0.3, 0.03, 0.03], [sin(q) * (R - 0.09), (i % 2) * 0.1 - 0.13, cos(q) * (R - 0.09)], [0, q, 0], 0.01); } m.cyl('tr', WOOD, 0.045, 0.045, 0.24, [0, 0.12, 0]).plate('tr', STEEL, [[-0.14, 0], [0.14, 0], [0, -0.4]], 0.04, [0, -0.04, 0]).ring('tr', c.base, 0.05, 0.02, [0, 0.03, 0], [PI / 2, 0, 0]); },
    pose(j, a) { j.r1.ry = a.t * 1.3; j.r2.ry = -a.t * 1.6; j.r1.y = sin(a.t * 3) * 0.04; j.r2.y = -sin(a.t * 3) * 0.04; j.tr.rz = 0.5 + sin(a.t * 5) * 0.3; j.tr.y = sin(a.t * 3) * 0.06; },
  },
  signalBell: {
    tall: 1.95, wide: 1.25,
    build(m, c) {
      m.bone('b', 'root', [0, 0, 0]).bone('bell', 'b', [0, 1.42, 0]).bone('cl', 'bell', [0, -0.3, 0]); for (let i = 0; i < 9; i++) { const q = (i * PI * 2) / 9; m.rock('b', i % 3 ? STONE : STONE_D, 0.19, [sin(q) * 0.66, 0.06, cos(q) * 0.6], [1.1, 0.8, 1], [i, i, 0]); } m.cyl('b', STONE, 0.66, 0.74, 0.16, [0, 0.08, 0]).both((s) => m.box('b', WOOD, [0.17, 1.6, 0.17], [s * 0.6, 0.86, 0], [0, 0, s * 0.06], 0.04).box('b', LEATHER, [0.12, 0.6, 0.12], [s * 0.6, 0.36, 0.22], [0.6, 0, 0], 0.03).box('b', IRON, [0.22, 0.1, 0.22], [s * 0.58, 1.3, 0], [0, 0, 0], 0.02).plate('b', c.base, [[0, 0], [s * 0.38, -0.12], [0, -0.28]], 0.03, [s * 0.66, 1.66, 0.04])).box('b', WOOD, [1.5, 0.18, 0.22], [0, 1.68, 0], [0, 0, 0], 0.05).cap('b', c.dark, 0.1, 1.3, [0, 1.8, 0], [0, 0, PI / 2]);
      m.lathe('bell', GOLD, [[0.46, -0.82], [0.42, -0.74], [0.32, -0.56], [0.27, -0.28], [0.2, -0.12], [0, -0.06]]).ring('bell', GOLD, 0.44, 0.05, [0, -0.78, 0], [PI / 2, 0, 0]).ring('bell', '%#c98a1f', 0.3, 0.025, [0, -0.42, 0], [PI / 2, 0, 0]).ring('bell', IRON, 0.08, 0.03, [0, 0.02, 0]).box('bell', c.base, [0.2, 0.2, 0.05], [0, -0.52, 0.32], [-0.2, 0, PI / 4], 0.03).cyl('cl', IRON, 0.03, 0.03, 0.4, [0, -0.2, 0]).ball('cl', IRON, 0.11, [0, -0.46, 0]).tube('cl', c.base, [[0, -0.5, 0], [0.04, -0.75, 0.03], [0, -0.98, 0]], 0.03);
    },
    pose(j, a) { const r = a.special > 0 ? sin(a.special * PI * 5) * a.special : 0; j.bell.rz = sin(a.t * 1.7) * 0.06 + r * 0.75; j.cl.rz = -j.bell.rz * 1.3; },
  },
  bellowsBear: {
    tall: 1.95, wide: 1.4,
    build(m, c) {
      const F = '#94603a', FL = '#d2a06c', FD = '#6e4429'; m.bone('hips', 'root', [0, 0.46, 0]).bone('body', 'hips', [0, 0, 0]).bone('head', 'body', [0, 0.8, 0.08]).bone('armR', 'body', [-0.48, 0.6, 0.04]).bone('armL', 'body', [0.48, 0.6, 0.04]).bone('legR', 'root', [-0.23, 0.44, 0]).bone('legL', 'root', [0.23, 0.44, 0]);
      for (const k of ['legR', 'legL']) m.cap(k, F, 0.17, 0.14, [0, -0.14, 0]).ball(k, FD, 0.19, [0, -0.34, 0.08], [1, 0.6, 1.35]);
      m.ball('body', F, 0.52, [0, 0.36, 0], [1.02, 1.05, 0.88]).ball('body', FL, 0.38, [0, 0.3, 0.2], [0.95, 1.05, 0.75]).ring('body', LEATHER, 0.5, 0.06, [0, 0.06, 0], [PI / 2, 0, 0], PI * 2, [1, 0.88, 1]).box('body', GOLD, [0.18, 0.15, 0.06], [0, 0.06, 0.46], [0, 0, 0], 0.03).box('body', c.base, [0.34, 0.34, 0.05], [0, -0.14, 0.42], [-0.1, 0, 0], 0.03).ring('body', c.base, 0.3, 0.1, [0, 0.74, 0.03], [PI / 2, 0, 0]).box('body', c.base, [0.16, 0.5, 0.06], [-0.24, 0.62, -0.42], [0.4, 0, -0.2], 0.03);
      m.ball('head', F, 0.33, [0, 0.2, 0]).ball('head', FL, 0.18, [0, 0.11, 0.25], [1.15, 0.85, 0.95]).ball('head', '#2a1712', 0.07, [0, 0.2, 0.42], [1.3, 0.9, 0.8]).box('head', '#4a2618', [0.14, 0.025, 0.04], [0, 0.05, 0.42], [0, 0, 0], 0.01).eyes('head', 0.3, 0.27, 0.13, 0.062, 0.3, FD).both((s) => m.ball('head', F, 0.12, [s * 0.24, 0.46, -0.02], [1, 1, 0.6]).ball('head', FL, 0.07, [s * 0.24, 0.46, 0.04], [1, 1, 0.5]));
      for (const k of ['armR', 'armL']) m.cap(k, F, 0.14, 0.24, [0, -0.19, 0]).ball(k, FD, 0.16, [0, -0.44, 0.02]);
      m.bone('bel', 'body', [0, 0.32, 0.62]).bone('pR', 'bel', [0, 0, -0.18]).bone('pL', 'bel', [0, 0, -0.18]).cyl('bel', GOLD, 0.05, 0.12, 0.34, [0, 0, 0.62], [PI / 2, 0, 0]).ball('bel', LEATHER, 0.26, [0, 0, 0.1], [0.8, 0.85, 1.4]).ring('bel', '#4a2a1c', 0.21, 0.03, [0, 0, 0.0]).ring('bel', '#4a2a1c', 0.19, 0.03, [0, 0, 0.22]); m.both((s) => m.box(s > 0 ? 'pL' : 'pR', WOOD, [0.07, 0.46, 0.66], [s * 0.2, 0, 0.26], [0, -s * 0.18, 0], 0.03).box(s > 0 ? 'pL' : 'pR', c.base, [0.08, 0.14, 0.14], [s * 0.215, 0, 0.26], [0, -s * 0.18, 0], 0.03));
    },
    pose(j, a) { walk(j, a, 0.8, 0.05); const k = swing(a), up = max(0, -k), hit = max(0, k); j.armR.rx = j.armL.rx = -1.15; j.armR.rz = 0.32 - 0.4 * up + 0.12 * hit; j.armL.rz = -0.32 + 0.4 * up - 0.12 * hit; j.pL.ry = 0.35 * up - 0.12 * hit; j.pR.ry = -0.35 * up + 0.12 * hit; j.body.rx += -0.22 * up + 0.2 * hit; j.hips.z -= 0.12 * hit; j.head.rx += -0.15 * up + 0.1 * hit; j.bel.sx = 1 + 0.35 * up - 0.3 * hit; },
  },
  shieldBadger: {
    tall: 1.65, wide: 1.4,
    build(m, c) {
      const F = '#4a4552', W = '#f6f0e6'; human(m, { hip: 0.4, up: 0.48, head: 0.58, side: 0.4, leg: IRON, foot: STEEL, legR: 0.13, stance: 0.2 });
      m.ball('body', STEEL, 0.43, [0, 0.28, 0], [1.02, 1, 0.86]).ring('body', LEATHER, 0.42, 0.05, [0, 0.04, 0], [PI / 2, 0, 0], PI * 2, [1, 0.87, 1]).box('body', GOLD, [0.15, 0.13, 0.05], [0, 0.04, 0.38], [0, 0, 0], 0.03).box('body', c.base, [0.32, 0.32, 0.05], [0, -0.14, 0.34], [-0.1, 0, 0], 0.03).box('body', c.base, [0.72, 0.86, 0.07], [0, 0.16, -0.42], [0.16, 0, 0], 0.04).both((s) => m.ball('body', STEEL, 0.2, [s * 0.4, 0.52, 0], [1.1, 0.85, 1]).ring('body', GOLD, 0.18, 0.026, [s * 0.42, 0.46, 0], [PI / 2, 0, 0]));
      arm(m, 'armR', F, IRON, 0.1, 0.36); arm(m, 'armL', F, IRON, 0.1, 0.36);
      m.ball('head', W, 0.3, [0, 0.16, 0], [1, 0.95, 1]).cyl('head', W, 0.09, 0.2, 0.26, [0, 0.09, 0.3], [PI / 2, 0, 0]).ball('head', '#1d1226', 0.07, [0, 0.12, 0.45], [1.2, 0.9, 0.8]).both((s) => m.box('head', F, [0.13, 0.1, 0.5], [s * 0.13, 0.33, 0.06], [0.45, 0, -s * 0.35], 0.05).ball('head', F, 0.12, [s * 0.15, 0.22, 0.2], [0.8, 1.1, 0.7]).ball('head', F, 0.1, [s * 0.25, 0.38, -0.06], [1, 1, 0.6]).ball('head', W, 0.05, [s * 0.26, 0.4, -0.01], [1, 1, 0.5]).ball('head', '#ffffff', 0.05, [s * 0.14, 0.23, 0.28]).ball('head', '#1d1226', 0.028, [s * 0.135, 0.23, 0.32]));
      m.bone('sh', 'armL', [0.02, -0.34, 0.16]).cyl('sh', c.base, 0.52, 0.52, 0.09, [0, 0.1, 0.12], [PI / 2, 0, 0]).ring('sh', STEEL, 0.52, 0.06, [0, 0.1, 0.13]).ball('sh', STEEL, 0.15, [0, 0.1, 0.18], [1, 1, 0.7]); for (let i = 0; i < 8; i++) { const q = (i * PI) / 4; m.ball('sh', GOLD, 0.035, [sin(q) * 0.44, 0.1 + cos(q) * 0.44, 0.18]).plate('sh', c.light, [[-0.05, 0.16], [0, 0.36], [0.05, 0.16]], 0.03, [0, 0.1, 0.175], [0, 0, q]); }
      m.bone('mace', 'armR', [0, -0.38, 0.04]).cyl('mace', WOOD, 0.045, 0.045, 0.6, [0, 0, 0.22], [PI / 2, 0, 0]).ball('mace', IRON, 0.15, [0, 0, 0.58]).ring('mace', c.base, 0.06, 0.03, [0, 0, 0.36]);
    },
    pose(j, a) { walk(j, a, 0.85, 0.05); const k = swing(a), g = min(1, a.stance + a.guard); j.armL.rx = -1.05 - 0.35 * g; j.armL.rz = -0.35 * g; j.armL.ry = -0.3 * g; j.sh.rx = 1.05 + 0.35 * g; j.mace.rx = -0.6 * (1 - min(1, abs(k) * 1.6)); const l = j.armL.rx, z = j.armL.rz; chop(j, a, 0.9); j.armL.rx = l; j.armL.rz = z; },
  },
  tower: {
    tall: 2.55, wide: 1.2,
    build(m, c) {
      m.bone('gun', 'root', [0, 1.72, 0]).bone('barrel', 'gun', [0, 0.3, 0]).bone('fill', 'root', [0, 0.86, 0]).bone('flag', 'root', [0.5, 1.55, -0.5]);
      // A wide base that runs into the ground, so it never looks like it floats.
      for (let i = 0; i < 11; i++) { const q = (i * PI * 2) / 11; m.rock('root', i % 3 ? STONE_D : STONE, 0.24 + (i % 3) * 0.05, [sin(q) * 0.92, 0.06, cos(q) * 0.92], [1.15, 0.8, 1.1], [i, i * 2, 0]); }
      m.cyl('root', STONE_D, 0.88, 1.0, 0.34, [0, 0.17, 0]).cyl('root', STONE, 0.72, 0.84, 0.5, [0, 0.58, 0]); for (let i = 0; i < 8; i++) { const q = (i * PI) / 4 + 0.2; m.box('root', i & 1 ? STONE_L : STONE_D, [0.32, 0.17, 0.1], [sin(q) * 0.79, 0.44 + (i % 2) * 0.24, cos(q) * 0.79], [0, q, 0], 0.04); }
      m.cyl('root', '#241a38', 0.62, 0.62, 0.62, [0, 1.14, 0]).cyl('fill', '*' + c.base, 0.645, 0.645, 0.56, [0, 0.28, 0]).cyl('fill', '*' + c.light, 0.65, 0.65, 0.05, [0, 0.56, 0]); for (let i = 0; i < 6; i++) { const q = (i * PI) / 3 + 0.26; m.cyl('root', GOLD, 0.05, 0.05, 0.68, [sin(q) * 0.67, 1.14, cos(q) * 0.67]); }
      m.ring('root', GOLD, 0.68, 0.06, [0, 0.84, 0], [PI / 2, 0, 0]).cyl('root', STONE, 0.86, 0.7, 0.22, [0, 1.54, 0]).cyl('root', STONE_D, 0.7, 0.7, 0.04, [0, 1.67, 0]); for (let i = 0; i < 8; i++) { const q = (i * PI) / 4; m.box('root', STONE_L, [0.32, 0.24, 0.17], [sin(q) * 0.76, 1.75, cos(q) * 0.76], [0, q, 0], 0.05); }
      m.box('root', c.base, [0.42, 0.52, 0.06], [0, 0.6, 0.83], [-0.12, 0, 0], 0.03).ball('root', c.light, 0.11, [0, 0.62, 0.86], [1, 1.2, 0.3]).box('root', GOLD, [0.5, 0.07, 0.09], [0, 0.87, 0.8], [0, 0, 0], 0.02).both((s) => m.gem('root', '*' + c.light, 0.09, 0.36, [s * 0.94, 0.28, 0.4], [0.2, 0, -s * 0.4]));
      m.cyl('gun', c.dark, 0.3, 0.42, 0.2, [0, 0.08, 0]).ball('gun', c.base, 0.36, [0, 0.26, -0.04], [1, 0.85, 1]).ring('gun', GOLD, 0.35, 0.045, [0, 0.16, 0], [PI / 2, 0, 0]).lathe('barrel', IRON, [[0, -0.12], [0.2, -0.1], [0.23, 0.2], [0.19, 0.68], [0.27, 0.74], [0.27, 0.9], [0.17, 0.92], [0.15, 0.6]], [0, 0, 0], [PI / 2, 0, 0]).ring('barrel', c.base, 0.225, 0.04, [0, 0, 0.26]).ring('barrel', GOLD, 0.21, 0.03, [0, 0, 0.5]).cyl('barrel', '#140b1e', 0.16, 0.16, 0.03, [0, 0, 0.84], [PI / 2, 0, 0]);
      m.cyl('flag', WOOD, 0.03, 0.035, 0.85, [0, 0.3, 0]).plate('flag', c.base, [[0, 0], [0.46, -0.1], [0.32, -0.2], [0.46, -0.34], [0, -0.32]], 0.03, [0, 0.72, 0]).ball('flag', GOLD, 0.06, [0, 0.74, 0]);
    },
    pose(j, a) { const k = swing(a), up = max(0, -k), hit = max(0, k); j.gun.ry = a.turn; j.barrel.z = -0.26 * hit + 0.05 * up; j.barrel.rx = 0.08 - 0.12 * hit; j.fill.sy = max(0.03, a.swell); j.flag.ry = 0.3 + sin(a.t * 2.6) * 0.3; if (a.death > 0) { j.gun.y = -a.death * 0.6; j.gun.rz = a.death * 1.2; } },
  },
  quills: {
    tall: 1.0, wide: 1.1, detail: 0.75,
    build(m, c) {
      const F = '#c98f5a', FL = '#f0cfa0'; m.bone('body', 'root', [0, 0.3, 0]).bone('armR', 'body', [-0.2, 0.12, 0.08]).bone('armL', 'body', [0.2, 0.12, 0.08]).bone('legR', 'root', [-0.11, 0.18, 0]).bone('legL', 'root', [0.11, 0.18, 0]);
      for (const k of ['legR', 'legL']) m.ball(k, FL, 0.09, [0, -0.11, 0.04], [1, 0.7, 1.5]);
      m.ball('body', F, 0.31, [0, 0.16, 0], [1, 1.02, 0.95]).ball('body', FL, 0.24, [0, 0.12, 0.13], [0.95, 1, 0.85]).ball('body', FL, 0.1, [0, 0.14, 0.32], [1, 0.85, 1.2]).ball('body', '#2a1a2e', 0.05, [0, 0.17, 0.43]).eyes('body', 0.27, 0.27, 0.1, 0.07).both((q) => m.ball('body', F, 0.08, [q * 0.22, 0.42, 0.05]));
      for (const [x, y, r] of [[0, 0.52, -0.5], [0.16, 0.44, -0.75], [-0.16, 0.44, -0.75], [0, 0.36, -1.0], [0.24, 0.28, -1.1], [-0.24, 0.28, -1.1], [0.1, 0.18, -1.45], [-0.1, 0.18, -1.45]] as const) m.cyl('body', '%#e6ecf8', 0, 0.062, 0.36, [x * 1.25, y + 0.02, -0.2 + (0.4 - y) * -0.18], [r, 0, -x * 1.6]).cyl('body', c.base, 0.064, 0.074, 0.1, [x * 1.1, y - 0.07, -0.12], [r, 0, -x * 1.6]);
      m.ring('body', c.base, 0.27, 0.05, [0, -0.02, 0], [PI / 2, 0, 0]); for (const k of ['armR', 'armL']) m.cap(k, F, 0.05, 0.1, [0, -0.08, 0]); m.bone('nib', 'armR', [0, -0.17, 0]).cyl('nib', c.base, 0.035, 0.035, 0.3, [0, 0, 0.02], [PI / 2, 0, 0]).plate('nib', '%#e6ecf8', [[0, 0.24], [0.08, 0], [-0.08, 0]], 0.03, [0, 0, 0.16], [PI / 2, 0, 0]);
    },
    pose(j, a) { const s = sin(a.step), w = a.walk, k = swing(a), up = max(0, -k), hit = max(0, k); j.legR.rx = -s * w; j.legL.rx = s * w; j.body.y = abs(cos(a.step)) * 0.07 * w + sin(a.t * 4) * 0.012; j.body.rz = s * 0.12 * w; j.body.rx = -0.25 * up + 0.4 * hit; j.body.sy = 1 + 0.08 * up - 0.06 * hit; j.armR.rx = -0.5 - 2.2 * up - 0.9 * hit; j.armL.rx = -0.3 - 0.5 * up; j.nib.z = hit * 0.1; },
  },
  grumblers: {
    tall: 1.3, wide: 1.3, detail: 0.85,
    build(m, c) {
      const B = '#7f8f5a', BL = '#a9b87a', D = '#5d6b41'; m.bone('body', 'root', [0, 0.36, 0]).bone('jaw', 'body', [0, 0.18, 0.2]).bone('armR', 'body', [-0.4, 0.42, 0]).bone('armL', 'body', [0.4, 0.42, 0]).bone('legR', 'root', [-0.19, 0.3, 0]).bone('legL', 'root', [0.19, 0.3, 0]);
      for (const k of ['legR', 'legL']) m.cap(k, D, 0.11, 0.08, [0, -0.09, 0]).ball(k, BL, 0.13, [0, -0.21, 0.06], [1, 0.6, 1.4]);
      m.ball('body', B, 0.44, [0, 0.38, -0.02], [1, 1.02, 0.86]).ball('body', BL, 0.3, [0, 0.22, 0.16], [1.05, 0.85, 0.8]).cyl('body', c.base, 0.4, 0.44, 0.2, [0, 0.06, 0], [0, 0, 0], [1, 1, 0.86]).ring('body', LEATHER, 0.41, 0.045, [0, 0.16, 0], [PI / 2, 0, 0], PI * 2, [1, 0.87, 1]).ball('body', GOLD, 0.075, [0, 0.16, 0.37]);
      m.box('jaw', BL, [0.46, 0.15, 0.22], [0, 0.1, 0.14], [0, 0, 0], 0.07).both((q) => m.cyl('jaw', '#fff6dc', 0, 0.045, 0.15, [q * 0.15, 0.22, 0.2]).cyl('body', B, 0, 0.11, 0.3, [q * 0.48, 0.62, -0.05], [0, 0, -q * 1.15])).eyes('body', 0.56, 0.32, 0.13, 0.085, -0.45, '#3d472a').ball('body', D, 0.08, [0, 0.46, 0.4], [1.3, 0.9, 0.9]);
      m.cap('body', '#2f2440', 0.05, 0.2, [0, 0.86, -0.02], [0.2, 0, 0]).ball('body', c.base, 0.075, [0, 0.8, 0]);
      for (const k of ['armR', 'armL']) m.cap(k, B, 0.095, 0.2, [0, -0.17, 0]).ball(k, BL, 0.13, [0, -0.38, 0.02]).ring(k, c.base, 0.1, 0.035, [0, -0.25, 0], [PI / 2, 0, 0]); m.bone('club', 'armR', [0, -0.38, 0.05]).cyl('club', WOOD, 0.12, 0.05, 0.7, [0, 0, 0.3], [PI / 2, 0, 0]).ring('club', IRON, 0.115, 0.03, [0, 0, 0.5]); for (let i = 0; i < 5; i++) { const q = i * 1.256; m.cyl('club', IRON, 0, 0.035, 0.12, [sin(q) * 0.15, cos(q) * 0.15, 0.56], [cos(q) * 0, 0, -q]); }
    },
    pose(j, a) { const s = sin(a.step), w = a.walk, k = swing(a); j.legR.rx = -s * 0.9 * w; j.legL.rx = s * 0.9 * w; j.body.y = abs(cos(a.step)) * 0.06 * w; j.body.rz = s * 0.14 * w; j.body.sy = 1 + sin(a.t * 3) * 0.02; j.jaw.rx = 0.12 * max(0, sin(a.t * 5)) + 0.35 * max(0, k); j.armR.rx = s * 0.5 * w; j.armL.rx = -s * 0.5 * w; j.armR.rz = -0.35; j.armL.rz = 0.35; j.club.rx = -0.5; const up = max(0, -k), hit = max(0, k); j.armR.rx += -2.6 * up - 0.7 * hit; j.body.rx = -0.22 * up + 0.4 * hit; j.club.rx += 0.4 * hit; if (a.special > 0) { j.body.y += sin(a.special * PI) * 0.2; j.armL.rx -= 2.4 * a.special; j.armR.rx -= 2.4 * a.special; } },
  },
  fizz: {
    tall: 1.45, wide: 0.95,
    build(m, c) {
      m.bone('body', 'root', [0, 0.3, 0]).bone('fuse', 'body', [0, 0.14, -0.3]).bone('armR', 'body', [-0.27, 0.36, 0]).bone('armL', 'body', [0.27, 0.36, 0]).bone('legR', 'root', [-0.12, 0.28, 0]).bone('legL', 'root', [0.12, 0.28, 0]);
      for (const k of ['legR', 'legL']) m.cap(k, DARK, 0.055, 0.12, [0, -0.1, 0]).ball(k, CREAM, 0.1, [0, -0.22, 0.05], [1, 0.7, 1.5]);
      m.cyl('body', c.base, 0.27, 0.27, 0.62, [0, 0.33, 0]).cyl('body', CREAM, 0.276, 0.276, 0.13, [0, 0.14, 0]).cyl('body', CREAM, 0.276, 0.276, 0.09, [0, 0.58, 0]).cyl('body', '#e8483f', 0, 0.35, 0.42, [0, 0.85, 0]).ring('body', GOLD, 0.29, 0.04, [0, 0.65, 0], [PI / 2, 0, 0]).ball('body', GOLD, 0.075, [0, 1.07, 0]).cyl('body', IRON, 0.2, 0.25, 0.09, [0, -0.02, 0]);
      m.eyes('body', 0.4, 0.23, 0.1, 0.088).box('body', '#541326', [0.2, 0.1, 0.05], [0, 0.23, 0.26], [0, 0, 0], 0.04).box('body', '#ffffff', [0.15, 0.035, 0.04], [0, 0.26, 0.275]); m.both((q) => m.plate('body', '#e8483f', [[0, 0.22], [q * 0.2, 0], [q * 0.2, -0.14], [0, -0.02]], 0.05, [q * 0.24, 0.08, -0.06]));
      for (const k of ['armR', 'armL']) m.cap(k, DARK, 0.045, 0.16, [0, -0.12, 0]).ball(k, CREAM, 0.085, [0, -0.26, 0]);
      m.tube('fuse', '#e6d3a8', [[0, 0, 0.05], [0, 0.02, -0.12], [0, 0.16, -0.22], [0, 0.32, -0.16]], 0.03).ball('fuse', '*#ffb52e', 0.1, [0, 0.38, -0.15]).ball('fuse', '*#fff6b0', 0.06, [0, 0.42, -0.12]); for (let i = 0; i < 4; i++) m.cyl('fuse', '*#ff7a2a', 0, 0.035, 0.2, [sin(i * 1.57) * 0.09, 0.44, -0.15 + cos(i * 1.57) * 0.09], [cos(i * 1.57) * 0.8, 0, -sin(i * 1.57) * 0.8]);
    },
    pose(j, a) { const s = sin(a.step), w = a.walk, k = swing(a), up = max(0, -k), z = sin(a.t * 23); j.legR.rx = -s * 1.2 * w; j.legL.rx = s * 1.2 * w; j.body.y = abs(cos(a.step)) * 0.1 * w + abs(sin(a.t * 5)) * 0.05 * (1 - w); j.body.rx = 0.25 * w; j.body.rz = s * 0.1 * w; j.armR.rx = j.armL.rx = -0.4 - 2.2 * max(w * 0.9, up); j.armR.rz = -0.5; j.armL.rz = 0.5; j.fuse.sx = j.fuse.sz = 1 + z * 0.1; j.body.sx = j.body.sz = 1 + 0.22 * up + 0.35 * max(0, k); j.body.sy = 1 - 0.12 * up; },
  },
  shellback: {
    tall: 1.75, wide: 1.35,
    build(m, c) {
      const G = '#6fa06a', GL = '#a3cc8f', SH = '#6b4a34'; m.bone('hips', 'root', [0, 0.4, 0]).bone('body', 'hips', [0, 0, 0]).bone('head', 'body', [0, 0.72, 0.36]).bone('armR', 'body', [-0.52, 0.56, 0.16]).bone('armL', 'body', [0.52, 0.56, 0.16]).bone('legR', 'root', [-0.26, 0.38, 0]).bone('legL', 'root', [0.26, 0.38, 0]);
      for (const k of ['legR', 'legL']) m.cap(k, G, 0.16, 0.1, [0, -0.12, 0]).ball(k, GL, 0.18, [0, -0.28, 0.08], [1, 0.6, 1.35]);
      m.ball('body', '#e8d6a0', 0.48, [0, 0.42, 0.1], [1, 1.1, 0.75]); for (const y of [0.24, 0.44, 0.64]) m.box('body', '#c9ae70', [0.62, 0.035, 0.05], [0, y, 0.455 - abs(y - 0.44) * 0.25], [0, 0, 0], 0.015);
      m.ball('body', c.base, 0.72, [0, 0.52, -0.2], [1.02, 1.05, 0.82]).ring('body', SH, 0.66, 0.1, [0, 0.5, 0.0], [0, 0, 0], PI * 2, [1.02, 1.08, 1]).ball('body', c.dark, 0.3, [0, 0.62, -0.68], [1, 1, 0.45]); for (let i = 0; i < 6; i++) { const q = (i * PI) / 3 + 0.5; m.ball('body', i & 1 ? c.light : c.dark, 0.2, [sin(q) * 0.44, 0.56 + cos(q) * 0.46, -0.55], [1, 1, 0.5]); } for (const [x, y] of [[0, 1.2], [0.42, 1.0], [-0.42, 1.0]] as const) m.cyl('body', BONE, 0, 0.1, 0.28, [x, y, -0.35], [-0.5, 0, -x * 1.5]);
      m.ball('head', G, 0.27, [0, 0.14, 0.05], [1, 0.95, 1.1]).ball('head', GL, 0.18, [0, 0.05, 0.22], [1.15, 0.75, 0.9]).eyes('head', 0.23, 0.22, 0.12, 0.075, -0.15, '#42663d').ball('head', STEEL, 0.29, [0, 0.24, -0.02], [1.02, 0.72, 1.05]).ring('head', GOLD, 0.285, 0.035, [0, 0.24, 0], [PI / 2 - 0.12, 0, 0]).cyl('head', c.base, 0, 0.07, 0.24, [0, 0.53, -0.02]);
      for (const k of ['armR', 'armL']) m.cap(k, G, 0.13, 0.16, [0, -0.16, 0]).ball(k, GL, 0.17, [0, -0.36, 0.04]).ring(k, IRON, 0.14, 0.05, [0, -0.22, 0], [PI / 2, 0, 0]);
    },
    pose(j, a) { walk(j, a, 0.7, 0.05); const k = swing(a), up = max(0, -k), hit = max(0, k), L = a.combo === 1 ? j.armL : j.armR; j.armR.rz = -0.3; j.armL.rz = 0.3; L.rx += -1.9 * up - 1.5 * hit; j.body.rx += -0.15 * up + 0.32 * hit; j.body.ry += (a.combo === 1 ? -1 : 1) * (-0.4 * up + 0.5 * hit); j.hips.z = 0.12 * hit; if (a.guard) { const g = a.guard; j.head.z -= 0.24 * g; j.head.y -= 0.16 * g; j.body.rx += 0.3 * g; j.armR.rx -= 0.9 * g; j.armL.rx -= 0.9 * g; } },
  },
  angler: {
    tall: 1.8, wide: 1.4,
    build(m, c) {
      human(m, { hip: 0.42, up: 0.46, head: 0.54, side: 0.29, leg: '#4c6a86', foot: '#33425c', legR: 0.11 });
      m.lathe('body', c.base, [[0.43, -0.24], [0.36, 0.0], [0.27, 0.42], [0.14, 0.54], [0, 0.54]]).box('body', c.dark, [0.07, 0.6, 0.05], [0, 0.14, 0.33], [-0.18, 0, 0], 0.02); for (const y of [0.02, 0.2, 0.37]) m.ball('body', GOLD, 0.04, [0.09, y, 0.385 - y * 0.28]); m.ring('body', c.light, 0.21, 0.07, [0, 0.5, 0], [PI / 2, 0, 0]).box('body', WOOD, [0.34, 0.26, 0.22], [0, 0.12, -0.38], [0, 0, 0], 0.05).both((q) => m.ball('body', '#8fd0e8', 0.09, [q * 0.08, 0.3, -0.38], [0.6, 1.5, 0.6], [0, 0, q * 0.4]));
      arm(m, 'armR', c.dark, SKIN, 0.085, 0.36); arm(m, 'armL', c.dark, SKIN, 0.085, 0.36);
      m.ball('head', SKIN, 0.26, [0, 0.2, 0.02]).ball('head', '#e59a74', 0.075, [0, 0.17, 0.29], [1.1, 1, 1]).eyes('head', 0.25, 0.2, 0.1, 0.062).ball('head', '#f4f0ea', 0.2, [0, 0.05, 0.13], [1.15, 0.9, 0.85]).both((q) => m.ball('head', '#ffffff', 0.09, [q * 0.09, 0.11, 0.27], [1.3, 0.7, 0.7], [0, 0, -q * 0.3])).lathe('head', c.base, [[0.46, 0.3], [0.3, 0.36], [0.27, 0.56], [0.12, 0.66], [0, 0.66]], [0, 0, -0.02], [-0.12, 0, 0]).cyl('head', c.dark, 0.295, 0.3, 0.07, [0, 0.41, -0.03], [-0.12, 0, 0]).cyl('head', GOLD, 0, 0.03, 0.18, [0.24, 0.5, 0.1], [0.5, 0, -0.6]);
      m.bone('rod', 'armR', [0, -0.38, 0.03]).cyl('rod', WOOD, 0.05, 0.05, 0.4, [0, -0.06, 0]).tube('rod', '#6b4326', [[0, 0, 0], [0, 0.6, 0.06], [0, 1.15, 0.26], [0, 1.45, 0.58]], 0.034).cyl('rod', IRON, 0.1, 0.1, 0.09, [0.08, 0.12, 0], [0, 0, PI / 2]).ball('rod', c.light, 0.045, [0.16, 0.12, 0.06]); m.bone('line', 'rod', [0, 1.45, 0.58]).cyl('line', '#f3f6ff', 0.012, 0.012, 0.66, [0, -0.33, 0]).ball('line', '*' + c.base, 0.085, [0, -0.62, 0]).ring('line', STEEL, 0.085, 0.025, [0.05, -0.8, 0], [0, 0, 2.6], PI * 1.35);
    },
    pose(j, a) { walk(j, a); const k = swing(a), up = max(0, -k), hit = max(0, k); j.armR.rx = -0.75 - 1.5 * up - 0.6 * hit; j.armR.rz = -0.2; j.rod.rx = 0.45 - 1.0 * up + 1.1 * hit; j.armL.rx = -0.85 - 0.8 * up; j.armL.rz = -0.35; j.line.rx = -(j.armR.rx + j.rod.rx) + sin(a.t * 3) * 0.12 - 0.9 * hit; j.line.sy = 1 - 0.7 * hit; j.body.rx += -0.22 * up + 0.32 * hit; j.head.rx += -0.1 * up; },
  },
  wildtusk: {
    tall: 2.0, wide: 1.4,
    build(m, c) {
      const F = '#8a5a48', FD = '#643d35', P = '#e09a86'; m.bone('hips', 'root', [0, 0.52, 0]).bone('body', 'hips', [0, 0, 0]).bone('head', 'body', [0, 0.72, 0.18]).bone('armR', 'body', [-0.5, 0.58, 0]).bone('armL', 'body', [0.5, 0.58, 0]).bone('legR', 'root', [-0.21, 0.5, 0]).bone('legL', 'root', [0.21, 0.5, 0]);
      for (const k of ['legR', 'legL']) m.cap(k, FD, 0.14, 0.18, [0, -0.18, 0]).cyl(k, DARK, 0.13, 0.17, 0.14, [0, -0.43, 0.02]);
      m.ball('body', F, 0.46, [0, 0.46, 0], [1.12, 0.95, 0.85]).ball('body', F, 0.34, [0, 0.12, 0.02], [1, 0.9, 0.9]).cyl('body', c.base, 0.34, 0.42, 0.28, [0, -0.06, 0], [0, 0, 0], [1, 1, 0.88]).ring('body', LEATHER, 0.35, 0.055, [0, 0.09, 0], [PI / 2, 0, 0], PI * 2, [1, 0.9, 1]).ball('body', BONE, 0.12, [0, 0.09, 0.32], [1, 0.9, 0.6]).box('body', c.base, [0.16, 0.8, 0.07], [0, 0.42, 0.34], [-0.1, 0, 0.75], 0.03).both((q) => m.ball('body', FD, 0.22, [q * 0.42, 0.74, -0.02], [1.1, 0.8, 1]).cyl('body', BONE, 0, 0.07, 0.22, [q * 0.46, 0.94, -0.02], [0, 0, -q * 0.35]));
      m.ball('head', F, 0.3, [0, 0.16, 0.05], [1, 0.95, 1.1]).cyl('head', F, 0.17, 0.24, 0.26, [0, 0.08, 0.32], [PI / 2, 0, 0]).cyl('head', P, 0.17, 0.17, 0.07, [0, 0.08, 0.47], [PI / 2, 0, 0], [1.1, 1, 0.85]).both((q) => m.ball('head', '#4d2526', 0.04, [q * 0.07, 0.09, 0.51], [0.8, 1.2, 0.5]).tube('head', '#fff4d8', [[q * 0.15, -0.02, 0.38], [q * 0.29, 0.02, 0.47], [q * 0.3, 0.22, 0.5]], 0.05).cyl('head', '#fff4d8', 0, 0.05, 0.12, [q * 0.3, 0.27, 0.5]).plate('head', FD, [[0, 0], [q * 0.26, 0.2], [q * 0.12, -0.08]], 0.06, [q * 0.24, 0.32, 0])).eyes('head', 0.27, 0.25, 0.13, 0.065, -0.55, '#3b1f1c'); for (let i = 0; i < 5; i++) m.cyl('head', c.base, 0, 0.09, 0.36 - abs(i - 1.5) * 0.04, [0, 0.52 - i * 0.07, 0.14 - i * 0.13], [-0.25 - i * 0.28, 0, 0]);
      for (const k of ['armR', 'armL']) { m.cap(k, F, 0.13, 0.26, [0, -0.2, 0]).ball(k, FD, 0.15, [0, -0.46, 0.02]).ring(k, c.base, 0.14, 0.045, [0, -0.32, 0], [PI / 2, 0, 0]); m.bone(k + 'x', k, [0, -0.46, 0.04]).cyl(k + 'x', WOOD, 0.045, 0.045, 0.8, [0, 0, 0.2], [PI / 2, 0, 0]).plate(k + 'x', STEEL, [[-0.12, 0.05], [0.12, 0.05], [0.24, 0.34], [0, 0.42], [-0.24, 0.34]], 0.06, [0, 0, 0.5], [0, PI / 2, 0]).box(k + 'x', IRON, [0.1, 0.16, 0.24], [0, 0, 0.5], [0, 0, 0], 0.03); }
    },
    pose(j, a) { walk(j, a, 1.05, 0.09); const k = swing(a), up = max(0, -k), hit = max(0, k), L = a.combo === 1, f = L ? j.armL : j.armR, o = L ? j.armR : j.armL, q = L ? -1 : 1; j.armR.rz -= 0.2; j.armL.rz += 0.2; j.armRx.rx = j.armLx.rx = -0.4; f.rx += -2.6 * up - 0.8 * hit; o.rx += -0.6 * up + 0.4 * hit; j.body.ry += q * (-0.5 * up + 0.6 * hit); j.body.rx += 0.08 - 0.2 * up + 0.35 * hit; j.head.rx += -0.2 * up + 0.1 * sin(a.t * 6) * a.stance; j.hips.z = 0.14 * hit; },
  },
  puffwhale: {
    tall: 1.6, wide: 1.75,
    build(m, c) {
      m.bone('body', 'root', [0, 0.85, 0]).bone('finR', 'body', [-0.6, -0.08, 0.1]).bone('finL', 'body', [0.6, -0.08, 0.1]).bone('tail', 'body', [0, 0.1, -0.82]).bone('bomb', 'body', [0, -0.62, 0.05]);
      m.ball('body', c.base, 0.7, [0, 0.04, -0.02], [1, 0.86, 1.3]).ball('body', CREAM, 0.66, [0, -0.2, 0.1], [0.98, 0.8, 1.3]); for (const x of [-0.26, 0, 0.26]) m.tube('body', '#d9c39a', [[x, -0.4, 0.86 - abs(x) * 0.35], [x * 1.15, -0.67, 0.4], [x, -0.7, -0.1]], 0.024);
      m.eyes('body', 0.16, 0.76, 0.34, 0.125).both((q) => m.ring('body', LEATHER, 0.165, 0.035, [q * 0.34, 0.16, 0.72], [0, q * 0.3, 0]).ball('body', '#f7a7a0', 0.09, [q * 0.48, -0.06, 0.76], [1, 0.6, 0.5])).box('body', '#5a2036', [0.3, 0.05, 0.06], [0, -0.14, 0.94], [0, 0, 0], 0.03).ring('body', LEATHER, 0.62, 0.04, [0, 0.03, -0.12], [0, 0, 0], PI * 2, [1.13, 0.98, 1]).cyl('body', LEATHER, 0.17, 0.2, 0.12, [0, 0.63, 0.1]).cyl('body', GOLD, 0.05, 0.08, 0.2, [0, 0.74, 0.1]).ball('body', '#bfeaff', 0.1, [0, 0.92, 0.1]).ball('body', '#e2f7ff', 0.08, [0.12, 0.99, 0.06]).ball('body', '#e2f7ff', 0.08, [-0.12, 0.99, 0.06]);
      m.both((q) => m.plate(q > 0 ? 'finL' : 'finR', c.dark, [[0, 0.12], [q * 0.4, 0.06], [q * 0.56, -0.2], [q * 0.28, -0.18], [0, -0.14]], 0.07, [0, 0, 0], [PI / 2, 0, 0])).cyl('tail', c.base, 0.13, 0.3, 0.4, [0, 0.02, -0.1], [-PI / 2, 0, 0]).both((q) => m.plate('tail', c.dark, [[0, 0.1], [q * 0.34, -0.12], [q * 0.4, -0.36], [q * 0.12, -0.2], [0, -0.1]], 0.07, [0, 0.03, -0.24], [PI / 2, 0, 0]));
      m.ball('bomb', DARK, 0.23, [0, -0.04, 0]).ring('bomb', c.base, 0.225, 0.04, [0, -0.04, 0], [PI / 2, 0, 0]).both((q) => m.cyl('bomb', LEATHER, 0.02, 0.02, 0.24, [q * 0.17, 0.16, 0], [0, 0, q * 0.25])).ball('bomb', '*#ffb52e', 0.06, [0, 0.2, 0.1]);
    },
    pose(j, a) { const b = sin(a.t * 1.9), k = swing(a), up = max(0, -k), hit = max(0, k), f = sin(a.t * 3.2); j.body.y = b * 0.09 + 0.14 * up; j.body.rx = 0.08 * a.walk - 0.2 * up + 0.25 * hit; j.body.rz = sin(a.t * 1.3) * 0.05; j.body.sx = 1 + 0.06 * up; j.finR.rz = f * 0.35; j.finL.rz = -f * 0.35; j.tail.rx = sin(a.t * 3.2 - 0.6) * 0.35; const gone = a.rel < 0.75 && a.wind <= 0; j.bomb.y = gone ? -0.7 * min(1, a.rel * 5) : 0; j.bomb.sx = j.bomb.sy = j.bomb.sz = gone && a.rel > 0.2 ? 0.01 : 1 + 0.2 * up; if (a.death > 0) { j.body.rz = a.death * 2.2; j.body.sy = 1 - a.death * 0.3; } },
  },
  stormcaller: {
    tall: 2.05, wide: 1.25,
    build(m, c) {
      const R = '#3d4f8f', RL = '#6b83cf', Y = '*#ffe95a'; m.bone('body', 'root', [0, 0.5, 0]).bone('head', 'body', [0, 0.58, 0.02]).bone('armR', 'body', [-0.32, 0.46, 0]).bone('armL', 'body', [0.32, 0.46, 0]).bone('hem', 'body', [0, -0.02, 0]).bone('orb', 'head', [0, 0.78, 0.02]);
      m.lathe('hem', R, [[0.5, -0.4], [0.44, -0.2], [0.32, 0.06]]).lathe('hem', c.base, [[0.53, -0.42], [0.54, -0.36], [0.49, -0.27], [0.47, -0.29]]).lathe('body', R, [[0.34, -0.02], [0.3, 0.2], [0.26, 0.46], [0.13, 0.56], [0, 0.56]]).box('body', c.base, [0.2, 0.62, 0.05], [0, 0.12, 0.33], [-0.12, 0, 0], 0.03).plate('body', Y, [[0.03, 0.17], [-0.1, -0.01], [-0.015, 0], [-0.05, -0.17], [0.1, 0.04], [0.015, 0.025]], 0.03, [0, 0.2, 0.37], [-0.12, 0, 0]).ring('body', GOLD, 0.24, 0.06, [0, 0.48, 0], [PI / 2, 0, 0]).both((q) => m.ball('body', RL, 0.17, [q * 0.33, 0.48, 0], [1.1, 0.8, 1]).cyl('body', GOLD, 0, 0.05, 0.2, [q * 0.4, 0.63, 0], [0, 0, -q * 0.5]));
      for (const k of ['armR', 'armL']) m.lathe(k, R, [[0.17, -0.38], [0.11, -0.12], [0.08, 0.02]]).ring(k, c.base, 0.165, 0.035, [0, -0.37, 0], [PI / 2, 0, 0]).ball(k, '#8fa7d8', 0.1, [0, -0.42, 0.01]).ball(k, Y, 0.06, [0, -0.48, 0.07]);
      m.ball('head', '#8fa7d8', 0.26, [0, 0.2, 0.02]).lathe('head', '#f3f6ff', [[0.02, -0.22], [0.13, -0.05], [0.2, 0.12], [0.1, 0.16]], [0, 0, 0.14]).both((q) => m.ball('head', Y, 0.06, [q * 0.1, 0.25, 0.24], [1.3, 0.8, 0.6], [0, 0, -q * 0.3]).box('head', '#f3f6ff', [0.16, 0.055, 0.07], [q * 0.11, 0.34, 0.25], [0, 0, -q * 0.35], 0.02).tube('head', '%#e39a55', [[q * 0.17, 0.36, 0], [q * 0.36, 0.55, 0], [q * 0.32, 0.82, 0.02], [q * 0.2, 0.92, 0.02]], 0.045).ball('head', GOLD, 0.075, [q * 0.19, 0.94, 0.02])).lathe('head', R, [[0.29, 0.2], [0.29, 0.32], [0.22, 0.46], [0, 0.52]], [0, 0, -0.04]).ring('head', GOLD, 0.285, 0.035, [0, 0.33, -0.02], [PI / 2, 0, 0]);
      m.ball('orb', Y, 0.1).plate('orb', '*#ffffff', [[0.05, 0.24], [-0.12, -0.02], [-0.02, 0], [-0.06, -0.24], [0.12, 0.05], [0.02, 0.03]], 0.04, [0, 0, 0.04]);
    },
    pose(j, a) { const b = sin(a.t * 2.2), k = swing(a), up = max(0, -k), hit = max(0, k), z = sin(a.t * 21) * sin(a.t * 6); j.body.y = 0.08 + b * 0.05 + 0.08 * up; j.body.rx = 0.16 * a.walk - 0.18 * up + 0.28 * hit; j.hem.rx = 0.22 * a.walk + b * 0.05; j.hem.rz = sin(a.t * 1.7) * 0.06; j.armR.rx = -0.4 - 2.4 * up - 1.2 * hit; j.armL.rx = -0.4 - 2.4 * up - 1.2 * hit; j.armR.rz = -0.4 + 0.2 * hit; j.armL.rz = 0.4 - 0.2 * hit; j.orb.sx = j.orb.sy = j.orb.sz = 1 + z * 0.2 + 0.9 * up; j.orb.ry = a.t * 3; j.head.rx = -0.14 * up + 0.1 * hit; },
  },
  queenBlot: {
    tall: 1.9, wide: 1.3,
    build(m, c) {
      m.bone('b', 'root', [0, 0.02, 0]).bone('top', 'b', [0, 0.72, 0]).bone('crown', 'top', [0, 0.66, 0]).bone('armR', 'b', [-0.42, 0.82, 0.1]).bone('armL', 'b', [0.42, 0.82, 0.1]).bone('jig', 'b', [0, 0, 0]);
      m.lathe('jig', c.base, [[0, 0], [0.74, 0.02], [0.8, 0.14], [0.66, 0.34], [0.5, 0.62], [0.42, 0.86], [0.24, 0.98], [0, 1.0]]); for (let i = 0; i < 9; i++) { const q = (i * PI * 2) / 9; m.ball('jig', i & 1 ? c.light : c.base, 0.15 + (i % 3) * 0.03, [sin(q) * 0.72, 0.12, cos(q) * 0.72], [1, 0.8, 1]); }
      m.lathe('jig', CREAM, [[0.53, 0.5], [0.58, 0.56], [0.5, 0.66], [0.46, 0.66]]).ball('jig', GOLD, 0.1, [0, 0.6, 0.53], [1, 1, 0.6]).ball('jig', '*' + c.light, 0.055, [0, 0.6, 0.6]).ball('jig', '#ffffff', 0.07, [-0.33, 0.38, 0.5], [0.6, 1.7, 0.5], [0, 0, 0.35]);
      m.ball('top', c.base, 0.36, [0, 0.36, 0], [1, 1, 0.96]).ball('top', c.light, 0.09, [-0.17, 0.55, 0.24], [1.2, 0.8, 0.5], [0, 0, 0.6]).eyes('top', 0.38, 0.29, 0.135, 0.095).both((q) => m.both((n) => n > 0 ? m.box('top', '#2a1838', [0.1, 0.03, 0.03], [q * 0.24, 0.46, 0.34], [0, 0, q * 0.5], 0.01) : m).ball('top', '#ff9fb4', 0.06, [q * 0.23, 0.25, 0.29], [1.2, 0.7, 0.4]).ball('top', CREAM, 0.05, [q * 0.36, 0.26, 0.05])).ball('top', '#7c1633', 0.055, [0, 0.2, 0.345], [1.4, 0.8, 0.5]).ring('top', CREAM, 0.27, 0.07, [0, 0.07, 0], [PI / 2, 0, 0]);
      m.cyl('crown', GOLD, 0.27, 0.23, 0.13, [0, 0.08, 0]); for (let i = 0; i < 6; i++) { const q = (i * PI) / 3; m.cyl('crown', GOLD, 0, 0.075, 0.24, [sin(q) * 0.24, 0.24, cos(q) * 0.24]).ball('crown', i & 1 ? '*#ff6f8f' : '*#8fe9ff', 0.045, [sin(q) * 0.255, 0.38, cos(q) * 0.255]); }
      for (const k of ['armR', 'armL']) m.cap(k, c.base, 0.09, 0.2, [0, -0.13, 0.02]).ball(k, c.light, 0.12, [0, -0.32, 0.05]); m.bone('rod', 'armR', [0, -0.32, 0.08]).cyl('rod', GOLD, 0.035, 0.04, 0.8, [0, 0.12, 0]).ring('rod', GOLD, 0.12, 0.03, [0, 0.62, 0]).ball('rod', '*' + c.light, 0.09, [0, 0.62, 0]);
    },
    pose(j, a) { const b = sin(a.t * 3), s = sin(a.step), k = swing(a), up = max(0, -k), hit = max(0, k), w = a.walk, q = a.special; j.jig.sy = 1 + b * 0.035 + abs(s) * 0.09 * w - 0.25 * sin(q * PI); j.jig.sx = j.jig.sz = 1 - b * 0.025 - abs(s) * 0.05 * w + 0.2 * sin(q * PI); j.b.rz = s * 0.06 * w; j.top.y = (j.jig.sy - 1) * 0.7; j.top.rz = sin(a.t * 1.5) * 0.05; j.top.rx = -0.12 * up + 0.12 * hit; j.crown.y = max(0, sin(a.t * 3 + 0.8)) * 0.03 + 0.2 * sin(q * PI); j.armR.rx = -0.6 - 1.7 * up - 0.7 * hit; j.armR.rz = -0.45; j.rod.rx = -j.armR.rx * 0.8 + 0.6 * hit; j.armL.rx = -0.3 - 0.4 * up - 2 * q; j.armL.rz = 0.5; },
  },
  moonWell: {
    tall: 1.95, wide: 1.1,
    build(m, c) {
      m.bone('moon', 'root', [0, 1.5, 0]).bone('water', 'root', [0, 0.62, 0]).cyl('root', STONE_D, 0.86, 0.96, 0.16, [0, 0.08, 0]); for (let y = 0; y < 2; y++) for (let i = 0; i < 9; i++) { const q = ((i + y * 0.5) * PI * 2) / 9; m.box('root', (i + y) % 3 ? STONE : STONE_L, [0.5, 0.24, 0.22], [sin(q) * 0.68, 0.28 + y * 0.24, cos(q) * 0.68], [0, q, 0], 0.06); }
      m.ring('root', c.base, 0.7, 0.085, [0, 0.66, 0], [PI / 2, 0, 0]).cyl('water', '*#9fe8ff', 0.6, 0.6, 0.05).ring('water', '*#e9fbff', 0.34, 0.02, [0, 0.035, 0], [PI / 2, 0, 0]).ring('water', '*#e9fbff', 0.16, 0.02, [0, 0.035, 0], [PI / 2, 0, 0]);
      m.both((q) => m.cyl('root', WOOD, 0.07, 0.08, 1.05, [q * 0.72, 1.12, -0.05]).ball('root', GOLD, 0.1, [q * 0.72, 1.68, -0.05]).plate('root', c.base, [[0, 0], [q * 0.06, -0.42], [q * 0.18, -0.34], [q * 0.28, -0.44], [q * 0.3, 0]], 0.04, [q * 0.76, 1.52, 0]).ball('root', '#5f9a4e', 0.15, [q * 0.55, 0.2, 0.62], [1.2, 0.8, 1])).cyl('root', WOOD, 0.045, 0.045, 1.5, [0, 1.6, -0.05], [0, 0, PI / 2]);
      m.plate('moon', '*#fff3b8', [[0.24, 0.28], [0.14, 0.34], [0.02, 0.37], [-0.10, 0.36], [-0.21, 0.31], [-0.29, 0.22], [-0.35, 0.12], [-0.37, 0.00], [-0.35, -0.12], [-0.29, -0.22], [-0.21, -0.31], [-0.10, -0.36], [0.02, -0.37], [0.14, -0.34], [0.24, -0.28], [0.14, -0.28], [0.06, -0.24], [-0.01, -0.18], [-0.06, -0.09], [-0.07, 0.00], [-0.06, 0.09], [-0.01, 0.18], [0.06, 0.24], [0.14, 0.28]], 0.12, [0.04, 0, 0.05]);
    },
    pose(j, a) { j.moon.y = sin(a.t * 1.8) * 0.06; j.moon.ry = sin(a.t * 0.9) * 0.5; const q = 1 + 0.18 * a.special; j.moon.sx = j.moon.sy = j.moon.sz = q; j.water.y = sin(a.t * 2.4) * 0.02 + a.special * 0.08; j.water.ry = a.t * 0.4; },
  },
  inkCloud: {
    tall: 1.35, wide: 1.5,
    build(m, c) {
      const D = '#4a3b72', L = '#6f5ca6'; m.bone('b', 'root', [0, 0.75, 0]).bone('rain', 'root', [0, 0.4, 0]); for (const [x, y, z, r, l] of [[0, 0, 0, 0.44, 0], [0.42, -0.06, 0.02, 0.33, 0], [-0.44, -0.05, 0, 0.35, 0], [0.2, 0.26, -0.05, 0.34, 1], [-0.2, 0.24, 0, 0.31, 1], [0.66, -0.13, -0.05, 0.21, 0], [-0.7, -0.12, -0.05, 0.22, 0], [0, -0.05, -0.32, 0.36, 0]] as const) m.ball('b', l ? L : D, r, [x, y, z]); m.ball('b', c.base, 0.4, [0, -0.17, 0.05], [1.7, 0.45, 0.95]);
      m.eyes('b', 0.04, 0.37, 0.15, 0.1, -0.5, '#2a1f47').box('b', '#1d1433', [0.2, 0.045, 0.05], [0, -0.13, 0.42], [0, 0, 0], 0.02); for (const [x, y, z] of [[-0.5, 0, 0.1], [-0.2, -0.16, 0.25], [0.14, 0.02, 0.2], [0.46, -0.14, 0.08], [0, -0.1, -0.2]] as const) m.ball('rain', c.base, 0.07, [x, y, z], [0.8, 1.2, 0.8]).cyl('rain', c.base, 0, 0.055, 0.16, [x, y + 0.11, z]);
    },
    pose(j, a) { j.b.y = sin(a.t * 2.2) * 0.05; j.b.sx = 1 + sin(a.t * 3) * 0.03; j.b.sy = 1 - sin(a.t * 3) * 0.04; const q = (a.t * 1.6) % 1; j.rain.y = -q * 0.36; j.rain.sx = j.rain.sz = j.rain.sy = q > 0.85 ? (1 - q) / 0.15 + 0.01 : 1; },
  },
  fallingStar: {
    tall: 1.7, wide: 1.2,
    build(m, c) {
      m.bone('b', 'root', [0, 0.62, 0]).bone('fl', 'b', [0, 0.3, -0.1]); const pts: [number, number][] = []; for (let i = 0; i < 10; i++) { const q = (i * PI) / 5 + PI, r = i & 1 ? 0.33 : 0.66; pts.push([sin(q) * r, cos(q) * r]); }
      m.plate('b', '%#ffc62e', pts, 0.24).plate('b', '*#ffe98a', pts.map(([x, y]) => [x * 0.72, y * 0.72] as [number, number]), 0.3, [0, 0, 0.03]).eyes('b', 0.06, 0.24, 0.13, 0.1).box('b', '#7a3a10', [0.16, 0.05, 0.05], [0, -0.1, 0.25], [0, 0, 0], 0.02).both((q) => m.ball('b', '#ff9a5a', 0.06, [q * 0.24, -0.06, 0.23], [1.2, 0.7, 0.4]));
      for (const [x, h, r, k] of [[0, 1.0, 0.3, c.base], [0.26, 0.72, 0.2, c.light], [-0.26, 0.72, 0.2, c.light], [0.12, 0.6, 0.15, '#fff6c0'], [-0.12, 0.6, 0.15, '#fff6c0']] as const) m.cyl('fl', '*' + k, 0, r, h, [x, h * 0.42 + 0.08, k === '#fff6c0' ? 0.05 : -0.05], [-0.2, 0, -x * 0.5]);
    },
    pose(j, a) { j.fl.sy = 1 + sin(a.t * 17) * 0.12; j.fl.sx = 1 + sin(a.t * 13) * 0.07; j.b.rz = sin(a.t * 2) * 0.08; j.b.y = sin(a.t * 2.6) * 0.04; },
  },
};

/** Motions every character shares, before and after its own pose. */
export function pose(card: CardId, j: Joints, a: Anim, flying: boolean, building: boolean): void {
  const model = MODELS[card], r = j.root; model.pose(j, a);
  const own = card === 'bigBucket' || card === 'inkwyrm' || card === 'paperPlane' || card === 'puffwhale';
  if (building) {
    if (a.hit > 0) { r.sx *= 1 + 0.05 * a.hit; r.sz *= 1 + 0.05 * a.hit; r.sy *= 1 - 0.05 * a.hit; }
    if (a.spawn < 1) { const k = a.spawn, e = elastic(clamp01(k * 1.15)); r.y -= (1 - easeOut(clamp01(k * 2.2))) * model.tall * 0.9; r.sy *= 0.7 + 0.3 * e; r.sx *= 1.2 - 0.2 * e; r.sz *= 1.2 - 0.2 * e; }
    if (a.death > 0) { r.sy *= 1 - easeIn(a.death) * 0.9; r.sx *= 1 + a.death * 0.15; r.sz *= 1 + a.death * 0.15; r.rz += sin(a.death * 40) * 0.05 * (1 - a.death); }
    return;
  }
  if (a.hit > 0) { const q = a.hit * a.hit * (1 - 0.65 * a.guard); r.rx -= 0.34 * q; r.sx *= 1 + 0.12 * q; r.sz *= 1 + 0.12 * q; r.sy *= 1 - 0.13 * q; r.z -= 0.13 * q; }
  if (a.guard > 0) { r.sy *= 1 - 0.07 * a.guard; r.rx += 0.08 * a.guard; }
  if (a.leap > 0) { const q = sin(a.leap * PI); r.rx += 0.4 * q; r.sy *= 1 + 0.12 * q; }
  if (a.stance > 0 && !flying) { r.sy *= 1 - 0.02 * a.stance * (1 + sin(a.t * 7)); }
  if (a.alert > 0) { const up = sin(min(1, (1 - a.alert) * 1.6) * PI); r.y += 0.2 * up; r.sy *= 1 + 0.08 * up; }
  if (a.cheer > 0) { const k = 1 - a.cheer, up = abs(sin(k * PI * 2)); r.y += 0.34 * up * (0.4 + 0.6 * a.cheer); r.ry += sin(k * PI * 2) * 0.35; if (j.armL) j.armL.rx = -2.7 * a.cheer; }
  if (a.sad > 0) { r.sy *= 1 - 0.1 * a.sad; r.rx += 0.14 * a.sad; if (j.head) j.head.rx += 0.4 * a.sad; }
  if (a.spawn < 1) { const k = a.spawn; if (k < 0.35) { const q = k / 0.35; r.y += 3.4 * (1 - q * q); r.sx *= 0.85; r.sz *= 0.85; r.sy *= 1.2; } else { const e = elastic((k - 0.35) / 0.65); r.sy *= 0.55 + 0.45 * e; r.sx *= 1.35 - 0.35 * e; r.sz *= 1.35 - 0.35 * e; } }
  if (a.death > 0) { const d = a.death; if (!own) r.rx -= easeOut(clamp01(d * 1.7)) * 1.45; const s = 1 - easeIn(clamp01((d - 0.55) / 0.45)); r.sx *= max(0.01, s); r.sy *= max(0.01, s); r.sz *= max(0.01, s); }
}
