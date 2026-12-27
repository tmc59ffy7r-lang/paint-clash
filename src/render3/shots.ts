import * as THREE from 'three';
import type { Projectile } from '../sim/types';
import type { Palette } from '../render/pen';
import { Maker, outlineMaterial, toyMaterial } from './mesh';

const cache = new Map<string, THREE.BufferGeometry>(), ink = outlineMaterial(), mat = toyMaterial();
const STEEL = '%#d5deef', WOOD = '#9c6136';
/** Shapes of everything that flies. All of them point along +z. */
function shape(kind: string, c: Palette): THREE.BufferGeometry {
  const m = new Maker(0.8);
  switch (kind) {
    case 'balloon': m.ball('root', c.base, 0.32, [0, 0, 0], [1, 1.12, 1]).ball('root', c.light, 0.08, [-0.13, 0.13, 0.2]).cyl('root', c.dark, 0.02, 0.08, 0.1, [0, 0.38, 0]); break;
    case 'dart': m.plate('root', '#fffaf0', [[0, 0.34], [0.2, -0.24], [0, -0.12], [-0.2, -0.24]], 0.04, [0, 0, 0], [Math.PI / 2, 0, 0]).plate('root', c.base, [[0, 0.1], [0.06, -0.16], [-0.06, -0.16]], 0.1, [0, 0.03, 0], [Math.PI / 2, 0, 0]); break;
    case 'needle': m.cyl('root', '*#ffffff', 0.05, 0.05, 1.5, [0, 0, 0], [Math.PI / 2, 0, 0]).cyl('root', '*' + c.light, 0.1, 0.02, 1.1, [0, 0, -0.4], [Math.PI / 2, 0, 0]).cyl('root', STEEL, 0, 0.1, 0.34, [0, 0, 0.88], [Math.PI / 2, 0, 0]); break;
    case 'ice': m.gem('root', '*#b9f0ff', 0.17, 0.7, [0, 0, 0], [Math.PI / 2, 0, 0]).gem('root', '#dff8ff', 0.1, 0.4, [0.15, 0, -0.1], [Math.PI / 2, 0.4, 0]).gem('root', '#dff8ff', 0.1, 0.4, [-0.15, 0, -0.1], [Math.PI / 2, -0.4, 0]); break;
    case 'nib': m.plate('root', STEEL, [[0, 0.4], [0.12, 0], [-0.12, 0]], 0.05, [0, 0, 0], [Math.PI / 2, 0, 0]).cyl('root', c.base, 0.055, 0.055, 0.34, [0, 0, -0.14], [Math.PI / 2, 0, 0]); break;
    case 'spark': m.plate('root', '*#ffe95a', [[0.07, 0.5], [-0.22, 0.02], [-0.04, 0.02], [-0.12, -0.5], [0.22, 0.08], [0.04, 0.06]], 0.1, [0, 0, 0], [Math.PI / 2, 0, 0]).ball('root', '*#ffffff', 0.12); break;
    case 'lure': m.ball('root', '*' + c.base, 0.17).ball('root', '#fff6e4', 0.12, [0, -0.08, 0.02]).ring('root', STEEL, 0.17, 0.045, [0, -0.02, 0.3], [0, Math.PI / 2, 2.4], Math.PI * 1.4); break;
    case 'bolt': m.cyl('root', WOOD, 0.05, 0.05, 1.0, [0, 0, -0.1], [Math.PI / 2, 0, 0]).cyl('root', STEEL, 0, 0.13, 0.32, [0, 0, 0.54], [Math.PI / 2, 0, 0]).box('root', c.base, [0.26, 0.03, 0.24], [0, 0, -0.5]).box('root', c.base, [0.03, 0.26, 0.24], [0, 0, -0.5]); break;
    case 'boomerang': m.both((s) => m.box('root', WOOD, [0.18, 0.07, 0.6], [s * 0.2, 0, 0], [0, s * 0.72, 0], 0.03).box('root', c.base, [0.185, 0.075, 0.2], [s * 0.39, 0, 0.21], [0, s * 0.72, 0], 0.03)); break;
    case 'hook': m.cyl('root', WOOD, 0.045, 0.045, 0.9, [0, 0, -0.1], [Math.PI / 2, 0, 0]).cyl('root', STEEL, 0, 0.14, 0.34, [0, 0, 0.5], [Math.PI / 2, 0, 0]).both((s) => m.cyl('root', STEEL, 0, 0.05, 0.3, [s * 0.14, 0, 0.3], [-Math.PI / 2, 0, s * 0.7])).box('root', c.base, [0.2, 0.03, 0.2], [0, 0, -0.5]); break;
    case 'wisp': m.ball('root', '*#fff2a8', 0.19).ball('root', '*' + c.light, 0.12, [0, 0.05, -0.2]).ball('root', '*' + c.base, 0.08, [0, 0.02, -0.38]); break;
    case 'breath': m.ball('root', '#4b3c86', 0.27).ball('root', '*' + c.base, 0.22, [0, 0.06, 0.12]).ball('root', '*#ff9a3a', 0.13, [0, 0.08, 0.24]).ball('root', '#4b3c86', 0.18, [0.06, 0.05, -0.26]).ball('root', '#4b3c86', 0.11, [-0.04, 0, -0.45]); break;
    case 'shell': m.ball('root', '#33243f', 0.36).cyl('root', c.base, 0.37, 0.37, 0.16).ball('root', '#6b5a80', 0.09, [-0.14, 0.2, 0.2]); break;
    case 'cannon': m.ball('root', '#33243f', 0.3).ball('root', '*' + c.base, 0.21, [0, 0, 0.14]).ball('root', '*' + c.light, 0.1, [0, 0.02, 0.27]); break;
    case 'note': m.ball('root', '*' + c.light, 0.15, [-0.14, -0.14, 0], [1.25, 0.9, 0.8]).ball('root', '*' + c.light, 0.15, [0.22, -0.08, 0], [1.25, 0.9, 0.8]).box('root', '*' + c.base, [0.05, 0.5, 0.06], [0.0, 0.1, 0]).box('root', '*' + c.base, [0.05, 0.5, 0.06], [0.36, 0.16, 0]).box('root', '*' + c.base, [0.42, 0.11, 0.07], [0.18, 0.37, 0], [0, 0, 0.16]); break;
    case 'coal': m.rock('root', '#3a2f3a', 0.2).rock('root', '*#ff8a2a', 0.17, [0.03, 0.03, 0.03], [1.1, 1.1, 1.1], [0.6, 0.4, 0]).ball('root', '*#ffd35a', 0.1, [0, 0, -0.24]); break;
    case 'web': m.ball('root', '#ffffff', 0.17).ring('root', '#ffffff', 0.25, 0.03).ring('root', '#ffffff', 0.25, 0.03, [0, 0, 0], [0, 1.2, 0]).ring('root', c.light, 0.21, 0.03, [0, 0, 0], [1.3, 0, 0]).cyl('root', '#ffffff', 0.02, 0.05, 0.5, [0, 0, -0.35], [Math.PI / 2, 0, 0]); break;
    case 'star': m.gem('root', '*#ffe27a', 0.15, 0.62).gem('root', '*#ffe27a', 0.15, 0.62, [0, 0, 0], [0, 0, Math.PI / 2]).ball('root', '*#ffffff', 0.13).ball('root', '*' + c.light, 0.1, [0, 0, -0.28]).ball('root', '*' + c.base, 0.06, [0, 0, -0.45]); break;
    case 'skull': m.ball('root', '*#c9fff4', 0.22, [0, 0.03, 0], [1, 0.95, 1.05]).box('root', '*#c9fff4', [0.2, 0.12, 0.16], [0, -0.17, 0.08], [0, 0, 0], 0.03).both((s) => m.ball('root', '#0d2a2a', 0.065, [s * 0.085, 0.03, 0.19])).ball('root', '*#4fe6cf', 0.16, [0, 0, -0.24]).ball('root', '*' + c.base, 0.09, [0, 0.02, -0.44]); break;
    case 'sand': m.ball('root', '#e6c88a', 0.22).ball('root', '#c79c55', 0.15, [0.1, 0.06, -0.2]).ball('root', '*' + c.light, 0.09, [-0.05, 0.05, 0.16]).ball('root', '#e6c88a', 0.1, [-0.06, 0, -0.38]); break;
    case 'fire': m.ball('root', '*#ff8a2a', 0.24).ball('root', '*#ffe08a', 0.16, [0, 0.02, 0.12]).cyl('root', '*#ff5a2a', 0.18, 0, 0.6, [0, 0, -0.34], [Math.PI / 2, 0, 0]).ball('root', '*' + c.base, 0.08, [0, 0.04, -0.5]); break;
    default: m.ball('root', c.base, 0.24).ball('root', c.light, 0.07, [-0.08, 0.1, 0.16]).ball('root', c.base, 0.14, [0, 0, -0.2]);
  }
  return m.build();
}
/** (x, y, z) is where it left, in tiles. */
export interface ShotView { root: THREE.Group; spin: number; x: number; y: number; z: number; kind: string }
export function shotView(s: Projectile, tower: boolean, c: Palette): ShotView {
  const kind = tower ? 'cannon' : s.def.kind, key = kind + c.base; let g = cache.get(key); if (!g) { g = shape(kind, c); cache.set(key, g); }
  const root = new THREE.Group(), a = new THREE.Mesh(g, mat), b = new THREE.Mesh(g, ink); a.castShadow = true; root.add(a, b); return { root, spin: Math.random() * 6, x: 0, y: 0, z: 0, kind };
}
