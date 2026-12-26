import theme from '../data/theme.json';

export interface Palette { name: string; base: string; light: string; dark: string; deep: string; floor: string; floorDeep: string }
export const INK = theme.ink;
export const PAPER = theme.paper;
export const PAIRS = theme.pairs as unknown as Record<'classic' | 'colorblind', [Palette, Palette]>;
export type PairId = keyof typeof PAIRS;

export const WOOD = '#d99a5b', WOOD_D = '#a8683a', STEEL = '#dfe4ee', STEEL_D = '#a3aabf', CREAM = '#fff4dd', SKIN = '#ffd9b3', SKIN_D = '#eab083', SUN = '#ffc93c';

/** Thin helper around Canvas2D, tuned for one look: thick ink outline, soft two-tone fill, glossy highlight. */
export class Pen {
  constructor(readonly c: CanvasRenderingContext2D) { c.lineJoin = 'round'; c.lineCap = 'round'; }

  /** Fill with a light-to-dark gradient and outline whatever path "build" draws. */
  shape(build: (c: CanvasRenderingContext2D) => void, light: string, dark: string, box: [number, number, number, number], lw = 5): void {
    const c = this.c;
    c.beginPath(); build(c); c.closePath();
    const g = c.createLinearGradient(box[0], box[1], box[2] * 0.6 + box[0] * 0.4, box[3]);
    g.addColorStop(0, light); g.addColorStop(0.55, light); g.addColorStop(1, dark);
    c.fillStyle = g;
    if (lw) { c.strokeStyle = INK; c.lineWidth = lw * 2; c.stroke(); }
    c.fill();
  }
  /** Same, with a flat inner shade along the lower edge for a toy-plastic look. */
  toy(build: (c: CanvasRenderingContext2D) => void, base: string, shade: string, dx = -5, dy = -6, lw = 5): void {
    const c = this.c;
    c.beginPath(); build(c); c.closePath();
    c.strokeStyle = INK; c.lineWidth = lw * 2; c.stroke();
    c.fillStyle = shade; c.fill();
    c.save(); c.clip(); c.translate(dx, dy); c.beginPath(); build(c); c.closePath(); c.fillStyle = base; c.fill(); c.restore();
  }
  ell(x: number, y: number, rx: number, ry: number, base: string, shade?: string, lw = 5): void {
    const b = (c: CanvasRenderingContext2D) => c.ellipse(x, y, rx, ry, 0, 0, 7);
    if (shade) this.toy(b, base, shade, -rx * 0.18, -ry * 0.2, lw); else { this.c.beginPath(); b(this.c); if (lw) { this.c.strokeStyle = INK; this.c.lineWidth = lw * 2; this.c.stroke(); } this.c.fillStyle = base; this.c.fill(); }
  }
  rr(x: number, y: number, w: number, h: number, r: number, base: string, shade?: string, lw = 5): void {
    const b = (c: CanvasRenderingContext2D) => c.roundRect(x, y, w, h, r);
    if (shade) this.toy(b, base, shade, -Math.min(6, w * 0.15), -Math.min(6, h * 0.15), lw); else { this.c.beginPath(); b(this.c); if (lw) { this.c.strokeStyle = INK; this.c.lineWidth = lw * 2; this.c.stroke(); } this.c.fillStyle = base; this.c.fill(); }
  }
  line(pts: number[], w: number, color = INK, curve = false): void {
    const c = this.c; c.beginPath(); c.moveTo(pts[0], pts[1]);
    if (curve) c.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]); else for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.strokeStyle = color; c.lineWidth = w; c.stroke();
  }
  /** Outlined tube: arms, legs, sticks. */
  tube(pts: number[], w: number, color: string, curve = false, lw = 5): void { this.line(pts, w + lw * 2, INK, curve); this.line(pts, w, color, curve); }
  /** White gloss mark. */
  gloss(x: number, y: number, rx: number, ry: number, rot = -0.5, a = 0.75): void {
    const c = this.c; c.save(); c.globalAlpha = a; c.fillStyle = '#fff'; c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, 7); c.fill(); c.restore();
  }
  dot(x: number, y: number, r: number, color: string): void { const c = this.c; c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  eye(x: number, y: number, r: number, look = 0.25, pupil = 0.55, ry = r * 1.15): void {
    const c = this.c;
    c.beginPath(); c.ellipse(x, y, r, ry, 0, 0, 7); c.strokeStyle = INK; c.lineWidth = 6; c.stroke(); c.fillStyle = '#fff'; c.fill();
    this.dot(x + r * look, y + r * 0.08, r * pupil, INK);
    this.dot(x + r * look - r * 0.16, y - r * 0.2, r * 0.2, '#fff');
  }
  /** A paint drip edge: a band whose lower side hangs in rounded drops. */
  drips(x0: number, x1: number, yTop: number, y: number, lens: number[]): (c: CanvasRenderingContext2D) => void {
    return (c) => {
      const w = (x1 - x0) / lens.length;
      c.moveTo(x0, yTop); c.lineTo(x1, yTop); c.lineTo(x1, y);
      for (let i = lens.length - 1; i >= 0; i--) {
        const r = x0 + w * (i + 1), l = x0 + w * i, m = (r + l) / 2, b = y + lens[i];
        c.bezierCurveTo(r - w * 0.05, b + w * 0.35, l + w * 0.05, b + w * 0.35, l + w * 0.06, y + (i ? 1 : 0)); void m;
      }
      c.lineTo(x0, yTop);
    };
  }
}
