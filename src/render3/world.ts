import * as THREE from 'three';
import { COLS, ROWS } from '../sim/match';
import { Maker, toyMaterial, type V3 } from './mesh';
import type { Palette } from '../render/pen';
import { lookOf, type Look } from './looks';

const HX = COLS / 2, HZ = ROWS / 2;
/** Repeatable random numbers, so a place looks the same every time. */
function dice(seed: number): () => number { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

const flow = `varying vec2 vUv; uniform float uTime; uniform vec3 uLow; uniform vec3 uMid; uniform vec3 uHot;
float hash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() { vec2 p = vUv; float a = noise(p * vec2(0.9, 0.5) + vec2(0.0, uTime * 0.35)), b = noise(p * vec2(2.1, 1.1) + vec2(a * 1.6, uTime * 0.6)), k = a * 0.55 + b * 0.55;
  vec3 c = mix(uLow, uMid, smoothstep(0.25, 0.6, k)); c = mix(c, uHot, smoothstep(0.62, 0.86, k)); gl_FragColor = vec4(c, 1.0); }`;

/** The land around the field: a stone rim, two streams, and whatever belongs to this arena, all the way to the edge of the screen. The arena itself is described in looks.ts. */
export class World {
  readonly root = new THREE.Group();
  private readonly time = { value: 0 };
  private readonly flames: THREE.Mesh[] = [];
  /** Where sparks rise from, in tiles. */
  readonly vents: [number, number, number][] = [];
  private readonly parts: { dispose(): void }[] = [];

  readonly look: Look;
  constructor(pals: [Palette, Palette], arena: string) {
    this.look = lookOf(arena); this.terrain(); this.rim(pals); this.streams();
    const m = new Maker(0.7); this.look.dress({ m, rnd: dice(97), pals, flame: (x, y, z, s) => this.flame(x, y, z, s), vent: (x, z, y) => this.vents.push([x + HX, z + HZ, y]) }); this.add(m);
  }

  private add(m: Maker, shadow = true): THREE.Mesh { const g = m.build(), mat = toyMaterial(this.look.light.back); mat.fx.power.value = 0.28; const q = new THREE.Mesh(g, mat); q.castShadow = shadow; q.receiveShadow = true; this.root.add(q); this.parts.push(g, mat); return q; }

  /** Uneven ground below arena level, rising into walls far away. */
  private terrain(): void {
    const g = new THREE.PlaneGeometry(110, 90, 88, 72).rotateX(-Math.PI / 2).toNonIndexed(), p = g.getAttribute('position'), col: number[] = [], rnd = (x: number, z: number) => { const v = Math.sin(x * 12.98 + z * 78.23) * 43758.5; return v - Math.floor(v); };
    const A = new THREE.Color(this.look.land[0]), B = new THREE.Color(this.look.land[1]), C = new THREE.Color(this.look.land[2]), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), ox = Math.max(0, Math.abs(x) - HX), oz = Math.max(0, Math.abs(z) - HZ), off = Math.hypot(ox, oz), r = rnd(Math.round(x * 4), Math.round(z * 4));
      p.setY(i, off < 1.2 ? -0.7 : -0.7 + r * 0.55 + Math.pow(Math.max(0, off - 7), 1.25) * 0.42 * this.look.rise * (0.6 + r * 0.8));
      if (off > 0.4) { p.setX(i, x + (r - 0.5) * 0.7); p.setZ(i, z + (rnd(z, x) - 0.5) * 0.7); }
    }
    g.computeVertexNormals();
    for (let i = 0; i < p.count; i += 3) { const r = rnd(i, 3), y = p.getY(i); c.copy(A).lerp(y > 1 ? B : C, r * 0.8); for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), q = new THREE.Mesh(g, m); q.receiveShadow = true; this.root.add(q); this.parts.push(g, m);
  }

  /** Low wall of fitted stones. Lamps in the owner's color stand on it, so each half has a home. */
  private rim(pals: [Palette, Palette]): void {
    const m = new Maker(0.7), rnd = dice(41), { stones: S, base, trim } = this.look.wall;
    m.box('root', base, [COLS + 1.7, 0.9, ROWS + 1.7], [0, -0.475, 0], [0, 0, 0], 0.1);
    const stone = (x: number, z: number, lx: number, lz: number) => { const h = 0.3 + rnd() * 0.16; m.box('root', S[(rnd() * 4) | 0], [lx, h + 0.3, lz], [x, h / 2 - 0.15, z], [0, (rnd() - 0.5) * 0.07, 0], 0.1); };
    for (const s of [-1, 1]) {
      for (let z = -HZ - 0.3; z < HZ + 0.3;) { const l = 0.95 + rnd() * 0.75; stone(s * (HX + 0.36), Math.min(z + l / 2, HZ + 0.2), 0.62, l - 0.05); z += l; }
      for (let x = -HX; x < HX;) { const l = 0.95 + rnd() * 0.75; stone(Math.min(x + l / 2, HX - 0.3), s * (HZ + 0.34), l - 0.05, 0.6); x += l; }
    }
    // Lamp posts with a crystal in the team color.
    const lamp = (x: number, z: number, pal: Palette, big: boolean) => { const k = big ? 1.25 : 0.85; m.cyl('root', S[2], 0.42 * k, 0.52 * k, 0.5 * k, [x, 0.22 * k, z]).cyl('root', S[0], 0.3 * k, 0.36 * k, 0.5 * k, [x, 0.66 * k, z]).ring('root', '%' + trim, 0.31 * k, 0.05 * k, [x, 0.9 * k, z], [Math.PI / 2, 0, 0]).gem('root', '*' + pal.light, 0.2 * k, 0.8 * k, [x, 1.28 * k, z]).gem('root', pal.base, 0.12 * k, 0.45 * k, [x + 0.2 * k, 1.02 * k, z + 0.1], [0, 0, -0.5]); this.vents.push([x + HX, z + HZ, 1.5 * k]); };
    for (const s of [-1, 1]) { lamp(s * (HX + 0.4), HZ + 0.35, pals[0], true); lamp(s * (HX + 0.4), -HZ - 0.35, pals[1], true); lamp(s * (HX + 0.4), 7, pals[0], false); lamp(s * (HX + 0.4), -7, pals[1], false); }
    this.add(m);
  }

  private flame(x: number, y: number, z: number, s: number): void {
    const m = new Maker(0.6), p = (h: number, r: number, c: string, dz: number): V3 | void => void m.cyl('root', c, 0, r, h, [0, h / 2, dz]); p(0.95, 0.27, '*#ff7a26', 0); p(0.66, 0.18, '*#ffc53a', 0.1); p(0.36, 0.1, '*#fff6c9', 0.17);
    const f = this.add(m, false); f.position.set(x, y, z); f.scale.setScalar(s); this.flames.push(f); this.vents.push([x + HX, z + HZ, y + 0.5 * s]);
  }
  /** Two streams run along the arena and join behind it. */
  private streams(): void {
    const mat = new THREE.ShaderMaterial({ uniforms: { uTime: this.time, uLow: { value: new THREE.Vector3(...this.look.flow[0]) }, uMid: { value: new THREE.Vector3(...this.look.flow[1]) }, uHot: { value: new THREE.Vector3(...this.look.flow[2]) } }, vertexShader: 'varying vec2 vUv; void main() { vUv = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: flow });
    const strip = (pts: [number, number][], w: number) => { const pos: number[] = [], ix: number[] = []; pts.forEach(([x, z], i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, k = w * (1 + Math.sin(i * 1.9) * 0.16); pos.push(x - (dz / l) * k, 0, z + (dx / l) * k, x + (dz / l) * k, 0, z - (dx / l) * k); if (i) { const q = i * 2; ix.push(q - 2, q - 1, q, q - 1, q + 1, q, q - 2, q, q - 1, q - 1, q, q + 1); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); const q = new THREE.Mesh(g, mat); q.position.y = -0.24; this.root.add(q); this.parts.push(g); };
    for (const s of [-1, 1]) { const pts: [number, number][] = []; for (let i = 0; i <= 26; i++) { const z = 22 - i * 1.6; pts.push([s * (HX + 3.5 + Math.sin(i * 0.8) * 0.4), z]); } strip(pts, 1.05); for (const z of [-15, -9, -2, 5, 11]) this.vents.push([HX + s * (HX + 3.5), z + HZ, 0]); }
    strip([[-30, -HZ - 3], [-20, -HZ - 3.4], [-12.6, -HZ - 3.1], [-6, -HZ - 3.3], [0, -HZ - 3.1], [6, -HZ - 3.3], [12.6, -HZ - 3.1], [20, -HZ - 3.4], [30, -HZ - 3]], 0.7); this.parts.push(mat);
  }
  update(t: number): void { this.time.value = t * (this.look.pace / 0.6); this.flames.forEach((f, i) => { const a = Math.sin(t * 11 + i * 2.1) * 0.12 + Math.sin(t * 17 + i) * 0.07; f.scale.y = f.scale.x * (1 + a); f.rotation.z = Math.sin(t * 5 + i * 1.3) * 0.12; }); }
  dispose(): void { for (const p of this.parts) p.dispose(); this.root.removeFromParent(); }
}
