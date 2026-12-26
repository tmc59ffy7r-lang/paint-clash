import { randomBytes } from 'node:crypto';
import type { WebSocket } from 'ws';
import { CARDS, RULES, type CardId } from '../src/data';
import ONLINE from '../src/data/online.json';
import { flipResult } from '../src/net/session';
import { PROTOCOL, type EndReason, type ErrorCode, type Presence, type Push, type Social } from '../src/net/protocol';
import type { MatchResult } from '../src/sim/types';
import { meOf, open, type PlayerRow, type Store } from './db';
import type { Google } from './google';
import { Room } from './room';

class Refuse extends Error { constructor(readonly code: ErrorCode) { super(code); } }
const no = (code: ErrorCode): never => { throw new Refuse(code); };
/** So many tries at once, refilled at a steady pace. */
export class Bucket { private n: number; private at = 0; constructor(private readonly size: number, private readonly perSec: number) { this.n = size; } take(now: number): boolean { if (this.at) this.n = Math.min(this.size, this.n + ((now - this.at) / 1000) * this.perSec); this.at = now; if (this.n < 1) return false; this.n--; return true; } }

interface Conn { ws: WebSocket; ip: string; id: string | null; all: Bucket; lookups: Bucket; alive: boolean }
interface Waiting { id: string; deck: CardId[]; since: number }
interface Challenge { from: string; to: string; deck: CardId[]; until: number }
interface Invite { host: string; deck: CardId[]; until: number }
type Body = Record<string, unknown>;

const deckOf = (v: unknown): CardId[] => { if (!Array.isArray(v) || v.length !== RULES.deck.size || new Set(v).size !== v.length || !v.every((c) => typeof c === 'string' && Object.hasOwn(CARDS, c))) return no('deck'); return v as CardId[]; };
export const cleanName = (v: unknown): string => { const s = String(v ?? '').normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim(), n = [...s].length; return n >= 2 && n <= 16 ? s : no('name'); };

/** Accounts, friends, waiting players and matches. Everything a client sends passes through handle(). */
export class Hub {
  private online = new Map<string, Conn>(); private rooms = new Set<Room>(); private playing = new Map<string, Room>();
  private queue: Waiting[] = []; private challenges = new Map<string, Challenge>(); private invites = new Map<string, Invite>(); private ips = new Map<string, { create: Bucket; login: Bucket }>(); private nextPair = 0;
  constructor(private readonly store: Store, private readonly publicUrl: string, private readonly google: Google) {}

  // ---------------------------------------------------------------- connections
  connect(ws: WebSocket, ip: string): void {
    const c: Conn = { ws, ip, id: null, all: new Bucket(60, 20), lookups: new Bucket(15, 0.3), alive: true };
    ws.on('pong', () => (c.alive = true)); ws.on('error', () => ws.terminate());
    ws.on('message', (raw, binary) => {
      if (binary || !c.all.take(Date.now())) { ws.close(4008, 'slow down'); return; }
      let m: Body; try { m = JSON.parse(String(raw)); } catch { ws.close(4007, 'bad message'); return; }
      if (!m || typeof m !== 'object' || typeof m.i !== 'number') { ws.close(4007, 'bad message'); return; }
      const good = (r: unknown) => ws.send(JSON.stringify({ i: m.i, ok: r ?? null })), bad = (e: unknown) => { if (!(e instanceof Refuse)) console.error('request failed:', e); ws.send(JSON.stringify({ i: m.i, err: e instanceof Refuse ? e.code : 'bad' })); };
      try { const r = this.handle(c, m); if (r instanceof Promise) r.then(good).catch(bad); else good(r); } catch (e) { bad(e); }
    });
    ws.on('close', () => this.disconnect(c));
    setTimeout(() => { if (!c.id) ws.close(4001, 'say hello first'); }, 10000).unref();
  }
  /** The server is shutting down. */
  closing = false;
  private disconnect(c: Conn): void {
    if (this.closing || !c.id || this.online.get(c.id) !== c) return; const id = c.id; this.online.delete(id); this.leaveQueue(id); this.dropChallenges(id); this.playing.get(id)?.presence(id, false, Date.now()); this.tellFriends(id);
  }
  /** Drops connections that stopped answering. */
  ping(): void { for (const c of this.online.values()) { if (!c.alive) { c.ws.terminate(); continue; } c.alive = false; c.ws.ping(); this.pushTo(c, { t: 'beat' }); } if (this.ips.size > 5000) this.ips.clear(); }
  private send = (id: string, m: Push): void => { const ws = this.online.get(id)?.ws; if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };
  private tellFriends(id: string): void { for (const f of this.store.friends(id)) this.send(f.id, { t: 'social' }); }
  private presence(id: string): Presence { return !this.online.has(id) ? 'offline' : this.playing.has(id) ? 'battle' : 'online'; }

  // ---------------------------------------------------------------- requests
  private enter(c: Conn, p: PlayerRow): Body {
    const old = this.online.get(p.id); c.id = p.id; this.online.set(p.id, c); if (old && old !== c) { this.pushTo(old, { t: 'replaced' }); old.ws.close(4002, 'opened elsewhere'); }
    const room = this.playing.get(p.id); room?.presence(p.id, true, Date.now()); this.tellFriends(p.id);
    return { me: meOf(p), url: this.publicUrl, google: this.google.on, match: room?.resume(p.id, Date.now()) ?? null, foeAway: room ? room.away(room.players[1 - room.sideOf(p.id)].id) : false };
  }
  private pushTo(c: Conn, m: Push): void { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(m)); }
  private limits(ip: string) { let l = this.ips.get(ip); if (!l) this.ips.set(ip, (l = { create: new Bucket(20, 1 / 120), login: new Bucket(6, 1 / 30) })); return l; }

  handle(c: Conn, m: Body): unknown {
    const now = Date.now(), t = m.t;
    if (!c.id) {
      if (t !== 'hello' && t !== 'login') return no('auth'); if (m.v !== PROTOCOL) return no('version');
      if (t === 'login') { if (!this.limits(c.ip).login.take(now)) return no('slow'); const r = this.store.login(m.key); return r ? { token: r.token, ...this.enter(c, r.player) } : no('key'); }
      if (m.token) { const p = this.store.byToken(String(m.token)); return p ? this.enter(c, p) : no('auth'); }
      if (!this.limits(c.ip).create.take(now)) return no('slow'); const r = this.store.create(); return { token: r.token, ...this.enter(c, r.player) };
    }
    const id = c.id, me = () => this.store.byId(id)!;
    // Looking people up by code or link is limited, so codes cannot be tried one after the other.
    const find = (): PlayerRow => { if (!c.lookups.take(now)) return no('slow'); return (m.invite ? this.store.byInvite(m.invite) : this.store.byCode(m.code)) ?? no(m.invite ? 'expired' : 'unknownCode'); };
    const known = (): PlayerRow => this.store.byCode(m.code) ?? no('unknownCode');
    switch (t) {
      case 'me': return meOf(me());
      case 'rename': { this.store.rename(id, cleanName(m.name)); this.tellFriends(id); return meOf(me()); }
      case 'google': return this.signIn(c, id, m, now);
      case 'logout': if (typeof m.token === 'string') this.store.logout(m.token); return null;
      case 'newKey': return { key: this.store.newKey(id) };
      case 'newInvite': this.store.newInvite(id); return meOf(me());
      case 'history': return this.store.history(id);
      case 'social': return { friends: this.store.friends(id).map((p) => ({ ...open(p), presence: this.presence(p.id) })), incoming: this.store.incoming(id).map(open), outgoing: this.store.outgoing(id).map(open) } satisfies Social;
      case 'peek': { const p = find(); return { player: open(p), relation: this.store.relation(id, p.id) }; }
      case 'ask': {
        const p = find(), r = this.store.ask(id, p.id); if (r === 'self' || r === 'already' || r === 'full') return no(r);
        this.send(p.id, { t: 'social' }); this.send(p.id, { t: 'notice', kind: r === 'sent' ? 'request' : 'accepted', from: open(me()) }); return { state: r, player: open(p) };
      }
      case 'accept': { const p = known(); if (!this.store.accept(id, p.id)) return no('expired'); this.send(p.id, { t: 'social' }); this.send(p.id, { t: 'notice', kind: 'accepted', from: open(me()) }); return null; }
      case 'decline': { const p = known(); this.store.dropRequest(p.id, id); this.send(p.id, { t: 'social' }); return null; }
      case 'withdraw': { const p = known(); this.store.dropRequest(id, p.id); this.send(p.id, { t: 'social' }); return null; }
      case 'unfriend': { const p = known(); this.store.unfriend(id, p.id); this.send(p.id, { t: 'social' }); return null; }

      case 'queue': { this.free(id); const deck = deckOf(m.deck); this.leaveQueue(id); this.queue.push({ id, deck, since: now }); this.pair(now); return { online: this.online.size, searching: this.queue.length }; }
      case 'unqueue': this.leaveQueue(id); return null;
      case 'challenge': {
        const p = known(), deck = deckOf(m.deck); this.free(id); if (!this.store.areFriends(id, p.id)) return no('notFriends'); if (!this.online.has(p.id)) return no('offline'); if (this.playing.has(p.id)) return no('busy');
        this.leaveQueue(id); this.cancelChallenge(id, 'cancelled'); this.challenges.set(id, { from: id, to: p.id, deck, until: now + ONLINE.challengeSec * 1000 }); this.send(p.id, { t: 'challenge', from: open(me()) }); return null;
      }
      case 'unchallenge': this.cancelChallenge(id, 'cancelled'); return null;
      case 'answer': {
        const p = known(), ch = this.challenges.get(p.id); if (!ch || ch.to !== id || ch.until < now) return no('expired');
        if (!m.yes) { this.challenges.delete(p.id); this.send(p.id, { t: 'challengeOff', code: me().code, why: 'declined' }); return null; }
        const deck = deckOf(m.deck); this.free(id); if (this.playing.has(p.id) || !this.online.has(p.id)) return no('expired'); this.challenges.delete(p.id); this.begin('friend', [p.id, id], [ch.deck, deck]); return null;
      }
      case 'invite': { this.free(id); const deck = deckOf(m.deck); for (const [k, v] of this.invites) if (v.host === id) this.invites.delete(k); const token = randomBytes(16).toString('base64url'); this.invites.set(token, { host: id, deck, until: now + ONLINE.roomMinutes * 60000 }); return { token, minutes: ONLINE.roomMinutes }; }
      case 'uninvite': for (const [k, v] of this.invites) if (v.host === id) this.invites.delete(k); return null;
      case 'peekInvite': { if (!c.lookups.take(now)) return no('slow'); const v = this.invites.get(String(m.token)); if (!v || v.until < now) return no('expired'); const p = this.store.byId(v.host)!; return { player: open(p), relation: this.store.relation(id, p.id), ready: this.online.has(p.id) && !this.playing.has(p.id) }; }
      case 'join': {
        if (!c.lookups.take(now)) return no('slow'); const key = String(m.token), v = this.invites.get(key), deck = deckOf(m.deck); if (!v || v.until < now) return no('expired'); if (v.host === id) return no('self'); this.free(id);
        if (!this.online.has(v.host)) return no('offline'); if (this.playing.has(v.host)) return no('busy'); this.invites.delete(key); this.begin('friend', [v.host, id], [v.deck, deck]); return null;
      }

      case 'play': { const room = this.playing.get(id); if (!room || room.id !== m.match) return no('expired'); const why = room.play(id, m.seq, m.card, m.x, m.y); return why ? no(why) : null; }
      case 'surrender': { const room = this.playing.get(id); if (room && room.id === m.match) room.surrender(id); return null; }
      case 'resync': { const room = this.playing.get(id); return { match: room?.resume(id, now) ?? null }; }
      default: return no('bad');
    }
  }

  private async signIn(c: Conn, id: string, m: Body, now: number): Promise<Body> {
    this.free(id); if (!this.google.on || !this.limits(c.ip).login.take(now)) return no('slow');
    const sub = await this.google.check(m.credential, m.nonce); if (!sub || c.id !== id) return no('google');
    this.free(id); const r = this.store.google(id, sub); return { token: r.token, me: meOf(r.player) };
  }

  // ---------------------------------------------------------------- finding opponents
  private free(id: string): void { if (this.playing.has(id)) no('busy'); }
  private leaveQueue(id: string): void { this.queue = this.queue.filter((q) => q.id !== id); }
  private cancelChallenge(from: string, why: 'cancelled' | 'expired' | 'gone'): void { const ch = this.challenges.get(from); if (!ch) return; this.challenges.delete(from); const a = this.store.byId(ch.from), b = this.store.byId(ch.to); if (a) this.send(ch.to, { t: 'challengeOff', code: a.code, why }); if (b && why !== 'cancelled') this.send(ch.from, { t: 'challengeOff', code: b.code, why }); }
  private dropChallenges(id: string): void { this.cancelChallenge(id, 'gone'); for (const ch of [...this.challenges.values()]) if (ch.to === id) this.cancelChallenge(ch.from, 'gone'); }
  /** Closest rating first. The accepted gap grows while somebody waits, so nobody waits forever when another player is there. */
  private pair(now: number): void {
    const list = this.queue.map((q) => ({ ...q, rating: this.store.byId(q.id)!.rating, wait: (now - q.since) / 1000 })), used = new Set<string>();
    const reach = (w: number) => (w >= ONLINE.searchAnyAfterSec ? 1e9 : ONLINE.searchWindow + ONLINE.searchWindowPerSec * w);
    for (const a of list) {
      if (used.has(a.id)) continue; let best: (typeof list)[number] | null = null;
      for (const b of list) { const gap = Math.abs(a.rating - b.rating); if (b.id !== a.id && !used.has(b.id) && gap <= Math.max(reach(a.wait), reach(b.wait)) && (!best || gap < Math.abs(a.rating - best.rating))) best = b; }
      if (best) { used.add(a.id); used.add(best.id); this.begin('global', [a.id, best.id], [a.deck, best.deck]); }
    }
  }
  private begin(kind: 'global' | 'friend', ids: [string, string], decks: [CardId[], CardId[]]): void {
    // Who gets which end of the arena is a coin toss.
    if (randomBytes(1)[0] & 1) { ids = [ids[1], ids[0]]; decks = [decks[1], decks[0]]; }
    for (const id of ids) { this.leaveQueue(id); this.dropChallenges(id); for (const [k, v] of this.invites) if (v.host === id) this.invites.delete(k); }
    const room = new Room(kind, [this.store.byId(ids[0])!, this.store.byId(ids[1])!], decks, this.send, this.finish, Date.now());
    this.rooms.add(room); for (const id of ids) { this.playing.set(id, room); this.tellFriends(id); if (!this.online.has(id)) room.presence(id, false, Date.now()); }
  }
  private finish = (room: Room, result: MatchResult, reason: EndReason): void => {
    const [a, b] = room.players.map((p) => this.store.byId(p.id)!), score = result.winner === null ? 0.5 : result.winner === 0 ? 1 : 0;
    const d = room.kind === 'global' && reason !== 'void' ? Math.round(ONLINE.elo * (score - 1 / (1 + 10 ** ((b.rating - a.rating) / 400)))) : 0, deltas: [number, number] = [d, -d];
    if (reason !== 'void') this.store.record({ id: room.id, kind: room.kind, a: a.id, b: b.id, winner: result.winner, share: result.share, reason, deltas });
    this.rooms.delete(room); for (const p of room.players) if (this.playing.get(p.id) === room) this.playing.delete(p.id);
    for (const s of [0, 1] as const) { const p = this.store.byId(room.players[s].id)!; this.send(p.id, { t: 'end', end: { id: room.id, result: flipResult(result, s), reason, delta: deltas[s], rating: p.rating } }); this.send(p.id, { t: 'me', me: meOf(p) }); this.tellFriends(p.id); }
  };

  update(now: number): void {
    for (const r of [...this.rooms]) { try { r.update(now); } catch (e) { console.error('match stopped:', e); r.over = true; this.finish(r, { winner: null, takeover: false, towers: [0, 0], overtime: false, share: 0.5, time: 0 }, 'void'); } }
    if (now < this.nextPair) return; this.nextPair = now + 1000; if (this.queue.length > 1) this.pair(now);
    for (const q of this.queue) this.send(q.id, { t: 'queue', online: this.online.size, searching: this.queue.length });
    for (const ch of [...this.challenges.values()]) if (ch.until < now) this.cancelChallenge(ch.from, 'expired'); for (const [k, v] of this.invites) if (v.until < now) this.invites.delete(k);
  }
  get size() { return { online: this.online.size, matches: this.rooms.size }; }
}
