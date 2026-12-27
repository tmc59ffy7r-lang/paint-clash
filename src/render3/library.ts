import * as THREE from 'three';
import type { CardId } from '../data';
import { Maker, outlineMaterial, Puppet, type BoneDef } from './mesh';
import { MODELS, type Colors } from './models';

const cache = new Map<string, { geo: THREE.BufferGeometry; bones: BoneDef[] }>();
const ink = outlineMaterial();
/** A fresh living copy of a character. The shapes themselves are built once per color. */
export function puppet(card: CardId, c: Colors, outlined = true): Puppet {
  const key = card + c.base; let e = cache.get(key);
  if (!e) { const m = new Maker(MODELS[card].detail ?? 1, MODELS[card].shape); MODELS[card].build(m, c); e = { geo: m.build(), bones: m.bones }; cache.set(key, e); }
  return new Puppet(e.geo, e.bones, outlined ? ink : null);
}

const spare = new Map<string, Puppet[]>(), names = new WeakMap<Puppet, string>();
/** Like puppet(), but reuses one that was given back: no stutter when many characters appear at once. */
export function take(card: CardId, c: Colors): Puppet {
  const key = card + c.base, p = spare.get(key)?.pop() ?? puppet(card, c); names.set(p, key); const { mat, root, mesh } = p; mat.fx.flash.value = 0; mat.fx.tint.value.setRGB(1, 1, 1); mat.transparent = false; mat.opacity = 1; root.visible = true; root.rotation.set(0, 0, 0); root.scale.setScalar(1); mesh.castShadow = true; if (p.outline) p.outline.visible = true; return p;
}
export function give(p: Puppet): void { p.root.removeFromParent(); const key = names.get(p)!, list = spare.get(key) ?? []; list.push(p); spare.set(key, list); }

/** One per renderer: a texture made by one WebGL context means nothing to another. */
const skies = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();
/** A small painted room, used for reflections on metal and wet paint: warm lamp above, violet cave around, fire glow below. */
export function surroundings(r: THREE.WebGLRenderer): THREE.Texture {
  const had = skies.get(r); if (had) return had;
  const s = new THREE.Scene(), g = new THREE.SphereGeometry(10, 24, 16), col: number[] = [], p = g.getAttribute('position');
  const top = new THREE.Color('#fff2dc'), mid = new THREE.Color('#8f7ac0'), low = new THREE.Color('#6b3f4c'), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 10; if (y > 0) c.lerpColors(mid, top, Math.pow(y, 0.8)); else c.lerpColors(mid, low, Math.min(1, -y * 1.6)); col.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.6, 4) })); lamp.position.set(-4, 7, 3); s.add(lamp);
  const pm = new THREE.PMREMGenerator(r), t = pm.fromScene(s, 0.03).texture; pm.dispose(); skies.set(r, t); return t;
}
/** The same light everywhere: warm key from the upper left, cool fill, violet bounce. A battle colors it for its arena. */
export function light(scene: THREE.Scene): THREE.DirectionalLight { return lights(scene).sun; }
export function lights(scene: THREE.Scene): { sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight; back: THREE.DirectionalLight } {
  const hemi = new THREE.HemisphereLight('#fdf6ff', '#8f74b4', 1.35); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffeccb', 3.2); sun.position.set(-7, 15, 6); scene.add(sun, sun.target);
  const back = new THREE.DirectionalLight('#a79aff', 1.3); back.position.set(6, 6, -10); scene.add(back); return { sun, hemi, back };
}
