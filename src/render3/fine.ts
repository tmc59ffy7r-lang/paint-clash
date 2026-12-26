import * as THREE from 'three';
import type { CardId } from '../data';
import { restAnim } from './anim';
import { surroundings } from './library';
import { Maker, Puppet } from './mesh';
import { MODELS, pose, type Colors } from './models';

/** How a card picture is framed: the height of the view and its middle, both as a share of the character, then the turn of the body and a step sideways. */
type Look = [view: number, middle: number, yaw?: number, side?: number];
/** People are shown from the chest up, so a face can be read on a small card. Machines, spells and animals keep more of their body. */
const LOOKS: Partial<Record<CardId, Look>> = {
  bristle: [0.8, 0.62], droplets: [0.92, 0.47], bigBucket: [0.98, 0.5], popper: [0.8, 0.62], needle: [0.76, 0.6], roller: [0.92, 0.6], sponge: [0.95, 0.5], paperPlane: [0.72, 0.58, 0.5, 0.06], fountain: [1, 0.52], varnish: [1.1, 0.5], paintBomb: [1.04, 0.52], frostCan: [1.02, 0.5],
  cinders: [0.92, 0.52], shade: [0.8, 0.6], digger: [0.84, 0.58], ramhorn: [0.92, 0.58, 0.34, 0.05], gravel: [0.84, 0.62], slagheart: [0.86, 0.62], inkwyrm: [0.86, 0.6, 0.6, 0.04], inkMortar: [1.05, 0.5], bubblePit: [1.12, 0.62], thornwall: [1, 0.52], whirlpool: [1.2, 0.5], warPaint: [1.02, 0.52], sparkJar: [1, 0.54], moonWell: [1.04, 0.5], shellback: [0.9, 0.58], inkCloud: [0.95, 0.56], puffwhale: [1.02, 0.52], stormcaller: [0.74, 0.66], queenBlot: [0.88, 0.62], fallingStar: [1.06, 0.5], angler: [0.82, 0.68, 0.34, -0.03], rumble: [1, 0.58], wispKeeper: [0.82, 0.64, 0.34, -0.03],
};
const lookOf = (c: CardId): Look => LOOKS[c] ?? [0.86, 0.58];

/**
 * The still pictures on the cards. Unlike the characters on the battlefield these are taken once and slowly: smoother shapes, a material
 * with grain and wear, real shadows, dark creases, drawn ink lines inside the figure and a rim light in the color of the rarity.
 */
export class FineStudio {
  private readonly scene = new THREE.Scene(); private readonly cam = new THREE.PerspectiveCamera(20, 1, 2, 60);
  private readonly rim: THREE.DirectionalLight; private readonly sun: THREE.DirectionalLight; private readonly normals = new THREE.MeshNormalMaterial();
  private color!: THREE.WebGLRenderTarget; private shape!: THREE.WebGLRenderTarget; private size = 0;
  private readonly quad: THREE.Mesh; private readonly flat = new THREE.Scene(); private readonly eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private readonly mix: THREE.ShaderMaterial;
  constructor(r: THREE.WebGLRenderer) {
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const s = this.scene; s.environment = surroundings(r); s.environmentIntensity = 0.62; s.add(new THREE.HemisphereLight('#fff6ff', '#8a6fb0', 1.35));
    this.sun = new THREE.DirectionalLight('#fff0d4', 2.9); this.sun.position.set(-5, 9, 8); this.sun.castShadow = true; this.sun.shadow.mapSize.set(1024, 1024); this.sun.shadow.bias = -0.0012; this.sun.shadow.normalBias = 0.02; this.sun.shadow.radius = 3; Object.assign(this.sun.shadow.camera, { left: -2.6, right: 2.6, top: 2.8, bottom: -2.4, near: 1, far: 26 });
    this.rim = new THREE.DirectionalLight('#ffffff', 3.2); this.rim.position.set(6, 5, -7); s.add(this.sun, this.sun.target, this.rim);
    this.mix = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { tC: { value: null }, tN: { value: null }, tD: { value: null }, px: { value: 0 }, near: { value: 2 }, far: { value: 60 }, line: { value: 1.6 } },
      vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `varying vec2 v; uniform sampler2D tC, tN, tD; uniform float px, near, far, line;
        float z(vec2 p){ float d = texture2D(tD, p).x; return near * far / (far - d * (far - near)); }
        vec3 n(vec2 p){ return texture2D(tN, p).xyz * 2.0 - 1.0; }
        void main(){
          vec4 c = texture2D(tC, v); float d = z(v); vec3 a = n(v); float ink = 0.0, cave = 0.0;
          for (int i = 0; i < 4; i++) { float q = float(i) * 1.5708; vec2 o = vec2(cos(q), sin(q)) * px * line; float dz = z(v + o) - d; ink = max(ink, smoothstep(0.045, 0.16, dz) * step(dz, 8.0)); ink = max(ink, smoothstep(0.5, 1.1, 1.0 - dot(a, n(v + o))) * 0.5); }
          for (int i = 0; i < 24; i++) { float q = float(i) * 2.39996, k = sqrt((float(i) + 0.5) / 24.0) * 26.0; float dz = d - z(v + vec2(cos(q), sin(q)) * px * k * line * 0.5); cave += smoothstep(0.015, 0.14, dz) * (1.0 - smoothstep(0.5, 1.1, dz)); }
          vec3 soft = (texture2D(tC, v + vec2(px, 0.0) * line).rgb + texture2D(tC, v - vec2(px, 0.0) * line).rgb + texture2D(tC, v + vec2(0.0, px) * line).rgb + texture2D(tC, v - vec2(0.0, px) * line).rgb) * 0.25;
          vec3 col = c.rgb + (c.rgb - soft) * 0.3 * step(0.99, c.a);
          col *= mix(vec3(1.0), vec3(0.42, 0.3, 0.52), clamp(cave / 24.0 * 1.55, 0.0, 0.85));
          col = mix(col, vec3(0.012, 0.005, 0.022) * c.a, clamp(ink, 0.0, 1.0) * 0.8);
          float g = dot(col, vec3(0.3, 0.59, 0.11)); col = max(mix(vec3(g), col, 1.02), 0.0); col = mix(col, col * col * (3.0 - 2.0 * col), 0.12 * step(max(col.r, max(col.g, col.b)), 1.0));
          // The outline is drawn around the finished figure, so it has the same width everywhere.
          float ring = 0.0; for (int i = 0; i < 20; i++) { float q = float(i) * 0.31416; vec2 o = vec2(cos(q), sin(q)) * px * line; ring = max(ring, max(texture2D(tC, v + o * 3.4).a, texture2D(tC, v + o * 1.8).a)); }
          gl_FragColor = vec4(mix(vec3(0.010, 0.004, 0.02) * ring, col, c.a), max(c.a, ring));
          #include <colorspace_fragment>
        }` });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mix); this.quad.frustumCulled = false; this.flat.add(this.quad);
  }
  private room(px: number): void {
    if (px === this.size) return; this.size = px; this.color?.dispose(); this.shape?.dispose();
    this.color = new THREE.WebGLRenderTarget(px, px, { type: THREE.HalfFloatType, samples: 4 }); this.shape = new THREE.WebGLRenderTarget(px, px); this.shape.depthTexture = new THREE.DepthTexture(px, px, THREE.UnsignedIntType);
  }
  /** Leaves the picture in the lower left px × px corner of the renderer's canvas. */
  shoot(r: THREE.WebGLRenderer, card: CardId, c: Colors, glow: string, px: number): void {
    const def = MODELS[card], m = new Maker(Math.max(1.7, (def.detail ?? 1) * 2)); def.build(m, c); const geo = m.build(), p = new Puppet(geo, m.bones, null); // built for this one picture, then thrown away
    const raw = p.mat as unknown as { defines?: Record<string, unknown> }; raw.defines = { ...raw.defines, FINE: 1 }; p.mat.customProgramCacheKey = () => 'toy-fine'; p.mat.fx.rim.value.set(glow); p.mat.fx.power.value = 0.8; p.mesh.receiveShadow = true; this.rim.color.set(glow).lerp(new THREE.Color('#fff'), 0.35);
    const a = restAnim(); a.t = 0.55; const [view, mid, yaw = 0.34, side = 0] = lookOf(card), tall = Math.max(def.tall, (def.wide ?? 1) * 1.15), y = def.tall * mid, d = (tall * view) / (2 * Math.tan(Math.PI / 18));
    p.reset(); pose(card, p.joints, a, false, false); p.apply(); p.root.rotation.y = yaw; this.scene.add(p.root); this.sun.target.position.set(0, def.tall * 0.5, 0);
    this.cam.position.set(side * tall, y + Math.sin(0.17) * d, Math.cos(0.17) * d); this.cam.lookAt(side * tall, y, 0); this.cam.near = this.mix.uniforms.near.value = Math.max(0.5, d - 5); this.cam.far = this.mix.uniforms.far.value = d + 5; this.cam.updateProjectionMatrix();
    this.room(px); r.setScissorTest(false);
    r.setRenderTarget(this.color); r.clear(); r.render(this.scene, this.cam);
    this.scene.overrideMaterial = this.normals; r.setRenderTarget(this.shape); r.clear(); r.render(this.scene, this.cam); this.scene.overrideMaterial = null;
    const u = this.mix.uniforms; u.tC.value = this.color.texture; u.tN.value = this.shape.texture; u.tD.value = this.shape.depthTexture; u.px.value = 1 / px; u.line.value = Math.max(1, px / 420);
    r.setRenderTarget(null); r.setViewport(0, 0, px, px); r.setScissor(0, 0, px, px); r.setScissorTest(true); r.render(this.flat, this.eye);
    this.scene.remove(p.root); geo.dispose(); p.mat.dispose();
  }
}
