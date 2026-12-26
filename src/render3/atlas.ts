import * as THREE from 'three';
import { INK, Pen } from '../render/pen';

export type FxName = 'dot' | 'drop' | 'ring' | 'star' | 'flake' | 'puff' | 'white' | 'splat0' | 'splat1' | 'splat2' | 'shadow' | 'glow' | 'spark'
  | 'baseA' | 'baseB' | 'arrow' | 'reticle' | 'slash' | 'bang' | 'tank' | 'melee' | 'ranged' | 'cover' | 'pressed' | 'block' | 'crack' | 'tongue' | 'chev' | 'ghost' | 'disc' | 'line' | 'dash' | 'cross' | 'bolt' | 'heart' | 'swirl' | 'leaf' | Digit;
type Digit = `n${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9}`;

export interface Cut { u: number; v: number; du: number; dv: number; /** Height divided by width. */ asp: number }

/** Every flat shape used for effects, markers, bars and numbers, drawn once into one texture: the whole layer costs a few draw calls. */
export class Atlas {
  readonly fx = {} as Record<FxName, Cut>;
  readonly tex: THREE.CanvasTexture;
  private readonly g: CanvasRenderingContext2D;
  private x = 2; private y = 2; private row = 0;
  static readonly SIZE = 2048;
  constructor() {
    const c = document.createElement('canvas'); c.width = c.height = Atlas.SIZE; this.g = c.getContext('2d')!;
    this.effects(1.6); this.tex = new THREE.CanvasTexture(c); this.tex.flipY = false; this.tex.generateMipmaps = true; this.tex.minFilter = THREE.LinearMipmapLinearFilter; this.tex.premultiplyAlpha = true;
  }
  private put(name: FxName, img: HTMLCanvasElement, w: number, h: number): void {
    const S = Atlas.SIZE, pad = 6; if (this.x + img.width + pad > S) { this.x = 2; this.y += this.row + pad; this.row = 0; }
    this.g.drawImage(img, this.x, this.y); this.fx[name] = { u: this.x / S, v: this.y / S, du: img.width / S, dv: img.height / S, asp: h / w }; this.x += img.width + pad; this.row = Math.max(this.row, img.height);
  }
  private effects(k: number): void {
    const make = (name: FxName, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
      const c = document.createElement('canvas'); c.width = Math.ceil(w * k); c.height = Math.ceil(h * k);
      const g = c.getContext('2d')!; g.scale(k, k); g.translate(w / 2, h / 2); draw(g); this.put(name, c, w, h);
    };
    make('white', 8, 8, (g) => { g.fillStyle = '#fff'; g.fillRect(-4, -4, 8, 8); });
{ const q = this.fx.white; q.u += q.du * 0.3; q.v += q.dv * 0.3; q.du *= 0.4; q.dv *= 0.4; }
    make('dot', 26, 26, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 11, 0, 7); g.fill(); });
    make('drop', 30, 40, (g) => { const p = new Pen(g); p.toy((c) => { c.moveTo(0, -15); c.bezierCurveTo(4, -6, 10, -2, 10, 5); c.arc(0, 5, 10, 0, Math.PI); c.bezierCurveTo(-10, -2, -4, -6, 0, -15); }, '#ffffff', '#dddddd', -2, -2, 2.5); });
    make('ring', 108, 108, (g) => { g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 50, 0, 7); g.stroke(); });
    make('star', 36, 36, (g) => { g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 8; i++) { const r = i & 1 ? 4 : 16, q = (i * Math.PI) / 4; g.lineTo(Math.cos(q) * r, Math.sin(q) * r); } g.closePath(); g.fill(); });
    make('spark', 34, 34, (g) => { g.beginPath(); for (let i = 0; i < 12; i++) { const r = i & 1 ? 6 : 14, q = (i * Math.PI) / 6; g.lineTo(Math.cos(q) * r, Math.sin(q) * r); } g.closePath(); g.strokeStyle = INK; g.lineWidth = 4; g.lineJoin = 'round'; g.stroke(); g.fillStyle = '#fff'; g.fill(); });
    make('flake', 26, 26, (g) => { g.strokeStyle = '#fff'; g.lineWidth = 3; g.lineCap = 'round'; for (let i = 0; i < 3; i++) { const q = (i * Math.PI) / 3; g.beginPath(); g.moveTo(-Math.cos(q) * 9, -Math.sin(q) * 9); g.lineTo(Math.cos(q) * 9, Math.sin(q) * 9); g.stroke(); } });
    // Battlefield markers. baseA / baseB: ring under own / enemy feet (full versus broken, so it also reads without color).
    make('baseA', 104, 104, (g) => { g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.arc(0, 0, 44, 0, 7); g.fill(); g.strokeStyle = 'rgba(43,27,61,.75)'; g.lineWidth = 14; g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 7; g.stroke(); });
    make('baseB', 104, 104, (g) => { g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.arc(0, 0, 44, 0, 7); g.fill(); for (const [w, c] of [[15, 'rgba(43,27,61,.8)'], [8, '#fff']] as const) { g.strokeStyle = c; g.lineWidth = w; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(0, 0, 44, (i * Math.PI) / 3 + 0.16, ((i + 1) * Math.PI) / 3 - 0.16); g.stroke(); } } });
    make('arrow', 34, 34, (g) => { g.beginPath(); g.moveTo(-9, -12); g.lineTo(12, 0); g.lineTo(-9, 12); g.lineTo(-4, 0); g.closePath(); g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 8; g.stroke(); g.fillStyle = '#fff'; g.fill(); });
    make('reticle', 112, 112, (g) => { for (const [w, c] of [[13, INK], [7, '#fff']] as const) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; for (let i = 0; i < 4; i++) { const q = Math.PI / 4 + (i * Math.PI) / 2; g.beginPath(); g.arc(0, 0, 46, q - 0.36, q + 0.36); g.stroke(); } } });
    make('slash', 90, 90, (g) => { g.beginPath(); g.arc(0, 0, 38, -1.15, 1.15); g.quadraticCurveTo(36, 0, 38 * Math.cos(-1.15), 38 * Math.sin(-1.15)); g.closePath(); g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 7; g.stroke(); g.fillStyle = '#fff'; g.fill(); });
    const icon = (name: FxName, draw: (g: CanvasRenderingContext2D) => void, back = INK) => make(name, 40, 40, (g) => { g.lineJoin = g.lineCap = 'round'; g.fillStyle = back; g.beginPath(); g.arc(0, 0, 18, 0, 7); g.fill(); draw(g); });
    const shield = (g: CanvasRenderingContext2D, k: number) => { g.beginPath(); g.moveTo(0, -12 * k); g.quadraticCurveTo(6 * k, -8 * k, 10 * k, -8 * k); g.quadraticCurveTo(11 * k, 7 * k, 0, 13 * k); g.quadraticCurveTo(-11 * k, 7 * k, -10 * k, -8 * k); g.quadraticCurveTo(-6 * k, -8 * k, 0, -12 * k); g.closePath(); };
    icon('tank', (g) => { g.fillStyle = '#fff'; shield(g, 0.95); g.fill(); });
    icon('melee', (g) => { g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.moveTo(-5, 5); g.lineTo(9, -9); g.stroke(); g.lineWidth = 4; g.beginPath(); g.moveTo(-9, 0); g.lineTo(0, 9); g.moveTo(-5, 5); g.lineTo(-10, 10); g.stroke(); });
    icon('ranged', (g) => { g.strokeStyle = '#fff'; g.lineWidth = 3.6; g.beginPath(); g.arc(0, 0, 8, 0, 7); g.stroke(); for (let i = 0; i < 4; i++) { const q = (i * Math.PI) / 2; g.beginPath(); g.moveTo(Math.cos(q) * 7, Math.sin(q) * 7); g.lineTo(Math.cos(q) * 13, Math.sin(q) * 13); g.stroke(); } });
    icon('cover', (g) => { g.strokeStyle = INK; g.lineWidth = 5; for (const y of [4, -4]) { g.beginPath(); g.moveTo(-8, y + 4); g.lineTo(0, y - 4); g.lineTo(8, y + 4); g.stroke(); } }, '#7be35c');
    icon('pressed', (g) => { g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, -10); g.lineTo(0, 1); g.moveTo(0, 9.5); g.lineTo(0, 10); g.stroke(); }, '#e0263c');
    make('bang', 30, 52, (g) => { for (const [w, c] of [[17, INK], [9, '#fff']] as const) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -15); g.lineTo(0, 3); g.moveTo(0, 15.5); g.lineTo(0, 16); g.stroke(); } });
    make('block', 60, 60, (g) => { shield(g, 1.9); g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 9; g.stroke(); g.fillStyle = '#dfe9ff'; g.fill(); g.strokeStyle = '#8fb8ff'; g.lineWidth = 4; g.beginPath(); g.moveTo(-8, 0); g.lineTo(-2, 7); g.lineTo(9, -7); g.stroke(); });
    make('crack', 110, 110, (g) => { g.lineCap = g.lineJoin = 'round'; for (const [w, c] of [[9, 'rgba(255,255,255,.55)'], [5, 'rgba(43,27,61,.85)']] as const) { g.strokeStyle = c; g.lineWidth = w; for (let i = 0; i < 7; i++) { const q = (i * Math.PI * 2) / 7 + 0.3, l = 30 + ((i * 17) % 20), b = q + (i & 1 ? 0.35 : -0.35); g.beginPath(); g.moveTo(Math.cos(q) * 8, Math.sin(q) * 8); g.lineTo(Math.cos(b) * l * 0.55, Math.sin(b) * l * 0.55); g.lineTo(Math.cos(q) * l, Math.sin(q) * l); g.stroke(); } } });
    // A lash of paint: enemy ground striking back at whoever is breaking it.
    make('tongue', 70, 84, (g) => { g.beginPath(); g.moveTo(-28, 34); g.quadraticCurveTo(-26, 12, -20, 2); g.quadraticCurveTo(-16, 14, -11, 15); g.quadraticCurveTo(-10, -14, 6, -36); g.quadraticCurveTo(4, -8, 11, 12); g.quadraticCurveTo(17, 8, 21, -8); g.quadraticCurveTo(24, 14, 28, 34); g.quadraticCurveTo(0, 42, -28, 34); g.closePath(); g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 6; g.stroke(); g.fillStyle = '#fff'; g.fill(); });
    make('chev', 44, 34, (g) => { g.lineJoin = g.lineCap = 'round'; for (const [w, c] of [[16, INK], [9, '#fff']] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(-12, 6); g.lineTo(0, -5); g.lineTo(12, 6); g.stroke(); } });
    // The little spirit that leaves a defeated character: halo, crossed-out eyes, wavy hem.
    make('ghost', 72, 96, (g) => {
      g.lineJoin = g.lineCap = 'round'; g.beginPath(); g.moveTo(-24, 34); g.bezierCurveTo(-27, 4, -26, -26, 0, -26); g.bezierCurveTo(26, -26, 27, 4, 24, 34); for (let i = 0; i < 3; i++) { const x = 24 - i * 16; g.quadraticCurveTo(x - 4, 44, x - 8, 35); g.quadraticCurveTo(x - 12, 27, x - 16, 34); } g.closePath();
      g.strokeStyle = INK; g.lineWidth = 9; g.stroke(); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = INK; g.lineWidth = 4.5; for (const x of [-10, 10]) { g.beginPath(); g.moveTo(x - 5, -10); g.lineTo(x + 5, 0); g.moveTo(x + 5, -10); g.lineTo(x - 5, 0); g.stroke(); }
      g.beginPath(); g.ellipse(0, 11, 5, 6, 0, 0, 7); g.fillStyle = INK; g.fill(); for (const [w, c] of [[10, INK], [5, '#fff']] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.ellipse(0, -38, 15, 5, 0, 0, 7); g.stroke(); }
    });
    const soft = (name: FxName, r: number, a: number, col: string) => make(name, r * 2, r * 2, (g) => { const q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, col + a + ')'); q.addColorStop(0.55, col + a * 0.75 + ')'); q.addColorStop(1, col + '0)'); g.fillStyle = q; g.fillRect(-r, -r, r * 2, r * 2); });
    soft('puff', 24, 0.9, 'rgba(255,255,255,'); soft('glow', 50, 0.85, 'rgba(255,255,255,'); soft('shadow', 32, 0.6, 'rgba(43,27,61,');
    for (const n of [0, 1, 2]) make(`splat${n}` as FxName, 120, 120, (g) => {
      // Original splat shapes: a pool with rounded arms of different lengths and a few loose drops.
      g.fillStyle = g.strokeStyle = '#fff'; g.lineCap = 'round'; g.beginPath(); g.ellipse(0, 0, 27, 24, n, 0, 7); g.fill();
      const N = 7 + n;
      for (let i = 0; i < N; i++) {
        const q = ((i + 0.35 * Math.sin(i * 5 + n)) * Math.PI * 2) / N, len = 27 + ((i * 29 + n * 17) % 19), w = 11 + ((i * 13 + n * 7) % 9), x = Math.cos(q), y = Math.sin(q);
        g.lineWidth = w; g.beginPath(); g.moveTo(x * 14, y * 14); g.lineTo(x * len, y * len); g.stroke();
        g.beginPath(); g.arc(x * len, y * len, w * 0.68, 0, 7); g.fill();
        if ((i + n) % 3 === 0) { g.beginPath(); g.arc(x * (len + 12), y * (len + 12), 3.4, 0, 7); g.fill(); }
      }
    });

    make('disc', 200, 200, (g) => { g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.arc(0, 0, 96, 0, 7); g.fill(); const q = g.createRadialGradient(0, 0, 40, 0, 0, 96); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = q; g.fill(); });
    make('line', 200, 200, (g) => { for (const [w, c] of [[7, 'rgba(43,27,61,.7)'], [3.4, '#fff']] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(0, 0, 95, 0, 7); g.stroke(); } });
    make('dash', 200, 200, (g) => { g.lineCap = 'round'; for (const [w, c] of [[9, 'rgba(43,27,61,.75)'], [5, '#fff']] as const) { g.strokeStyle = c; g.lineWidth = w; for (let i = 0; i < 16; i++) { g.beginPath(); g.arc(0, 0, 93, (i * Math.PI) / 8, (i * Math.PI) / 8 + 0.22); g.stroke(); } } });
    make('cross', 60, 60, (g) => { g.fillStyle = '#e0263c'; g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 25, 0, 7); g.fill(); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.moveTo(-9, -9); g.lineTo(9, 9); g.moveTo(9, -9); g.lineTo(-9, 9); g.stroke(); });
    make('bolt', 60, 200, (g) => { g.lineJoin = 'round'; const p = () => { g.beginPath(); g.moveTo(8, -96); g.lineTo(-14, -30); g.lineTo(6, -34); g.lineTo(-12, 26); g.lineTo(5, 20); g.lineTo(-6, 96); g.lineTo(20, 2); g.lineTo(4, 8); g.lineTo(22, -52); g.lineTo(4, -48); g.lineTo(18, -96); g.closePath(); }; p(); g.strokeStyle = 'rgba(255,214,60,.9)'; g.lineWidth = 9; g.stroke(); g.fillStyle = '#fff'; g.fill(); });
    make('heart', 40, 40, (g) => { g.lineCap = 'round'; for (const [w, c] of [[14, INK], [7, '#9cff7a']] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(0, -10); g.lineTo(0, 10); g.moveTo(-10, 0); g.lineTo(10, 0); g.stroke(); } });
    make('swirl', 200, 200, (g) => { g.lineCap = 'round'; for (let a = 0; a < 4; a++) { g.strokeStyle = a & 1 ? 'rgba(255,255,255,.55)' : '#fff'; for (let i = 0; i < 26; i++) { const k = i / 26, q = (a * Math.PI) / 2 + k * 3.6, r = 8 + k * 84; g.lineWidth = 3 + 9 * Math.sin(k * Math.PI); g.beginPath(); g.arc(0, 0, r, q, q + 0.24); g.stroke(); } } });
    make('leaf', 30, 30, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -13); g.quadraticCurveTo(11, 0, 0, 13); g.quadraticCurveTo(-11, 0, 0, -13); g.fill(); });
    for (let d = 0; d < 10; d++) make(`n${d as 0}`, 38, 52, (g) => { g.font = '900 44px "Rubik Variable", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 11; g.strokeText(String(d), 0, 3); g.fillStyle = '#fff'; g.fillText(String(d), 0, 3); });
  }
}
