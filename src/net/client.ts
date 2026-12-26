import { CONFIG } from '../data';
import type { ErrorCode, MatchStart, Me, Push } from './protocol';
import { PROTOCOL } from './protocol';

export type NetState = 'off' | 'connecting' | 'on' | 'replaced';
export class NetError extends Error { constructor(readonly code: ErrorCode | 'net') { super(code); } }
interface Welcome { token?: string; me: Me; url: string; google: boolean; match: MatchStart | null; foeAway: boolean }
const KEY = CONFIG.saveKey + '-account';
/** A copy on a plain web host (GitHub Pages) talks to the server named in config.json. Everywhere else the server is the site itself. */
const HOSTED = import.meta.env.VITE_HOSTED === '1', SERVER = HOSTED ? CONFIG.online.server.replace(/^http/, 'ws').replace(/\/+$/, '') : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`;

/** The one connection to the game server. Keeps itself alive, and keeps the secret that proves who this player is. */
class Net {
  state: NetState = 'off'; me: Me | null = null; url = ''; /** A single-file copy of the game has no server to talk to. */ readonly possible = import.meta.env.MODE !== 'single' && !!SERVER; /** The server accepts Google sign-in. */ google = false;
  private ws: WebSocket | null = null; private n = 0; private waits = new Map<number, { ok: (v: any) => void; no: (e: Error) => void }>(); private tries = 0; private timer = 0;
  private heard = 0; private watch = 0;
  /** During a battle messages arrive many times a second, so silence means trouble much sooner. */ busy = false;
  private pushes = new Set<(m: Push) => void>(); private changes = new Set<(s: NetState, w: Welcome | null) => void>();
  onPush(f: (m: Push) => void): () => void { this.pushes.add(f); return () => this.pushes.delete(f); }
  onState(f: (s: NetState, w: Welcome | null) => void): () => void { this.changes.add(f); return () => this.changes.delete(f); }
  private set(s: NetState, w: Welcome | null = null): void { this.state = s; for (const f of [...this.changes]) f(s, w); }
  private get token(): string | null { try { return localStorage.getItem(KEY); } catch { return null; } }
  private set token(v: string | null) { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch { /* private mode: a new account every visit */ } }

  connect(): void {
    if (!this.possible || this.ws) return; clearTimeout(this.timer); this.set('connecting');
    const ws = (this.ws = new WebSocket(`${SERVER}/ws`));
    const slow = setTimeout(() => this.drop(ws), 8000);
    this.heard = Date.now(); clearInterval(this.watch); this.watch = window.setInterval(() => { if (this.ws === ws && this.state === 'on' && Date.now() - this.heard > (this.busy ? 3000 : 13000)) this.drop(ws); }, 500);
    ws.onopen = () => { void this.hello(ws).finally(() => clearTimeout(slow)); };
    ws.onmessage = (e) => { this.heard = Date.now(); const m = JSON.parse(String(e.data)); if (typeof m.i === 'number') { const w = this.waits.get(m.i); this.waits.delete(m.i); if (m.err) w?.no(new NetError(m.err)); else w?.ok(m.ok); } else { if (m.t === 'me') this.me = m.me; for (const f of [...this.pushes]) f(m); } };
    ws.onclose = (e) => { clearTimeout(slow); this.closed(ws, e.code); };
  }
  /** A dead line may never report that it closed, so do not wait for it. */
  private drop(ws: WebSocket): void { ws.onmessage = null; ws.close(); this.closed(ws, 0); }
  private closed(ws: WebSocket, code: number): void {
      if (this.ws !== ws) return; this.ws = null; clearInterval(this.watch); for (const w of this.waits.values()) w.no(new NetError('net')); this.waits.clear();
      if (code === 4002) { this.set('replaced'); return; }
      this.set('off'); this.timer = window.setTimeout(() => this.connect(), Math.min(this.busy ? 2000 : 20000, 500 * 2 ** this.tries++));
  }
  private async hello(ws: WebSocket): Promise<void> {
    try { this.welcome(await this.raw<Welcome>(ws, 'hello', { v: PROTOCOL, token: this.token ?? undefined })); }
    catch (e) {
      // This server does not know the saved account (another server, or its data was erased): start a new one, but keep the old secret aside.
      if (e instanceof NetError && e.code === 'auth' && this.token) { try { localStorage.setItem(KEY + '-old', this.token); } catch { /* no storage */ } this.token = null; return this.hello(ws); }
      ws.close();
    }
  }
  private welcome(w: Welcome): void { if (w.token) this.token = w.token; this.me = w.me; this.url = w.url || location.origin; this.google = w.google; this.tries = 0; this.set('on', w); }
  private raw<T>(ws: WebSocket, t: string, body: object): Promise<T> { return new Promise((ok, no) => { if (ws.readyState !== 1) { no(new NetError('net')); return; } const i = ++this.n; this.waits.set(i, { ok, no }); ws.send(JSON.stringify({ ...body, i, t })); }); }
  ask<T = null>(t: string, body: object = {}): Promise<T> { return this.ws && this.state === 'on' ? this.raw<T>(this.ws, t, body) : Promise.reject(new NetError('net')); }
  /** Tries again right now, for example after coming back to the app. */
  wake(): void { if (!this.ws && this.state !== 'replaced') { this.tries = 0; this.connect(); } }
  takeOver(): void { this.tries = 0; this.connect(); }
  /** Switches this device to an existing account. */
  async useKey(key: string): Promise<void> {
    const ws = new WebSocket(`${SERVER}/ws`);
    const token = await new Promise<string>((ok, no) => { ws.onerror = () => no(new NetError('net')); ws.onopen = () => ws.send(JSON.stringify({ i: 0, t: 'login', v: PROTOCOL, key })); ws.onmessage = (e) => { const m = JSON.parse(String(e.data)); if (m.i !== 0) return; if (m.err) no(new NetError(m.err)); else ok(m.ok.token); }; }).finally(() => ws.close());
    this.become(token);
  }
  /** Goes on as another account; null means a brand-new guest. */
  private become(token: string | null): void { this.token = token; this.me = null; const old = this.ws; this.ws = null; clearInterval(this.watch); for (const w of this.waits.values()) w.no(new NetError('net')); this.waits.clear(); old?.close(); this.connect(); }
  async signIn(credential: string, nonce: string): Promise<'linked' | 'opened'> { const r = await this.ask<{ token: string | null; me: Me }>('google', { credential, nonce }); if (r.token) { this.become(r.token); return 'opened'; } this.me = r.me; return 'linked'; }
  async signOut(): Promise<void> { await this.ask('logout', { token: this.token }); this.become(null); }
}
export const net = new Net();
