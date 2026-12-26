import { closed, type ChestPose } from '../render3/chests';
import { photoChest } from '../render3/portrait';
import { h, palettes } from './dom';
import type { ChestTier } from './rewards';

export interface ChestPicture { el: HTMLCanvasElement; pose: ChestPose; draw(): void }
/** A 3D chest on a canvas of its own. Change "pose" and call draw(). "size" is its width on screen. */
export function chestPicture(tier: ChestTier, size: number, pose: Partial<ChestPose> = {}): ChestPicture {
  const d = Math.min(2, window.devicePixelRatio || 1), el = h('canvas', 'chcv'), p = { ...closed(), ...pose }; el.width = el.height = Math.round(size * d); const g = el.getContext('2d')!, draw = () => photoChest(g, tier, palettes()[0].base, el.width, p); draw(); return { el, pose: p, draw };
}
