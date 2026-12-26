// Paints the app icon, the iPhone launch images and the install pictures from the game's own 3D characters.
// Run with "npm run dev -- --port 5199" open in another window: node tools/icons.mjs [playwright module path]
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire('/')('playwright');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 430, height: 932 } });
await p.goto('http://127.0.0.1:5199/'); await p.waitForTimeout(2500);
const shots = await p.evaluate(async () => {
  const { photograph } = await import('/src/render3/portrait.ts'), { restAnim } = await import('/src/render3/anim.ts'), { palettes } = await import('/src/ui/dom.ts'); const [me, foe] = palettes(), INK = '#2b1b3d', out = {};
  const wave = (g, n, y, amp, tilt) => { g.beginPath(); g.moveTo(-20, n + 20); for (let x = -20; x <= n + 20; x += 6) g.lineTo(x, n * (y + tilt * (x / n - 0.5) + amp * Math.sin((x / n) * 9 + 1) + amp * 0.5 * Math.sin((x / n) * 21))); g.lineTo(n + 20, n + 20); g.closePath(); };
  /** hero: how large the knight stands; the outer edge of a maskable icon may be cut off, so it gets a smaller one. */
  const icon = (hero) => {
    const n = 1024, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d');
    let f = g.createRadialGradient(n * 0.5, n * 0.36, 0, n * 0.5, n * 0.4, n * 0.8); f.addColorStop(0, '#ff8f7a'); f.addColorStop(0.45, foe.base); f.addColorStop(1, foe.deep); g.fillStyle = f; g.fillRect(0, 0, n, n);
    g.save(); g.translate(n / 2, n * 0.45); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); g.fillStyle = 'rgba(255,210,170,.13)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-n * 0.12, -n); g.lineTo(n * 0.12, -n); g.fill(); } g.restore();
    wave(g, n, 0.66, 0.024, -0.2); f = g.createLinearGradient(0, n * 0.5, 0, n); f.addColorStop(0, me.light); f.addColorStop(0.3, me.base); f.addColorStop(1, me.dark); g.fillStyle = f; g.fill(); g.lineWidth = 26; g.strokeStyle = INK; g.stroke();
    g.save(); wave(g, n, 0.66, 0.024, -0.2); g.clip(); g.translate(0, 30); wave(g, n, 0.66, 0.024, -0.2); g.lineWidth = 16; g.strokeStyle = 'rgba(255,255,255,.75)'; g.stroke(); g.restore();
    const s = n * hero, k = document.createElement('canvas'); k.width = k.height = Math.round(s); const q = k.getContext('2d'); photograph(q, 'bristle', { ...me }, 0, 0, s, restAnim(), 0.42);
    // Where the knight really is in the picture, so it can be centred by its body.
    const d = q.getImageData(0, 0, k.width, k.height).data; let x0 = k.width, x1 = 0, y0 = k.height, y1 = 0; for (let y = 0; y < k.height; y += 3) for (let x = 0; x < k.width; x += 3) if (d[(y * k.width + x) * 4 + 3] > 60) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return { c, g, n, k, box: [x0, y0, x1 - x0, y1 - y0] };
  };
  const finish = (hero, fill, top) => { const { c, g, n, k, box: [x, y, w, h] } = icon(hero), z = Math.min((n * fill) / w, (n * fill) / h), W = w * z, H = h * z, X = (n - W) / 2, Y = n * top;
    const o = document.createElement('canvas'); o.width = o.height = n; const q = o.getContext('2d'); q.drawImage(k, x, y, w, h, X, Y, W, H); const sil = document.createElement('canvas'); sil.width = sil.height = n; const r = sil.getContext('2d'); r.drawImage(o, 0, 0); r.globalCompositeOperation = 'source-in'; r.fillStyle = INK; r.fillRect(0, 0, n, n);
    g.fillStyle = 'rgba(20,8,34,.35)'; g.beginPath(); g.ellipse(n / 2, Y + H * 0.97, W * 0.44, n * 0.045, 0, 0, 7); g.fill(); for (let i = 0; i < 40; i++) g.drawImage(sil, Math.cos(i * 0.157) * 17, Math.sin(i * 0.157) * 17); g.drawImage(o, 0, 0); return c; };
  const small = (c, n) => { const o = document.createElement('canvas'); o.width = o.height = n; const g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; let s = c; while (s.width / 2 > n) { const h = document.createElement('canvas'); h.width = h.height = s.width / 2; const q = h.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(s, 0, 0, h.width, h.width); s = h; } g.drawImage(s, 0, 0, n, n); return o.toDataURL('image/png'); };
  const full = finish(1, 1.3, 0.075), mask = finish(1, 1.02, 0.15);
  for (const n of [192, 512]) { out[`icon-${n}`] = small(full, n); out[`mask-${n}`] = small(mask, n); } out['apple-180'] = small(full, 180); return out;
});
mkdirSync('public/icons', { recursive: true }); mkdirSync('public/launch', { recursive: true });
for (const [n, d] of Object.entries(shots)) writeFileSync(`public/icons/${n}.png`, Buffer.from(d.split(',')[1], 'base64'));
// iPhones show a picture while the app starts, and only when it fits the screen to the pixel: [width, height, density].
const PHONES = [[440, 956, 3], [430, 932, 3], [420, 912, 3], [402, 874, 3], [393, 852, 3], [390, 844, 3], [428, 926, 3], [375, 812, 3], [414, 896, 3], [414, 896, 2], [414, 736, 3], [375, 667, 2]];
for (const [w, h, d] of PHONES) {
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: d }), q = await c.newPage(); await q.route('**/src/main.ts*', (r) => r.fulfill({ contentType: 'text/javascript', body: '' })); await q.goto('http://127.0.0.1:5199/'); await q.addStyleTag({ content: '#boot i{display:none!important}' });
  await q.evaluate(() => { document.querySelector('#boot img')?.remove(); const m = new Image(); m.src = './icons/icon-512.png'; document.querySelector('#boot').prepend(m); return m.decode(); }); await q.screenshot({ path: `public/launch/${w}x${h}-${d}.png` }); await c.close();
}
await b.close();
