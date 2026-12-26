import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

const config = JSON.parse(readFileSync(new URL('./src/data/config.json', import.meta.url), 'utf8')) as { gameName: string };
/** Makes the build installable: the app manifest (named after config.json) and a service worker that knows every file. */
function pwa(): Plugin {
  return {
    name: 'pwa', apply: 'build',
    // The launch picture for every iPhone size, and the icon on the loading screen.
    transformIndexHtml: (html) => ({
      html: html.replace('<div id="boot">', '<div id="boot"><img src="./icons/icon-512.png" alt="">'),
      tags: readdirSync(join(import.meta.dirname, 'public/launch')).map((f) => { const [w, h, d] = f.match(/\d+/g)!; return { tag: 'link', injectTo: 'head' as const, attrs: { rel: 'apple-touch-startup-image', media: `(device-width:${w}px) and (device-height:${h}px) and (-webkit-device-pixel-ratio:${d}) and (orientation:portrait)`, href: `./launch/${f}` } }; }),
    }),
    generateBundle(_o, bundle) {
      const manifest = JSON.stringify({
        id: './', name: config.gameName, short_name: config.gameName, description: 'Fast 1v1 card battles for territory.', lang: 'en', start_url: './', scope: './',
        display: 'fullscreen', display_override: ['fullscreen', 'standalone'], launch_handler: { client_mode: 'focus-existing' }, prefer_related_applications: false, orientation: 'portrait', background_color: '#2b1b3d', theme_color: '#2b1b3d', categories: ['games'],
        icons: [192, 512].flatMap((n) => [{ src: `icons/icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose: 'any' }, { src: `icons/mask-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose: 'maskable' }]),
        screenshots: ['battle', 'home', 'cards'].map((n) => ({ src: `install/${n}.jpg`, sizes: '780x1688', type: 'image/jpeg', form_factor: 'narrow' })),
      });
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: manifest });
      const dir = join(import.meta.dirname, 'public'), extra = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name).slice(dir.length + 1).replaceAll('\\', '/'));
      const files = ['./', 'manifest.webmanifest', ...extra.filter((f) => f.startsWith('icons/')), ...Object.keys(bundle).filter((f) => f !== 'index.html' && !f.endsWith('.map'))];
      const hash = createHash('sha256').update(manifest); for (const f of extra) hash.update(readFileSync(join(dir, f))); for (const [n, f] of Object.entries(bundle)) hash.update(n).update(f.type === 'chunk' ? f.code : f.source);
      const code = readFileSync(new URL('./src/sw.template.js', import.meta.url), 'utf8').replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify([...new Set(files)]));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: code });
    },
  };
}
export default defineConfig(({ mode }) => ({
  test: { testTimeout: 30000 },
  server: { proxy: { '/ws': { target: 'ws://127.0.0.1:5173', ws: true } } },
  base: './',
  publicDir: mode === 'single' ? false : 'public',
  plugins: mode === 'single' ? [viteSingleFile()] : [pwa()],
  build: { target: 'es2022', chunkSizeWarningLimit: 1500, outDir: mode === 'single' ? 'dist-single' : 'dist' },
}));
