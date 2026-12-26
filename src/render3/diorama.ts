import * as THREE from 'three';
import type { CardId } from '../data';
import type { Palette } from '../render/pen';
import { restAnim, type Anim } from './anim';
import { light, puppet, surroundings } from './library';
import { Maker, outlineMaterial, toyMaterial, type Puppet } from './mesh';
import { pose } from './models';

const { sin, cos, PI } = Math;
/** Where the two paints meet, from back to front. */
const border = (z: number) => sin(z * 1.5 + 0.4) * 0.26 + sin(z * 3.7) * 0.1;
/** Half width and half depth of the hill. */
const RX = 4.5, RZ = 2.7;
interface Actor { p: Puppet; card: CardId; yaw: number; turn: number; off: number; wind: number; fight: boolean }

/** The hilltop in the middle of the home screen: your first fighter and a rival where the two paints meet, with towers, banners and fire behind them. The landscape around it is painted (ui/vista.ts). */
export class Diorama {
  private readonly scene = new THREE.Scene(); private readonly cam = new THREE.PerspectiveCamera(20, 1, 1, 80);
  private readonly cast: Actor[] = []; private readonly flames: THREE.Mesh[] = []; private readonly orbs: THREE.Mesh[] = []; private readonly cloth: THREE.Group[] = []; private set: THREE.Group | null = null; private key = '';
  constructor(r: THREE.WebGLRenderer) { this.scene.environment = surroundings(r); this.scene.environmentIntensity = 0.7; light(this.scene);
    // The low sun stands behind the hill and puts a burning edge on everything.
    for (const x of [-5, 5]) { const q = new THREE.DirectionalLight('#ff8a3c', 2.6); q.position.set(x, 4.5, -9); this.scene.add(q); } }

  private mesh(m: Maker, outlined = true): THREE.Mesh { const g = m.build(), mat = toyMaterial('#c9b4ff'); mat.fx.power.value = 0.35; const q = new THREE.Mesh(g, mat); this.set!.add(q); if (outlined) this.set!.add(new THREE.Mesh(g, this.ink)); return q; }
  private readonly ink = outlineMaterial();
  private shade(x: number, z: number, r: number): void { const q = new THREE.Mesh(new THREE.CircleGeometry(r, 24).rotateX(-PI / 2), this.dark); q.position.set(x + 0.1, 0.075, z + 0.05); q.scale.z = 0.8; this.set!.add(q); }
  private readonly dark = new THREE.MeshBasicMaterial({ color: '#140a24', transparent: true, opacity: 0.34, depthWrite: false });

  private build(you: CardId, foe: CardId, a: Palette, b: Palette): void {
    if (this.set) { this.scene.remove(this.set); this.set.traverse((o) => { if (o instanceof THREE.Mesh && !(o instanceof THREE.SkinnedMesh)) { o.geometry.dispose(); if (o.material !== this.ink && o.material !== this.dark) (o.material as THREE.Material).dispose(); } }); }
    this.set = new THREE.Group(); this.scene.add(this.set); this.cast.length = this.flames.length = this.orbs.length = this.cloth.length = 0;
    const m = new Maker(1), S = ['#5b4a72', '#6b577f', '#4a3b62', '#7a6590'], edge = (q: number) => 1 + sin(q * 5 + 1) * 0.035 + sin(q * 11) * 0.03;
    // The hill: a ring of broken rock, and boulders that hang below its rim.
    for (let i = 0; i < 46; i++) { const q = (i / 46) * PI * 2, e = edge(q), front = Math.max(0, sin(q)), r = (0.42 + ((i * 7) % 5) * 0.07) * (1 - front * 0.12); m.rock('root', S[i % 4], r, [cos(q) * RX * e * 0.97, -0.36 - front * 0.1, sin(q) * RZ * e * 0.96], [1.2, 0.75, 1], [0, i * 1.7, 0]); if (front > 0.1) m.rock('root', S[(i + 2) % 4], r * 1.1, [cos(q) * RX * e * 0.84, -0.72 - front * 0.12, sin(q) * RZ * e * 0.86], [1.2, 1, 1], [i * 2, i, 1]); }
    // Two pools of paint that meet in a wavy line, in broad flagstones.
    for (const [side, p] of [[-1, a], [1, b]] as const) for (let ring = 0; ring < 3; ring++) { const pts: [number, number][] = [], k0 = ring / 3, k1 = (ring + 1) / 3, N = 26, at = (q: number, k: number): [number, number] => { const z = sin(q) * RZ * edge(q) * 0.97, bx = border(z), x = Math.abs(cos(q)) * RX * edge(q) * 0.97; return [bx + side * Math.max(0, x - side * bx) * k, z]; }; for (let i = 0; i <= N; i++) pts.push(at(-PI / 2 + (i / N) * PI, k1)); for (let i = N; i >= 0; i--) pts.push(at(-PI / 2 + (i / N) * PI, k0));
      const sh = new THREE.Shape((side > 0 ? pts : pts.reverse()).map(([x, z]) => new THREE.Vector2(x, -z))), hex = '#' + new THREE.Color(p.floor).lerp(new THREE.Color(p.floorDeep), ring === 1 ? 1 : 0.55 + ring * 0.1).getHexString(); m.add('root', hex, new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: false }), [0, 0, 0], [-PI / 2, 0, 0]); }
    this.mesh(m);
    const foam = new Maker(1), seam: [number, number, number][] = []; for (let i = 0; i <= 24; i++) { const z = -RZ * 0.93 + (i / 24) * RZ * 1.86; seam.push([border(z), 0.09, z]); } foam.tube('root', '#fff6e4', seam, 0.06); for (let i = 0; i < 9; i++) { const z = -2.2 + i * 0.55; foam.ball('root', i % 2 ? b.light : a.light, 0.09 + (i % 3) * 0.035, [border(z) + (i % 2 ? 0.2 : -0.2), 0.09, z], [1.1, 0.5, 1.4]); } this.mesh(foam);
    // Paint runs over the front rim.
    const drip = new Maker(1); for (const [q, l] of [[0.32, 0.5], [0.48, 0.95], [0.62, 0.6], [0.78, 0.8], [1.12, 0.45]] as const) for (const side of [-1, 1]) { const e = edge(side > 0 ? q : PI - q), x = side * cos(q) * RX * e, z = sin(q) * RZ * e; drip.cap('root', (side > 0 ? b : a).base, 0.17, l, [x, -l / 2 + 0.04, z + 0.1]).ball('root', (side > 0 ? b : a).light, 0.05, [x - 0.05, -0.12, z + 0.27], [1, 1.9, 0.6]); } this.mesh(drip);
    // What an army leaves lying around: crystals, shields, swords in the ground, fire bowls.
    const c = new Maker(0.9), crystals = (x: number, z: number, col: string, n: number, s: number) => { for (let i = 0; i < n; i++) { const q = (i / n) * 6.28 + x, d = i ? 0.36 * s : 0; c.gem('root', i % 3 ? col : '*' + col, (0.17 + (i % 3) * 0.04) * s, (i ? 0.9 + (i % 3) * 0.25 : 1.8) * s, [x + cos(q) * d, 0.35 * s, z + sin(q) * d], [sin(q) * 0.5, 0, -cos(q) * 0.5]); } };
    crystals(-3.9, 0.25, '#5fd9ff', 6, 0.8); crystals(3.95, 0.3, '#ff6ad5', 6, 0.8); crystals(0.55, -2.35, '#ffcf5a', 5, 0.6);
    const sword = (x: number, z: number, t: number, s: number) => c.box('root', '%#dfe4f2', [0.16 * s, 1.0 * s, 0.05 * s], [x, 0.45 * s, z], [0.1, 0.3, t], 0.02).box('root', '%#ffc845', [0.5 * s, 0.1 * s, 0.12 * s], [x - sin(t) * 0.98 * s, 0.98 * s, z + 0.1 * s], [0.1, 0.3, t], 0.03).cyl('root', '#6d3f2a', 0.05 * s, 0.05 * s, 0.3 * s, [x - sin(t) * 1.15 * s, 1.15 * s, z + 0.11 * s], [0.1, 0.3, t]).ball('root', '%#ffc845', 0.08 * s, [x - sin(t) * 1.33 * s, 1.33 * s, z + 0.13 * s]);
    sword(-2.75, 1.55, 0.3, 0.85); sword(3.0, 1.45, -0.32, 0.85); sword(-0.75, -2.2, -0.25, 0.8);
    c.both((s) => { const p = s < 0 ? a : b; c.cyl('root', '%' + p.base, 0.42, 0.42, 0.09, [s * 1.75, 0.2, 2.02], [0.42, 0, s * 0.35]).ring('root', '%#ffc845', 0.42, 0.055, [s * 1.75, 0.2, 2.02], [0.42 + PI / 2, 0, 0]).ball('root', '%#ffe07a', 0.13, [s * 1.75, 0.27, 2.08], [1, 0.8, 1]); });
    c.both((s) => { for (const q of [-0.32, 0.32]) c.cyl('root', '%#5a4a6e', 0.035, 0.05, 1.0, [s * 3.75 + q * 0.7, 0.42, 1.25], [0, 0, -q * 0.6]); c.lathe('root', '%#b98a3a', [[0.05, 0.82], [0.3, 0.9], [0.4, 1.08], [0.34, 1.09]], [s * 3.75, 0, 1.25]); }); this.mesh(c);
    // Banners that move in the wind.
    for (const s of [-1, 1] as const) { const p = s < 0 ? a : b, f = new Maker(1); f.cyl('root', '#4a2c22', 0.06, 0.08, 4.6, [0, 2.2, 0]).ball('root', '%#ffc845', 0.14, [0, 4.55, 0], [1, 1.5, 1]).cyl('root', '%#ffc845', 0.045, 0.045, 1.5, [s * 0.62, 4.2, 0], [0, 0, PI / 2]); const pole = this.mesh(f); pole.position.set(s * 1.95, 0, -2.05); const last = this.set!.children[this.set!.children.length - 1]; last.position.copy(pole.position); const cl = new Maker(1); cl.plate('root', p.base, [[0, 0], [1.15, 0], [1.15, -1.75], [0.575, -2.2], [0, -1.75]], 0.05).plate('root', p.light, [[0.575, -0.45], [0.86, -0.95], [0.575, -1.4], [0.29, -0.95]], 0.09).box('root', p.dark, [1.15, 0.12, 0.09], [0.575, -0.16, 0], [0, 0, 0], 0.03); const n = this.set!.children.length, cloth = this.mesh(cl); const g = new THREE.Group(); for (const o of this.set!.children.slice(n)) g.add(o); void cloth; g.position.set(s * 1.95 + (s < 0 ? -1.2 : 0.05), 4.2, -2.05); this.set!.add(g); this.cloth.push(g); }
    for (const s of [-1, 1]) { const f = new Maker(0.7); f.cyl('root', '*#ff7a26', 0, 0.27, 0.95, [0, 0.47, 0]).cyl('root', '*#ffc53a', 0, 0.18, 0.66, [0, 0.33, 0.1]).cyl('root', '*#fff6c9', 0, 0.1, 0.36, [0, 0.18, 0.17]); const q = this.mesh(f, false); q.position.set(s * 3.75, 1.02, 1.25); q.scale.setScalar(0.8); this.flames.push(q); }
    for (let i = 0; i < 7; i++) { const o = new Maker(0.6); o.ball('root', i % 2 ? a.light : b.light, 0.07 + (i % 3) * 0.03); this.orbs.push(this.mesh(o, false)); }
    const put = (card: CardId, p: Palette, x: number, z: number, yaw: number, size: number, off: number, fight: boolean, turn = 0) => { const q = puppet(card, p); q.root.position.set(x, 0.07, z); q.root.rotation.y = yaw; q.root.scale.setScalar(size); this.set!.add(q.root); this.shade(x, z, 0.75 * size * (fight ? 0.85 : 1.35)); this.cast.push({ p: q, card, yaw, turn, off, wind: 0.5, fight }); };
    put('tower', a, -3.15, -1.15, 0, 0.84, 0, false, 2.2); put('tower', b, 3.15, -1.15, 0, 0.84, 0, false, -2.2); put(foe, b, 1.32, 0.35, -0.95, 1.42, 1.6, true); put(you, a, -1.32, 0.45, 0.95, 1.5, 0, true);
  }

  shoot(r: THREE.WebGLRenderer, w: number, h: number, you: CardId, foe: CardId, a: Palette, b: Palette, t: number): void {
    const k = [you, foe, a.base, b.base].join(); if (k !== this.key) { this.key = k; this.build(you, foe, a, b); }
    for (const c of this.cast) {
      const q: Anim = restAnim(); q.t = t + c.off; q.swell = 1; q.turn = c.turn; if (c.fight) { const n = (t + c.off) % 3.2; if (n < c.wind) q.wind = n / c.wind; else if (n < c.wind + 0.65) q.rel = (n - c.wind) / 0.65; }
      c.p.reset(); pose(c.card, c.p.joints, q, false, c.card === 'tower'); c.p.apply();
    }
    this.flames.forEach((f, i) => { f.scale.y = 0.8 * (1 + sin(t * 11 + i * 2) * 0.13 + sin(t * 17) * 0.07); f.rotation.z = sin(t * 5 + i) * 0.13; });
    this.orbs.forEach((o, i) => { const q = (t * 0.22 + i / 7) % 1; o.position.set(sin(i * 2.4 + t * 0.5) * 0.9, 0.6 + q * 3.4, 0.4 + cos(i * 1.9) * 0.6); o.scale.setScalar(sin(q * PI) * 0.9); });
    this.cloth.forEach((c, i) => { c.rotation.set(sin(t * 1.7 + i) * 0.07, sin(t * 1.3 + i * 2) * 0.2, sin(t * 2.1 + i) * 0.025); });
    // Wide or narrow, the whole hill has to fit.
    const fit = Math.max(1, 1.02 / (w / h)), sway = sin(t * 0.3) * 0.045, d = 25.5 * fit; this.cam.aspect = w / h; this.cam.position.set(sin(sway) * d, 1.35 + 7.4 * fit, cos(sway) * d); this.cam.lookAt(0, 1.75, 0); this.cam.updateProjectionMatrix(); r.render(this.scene, this.cam);
  }
}
