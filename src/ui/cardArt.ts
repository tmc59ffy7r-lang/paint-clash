import { RARITIES, type Rarity } from '../data';

/**
 * The bodies of the cards, painted once when the game starts. Each rarity is made of its own material and has its own silhouette:
 * grey slate, riveted blue steel, hammered orange copper, grown amethyst, and white gold over black enamel with a winged opal. Nothing here moves; styles add the light on top.
 */
/** Card size in drawing units, and the room around it for spikes and crowns. */
const W = 200, H = 253, M = 24, INK = '#24152f', TAU = Math.PI * 2;
type G = CanvasRenderingContext2D;
type Stops = [number, string][];
const { sin, cos } = Math;

/** The same "random" numbers every time, so a card never changes its grain. */
const dice = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const sheet = (w: number, h: number, k: number): [HTMLCanvasElement, G] => { const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); const g = c.getContext('2d')!; g.scale(k, k); return [c, g]; };
const down = (g: G, y0: number, y1: number, s: Stops) => { const q = g.createLinearGradient(0, y0, 0, y1); for (const [o, c] of s) q.addColorStop(o, c); return q; };
const slant = (g: G, x0: number, y0: number, x1: number, y1: number, s: Stops) => { const q = g.createLinearGradient(x0, y0, x1, y1); for (const [o, c] of s) q.addColorStop(o, c); return q; };
const round = (g: G, x: number, y: number, r: number, s: Stops, fx = 0, fy = 0) => { const q = g.createRadialGradient(x + fx, y + fy, 0, x, y, r); for (const [o, c] of s) q.addColorStop(o, c); return q; };
const poly = (pts: number[][]) => { const p = new Path2D(); pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); return p; };
const box = (x: number, y: number, w: number, h: number, r: number) => { const p = new Path2D(); p.roundRect(x, y, w, h, r); return p; };
/** Corners cut off at an angle. */
const cut = (x: number, y: number, w: number, h: number, c: number) => poly([[x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + h - c], [x + w - c, y + h], [x + c, y + h], [x, y + h - c], [x, y + c]]);

const STEEL: Stops = [[0, '#dff1ff'], [0.2, '#6fb6f5'], [0.48, '#2766b8'], [0.54, '#8fcbff'], [0.82, '#2a69bd'], [1, '#133a74']];
const AMETHYST: Stops = [[0, '#f0d3ff'], [0.22, '#b465ff'], [0.5, '#6a22c4'], [0.6, '#cf8dff'], [0.85, '#6321b8'], [1, '#34106e']];
/** White gold: paler and colder than the copper of rare cards. */
const REGAL: Stops = [[0, '#fff9d8'], [0.14, '#ffdc6e'], [0.34, '#e39a1f'], [0.46, '#fff2b4'], [0.58, '#ffc93f'], [0.8, '#b86c12'], [1, '#ffd86a']];
const WOOD: Stops = [[0, '#d3d7e0'], [0.5, '#9a9fad'], [1, '#646a7a']];
const COPPER: Stops = [[0, '#ffe6c2'], [0.2, '#ffa347'], [0.48, '#d65f12'], [0.55, '#ffbe76'], [0.82, '#cf5a10'], [1, '#7d2c06']];

/** The picture behind the character. */
function scene(g: G, r: Rarity, w: number, h: number): void {
  const rnd = dice(7 + RARITIES.indexOf(r) * 91), cx = w / 2, cy = h * 0.46, R = Math.hypot(w, h) * 0.62;
  if (r === 'uncommon') {
    g.fillStyle = round(g, cx, cy, R, [[0, '#fbfcff'], [0.6, '#cdd2de'], [1, '#858c9e']]); g.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) { g.strokeStyle = i % 3 ? 'rgba(70,80,105,.1)' : 'rgba(255,255,255,.35)'; g.lineWidth = 3 + rnd() * 9; g.lineCap = 'round'; const y = rnd() * h, x = rnd() * w * 0.5; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w * 0.2, y - 12 + rnd() * 24, x + w * (0.3 + rnd() * 0.4), y - 8 + rnd() * 16); g.stroke(); }
  } else if (r === 'common') {
    g.fillStyle = round(g, cx, cy, R, [[0, '#c9efff'], [0.45, '#57a6ee'], [1, '#163c7c']]); g.fillRect(0, 0, w, h);
    g.save(); g.translate(cx, cy); for (let i = 0; i < 14; i++) { g.rotate(TAU / 14); g.fillStyle = 'rgba(255,255,255,.15)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-R * 0.1, -R); g.lineTo(R * 0.1, -R); g.fill(); } g.restore();
    for (let y = 0; y < 11; y++) for (let x = 0; x < 24; x++) { const px = (x + (y % 2) / 2) * (w / 22), py = h - y * (w / 24); g.fillStyle = `rgba(10,40,100,${0.24 - y * 0.02})`; g.beginPath(); g.arc(px, py, (w / 60) * (1.3 - y * 0.09), 0, TAU); g.fill(); }
  } else if (r === 'rare') { // a forge: hot light, turning rays and embers
    g.fillStyle = round(g, cx, cy, R, [[0, '#fff0c4'], [0.35, '#ffb04d'], [0.72, '#d9560f'], [1, '#6b1f06']]); g.fillRect(0, 0, w, h);
    g.save(); g.translate(cx, cy); for (let i = 0; i < 11; i++) { g.rotate(TAU / 11); g.fillStyle = 'rgba(255,240,190,.2)'; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(R * 0.12, -R * 0.5, R * 0.3, -R); g.lineTo(R * 0.06, -R); g.quadraticCurveTo(-R * 0.02, -R * 0.5, 0, 0); g.fill(); } g.restore();
    for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(255,${200 + ((rnd() * 55) | 0)},130,${0.35 + rnd() * 0.6})`; g.beginPath(); g.arc(rnd() * w, h * (0.25 + rnd() * 0.75), 0.8 + rnd() * 2, 0, TAU); g.fill(); }
  } else if (r === 'epic') {
    g.fillStyle = round(g, cx, cy, R, [[0, '#f3a6ff'], [0.32, '#a441e8'], [0.7, '#491694'], [1, '#1b0745']]); g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) { const x = rnd() * w, y = rnd() * h, q = w * (0.12 + rnd() * 0.24); g.fillStyle = round(g, x, y, q, [[0, i % 2 ? 'rgba(255,130,235,.3)' : 'rgba(110,120,255,.3)'], [1, 'rgba(90,40,200,0)']]); g.fillRect(0, 0, w, h); }
    // Crystals grow from below.
    for (const [x, t, k, l] of [[0.05, -0.22, 0.42, 0], [0.17, -0.08, 0.27, 1], [0.94, 0.2, 0.46, 1], [0.82, 0.06, 0.28, 0], [0.3, -0.04, 0.15, 0], [0.7, 0.05, 0.16, 1]]) { const bx = x * w, by = h * 0.86, tx = bx + t * h * k, ty = by - h * k, d = w * 0.065; g.fillStyle = l ? '#8c39e0' : '#6d24bd'; g.fill(poly([[bx - d, by], [tx - d * 0.6, ty + d], [tx, ty], [bx, by]])); g.fillStyle = l ? '#d08bff' : '#a659f0'; g.fill(poly([[bx, by], [tx, ty], [tx + d * 0.6, ty + d], [bx + d, by]])); }
    for (let i = 0; i < 34; i++) { g.fillStyle = `rgba(255,235,255,${0.3 + rnd() * 0.7})`; g.beginPath(); g.arc(rnd() * w, rnd() * h * 0.8, 0.5 + rnd() * 1.3, 0, TAU); g.fill(); }
  } else {
    // Night sky behind a rising sun: the only dark picture among the cards, with northern lights and a ring of engraved gold.
    g.fillStyle = round(g, cx, cy, R, [[0, '#fff3c0'], [0.13, '#ffc85a'], [0.3, '#7d3f8e'], [0.56, '#251a5e'], [1, '#070418']]); g.fillRect(0, 0, w, h);
    for (const [y, c, a] of [[0.2, '80,255,225', 0.34], [0.34, '255,110,225', 0.28], [0.1, '120,150,255', 0.3]] as const) for (let i = 0; i < 40; i++) { const x = (i / 40) * w, q = y * h + sin(i * 0.31 + y * 20) * h * 0.07; g.fillStyle = down(g, q - h * 0.16, q + h * 0.05, [[0, `rgba(${c},0)`], [0.8, `rgba(${c},${a * (0.6 + 0.4 * sin(i * 1.7))})`], [1, `rgba(${c},0)`]]); g.fillRect(x, q - h * 0.16, w / 38, h * 0.21); }
    g.save(); g.translate(cx, cy); for (let i = 0; i < 32; i++) { g.rotate(TAU / 32); g.fillStyle = round(g, 0, 0, R * (i % 2 ? 0.9 : 0.62), [[0, 'rgba(255,236,170,.6)'], [1, 'rgba(255,190,80,0)']]); g.beginPath(); g.moveTo(0, 0); g.lineTo(-R * 0.022, -R); g.lineTo(R * 0.022, -R); g.fill(); }
    for (const [q, n, a] of [[0.37, 28, 0.9], [0.455, 44, 0.55]]) { g.strokeStyle = `rgba(255,214,120,${a})`; g.lineWidth = w * 0.011; g.beginPath(); g.arc(0, 0, w * q, 0, TAU); g.stroke(); for (let i = 0; i < n; i++) { const b = (i / n) * TAU, u = i % 2 ? 0.02 : 0.034; g.fillStyle = `rgba(255,228,150,${a})`; g.beginPath(); g.moveTo(cos(b - 0.03) * w * q, sin(b - 0.03) * w * q); g.lineTo(cos(b) * w * (q + u), sin(b) * w * (q + u)); g.lineTo(cos(b + 0.03) * w * q, sin(b + 0.03) * w * q); g.fill(); } } g.restore();
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,250,225,${0.25 + rnd() * 0.75})`; g.beginPath(); g.arc(rnd() * w, rnd() * h, 0.35 + rnd() * 1.05, 0, TAU); g.fill(); }
  }
  // Every picture is darker at its edges and where the character stands.
  g.fillStyle = round(g, cx, cy, R, [[0, 'rgba(0,0,0,0)'], [0.62, 'rgba(0,0,0,0)'], [1, 'rgba(20,5,40,.5)']]); g.fillRect(0, 0, w, h);
}
const ball = (g: G, x: number, y: number, r: number, c: [string, string, string]) => { g.fillStyle = INK; g.beginPath(); g.arc(x, y, r + 1.6, 0, TAU); g.fill(); g.fillStyle = round(g, x, y, r * 1.1, [[0, c[0]], [0.45, c[1]], [1, c[2]]], -r * 0.35, -r * 0.4); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
/** A cut stone: every facet catches the light differently. */
const gem = (g: G, x: number, y: number, r: number, c: string[], n = 6, turn = 0) => {
  const at = (i: number, k: number) => [x + cos(turn + (i / n) * TAU) * r * k, y + sin(turn + (i / n) * TAU) * r * k]; g.fillStyle = INK; g.fill(poly(Array.from({ length: n }, (_, i) => at(i, 1.24))));
  for (let i = 0; i < n; i++) { const a = turn + ((i + 0.5) / n) * TAU, lit = -cos(a) * 0.5 - sin(a) * 0.8; g.fillStyle = lit > 0.45 ? c[0] : lit > -0.2 ? c[1] : c[2]; g.fill(poly([at(i, 1), at(i + 1, 1), at(i + 1, 0.5), at(i, 0.5)])); }
  g.fillStyle = c[1]; g.fill(poly(Array.from({ length: n }, (_, i) => at(i, 0.52)))); g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.ellipse(x - r * 0.25, y - r * 0.3, r * 0.2, r * 0.1, -0.7, 0, TAU); g.fill();
};
const spike = (g: G, x: number, y: number, a: number, l: number, d: number, c = ['#f2d6ff', '#b05cff', '#5b1cae']) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = INK; g.fill(poly([[-d - 2, 3], [-d * 0.8 - 2, -l * 0.62], [0, -l - 4], [d * 0.8 + 2, -l * 0.62], [d + 2, 3]])); g.fillStyle = c[1]; g.fill(poly([[-d, 2], [-d * 0.75, -l * 0.62], [0, -l], [d * 0.1, -l * 0.55], [0, 2]])); g.fillStyle = c[0]; g.fill(poly([[-d * 0.75, -l * 0.62], [0, -l], [d * 0.1, -l * 0.55]])); g.fillStyle = c[2]; g.fill(poly([[0, 2], [d * 0.1, -l * 0.55], [0, -l], [d * 0.75, -l * 0.62], [d, 2]])); g.restore(); };

/** One feather of beaten white gold with a black spine. */
const feather = (g: G, x: number, y: number, a: number, l: number, d: number) => { g.save(); g.translate(x, y); g.rotate(a); const p = new Path2D(`M${-d * 0.7} 4C${-d * 1.25} ${-l * 0.4} ${-d * 0.7} ${-l * 0.8} 0 ${-l}C${d * 1.15} ${-l * 0.75} ${d * 1.15} ${-l * 0.35} ${d * 0.7} 4Z`); g.lineJoin = 'round'; g.lineWidth = 4.4; g.strokeStyle = INK; g.stroke(p); g.fillStyle = slant(g, -d, 0, d, -l * 0.4, [[0, '#fffad0'], [0.45, '#ffd04a'], [0.55, '#e39a1f'], [1, '#a85f10']]); g.fill(p); g.lineWidth = 1.1; g.strokeStyle = 'rgba(70,35,10,.75)'; g.beginPath(); g.moveTo(0, 2); g.quadraticCurveTo(d * 0.2, -l * 0.5, 0, -l + 3); for (let i = 1; i < 4; i++) { g.moveTo(0, -l * i * 0.2); g.lineTo(-d * 0.62, -l * i * 0.2 - 4); g.moveTo(0, -l * i * 0.2); g.lineTo(d * 0.62, -l * i * 0.2 - 4); } g.stroke(); g.restore(); };
/** A stone with every color in it. */
const opal = (g: G, p: Path2D, x: number, y: number, r: number) => { g.save(); g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = INK; g.stroke(p); g.clip(p); g.fillStyle = '#eafcff'; g.fillRect(x - r * 2, y - r * 2, r * 4, r * 4); ['#61f2ff', '#ff8be8', '#ffe36b', '#7d9bff', '#8dffc1', '#ff9d7c'].forEach((c, i) => { const b = i * 1.047 + 0.4, q = [x + cos(b) * r * 0.62, y + sin(b) * r * 0.62]; g.fillStyle = round(g, q[0], q[1], r * 0.75, [[0, c], [1, c + '00']]); g.fillRect(x - r * 2, y - r * 2, r * 4, r * 4); }); g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.ellipse(x - r * 0.3, y - r * 0.42, r * 0.34, r * 0.16, -0.6, 0, TAU); g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(40,10,90,.45)'; g.stroke(p); g.restore(); };

const outline = (r: Rarity): Path2D => (r === 'uncommon' ? box(0, 0, W, H, 17) : r === 'common' ? cut(0, 0, W, H, 18) : r === 'rare' ? poly([[14, 0], [84, 0], [92, -7], [108, -7], [116, 0], [186, 0], [186, 13], [200, 13], [200, 108], [205, 116], [205, 134], [200, 142], [200, 240], [186, 240], [186, 253], [14, 253], [14, 240], [0, 240], [0, 142], [-5, 134], [-5, 116], [0, 108], [0, 13], [14, 13]]) : r === 'epic' ? poly([[14, 2], [70, 0], [100, 6], [130, 0], [186, 2], [199, 18], [196, 90], [200, 150], [198, 232], [182, 250], [120, 253], [100, 250], [80, 253], [18, 250], [2, 232], [0, 150], [4, 90], [1, 18]]) : poly([[34, 6], [70, 1], [84, -7], [116, -7], [130, 1], [166, 6], [200, 32], [193, 70], [199, 122], [192, 184], [203, 218], [172, 245], [124, 249], [100, 264], [76, 249], [28, 245], [-3, 218], [8, 184], [1, 122], [7, 70], [0, 32]]));
const pane = (r: Rarity): Path2D => (r === 'uncommon' ? box(13, 13, W - 26, H - 26, 9) : r === 'common' ? cut(13, 13, W - 26, H - 26, 13) : r === 'rare' ? box(14, 14, W - 28, H - 28, 20) : r === 'epic' ? cut(15, 15, W - 30, H - 30, 9) : new Path2D('M17 78C17 34 52 15 100 13C148 15 183 34 183 78V221L168 236L100 243L32 236L17 221Z'));
const METAL: Record<Rarity, Stops> = { uncommon: WOOD, common: STEEL, rare: COPPER, epic: AMETHYST, legendary: REGAL };

/** The frame with a hole where the picture is. */
function frame(g: G, r: Rarity): void {
  const rnd = dice(33 + RARITIES.indexOf(r)), out = outline(r), hole = pane(r), ring = new Path2D(out); ring.addPath(hole);
  if (r === 'epic') { spike(g, 22, 12, -0.62, 32, 9); spike(g, 40, 8, -0.25, 24, 8); spike(g, 178, 12, 0.62, 32, 9); spike(g, 160, 8, 0.25, 24, 8); spike(g, 9, 214, -1.15, 24, 8); spike(g, 191, 214, 1.15, 24, 8); spike(g, 9, 232, -1.75, 20, 7); spike(g, 191, 232, 1.75, 20, 7); }
  if (r === 'legendary') for (const s of [-1, 1]) { for (const [y, a, l] of [[206, 2.0, 25], [190, 1.72, 24], [174, 1.45, 21]]) feather(g, s < 0 ? 7 : W - 7, y, s * a, l, 7.5); for (const [y, a, l] of [[62, 1.25, 17], [48, 0.98, 23], [34, 0.72, 27]]) feather(g, s < 0 ? 9 : W - 9, y, s * a, l, 7.5); }
  g.lineJoin = 'round'; g.lineWidth = 5.5; g.strokeStyle = INK; g.stroke(out);
  g.save(); g.clip(ring, 'evenodd'); g.fillStyle = r === 'uncommon' ? '#9a9fad' : slant(g, 0, 0, W, H, METAL[r]); g.fillRect(-9, -9, W + 18, H + 24);
  if (r === 'uncommon') { // planks along every side, with grain
    for (const [x, y, w, h] of [[0, 0, W, 13], [0, H - 13, W, 13], [0, 13, 13, H - 26], [W - 13, 13, 13, H - 26]]) { g.fillStyle = slant(g, x, y, x + (w > h ? 0 : w), y + (w > h ? h : 0), WOOD); g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(40,44,60,.3)'; g.lineWidth = 0.9; for (let i = 0; i < 4; i++) { const o = (i + 0.6 + rnd() * 0.3) * 2.9; g.beginPath(); if (w > h) { g.moveTo(x, y + o); g.bezierCurveTo(x + w * 0.3, y + o - 2, x + w * 0.6, y + o + 2, x + w, y + o); } else { g.moveTo(x + o, y); g.bezierCurveTo(x + o - 2, y + h * 0.3, x + o + 2, y + h * 0.6, x + o, y + h); } g.stroke(); } g.strokeStyle = 'rgba(30,32,46,.6)'; g.lineWidth = 1.3; g.strokeRect(x, y, w, h); }
  } else if (r === 'common') { // brushed metal
    for (let i = 0; i < 260; i++) { g.strokeStyle = rnd() < 0.5 ? 'rgba(255,255,255,.12)' : 'rgba(5,25,70,.13)'; g.lineWidth = 0.7; const y = rnd() * H, x = rnd() * W; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 14 + rnd() * 30, y - 6); g.stroke(); }
  } else if (r === 'rare') { // hammer marks
    for (let i = 0; i < 210; i++) { const x = rnd() * W, y = rnd() * H, q = 3 + rnd() * 4; g.fillStyle = round(g, x, y, q, [[0, 'rgba(90,25,0,.3)'], [0.7, 'rgba(90,25,0,.06)'], [1, 'rgba(255,240,200,.28)']], -1, -1); g.beginPath(); g.arc(x, y, q, 0, TAU); g.fill(); }
  } else if (r === 'epic') { // facets
    for (let i = 0; i < 46; i++) { const e = i % 4, k = rnd(), x = e < 2 ? k * W : e === 2 ? 0 : W, y = e < 2 ? (e ? H : 0) : k * H; g.fillStyle = ['rgba(255,225,255,.4)', 'rgba(60,10,130,.35)', 'rgba(255,130,240,.3)'][i % 3]; g.fill(poly([[x, y], [x + (rnd() - 0.5) * 44, y + (rnd() - 0.5) * 44], [x + (rnd() - 0.5) * 44, y + (rnd() - 0.5) * 44]])); }
  } else { // black enamel set into the gold, with fine gold lines on it
    const inlay = new Path2D('M-4 88V36Q4 12 38 10L78 6Q24 16 13 52Q9 72 9 92ZM204 88V36Q196 12 162 10L122 6Q176 16 187 52Q191 72 191 92Z'); g.save(); g.clip(inlay); g.fillStyle = slant(g, 0, 0, W, 90, [[0, '#33205f'], [0.5, '#0d0722'], [1, '#33205f']]); g.fillRect(-9, -9, W + 18, 120); g.strokeStyle = 'rgba(255,220,130,.7)'; g.lineWidth = 1; for (let i = 0; i < 7; i++) for (const x of [6, W - 6]) { g.beginPath(); g.arc(x, 18, 6 + i * 7, 0, TAU); g.stroke(); } g.restore(); g.lineWidth = 1.8; g.strokeStyle = '#fff0b8'; g.stroke(inlay);
    g.fillStyle = '#150b30'; for (const x of [8.5, W - 8.5]) { const p = poly([[x, 98], [x + 3.4, 104], [x + 3.4, 160], [x, 166], [x - 3.4, 160], [x - 3.4, 104]]); g.fill(p); g.lineWidth = 1; g.strokeStyle = '#ffeaa8'; g.stroke(p); }
    for (let i = 0; i < 150; i++) { g.strokeStyle = rnd() < 0.5 ? 'rgba(255,255,255,.22)' : 'rgba(110,60,10,.18)'; g.lineWidth = 0.6; const y = 95 + rnd() * 165, x = rnd() * W; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 10 + rnd() * 20, y - 5); g.stroke(); }
  }
  // Bevel: light from the upper left on both edges.
  g.lineWidth = 5; g.strokeStyle = slant(g, 0, 0, W, H, [[0, 'rgba(255,255,255,.85)'], [0.45, 'rgba(255,255,255,.08)'], [1, 'rgba(20,0,30,.55)']]); g.stroke(out); g.lineWidth = 4.5; g.strokeStyle = slant(g, 0, 0, W, H, [[0, 'rgba(20,0,30,.55)'], [0.55, 'rgba(20,0,30,.1)'], [1, 'rgba(255,255,255,.7)']]); g.stroke(hole);
  g.restore(); g.save(); g.clip(hole); for (const [w, a] of [[16, 0.1], [10, 0.13], [6, 0.2]]) { g.lineWidth = w; g.strokeStyle = `rgba(12,2,28,${a})`; g.stroke(hole); } g.restore(); g.lineWidth = 2.6; g.strokeStyle = INK; g.stroke(hole);
}
/** Corner pieces and jewels, in front of the character. */
function fittings(g: G, r: Rarity): void {
  if (r === 'uncommon') for (const [x, y] of [[7, 7], [W - 7, 7], [7, H - 7], [W - 7, H - 7]]) ball(g, x, y, 3, ['#fff', '#a9adbb', '#555a6b']);
  else if (r === 'common') for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { g.save(); g.translate(sx > 0 ? 0 : W, sy > 0 ? 0 : H); g.scale(sx, sy); const p = poly([[16, -3], [48, -3], [40, 10], [23, 12], [12, 23], [10, 40], [-3, 48], [-3, 16]]); g.lineWidth = 5; g.strokeStyle = INK; g.lineJoin = 'round'; g.stroke(p); g.fillStyle = slant(g, 0, 0, 40, 40, sy > 0 ? [[0, '#ffffff'], [0.5, '#c3d3e8'], [1, '#6f86a8']] : [[0, '#6f86a8'], [0.6, '#a9bcd6'], [1, '#e9f2ff']]); g.fill(p); g.restore(); for (const [x, y] of [[33, 4], [4, 33]]) ball(g, sx > 0 ? x : W - x, sy > 0 ? y : H - y, 2.5, ['#fff', '#8ea6c8', '#40597f']); }
  else if (r === 'rare') { for (const [x, y] of [[15, 15], [W - 15, 15], [15, H - 17], [W - 15, H - 17]]) { ball(g, x, y, 9, ['#ffe9c8', '#e8842e', '#7d2c06']); gem(g, x, y, 5, ['#fff3b0', '#ffc02e', '#c46a00'], 4, 0.785); } gem(g, 100, 3, 9, ['#fff3b0', '#ffb01f', '#b85a00'], 6, 0); }
  else if (r === 'epic') { for (const [x, y] of [[12, 14], [W - 12, 14], [11, H - 16], [W - 11, H - 16]]) gem(g, x, y, 10, ['#ffe3ff', '#ff7cf0', '#a01fb8'], 6, 0.5); }
  else {
    for (const x of [8, W - 8]) opal(g, poly([[x, 209], [x + 7, 218], [x, 229], [x - 7, 218]]), x, 219, 8);
    // The crest: an opal between two raised wings.
    for (const s of [-1, 1]) for (const [x, y, a, l] of [[24, 5, 1.32, 25], [18, 2, 0.98, 27], [12, 0, 0.6, 24]]) feather(g, 100 + s * x, y, s * a, l, 6.5);
    const seat = new Path2D(); seat.arc(100, -3, 16.5, 0, TAU); g.lineWidth = 5; g.strokeStyle = INK; g.stroke(seat); g.fillStyle = slant(g, 86, -18, 114, 12, REGAL); g.fill(seat); opal(g, poly([[100, -16], [109, -10], [111, -1], [100, 11], [89, -1], [91, -10]]), 100, -3, 12);
  }
}
/** The band that carries the name, and the seat of the class badge under it. */
function plate(g: G, r: Rarity, y = 172, h = 37, seat = 23): void {
  const over = r === 'legendary' ? 9 : r === 'uncommon' ? 3 : 5, x0 = -over, x1 = W + over;
  const p = r === 'uncommon' ? new Path2D(`M${x0} ${y + 4}Q100 ${y - 7} ${x1} ${y + 4}V${y + h + 2}Q100 ${y + h - 9} ${x0} ${y + h + 2}Z`) : r === 'common' ? poly([[x0, y + 6], [x0 + 12, y], [x1 - 12, y], [x1, y + 6], [x1, y + h - 6], [x1 - 12, y + h], [x0 + 12, y + h], [x0, y + h - 6]]) : r === 'rare' ? poly([[x0 - 5, y - 1], [x0 + 10, y - 1], [x0 + 16, y - 6], [x1 - 16, y - 6], [x1 - 10, y - 1], [x1 + 5, y - 1], [x1 - 2, y + h / 2], [x1 + 5, y + h + 1], [x1 - 10, y + h + 1], [x1 - 16, y + h + 4], [x0 + 16, y + h + 4], [x0 + 10, y + h + 1], [x0 - 5, y + h + 1], [x0 + 2, y + h / 2]]) : r === 'epic' ? poly([[x0 - 4, y + h / 2], [x0 + 9, y], [100, y - 5], [x1 - 9, y], [x1 + 4, y + h / 2], [x1 - 9, y + h], [100, y + h + 4], [x0 + 9, y + h]]) : new Path2D(`M${x0 - 5} ${y - 3}L${x0 + 13} ${y + 1}Q100 ${y - 9} ${x1 - 13} ${y + 1}L${x1 + 5} ${y - 3}L${x1 - 3} ${y + h / 2}L${x1 + 5} ${y + h + 5}L${x1 - 13} ${y + h}Q100 ${y + h + 9} ${x0 + 13} ${y + h}L${x0 - 5} ${y + h + 5}L${x0 + 3} ${y + h / 2}Z`);
  g.fillStyle = 'rgba(20,5,35,.35)'; g.save(); g.translate(0, 5); g.fill(p); g.restore(); g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = INK; g.stroke(p);
  g.fillStyle = down(g, y - 4, y + h + 4, { uncommon: [[0, '#a5abba'], [0.5, '#747b8c'], [1, '#4b5162']], rare: [[0, '#ffb765'], [0.48, '#e06c15'], [0.52, '#c9570b'], [1, '#8a3504']], common: [[0, '#8fcaff'], [0.48, '#2f78cc'], [0.52, '#2263b2'], [1, '#174789']], epic: [[0, '#d99aff'], [0.48, '#8a35dc'], [0.52, '#7424c6'], [1, '#451088']], legendary: [[0, '#4a3390'], [0.48, '#21134f'], [0.52, '#150a38'], [1, '#080318']] }[r] as Stops); g.fill(p);
  g.save(); g.clip(p); g.lineWidth = r === 'legendary' ? 8 : 4; g.strokeStyle = r === 'legendary' ? slant(g, 0, y - 6, W, y + h + 6, REGAL) : r === 'uncommon' ? 'rgba(255,255,255,.4)' : 'rgba(255,255,255,.45)'; g.stroke(p); g.restore();
  // Seat of the badge.
  const by = 226 + (23 - seat) * 0.35, k = METAL[r]; g.fillStyle = INK; g.beginPath(); g.arc(100, by, seat + 2.5, 0, TAU); g.fill(); g.fillStyle = r === 'uncommon' ? down(g, by - 22, by + 22, [[0, '#e0dbe6'], [1, '#77718a']]) : slant(g, 80, by - 20, 120, by + 20, k); g.beginPath(); g.arc(100, by, seat, 0, TAU); g.fill();
}
/** Under the painting of a card in the collection: a dark tray for its two numbers, with a line of metal around it. */
function tray(g: G, r: Rarity): void {
  const [a, b] = { uncommon: ['#4a5062', '#1f2330'], common: ['#1d4c8f', '#0a1d44'], rare: ['#8a3a0c', '#351204'], epic: ['#521a9c', '#1b0745'], legendary: ['#2c1b63', '#080318'] }[r];
  g.save(); g.clip(pane(r)); g.fillStyle = down(g, 200, 243, [[0, a], [1, b]]); g.fillRect(0, 200, W, 60); g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 1.2; for (let i = -4; i < 24; i++) { g.beginPath(); g.moveTo(i * 10, 200); g.lineTo(i * 10 + 40, 245); g.stroke(); }
  g.restore();
}
/** One to five small stones on the upper edge of the name: the rarity can be counted, not only seen by its color. */
function stones(g: G, r: Rarity, y: number): void {
  const n = RARITIES.indexOf(r) + 1, c = { uncommon: ['#ffffff', '#c3c9d6', '#7f8697'], common: ['#e6f6ff', '#58b4ff', '#1b5fb8'], rare: ['#fff0c0', '#ffa02c', '#b04c00'], epic: ['#fbe0ff', '#d466ff', '#7a1fc0'], legendary: ['#fffbe0', '#ffd23e', '#c07a08'] }[r];
  for (let i = 0; i < n; i++) gem(g, 100 + (i - (n - 1) / 2) * 15, y, 5.4, c, 4, 0);
}
/** A card lying face down: the frame around a painted drop. */
function backside(g: G, r: Rarity): void {
  const c = { uncommon: ['#949bab', '#4d5363'], common: ['#3f8be0', '#143a78'], rare: ['#f08a2c', '#7d2c06'], epic: ['#8f3ae0', '#2c0b66'], legendary: ['#3c2a86', '#080318'] }[r]; g.save(); g.clip(pane(r)); g.fillStyle = round(g, 100, 126, 150, [[0, c[0]], [1, c[1]]]); g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 7; for (let i = -6; i < 14; i++) { g.beginPath(); g.moveTo(i * 24, 0); g.lineTo(i * 24 + 126, 253); g.stroke(); g.beginPath(); g.moveTo(i * 24 + 126, 0); g.lineTo(i * 24, 253); g.stroke(); } g.restore();
  g.save(); g.translate(100, 130); const seal = new Path2D(); seal.arc(0, 0, 48, 0, TAU); g.lineWidth = 7; g.strokeStyle = INK; g.stroke(seal); g.fillStyle = r === 'uncommon' ? down(g, -48, 48, WOOD) : slant(g, -40, -40, 40, 40, METAL[r]); g.fill(seal); g.fillStyle = c[1]; g.beginPath(); g.arc(0, 0, 38, 0, TAU); g.fill();
  const drop = new Path2D('M0-34C7-15 23-7 23 9A23 23 0 0 1-23 9C-23-7-7-15 0-34Z'); g.lineWidth = 5; g.strokeStyle = INK; g.stroke(drop); g.fillStyle = down(g, -34, 32, [[0, '#ffffff'], [0.5, '#e8dcff'], [1, '#a78fd0']]); g.fill(drop); g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.ellipse(-9, 7, 4, 9, 0.35, 0, TAU); g.fill(); g.restore();
}

let made = false;
/** Paints everything and hands it to the styles as --cf- (body), --ct- (front in battle), --cg- (front everywhere else, with a taller picture), --cb- (back) and --cs- (wide stage); --cm-legendary is where light may run over the frame. */
export function paintCards(): void {
  if (made) return; made = true; const s = document.documentElement.style, k = 1.8;
  const put = (name: string, c: HTMLCanvasElement) => s.setProperty(name, `url("${c.toDataURL('image/webp', 0.92)}")`);
  for (const r of RARITIES) {
    const layer = (fn: (g: G) => void) => { const [c, g] = sheet(W + M * 2, H + M * 2, k); g.translate(M, M); fn(g); return c; };
    put(`--cf-${r}`, layer((g) => { g.save(); g.clip(pane(r)); scene(g, r, W, H); g.fillStyle = down(g, 110, 185, [[0, 'rgba(10,2,24,0)'], [1, 'rgba(10,2,24,.6)']]); g.fillRect(0, 110, W, 80); g.restore(); }));
    put(`--ct-${r}`, layer((g) => { frame(g, r); plate(g, r); fittings(g, r); }));
    put(`--cg-${r}`, layer((g) => { tray(g, r); frame(g, r); plate(g, r, 180, 30, 17); stones(g, r, 180); fittings(g, r); }));
    put(`--cb-${r}`, layer((g) => { backside(g, r); frame(g, r); fittings(g, r); }));
    if (r === 'legendary') put('--cm-legendary', layer((g) => { const ring = new Path2D(outline(r)); ring.addPath(pane(r)); g.fill(ring, 'evenodd'); }));
    const [c, g] = sheet(400, 220, 1.6); scene(g, r, 400, 220); put(`--cs-${r}`, c);
  }
}
