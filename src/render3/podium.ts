import * as THREE from 'three';
import type { CardId } from '../data';
import type { Palette } from '../render/pen';
import type { Anim } from './anim';
import { light, puppet, surroundings } from './library';
import { Maker, outlineMaterial, toyMaterial, type Puppet } from './mesh';
import { MODELS, pose } from './models';

const { PI, sin, cos, min, max, exp } = Math;
const GOLD = '%#ffc62e', GOLD_L = '%#ffe07a', GOLD_D = '%#d98a12';
/** Width / height of the picture. */
export const PODIUM_RATIO = 1.42;
/** Height of the shelf everything stands on. */
const TOP = 1.37;
export interface PodiumPose { pal: Palette; hero: CardId | null; anim: Anim; /** Seconds since each cup touched down; negative while it falls, null for one that was not won. */ cups: (number | null)[]; t: number; /** 0..1 light on the winner. */ glory: number; /** The stand of someone who lost. */ low: boolean }

/** One player's stand after a battle: a plaque for the name, a shelf with two cups full of paint, the hero between them. */
class Podium {
  private readonly scene = new THREE.Scene(); private readonly cam = new THREE.PerspectiveCamera(20, PODIUM_RATIO, 1, 60); private readonly ink = outlineMaterial();
  private readonly dark = new THREE.MeshBasicMaterial({ color: '#0d0618', transparent: true, opacity: 0.42, depthWrite: false }); private readonly lamp = new THREE.PointLight('#fff1c0', 0, 9, 1.3);
  private readonly sets = new Map<string, { root: THREE.Group; cups: THREE.Group[]; shades: THREE.Mesh[] }>(); private readonly cast = new Map<string, Puppet>();
  constructor(r: THREE.WebGLRenderer) { this.scene.environment = surroundings(r); this.scene.environmentIntensity = 1.1; light(this.scene); this.lamp.position.set(0, 4.4, 2.6); this.scene.add(this.lamp); this.cam.position.set(0, 4.5, 14.1); this.cam.lookAt(0, 1.98, 0); }
  private solid(m: Maker): THREE.Group { const g = m.build(), mat = toyMaterial('#fff2c8'), o = new THREE.Group(); mat.envMapIntensity = 1.3; mat.fx.power.value = 0.35; o.add(new THREE.Mesh(g, mat), new THREE.Mesh(g, this.ink)); return o; }
  private shade(r: number, x: number, z: number): THREE.Mesh { const q = new THREE.Mesh(new THREE.CircleGeometry(r, 26).rotateX(-PI / 2), this.dark); q.position.set(x + 0.08, TOP + 0.045, z + 0.04); return q; }

  /** The dais: two steps of cut stone, a plaque with the team's enamel, two banners behind. After a defeat it is cracked and scattered with rubble. */
  private build(c: Palette, low: boolean): { root: THREE.Group; cups: THREE.Group[]; shades: THREE.Mesh[] } {
    const m = new Maker(1.5), S0 = low ? '#5d6484' : '#b9a9cf', S1 = low ? '#4b5272' : '#9786b4', S2 = low ? '#363c5a' : '#6d5b8f', trim = low ? '%#8b93ad' : GOLD, trimD = low ? '%#5f6786' : GOLD_D, trimL = low ? '%#b9c2dc' : GOLD_L;
    // Lower step: single blocks, so the edge is never one straight line. The front bends back at both ends.
    const block = (x: number, y: number, z: number, w: number, h: number, d: number, turn: number, i: number) => m.box('root', [S1, S2, S1, S0][i % 4], [w, h, d], [x, y, z], [0, turn, 0], 0.07);
    for (let i = 0; i < 6; i++) block(-1.88 + i * 0.75, 0.2, 0.55, 0.73, 0.42, 1.5, 0, i); m.both((s) => { for (let i = 0; i < 2; i++) block(s * (2.5 + i * 0.5), 0.2, 0.28 - i * 0.36, 0.62, 0.42 + (low && s > 0 && i ? -0.16 : 0), 1.3, s * 0.62, i + (s > 0 ? 1 : 2)); });
    m.box('root', S0, [4.62, 0.09, 1.62], [0, 0.43, 0.55], [0, 0, 0], 0.03);
    // Upper step, with the lip all the way round.
    m.box('root', S2, [4.9, 0.8, 1.35], [0, 0.82, -0.15], [0, 0, 0], 0.08); for (let i = 0; i < 7; i++) m.box('root', [S0, S1, S1, S0, S1][i % 5], [0.66, 0.34, 0.14], [-2.05 + i * 0.683, 1.0 - (i % 2) * 0.32, 0.5], [0, 0, 0], 0.05).box('root', [S1, S0][i % 2], [0.66, 0.28, 0.12], [-2.05 + i * 0.683, 0.66 + (i % 2) * 0.34, 0.49], [0, 0, 0], 0.05);
    m.box('root', S0, [5.2, 0.16, 1.7], [0, 1.28, -0.15], [0, 0, 0], 0.06).box('root', trimD, [5.12, 0.07, 1.62], [0, 1.17, -0.15], [0, 0, 0], 0.03).box('root', c.dark, [2.0, 0.035, 1.56], [0, 1.365, -0.13], [0, 0, 0], 0.01).box('root', c.base, [1.7, 0.045, 1.58], [0, 1.367, -0.13], [0, 0, 0], 0.01).box('root', c.base, [1.7, 0.2, 0.05], [0, 1.29, 0.71], [0, 0, 0], 0.02);
    m.both((s) => { for (let i = 0; i < 6; i++) m.cyl('root', trimL, 0.02, 0.035, 0.1, [s * (0.15 + i * 0.135), 1.16, 0.73]); m.cyl('root', S1, 0.5, 0.56, 0.07, [s * 1.78, 1.39, -0.12]).ring('root', trim, 0.5, 0.035, [s * 1.78, 1.42, -0.12], [PI / 2, 0, 0]); });
    // The plaque.
    const shape = (k: number, y = 0): [number, number][] => [[-1.95 * k, 0.4 * k], [-1.72 * k, 0.5 * k], [-0.5, 0.5 * k], [0, 0.6 * k + y], [0.5, 0.5 * k], [1.72 * k, 0.5 * k], [1.95 * k, 0.4 * k], [1.95 * k, -0.34 * k], [1.72 * k, -0.46 * k], [0, -0.56 * k], [-1.72 * k, -0.46 * k], [-1.95 * k, -0.34 * k]];
    m.plate('root', trimD, shape(1.05), 0.12, [0, 0.58, 1.28], [-0.12, 0, 0]).plate('root', trim, shape(1), 0.16, [0, 0.58, 1.3], [-0.12, 0, 0]).plate('root', c.deep, shape(0.9), 0.18, [0, 0.58, 1.32], [-0.12, 0, 0]).plate('root', c.dark, shape(0.86), 0.2, [0, 0.58, 1.33], [-0.12, 0, 0]);
    m.both((s) => { m.ball('root', trimL, 0.075, [s * 1.84, 0.53, 1.43], [1, 1, 0.6]); for (let i = 0; i < 7; i++) { const q = 0.25 + i * 0.27, x = s * (2.02 + sin(q) * 0.42), y = 0.12 + i * 0.15; m.plate('root', i % 2 ? trim : trimL, [[0, 0], [0.1, 0.13], [0, 0.36], [-0.1, 0.13]], 0.05, [x, y, 1.18 - i * 0.03], [-0.15, 0, -s * (1.25 - i * 0.27)]); } });
    m.ball('root', c.light, 0.17, [0, 1.06, 1.27], [1, 1, 0.6]).ring('root', trimL, 0.2, 0.045, [0, 1.06, 1.27], [-0.12, 0, 0]);
    // Banners. The defeated side's hang in rags, one pole is broken.
    m.both((s) => {
      const lean = low ? s * (s > 0 ? -0.2 : 0.07) : 0, top = low && s > 0 ? 3.1 : 4.25, x = s * 2.3, bx = x - lean * (top - 1.2); m.cyl('root', '#5a3420', 0.055, 0.07, top - 1.1, [(x + bx) / 2, (top + 1.2) / 2, -0.75], [0, 0, lean]); if (!(low && s > 0)) m.ball('root', trim, 0.12, [bx, top + 0.1, -0.75], [1, 1.6, 1]);
      m.cyl('root', trim, 0.04, 0.04, 1.3, [bx, top - 0.18, -0.66], [0, 0, PI / 2 + lean]).ball('root', trimL, 0.07, [bx - 0.66, top - 0.18 - lean * 0.65, -0.66]).ball('root', trimL, 0.07, [bx + 0.66, top - 0.18 + lean * 0.65, -0.66]);
      const cloth: [number, number][] = low ? [[-0.56, 0], [0.56, 0], [0.54, -0.85], [0.32, -0.62], [0.2, -1.25], [0.02, -0.8], [-0.14, -1.45], [-0.3, -0.95], [-0.5, -1.2]] : [[-0.56, 0], [0.56, 0], [0.56, -1.75], [0.28, -1.5], [0, -1.98], [-0.28, -1.5], [-0.56, -1.75]]; m.plate('root', low ? c.dark : c.base, cloth, 0.05, [bx, top - 0.2, -0.58], [0, 0, lean]).plate('root', trim, [[-0.57, 0.02], [0.57, 0.02], [0.57, -0.1], [-0.57, -0.1]], 0.07, [bx, top - 0.2, -0.57], [0, 0, lean]);
      if (!low) m.plate('root', c.dark, [[-0.43, -0.2], [0.43, -0.2], [0.43, -1.36], [0, -1.68], [-0.43, -1.36]], 0.07, [bx, top - 0.2, -0.575]).plate('root', '#fff0c8', [[0, -0.36], [0.2, -0.72], [0.25, -0.96], [0.17, -1.17], [0, -1.24], [-0.17, -1.17], [-0.25, -0.96], [-0.2, -0.72]], 0.1, [bx, top - 0.2, -0.575]);
    });
    if (low) { // What is left of a tower, a blade in the ground, cracks.
      for (const [x, y, z, q] of [[-2.0, 1.5, 0.1, 0.27], [-1.55, 1.45, 0.3, 0.17], [-2.3, 1.48, 0.35, 0.16], [1.7, 1.48, 0.15, 0.22], [2.15, 1.45, 0.3, 0.15], [-2.7, 0.55, 0.85, 0.24], [2.55, 0.5, 1.0, 0.27], [2.95, 0.42, 0.6, 0.2], [-2.35, 0.42, 1.3, 0.13], [2.2, 0.35, 1.45, 0.12]] as const) m.rock('root', q > 0.2 ? S1 : S0, q, [x, y, z], [1.15, 0.85, 1], [x * 3, y * 5, z]);
      m.box('root', '%#c9d2e8', [0.17, 1.15, 0.05], [1.35, 1.85, 0.2], [0.05, 0.3, -0.24], 0.02).box('root', trim, [0.5, 0.1, 0.12], [1.49, 2.4, 0.2], [0.05, 0.3, -0.24], 0.03).cyl('root', '#4a2f2c', 0.05, 0.05, 0.3, [1.54, 2.58, 0.2], [0.05, 0, -0.24]).ball('root', trim, 0.085, [1.59, 2.76, 0.2]);
      for (const [x, y, q, l] of [[-0.9, 0.85, 0.5, 0.5], [-0.75, 0.62, -0.4, 0.3], [1.5, 0.9, -0.6, 0.45], [1.62, 0.68, 0.3, 0.3]] as const) m.box('root', '#161a30', [0.035, l, 0.03], [x, y, 0.565], [0, 0, q], 0.01);
    }
    const root = this.solid(m), cups: THREE.Group[] = [], shades: THREE.Mesh[] = [];
    for (const x of [-1.78, 1.78]) {
      const k = new Maker(1.7);
      k.cyl('root', GOLD_D, 0.42, 0.48, 0.12, [0, 0.06, 0]).cyl('root', '#4a2450', 0.36, 0.4, 0.14, [0, 0.18, 0]).cyl('root', GOLD, 0.28, 0.37, 0.09, [0, 0.29, 0]).cyl('root', GOLD_D, 0.08, 0.13, 0.28, [0, 0.43, 0]).ball('root', GOLD_L, 0.14, [0, 0.47, 0], [1, 0.62, 1]);
      k.lathe('root', GOLD, [[0.1, 0.52], [0.34, 0.6], [0.5, 0.82], [0.54, 1.12], [0.63, 1.38], [0.65, 1.42], [0.58, 1.42], [0.5, 1.2]]).ring('root', GOLD_L, 0.62, 0.05, [0, 1.41, 0], [PI / 2, 0, 0]).ring('root', GOLD_D, 0.525, 0.03, [0, 1.06, 0], [PI / 2, 0, 0]); for (let i = 0; i < 10; i++) { const q = i * 0.628; k.ball('root', GOLD_L, 0.075, [sin(q) * 0.41, 0.72, cos(q) * 0.41], [0.8, 1.5, 0.8]); }
      k.both((s) => k.tube('root', GOLD, [[s * 0.52, 1.28, 0], [s * 0.86, 1.36, 0], [s * 0.92, 1.05, 0], [s * 0.66, 0.84, 0], [s * 0.44, 0.76, 0]], 0.062).ball('root', GOLD_L, 0.085, [s * 0.88, 1.33, 0])).plate('root', '*' + c.base, [[0, 0.17], [0.13, 0], [0, -0.17], [-0.13, 0]], 0.09, [0, 1.07, 0.55], [-0.12, 0, 0]).ring('root', GOLD_L, 0.185, 0.03, [0, 1.07, 0.55], [-0.12, 0, 0]);
      // Paint up to the brim and over it.
      k.ball('root', c.base, 0.56, [0, 1.41, 0], [1, 0.42, 1]).ball('root', c.light, 0.13, [-0.2, 1.6, 0.16], [1.4, 0.45, 1]).cap('root', c.base, 0.1, 0.34, [0.42, 1.24, 0.42], [0.1, 0, 0.1]).cap('root', c.base, 0.07, 0.14, [0.24, 1.32, 0.56], [0.1, 0, 0]).cap('root', c.base, 0.08, 0.22, [-0.46, 1.28, 0.36], [0.1, 0, -0.1]);
      const g = this.solid(k); g.position.set(x, TOP + 0.07, -0.1); const sh = this.shade(0.62, x, -0.05); cups.push(g); shades.push(sh); root.add(g, sh);
    }
    root.add(this.shade(0.72, 0, 0.05)); this.scene.add(root); return { root, cups, shades };
  }

  shoot(r: THREE.WebGLRenderer, w: number, h: number, o: PodiumPose): void {
    const key = o.pal.base + (o.low ? '-' : ''); let s = this.sets.get(key); if (!s) { s = this.build(o.pal, o.low); this.sets.set(key, s); } for (const q of this.sets.values()) q.root.visible = q === s;
    s.cups.forEach((c, i) => {
      const at = o.cups[i], sh = s!.shades[i]; c.visible = sh.visible = at !== null && at > -0.3; if (at === null) return;
      if (at < 0) { const k = 1 + at / 0.3; c.position.y = TOP + 0.07 + (1 - k * k) * 4.2; c.scale.set(0.94, 1.14, 0.94); c.rotation.y = (1 - k) * 5; sh.scale.setScalar(0.4 + 0.6 * k); }
      else { const q = exp(-at * 6.5) * cos(at * 24); c.position.y = TOP + 0.07; c.scale.set(1 + q * 0.2, 1 - q * 0.26, 1 + q * 0.2); c.rotation.y = exp(-at * 2.6) * 1.4 + sin(o.t * 0.9 + i * 2) * 0.16; sh.scale.setScalar(1); }
    });
    for (const p of this.cast.values()) p.root.visible = false;
    if (o.hero) {
      const k = o.hero + key, m = MODELS[o.hero]; let p = this.cast.get(k); if (!p) { p = puppet(o.hero, o.pal); this.cast.set(k, p); this.scene.add(p.root); }
      p.root.visible = true; p.reset(); pose(o.hero, p.joints, o.anim, false, false); p.apply(); p.root.position.set(0, TOP + 0.03, 0.05); p.root.rotation.y = 0.12; p.root.scale.setScalar(min(2.5 / m.tall, 2.5 / max(1, m.wide ?? 1)));
    }
    this.lamp.intensity = o.glory * 26; r.setViewport(0, 0, w, h); r.render(this.scene, this.cam);
  }
}
let podium: Podium | null = null;
export function shootPodium(r: THREE.WebGLRenderer, w: number, h: number, o: PodiumPose): void { (podium ??= new Podium(r)).shoot(r, w, h, o); }
