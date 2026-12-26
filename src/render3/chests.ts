import * as THREE from 'three';
import { light, surroundings } from './library';
import { Maker, outlineMaterial, Puppet, type BoneDef, type V3 } from './mesh';

export type ChestKind = 'common' | 'rare' | 'epic' | 'legendary';
/** Everything an opening can move. */
export interface ChestPose {
  /** Seconds, for things that float. */ t: number;
  /** 0 closed .. 1 wide open. */ open: number;
  /** The three catches of the steel chest, 0..1 each. */ latch: [number, number, number];
  /** How far the light has broken out: cracks, runes and jewels. 0..1. */ charge: number;
  /** Turn around the upright axis, on top of the usual three-quarter view. */ yaw: number;
  /** Only the dark shape. */ veil: boolean;
}
export const closed = (): ChestPose => ({ t: 0, open: 0, latch: [0, 0, 0], charge: 0, yaw: 0, veil: false });
const { PI, sin, cos } = Math;
const IRON = '%#5d6478', IRON_L = '%#8d96ad', STEEL = '%#d6e2f2', STEEL_D = '%#8ea1c0', BLUE = '%#2f7fe0', BLUE_D = '%#1b4e9e', GOLD = '%#ffc62e', GOLD_D = '%#d98a12', RED = '#b3122f', RED_D = '#7c0a26', VIO = '%#5a22a8', VIO_D = '#2c1056', CRY = '%#b45cff', CRY_L = '%#e2b0ff';

/** Bent strips along the top: a barrel lid out of boards or plates. */
function barrel(m: Maker, col: (i: number) => string, n: number, r: number, z: number, len: number, thick: number, hinge: number): void {
  for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * PI, w = (PI * r) / n; m.box('lid', col(i), [len, thick, w * 1.12], [0, sin(a) * r * 0.82, hinge + cos(a) * r * z], [PI / 2 - a, 0, 0], 0.035); }
}
/** A hoop over the barrel lid. */
const hoop = (m: Maker, col: string, x: number, w: number, r: number, z: number, hinge: number, thick = 0.09) => { for (let i = 0; i < 9; i++) { const a = ((i + 0.5) / 9) * PI; m.box('lid', col, [w, thick, (PI * r) / 9 * 1.2], [x, sin(a) * r * 0.82, hinge + cos(a) * r * z], [PI / 2 - a, 0, 0], 0.02); } };
const HINGE = 0.62;

const BUILD: Record<ChestKind, (m: Maker, paint: string) => void> = {
  common(m, paint) {
    const boards = ['#c08a55', '#a97443', '#b98150', '#9b6638', '#c59160', '#ad7847', '#b57d4b'];
    for (let i = 0; i < 4; i++) m.box('base', boards[i], [1.96 - (i % 2) * 0.03, 0.235, 1.24], [0, 0.13 + i * 0.235, 0], [0, 0, 0], 0.045);
    m.box('base', '#4c2b18', [1.7, 0.02, 1.0], [0, 0.95, 0]).box('base', '*#ffd879', [1.62, 0.02, 0.92], [0, 0.965, 0]);
    for (const x of [-0.66, 0.66]) { m.box('base', IRON, [0.19, 0.98, 1.32], [x, 0.49, 0], [0, 0, 0], 0.03); for (const y of [0.16, 0.5, 0.83]) m.ball('base', IRON_L, 0.045, [x, y, 0.67]); }
    for (const x of [-0.95, 0.95]) for (const z of [-0.58, 0.58]) m.box('base', '#7d4f2a', [0.17, 1.0, 0.17], [x, 0.5, z], [0, 0, 0], 0.04);
    m.both((s) => m.ring('base', '#d9c08c', 0.16, 0.035, [s * 1.05, 0.56, 0], [0, PI / 2, 0]));
    m.bone('lid', 'root', [0, 0.97, -HINGE]); barrel(m, (i) => boards[(i + 2) % 7], 7, 0.62, 1, 2.0, 0.11, HINGE); m.both((s) => m.add('lid', '#8a5830', new THREE.CylinderGeometry(0.58, 0.58, 0.06, 18, 1, false, 0, PI), [s * 0.96, 0, HINGE], [0, 0, PI / 2], [0.82, 1, 1]));
    for (const x of [-0.66, 0.66]) hoop(m, IRON, x, 0.19, 0.67, 1, HINGE);
    m.box('lid', IRON_L, [0.36, 0.3, 0.09], [0, 0.06, HINGE + 0.67], [0, 0, 0], 0.04).bone('l1', 'root', [0, 0.82, 0.7]).box('l1', GOLD, [0.27, 0.27, 0.13], [0, -0.1, 0.02], [0, 0, 0], 0.05).ring('l1', IRON_L, 0.085, 0.025, [0, 0.05, 0.02]).ball('l1', '#33243f', 0.035, [0, -0.09, 0.09]);
    // Somebody spilled a little paint on it.
    m.ball('lid', paint, 0.26, [-0.08, 0.555, HINGE + 0.06], [1.35, 0.22, 1]).ball('lid', paint, 0.13, [0.3, 0.54, HINGE + 0.16], [1.2, 0.35, 1], [0.25, 0, 0]).cap('lid', paint, 0.075, 0.3, [-0.22, 0.44, HINGE + 0.42], [0.85, 0, 0]).cap('lid', paint, 0.06, 0.14, [0.03, 0.49, HINGE + 0.34], [1.0, 0, 0]).ball('lid', paint, 0.09, [-0.22, 0.33, HINGE + 0.55], [1, 1.2, 0.8]);
  },
  rare(m) {
    m.box('base', STEEL_D, [2.0, 0.92, 1.26], [0, 0.5, 0], [0, 0, 0], 0.13).box('base', STEEL, [2.1, 0.17, 1.36], [0, 0.1, 0], [0, 0, 0], 0.05).box('base', STEEL, [2.1, 0.15, 1.36], [0, 0.89, 0], [0, 0, 0], 0.05);
    m.box('base', '#122a55', [1.74, 0.02, 1.02], [0, 0.965, 0]).box('base', '*#a5e2ff', [1.66, 0.02, 0.94], [0, 0.98, 0]);
    for (const x of [-0.66, 0, 0.66]) m.box('base', x ? BLUE : BLUE_D, [0.52, 0.5, 0.08], [x, 0.49, 0.63], [0, 0, 0], 0.05); for (const x of [-0.34, 0.34, -0.99, 0.99]) for (const y of [0.3, 0.68]) m.ball('base', STEEL, 0.05, [x, y, 0.66]);
    m.both((s) => m.box('base', BLUE, [0.08, 0.46, 0.8], [s * 1.0, 0.49, 0], [0, 0, 0], 0.04).ring('base', STEEL, 0.2, 0.05, [s * 1.09, 0.56, 0], [0, PI / 2, 0], PI, [1, -1, 1]));
    for (const x of [-0.88, 0.88]) for (const z of [-0.5, 0.5]) m.cyl('base', IRON, 0.13, 0.16, 0.14, [x, -0.02, z]);
    m.bone('lid', 'root', [0, 0.98, -HINGE]); barrel(m, (i) => (i % 2 ? BLUE : STEEL), 9, 0.64, 1, 1.96, 0.13, HINGE); m.both((s) => m.add('lid', STEEL_D, new THREE.CylinderGeometry(0.6, 0.6, 0.08, 20, 1, false, 0, PI), [s * 0.95, 0, HINGE], [0, 0, PI / 2], [0.82, 1, 1]).ball('lid', BLUE, 0.13, [s * 1.0, 0.2, HINGE], [0.4, 1, 1]));
    m.both((s) => hoop(m, STEEL, s * 0.86, 0.2, 0.7, 1, HINGE, 0.11)); m.box('lid', STEEL, [2.08, 0.13, 0.1], [0, 0.05, HINGE + 0.65], [0, 0, 0], 0.04);
    // A pressure gauge that lights up.
    m.cyl('lid', STEEL, 0.24, 0.27, 0.13, [0, 0.42, HINGE + 0.42], [0.75, 0, 0]).cyl('lid', '*#8fe0ff', 0.17, 0.17, 0.05, [0, 0.47, HINGE + 0.475], [0.75, 0, 0]).cyl('lid', '#12305c', 0.03, 0.03, 0.2, [0.05, 0.505, HINGE + 0.5], [0.75, 0, 0.9]);
    [-0.56, 0, 0.56].forEach((x, i) => m.bone(`l${i}`, 'root', [x, 0.86, 0.7]).box(`l${i}`, GOLD, [0.24, 0.34, 0.12], [0, 0.03, 0.03], [0, 0, 0], 0.05).box(`l${i}`, GOLD_D, [0.12, 0.18, 0.08], [0, 0.0, 0.09], [0, 0, 0], 0.03));
  },
  epic(m) {
    const slab = (b: string, c: string, rt: number, rb: number, h: number, y: number, z = 0) => m.add(b, c, new THREE.CylinderGeometry(rt, rb, h, 6, 1), [0, y, z], [0, PI / 6, 0], [1.18, 1, 0.8]);
    slab('base', VIO_D, 1.0, 0.78, 0.2, 0.1); slab('base', VIO, 1.06, 0.98, 0.62, 0.5); slab('base', GOLD, 1.12, 1.1, 0.12, 0.84); slab('base', GOLD_D, 0.92, 0.86, 0.09, 0.2); slab('base', '#1d0a3c', 0.95, 0.95, 0.02, 0.905); slab('base', '*#ff9df6', 0.88, 0.88, 0.02, 0.92);
    // Runes on the front, hidden until the chest wakes up.
    m.bone('rune', 'base', [0, 0.52, 0.0]); for (const [x, k] of [[-0.42, 0.13], [0, 0.2], [0.42, 0.13]]) m.box('rune', '*#ff8df5', [k, k, 0.05], [x, 0, 0.745], [0, 0, PI / 4], 0.01); for (const x of [-0.21, 0.21]) m.box('rune', '*#ffd0fb', [0.06, 0.06, 0.05], [x, 0, 0.75], [0, 0, PI / 4], 0.01);
    m.both((s) => m.gem('base', CRY, 0.2, 0.7, [s * 0.98, 0.72, 0.42], [0.3, 0, -s * 0.5]).gem('base', CRY_L, 0.13, 0.45, [s * 1.16, 0.5, 0.2], [0.1, 0, -s * 0.9]).gem('base', CRY, 0.17, 0.6, [s * 0.95, 0.75, -0.4], [-0.4, 0, -s * 0.5]));
    m.bone('lid', 'root', [0, 0.92, -0.02]); slab('lid', GOLD, 1.12, 1.12, 0.1, 0.05); slab('lid', CRY, 0.62, 1.06, 0.44, 0.3); slab('lid', CRY_L, 0.36, 0.62, 0.16, 0.6);
    // Claws around a glowing heart.
    m.bone('orb', 'lid', [0, 0.86, 0]).ball('orb', '*#ff86f4', 0.21).ring('orb', GOLD, 0.29, 0.025, [0, 0, 0], [1.2, 0, 0]); for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2 + PI / 4; m.add('lid', GOLD, new THREE.ConeGeometry(0.075, 0.42, 5), [cos(a) * 0.33, 0.78, sin(a) * 0.27], [sin(a) * -0.35, 0, cos(a) * 0.35]); }
    m.bone('rune2', 'lid', [0, 0, 0]); for (const x of [-0.4, 0, 0.4]) m.box('rune2', '*#ffc4fb', [0.12, 0.12, 0.04], [x, 0.3, 0.7], [-0.75, 0, PI / 4], 0.01); m.both((s) => m.gem('lid', CRY, 0.17, 0.75, [s * 0.72, 0.62, 0.1], [0.1, 0, -s * 0.42]).gem('lid', CRY_L, 0.12, 0.5, [s * 0.86, 0.4, 0.38], [0.5, 0, -s * 0.6]).gem('lid', CRY_L, 0.14, 0.62, [s * 0.46, 0.8, -0.3], [-0.3, 0, -s * 0.25]));
    ([[-1.25, 1.35, 0.1], [1.28, 1.2, 0.2], [-1.0, 1.85, -0.3], [1.02, 1.8, -0.2]] as V3[]).forEach((p, i) => m.bone(`f${i}`, 'root', p).gem(`f${i}`, i % 2 ? CRY_L : CRY, 0.11, 0.4));
  },
  legendary(m) {
    m.box('base', RED, [2.0, 0.84, 1.24], [0, 0.5, 0], [0, 0, 0], 0.1).box('base', GOLD, [2.16, 0.17, 1.4], [0, 0.12, 0], [0, 0, 0], 0.06).box('base', GOLD, [2.16, 0.17, 1.4], [0, 0.88, 0], [0, 0, 0], 0.06).box('base', GOLD_D, [2.2, 0.05, 1.44], [0, 0.8, 0], [0, 0, 0], 0.02);
    m.box('base', RED_D, [1.8, 0.02, 1.06], [0, 0.968, 0]).box('base', '*#fff0a6', [1.72, 0.02, 0.98], [0, 0.985, 0]);
    for (const x of [-0.98, 0.98]) for (const z of [-0.6, 0.6]) m.cyl('base', GOLD, 0.12, 0.14, 0.8, [x, 0.5, z]).ball('base', GOLD, 0.17, [x, 0.0, z + 0.04], [1, 0.7, 1.25]);
    // A sun on the front with a ruby in the middle.
    for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2, l = i % 2 ? 0.15 : 0.24; m.add('base', GOLD, new THREE.ConeGeometry(0.06, l, 4), [cos(a) * 0.33, 0.5 + sin(a) * 0.33, 0.65], [0, 0, a - PI / 2]); } m.cyl('base', GOLD, 0.26, 0.29, 0.12, [0, 0.5, 0.64], [PI / 2, 0, 0]);
    m.both((s) => m.box('base', GOLD_D, [0.05, 0.46, 0.05], [s * 0.7, 0.5, 0.63], [0, 0, 0.785], 0.02).box('base', GOLD_D, [0.05, 0.46, 0.05], [s * 0.7, 0.5, 0.63], [0, 0, -0.785], 0.02).ball('base', '%#ff4a5c', 0.08, [s * 0.7, 0.5, 0.67], [1, 1, 0.6]));
    m.bone('l1', 'root', [0, 0.5, 0.72]).add('l1', '*#ff5468', new THREE.IcosahedronGeometry(0.19, 0), [0, 0, 0], [0.2, 0.4, 0], [1, 1, 0.6]);
    m.bone('lid', 'root', [0, 0.98, -HINGE]); barrel(m, (i) => (i % 2 ? RED : '#c71b3a'), 9, 0.65, 1, 1.96, 0.13, HINGE); m.both((s) => m.add('lid', RED_D, new THREE.CylinderGeometry(0.61, 0.61, 0.08, 20, 1, false, 0, PI), [s * 0.95, 0, HINGE], [0, 0, PI / 2], [0.82, 1, 1]).ball('lid', GOLD, 0.15, [s * 1.0, 0.22, HINGE], [0.5, 1, 1]));
    for (const x of [-0.92, -0.36, 0.36, 0.92]) hoop(m, GOLD, x, 0.17, 0.72, 1, HINGE, 0.12); m.box('lid', GOLD, [2.14, 0.15, 0.12], [0, 0.06, HINGE + 0.68], [0, 0, 0], 0.05);
    // The crown.
    m.bone('crown', 'lid', [0, 0.62, HINGE]).cyl('crown', GOLD, 0.27, 0.25, 0.13, [0, 0.02, 0]); for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2 + PI / 6; m.add('crown', GOLD, new THREE.ConeGeometry(0.075, 0.27, 4), [cos(a) * 0.23, 0.18, sin(a) * 0.23], [sin(a) * 0.2, 0, -cos(a) * 0.2]).ball('crown', '%#fff2b8', 0.045, [cos(a) * 0.27, 0.33, sin(a) * 0.27]); } m.ball('crown', RED, 0.18, [0, 0.1, 0], [1, 0.9, 1]).ball('crown', '*#ffe27a', 0.07, [0, 0.29, 0]);
    // Wings.
    m.both((s) => { const w = s > 0 ? 'wingL' : 'wingR'; m.bone(w, 'root', [s * 1.06, 0.78, -0.2]); [[0.95, 0.62, 0.24], [0.8, 0.34, 0.2], [0.62, 0.08, 0.17]].forEach(([l, a, d], i) => m.plate(w, i % 2 ? GOLD_D : GOLD, ([[0, -d / 2], [l * 0.75, -d * 0.7], [l, d * 0.35], [l * 0.6, d * 0.6], [0, d / 2]] as [number, number][]).map(([x, y]) => [s * (x * cos(a) - y * sin(a)), x * sin(a) + y * cos(a)] as [number, number]), 0.07, [0, -i * 0.14, i * 0.05])); });
  },
};

const ink = outlineMaterial();
/** Photographs chests. They have a light of their own inside, so they do not share a stage with the characters. */
class Vault {
  private readonly scene = new THREE.Scene(); private readonly cam = new THREE.PerspectiveCamera(22, 1, 0.5, 60); private readonly lamp = new THREE.PointLight('#fff', 0, 7, 1.4); private readonly made = new Map<string, { p: Puppet; bones: BoneDef[] }>(); private shown: THREE.Object3D | null = null;
  constructor(r: THREE.WebGLRenderer) { this.scene.environment = surroundings(r); this.scene.environmentIntensity = 1.35; light(this.scene); this.lamp.position.set(0, 1.25, 0.1); this.scene.add(this.lamp); this.cam.position.set(0, 3.55, 8.9); this.cam.lookAt(0, 0.86, 0); }
  private chest(k: ChestKind, paint: string): { p: Puppet; bones: BoneDef[] } {
    const key = k + paint; let e = this.made.get(key); if (e) return e;
    const m = new Maker(1); m.bone('base', 'root', [0, 0, 0]); BUILD[k](m, paint); e = { p: new Puppet(m.build(), m.bones, ink), bones: m.bones }; e.p.mat.envMapIntensity = 1.25; this.made.set(key, e); this.scene.add(e.p.root); return e;
  }
  shoot(r: THREE.WebGLRenderer, k: ChestKind, paint: string, o: ChestPose): void {
    const { p } = this.chest(k, paint), j = p.joints; if (this.shown && this.shown !== p.root) this.shown.visible = false; this.shown = p.root; p.root.visible = true; p.reset();
    const w = o.open, glow = Math.max(o.charge, w);
    if (k === 'epic') { j.lid.y = w * 0.85 + o.charge * 0.06; j.lid.ry = w * 0.9; j.lid.rz = sin(o.t * 2) * 0.05 * w; j.lid.z = -w * 0.3; j.orb.y = sin(o.t * 2.3) * 0.03; j.orb.ry = o.t; j.orb.sx = j.orb.sy = j.orb.sz = 0.85 + glow * 0.35 + sin(o.t * 5) * 0.04; for (const q of ['rune', 'rune2']) { const v = Math.max(0.001, q === 'rune' ? Math.min(1, glow * 3) : Math.min(1, Math.max(0, glow * 3 - 1))); j[q].sy = v; if (v < 0.02) j[q].z = -0.5; } for (let i = 0; i < 4; i++) { const f = j[`f${i}`]; f.y = sin(o.t * 1.7 + i * 1.9) * 0.09 + glow * 0.12; f.ry = o.t * (i % 2 ? 1 : -1.3); f.x = (i % 2 ? 1 : -1) * glow * 0.12; } }
    else { j.lid.rx = -1.95 * w; j.lid.y = -0.02 * w; }
    if (k === 'rare') o.latch.forEach((v, i) => { const l = j[`l${i}`]; l.rx = v * 1.15; l.y = v * 0.06; l.z = v * 0.07; });
    if (k === 'common') { j.l1.rx = -Math.max(o.latch[1], w) * 0.9; j.l1.y = -Math.max(o.latch[1], w) * 0.12; j.l1.rz = Math.max(o.latch[1], w) * 0.5; j.lid.rx -= o.latch[1] * 0.12 * (1 - w); }
    if (k === 'legendary') { const s = 1 + glow * 0.3 + sin(o.t * 4) * 0.05; j.l1.sx = j.l1.sy = j.l1.sz = s; j.l1.ry = o.t * 0.8; const flap = glow * 0.35 + sin(o.t * 2.2) * 0.07 + w * 0.25; j.wingL.rz = flap; j.wingR.rz = -flap; j.wingL.ry = -0.35; j.wingR.ry = 0.35; j.crown.y = w * 0.1 + o.charge * 0.05; }
    p.root.rotation.y = -0.42 + o.yaw; p.mat.fx.flash.value = 0; p.mat.fx.power.value = 0.5 + glow * 0.5;
    const col = { common: '#ffc76a', rare: '#8fd8ff', epic: '#ff7df2', legendary: '#ffd75a' }[k]; p.mat.fx.rim.value.set(col); this.lamp.color.set(col); this.lamp.intensity = w * 34;
    p.apply(); p.mat.fx.tint.value.setScalar(1); r.render(this.scene, this.cam);
  }
}
let vault: Vault | null = null;
export function shootChest(r: THREE.WebGLRenderer, k: ChestKind, paint: string, o: ChestPose): void { (vault ??= new Vault(r)).shoot(r, k, paint, o); }
