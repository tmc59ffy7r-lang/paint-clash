import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { CONFIG } from '../src/data';
import { createApp } from './app';
import { Google } from './google';

/** Settings, all optional. They are explained in README.md. */
const env = process.env, port = Number(env.PORT) || 5173, root = join(import.meta.dirname, '..', 'dist'), data = env.DATA_DIR || join(import.meta.dirname, '..', 'data');
const lan = Object.values(networkInterfaces()).flat().find((n) => n && n.family === 'IPv4' && !n.internal && /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(n.address))?.address;
const publicUrl = (env.PUBLIC_URL || (env.RENDER && CONFIG.online.site) || env.RENDER_EXTERNAL_URL || (lan ? `http://${lan}:${port}` : `http://localhost:${port}`)).replace(/\/+$/, '');
if (!existsSync(join(root, 'index.html'))) { console.error('The game is not built yet. Run: npm start'); process.exit(1); }

const app = createApp({ file: join(data, 'game.db'), root, publicUrl, origins: (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean), trustProxy: env.TRUST_PROXY === '1', ipHeader: env.CLIENT_IP_HEADER?.toLowerCase(), google: new Google(env.GOOGLE_CLIENT_ID || CONFIG.online.googleClientId) });
app.http.on('error', (e: NodeJS.ErrnoException) => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is already in use. Close the other window that runs the game, or start with another PORT.` : e); process.exit(1); });
app.http.listen(port, () => {
  console.log(`\n  The game is running.\n\n  On this computer:          http://localhost:${port}`); if (lan) console.log(`  On phones, same Wi-Fi:     http://${lan}:${port}`); if (env.PUBLIC_URL) console.log(`  Public address:            ${publicUrl}`); console.log('\n  Keep this window open. Ctrl+C stops the game.\n');
  if (process.argv.includes('--open')) { const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', `http://localhost:${port}`]] : process.platform === 'darwin' ? ['open', [`http://localhost:${port}`]] : ['xdg-open', [`http://localhost:${port}`]]; spawn(cmd as string, args as string[], { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); }
});
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => { void app.stop().then(() => process.exit(0)); setTimeout(() => process.exit(0), 1500).unref(); });
