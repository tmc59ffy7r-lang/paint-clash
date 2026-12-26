import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type V3 = [number, number, number];
/** One joint, relative to its rest position. The pose functions write these numbers, nothing else. */
export interface Joint { x: number; y: number; z: number; rx: number; ry: number; rz: number; sx: number; sy: number; sz: number }
export type Joints = Record<string, Joint>;
interface BoneDef { id: string; parent: number; rest: V3; world: V3 }
/** Size of the shapes on a joint, compared to how they were drawn. Joints further out follow along unless they have a size of their own. */
export type Build = Record<string, number | V3>;
interface Lump { from: number; to: number; mid: V3; half: V3; glow: boolean }

/**
 * Builds a character out of solid shapes. Every shape hangs on one joint; at the end they all become a single mesh with a
 * skeleton, so a whole character costs one draw call however many shapes it has.
 * Colors: "#rrggbb" is matte toy plastic, "%#rrggbb" polished metal, "*#rrggbb" glows by itself. Characters face +z.
 */
export class Maker {
  readonly bones: BoneDef[] = [];
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly index: Record<string, number> = {};
  /** 0.6 for small swarm characters: fewer triangles where nobody can see them. */
  constructor(private readonly detail = 1, private readonly shape: Build = {}) { this.bone('root', '', [0, 0, 0]); }
  private readonly sizes: V3[] = []; private readonly lumps: Lump[] = []; private count = 0;

  bone(id: string, parent: string, at: V3): this {
    const p = parent ? this.index[parent] : -1, up: V3 = p < 0 ? [1, 1, 1] : this.sizes[p], own = this.shape[id]; at = at.map((v, i) => v * up[i]) as V3; this.sizes.push(own === undefined ? up : typeof own === 'number' ? [own, own, own] : own); const w = p < 0 ? at : (this.bones[p].world.map((v, i) => v + at[i]) as V3);
    this.index[id] = this.bones.length; this.bones.push({ id, parent: p, rest: at, world: w }); return this;
  }
  private n(k: number): number { return Math.max(5, Math.round(k * this.detail)); }
  add(bone: string, col: string, g: THREE.BufferGeometry, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: V3 = [1, 1, 1]): this {
    const b = this.bones[this.index[bone]]; if (!b) throw new Error(`no joint ${bone}`);
    if (g.index) g = g.toNonIndexed();
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s));
    const size = this.sizes[this.index[bone]]; m.premultiply(new THREE.Matrix4().makeScale(...size)); g.applyMatrix4(m); if (m.determinant() < 0) { const q = g.getAttribute('position'), nn = g.getAttribute('normal'); for (const at of [q, nn]) for (let i = 0; i < at.count; i += 3) for (let k = 0; k < 3; k++) { const t = at.getComponent(i + 1, k); at.setComponent(i + 1, k, at.getComponent(i + 2, k)); at.setComponent(i + 2, k, t); } }
    g.computeBoundingBox(); const bb = g.boundingBox!.getSize(new THREE.Vector3()), dims = [bb.x, bb.y, bb.z].sort((x, y) => x - y), line = Math.max(0.12, Math.min(1, (dims[1] - 0.05) / 0.16)); // small details get a finer outline
    g.translate(...b.world); const c0 = g.boundingBox!.getCenter(new THREE.Vector3());
    const glow = col[0] === '*' ? 1 : 0, metal = col[0] === '%' ? 1 : 0, c = new THREE.Color(glow || metal ? col.slice(1) : col), n = g.getAttribute('position').count;
    const color = new Float32Array(n * 3), mat = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), nor = g.getAttribute('normal');
    for (let i = 0; i < n; i++) {
      // Soft baked shading: undersides are darker, so shapes read even at 40 pixels.
      const k = glow ? 1 : 0.86 + 0.14 * nor.getY(i); color[i * 3] = c.r * k; color[i * 3 + 1] = c.g * k; color[i * 3 + 2] = c.b * k; mat[i * 3] = glow; mat[i * 3 + 1] = metal; mat[i * 3 + 2] = line; si[i * 4] = this.index[bone]; sw[i * 4] = 1;
    }
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.setAttribute('color', new THREE.BufferAttribute(color, 3)); g.setAttribute('aMat', new THREE.BufferAttribute(mat, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    this.lumps.push({ from: this.count, to: this.count += n, mid: [c0.x + b.world[0], c0.y + b.world[1], c0.z + b.world[2]], half: [bb.x / 2, bb.y / 2, bb.z / 2], glow: !!glow }); this.geos.push(g); return this;
  }
  ball(b: string, c: string, r: number, p?: V3, s?: V3, rot?: V3): this { return this.add(b, c, new THREE.SphereGeometry(r, this.n(r > 0.25 ? 18 : r > 0.12 ? 12 : r > 0.055 ? 9 : 6), this.n(r > 0.25 ? 13 : r > 0.12 ? 8 : r > 0.055 ? 6 : 5)), p, rot, s); }
  box(b: string, c: string, size: V3, p?: V3, rot?: V3, round = 0.08): this { return this.add(b, c, new RoundedBoxGeometry(size[0], size[1], size[2], this.detail < 1 || Math.max(...size) < 0.22 ? 1 : 2, Math.min(round, Math.min(...size) * 0.49)), p, rot); }
  /** Hard-edged stone. */
  rock(b: string, c: string, r: number, p?: V3, s?: V3, rot?: V3): this { return this.add(b, c, new THREE.DodecahedronGeometry(r, 0), p, rot, s); }
  gem(b: string, c: string, r: number, h: number, p?: V3, rot?: V3): this { return this.add(b, c, new THREE.CylinderGeometry(0, r, h * 0.45, 5, 1), p ? [p[0], p[1] + 0, p[2]] : p, rot).add(b, c, new THREE.CylinderGeometry(r, r * 0.6, h * 0.55, 5, 1).translate(0, -h * 0.5, 0), p, rot); }
  cyl(b: string, c: string, rt: number, rb: number, h: number, p?: V3, rot?: V3, s?: V3): this { return this.add(b, c, new THREE.CylinderGeometry(rt, rb, h, this.n(Math.max(rt, rb) > 0.2 ? 16 : Math.max(rt, rb) > 0.07 ? 11 : 7)), p, rot, s); }
  cap(b: string, c: string, r: number, len: number, p?: V3, rot?: V3, s?: V3): this { return this.add(b, c, new THREE.CapsuleGeometry(r, len, r > 0.12 ? 4 : 2, this.n(r > 0.12 ? 11 : r > 0.06 ? 9 : 6)), p, rot, s); }
  ring(b: string, c: string, R: number, r: number, p?: V3, rot?: V3, arc = Math.PI * 2, s?: V3): this { return this.add(b, c, new THREE.TorusGeometry(R, r, r > 0.045 ? 6 : 4, this.n(R > 0.4 ? 24 : R > 0.15 ? 16 : 11), arc), p, rot, s); }
  lathe(b: string, c: string, pts: [number, number][], p?: V3, rot?: V3, s?: V3): this { if (pts[0][1] > pts[pts.length - 1][1]) pts = [...pts].reverse(); return this.add(b, c, new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), this.n(18)), p, rot, s); }
  tube(b: string, c: string, pts: V3[], r: number, p?: V3, rot?: V3): this { return this.add(b, c, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), this.n(10), r, this.n(r > 0.05 ? 7 : 5)), p, rot); }
  /** Flat outline with thickness, for wings, blades and cloth. */
  plate(b: string, c: string, pts: [number, number][], depth: number, p?: V3, rot?: V3): this { const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))); return this.add(b, c, new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: depth * 0.35, bevelThickness: depth * 0.35, bevelSegments: 1, curveSegments: 6 }).translate(0, 0, -depth / 2), p, rot); }
  /** A pair, mirrored left and right. */
  both(f: (s: 1 | -1) => void): this { f(1); f(-1); return this; }
  /** Eyes set into the face: a dark socket, a colored iris and a heavy brow. "mean" tilts the brows. */
  eyes(b: string, y: number, z: number, dx: number, r: number, mean = 0, brow = '#3a2338', iris = '#f0a92c'): this {
    r *= 0.88; const tilt = mean || 0.16;
    return this.both((s) => { this.ball(b, '#170d1e', r * 1.16, [s * dx, y, z - r * 0.1], [1.12, 0.95, 0.66], [0, 0, s * tilt * 0.5]).ball(b, '#f7f0e2', r, [s * dx, y - r * 0.04, z + r * 0.06], [1.05, 0.8, 0.66], [0, 0, s * tilt * 0.5]).ball(b, iris, r * 0.56, [s * dx * 0.94, y - r * 0.03, z + r * 0.46], [1, 1.1, 0.5]).ball(b, '#140a18', r * 0.31, [s * dx * 0.93, y - r * 0.03, z + r * 0.68], [1, 1.15, 0.5]).ball(b, '*#ffffff', r * 0.13, [s * dx * 0.93 + r * 0.2, y + r * 0.22, z + r * 0.8]).box(b, brow, [r * 2.5, r * 0.62, r * 0.8], [s * dx * 1.02, y + r * 0.86, z + r * 0.34], [0.25, 0, s * tilt], 0.05); });
  }
  build(): THREE.BufferGeometry { const g = mergeGeometries(this.geos, false)!; this.shade(g); for (const q of this.geos) q.dispose(); g.computeBoundingSphere(); return g; }
  /**
   * Painted-in depth, worked out once and free to draw: every shape darkens what it covers (an arm on a chest, a helmet on a face), feet are
   * darker and cooler than shoulders. Each shape counts as an ellipsoid, which is close enough and takes a few milliseconds.
   */
  private shade(g: THREE.BufferGeometry): void {
    const pos = g.getAttribute('position').array, nor = g.getAttribute('normal').array, col = g.getAttribute('color').array, L = this.lumps; let top = 0.5; for (const l of L) top = Math.max(top, l.mid[1] + l.half[1]);
    L.forEach((me, mi) => {
      if (me.glow) return; const near = L.filter((o, i) => i !== mi && !o.glow && Math.min(...o.half) > 0.025 && [0, 1, 2].every((k) => Math.abs(o.mid[k] - me.mid[k]) < (o.half[k] + me.half[k]) * 1.25 + 0.08));
      for (let v = me.from; v < me.to; v++) {
        const i = v * 3, x = pos[i], y = pos[i + 1], z = pos[i + 2]; let dark = 0;
        for (const o of near) { const [a, b, c] = o.half, dx = (o.mid[0] - x) / a, dy = (o.mid[1] - y) / b, dz = (o.mid[2] - z) / c, d2 = dx * dx + dy * dy + dz * dz; if (d2 > 3.2) continue; if (d2 < 0.8) { dark += 0.5; continue; } const ux = o.mid[0] - x, uy = o.mid[1] - y, uz = o.mid[2] - z, face = (ux * nor[i] + uy * nor[i + 1] + uz * nor[i + 2]) / (Math.hypot(ux, uy, uz) + 1e-6); if (face > -0.1) dark += ((face + 0.1) * 0.75) / (d2 * d2); }
        const ao = 1 - Math.min(0.58, dark * 0.62), h = Math.max(0, Math.min(1, y / top)), k = ao * (0.8 + 0.26 * h); col[i] *= k * (0.95 + 0.07 * h); col[i + 1] *= k; col[i + 2] *= k + (1 - ao) * 0.12 + (1 - h) * 0.05;
      }
    });
  }
}

/** A small tile of soft brush dabs and fine specks, made once. Laid over every body, fixed to its resting shape, so it never swims. */
let grain: THREE.DataTexture | null = null;
function brushwork(): THREE.DataTexture {
  if (grain) return grain; const N = 128, d = new Uint8Array(N * N * 4), noise = (cells: number, seed: number) => { const v = Array.from({ length: cells * cells }, (_, i) => { const q = Math.sin((i + 1) * 127.1 + seed * 311.7) * 43758.5453; return q - Math.floor(q); }); return (x: number, y: number) => { const fx = (x / N) * cells, fy = (y / N) * cells, x0 = Math.floor(fx), y0 = Math.floor(fy), e = (t: number) => t * t * (3 - 2 * t), u = e(fx - x0), w = e(fy - y0), at = (a: number, b: number) => v[(b % cells) * cells + (a % cells)]; return (at(x0, y0) * (1 - u) + at(x0 + 1, y0) * u) * (1 - w) + (at(x0, y0 + 1) * (1 - u) + at(x0 + 1, y0 + 1) * u) * w; }; };
  const a = noise(8, 1), b = noise(16, 2), c = noise(32, 3), e = noise(64, 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; d[i] = 255 * (a(x, y) * 0.45 + b(x, y) * 0.35 + c(x, y) * 0.2); d[i + 1] = 255 * (c(x, y) * 0.55 + e(x, y) * 0.45); d[i + 3] = 255; }
  grain = new THREE.DataTexture(d, N, N); grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.minFilter = THREE.LinearMipmapLinearFilter; grain.magFilter = THREE.LinearFilter; grain.generateMipmaps = true; grain.needsUpdate = true; return grain;
}

/** Shared look of everything made of vertex-colored shapes: soft plastic, polished metal, own light, bright rim, hit flash. */
export function toyMaterial(rim = '#ffffff'): THREE.MeshStandardMaterial & { fx: { flash: { value: number }; tint: { value: THREE.Color }; rim: { value: THREE.Color }; power: { value: number } } } {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 }) as any;
  m.fx = { flash: { value: 0 }, tint: { value: new THREE.Color(1, 1, 1) }, rim: { value: new THREE.Color(rim) }, power: { value: 0.55 } };
  m.onBeforeCompile = (s: any) => {
    Object.assign(s.uniforms, { uFlash: m.fx.flash, uTint: m.fx.tint, uRim: m.fx.rim, uRimK: m.fx.power, uGrain: { value: brushwork() } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aMat; varying vec2 vMat;\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat.xy;\nvRest = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vMat; uniform float uFlash; uniform vec3 uTint; uniform vec3 uRim; uniform float uRimK; varying vec3 vRest; uniform sampler2D uGrain; float gDab;')
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 own = diffuseColor.rgb; { float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = max(mix(vec3(lum), diffuseColor.rgb, 1.0 + 0.22 * (1.0 - vMat.x)), 0.0); } diffuseColor.rgb *= uTint;
        { vec2 g1 = texture2D(uGrain, vRest.xy * vec2(0.55, 0.32) + vRest.z * vec2(0.4, 0.13)).rg, g2 = texture2D(uGrain, vRest.zy * vec2(1.1, 0.8) + vRest.x * vec2(0.7, 0.31) + 0.37).rg; gDab = g1.r * 0.6 + g2.r * 0.4; float fine = g2.g;
          vec3 worn = diffuseColor.rgb * mix(vec3(0.74, 0.7, 0.8), vec3(1.2, 1.17, 1.08), smoothstep(0.28, 0.72, gDab)); worn *= 0.9 + 0.2 * fine; diffuseColor.rgb = mix(worn, diffuseColor.rgb, vMat.x); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor + (gDab - 0.5) * 0.5, 0.2 + gDab * 0.24, vMat.y);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vMat.y * 0.7;')
      .replace('#include <opaque_fragment>', `float edge = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.6);
        outgoingLight += uRim * edge * uRimK * (0.35 + 0.65 * saturate(normal.y + 0.35));
        outgoingLight = mix(outgoingLight, own * 1.18, vMat.x); outgoingLight = mix(outgoingLight, vec3(1.0), uFlash);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'toy'; return m;
}
/** Outline: the same mesh, grown a little and drawn from the inside, in a very dark shade of whatever it surrounds. */
export function outlineMaterial(): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color: '#3a2f42', vertexColors: true, side: THREE.BackSide });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normalize(objectNormal) * 0.024 * aMat.z;').replace('#include <common>', '#include <common>\nattribute vec3 aMat;').replace('#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )', '#if 1'); };
  m.customProgramCacheKey = () => 'outline'; return m;
}

/** A living copy of a model: its own skeleton, sharing the geometry with every other copy. */
export class Puppet {
  readonly root = new THREE.Group();
  readonly joints: Joints = {};
  readonly mesh: THREE.SkinnedMesh; readonly outline: THREE.SkinnedMesh | null = null;
  readonly mat = toyMaterial();
  private readonly bones: THREE.Bone[];
  constructor(geo: THREE.BufferGeometry, private readonly defs: BoneDef[], outline: THREE.Material | null) {
    this.bones = defs.map((d) => { const b = new THREE.Bone(); b.position.set(...d.rest); this.joints[d.id] = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1 }; return b; });
    defs.forEach((d, i) => { if (d.parent >= 0) this.bones[d.parent].add(this.bones[i]); });
    const inv = defs.map((d) => new THREE.Matrix4().makeTranslation(-d.world[0], -d.world[1], -d.world[2])), sk = new THREE.Skeleton(this.bones, inv);
    const make = (m: THREE.Material) => { const q = new THREE.SkinnedMesh(geo, m); q.bind(sk, new THREE.Matrix4()); q.frustumCulled = false; return q; };
    this.mesh = make(this.mat); this.mesh.castShadow = true; this.mesh.receiveShadow = false; this.root.add(this.bones[0], this.mesh);
    if (outline) { this.outline = make(outline); this.root.add(this.outline); }
  }
  reset(): void { for (const k in this.joints) { const j = this.joints[k]; j.x = j.y = j.z = j.rx = j.ry = j.rz = 0; j.sx = j.sy = j.sz = 1; } }
  apply(): void { this.defs.forEach((d, i) => { const j = this.joints[d.id], b = this.bones[i]; b.position.set(d.rest[0] + j.x, d.rest[1] + j.y, d.rest[2] + j.z); b.rotation.set(j.rx, j.ry, j.rz); b.scale.set(j.sx, j.sy, j.sz); }); }
  /** World position of a joint, after the scene matrices were updated. */
  where(id: string, out: THREE.Vector3): THREE.Vector3 { return out.setFromMatrixPosition(this.bones[this.defs.findIndex((d) => d.id === id)].matrixWorld); }
}
export type { BoneDef };
