import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type V3 = [number, number, number];
/** One joint, relative to its rest position. The pose functions write these numbers, nothing else. */
export interface Joint { x: number; y: number; z: number; rx: number; ry: number; rz: number; sx: number; sy: number; sz: number }
export type Joints = Record<string, Joint>;
interface BoneDef { id: string; parent: number; rest: V3; world: V3 }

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
  constructor(private readonly detail = 1) { this.bone('root', '', [0, 0, 0]); }

  bone(id: string, parent: string, at: V3): this {
    const p = parent ? this.index[parent] : -1, w = p < 0 ? at : (this.bones[p].world.map((v, i) => v + at[i]) as V3);
    this.index[id] = this.bones.length; this.bones.push({ id, parent: p, rest: at, world: w }); return this;
  }
  private n(k: number): number { return Math.max(5, Math.round(k * this.detail)); }
  add(bone: string, col: string, g: THREE.BufferGeometry, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: V3 = [1, 1, 1]): this {
    const b = this.bones[this.index[bone]]; if (!b) throw new Error(`no joint ${bone}`);
    if (g.index) g = g.toNonIndexed();
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s));
    g.applyMatrix4(m); if (m.determinant() < 0) { const q = g.getAttribute('position'), nn = g.getAttribute('normal'); for (const at of [q, nn]) for (let i = 0; i < at.count; i += 3) for (let k = 0; k < 3; k++) { const t = at.getComponent(i + 1, k); at.setComponent(i + 1, k, at.getComponent(i + 2, k)); at.setComponent(i + 2, k, t); } }
    g.computeBoundingBox(); const bb = g.boundingBox!.getSize(new THREE.Vector3()), dims = [bb.x, bb.y, bb.z].sort((x, y) => x - y), line = Math.max(0.12, Math.min(1, (dims[1] - 0.05) / 0.16)); // small details get a finer outline
    g.translate(...b.world);
    const glow = col[0] === '*' ? 1 : 0, metal = col[0] === '%' ? 1 : 0, c = new THREE.Color(glow || metal ? col.slice(1) : col), n = g.getAttribute('position').count;
    const color = new Float32Array(n * 3), mat = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), nor = g.getAttribute('normal');
    for (let i = 0; i < n; i++) {
      // Soft baked shading: undersides are darker, so shapes read even at 40 pixels.
      const k = glow ? 1 : 0.88 + 0.12 * nor.getY(i); color[i * 3] = c.r * k; color[i * 3 + 1] = c.g * k; color[i * 3 + 2] = c.b * k; mat[i * 3] = glow; mat[i * 3 + 1] = metal; mat[i * 3 + 2] = line; si[i * 4] = this.index[bone]; sw[i * 4] = 1;
    }
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.setAttribute('color', new THREE.BufferAttribute(color, 3)); g.setAttribute('aMat', new THREE.BufferAttribute(mat, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    this.geos.push(g); return this;
  }
  ball(b: string, c: string, r: number, p?: V3, s?: V3, rot?: V3): this { return this.add(b, c, new THREE.SphereGeometry(r, this.n(r > 0.25 ? 18 : 12), this.n(r > 0.25 ? 13 : 8)), p, rot, s); }
  box(b: string, c: string, size: V3, p?: V3, rot?: V3, round = 0.08): this { return this.add(b, c, new RoundedBoxGeometry(size[0], size[1], size[2], this.detail < 1 ? 1 : 2, Math.min(round, Math.min(...size) * 0.49)), p, rot); }
  /** Hard-edged stone. */
  rock(b: string, c: string, r: number, p?: V3, s?: V3, rot?: V3): this { return this.add(b, c, new THREE.DodecahedronGeometry(r, 0), p, rot, s); }
  gem(b: string, c: string, r: number, h: number, p?: V3, rot?: V3): this { return this.add(b, c, new THREE.CylinderGeometry(0, r, h * 0.45, 5, 1), p ? [p[0], p[1] + 0, p[2]] : p, rot).add(b, c, new THREE.CylinderGeometry(r, r * 0.6, h * 0.55, 5, 1).translate(0, -h * 0.5, 0), p, rot); }
  cyl(b: string, c: string, rt: number, rb: number, h: number, p?: V3, rot?: V3, s?: V3): this { return this.add(b, c, new THREE.CylinderGeometry(rt, rb, h, this.n(16)), p, rot, s); }
  cap(b: string, c: string, r: number, len: number, p?: V3, rot?: V3, s?: V3): this { return this.add(b, c, new THREE.CapsuleGeometry(r, len, this.n(4), this.n(11)), p, rot, s); }
  ring(b: string, c: string, R: number, r: number, p?: V3, rot?: V3, arc = Math.PI * 2, s?: V3): this { return this.add(b, c, new THREE.TorusGeometry(R, r, this.n(7), this.n(20), arc), p, rot, s); }
  lathe(b: string, c: string, pts: [number, number][], p?: V3, rot?: V3, s?: V3): this { if (pts[0][1] > pts[pts.length - 1][1]) pts = [...pts].reverse(); return this.add(b, c, new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), this.n(18)), p, rot, s); }
  tube(b: string, c: string, pts: V3[], r: number, p?: V3, rot?: V3): this { return this.add(b, c, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), this.n(12), r, this.n(7)), p, rot); }
  /** Flat outline with thickness, for wings, blades and cloth. */
  plate(b: string, c: string, pts: [number, number][], depth: number, p?: V3, rot?: V3): this { const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))); return this.add(b, c, new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: depth * 0.35, bevelThickness: depth * 0.35, bevelSegments: 1, curveSegments: 6 }).translate(0, 0, -depth / 2), p, rot); }
  /** A pair, mirrored left and right. */
  both(f: (s: 1 | -1) => void): this { f(1); f(-1); return this; }
  /** Big cartoon eyes. "mean" tilts the brows. */
  eyes(b: string, y: number, z: number, dx: number, r: number, mean = 0, brow = '#3a2338', white = '#ffffff'): this {
    return this.both((s) => { this.ball(b, white, r, [s * dx, y, z], [1, 1.15, 0.7]); this.ball(b, '#1d1226', r * 0.56, [s * dx * 0.92, y - r * 0.05, z + r * 0.48], [1, 1.1, 0.6]); this.ball(b, '*#ffffff', r * 0.17, [s * dx * 0.92 + r * 0.2, y + r * 0.28, z + r * 0.8]); if (mean) this.box(b, brow, [r * 2.3, r * 0.6, r * 0.6], [s * dx, y + r * 1.15, z + r * 0.45], [0, 0, s * mean], 0.05); });
  }
  build(): THREE.BufferGeometry { const g = mergeGeometries(this.geos, false)!; for (const q of this.geos) q.dispose(); g.computeBoundingSphere(); return g; }
}

/** Only for the pictures on the cards: brush dabs, worn spots and a surface that is not perfectly smooth. Fixed to the resting body, so it never swims. */
const GRAIN = `
#ifdef FINE
varying vec3 vRest;
float h31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y), mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p) { return vnoise(p) * 0.55 + vnoise(p * 2.1 + 3.0) * 0.3 + vnoise(p * 4.3 + 9.0) * 0.15; }
#endif`;

/** Shared look of everything made of vertex-colored shapes: soft plastic, polished metal, own light, bright rim, hit flash. */
export function toyMaterial(rim = '#ffffff'): THREE.MeshStandardMaterial & { fx: { flash: { value: number }; tint: { value: THREE.Color }; rim: { value: THREE.Color }; power: { value: number } } } {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 }) as any;
  m.fx = { flash: { value: 0 }, tint: { value: new THREE.Color(1, 1, 1) }, rim: { value: new THREE.Color(rim) }, power: { value: 0.55 } };
  m.onBeforeCompile = (s: any) => {
    Object.assign(s.uniforms, { uFlash: m.fx.flash, uTint: m.fx.tint, uRim: m.fx.rim, uRimK: m.fx.power });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aMat; varying vec2 vMat;\n#ifdef FINE\nvarying vec3 vRest;\n#endif').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat.xy;\n#ifdef FINE\nvRest = position;\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vMat; uniform float uFlash; uniform vec3 uTint; uniform vec3 uRim; uniform float uRimK;' + GRAIN)
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 own = diffuseColor.rgb; diffuseColor.rgb *= uTint;\n#ifdef FINE\n{ float dab = fbm(vRest * vec3(5.0, 13.0, 5.0)), wear = fbm(vRest * 21.0 + 7.0); diffuseColor.rgb *= mix(vec3(0.84, 0.8, 0.9), vec3(1.14, 1.12, 1.06), smoothstep(0.25, 0.75, dab)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35 + 0.03, smoothstep(0.66, 0.72, wear) * 0.4); diffuseColor.rgb *= 1.0 - smoothstep(0.66, 0.72, 1.0 - wear) * 0.2; }\n#endif')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n#ifdef FINE\n{ float k = fbm(vRest * 9.0) * 0.016 + fbm(vRest * 38.0) * 0.0022; vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1); vec3 g = sign(det) * (dFdx(k) * r1 + dFdy(k) * r2); normal = normalize(abs(det) * normal + g * (1.0 - vMat.x)); }\n#endif')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.28, vMat.y);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vMat.y * 0.55;')
      .replace('#include <opaque_fragment>', `float edge = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.6);
        outgoingLight += uRim * edge * uRimK * (0.35 + 0.65 * saturate(normal.y + 0.35));
        outgoingLight = mix(outgoingLight, own * 1.18, vMat.x); outgoingLight = mix(outgoingLight, vec3(1.0), uFlash);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'toy'; return m;
}
/** Dark outline: the same mesh, grown a little and drawn from the inside. */
export function outlineMaterial(): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color: '#1a0f26', side: THREE.BackSide });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normalize(objectNormal) * 0.032 * aMat.z;').replace('#include <common>', '#include <common>\nattribute vec3 aMat;').replace('#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )', '#if 1'); };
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
