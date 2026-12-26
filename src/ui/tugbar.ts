import { INK, type Palette } from '../render/pen';
import { kitImage } from './kit';

export interface Tug { /** 0..1, how much the left color holds. */ share: number; time: number; you: Palette; foe: Palette; /** -1..1: which way the front is moving right now. */ push?: number; /** 0..1 extra sloshing. */ wild?: number; /** Percentages to print. Leave out for none. */ text?: [number, number]; /** Shown size of the numbers, 1 = normal. */ big?: number }

const wave = (y: number, h: number, t: number, wild: number) => Math.sin((y / h) * 5.4 + t * 3.1) * h * (0.075 + 0.16 * wild) + Math.sin((y / h) * 11 - t * 4.3) * h * (0.035 + 0.08 * wild);

/** The tug of war between the two colors: two glossy liquids in one tube, meeting in a moving splash line. Used in battle, in the finale and in the results. */
/** The pictures of the metal bar, or null while they load. */
export function tugParts(): HTMLImageElement[] | null { const p = [kitImage('tug-you'), kitImage('tug-foe'), kitImage('tug-clash')]; return p.every(Boolean) ? (p as HTMLImageElement[]) : null; }
export function drawTug(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, o: Tug): void {
  const parts = tugParts();
  if (parts) { painted(g, x, y, w, h, o, parts); label(g, x, y, w, h, o); return; }
  const r = h / 2, line = Math.max(2, h * 0.09), wild = o.wild ?? 0, X = x + w * o.share, lean = (o.push ?? 0) * h * 0.35;
  g.save(); g.lineJoin = g.lineCap = 'round';
  // Tube with a soft drop shadow and an inked rim.
  g.beginPath(); g.roundRect(x - line, y - line * 0.3, w + line * 2, h + line * 2.4, r + line); g.fillStyle = 'rgba(20,10,32,.55)'; g.fill();
  g.beginPath(); g.roundRect(x - line, y - line, w + line * 2, h + line * 2, r + line); g.fillStyle = INK; g.fill();
  g.beginPath(); g.roundRect(x, y, w, h, r); g.clip();
  const liquid = (p: Palette) => { const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, p.light); q.addColorStop(0.32, p.base); q.addColorStop(0.72, p.base); q.addColorStop(1, p.dark); return q; };
  g.fillStyle = liquid(o.foe); g.fillRect(x, y, w, h);
  // The second color carries dots, so color is never the only difference.
  g.fillStyle = 'rgba(255,255,255,.2)'; const step = h * 0.42; for (let i = 0, px = x + w - step * 0.6; px > x; px -= step, i++) { g.beginPath(); g.arc(px, y + h * (i & 1 ? 0.68 : 0.36), h * 0.065, 0, 7); g.fill(); }
  if (o.share > 0.001) {
    const front = () => { g.beginPath(); for (let i = 0; i <= 14; i++) { const q = i / 14, px = X + wave(q * h, h, o.time, wild) + lean * Math.sin(q * Math.PI); if (i) g.lineTo(px, y + q * h); else g.moveTo(px, y); } };
    if (o.share < 0.999) { front(); g.lineWidth = h * 0.42; g.strokeStyle = 'rgba(43,27,61,.2)'; g.stroke(); }
    front(); g.lineTo(x - 2, y + h); g.lineTo(x - 2, y); g.closePath(); g.fillStyle = liquid(o.you); g.fill();
    if (o.share < 0.999) { front(); g.lineWidth = line * 1.9; g.strokeStyle = INK; g.stroke(); front(); g.lineWidth = line * 0.75; g.strokeStyle = '#fff'; g.stroke(); }
  }
  // Rising bubbles.
  for (let i = 0; i < 9; i++) { const k = (o.time * (0.35 + (i % 3) * 0.12) + i * 0.37) % 1, bx = x + w * ((i * 0.618) % 1); g.beginPath(); g.arc(bx + Math.sin(o.time * 3 + i) * h * 0.05, y + h * (1.05 - k * 1.1), h * (0.035 + (i % 3) * 0.018), 0, 7); g.fillStyle = `rgba(255,255,255,${0.42 * (1 - k)})`; g.fill(); }
  // Glass highlight, and the halfway notch.
  g.beginPath(); g.roundRect(x + r * 0.6, y + h * 0.13, w - r * 1.2, h * 0.16, h * 0.08); g.fillStyle = 'rgba(255,255,255,.5)'; g.fill();
  g.fillStyle = 'rgba(43,27,61,.6)'; g.fillRect(x + w / 2 - 1, y, 2, h * 0.2); g.fillRect(x + w / 2 - 1, y + h * 0.8, 2, h * 0.2);
  g.restore(); label(g, x, y, w, h, o);
}
/** The metal bar from the interface kit: two strips that stretch, a flash where they meet, and a splat at each end. */
export function painted(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, o: Tug, [you, foe, clash]: HTMLImageElement[]): void {
  const wild = o.wild ?? 0, cap = h * 0.3, X = Math.max(x, Math.min(x + w, x + w * o.share)), body = (img: HTMLImageElement, a: number, b: number) => { if (b > a) g.drawImage(img, 2, 15, 20, 96, a, y, b - a, h); };
  g.save(); g.beginPath(); g.moveTo(x + cap, y - 2); g.lineTo(x + w - cap, y - 2); g.lineTo(x + w, y + h / 2); g.lineTo(x + w - cap, y + h + 2); g.lineTo(x + cap, y + h + 2); g.lineTo(x, y + h / 2); g.closePath(); g.fillStyle = INK; g.fill(); g.clip();
  body(foe, X, x + w); body(you, x, X);
  const t0 = y + h * 0.15, t1 = y + h * 0.83, th = t1 - t0; g.beginPath(); g.rect(x, t0, w, th); g.clip();
  // The second color carries dots, so color is never the only difference.
  g.fillStyle = 'rgba(255,255,255,.2)'; for (let i = 0, px = x + w - h * 0.4; px > X; px -= h * 0.42, i++) { g.beginPath(); g.arc(px, t0 + th * (i & 1 ? 0.7 : 0.32), h * 0.05, 0, 7); g.fill(); }
  for (let i = 0; i < 9; i++) { const k = (o.time * (0.35 + (i % 3) * 0.12) + i * 0.37) % 1; g.beginPath(); g.arc(x + w * ((i * 0.618) % 1), t1 - k * th, h * (0.03 + (i % 3) * 0.014), 0, 7); g.fillStyle = `rgba(255,255,255,${0.4 * (1 - k)})`; g.fill(); }
  if (o.share > 0.001 && o.share < 0.999) {
    const pulse = 1 + 0.06 * Math.sin(o.time * 7) + wild * 0.4, cw = th * 1.5 * pulse, cx = X + (o.push ?? 0) * h * 0.18; g.drawImage(clash, 0, 13, 100, 58, cx - cw * 0.72, t0, cw, th);
    const q = g.createRadialGradient(cx, y + h / 2, 0, cx, y + h / 2, h * 0.95 * pulse); q.addColorStop(0, 'rgba(255,255,240,.95)'); q.addColorStop(0.35, 'rgba(255,250,210,.45)'); q.addColorStop(1, 'rgba(255,250,210,0)'); g.fillStyle = q; g.fillRect(cx - h * 1.5, y, h * 3, h);
    g.beginPath(); for (let i = 0; i <= 14; i++) g.lineTo(cx + wave((i / 14) * th, th, o.time, wild), t0 + (i / 14) * th); g.lineWidth = Math.max(2, h * 0.07); g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.stroke();
  }
  g.restore();
  for (const [n, sx, on] of [['splat-you', x + h * 0.52, o.share > 0.05], ['splat-foe', x + w - h * 0.52, o.share < 0.95]] as const) { const i = kitImage(n); if (i && on) { const s = h * 1.42 * (1 + 0.03 * Math.sin(o.time * 2.4 + sx)); g.drawImage(i, sx - s / 2, y + h / 2 - s / 2, s, s * (i.height / i.width)); } }
}
function label(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, o: Tug): void {
  const r = h / 2; if (o.text) for (const s of [0, 1] as const) {
    const lead = (s === 0 ? o.share : 1 - o.share) - 0.5, size = h * 0.62 * (o.big ?? 1) * (1 + Math.max(-0.16, Math.min(0.2, lead * 0.5))), txt = `${o.text[s]}%`;
    g.save(); g.font = `900 ${size}px "Rubik Variable", sans-serif`; g.textAlign = s ? 'right' : 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round'; const tx = s ? x + w - r * 0.62 : x + r * 0.62, ty = y + h * 0.54;
    g.lineWidth = size * 0.26; g.strokeStyle = INK; g.strokeText(txt, tx, ty); g.fillStyle = '#fff'; g.fillText(txt, tx, ty); g.restore();
  }
}
