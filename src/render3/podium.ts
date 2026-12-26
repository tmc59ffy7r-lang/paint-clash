import * as THREE from 'three';
import type { CardId } from '../data';
import type { Palette } from '../render/pen';
import type { Anim } from './anim';
import { light, puppet, surroundings } from './library';
import { Maker, outlineMaterial, toyMaterial, type Puppet } from './mesh';
import { MODELS, pose } from './models';

const { PI, sin, cos, min, max, exp } = Math;
const GOLD = '%#ffc62e', GOLD_L = '%#ffe07a', GOLD_D = '%#d98a12', STONE = '#6a5a96', STONE_L = '#8d7cbc', STONE_D = '#3f3363';
/** Width / height of the picture. */
export const PODIUM_RATIO = 1.78;
export interface PodiumPose { pal: Palette; hero: CardId | null; anim: Anim; /** Seconds since each cup touched down; negative while it falls, null for one that was not won. */ cups: (number | null)[]; t: number; /** 0..1 light on the winner. */ glory: number }

/** One player's stand after a battle: a plaque for the name, a shelf with two cups full of paint, the hero between them. */
class Podium {
  private readonly scene = new THREE.Scene(); private readonly cam = new THREE.PerspectiveCamera(20, PODIUM_RATIO, 1, 60); private readonly ink = outlineMaterial();
  private readonly dark = new THREE.MeshBasicMaterial({ color: '#0d0618', transparent: true, opacity: 0.42, depthWrite: false }); private readonly lamp = new THREE.PointLight('#fff1c0', 0, 9, 1.3);
  private readonly sets = new Map<string, { root: THREE.Group; cups: THREE.Group[]; shades: THREE.Mesh[] }>(); private readonly cast = new Map<string, Puppet>();
  constructor(r: THREE.WebGLRenderer) { this.scene.environment = surroundings(r); this.scene.environmentIntensity = 1.1; light(this.scene); this.lamp.position.set(0, 4.4, 2.6); this.scene.add(this.lamp); this.cam.position.set(0, 4.3, 13.1); this.cam.lookAt(0, 1.66, 0); }
  private solid(m: Maker): THREE.Group { const g = m.build(), mat = toyMaterial('#fff2c8'), o = new THREE.Group(); mat.envMapIntensity = 1.3; mat.fx.power.value = 0.35; o.add(new THREE.Mesh(g, mat), new THREE.Mesh(g, this.ink)); return o; }
  private shade(r: number, x: number, z: number): THREE.Mesh { const q = new THREE.Mesh(new THREE.CircleGeometry(r, 26).rotateX(-PI / 2), this.dark); q.position.set(x + 0.08, 1.475, z + 0.04); return q; }

  private build(c: Palette): { root: THREE.Group; cups: THREE.Group[]; shades: THREE.Mesh[] } {
    const m = new Maker(1.5);
    // Ribbon ends behind the plaque, folded back.
    m.both((s) => m.plate('root', c.dark, ([[2.55, 0.0], [3.85, -0.06], [3.5, 0.42], [3.85, 0.9], [2.55, 0.94]] as [number, number][]).map(([x, y]) => [x * s, y] as [number, number]), 0.14, [0, -0.1, 0.1]).plate('root', c.deep, ([[2.55, -0.1], [2.95, -0.1], [2.95, 0.12]] as [number, number][]).map(([x, y]) => [x * s, y] as [number, number]), 0.1, [0, 0, 0.34]));
    // The shelf: cut stone with a gold lip.
    m.box('root', STONE, [5.5, 0.5, 1.5], [0, 1.16, -0.2], [0, 0, 0], 0.12).box('root', STONE_L, [5.62, 0.12, 1.62], [0, 1.4, -0.2], [0, 0, 0], 0.05).box('root', GOLD_D, [5.66, 0.05, 1.66], [0, 1.32, -0.2], [0, 0, 0], 0.02);
    for (const x of [-1.78, 1.78]) m.cyl('root', STONE_D, 0.56, 0.6, 0.06, [x, 1.46, -0.1]).ring('root', STONE_L, 0.57, 0.05, [x, 1.47, -0.1], [PI / 2, 0, 0]);
    // The plaque: enamel in the team color inside a gold frame.
    m.box('root', GOLD, [5.86, 1.3, 0.5], [0, 0.55, 0.5], [0, 0, 0], 0.2).box('root', c.dark, [5.6, 1.06, 0.56], [0, 0.55, 0.52], [0, 0, 0], 0.16).box('root', c.base, [5.5, 0.92, 0.6], [0, 0.59, 0.53], [0, 0, 0], 0.16);
    m.both((s) => { for (const y of [0.2, 0.9]) m.ball('root', GOLD_L, 0.085, [s * 2.76, y, 0.78], [1, 1, 0.6]); }); m.cyl('root', GOLD_D, 0.25, 0.27, 0.12, [0, 1.2, 0.78], [PI / 2, 0, 0]).ring('root', GOLD_L, 0.24, 0.045, [0, 1.2, 0.84]).ball('root', c.light, 0.19, [0, 1.2, 0.83], [1, 1, 0.6]);
    const root = this.solid(m), cups: THREE.Group[] = [], shades: THREE.Mesh[] = [];
    for (const x of [-1.78, 1.78]) {
      const k = new Maker(1.7);
      k.cyl('root', GOLD_D, 0.4, 0.46, 0.13, [0, 0.07, 0]).cyl('root', GOLD, 0.3, 0.38, 0.1, [0, 0.18, 0]).cyl('root', GOLD_D, 0.09, 0.13, 0.26, [0, 0.33, 0]).ball('root', GOLD_L, 0.15, [0, 0.4, 0], [1, 0.62, 1]);
      k.lathe('root', GOLD, [[0.1, 0.46], [0.36, 0.54], [0.56, 0.78], [0.63, 1.1], [0.66, 1.24], [0.6, 1.25], [0.55, 1.1]]).ring('root', GOLD_L, 0.63, 0.055, [0, 1.24, 0], [PI / 2, 0, 0]);
      k.both((s) => k.ring('root', GOLD, 0.27, 0.062, [s * 0.68, 0.93, 0], [0, 0, 0], PI * 2, [0.8, 1, 1])).ball('root', '%' + c.base, 0.16, [0, 0.9, 0.55], [1, 1, 0.55]).ring('root', GOLD_L, 0.18, 0.035, [0, 0.9, 0.58], [-0.12, 0, 0]);
      // Paint up to the brim and over it.
      k.ball('root', c.base, 0.57, [0, 1.24, 0], [1, 0.5, 1]).ball('root', c.light, 0.15, [-0.2, 1.46, 0.16], [1.3, 0.5, 1]).cap('root', c.base, 0.1, 0.3, [0.4, 1.12, 0.5], [0.1, 0, 0.1]).cap('root', c.base, 0.075, 0.12, [0.2, 1.18, 0.6], [0.1, 0, 0]).cap('root', c.base, 0.08, 0.2, [-0.5, 1.14, 0.4], [0.1, 0, -0.1]);
      const g = this.solid(k); g.position.set(x, 1.47, -0.1); const sh = this.shade(0.62, x, -0.05); cups.push(g); shades.push(sh); root.add(g, sh);
    }
    root.add(this.shade(0.66, 0, 0)); this.scene.add(root); return { root, cups, shades };
  }

  shoot(r: THREE.WebGLRenderer, w: number, h: number, o: PodiumPose): void {
    const key = o.pal.base; let s = this.sets.get(key); if (!s) { s = this.build(o.pal); this.sets.set(key, s); } for (const q of this.sets.values()) q.root.visible = q === s;
    s.cups.forEach((c, i) => {
      const at = o.cups[i], sh = s!.shades[i]; c.visible = sh.visible = at !== null && at > -0.3; if (at === null) return;
      if (at < 0) { const k = 1 + at / 0.3; c.position.y = 1.47 + (1 - k * k) * 4.2; c.scale.set(0.94, 1.14, 0.94); c.rotation.y = (1 - k) * 5; sh.scale.setScalar(0.4 + 0.6 * k); }
      else { const q = exp(-at * 6.5) * cos(at * 24); c.position.y = 1.47; c.scale.set(1 + q * 0.2, 1 - q * 0.26, 1 + q * 0.2); c.rotation.y = exp(-at * 2.6) * 1.4 + sin(o.t * 0.9 + i * 2) * 0.16; sh.scale.setScalar(1); }
    });
    for (const p of this.cast.values()) p.root.visible = false;
    if (o.hero) {
      const k = o.hero + key, m = MODELS[o.hero]; let p = this.cast.get(k); if (!p) { p = puppet(o.hero, o.pal); this.cast.set(k, p); this.scene.add(p.root); }
      p.root.visible = true; p.reset(); pose(o.hero, p.joints, o.anim, false, false); p.apply(); p.root.position.set(0, 1.48, 0); p.root.rotation.y = 0.12; p.root.scale.setScalar(min(1.95 / m.tall, 1.9 / max(1, m.wide ?? 1)));
    }
    this.lamp.intensity = o.glory * 26; r.setViewport(0, 0, w, h); r.render(this.scene, this.cam);
  }
}
let podium: Podium | null = null;
export function shootPodium(r: THREE.WebGLRenderer, w: number, h: number, o: PodiumPose): void { (podium ??= new Podium(r)).shoot(r, w, h, o); }
