import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { WebSocketServer } from 'ws';
import { Store } from './db';
import { Google } from './google';
import { Hub } from './hub';

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
export interface Options { file: string; root: string; publicUrl: string; origins: string[]; trustProxy: boolean; /** Header in which the hosting service writes the visitor's address. */ ipHeader?: string; google?: Google }
export interface App { http: Server; hub: Hub; store: Store; stop(): Promise<void> }

/** The game files, the live connection at /ws, and a health check, all on one port. */
export function createApp(o: Options): App {
  const store = new Store(o.file), hub = new Hub(store, o.publicUrl, o.google ?? new Google(''));
  const http = createServer((req, res) => {
    let path = '/'; try { path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
    if (path === '/healthz') { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: true, ...hub.size })); return; }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
    const file = normalize(join(o.root, path === '/' ? 'index.html' : path));
    if (!file.startsWith(normalize(o.root) + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found'); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY' });
    if (req.method === 'HEAD') res.end(); else createReadStream(file).on('error', () => res.destroy()).pipe(res);
  });
  // Other websites may not talk to this server from a visitor's browser.
  const allowed = (req: IncomingMessage) => { const from = req.headers.origin; if (!from) return true; try { return new URL(from).host === req.headers.host || o.origins.includes(from) || (!!o.publicUrl && new URL(o.publicUrl).origin === from); } catch { return false; } };
  const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 8192, verifyClient: ({ req }: { req: IncomingMessage }) => allowed(req) });
  wss.on('connection', (ws, req) => hub.connect(ws, (o.ipHeader && String(req.headers[o.ipHeader] ?? '').trim()) || (o.trustProxy && String(req.headers['x-forwarded-for'] ?? '').split(',').pop()!.trim()) || req.socket.remoteAddress || '?'));
  const loop = setInterval(() => hub.update(Date.now()), 12), beat = setInterval(() => hub.ping(), 5000);
  return { http, hub, store, stop: () => new Promise((done) => { clearInterval(loop); clearInterval(beat); hub.closing = true; for (const c of wss.clients) c.terminate(); wss.close(); http.close(() => { store.close(); done(); }); }) };
}
