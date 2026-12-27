import { Euler, Quaternion, Vector3 } from 'three';
import { clamp01, easeOut, swing, type Anim } from './anim';
import { Maker, type Joints, type V3 } from './mesh';

/** Materials, bodies and movements that many characters share. */
export const { sin, cos, abs, max, min, PI } = Math;
export const SKIN = '#f3b98c', STEEL = '%#cfd8ea', IRON = '%#7d86a3', GOLD = '%#ffc845', WOOD = '#9c6136', DARK = '#33243f', LEATHER = '#7a4a2e', CREAM = '#fff1d6', BONE = '#efe3c8', STONE = '#8d86a3', STONE_D = '#645d7c', STONE_L = '#b3acc6';

// ------------------------------------------------------------------ shared bodies

/** Legs, body, head and two arms. "h" is the hip height, shoulders sit "up" above it. */
export function human(m: Maker, o: { hip: number; up: number; head: number; side: number; leg: string; foot: string; legR?: number; stance?: number; handR?: V3 }): void {
  const st = o.stance ?? 0.17, r = o.legR ?? 0.1;
  m.bone('hips', 'root', [0, o.hip, 0]).bone('body', 'hips', [0, 0, 0]).bone('head', 'body', [0, o.head, 0]).bone('armR', 'body', [-o.side, o.up, 0]).bone('armL', 'body', [o.side, o.up, 0]).bone('legR', 'root', [-st, o.hip, 0]).bone('legL', 'root', [st, o.hip, 0]);
  for (const k of ['legR', 'legL']) m.cap(k, o.leg, r, o.hip * 0.35, [0, -o.hip * 0.42, 0]).cyl(k, o.foot, r * 1.22, r * 1.12, o.hip * 0.26, [0, -o.hip + r * 1.7, 0]).ball(k, o.foot, r * 1.42, [0, -o.hip + r * 0.75, r * 0.75], [0.95, 0.72, 1.5]);
}
export function arm(m: Maker, id: string, sleeve: string, hand: string, r: number, len: number): void { m.cap(id, sleeve, r * 1.08, len * 0.4, [0, -len * 0.32, 0]).cyl(id, '#5a3a26', r * 1.02, r * 1.22, len * 0.34, [0, -len * 0.68, 0]).ring(id, '#8a5c38', r * 1.1, r * 0.2, [0, -len * 0.55, 0], [PI / 2, 0, 0]).ball(id, hand, r * 1.28, [0, -len, 0.01], [1, 1.05, 1.1]).ball(id, hand, r * 0.5, [id === 'armR' ? r : -r, -len, r * 0.8]); }
/** The turn that lets something that stands upright point along (x, y, z). */
export const out = (x: number, y: number, z: number): V3 => { const e = new Euler().setFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(x, y, z).normalize())); return [e.x, e.y, e.z]; };
/** Walk, breathe, run. Everything else is added on top. */
export function walk(j: Joints, a: Anim, amp = 1, bounce = 0.07): void {
  const s = sin(a.step), w = a.walk, br = sin(a.t * 2.6);
  j.legR.rx = -s * 0.85 * w * amp; j.legL.rx = s * 0.85 * w * amp; j.legR.y = max(0, cos(a.step)) * 0.09 * w; j.legL.y = max(0, -cos(a.step)) * 0.09 * w;
  j.hips.y = abs(cos(a.step)) * bounce * w + br * 0.012 * (1 - w); j.body.rx = 0.1 * w + 0.2 * a.run * w; j.body.rz = s * 0.05 * w; j.body.sy = 1 + br * 0.02; j.body.ry = -s * 0.14 * w;
  j.armR.rx = s * 0.6 * w * amp; j.armL.rx = -s * 0.6 * w * amp; j.armR.rz = -0.16 - br * 0.02; j.armL.rz = 0.16 + br * 0.02;
  j.head.rx = -0.06 * w + br * 0.025; j.head.ry = s * 0.07 * w;
}
/** Overhead chop with the right arm; the second blow comes from the side, the third is a full spin. */
export function chop(j: Joints, a: Anim, reach = 1): void {
  const k = swing(a), up = max(0, -k), hit = max(0, k);
  if (a.combo === 1) { j.armR.rx = j.armR.rx * (1 - up - hit) - 1.45 * (up + hit); j.armR.rz += -1.5 * up + 1.1 * hit; j.body.ry += -0.75 * up + 0.8 * hit; }
  else { j.armR.rx = j.armR.rx * (1 - up) - 2.75 * up - 1.0 * hit; j.body.rx += -0.22 * up + 0.42 * hit * reach; j.body.ry += -0.4 * up + 0.3 * hit; }
  if (a.combo === 2) j.root.ry += hit > 0 && a.rel < 0.6 ? 0 : 0;
  j.hips.z += 0.12 * hit - 0.06 * up; j.hips.y -= 0.06 * hit; j.head.rx += -0.18 * up + 0.14 * hit; j.armL.rx += -0.5 * hit; j.armL.rz += 0.5 * up;
}
export function spin(j: Joints, a: Anim): void { if (a.special > 0) { const k = 1 - a.special; j.root.ry += easeOut(clamp01(k * 1.25)) * PI * 2; j.armR.rx = -1.5; j.armR.rz = -0.5; j.root.y += sin(clamp01(k * 1.25) * PI) * 0.16; } }
/** Throw with the right hand. */
export function toss(j: Joints, a: Anim): void { const k = swing(a), up = max(0, -k), hit = max(0, k); j.armR.rx = j.armR.rx * (1 - up - hit) - 2.9 * up - 1.0 * hit; j.body.rx += -0.3 * up + 0.4 * hit; j.body.ry += -0.5 * up + 0.4 * hit; j.head.rx += -0.12 * up; j.hips.z += 0.08 * hit; j.armL.rx += -0.9 * up + 0.4 * hit; }
/** Two hands on a long weapon, kicks back when it fires. */
export function aimPose(j: Joints, a: Anim, low = 0.25): void {
  const k = swing(a), up = max(0, -k), hit = max(0, k), hold = min(1, a.stance + a.wind * 2);
  j.armR.rx = -1.0 * low * 2 - (1.55 - low * 2) * hold; j.armR.rz = 0.1; j.armR.ry = 0.12; j.armL.rx = -0.9 - 0.75 * hold; j.armL.rz = -0.5; j.armL.ry = 0;
  j.body.rx += 0.1 * hold - 0.32 * hit; j.hips.z -= 0.14 * hit; j.head.rx += 0.1 * up - 0.12 * hit; j.body.sy += 0.05 * up;
}
