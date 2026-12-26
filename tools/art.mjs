// Photographs the emblems of the interface (navigation, crests, "versus") from their 3D models into src/assets/kit.
// Run with "npm run dev -- --port 5199" open in another window: node tools/art.mjs
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const { chromium } = createRequire('/')('playwright');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage();
await p.goto('http://127.0.0.1:5199/');
const art = await p.evaluate(async () => (await import('/tools/art/emblems.ts')).shootEmblems());
for (const [name, url] of Object.entries(art)) { const d = Buffer.from(url.split(',')[1], 'base64'); writeFileSync(new URL(`../src/assets/kit/${name}.webp`, import.meta.url), d); console.log(name, d.length); }
await b.close();
