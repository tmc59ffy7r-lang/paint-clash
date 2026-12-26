import * as THREE from 'three';
import { COLS, ROWS } from '../sim/match';
import { Maker, toyMaterial, type V3 } from './mesh';
import type { Palette } from '../render/pen';

const HX = COLS / 2, HZ = ROWS / 2;
/** Repeatable random numbers, so the cave looks the same every time. */
function dice(seed: number): () => number { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

const flow = `varying vec2 vUv; uniform float uTime; uniform vec3 uLow; uniform vec3 uMid; uniform vec3 uHot;
float hash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() { vec2 p = vUv; float a = noise(p * vec2(0.9, 0.5) + vec2(0.0, uTime * 0.35)), b = noise(p * vec2(2.1, 1.1) + vec2(a * 1.6, uTime * 0.6)), k = a * 0.55 + b * 0.55;
  vec3 c = mix(uLow, uMid, smoothstep(0.25, 0.6, k)); c = mix(c, uHot, smoothstep(0.62, 0.86, k)); gl_FragColor = vec4(c, 1.0); }`;

/** The cave around the arena: stone rim, burning streams, crystals, giant mushrooms, torches and rock all the way to the edge of the screen. */
export class World {
  readonly root = new THREE.Group();
  private readonly time = { value: 0 };
  private readonly flames: THREE.Mesh[] = [];
  /** Where sparks rise from, in tiles. */
  readonly vents: [number, number, number][] = [];
  private readonly parts: { dispose(): void }[] = [];

  constructor(pals: [Palette, Palette]) { this.terrain(); this.rim(pals); this.cave(pals); this.streams(); }

  private add(m: Maker, shadow = true): THREE.Mesh { const g = m.build(), mat = toyMaterial('#b79bff'); mat.fx.power.value = 0.28; const q = new THREE.Mesh(g, mat); q.castShadow = shadow; q.receiveShadow = true; this.root.add(q); this.parts.push(g, mat); return q; }

  /** Uneven dark rock below arena level, rising into walls far away. */
  private terrain(): void {
    const g = new THREE.PlaneGeometry(110, 90, 88, 72).rotateX(-Math.PI / 2).toNonIndexed(), p = g.getAttribute('position'), col: number[] = [], rnd = (x: number, z: number) => { const v = Math.sin(x * 12.98 + z * 78.23) * 43758.5; return v - Math.floor(v); };
    const A = new THREE.Color('#3b2f5c'), B = new THREE.Color('#5a4680'), C = new THREE.Color('#2a2145'), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), ox = Math.max(0, Math.abs(x) - HX), oz = Math.max(0, Math.abs(z) - HZ), off = Math.hypot(ox, oz), r = rnd(Math.round(x * 4), Math.round(z * 4));
      p.setY(i, off < 1.2 ? -0.7 : -0.7 + r * 0.55 + Math.pow(Math.max(0, off - 7), 1.25) * 0.42 * (0.6 + r * 0.8));
      if (off > 0.4) { p.setX(i, x + (r - 0.5) * 0.7); p.setZ(i, z + (rnd(z, x) - 0.5) * 0.7); }
    }
    g.computeVertexNormals();
    for (let i = 0; i < p.count; i += 3) { const r = rnd(i, 3), y = p.getY(i); c.copy(A).lerp(y > 1 ? B : C, r * 0.8); for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), q = new THREE.Mesh(g, m); q.receiveShadow = true; this.root.add(q); this.parts.push(g, m);
  }

  /** Low wall of fitted stones. Lamps in the owner's color stand on it, so each half has a home. */
  private rim(pals: [Palette, Palette]): void {
    const m = new Maker(0.7), rnd = dice(41), S = ['#8478a8', '#9387b8', '#756999', '#a195c4'];
    m.box('root', '#4c4170', [COLS + 1.7, 0.9, ROWS + 1.7], [0, -0.475, 0], [0, 0, 0], 0.1);
    const stone = (x: number, z: number, lx: number, lz: number) => { const h = 0.3 + rnd() * 0.16; m.box('root', S[(rnd() * 4) | 0], [lx, h + 0.3, lz], [x, h / 2 - 0.15, z], [0, (rnd() - 0.5) * 0.07, 0], 0.1); };
    for (const s of [-1, 1]) {
      for (let z = -HZ - 0.3; z < HZ + 0.3;) { const l = 0.95 + rnd() * 0.75; stone(s * (HX + 0.36), Math.min(z + l / 2, HZ + 0.2), 0.62, l - 0.05); z += l; }
      for (let x = -HX; x < HX;) { const l = 0.95 + rnd() * 0.75; stone(Math.min(x + l / 2, HX - 0.3), s * (HZ + 0.34), l - 0.05, 0.6); x += l; }
    }
    // Lamp posts with a crystal in the team color.
    const lamp = (x: number, z: number, pal: Palette, big: boolean) => { const k = big ? 1.25 : 0.85; m.cyl('root', '#5f5487', 0.42 * k, 0.52 * k, 0.5 * k, [x, 0.22 * k, z]).cyl('root', '#8478a8', 0.3 * k, 0.36 * k, 0.5 * k, [x, 0.66 * k, z]).ring('root', '%#ffc845', 0.31 * k, 0.05 * k, [x, 0.9 * k, z], [Math.PI / 2, 0, 0]).gem('root', '*' + pal.light, 0.2 * k, 0.8 * k, [x, 1.28 * k, z]).gem('root', pal.base, 0.12 * k, 0.45 * k, [x + 0.2 * k, 1.02 * k, z + 0.1], [0, 0, -0.5]); this.vents.push([x + HX, z + HZ, 1.5 * k]); };
    for (const s of [-1, 1]) { lamp(s * (HX + 0.4), HZ + 0.35, pals[0], true); lamp(s * (HX + 0.4), -HZ - 0.35, pals[1], true); lamp(s * (HX + 0.4), 7, pals[0], false); lamp(s * (HX + 0.4), -7, pals[1], false); }
    this.add(m);
  }

  private cave(pals: [Palette, Palette]): void {
    const m = new Maker(0.7), rnd = dice(97), G = ['#4a3c70', '#574a80', '#65578f', '#3f3363'];
    const spike = (x: number, z: number, h: number, r: number) => { const c = G[(rnd() * 4) | 0], t = (rnd() - 0.5) * 0.24; m.add('root', c, new THREE.ConeGeometry(r, h, 7, 1), [x, h / 2 - 0.9, z], [t, rnd() * 6, t]); m.rock('root', G[(rnd() * 4) | 0], r * 1.05, [x + r * 0.5, -0.4, z + r * 0.4], [1.2, 0.7, 1], [rnd() * 3, rnd() * 3, 0]); };
    const crystals = (x: number, z: number, c: string, n: number, s: number) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + rnd(), d = i ? 0.45 * s : 0; m.gem('root', i % 3 ? c : '*' + c, (0.16 + rnd() * 0.12) * s, (i ? 0.8 + rnd() * 0.7 : 1.9) * s, [x + Math.cos(a) * d, 0.2 * s, z + Math.sin(a) * d], [Math.sin(a) * 0.45 * (i ? 1 : 0), 0, -Math.cos(a) * 0.45 * (i ? 1 : 0)]); } m.rock('root', '#3f3363', 0.6 * s, [x, -0.45, z], [1.4, 0.6, 1.3]); };
    const shroom = (x: number, z: number, s: number, c: string) => { m.cyl('root', '#d9c8e8', 0.13 * s, 0.22 * s, 1.1 * s, [x, 0.55 * s - 0.6, z], [0, 0, 0.08]); m.lathe('root', c, [[0.05, 0.98], [0.62, 0.92], [0.66, 1.0], [0.5, 1.26], [0.24, 1.42], [0, 1.46]].map(([a, b]) => [a * s, b * s] as [number, number]), [x, -0.6, z]); for (let i = 0; i < 4; i++) { const q = i * 1.7; m.ball('root', '*#fff3c2', 0.075 * s, [x + Math.cos(q) * 0.38 * s, 1.26 * s - 0.6, z + Math.sin(q) * 0.38 * s], [1, 0.6, 1]); } };
    // Beside the arena: visible as wedges that widen towards the back.
    for (const s of [-1, 1]) {
      for (let i = 0; i < 26; i++) { const z = -20 + i * 1.45 + rnd(), x = s * (HX + 5.4 + rnd() * 3.5 + (i % 3)); spike(x, z, 1.8 + rnd() * 3.4, 0.7 + rnd() * 0.8); }
      crystals(s * (HX + 1.7), -9.6, '#ff6ad5', 6, 0.95); crystals(s * (HX + 1.8), 3.4, '#5fd9ff', 5, 0.75); shroom(s * (HX + 1.75), -3.4, 1.15, '#d9577f'); shroom(s * (HX + 2.3), -4.4, 0.75, '#e08a4a'); shroom(s * (HX + 1.7), 9.8, 0.9, '#8f62d9'); crystals(s * (HX + 5.2), -13, '#b18aff', 7, 1.6);
      for (let i = 0; i < 16; i++) m.rock('root', G[(rnd() * 4) | 0], 0.3 + rnd() * 0.45, [s * (HX + 1.1 + rnd() * 0.9), -0.45, -HZ + rnd() * ROWS], [1.2, 0.7, 1], [rnd() * 3, rnd() * 3, 0]);
    }
    // Behind the far end: a great gate with a grinning idol, and rock rising into the dark.
    for (let i = 0; i < 30; i++) { const x = -26 + i * 1.8 + rnd(), z = -HZ - 6.4 - rnd() * 5; if (Math.abs(x) > 5) spike(x, z, 3 + rnd() * 4.5, 1 + rnd()); }
    for (const s of [-1, 1]) { m.cyl('root', '#65578f', 0.75, 1, 4.6, [s * 3.7, 1.6, -HZ - 4.4]); m.cyl('root', '#8478a8', 1, 0.8, 0.5, [s * 3.7, 4.1, -HZ - 4.4]); m.ring('root', '%#ffc845', 0.8, 0.1, [s * 3.7, 2.8, -HZ - 4.4], [Math.PI / 2, 0, 0]); shroom(s * 6.6, -HZ - 2.2, 1.5, s > 0 ? '#d9577f' : '#8f62d9'); crystals(s * 8.4, -HZ - 2.4, '#5fd9ff', 6, 1.1); this.flame(s * 3.7, 4.4, -HZ - 4.4, 1.3); for (let i = 0; i < 5; i++) m.box('root', i & 1 ? '#5a4d84' : '#6b5d97', [1.35, 0.4, 0.9], [s * (0.72 + 0.02 * i), -0.3 - i * 0.02, -HZ - 1.2 - i * 0.95], [0, rnd() * 0.1, 0], 0.1); }
    m.box('root', '#574a80', [9.4, 1.1, 1.7], [0, 4.4, -HZ - 4.6], [0, 0, 0], 0.25).ball('root', '#a195c4', 1.25, [0, 4.8, -HZ - 3.9], [1.1, 1, 0.8]).both((s) => m.ball('root', '*' + pals[1].light, 0.27, [s * 0.46, 4.95, -HZ - 2.98], [1.2, 0.9, 0.5], [0, 0, s * 0.4]).cyl('root', '#efe3c8', 0, 0.3, 1.2, [s * 1.2, 5.7, -HZ - 4], [0, 0, -s * 0.6])).box('root', '#2a1c3f', [1.3, 0.36, 0.3], [0, 4.25, -HZ - 3.05], [0, 0, 0], 0.1); for (let i = 0; i < 5; i++) m.cyl('root', '#fff1d6', 0, 0.12, 0.3, [-0.48 + i * 0.24, 4.28, -HZ - 2.88], [Math.PI, 0, 0]);
    // In front, below the cards.
    for (let i = 0; i < 18; i++) { const x = -20 + i * 2.3 + rnd(); m.rock('root', G[(rnd() * 4) | 0], 0.8 + rnd() * 0.8, [x, -0.7, HZ + 2.4 + rnd() * 2.6], [1.2, 0.8, 1], [rnd() * 3, rnd() * 3, 0]); if (i % 4 === 1) crystals(x, HZ + 3.2, i % 8 === 1 ? '#5fd9ff' : '#ff6ad5', 5, 0.9); }
    // Torches along the sides.
    for (const s of [-1, 1]) for (const z of [-11.8, -0.2, 11.6]) { const x = s * (HX + 1.35); m.cyl('root', '#6a4630', 0.07, 0.1, 1.7, [x, 0.4, z], [0, 0, s * 0.1]).cyl('root', '%#8a86a5', 0.24, 0.12, 0.3, [x - s * 0.08, 1.32, z]); this.flame(x - s * 0.08, 1.45, z, 0.62); }
    this.add(m);
  }
  private flame(x: number, y: number, z: number, s: number): void {
    const m = new Maker(0.6), p = (h: number, r: number, c: string, dz: number): V3 | void => void m.cyl('root', c, 0, r, h, [0, h / 2, dz]); p(0.95, 0.27, '*#ff7a26', 0); p(0.66, 0.18, '*#ffc53a', 0.1); p(0.36, 0.1, '*#fff6c9', 0.17);
    const f = this.add(m, false); f.position.set(x, y, z); f.scale.setScalar(s); this.flames.push(f); this.vents.push([x + HX, z + HZ, y + 0.5 * s]);
  }
  /** Two burning streams run along the arena and join behind it. */
  private streams(): void {
    const mat = new THREE.ShaderMaterial({ uniforms: { uTime: this.time, uLow: { value: new THREE.Vector3(0.78, 0.2, 0.16) }, uMid: { value: new THREE.Vector3(1, 0.46, 0.12) }, uHot: { value: new THREE.Vector3(1, 0.86, 0.36) } }, vertexShader: 'varying vec2 vUv; void main() { vUv = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: flow });
    const strip = (pts: [number, number][], w: number) => { const pos: number[] = [], ix: number[] = []; pts.forEach(([x, z], i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, k = w * (1 + Math.sin(i * 1.9) * 0.16); pos.push(x - (dz / l) * k, 0, z + (dx / l) * k, x + (dz / l) * k, 0, z - (dx / l) * k); if (i) { const q = i * 2; ix.push(q - 2, q - 1, q, q - 1, q + 1, q, q - 2, q, q - 1, q - 1, q, q + 1); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); const q = new THREE.Mesh(g, mat); q.position.y = -0.24; this.root.add(q); this.parts.push(g); };
    for (const s of [-1, 1]) { const pts: [number, number][] = []; for (let i = 0; i <= 26; i++) { const z = 22 - i * 1.6; pts.push([s * (HX + 3.5 + Math.sin(i * 0.8) * 0.4), z]); } strip(pts, 1.05); for (const z of [-15, -9, -2, 5, 11]) this.vents.push([HX + s * (HX + 3.5), z + HZ, 0]); }
    strip([[-30, -HZ - 3], [-20, -HZ - 3.4], [-12.6, -HZ - 3.1], [-6, -HZ - 3.3], [0, -HZ - 3.1], [6, -HZ - 3.3], [12.6, -HZ - 3.1], [20, -HZ - 3.4], [30, -HZ - 3]], 0.7); this.parts.push(mat);
  }
  update(t: number): void { this.time.value = t; this.flames.forEach((f, i) => { const a = Math.sin(t * 11 + i * 2.1) * 0.12 + Math.sin(t * 17 + i) * 0.07; f.scale.y = f.scale.x * (1 + a); f.rotation.z = Math.sin(t * 5 + i * 1.3) * 0.12; }); }
  dispose(): void { for (const p of this.parts) p.dispose(); this.root.removeFromParent(); }
}
