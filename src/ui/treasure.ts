/** Coin, diamond and cup, painted large and with care: these are the things the player owns, on every screen. */
type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2, INK = '#1d0f2c', { sin, cos } = Math;
const line = (g: G, x0: number, y0: number, x1: number, y1: number, s: [number, string][]) => { const q = g.createLinearGradient(x0, y0, x1, y1); for (const [o, c] of s) q.addColorStop(o, c); return q; };
const poly = (g: G, p: number[][], fill: string | CanvasGradient) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = fill; g.fill(); };
const star = (g: G, x: number, y: number, r: number) => { g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, k = i % 2 ? r * 0.2 : r; g.lineTo(x + cos(a) * k, y + sin(a) * k); } g.fill(); };
const disc = (g: G, x: number, y: number, r: number, f: string | CanvasGradient) => { g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };

function coin(g: G): void {
  disc(g, 50, 54, 44, INK); disc(g, 50, 50, 45, INK); disc(g, 50, 53, 41, '#9a5208'); disc(g, 50, 49, 41, line(g, 15, 10, 85, 92, [[0, '#fff3b0'], [0.3, '#ffcf45'], [0.6, '#f0a01c'], [1, '#c26a08']]));
  g.strokeStyle = 'rgba(130,62,0,.6)'; g.lineWidth = 1.7; for (let i = 0; i < 44; i++) { const a = (i / 44) * TAU; g.beginPath(); g.moveTo(50 + cos(a) * 36, 49 + sin(a) * 36); g.lineTo(50 + cos(a) * 40, 49 + sin(a) * 40); g.stroke(); }
  disc(g, 50, 49, 34, line(g, 22, 20, 78, 80, [[0, '#a45a08'], [0.5, '#d98a14'], [1, '#fff0a0']])); disc(g, 50, 49, 31, line(g, 26, 22, 74, 78, [[0, '#ffb92b'], [0.5, '#ffd257'], [1, '#e8951a']]));
  const drop = new Path2D('M50 22C55 36 68 42 68 56A18 18 0 0 1 32 56C32 42 45 36 50 22Z'); g.save(); g.translate(1.5, 2.5); g.fillStyle = '#a85c08'; g.fill(drop); g.restore(); g.fillStyle = line(g, 36, 24, 64, 74, [[0, '#fffbe0'], [0.5, '#ffe382'], [1, '#f2a92a']]); g.fill(drop); g.strokeStyle = 'rgba(150,80,0,.55)'; g.lineWidth = 1.4; g.stroke(drop); g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.ellipse(42, 55, 3, 7, 0.3, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(255,255,240,.95)'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.arc(50, 49, 38.5, 3.5, 4.6); g.stroke(); star(g, 23, 21, 10);
}
function gem(g: G): void {
  const T = [[24, 16], [50, 13], [76, 16]], L = [6, 40], R = [94, 40], M = [[31, 40], [69, 40]], B = [50, 93]; g.lineJoin = 'round'; g.beginPath(); for (const [x, y] of [T[0], T[1], T[2], R, B, L]) g.lineTo(x, y); g.closePath(); g.lineWidth = 9; g.strokeStyle = INK; g.stroke();
  poly(g, [T[0], L, M[0]], line(g, 10, 16, 30, 40, [[0, '#9df1ff'], [1, '#2fb4f2']])); poly(g, [T[0], T[1], M[0]], line(g, 24, 14, 40, 40, [[0, '#ffffff'], [1, '#8be8ff']])); poly(g, [T[1], M[0], M[1]], line(g, 50, 12, 50, 40, [[0, '#e9fdff'], [1, '#5fd3fb']])); poly(g, [T[1], T[2], M[1]], line(g, 55, 14, 72, 40, [[0, '#baf5ff'], [1, '#3aa9ee']])); poly(g, [T[2], R, M[1]], line(g, 76, 16, 90, 40, [[0, '#4fbdf5'], [1, '#1a6fd0']]));
  poly(g, [L, M[0], B], line(g, 8, 40, 46, 90, [[0, '#5fd6ff'], [0.6, '#2590e6'], [1, '#1a5fc4']])); poly(g, [M[0], M[1], B], line(g, 34, 40, 62, 92, [[0, '#d8fbff'], [0.35, '#6fdcff'], [1, '#2a86e2']])); poly(g, [M[1], R, B], line(g, 90, 40, 52, 92, [[0, '#2a7cda'], [1, '#123f9c']]));
  poly(g, [[37, 43], [45, 43], [49, 74]], 'rgba(255,255,255,.55)'); poly(g, [[12, 43], [20, 43], [38, 71]], 'rgba(255,255,255,.35)'); poly(g, [[74, 43], [79, 43], [58, 74]], 'rgba(150,220,255,.35)');
  g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1.3; g.beginPath(); for (const [p, q] of [[L, M[0]], [M[0], M[1]], [M[1], R], [M[0], B], [M[1], B], [T[0], M[0]], [T[1], M[0]], [T[1], M[1]], [T[2], M[1]]]) { g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); } g.stroke(); star(g, 27, 24, 12); star(g, 78, 58, 6);
}
function cup(g: G): void {
  const gold: [number, string][] = [[0, '#fff6c0'], [0.22, '#ffd34d'], [0.5, '#f0a01c'], [0.66, '#ffe27a'], [1, '#b8620a']]; g.lineJoin = g.lineCap = 'round';
  for (const s of [-1, 1]) for (const [w, c] of [[13, INK], [6.5, '#e8981a'], [2.4, '#fff0a8']] as const) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.moveTo(50 + s * 24, 20); g.bezierCurveTo(50 + s * 50, 14, 50 + s * 46, 46, 50 + s * 17, 52); g.stroke(); }
  const bowl = new Path2D('M22 11H78C80 40 70 58 56 62V70H44V62C30 58 20 40 22 11Z'), foot = new Path2D('M36 70H64L68 80H32Z'), base = new Path2D('M26 79H74V92H26Z'); for (const p of [bowl, foot, base]) { g.lineWidth = 8; g.strokeStyle = INK; g.stroke(p); }
  g.fillStyle = line(g, 22, 0, 78, 0, gold); g.fill(bowl); g.fillStyle = line(g, 32, 0, 68, 0, gold); g.fill(foot); g.fillStyle = line(g, 0, 79, 0, 92, [[0, '#8a5cd6'], [1, '#43237f']]); g.fill(base); g.fillStyle = line(g, 26, 0, 74, 0, gold); g.fillRect(26, 78, 48, 3.5); g.fillRect(40, 84, 20, 5);
  g.fillStyle = 'rgba(120,55,0,.35)'; g.beginPath(); g.ellipse(50, 13, 26, 4.2, 0, 0, TAU); g.fill(); g.strokeStyle = '#fff6cf'; g.lineWidth = 2; g.beginPath(); g.ellipse(50, 11.5, 27, 4.4, 0, 0, TAU); g.stroke();
  const drop = new Path2D('M50 21C53 30 60 33 60 41A10 10 0 0 1 40 41C40 33 47 30 50 21Z'); g.fillStyle = '#b8620a'; g.save(); g.translate(1, 1.6); g.fill(drop); g.restore(); g.fillStyle = '#fff8d8'; g.fill(drop); g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.ellipse(30, 30, 2.8, 12, -0.12, 0, TAU); g.fill(); star(g, 71, 19, 9);
}
/** Hands the pictures to the styles, in place of the plain ones of the interface kit. */
export function paintTreasure(): void { for (const [name, fn] of [['coin', coin], ['gem', gem], ['cup', cup]] as const) { const c = document.createElement('canvas'); c.width = c.height = 144; const g = c.getContext('2d')!; g.scale(1.44, 1.44); fn(g); document.documentElement.style.setProperty(`--k-${name}`, `url("${c.toDataURL()}")`); } }
