import { CONFIG } from '../data';
import { NetError } from './base';

/** A direct line between two phones. */
export interface Conn { readonly peer: string; send(m: unknown): void; close(): void; onMessage: (m: unknown) => void; onClose: () => void }
/** This phone under one address. */
export interface Station {
  /** Fails with "offline" when nobody has that address. */
  dial(id: string, ms: number): Promise<Conn>;
  onConn: (c: Conn) => void; /** The address book is out of reach. Open lines go on. */ onDown: () => void;
  /** Signs up again after a break; false when a new station is needed. */ again(): Promise<boolean>;
  /** Gives the address back but keeps the open lines. */ release(): void; close(): void;
}
/** Fails with "busy" when the address is taken. */
export type Transport = (id: string, token: string) => Promise<Station>;

/**
 * Two phones on mobile networks usually cannot reach each other directly, so they need a relay in between. This is the Open Relay
 * Project's, whose owner publishes this "secret" for everybody to use. It only ever carries encrypted traffic. To use another
 * relay, change "relay" in config.json.
 */
export async function iceServers(r: { urls: string[]; publicSecret: string; hours: number } = CONFIG.online.relay, now = Date.now()): Promise<RTCIceServer[]> {
  const list: RTCIceServer[] = [{ urls: CONFIG.online.stun }]; if (!globalThis.crypto?.subtle) return list;
  const username = String(Math.floor(now / 1000) + r.hours * 3600), b = new TextEncoder(), key = await crypto.subtle.importKey('raw', b.encode(r.publicSecret), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  return [...list, { urls: r.urls, username, credential: btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', key, b.encode(username))))) }];
}

/**
 * WebRTC through PeerJS. The public address book only introduces the phones to each other; the battle itself then goes
 * straight from phone to phone (or, where a mobile network forbids that, through a relay, still encrypted).
 */
export const peerTransport: Transport = async (id, token) => {
  const { Peer } = await import('peerjs').catch(() => { throw new NetError('net'); });
  const broker = import.meta.env.VITE_BROKER ? JSON.parse(import.meta.env.VITE_BROKER) : CONFIG.online.broker, test = import.meta.env.VITE_RELAY ? JSON.parse(import.meta.env.VITE_RELAY) : null, ice = { iceServers: await iceServers(test ?? undefined), ...(test && { iceTransportPolicy: 'relay' }) }, p = new Peer(id, { config: ice, ...broker, token, debug: 0 }), dials = new Map<string, Set<(e: NetError) => void>>();
  type Data = ReturnType<typeof p.connect>;
  const wrap = (c: Data): Conn => {
    let open = true; const end = () => { if (!open) return; open = false; conn.onClose(); };
    const conn: Conn = { peer: c.peer, onMessage: () => {}, onClose: () => {}, send: (m) => { if (open && c.open) try { c.send(m); } catch { /* closing */ } }, close: () => { open = false; c.close(); } };
    c.on('data', (m) => conn.onMessage(m)); c.on('close', end); c.on('error', end); c.on('iceStateChanged', (s) => { if (s === 'failed' || s === 'closed') { end(); c.close(); } }); return conn;
  };
  const opened = (ms: number) => new Promise<void>((ok, bad) => {
    const stop = () => { clearTimeout(slow); p.off('open', good); p.off('error', fail); p.off('disconnected', down); }, slow = setTimeout(() => { stop(); bad(new NetError('net')); }, ms);
    const good = () => { stop(); ok(); }, fail = (e: { type: string }) => { if (e.type === 'peer-unavailable') return; stop(); bad(new NetError(e.type === 'unavailable-id' ? 'busy' : 'net')); }, down = () => { stop(); bad(new NetError('net')); };
    p.on('open', good); p.on('error', fail); p.on('disconnected', down);
  });
  p.on('error', (e) => { if (e.type !== 'peer-unavailable') return; for (const [who, set] of dials) if (e.message.endsWith(who)) for (const f of set) f(new NetError('offline')); });
  try { await opened(8000); } catch (e) { p.destroy(); throw e; }
  const s: Station = {
    onConn: () => {}, onDown: () => {},
    dial: (who, ms) => new Promise((ok, bad) => {
      if (p.disconnected || p.destroyed) { bad(new NetError('net')); return; } const c = p.connect(who, { reliable: true, serialization: 'json' }); if (!c) { bad(new NetError('net')); return; }
      const set = dials.get(who) ?? new Set(); dials.set(who, set); let done = false;
      const stop = () => { done = true; clearTimeout(slow); set.delete(fail); if (!set.size) dials.delete(who); }, fail = (e: NetError) => { if (done) return; stop(); c.close(); bad(e); }, slow = setTimeout(() => fail(new NetError('net')), ms); set.add(fail);
      c.on('open', () => { if (done) return; stop(); ok(wrap(c)); }); c.on('error', () => fail(new NetError('net')));
    }),
    again: async () => { if (p.destroyed) return false; if (!p.disconnected) { quiet = true; p.disconnect(); quiet = false; } const o = opened(8000); try { p.reconnect(); await o; return true; } catch { return !p.destroyed ? Promise.reject(new NetError('net')) : false; } },
    release: () => { quiet = true; p.disconnect(); }, close: () => { quiet = true; p.destroy(); },
  };
  let quiet = false; p.on('disconnected', () => { if (!quiet) s.onDown(); });
  p.on('connection', (c) => { const give = () => s.onConn(wrap(c)); if (c.open) give(); else c.on('open', give); }); return s;
};
