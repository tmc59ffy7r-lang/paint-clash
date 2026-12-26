import * as THREE from 'three';
import type { Atlas, FxName } from './atlas';
import { wx, wz } from './camera';

const vert = (mode: string) => `
attribute vec3 aPos; attribute vec2 aSize; attribute float aAng; attribute vec4 aUv; attribute vec4 aCol; varying vec2 vUv; varying vec4 vCol; uniform vec2 uView;
void main() {
  vCol = aCol; vUv = aUv.xy + (position.xy + 0.5) * aUv.zw; float c = cos(aAng), s = sin(aAng); vec2 q = position.xy * aSize; q = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  ${mode === 'flat' ? 'gl_Position = projectionMatrix * viewMatrix * vec4(aPos + vec3(q.x, 0.0, q.y), 1.0);' : mode === 'face' ? 'vec4 p = viewMatrix * vec4(aPos, 1.0); p.xy += vec2(q.x, -q.y); p.z += 0.5; gl_Position = projectionMatrix * p;' : 'gl_Position = vec4((aPos.xy + q) / uView * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);'}
}`;
const frag = `uniform sampler2D uMap; varying vec2 vUv; varying vec4 vCol; void main() { vec4 t = texture2D(uMap, vUv); gl_FragColor = vec4(t.rgb * vCol.rgb, t.a) * vCol.a; if (gl_FragColor.a < 0.004) discard; }`;

/** A stack of flat pictures drawn in one go: lying on the floor, facing the camera, or pinned to the screen in pixels. */
export class Quads {
  readonly mesh: THREE.Mesh; private readonly geo = new THREE.InstancedBufferGeometry(); private readonly buf: Float32Array; private readonly ib: THREE.InstancedInterleavedBuffer; private n = 0;
  readonly view = { value: new THREE.Vector2(1, 1) };
  constructor(private readonly atlas: Atlas, mode: 'flat' | 'face' | 'screen', private readonly max: number, order: number) {
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.buf = new Float32Array(max * 14); this.ib = new THREE.InstancedInterleavedBuffer(this.buf, 14); this.ib.setUsage(THREE.DynamicDrawUsage);
    for (const [k, n, o] of [['aPos', 3, 0], ['aSize', 2, 3], ['aAng', 1, 5], ['aUv', 4, 6], ['aCol', 4, 10]] as const) this.geo.setAttribute(k, new THREE.InterleavedBufferAttribute(this.ib, n, o));
    const m = new THREE.ShaderMaterial({ uniforms: { uMap: { value: atlas.tex }, uView: this.view }, vertexShader: vert(mode), fragmentShader: frag, transparent: true, depthWrite: false, depthTest: mode !== 'screen', blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, polygonOffset: mode === 'flat', polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.mesh = new THREE.Mesh(this.geo, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
  }
  begin(): void { this.n = 0; }
  put(name: FxName, x: number, y: number, z: number, w: number, h: number, tint: number, alpha = 1, ang = 0): void {
    if (this.n >= this.max) return; const c = this.atlas.fx[name], b = this.buf; let o = this.n++ * 14;
    b[o++] = x; b[o++] = y; b[o++] = z; b[o++] = w; b[o++] = h; b[o++] = ang; b[o++] = c.u; b[o++] = c.v; b[o++] = c.du; b[o++] = c.dv; b[o++] = ((tint >> 16) & 255) / 255; b[o++] = ((tint >> 8) & 255) / 255; b[o++] = (tint & 255) / 255; b[o] = alpha;
  }
  end(): void { this.geo.instanceCount = this.n; this.ib.clearUpdateRanges(); this.ib.addUpdateRange(0, this.n * 14); this.ib.needsUpdate = true; }
  dispose(): void { this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

interface P { name: FxName; x: number; y: number; z: number; vx: number; vy: number; vz: number; g: number; life: number; max: number; size: number; grow: number; spin: number; fade: number; splat: boolean; tint: number; drag: number; stretch: boolean; /** Drifts from side to side, this far. */ sway: number; /** Lies on the floor. */ ground: boolean; angle: number }
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Pooled particles in tile coordinates with real height, so drops arc and land on the floor. Visual only. */
export class Fx {
  readonly floor: Quads; readonly air: Quads;
  private live: P[] = [];
  private pool: P[] = [];
  /** Lowered automatically on slow devices and with reduced motion. */
  density = 1;
  constructor(private readonly atlas: Atlas) { this.floor = new Quads(atlas, 'flat', 900, 2); this.air = new Quads(atlas, 'face', 900, 6); }
  get count(): number { return this.live.length; }
  add(name: FxName, x: number, y: number, o: Partial<P> & { alpha?: number }): void {
    if (this.live.length > 420) return; const p = this.pool.pop() ?? ({} as P);
    Object.assign(p, { name, x, y, z: 0, vx: 0, vy: 0, vz: 0, g: 0, life: 0.5, size: 0.4, grow: 0, spin: 0, fade: 0.4, splat: false, tint: 0xffffff, drag: 0, stretch: false, sway: 0, ground: false, angle: 0 }, o); p.max = p.life; this.live.push(p);
  }
  /** Between begin() and here the battle view adds its own markers to the same two layers. */
  update(dt: number): void {
    let n = 0;
    for (const p of this.live) {
      p.life -= dt; p.vz -= p.g * dt; const dr = Math.exp(-p.drag * dt); p.vx *= dr; p.vy *= dr; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.size += p.grow * dt;
      const landed = p.g > 0 && p.z <= 0 && p.vz < 0;
      if (p.life <= 0 || landed) { this.pool.push(p); if (landed && p.splat) this.add(('splat' + ((Math.random() * 3) | 0)) as FxName, p.x, p.y, { size: p.size * 2.6, life: 0.7, fade: 0.7, tint: p.tint, ground: true, angle: rnd(0, 6), alpha: 0.9 }); continue; }
      this.live[n++] = p; const age = p.max - p.life, w = Math.max(0, p.size * (p.sway ? Math.min(1, age * 7) : 1)), h = w * this.atlas.fx[p.name].asp, a = Math.min(1, p.life / (p.max * p.fade)); p.angle += p.spin * dt;
      if (p.ground) this.floor.put(p.name, wx(p.x), 0.03, wz(p.y), w, h, p.tint, a, p.angle);
      else this.air.put(p.name, wx(p.x) + (p.sway ? Math.sin(age * 5.5) * p.sway : 0), p.z, wz(p.y), w, h, p.tint, a, p.stretch ? Math.atan2(p.vx, -(p.vy * 0.8 - p.vz * 0.55) || 0.001) : p.angle);
    }
    this.live.length = n;
  }
  clear(): void { this.pool.push(...this.live); this.live.length = 0; }

  // ---- recipes
  splash(x: number, y: number, color: number, power: number, n: number): void {
    n = Math.ceil(n * this.density);
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2), v = rnd(0.5, 1) * power;
      this.add(Math.random() < 0.6 ? 'drop' : 'dot', x, y, { vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.8, vz: rnd(3, 6) * Math.sqrt(power / 2.5), g: 19, size: rnd(0.22, 0.5), life: 2, fade: 0.05, splat: Math.random() < 0.6, tint: color, z: 0.2, stretch: true });
    }
  }
  splat(x: number, y: number, r: number, color: number, life = 1): void { this.add(('splat' + ((Math.random() * 3) | 0)) as FxName, x, y, { size: r * 1.7, grow: r * 0.8, life, fade: 0.8, tint: color, ground: true, angle: rnd(0, 6) }); }
  ring(x: number, y: number, r: number, color: number, life = 0.35, ground = true): void { this.add('ring', x, y, { size: r * 0.7, grow: (r * 1.5) / life, life, fade: 1, tint: color, ground }); }
  hit(x: number, y: number, z: number, big: boolean): void {
    this.add('spark', x, y, { z, size: big ? 1.6 : 0.9, grow: big ? 5 : 3, life: 0.13, fade: 0.6, angle: rnd(0, 6) });
    for (let i = 0; i < (big ? 7 : 3) * this.density; i++) { const a = rnd(0, 6.3), v = rnd(3, big ? 8 : 5); this.add('dot', x, y, { z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, size: rnd(0.1, 0.2), life: rnd(0.15, 0.3), drag: 5, tint: 0xfff0b8 }); }
  }
  /** Drops thrown in one direction: shows where a blow came from. */
  spray(x: number, y: number, dx: number, dy: number, color: number, n: number): void {
    n = Math.ceil(n * this.density);
    for (let i = 0; i < n; i++) { const v = rnd(1.8, 5), s = rnd(-1.3, 1.3); this.add('drop', x, y, { vx: dx * v - dy * s, vy: (dy * v + dx * s) * 0.8, vz: rnd(2.5, 5.5), g: 19, size: rnd(0.2, 0.42), life: 2, fade: 0.05, splat: Math.random() < 0.5, tint: color, z: 0.5, stretch: true }); }
  }
  /** A character is defeated: white pop, a burst of its paint, falling bits, and its spirit floats away. "size" 1 is a normal fighter. */
  defeat(x: number, y: number, color: number, pale: number, size: number, /** Walls break into stones instead of leaving a spirit. */ stone = false): void {
    this.add('glow', x, y, { z: 0.6 * size, size: 2.4 * size, grow: 5 * size, life: 0.2, fade: 1 }); this.ring(x, y, 1.1 * size, 0xffffff, 0.32); this.ring(x, y, 1.6 * size, color, 0.5);
    this.splat(x, y, 1.5 * size, color, 1.5); this.splash(x, y, color, 3.2 * size, 9 * size); this.puff(x, y, 4 * size, 0.85 * size);
    if (size > 0.6) for (let i = 0; i < 7 * size * this.density; i++) { const a = rnd(0, 6.3), v = rnd(2, 4.5); this.add('white', x, y, { z: 0.6, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, vz: rnd(3, 6.5), g: 16, size: rnd(0.14, 0.26), spin: rnd(-14, 14), life: 1.3, fade: 0.3, tint: i % 2 ? color : pale }); }
    if (stone) { for (let i = 0; i < 22 * this.density; i++) { const a = rnd(0, 6.3), v = rnd(1.5, 5); this.add('white', x, y, { z: rnd(0.4, 3), vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, vz: rnd(2, 8), g: 18, size: rnd(0.25, 0.6), spin: rnd(-9, 9), life: 1.5, fade: 0.25, tint: i % 3 ? 0xc3c8da : 0x868ca8 }); } this.puff(x, y, 16, 2.2, 0xe9e4ee); this.stars(x, y - 1, 1.6, 8, 0xffffff); return; }
    const q = Math.max(0.8, size); this.add('ghost', x, y, { z: 0.7 * q, vz: 1.6, size: 1.35 * q, life: 1.5, fade: 0.3, tint: 0xffffff, sway: 0.16 * q, alpha: 1 }); this.stars(x, y - 0.6 * size, 0.8 * size, 4 * size, 0xffffff);
  }
  /** Enemy ground lashing out. */
  lash(x: number, y: number, color: number, size: number): void { this.add('tongue', x, y, { z: size * 0.25, vz: 1.6, size: size * 0.8, grow: size * 1.6, life: 0.26, fade: 0.55, tint: color, angle: rnd(-0.3, 0.3) }); }
  crack(x: number, y: number, size: number): void { this.add('crack', x, y, { size, grow: 0.5, life: 0.6, fade: 0.7, ground: true, angle: rnd(0, 6) }); }
  /** Ground won: arrows push on in the direction of the attack. */
  surge(x: number, y: number, dx: number, dy: number, color: number): void {
    const a = Math.atan2(dx, -dy);
    for (let i = 0; i < 2; i++) this.add('chev', x + dx * i * 0.55, y + dy * i * 0.55, { vx: dx * 1.8, vy: dy * 1.8, size: 0.85 - i * 0.12, life: 0.42 + i * 0.1, fade: 0.8, angle: a, tint: i ? color : 0xffffff });
  }
  stars(x: number, y: number, r: number, n: number, color: number): void { for (let i = 0; i < n * this.density; i++) { const a = rnd(0, 6.3), q = Math.sqrt(Math.random()) * r; this.add('star', x + Math.cos(a) * q, y + Math.sin(a) * q, { size: 0.05, grow: rnd(0.8, 1.8), life: rnd(0.3, 0.8), z: rnd(0, 0.5), vz: rnd(0.3, 1), spin: rnd(-2, 2), fade: 0.7, tint: color }); } }
  puff(x: number, y: number, n: number, size: number, color = 0xffffff): void { for (let i = 0; i < n * this.density; i++) { const a = rnd(0, 6.3), v = rnd(1, 2.6); this.add('puff', x, y, { vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, vz: rnd(0, 1), size: size * rnd(0.6, 1), grow: 1.2, drag: 4, life: rnd(0.25, 0.5), fade: 1, tint: color }); } }
  confetti(cols: number, colors: number[]): void { for (let i = 0; i < 5; i++) this.add('white', rnd(0, cols), 0, { z: rnd(0, 3), vy: rnd(4, 9), vx: rnd(-1.5, 1.5), size: rnd(0.25, 0.45), spin: rnd(-9, 9), life: rnd(2, 3.4), fade: 0.2, tint: colors[(Math.random() * colors.length) | 0] }); }
}
