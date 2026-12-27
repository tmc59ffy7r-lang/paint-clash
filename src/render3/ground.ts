import * as THREE from 'three';
import { COLS, ROWS, TILES } from '../sim/match';
import type { Palette } from '../render/pen';

const K = 3; // visual cells per tile
const W = COLS * K, H = ROWS * K, N = W * H;

const vertex = `
varying vec2 vTile;
#include <common>
#include <shadowmap_pars_vertex>
void main() {
  vTile = vec2(uv.x * ${COLS}.0, (1.0 - uv.y) * ${ROWS}.0);
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
}`;

const fragment = `
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
varying vec2 vTile;
uniform sampler2D uField;
uniform vec3 uA; uniform vec3 uAd; uniform vec3 uB; uniform vec3 uBd; 
uniform float uTime; uniform float uPlace; uniform float uCalm; uniform float uPattern;
const vec2 GRID = vec2(${COLS}.0, ${ROWS}.0);
const vec2 TEX = vec2(${W}.0, ${H}.0);
float hash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
// Smooth (B-spline) lookup: turns the logical squares into soft blobs with four texture reads.
vec4 field(vec2 tile) {
  vec2 p = tile * ${K}.0 - 0.5; vec2 i = floor(p), f = p - i;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0;
  vec2 w3 = f * f * f / 6.0, w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3, h0 = (i - 0.5 + w1 / g0 + 0.0) / TEX, h1 = (i + 1.5 + w3 / g1) / TEX;
  return (texture2D(uField, vec2(h0.x, h0.y)) * g0.x + texture2D(uField, vec2(h1.x, h0.y)) * g1.x) * g0.y
       + (texture2D(uField, vec2(h0.x, h1.y)) * g0.x + texture2D(uField, vec2(h1.x, h1.y)) * g1.x) * g1.y;
}
// Distance to the nearest edge between random plates, and the plate's own number.
vec2 plates(vec2 p) { vec2 n = floor(p), f = fract(p), mr = vec2(0.0); float md = 8.0, id = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)), c = n + g, r = g + vec2(hash(c), hash(c + 17.3)) * 0.85 - f; float d = dot(r, r); if (d < md) { md = d; mr = r; id = hash(c + 5.1); } }
  md = 8.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)), c = n + g, r = g + vec2(hash(c), hash(c + 17.3)) * 0.85 - f; if (dot(mr - r, mr - r) > 0.0001) md = min(md, dot(0.5 * (mr + r), normalize(r - mr))); }
  return vec2(md, id); }
float line(float d, float w) { return 1.0 - smoothstep(w * 0.4, w, d); }
// What lies under the paint. Every arena has its own; the paint keeps its color, so the two sides always read the same.
vec3 surface(vec3 col, vec3 deep, vec2 t, vec2 wob, vec2 fine) {
  vec3 lit = mix(col, vec3(1.0), 0.32);
  // Every second square is a little lighter: gives the eye a sense of distance without shouting "grid".
  vec2 ck = floor(t / 2.0); float chk = mod(ck.x + ck.y, 2.0);
#if FLOOR == 0
  // Mown meadow: broad bands, blades of grass and a few daisies.
  col = mix(col, lit, chk * 0.34); col = mix(col, deep, (1.0 - chk) * 0.1);
  float blade = noise(vec2(t.x * 7.0 + sin(t.y * 1.7) * 0.6, t.y * 1.7)); col = mix(col, deep, smoothstep(0.62, 0.8, blade) * 0.3); col = mix(col, lit, smoothstep(0.3, 0.14, blade) * 0.45);
  vec2 c = floor(t * 0.8), p = fract(t * 0.8) - vec2(0.3 + 0.4 * hash(c), 0.3 + 0.4 * hash(c + 9.0)); float r = length(p), pet = 0.085 + 0.03 * cos(atan(p.y, p.x) * 5.0); float has = step(0.86, hash(c + 3.0));
  col = mix(col, vec3(1.0), has * (1.0 - smoothstep(pet - 0.02, pet, r)) * 0.75); col = mix(col, vec3(1.0, 0.82, 0.25), has * (1.0 - smoothstep(0.03, 0.045, r)));
#elif FLOOR == 1
  // Sand: long ripples left by the wind, and flat stones half buried.
  col = mix(col, lit, chk * 0.16); float w = t.y * 7.5 + sin(t.x * 0.55 + noise(t * 0.35) * 6.0) * 2.4 + noise(t * 0.7) * 4.0, rip = sin(w), old = smoothstep(0.35, 0.65, noise(t * 0.4 + 21.0));
  col = mix(col, lit, smoothstep(0.1, 1.0, rip) * 0.3 * old); col = mix(col, deep, smoothstep(-0.1, -1.0, rip) * 0.3 * old);
  // Cracked dry earth where the wind has swept the sand away, and grains everywhere.
  vec2 v = plates(t * 1.05); col = mix(col, deep, line(v.x, 0.05) * (1.0 - old) * 0.6); col = mix(col, lit, v.y * (1.0 - old) * 0.34); float grain = hash(floor(t * 14.0)); col = mix(col, lit, step(0.93, grain) * 0.4); col = mix(col, deep, step(grain, 0.06) * 0.35);
#elif FLOOR == 2
  // Ice: great plates with white cracks and frost on top.
  vec2 v = plates(t * 0.42 + wob * 0.1); col = mix(col, lit, v.y * 0.5); col = mix(col, deep, line(v.x, 0.09) * 0.28); col = mix(col, vec3(1.0), line(v.x, 0.032) * 0.7);
  float scratch = noise(vec2((t.x + t.y) * 0.7, (t.x - t.y) * 9.0)); col = mix(col, vec3(1.0), smoothstep(0.74, 0.9, scratch) * 0.3); float frost = noise(t * 0.8 + 11.0) * 0.7 + noise(t * 4.0) * 0.3; col = mix(col, vec3(0.95, 0.99, 1.0), smoothstep(0.56, 0.85, frost) * 0.34);
#elif FLOOR == 3
  // Cooled lava: dark plates, still glowing in between.
  vec2 v = plates(t * 0.62 + wob * 0.16); col = mix(col, deep, 0.18 + v.y * 0.3); col = mix(col, lit, smoothstep(0.2, 0.5, v.x) * 0.22); col = mix(col, deep * 0.55, line(v.x, 0.1) * 0.75);
  float heat = 0.55 + 0.45 * sin(uTime * 1.3 + noise(t * 0.4) * 9.0) * uCalm; col = mix(col, vec3(1.0, 0.72, 0.28), line(v.x, 0.036) * heat * 0.85);
#elif FLOOR == 4
  // Old round stones in moss, and glowing spores.
  vec2 v = plates(t * 0.8 + wob * 0.25); float stone = smoothstep(0.05, 0.16, v.x); col = mix(mix(col, deep, 0.55), mix(col, lit, v.y * 0.42), stone); col = mix(col, lit, stone * (1.0 - smoothstep(0.16, 0.24, v.x)) * 0.3);
  float moss = noise(t * 2.6 + 4.0); col = mix(col, deep, smoothstep(0.55, 0.8, moss) * 0.3); vec2 c = floor(t * 0.9), p = fract(t * 0.9) - vec2(0.25 + 0.5 * hash(c), 0.25 + 0.5 * hash(c + 9.0)); float glow = 0.5 + 0.5 * sin(uTime * 1.8 + hash(c) * 30.0) * uCalm; col = mix(col, vec3(0.85, 1.0, 0.9), step(0.72, hash(c + 3.0)) * exp(-dot(p, p) * 160.0) * (0.35 + glow * 0.6));
#elif FLOOR == 5
  // Polished marble laid on its corner, with thin gold in the joints.
  vec2 q = vec2(t.x + t.y, t.x - t.y) / 2.8, id = floor(q), f = fract(q); float odd = mod(id.x + id.y, 2.0), j = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)); col = mix(col, lit, odd * 0.75); col = mix(col, deep, (1.0 - odd) * 0.08);
  float vein = abs(noise(t * 0.9 + hash(id) * 40.0 + fine * 1.5) - 0.5); col = mix(col, mix(vec3(1.0), deep, 1.0 - odd * 0.6), line(vein, 0.05) * 0.24); col = mix(col, deep, line(j, 0.05) * 0.3); col = mix(col, vec3(1.0, 0.87, 0.5), line(j, 0.028) * 0.85);
  float star = abs(f.x - 0.5) * abs(f.y - 0.5); col = mix(col, vec3(1.0, 0.87, 0.5), odd * (1.0 - smoothstep(0.0012, 0.0024, star)) * step(length(f - 0.5), 0.2) * 0.7);
#elif FLOOR == 6
  // Worn temple slabs in rows, some still carved, grass between them.
  float row = floor(t.y / 1.75); vec2 q = vec2(t.x / 2.6 + mod(row, 2.0) * 0.5 + hash(vec2(row, 2.0)) * 0.3, t.y / 1.75), id = floor(q), f = fract(q); vec2 e = min(f, 1.0 - f) * vec2(2.6, 1.75) + fine * 0.09; float j = min(e.x, e.y), tone = hash(id);
  col = mix(col, lit, tone * 0.5); col = mix(col, deep, (1.0 - tone) * 0.16); col = mix(col, lit, line(abs(j - 0.13), 0.05) * 0.35); col = mix(col, deep, line(j, 0.1) * 0.62);
  float ring = length((f - 0.5) * vec2(2.6, 1.75)), cut = max(line(abs(ring - 0.52), 0.05), max(line(abs(ring - 0.3), 0.045), line(ring, 0.1))); col = mix(col, deep, step(0.8, hash(id + 7.0)) * cut * 0.42); col = mix(col, deep, line(abs(noise(t * 0.7 + 30.0) - 0.5), 0.02) * 0.4);
#else
  // Night glass: fine rings and lines of a star map, with stars that twinkle.
  col = mix(col, deep, 0.12 + 0.2 * noise(t * 0.45)); col = mix(col, lit, chk * 0.1); vec2 q = fract(t / 6.0) - 0.5, id = floor(t / 6.0); float r = length(q) * 6.0; col = mix(col, vec3(1.0), (line(abs(r - 2.5), 0.05) * 0.4 + line(abs(r - 1.7), 0.035) * 0.28));
  float a = atan(q.y, q.x); col = mix(col, vec3(1.0), line(abs(sin(a * 4.0)) * r, 0.045) * step(1.7, r) * step(r, 2.5) * 0.35);
  for (int k = 0; k < 2; k++) { float z = k == 0 ? 1.1 : 2.3; vec2 c = floor(t * z), p = fract(t * z) - vec2(0.2 + 0.6 * hash(c), 0.2 + 0.6 * hash(c + 9.0)); float tw = 0.55 + 0.45 * sin(uTime * 2.2 + hash(c) * 40.0) * uCalm; float cross = exp(-abs(p.x) * 26.0) * exp(-abs(p.y) * 9.0) + exp(-abs(p.y) * 26.0) * exp(-abs(p.x) * 9.0); col = mix(col, vec3(1.0, 0.97, 0.88), clamp(step(k == 0 ? 0.8 : 0.72, hash(c + 3.0)) * cross * tw, 0.0, 0.9)); }
#endif
  return col;
}
void main() {
  vec2 t = vTile;
  vec2 wob = vec2(noise(t * 1.15), noise(t * 1.15 + 40.0)) - 0.5;
  vec2 fine = vec2(noise(t * 3.6 + 9.0), noise(t * 3.6 + 71.0)) - 0.5;
  // The border laps back and forth like two wet pools pushing at each other.
  vec2 lap = vec2(sin(uTime * 1.7 + t.y * 2.1), sin(uTime * 2.1 + t.x * 2.7)) * 0.055 * uCalm;
  vec2 q = t + wob * 0.95 + fine * 0.26 + lap;
  vec4 f = field(q);
  const float E = 0.16;
  vec2 grad = vec2(field(q + vec2(E, 0)).r - f.r, field(q + vec2(0, E)).r - f.r) / E;
  float d = f.r - 0.5;
  float side = smoothstep(-0.03, 0.03, d);
  float sharp = smoothstep(0.12, 0.5, length(grad));
  float edge = abs(d) / max(length(grad), 0.12);            // distance to the paint border, in tiles
  // Outer border: the paint stops just before the paper ends.
  vec2 inb = min(t, GRID - t); float rim = min(inb.x, inb.y) + (wob.x + fine.y * 0.8) * 0.55 - 0.12;

  vec3 col = mix(uB, uA, side), deep = mix(uBd, uAd, side);
  // Large soft pools make flat areas feel liquid.
  float pool = noise(t * 0.55 + 5.0) * 0.6 + noise(t * 1.4 + 2.0) * 0.4;
  col = mix(col, deep, smoothstep(0.35, 0.95, pool) * 0.26);
  // Team pattern, so color is never the only signal: brushed diagonals versus dots.
  float stripe = smoothstep(0.32, 0.5, abs(fract((t.x + t.y) * 0.62 + wob.x * 0.4) - 0.5));
  vec2 cell = fract((t + vec2(floor(mod(t.y * 0.9, 2.0)) * 0.55, 0.0)) * 0.9) - 0.5; float dots = 1.0 - smoothstep(0.13, 0.19, length(cell));
  float pat = mix(dots, stripe, side);
  col = mix(col, mix(vec3(1.0), deep, 0.55), pat * uPattern);

  col = surface(col, deep, t, wob, fine);
  // Meeting line and circle in the middle.
  float mid = abs(length(t - GRID * 0.5) - 3.0); col = mix(col, vec3(1.0), (1.0 - smoothstep(0.08, 0.15, mid)) * 0.3); col = mix(col, vec3(1.0), (1.0 - smoothstep(0.05, 0.11, abs(t.y - GRID.y * 0.5))) * 0.22 * step(3.0, length(t - GRID * 0.5)));
  col *= mix(0.93, 1.02, smoothstep(0.0, 26.0, t.y));

  // Wet edge: a raised bead of paint with a dark lip and a bright highlight.
  float bead = exp(-pow((edge - 0.2) / 0.13, 2.0)) * sharp;
  vec2 nrm = normalize(grad + 1e-5) * (side > 0.5 ? 1.0 : -1.0);
  float lit = dot(nrm, normalize(vec2(-0.45, -0.9)));
  col = mix(col, deep, bead * 0.55 * smoothstep(0.35, -0.7, lit));
  col = mix(col, vec3(1.0), bead * smoothstep(0.1, 1.0, lit) * 0.62);
  col = mix(mix(uAd, uBd, 0.5) * 0.62, col, max(smoothstep(0.02, 0.085, edge), 1.0 - sharp));
  // Scattered gloss flecks.
  float fleck = smoothstep(0.80, 0.86, noise(t * vec2(1.0, 2.3) + 17.0)) * smoothstep(0.3, 0.6, edge);
  col = mix(col, vec3(1.0), fleck * 0.11);
  // Ground under attack: the other color seeps through in growing, restless blotches, and the border there glows.
  float stress = clamp(f.a, 0.0, 1.0);
  float seep = noise(t * 1.7 + vec2(uTime * 0.4, -uTime * 0.3) * uCalm) * 0.8 + noise(t * 4.0 - uTime * 0.4 * uCalm) * 0.2;
  float leak = smoothstep(1.0 - stress * 0.72, 1.11 - stress * 0.72, seep + 0.12) * step(0.02, stress);
  col = mix(col, mix(uA, uB, side), leak * 0.92);
  float rimLeak = leak * (1.0 - leak) * 4.0;
  col = mix(col, vec3(1.0), rimLeak * 0.3);
  float hot = exp(-pow(edge / 0.34, 2.0)) * sharp * smoothstep(0.04, 0.5, stress);
  col = mix(col, vec3(1.0, 0.96, 0.78), hot * (0.42 + 0.25 * sin(uTime * 9.0 + (t.x + t.y) * 3.0) * uCalm));
  // Shine right after a tile changes color.
  col = mix(col, vec3(1.0), clamp(f.g, 0.0, 1.0) * (0.35 + 0.45 * noise(t * 2.5 + uTime * 2.0)));
  // Varnish: clear glossy coat with a moving reflection.
  float lock = smoothstep(0.35, 0.65, f.b);
  float sweep = pow(0.5 + 0.5 * sin((t.x * 0.8 - t.y * 1.1) + uTime * 3.2), 10.0);
  col = mix(col, vec3(1.0, 0.93, 0.62), lock * 0.24); col = mix(col, vec3(1.0), lock * sweep * 0.6);
  col = mix(col, vec3(1.0, 0.98, 0.85), exp(-pow((f.b - 0.5) / 0.13, 2.0)) * 0.85 * step(0.02, f.b));
  // While dragging a character: enemy ground is dimmed and hatched.
  float bad = (1.0 - side) * uPlace;
  float hatch = smoothstep(0.38, 0.44, abs(fract((t.x - t.y) * 0.7) - 0.5));
  col = mix(col, vec3(0.17, 0.11, 0.24), bad * (0.42 + hatch * 0.16));
  col = mix(col, vec3(1.0), side * uPlace * exp(-pow((edge - 0.16) / 0.1, 2.0)) * 0.85);
  // Everywhere you may deploy: brighter, with a soft wave rolling through the whole zone.
  float wave = pow(0.5 + 0.5 * sin(t.y * 0.75 + uTime * 3.4), 6.0);
  col = mix(col, vec3(1.0), side * uPlace * (0.10 + 0.16 * wave * uCalm));

  // Light and shadow of the real scene. Wet paint keeps a warm glint where the light hits.
  float sh = getShadowMask(); col *= mix(vec3(0.5, 0.44, 0.62), vec3(1.0), sh);
  float glint = pow(max(0.0, 1.0 - abs(noise(t * 0.9 + vec2(uTime * 0.05 * uCalm, 3.0)) - 0.5) * 7.0), 3.0) * smoothstep(0.35, 0.8, noise(t * 2.2 + 31.0)); col += glint * 0.07 * sh;
  // The field sinks into the dark of the cave right at its stone border.
  col *= mix(0.62, 1.0, smoothstep(-0.1, 0.5, min(inb.x, inb.y)));
  gl_FragColor = vec4(col, 1.0);
}`;

const rgb = (hex: string) => new THREE.Vector3(...([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]));

/** The arena floor. Logic stays on 18x28 tiles; this layer eases it into smooth, wet, organic paint lying on stone. */
export class Ground {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly data = new Uint8Array(N * 4);
  private readonly value = new Float32Array(N);
  private readonly flash = new Float32Array(N);
  private readonly gloss = new Float32Array(N);
  private readonly stress = new Float32Array(N);
  private readonly lag = new Float32Array(N);
  private readonly wait = new Float32Array(N);
  private readonly shown = new Int8Array(TILES);
  private readonly tex: THREE.DataTexture;
  private readonly u: Record<'uA' | 'uAd' | 'uB' | 'uBd' | 'uField' | 'uTime' | 'uPlace' | 'uCalm' | 'uPattern', { value: any }>;
  private flood: { side: number; t: number; x: number; y: number } | null = null;

  constructor(pals: [Palette, Palette], pattern: number) {
    this.tex = new THREE.DataTexture(this.data, W, H, THREE.RGBAFormat); this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter;
    this.u = { uA: { value: null }, uAd: { value: null }, uB: { value: null }, uBd: { value: null }, uField: { value: this.tex }, uTime: { value: 0 }, uPlace: { value: 0 }, uCalm: { value: 1 }, uPattern: { value: 0 } };
    this.paint(pals, pattern);
    const mat = new THREE.ShaderMaterial({ uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...this.u }, vertexShader: vertex, fragmentShader: fragment, lights: true, defines: { FLOOR: 0 } });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(COLS, ROWS), mat); this.mesh.rotation.x = -Math.PI / 2; this.mesh.receiveShadow = true;
    for (let i = 0; i < N; i++) { const x = i % W, y = Math.floor(i / W); this.lag[i] = ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1 + 1) % 1 * 0.16; }
  }
  paint(pals: [Palette, Palette], pattern: number): void { this.u.uA.value = rgb(pals[0].floor); this.u.uAd.value = rgb(pals[0].floorDeep); this.u.uB.value = rgb(pals[1].floor); this.u.uBd.value = rgb(pals[1].floorDeep); this.u.uPattern.value = pattern; }
  /** Which of the drawings under the paint to use. */
  surface(kind: number): void { const m = this.mesh.material; if (m.defines?.FLOOR === kind) return; m.defines = { FLOOR: kind }; m.needsUpdate = true; }
  dispose(): void { this.tex.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
  reset(grid: Int8Array): void {
    this.shown.set(grid); this.flood = null;
    for (let i = 0; i < N; i++) { this.value[i] = grid[this.tile(i)] === 0 ? 1 : 0; this.flash[i] = this.gloss[i] = this.wait[i] = this.stress[i] = 0; }
  }
  private tile(i: number): number { return Math.floor(Math.floor(i / W) / K) * COLS + Math.floor((i % W) / K); }
  /** 0 = reduced motion: nothing on the floor moves by itself. */
  set calm(v: number) { this.u.uCalm.value = v; }
  set placing(v: number) { this.u.uPlace.value = v; }
  get placing(): number { return this.u.uPlace.value; }

  /** Total takeover: the winning color washes over everything from one point. */
  startFlood(side: number, x: number, y: number): void { this.flood = { side, t: 0, x, y }; }

  /** Returns the list of tiles that changed color since the last frame. */
  update(dt: number, time: number, grid: Int8Array, lockUntil: Float32Array, hold: Float32Array, touched: Float32Array, now: number, changed: number[]): void {
    changed.length = 0;
    for (let i = 0; i < TILES; i++) if (grid[i] !== this.shown[i]) { this.shown[i] = grid[i]; changed.push(i); }
    if (changed.length) for (const t of changed) {
      const c = (t % COLS) * K, r = Math.floor(t / COLS) * K;
      for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) { const i = (r + y) * W + c + x; this.wait[i] = this.lag[i]; this.flash[i] = 1; }
    }
    if (this.flood) this.flood.t += dt;
    const ease = 1 - Math.exp(-dt * 13), fade = Math.exp(-dt * 4.5), f = this.flood;
    for (let r = 0, i = 0; r < H; r++) {
      const tr = Math.floor(r / K) * COLS;
      for (let c = 0; c < W; c++, i++) {
        const t = tr + ((c / K) | 0);
        // Worn ground gives way before it falls: the border bends towards the defender.
        const firm = 0.62 + 0.38 * Math.max(0, hold[t]);
        let target = this.shown[t] === 0 ? 0.5 + 0.5 * firm : 0.5 - 0.5 * firm;
        if (f) { const dx = c / K - f.x, dy = r / K - f.y; if (Math.sqrt(dx * dx + dy * dy) < f.t * 24) { const w = f.side === 0 ? 1 : 0; if (Math.abs(this.value[i] - w) > 0.5) this.flash[i] = 1; target = w; } }
        if (this.wait[i] > 0) this.wait[i] -= dt; else this.value[i] += (target - this.value[i]) * ease;
        this.flash[i] *= fade;
        this.gloss[i] += ((lockUntil[t] > now ? 1 : 0) - this.gloss[i]) * ease;
        this.stress[i] += ((f ? 0 : (1 - hold[t]) * (now - touched[t] < 2.5 ? 1 : touched[t] < 0 ? 0 : 0.4)) - this.stress[i]) * (1 - Math.exp(-dt * 7));
        const o = i * 4;
        this.data[o] = this.value[i] * 255; this.data[o + 1] = this.flash[i] * 255; this.data[o + 2] = this.gloss[i] * 255; this.data[o + 3] = Math.max(0, Math.min(255, this.stress[i] * 255));
      }
    }
    this.tex.needsUpdate = true;
    this.u.uTime.value = time;
  }
}
