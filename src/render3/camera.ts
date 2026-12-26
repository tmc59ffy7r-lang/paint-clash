import * as THREE from 'three';
import { COLS, ROWS } from '../sim/match';

export interface Spot { x: number; y: number; /** Pixels per tile at this depth. */ k: number }
export interface Box { x: number; y: number; w: number; h: number }
const FOV = 32, RAD = Math.PI / 180, V = new THREE.Vector3();
/** Tiles to world: one tile is one unit, the middle of the arena is the origin, up is y. */
export const wx = (x: number) => x - COLS / 2, wz = (y: number) => y - ROWS / 2;

/** The fixed high camera over the arena. at() and toTile() are exact inverses on the ground, so a finger points at the tile it sees. */
export class Camera {
  readonly eye = new THREE.PerspectiveCamera(FOV, 1, 4, 160);
  /** How far the eye is from the middle of the picture. */ dist = 60;
  width = 360; height = 640; tw = 20; th = 16;
  private dx = 0; private dy = 0;
  private readonly m = new THREE.Matrix4(); private readonly inv = new THREE.Matrix4();

  /** Fits the whole arena into "box", a part of a canvas of w by h pixels. The world around it fills the rest. */
  fit(w: number, h: number, box: Box): void {
    this.width = w; this.height = h; const front = 0.35, wideAt = COLS * 1.035;
    let best = 0, bestPitch = 56, bestD = 40;
    for (let pitch = 50; pitch <= 62; pitch += 2) {
      let lo = 10, hi = 200;
      for (let i = 0; i < 24; i++) { const d = (lo + hi) / 2, b = this.outline(pitch, d, wideAt, front); if (b.w > box.w || b.h > box.h) lo = d; else hi = d; }
      const b = this.outline(pitch, hi, wideAt, front), score = b.w * b.h * (1 - Math.abs(pitch - 56) * 0.003); if (score > best) { best = score; bestPitch = pitch; bestD = hi; }
    }
    const b = this.outline(bestPitch, bestD, wideAt, front); this.dx = box.x + box.w / 2 - b.cx; this.dy = box.y + box.h / 2 - b.cy; this.aim(0, 0, bestPitch, bestD);
  }
  /** Close view for the little demo stage: "wide" tiles across, looking at one spot. */
  focus(w: number, h: number, x: number, y: number, wide: number): void {
    this.width = w; this.height = h; this.dx = this.dy = 0; const d = (wide / 2) / (Math.tan((FOV / 2) * RAD) * (w / h)); this.aim(wx(x), wz(y), 50, d); this.tw = this.at(x, y).k;
  }
  private place(px: number, pz: number, pitch: number, d: number): void {
    const e = this.eye; e.aspect = this.width / this.height; e.position.set(px, Math.sin(pitch * RAD) * d, pz + Math.cos(pitch * RAD) * d); e.lookAt(px, 0, pz); e.clearViewOffset(); e.updateProjectionMatrix(); e.updateMatrixWorld(true);
  }
  private outline(pitch: number, d: number, wide: number, front: number): { w: number; h: number; cx: number; cy: number } {
    this.place(0, 0, pitch, d); const p = (x: number, z: number) => { V.set(x, 0, z).project(this.eye); return [((V.x + 1) / 2) * this.width, ((1 - V.y) / 2) * this.height]; };
    const a = p(-wide / 2, ROWS / 2 + front), b = p(wide / 2, ROWS / 2 + front), t = p(0, -ROWS / 2 - 0.4); return { w: b[0] - a[0], h: a[1] - t[1], cx: this.width / 2, cy: (a[1] + t[1]) / 2 };
  }
  private aim(px: number, pz: number, pitch: number, d: number): void {
    this.dist = d; this.place(px, pz, pitch, d); this.eye.setViewOffset(this.width, this.height, -this.dx, -this.dy, this.width, this.height); this.eye.updateMatrixWorld(true);
    this.m.multiplyMatrices(this.eye.projectionMatrix, this.eye.matrixWorldInverse); this.inv.copy(this.m).invert(); this.tw = this.at(COLS / 2, ROWS).k; this.th = (this.at(COLS / 2, ROWS).y - this.at(COLS / 2, 0).y) / ROWS;
  }
  /** Tile position, and height above the ground in tiles, to pixels. */
  at(x: number, y: number, z = 0): Spot {
    const e = this.m.elements, X = wx(x), Z = wz(y), w = e[3] * X + e[7] * z + e[11] * Z + e[15];
    return { x: (((e[0] * X + e[4] * z + e[8] * Z + e[12]) / w + 1) / 2) * this.width, y: ((1 - (e[1] * X + e[5] * z + e[9] * Z + e[13]) / w) / 2) * this.height, k: (this.eye.projectionMatrix.elements[5] * this.height) / 2 / w };
  }
  toTile(px: number, py: number): [number, number] {
    const nx = (px / this.width) * 2 - 1, ny = 1 - (py / this.height) * 2, a = V.set(nx, ny, -1).applyMatrix4(this.inv).clone(), b = V.set(nx, ny, 1).applyMatrix4(this.inv), t = a.y / (a.y - b.y || 1e-6);
    return [a.x + (b.x - a.x) * t + COLS / 2, a.z + (b.z - a.z) * t + ROWS / 2];
  }
}
