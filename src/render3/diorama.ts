import * as THREE from 'three';
import type { CardId } from '../data';
import type { Palette } from '../render/pen';
import { restAnim, type Anim } from './anim';
import { light, puppet, surroundings } from './library';
import { Maker, outlineMaterial, toyMaterial, type Puppet } from './mesh';
import { pose } from './models';

const { sin, cos, PI } = Math;
/** Where the two paints meet, from left to right. */
const border = (x: number) => sin(x * 1.5 + 0.4) * 0.32 + sin(x * 3.7) * 0.11 - 0.05;
interface Actor { p: Puppet; card: CardId; yaw: number; turn: number; off: number; wind: number; fight: boolean }

/** A small piece of the battlefield on a stand, for the home screen: both towers, a duel at the paint line, the cave behind it. */
export class Diorama {
  private readonly scene = new THREE.Scene(); private readonly cam = new THREE.PerspectiveCamera(20, 1, 1, 80);
  private readonly cast: Actor[] = []; private readonly flames: THREE.Mesh[] = []; private readonly orbs: THREE.Mesh[] = []; private set: THREE.Group | null = null; private key = '';
  constructor(r: THREE.WebGLRenderer) { this.scene.environment = surroundings(r); this.scene.environmentIntensity = 0.8; light(this.scene); this.cam.position.set(0, 13.4, 22.4); this.cam.lookAt(0, 0.62, 0); }

  private mesh(m: Maker, outlined = true): THREE.Mesh { const g = m.build(), mat = toyMaterial('#c9b4ff'); mat.fx.power.value = 0.35; const q = new THREE.Mesh(g, mat); this.set!.add(q); if (outlined) this.set!.add(new THREE.Mesh(g, this.ink)); return q; }
  private readonly ink = outlineMaterial();
  private shade(x: number, z: number, r: number): void { const q = new THREE.Mesh(new THREE.CircleGeometry(r, 24).rotateX(-PI / 2), this.dark); q.position.set(x + 0.1, 0.075, z + 0.05); q.scale.z = 0.8; this.set!.add(q); }
  private readonly dark = new THREE.MeshBasicMaterial({ color: '#140a24', transparent: true, opacity: 0.34, depthWrite: false });

  private build(you: CardId, foe: CardId, a: Palette, b: Palette): void {
    if (this.set) { this.scene.remove(this.set); this.set.traverse((o) => { if (o instanceof THREE.Mesh && !(o instanceof THREE.SkinnedMesh)) { o.geometry.dispose(); if (o.material !== this.ink && o.material !== this.dark) (o.material as THREE.Material).dispose(); } }); }
    this.set = new THREE.Group(); this.scene.add(this.set); this.cast.length = this.flames.length = this.orbs.length = 0;
    // The stand: a dark slab with a metal lip.
    const m = new Maker(1), H = 3.75; m.box('root', '#33264f', [H * 2 + 0.5, 1.25, H * 2 + 0.5], [0, -0.72, 0], [0, 0, 0], 0.34).box('root', '%#b9a7dc', [H * 2 + 0.56, 0.13, H * 2 + 0.56], [0, -0.22, 0], [0, 0, 0], 0.06).box('root', '#5b4a83', [H * 2 + 0.12, 0.3, H * 2 + 0.12], [0, -0.1, 0], [0, 0, 0], 0.12);
    // Two pools of paint that meet in a wavy line, checked like the real arena.
    const N = 5, w = (H * 2 - 0.3) / N; for (let i = 0; i < N; i++) for (let k = 0; k < 8; k++) {
      const x0 = -H + 0.15 + i * w, pts = (z: (x: number) => number): [number, number][] => { const o: [number, number][] = []; for (let s = 0; s <= 5; s++) { const x = x0 + (w * s) / 5; o.push([x, z(x)]); } return o; };
      const lo = (x: number) => -(H - 0.15) + (k < 4 ? k * (H - 0.15 + border(x)) / 4 : H - 0.15 + border(x) + ((k - 4) * (H - 0.15 - border(x))) / 4), hi = (x: number) => (k < 4 ? lo(x) + (H - 0.15 + border(x)) / 4 : lo(x) + (H - 0.15 - border(x)) / 4);
      const p = k < 4 ? b : a, even = (i + k) % 2 === 0, col = new THREE.Color(p.floor).lerp(new THREE.Color(p.floorDeep), even ? 0 : 0.42).getStyle(THREE.SRGBColorSpace), hex = '#' + new THREE.Color(col).getHexString();
      const top = pts((x) => -lo(x)), low = pts((x) => -hi(x)).reverse(), s = new THREE.Shape([...low.reverse(), ...top.reverse()].map(([x, z]) => new THREE.Vector2(x, z))); m.add('root', hex, new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false, curveSegments: 1 }), [0, 0, 0], [-PI / 2, 0, 0]);
    }
    this.mesh(m);
    const foam = new Maker(1), ridge: [number, number, number][] = []; for (let i = 0; i <= 24; i++) { const x = -H + 0.2 + (i / 24) * (H * 2 - 0.4); ridge.push([x, 0.08, border(x)]); } foam.tube('root', '#fff6e4', ridge, 0.065); for (let i = 0; i < 9; i++) { const x = -3.2 + i * 0.8; foam.ball('root', i % 2 ? a.light : b.light, 0.1 + (i % 3) * 0.035, [x, 0.08, border(x) + (i % 2 ? 0.2 : -0.2)], [1.4, 0.5, 1.1]); } this.mesh(foam, false);
    // Paint running over the front edge.
    const drip = new Maker(1); for (const [x, l] of [[-2.9, 0.5], [-2.35, 0.82], [-1.8, 0.4], [1.5, 0.62], [2.1, 0.95], [2.65, 0.45]] as const) drip.cap('root', a.base, 0.2, l, [x, -l / 2 + 0.02, H + 0.17]).ball('root', a.light, 0.06, [x - 0.07, -0.15, H + 0.36], [1, 1.9, 0.6]); this.mesh(drip);
    // The cave wall behind, open in the middle around a gate.
    const c = new Maker(0.9), G = ['#6d5c9c', '#7c6aad', '#5e4d8b', '#8a78bb'];
    const spike = (x: number, z: number, h: number, r: number, i: number) => c.add('root', G[i % 4], new THREE.ConeGeometry(r, h, 7, 1), [x, h / 2 - 0.05, z], [0.05, i, (i % 3 - 1) * 0.09]).rock('root', G[(i + 1) % 4], r * 0.7, [x + r * 0.6, 0.12, z + r * 0.5], [1.2, 0.8, 1], [i, i * 2, 0]);
    ([[-3.3, -3.2, 3.5, 0.72], [-2.5, -3.45, 2.6, 0.62], [3.2, -3.25, 3.1, 0.74], [2.45, -3.45, 3.7, 0.66], [-3.5, -2.1, 1.9, 0.5], [3.55, -2.0, 1.6, 0.48], [-3.6, -0.9, 0.9, 0.36], [3.62, 0.2, 0.8, 0.34]] as const).forEach(([x, z, h, r], i) => spike(x, z, h, r, i));
    c.both((s) => c.cyl('root', '#8a78bb', 0.36, 0.46, 2.3, [s * 1.35, 1.15, -3.2]).ring('root', '%#ffc845', 0.4, 0.06, [s * 1.35, 1.75, -3.2], [PI / 2, 0, 0]).cyl('root', '#a795d4', 0.48, 0.38, 0.28, [s * 1.35, 2.38, -3.2]).cyl('root', '#efe3c8', 0, 0.17, 0.75, [s * 0.95, 3.5, -3.2], [0, 0, -s * 0.6])).box('root', '#7c6aad', [3.5, 0.55, 0.85], [0, 2.75, -3.2], [0, 0, 0], 0.16).ball('root', '#a795d4', 0.62, [0, 3.05, -2.98], [1.15, 1, 0.8]).both((s) => c.ball('root', '*' + b.light, 0.14, [s * 0.25, 3.12, -2.5], [1.2, 0.9, 0.5])).box('root', '#1d1233', [2.1, 2.3, 0.2], [0, 1.2, -3.45], [0, 0, 0], 0.05);
    // Giant mushrooms on one side, crystals on the other.
    const shroom = (x: number, z: number, s: number, col: string) => { c.cyl('root', '#eadcf5', 0.13 * s, 0.22 * s, 1.1 * s, [x, 0.55 * s, z], [0, 0, 0.07]).lathe('root', col, [[0.05, 0.98], [0.62, 0.92], [0.68, 1.0], [0.52, 1.28], [0.25, 1.45], [0, 1.5]].map(([p, q]) => [p * s, q * s] as [number, number]), [x, 0, z]); for (let i = 0; i < 5; i++) { const q = i * 1.26 + x; c.ball('root', '#fff3dc', 0.1 * s, [x + cos(q) * 0.42 * s, 1.27 * s, z + sin(q) * 0.42 * s], [1, 0.6, 1]); } };
    shroom(-3.05, -1.35, 1.35, '#e2608b'); shroom(-3.25, 0.3, 0.72, '#f0964e'); shroom(3.15, 1.35, 0.8, '#9a6be6'); shroom(-2.35, -2.45, 0.9, '#9a6be6');
    const crystals = (x: number, z: number, col: string, n: number, s: number) => { for (let i = 0; i < n; i++) { const q = (i / n) * 6.28 + x, d = i ? 0.36 * s : 0; c.gem('root', i % 3 ? col : '*' + col, (0.17 + (i % 3) * 0.04) * s, (i ? 0.9 + (i % 3) * 0.25 : 1.8) * s, [x + cos(q) * d, 0.35 * s, z + sin(q) * d], [sin(q) * 0.5, 0, -cos(q) * 0.5]); } };
    crystals(3.2, -1.25, '#5fd9ff', 6, 0.95); crystals(2.35, -2.55, '#ff6ad5', 5, 0.8); crystals(-3.35, 1.5, '#5fd9ff', 4, 0.6);
    c.both((s) => c.cyl('root', '#7a5236', 0.07, 0.1, 1.2, [s * 3.45, 0.6, 3.3]).cyl('root', '%#a9a4c4', 0.22, 0.12, 0.26, [s * 3.45, 1.25, 3.3])); this.mesh(c);
    for (const s of [-1, 1]) { const f = new Maker(0.7); f.cyl('root', '*#ff7a26', 0, 0.27, 0.95, [0, 0.47, 0]).cyl('root', '*#ffc53a', 0, 0.18, 0.66, [0, 0.33, 0.1]).cyl('root', '*#fff6c9', 0, 0.1, 0.36, [0, 0.18, 0.17]); const q = this.mesh(f, false); q.position.set(s * 3.45, 1.36, 3.3); q.scale.setScalar(0.72); this.flames.push(q); }
    for (let i = 0; i < 7; i++) { const o = new Maker(0.6); o.ball('root', i % 2 ? a.light : b.light, 0.07 + (i % 3) * 0.03); this.orbs.push(this.mesh(o, false)); }
    const put = (card: CardId, p: Palette, x: number, z: number, yaw: number, size: number, off: number, fight: boolean, turn = 0) => { const q = puppet(card, p); q.root.position.set(x, 0.07, z); q.root.rotation.y = yaw; q.root.scale.setScalar(size); this.set!.add(q.root); this.shade(x, z, 0.75 * size * (fight ? 0.85 : 1.35)); this.cast.push({ p: q, card, yaw, turn, off, wind: 0.5, fight }); };
    put('tower', b, 1.75, -1.75, 0, 0.82, 0, false, -0.5); put('tower', a, -1.75, 1.95, 0, 0.82, 0, false, 2.6); put(foe, b, 0.98, -0.42, -0.72, 1.12, 1.6, true); put(you, a, -0.6, 0.95, 1.35, 1.22, 0, true);
  }

  shoot(r: THREE.WebGLRenderer, you: CardId, foe: CardId, a: Palette, b: Palette, t: number): void {
    const k = [you, foe, a.base, b.base].join(); if (k !== this.key) { this.key = k; this.build(you, foe, a, b); }
    for (const c of this.cast) {
      const q: Anim = restAnim(); q.t = t + c.off; q.swell = 1; q.turn = c.turn; if (c.fight) { const n = (t + c.off) % 3.2; if (n < c.wind) q.wind = n / c.wind; else if (n < c.wind + 0.65) q.rel = (n - c.wind) / 0.65; }
      c.p.reset(); pose(c.card, c.p.joints, q, false, c.card === 'tower'); c.p.apply();
    }
    this.flames.forEach((f, i) => { f.scale.y = 0.72 * (1 + sin(t * 11 + i * 2) * 0.13 + sin(t * 17) * 0.07); f.rotation.z = sin(t * 5 + i) * 0.13; });
    this.orbs.forEach((o, i) => { const q = (t * 0.16 + i / 7) % 1; o.position.set(-3 + ((i * 2.3) % 6), 0.3 + q * 3.6, border(i) + sin(t + i) * 0.5); o.scale.setScalar(sin(q * PI)); });
    this.set!.rotation.y = sin(t * 0.35) * 0.09; r.render(this.scene, this.cam);
  }
}
