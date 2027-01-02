import { CARDS, CONFIG, type CardId } from '../data';
import ONLINE from '../data/online.json';
import type { MatchResult, Side } from '../sim/types';
import { NetBase, NetError } from './base';
import { Bucket, cleanCode, cleanName, deckOf, elo, LETTERS, no, open, Refuse, SOFT, soften } from './check';
import type { Conn, Station, Transport } from './peer';
import { arenaAt, arenaById, BOT_TROPHIES } from '../data/arenas';
import { PROTOCOL, type EndReason, type Friend, type HistoryRow, type MatchEnd, type MatchKind, type MatchStart, type Me, type Presence, type PublicPlayer, type Push, type Play, type Relation, type Resumed, type Social, type Trouble } from './protocol';
import { Room } from './room';
import { flipResult } from './session';

type Body = Record<string, unknown>;
type Player = PublicPlayer & { id: string };
/** Everything this phone remembers. "token" proves to the address book that the friend code is ours. */
interface Saved { code: string; token: string; name: string; rating: number; wins: number; losses: number; draws: number; /** Rated losses in a row. */ run?: number; invite: string; friends: PublicPlayer[]; incoming: PublicPlayer[]; outgoing: PublicPlayer[]; history: HistoryRow[]; /** Invitations this player accepted while the sender's game was closed: code to token. */ owed: Record<string, string>; room: { token: string; deck: CardId[]; until: number } | null; /** The battle that is on, so it survives a closed game. */ playing: Diary | null }
interface Diary { id: string; kind: MatchKind; foe: PublicPlayer; side: Side; orders: Orders; plays: Play[]; tick: number; host: boolean; at: number; arena: string }
/** Both starting hands and decks by side. A guest in a friendly battle knows only their own. */
type Orders = [CardId[] | null, CardId[] | null];
export interface Memory { get(): string | null; set(v: string): void }
const KEY = CONFIG.saveKey + '-phone';
const storage: Memory = { get: () => { try { return localStorage.getItem(KEY); } catch { return null; } }, set: (v) => { try { localStorage.setItem(KEY, v); } catch { /* private mode: forgotten after this visit */ } } };
const random = (n: number, from: string) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => from[b % from.length]).join('');
const secret = (n: number) => random(n, 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_');
const address = (code: string) => `paintclash-${code}`, lobby = (n: number) => `paintclash-lobby${PROTOCOL}-${n}`;
/** What another phone says about its player. The code is not taken from here: it is the address the line came from. */
const clean = (code: string, v: unknown): PublicPlayer => { const p = (v ?? {}) as Body, r = Number(p.rating); let name = `Player ${code.slice(0, 4)}`; try { name = cleanName(p.name); } catch { /* keep the plain one */ } return { code, name, rating: Number.isFinite(r) ? Math.max(100, Math.min(4000, Math.round(r))) : 1000 }; };
const SLOTS = 4, MAX = 50, /** Longer than this without a heartbeat: the phone was asleep. */ NAP = 2500, NONE: MatchResult = { winner: null, takeover: false, towers: [0, 0], overtime: false, share: 0.5, time: 0 };
const isOrder = (v: unknown): v is CardId[] => Array.isArray(v) && v.length > 0 && v.every((c) => typeof c === 'string' && Object.hasOwn(CARDS, c));

/** One line to another phone: questions with answers, and news. */
class Wire {
  player: PublicPlayer; presence: Presence = 'online'; heard = Date.now(); met = false; alive = true; readonly bucket = new Bucket(600, 60); private n = 0; private waits = new Map<number, { ok: (v: any) => void; bad: (e: Error) => void }>();
  constructor(readonly code: string, private readonly conn: Conn, answer: (w: Wire, t: string, b: Body) => unknown, news: (w: Wire, m: Push) => void, private readonly gone: (w: Wire) => void) {
    this.player = clean(code, null);
    conn.onClose = () => this.close();
    conn.onMessage = (raw) => {
      if (!raw || typeof raw !== 'object') return; const m = raw as Body; this.heard = Date.now(); if (!this.bucket.take(this.heard)) { this.close(); return; }
      if (typeof m.a === 'number') { const w = this.waits.get(m.a); this.waits.delete(m.a); if (typeof m.err === 'string') w?.bad(new NetError(m.err as 'bad')); else w?.ok(m.ok); return; }
      if (typeof m.i === 'number') { try { conn.send({ a: m.i, ok: answer(this, String(m.t), m) ?? null }); } catch (e) { if (!(e instanceof Refuse)) console.error('request failed:', e); conn.send({ a: m.i, err: e instanceof Refuse ? e.code : 'bad' }); } return; }
      if (m.m && typeof m.m === 'object') news(this, m.m as Push);
    };
  }
  tell(m: Push | { t: 'presence'; now: Presence; player: PublicPlayer }): void { this.conn.send({ m }); }
  ask<T = null>(t: string, b: object = {}, ms = 6000): Promise<T> { return new Promise((ok, bad) => { if (!this.alive) { bad(new NetError('net')); return; } const i = ++this.n, slow = setTimeout(() => { this.waits.delete(i); bad(new NetError('net')); }, ms); this.waits.set(i, { ok: (v) => { clearTimeout(slow); ok(v); }, bad: (e) => { clearTimeout(slow); bad(e); } }); this.conn.send({ ...b, i, t }); }); }
  close(): void { if (!this.alive) return; this.alive = false; this.conn.close(); for (const w of this.waits.values()) w.bad(new NetError('net')); this.waits.clear(); this.gone(this); }
}

/** The battle this phone is in. The host's phone runs the rules; the guest's only shows what the host has already decided. */
interface Playing { id: string; kind: MatchKind; foe: PublicPlayer; wire: Wire | null; start: MatchStart; room: Room<Player> | null; orders: Orders; /** As far as the host has told us. */ plays: Play[]; tick: number; /** This phone stepped in for the host, who has not come back yet. */ took: boolean; /** Asking the other phone who runs the battle now. Nothing moves meanwhile. */ held: boolean; /** Our own connection is fine, so it must be the other one. */ clear: boolean; saved: number; /** When the host last moved the battle on. */ fed: number; /** Since when the other phone is silent, or 0. */ quiet: number; asleep: boolean; unreachable: boolean; calling: boolean }

/**
 * Online play without a server. Every phone has an address made from its friend code; two phones talk directly, and the one that
 * waited, challenged or made the link runs the battle with the same rules and checks as the game server would.
 */
export class PhoneNet extends NetBase {
  override readonly phone = true; private s: Saved; private station: Station | null = null; private starting = false; private tries = 0; private retry = 0; private wires = new Set<Wire>();
  private now: Playing | null = null; private loop: ReturnType<typeof setInterval> | undefined; private last = Date.now(); private hiddenAt = 0; private polled = 0; private beats = 0;
  private lobby: Station | null = null; private search = 0; private meeting: Promise<unknown> | null = null; private searchDeck: CardId[] = []; private asked: { to: string; deck: CardId[]; until: number } | null = null; private askedBy = new Map<string, number>();
  /** The last battle, for an opponent who returns after it ended. */ private ended: { id: string; who: string; wire: Wire | null; end: MatchEnd } | null = null; private lookups = new Bucket(20, 0.5); private tab: BroadcastChannel | null = null; private readonly mark = secret(8);

  constructor(private readonly transport: Transport, address: string, readonly possible: boolean, private readonly memory: Memory = storage) {
    super(); this.url = address; this.s = this.load(); this.me = this.mine(); if (possible) setInterval(() => this.tick(), 500);
  }
  private load(): Saved {
    const code = random(8, LETTERS), blank: Saved = { code, token: secret(24), name: `Player ${code.slice(0, 4)}`, rating: 1000, wins: 0, losses: 0, draws: 0, invite: code + secret(22), friends: [], incoming: [], outgoing: [], history: [], owed: {}, room: null, playing: null };
    try { const o = JSON.parse(this.memory.get() ?? 'null'); if (o && typeof o.code === 'string' && typeof o.token === 'string') return { ...blank, ...o }; } catch { /* unreadable: start fresh */ }
    this.memory.set(JSON.stringify(blank)); return blank;
  }
  private store(): void { this.memory.set(JSON.stringify(this.s)); this.me = this.mine(); }
  private mine(): Me { const { code, name, rating, wins, losses, draws, invite } = this.s; return { code, name, rating, wins, losses, draws, invite, google: false }; }
  private get card(): PublicPlayer { return open(this.s); }
  private get presence(): Presence { return this.now ? 'battle' : 'online'; }

  // ---------------------------------------------------------------- being reachable
  connect(): void {
    if (!this.possible || this.starting || this.station) return; clearTimeout(this.retry); this.starting = true; if (!this.now) this.set('connecting');
    if (!this.tab && typeof BroadcastChannel !== 'undefined') { this.tab = new BroadcastChannel(KEY); this.tab.onmessage = (e) => { if (e.data !== this.mark) this.leave(); }; } this.tab?.postMessage(this.mark);
    this.transport(address(this.s.code), this.s.token).then((st) => {
      this.starting = false; if (this.state === 'replaced') { st.close(); return; } this.station = st; this.tries = 0;
      st.onConn = (c) => this.adopt(c); st.onDown = () => this.down(); if (!this.now) this.set('on', { me: this.me!, url: this.url, google: false, match: null, foeAway: false }); this.polled = 0; this.reopen();
    }).catch(() => { this.starting = false; if (this.state === 'replaced') return; if (!this.now) this.set('off'); this.later(); });
  }
  private later(): void { clearTimeout(this.retry); this.retry = setTimeout(() => (this.station ? void this.renew() : this.connect()), Math.min(20000, 700 * 2 ** this.tries++)) as unknown as number; }
  private down(): void { if (!this.now && this.state === 'on') this.set('connecting'); this.later(); }
  private async renew(): Promise<void> {
    const st = this.station; if (!st || this.starting) return; this.starting = true;
    try { const good = await st.again(); this.starting = false; if (!good) { this.station = null; this.connect(); return; } this.tries = 0; if (!this.now && this.state !== 'on') this.set('on', { me: this.me!, url: this.url, google: false, match: null, foeAway: false }); }
    catch { this.starting = false; if (!this.now) this.set('off'); this.later(); }
  }
  /** The game was opened in another window of this phone. */
  private leave(): void { if (this.state === 'replaced') return; clearTimeout(this.retry); this.halt(); for (const w of [...this.wires]) w.close(); this.station?.close(); this.station = null; if (this.now) this.finish(NONE, 'void'); this.set('replaced'); }
  wake(): void { if (this.state === 'replaced' || !this.possible) return; this.tries = 0; if (!this.station) this.connect(); else if (this.state !== 'on' && !this.now) void this.renew(); }
  takeOver(): void { this.set('off'); this.tries = 0; this.connect(); }
  /** Called when the game goes to the background and when it returns. Phones freeze pages in the background, and with them the battle. */
  override hidden(yes: boolean): void {
    const now = Date.now(), p = this.now;
    if (yes) { this.hiddenAt = now; if (p) { this.keep(p); if (p.room) p.wire?.tell({ t: 'foe', here: false, left: 0 }); } return; }
    const away = this.hiddenAt ? now - this.hiddenAt : 0; this.hiddenAt = 0;
    if (p?.room && !p.held) { if (away > NAP) void this.checkIn(p, now - away); else p.wire?.tell({ t: 'foe', here: true, left: 0 }); }
    // The line to the address book may have died unnoticed.
    if (away > 4000 && this.station) { this.tries = 0; void this.renew(); } else this.wake();
  }

  // ---------------------------------------------------------------- lines to other phones
  private adopt(c: Conn): Wire | null {
    const code = c.peer.startsWith('paintclash-') ? cleanCode(c.peer.slice(11)) : ''; if (code.length !== 8 || code === this.s.code || this.wires.size > MAX + 20) { c.close(); return null; }
    const w = new Wire(code, c, (q, t, b) => this.answer(q, t, b), (q, m) => this.news(q, m), (q) => this.lost(q)); this.wires.add(w); return w;
  }
  private wire(code: string): Wire | null { let best: Wire | null = null; for (const w of this.wires) if (w.code === code && w.alive && w.met && (!best || w.heard > best.heard)) best = w; return best; }
  /** An open line to that player, or a new one. */
  private async reach(code: string, ms = 8000): Promise<Wire> { const w = this.wire(code); if (w && Date.now() - w.heard < 9000) return w; return this.call(address(code), ms); }
  private trouble = new Map<string, Trouble>();
  private note(code: string, why: Trouble | null): void { if ((this.trouble.get(code) ?? null) === why) return; if (why) this.trouble.set(code, why); else this.trouble.delete(code); this.push({ t: 'social' }); }
  private async call(to: string, ms: number): Promise<Wire> {
    // Just opened from a link: the game may still be signing in itself.
    for (const until = Date.now() + ms; !this.station && this.state !== 'replaced' && Date.now() < until;) await new Promise((r) => setTimeout(r, 150));
    const st = this.station, code = to.startsWith('paintclash-lobby') ? '' : to.slice(11); if (!st) throw new NetError('net'); let w: Wire | null;
    // The address book knows that phone, and still no line opens: the networks are in the way.
    const c = await st.dial(to, ms).catch((e) => { if (code && e instanceof NetError && this.station === st && this.state === 'on') this.note(code, e.code === 'net' ? 'net' : null); throw e; });
    if (to.startsWith('paintclash-lobby')) { w = new Wire(to, c, (q, t, b) => this.answer(q, t, b), (q, m) => this.news(q, m), (q) => this.lost(q)); this.wires.add(w); } else w = this.adopt(c);
    if (!w) throw new NetError('bad'); try { this.greet(w, await w.ask('hi', { v: PROTOCOL, player: this.card, now: this.presence })); return w; } catch (e) { if (code && e instanceof NetError && e.code === 'version') this.note(code, 'version'); w.close(); throw e; }
  }
  private greet(w: Wire, b: unknown): void {
    const q = (b ?? {}) as Body; w.player = clean(w.code, q.player); w.presence = q.now === 'battle' ? 'battle' : 'online'; w.met = true; this.trouble.delete(w.code);
    for (const l of [this.s.friends, this.s.incoming, this.s.outgoing]) { const i = l.findIndex((p) => p.code === w.code); if (i >= 0 && (l[i].name !== w.player.name || l[i].rating !== w.player.rating)) { l[i] = w.player; this.store(); } } if (this.isFriend(w.code)) this.push({ t: 'social' });
    // Says it is not in a battle, although we are in one together: ask how it ended.
    const p = this.now; if (p?.room && !p.held && w.presence === 'online' && p.foe.code === w.code && p.room.match.tick > 60) { p.wire ??= w; void this.checkIn(p, Date.now()); }
  }
  private lost(w: Wire): void {
    this.wires.delete(w); if (this.isFriend(w.code)) this.push({ t: 'social' }); const p = this.now; if (this.askedBy.has(w.code)) { this.askedBy.delete(w.code); this.push({ t: 'challengeOff', code: w.code, why: 'gone' }); }
    if (!p || p.wire !== w) return; p.wire = null; if (p.room) { if (!p.quiet) { p.quiet = Date.now(); p.room.presence(p.foe.code, false, Date.now()); } } else { this.silent(p); if (!this.station) this.set('off'); }
  }
  private tellAll(): void { for (const w of this.wires) if (w.met) w.tell({ t: 'presence', now: this.presence, player: this.card }); }

  // ---------------------------------------------------------------- what other phones may ask
  private isFriend(code: string): boolean { return this.s.friends.some((p) => p.code === code); }
  private relation(code: string): Relation { return code === this.s.code ? 'me' : this.isFriend(code) ? 'friends' : this.s.outgoing.some((p) => p.code === code) ? 'sent' : this.s.incoming.some((p) => p.code === code) ? 'received' : 'none'; }
  private drop(list: 'friends' | 'incoming' | 'outgoing', code: string): boolean { const n = this.s[list].length; this.s[list] = this.s[list].filter((p) => p.code !== code); if (this.s[list].length === n) return false; this.store(); return true; }
  private befriend(p: PublicPlayer): void { delete this.s.owed[p.code]; this.drop('incoming', p.code); this.drop('outgoing', p.code); if (!this.isFriend(p.code)) this.s.friends.push(open(p)); this.store(); this.push({ t: 'social' }); }
  private roomOpen(token: unknown): Saved['room'] { const r = this.s.room; return r && r.token === token && r.until > Date.now() ? r : null; }
  private answer(w: Wire, t: string, b: Body): unknown {
    if (t === 'hi') { if (b.v !== PROTOCOL) { this.note(w.code, 'version'); return no('version'); } this.greet(w, b); return { player: this.card, now: this.presence }; } if (!w.met) return no('auth'); const from = w.player, now = Date.now(), p = this.now, /** The line of this battle. It may still carry the name of the meeting point where it began. */ ours = !!p && (p.wire === w || p.foe.code === w.code);
    switch (t) {
      case 'relation': return this.relation(w.code);
      case 'peek': if (b.invite !== undefined && b.invite !== this.s.invite) return no('expired'); return null;
      case 'peekRoom': if (!this.roomOpen(b.token)) return no('expired'); return !p;
      case 'ask': {
        if (b.invite !== undefined && b.invite !== this.s.invite) return no('expired'); if (this.isFriend(w.code)) return 'friends'; if (b.invite !== undefined && this.s.friends.length >= MAX) return no('full');
        // Whoever made the link or showed the code wants this friend; the other one has just agreed.
        if (b.invite !== undefined || this.drop('outgoing', w.code)) { this.befriend(from); this.push({ t: 'notice', kind: 'accepted', from }); return 'friends'; }
        if (this.s.incoming.some((q) => q.code === w.code)) return no('already'); if (this.s.incoming.length >= MAX || this.s.friends.length >= MAX) return no('full'); this.s.incoming.push(from); this.store(); this.push({ t: 'social' }); this.push({ t: 'notice', kind: 'request', from }); return 'sent';
      }
      // Only somebody I asked can say yes.
      case 'accepted': if (this.drop('outgoing', w.code)) { this.befriend(from); this.push({ t: 'notice', kind: 'accepted', from }); } else if (!this.isFriend(w.code)) return no('expired'); return null;
      case 'over': delete this.s.owed[w.code]; this.drop('friends', w.code); this.drop('incoming', w.code); this.drop('outgoing', w.code); this.push({ t: 'social' }); return null;
      case 'challenge': if (!this.isFriend(w.code)) return no('notFriends'); if (p) return no('busy'); this.askedBy.set(w.code, now + ONLINE.challengeSec * 1000); this.push({ t: 'challenge', from }); return null;
      case 'unchallenge': if (this.askedBy.delete(w.code)) this.push({ t: 'challengeOff', code: w.code, why: 'cancelled' }); return null;
      case 'answer': { const c = this.asked; if (!c || c.to !== w.code || c.until < now) return no('expired'); if (!b.yes) { this.asked = null; this.push({ t: 'challengeOff', code: w.code, why: 'declined' }); return null; } const deck = deckOf(b.deck); if (p) return no('busy'); this.host('friend', w, c.deck, deck); return null; }
      case 'join': { const r = this.roomOpen(b.token), deck = deckOf(b.deck); if (!r) return no('expired'); if (p) return no('busy'); this.host('friend', w, r.deck, deck); return null; }
      case 'queue': { const deck = deckOf(b.deck); if (p || !this.lobby) return no('busy'); this.host('global', w, this.searchDeck, deck); return { host: this.s.code }; }
      case 'resume': return this.resumed(w, b);
      case 'play': { if (!p?.room || p.id !== b.match || !ours) return no('expired'); const why = p.room.play(p.foe.code, b.seq, b.card, b.x, b.y); return why ? no(why) : null; }
      case 'surrender': if (p?.room && p.id === b.match && ours) p.room.surrender(p.foe.code); return null;
      case 'leave': if (p?.room && p.id === b.match && ours) p.room.leave(p.foe.code); return null;
      default: return no('bad');
    }
  }
  /** News from another phone. Only the host of the battle we are in may say anything about it. */
  private news(w: Wire, m: Push | { t: 'presence'; now: Presence; player: PublicPlayer }): void {
    if (m.t === 'presence') { this.greet(w, m); return; }
    if (m.t === 'match') { this.join(w, m.start); return; } const p = this.now; if (!p || p.room) return;
    // Two phones that look for each other at the same moment end up with two lines. The one that carries the battle counts.
    if (p.wire !== w) { if (w.code !== p.foe.code) return; p.wire = w; }
    if (m.t === 'k' && Number.isSafeInteger(m.n)) { if (p.asleep) { p.asleep = false; p.quiet = 0; this.push({ t: 'foe', here: true, left: 0 }); } p.tick = m.n; p.fed = Date.now(); if (m.p) p.plays.push(...m.p); this.push(m); }
    else if (m.t === 'foe') { p.asleep = !m.here; if (m.here) { p.quiet = 0; this.push({ t: 'foe', here: true, left: 0 }); } else this.silent(p); }
    else if (m.t === 'heir') { if (p.kind === 'global' && isOrder(m.order)) p.orders[1 - p.start.side] = m.order; }
    else if (m.t === 'sync') this.follow(p, w, m.start);
    else if (m.t === 'end' && m.end?.id === p.id && m.end.result) this.finish(m.end.result, m.end.reason, m.end.absent);
  }

  // ---------------------------------------------------------------- battles
  private canJoin: { code: string; until: number } | null = null;
  private expect(code: string): void { this.canJoin = { code, until: Date.now() + 9000 }; }
  /** This phone runs the battle. */
  private host(kind: MatchKind, w: Wire, mine: CardId[], theirs: CardId[]): void {
    this.halt(); this.asked = null; this.askedBy.clear(); this.s.room = null; this.store(); const me: Player = { ...this.card, id: this.s.code }, foe: Player = { ...w.player, id: w.code }, first = crypto.getRandomValues(new Uint8Array(1))[0] & 1;
    const first0: { start?: MatchStart } = {}, send = (id: string, m: Push) => { if (this.now) this.deliver(id, m); else if (id !== this.s.code) w.tell(m); else if (m.t === 'match') first0.start = structuredClone(m.start); };
    const room: Room<Player> = new Room<Player>(kind, first ? [foe, me] : [me, foe], first ? [theirs, mine] : [mine, theirs], send, this.decided, Date.now());
    this.enter(this.battle({ id: room.id, kind, foe: w.player, wire: w, start: first0.start!, room, orders: [...room.orders] })); if (kind === 'global') w.tell({ t: 'heir', order: room.orders[room.sideOf(me.id)] }); this.run(room);
  }
  private battle(p: Pick<Playing, 'id' | 'kind' | 'foe' | 'wire' | 'start' | 'room' | 'orders'>): Playing { return { quiet: 0, asleep: false, unreachable: false, calling: false, took: false, held: false, clear: false, saved: 0, fed: Date.now() + 6000, plays: p.start.plays.slice(), tick: p.start.tick, ...p }; }
  /** What the room on this phone says, to this player's screen or over the line. */
  private deliver = (id: string, m: Push): void => { if (id !== this.s.code) this.now?.wire?.tell(m); else if (m.t !== 'match' && m.t !== 'end') this.push(structuredClone(m)); };
  private decided = (r: Room<Player>, result: MatchResult, reason: EndReason): void => { const side = r.sideOf(this.s.code), gone = r.absent; this.finish(flipResult(result, side), reason, gone === null ? undefined : gone === side ? 'me' : 'foe', true); };
  private run(room: Room<Player>): void {
    clearInterval(this.loop); let prev = Date.now(); this.loop = setInterval(() => {
      const now = Date.now(), since = prev, p = this.now; prev = now; if (!p || p.room !== room) return; if (now - since > NAP) { void this.checkIn(p, since); return; } if (this.hiddenAt || p.held) return;
      try { room.update(now); } catch (e) { console.error('match stopped:', e); if (!room.over) { room.over = true; this.finish(NONE, 'void', undefined, true); } }
    }, 33);
  }
  /** Builds the running battle again from what was written down. */
  private rebuild(id: string, kind: MatchKind, side: Side, foe: PublicPlayer, orders: Orders, plays: Play[], tick: number, arena: string): Room<Player> {
    const me: Player = { ...this.card, id: this.s.code }, other: Player = { ...foe, id: foe.code }, both = orders as [CardId[], CardId[]]; if (!both[0] || !both[1]) throw new Error('unknown deck');
    return new Room<Player>(kind, side ? [other, me] : [me, other], both, this.deliver, this.decided, Date.now(), { id, orders: both, plays, tick, arena });
  }

  // When a phone disappears. A friendly battle waits. A global one goes on: whoever is left runs it, with a bot in the empty seat.
  private silent(p: Playing): void { if (p.quiet) return; p.quiet = Date.now(); p.clear = false; this.push({ t: 'foe', here: false, left: p.kind === 'friend' ? ONLINE.friendWaitSec : ONLINE.botStepsInSec }); }
  /** The phone that ran the battle is gone, so this one runs it from here. */
  private carryOn(p: Playing): void {
    let room: Room<Player>; try { room = this.rebuild(p.id, p.kind, p.start.side, p.foe, p.orders, p.plays, p.tick, p.start.arena); } catch (e) { console.warn('cannot continue:', e); this.finish({ ...NONE, winner: 0 }, 'left'); return; }
    p.room = room; p.took = true; p.asleep = false; p.held = false; const now = Date.now(); this.show(p, room.resume(this.s.code, now)); room.presence(p.foe.code, false, now - ONLINE.botStepsInSec * 1000); this.run(room); this.keep(p);
  }
  private show(p: Playing, start: MatchStart): void { p.start = structuredClone({ ...start, me: this.card, foe: p.foe }); this.set('on', { me: this.me!, url: this.url, google: false, match: p.start, foeAway: false }); }
  /** The other phone runs the battle, and this is where it stands. */
  private follow(p: Playing, w: Wire, start: MatchStart): boolean {
    if (!start || start.id !== p.id || start.side !== p.start.side || !Array.isArray(start.plays) || !Number.isSafeInteger(start.tick) || !isOrder(start.order) || start.order.join() !== p.start.order.join()) return false;
    if (p.quiet) this.push({ t: 'foe', here: true, left: 0 }); if (p.room) { clearInterval(this.loop); p.room = null; } Object.assign(p, { wire: w, quiet: 0, asleep: false, unreachable: false, took: false, held: false, fed: Date.now() + 2000, plays: start.plays.slice(), tick: start.tick }); this.show(p, { ...start, arena: p.start.arena }); this.keep(p); return true;
  }
  /** The other phone asks for its battle. */
  private resumed(w: Wire, b: Body): Resumed {
    const p = this.now, now = Date.now(); if (!p || p.id !== b.match || (p.foe.code !== w.code && p.wire !== w)) { const e = this.ended; return e && e.id === b.match && (e.who === w.code || e.wire === w) ? { s: 'gone', end: e.end } : { s: 'gone' }; }
    // Both were away and both ask: one of them has to give way.
    if (p.room && p.held && b.room && this.s.code > p.foe.code) return { s: 'wait' };
    p.wire = w; p.asleep = false; p.unreachable = false; if (!p.room) { if (p.quiet) { p.quiet = 0; this.push({ t: 'foe', here: true, left: 0 }); } if (this.state !== 'on') this.show(p, { ...p.start, plays: p.plays, tick: p.tick }); return { s: 'wait' }; }
    p.quiet = 0; p.took = false; p.held = false; p.room.rebase(now); p.room.presence(p.foe.code, true, now); return { s: 'on', start: p.room.resume(p.foe.code, now) };
  }
  /** This phone ran the battle and was away for a moment. Before it goes on: has the other one taken over, or left? */
  private async checkIn(p: Playing, since: number, restarted = false): Promise<void> {
    if (p.held || !p.room) return; const room = p.room, away = Date.now() - since; p.held = true; let r = null as Resumed | null, w = null as Wire | null;
    for (const old of [true, false]) {
      w = null; try { w = old ? p.wire : await this.call(address(p.foe.code), 5000); if (!w) continue; r = await w.ask<Resumed>('resume', { match: p.id, room: true }, 2500); break; } catch (e) { if (!(e instanceof NetError)) throw e; }
      if (this.now !== p || p.room !== room || !p.held) return;
    }
    if (this.now !== p || p.room !== room || !p.held) return; p.held = false; const now = Date.now(); room.rebase(now);
    if (r?.s === 'on' && away > (ONLINE.botStepsInSec - 2) * 1000 && this.follow(p, w!, r.start)) return;
    if (r?.s === 'gone' && r.end?.id === p.id && r.end.result) { this.finish(r.end.result, r.end.reason, r.end.absent); return; }
    if (r?.s === 'gone' && p.kind === 'friend') { this.finish(NONE, 'void'); return; }
    if (r?.s === 'wait') { p.wire = w; p.quiet = 0; room.presence(p.foe.code, true, now); w?.tell(restarted ? { t: 'sync', start: room.resume(p.foe.code, now) } : { t: 'foe', here: true, left: 0 }); return; }
    p.quiet ||= now; room.presence(p.foe.code, false, now);
  }
  /** Writes the battle down, so closing the game does not lose it. */
  private keep(p: Playing): void { if (this.now !== p) return; p.saved = Date.now(); this.s.playing = { id: p.id, kind: p.kind, foe: open(p.foe), side: p.start.side, orders: p.orders, plays: p.room ? p.room.plays : p.plays, tick: p.room ? p.room.match.tick : p.tick, host: !!p.room, at: p.saved, arena: p.start.arena }; this.store(); }
  /** The game was closed in the middle of a battle: back into it, if it can still be going on. */
  private reopen(): void {
    const k = this.s.playing; if (!k || this.now) return; if (!arenaById(k.arena)) k.arena = arenaAt(Math.min(this.s.rating, k.foe.rating)).id; const now = Date.now(), old = now - k.at > ONLINE.friendWaitSec * 1000;
    if (old || !isOrder(k.orders?.[k.side])) { this.s.playing = null; if (old && k.kind === 'global') { this.s.losses++; const delta = elo(this.s.rating, k.foe.rating, 0); this.s.rating = Math.max(100, this.s.rating + delta); this.s.history = [{ name: k.foe.name, code: k.foe.code, kind: k.kind, outcome: 'lose' as const, share: 0.5, reason: 'left' as const, delta, at: now }, ...this.s.history].slice(0, 20); } this.store(); if (old && k.kind === 'global') { this.push({ t: 'me', me: this.me! }); this.push({ t: 'missed' }); } return; }
    let room: Room<Player> | null = null; if (k.host) try { room = this.rebuild(k.id, k.kind, k.side, k.foe, k.orders, k.plays, k.tick, k.arena); } catch (e) { console.warn('cannot continue:', e); this.s.playing = null; this.store(); return; }
    const start: MatchStart = { id: k.id, kind: k.kind, side: k.side, order: k.orders[k.side]!, me: this.card, foe: k.foe, tick: k.tick, plays: k.plays.slice(), startIn: 0, seq: 0, arena: k.arena }, p = this.battle({ id: k.id, kind: k.kind, foe: k.foe, wire: null, start, room, orders: k.orders });
    this.enter(p); queueMicrotask(() => { if (this.now !== p) return; if (room) { this.run(room); void this.checkIn(p, k.at, true); } else this.silent(p); });
  }
  /** The other phone runs it. Only somebody this phone has just asked for a battle can start one. */
  private join(w: Wire, start: MatchStart): void {
    const ok = this.canJoin; if (this.now || !ok || ok.code !== w.code || ok.until < Date.now() || !start || typeof start.id !== 'string' || (start.side !== 0 && start.side !== 1) || !Array.isArray(start.plays) || start.plays.length || !Array.isArray(start.order) || !start.order.every((c) => typeof c === 'string' && Object.hasOwn(CARDS, c)) || !arenaById(start.arena)) return;
    const foe = clean(w.code.startsWith('paintclash') ? cleanCode((start.foe as PublicPlayer | undefined)?.code).slice(0, 8) : w.code, start.foe); this.canJoin = null; this.halt(); this.asked = null; this.askedBy.clear();
    const orders: Orders = [null, null]; orders[start.side] = start.order; this.enter(this.battle({ id: start.id, kind: start.kind === 'global' ? 'global' : 'friend', foe, wire: w, start: { ...start, me: this.card, foe }, room: null, orders }));
  }
  private enter(p: Playing): void { this.now = p; this.tellAll(); queueMicrotask(() => { if (this.now === p) this.push({ t: 'match', start: p.start }); }); }
  /** Both phones keep their own score. result is seen from this player's side. */
  private finish(result: MatchResult, reason: EndReason, absent?: 'me' | 'foe', tell = false): void {
    const p = this.now; if (!p) return; clearInterval(this.loop); if (p.room) p.room.over = true;
    this.ended = { id: p.id, who: p.foe.code, wire: p.wire, end: { id: p.id, result: flipResult(result, 1), reason, delta: 0, rating: 0, ...(absent ? { absent: absent === 'me' ? 'foe' as const : 'me' as const } : {}) } }; if (tell) p.wire?.tell({ t: 'end', end: this.ended.end }); this.now = null; this.s.playing = null; const score = result.winner === null ? 0.5 : result.winner === 0 ? 1 : 0, raw = p.kind === 'global' && reason !== 'void' ? elo(this.s.rating, p.foe.rating, score) : 0;
    // Nobody loses points to the bot that stands in for somebody who left, and nobody gains any by leaving.
    if (p.kind === 'global' && reason !== 'void') this.s.run = score ? 0 : (this.s.run ?? 0) + 1; const run = this.s.run ?? 0, lost = p.kind === 'global' && !score && reason !== 'void' && run >= SOFT.after;
    const delta = absent === 'foe' ? Math.max(0, raw) : absent === 'me' ? Math.min(0, raw) : soften(raw, run);
    if (reason !== 'void') { this.s.rating = Math.max(100, this.s.rating + delta); if (score === 1) this.s.wins++; else if (score) this.s.draws++; else this.s.losses++; this.s.history = [{ name: p.foe.name, code: p.foe.code, kind: p.kind, outcome: score === 1 ? 'win' as const : score ? 'draw' as const : 'lose' as const, share: result.share, reason, delta, at: Date.now() }, ...this.s.history].slice(0, 20); }
    this.store(); this.push({ t: 'end', end: { id: p.id, result, reason, delta, rating: this.s.rating, ...(absent ? { absent } : {}), ...(lost ? { run } : {}) } }); this.push({ t: 'me', me: this.me! }); this.tellAll();
    const st = this.meetingStation; this.meetingStation = null; if (st) setTimeout(() => st.close(), 4000);
    if (this.state !== 'on') { if (this.station) this.set('on', { me: this.me!, url: this.url, google: false, match: null, foeAway: false }); else this.connect(); }
  }
  private meetingStation: Station | null = null; private paid = 0;

  /** Twice a second: signs of life, silence, old invitations, friends who may have come online. */
  private tick(): void {
    this.beats++; const now = Date.now(), slept = now - this.last > 4000; this.last = now; if (slept) for (const w of this.wires) w.heard = now; const p = this.now;
    for (const w of [...this.wires]) { if (this.beats % (p?.wire === w ? 2 : 8) === 0) w.tell({ t: 'beat' }); if (now - w.heard > (p?.wire === w ? 6000 : 16000)) w.close(); }
    if (p) {
      if (slept && p.quiet && !p.room) p.quiet = now; if (now - p.saved > 2000) this.keep(p);
      const silent = !p.wire || now - p.wire.heard > 3000;
      if (p.room) {
        if (p.held || p.took) { /* the other phone will ask */ } else if (silent && !p.quiet) { p.quiet = now; p.room.presence(p.foe.code, false, now); }
        else if (!silent && p.quiet) { if (now - p.quiet > (ONLINE.botStepsInSec - 2) * 1000) void this.checkIn(p, p.quiet); else { p.quiet = 0; p.room.presence(p.foe.code, true, now); } }
      } else {
        if (silent) this.silent(p); else if (p.quiet && !p.asleep) { p.quiet = 0; this.push({ t: 'foe', here: true, left: 0 }); }
        // The line lives but the battle does not move: ask again instead of waiting forever.
        if (slept) p.fed = now; if (!p.quiet && !p.calling && now - p.fed > 5000) { p.fed = now; p.wire = null; }
        const sec = p.quiet ? (now - p.quiet) / 1000 : 0;
        if (p.kind === 'friend') { if (sec > ONLINE.friendWaitSec) this.finish(NONE, 'void'); }
        else if ((sec > ONLINE.botStepsInSec && (p.asleep || p.unreachable || p.clear)) || sec > ONLINE.leaveSec) this.carryOn(p);
        if (this.now === p && !p.room && !p.wire && !p.calling) void this.comeBack(p);
      }
    }
    if (this.asked && this.asked.until < now) { const a = this.asked; this.asked = null; this.push({ t: 'challengeOff', code: a.to, why: 'expired' }); this.wire(a.to)?.ask('unchallenge').catch(() => {}); }
    for (const [c, until] of this.askedBy) if (until < now) { this.askedBy.delete(c); this.push({ t: 'challengeOff', code: c, why: 'expired' }); }
    if (!p && !this.hiddenAt && this.state === 'on' && now - this.polled > 45000) { this.polled = now; for (const q of [...this.s.friends, ...this.s.outgoing]) if (!this.s.owed[q.code]) void this.sync(q.code); }
    if (!p && !this.hiddenAt && this.state === 'on' && now - this.paid > 8000) { this.paid = now; for (const c of Object.keys(this.s.owed)) void this.settle(c); }
  }
  /** The guest's line broke: call the host again until the battle goes on or time is up. */
  private async comeBack(p: Playing): Promise<void> {
    p.calling = true; const still = () => this.now === p && !p.room;
    try {
      if (!this.station) { this.connect(); throw new NetError('net'); } const w = await this.call(address(p.foe.code), 5000), r = await w.ask<Resumed>('resume', { match: p.id }, 3000); if (!still()) return; p.unreachable = false;
      if (r?.s === 'on' && this.follow(p, w, r.start)) return; p.wire = w; if (r?.s === 'wait') return;
      if (r?.s === 'gone' && r.end?.id === p.id && r.end.result) this.finish(r.end.result, r.end.reason, r.end.absent); else if (p.kind === 'friend') this.finish(NONE, 'void'); else this.carryOn(p);
    } catch (e) {
      if (!(e instanceof NetError)) throw e; p.unreachable = e.code === 'offline';
      // Nobody answers. If the address book does, our own connection works.
      if (!p.unreachable && this.station) p.clear = await this.station.again().catch(() => false); if (!this.station && still()) this.set('off'); await new Promise((r) => setTimeout(r, 1000));
    } finally { p.calling = false; }
  }
  /** Delivers an accepted invitation as soon as the sender's game is open. */
  private async settle(code: string): Promise<'friends' | 'later'> {
    const invite = this.s.owed[code]; if (!invite) return 'friends';
    try { const w = await this.reach(code); await w.ask('ask', { invite }); if (!this.s.owed[code]) return 'friends'; this.befriend(w.player); this.push({ t: 'notice', kind: 'accepted', from: w.player }); return 'friends'; }
    catch (e) { if (!(e instanceof NetError)) throw e; if (e.code === 'expired' || e.code === 'full') { delete this.s.owed[code]; this.drop('outgoing', code); this.push({ t: 'social' }); throw e; } return 'later'; }
  }
  /** Says hello to a friend, and settles requests that were answered while this phone was away. */
  private async sync(code: string): Promise<void> {
    try { const w = await this.reach(code), theirs = await w.ask<Relation>('relation'), mine = this.relation(code); if (mine === 'friends' && theirs === 'none') this.drop('friends', code); else if (mine === 'friends' && theirs === 'sent') await w.ask('accepted'); else if (mine === 'sent' && theirs === 'friends') this.befriend(w.player); else if (mine === 'sent' && theirs === 'none') this.drop('outgoing', code); this.push({ t: 'social' }); }
    catch (e) { if (!(e instanceof NetError)) throw e; }
  }

  // ---------------------------------------------------------------- finding somebody
  /**
   * A few well-known addresses serve as meeting points. Whoever gets one waits there; whoever finds it taken calls it. No list of
   * players exists anywhere.
   */
  private async seek(deck: CardId[], n: number): Promise<void> {
    for (let slot = 0; slot < SLOTS && n === this.search; slot++) {
      try { const st = await this.transport(lobby(slot), secret(16)); if (n !== this.search) { st.close(); return; } this.searchDeck = deck; this.lobby = st; st.onConn = (c) => this.adopt(c); return; }
      catch (e) { if (!(e instanceof NetError) || e.code !== 'busy') throw e; }
      let w: Wire | null = null;
      try { if (n !== this.search) return; w = await this.call(lobby(slot), 5000); if (n !== this.search) { w.close(); return; } this.expect(w.code); await w.ask('queue', { deck }); await new Promise((r) => setTimeout(r, 400)); if (this.now) return; w.close(); }
      catch (e) { w?.close(); if (!(e instanceof NetError)) throw e; }
    }
  }
  /** Leaves the meeting point. A battle that began there keeps its lines until it is over. */
  private halt(): void { this.search++; const l = this.lobby; this.lobby = null; if (!l) return; if ([...this.wires].some((w) => w.alive)) { this.meetingStation?.close(); this.meetingStation = l; l.release(); if (!this.now) setTimeout(() => { if (this.meetingStation === l && !this.now) { this.meetingStation = null; l.close(); } }, 3000); } else l.close(); }

  // ---------------------------------------------------------------- what the screens ask
  async ask<T = null>(t: string, body: object = {}): Promise<T> { try { return (await this.request(t, body as Body)) as T; } catch (e) { throw e instanceof Refuse ? new NetError(e.code) : e; } }
  private async request(t: string, m: Body): Promise<unknown> {
    const s = this.s, now = Date.now(), p = this.now, code = cleanCode(m.code), free = () => { if (this.now) no('busy'); }, tell = (type: string) => { this.reach(code).then((w) => w.ask(type)).catch(() => { /* settled at the next hello */ }); };
    const target = (): string => { const c = m.invite ? cleanCode(String(m.invite).slice(0, 8)) : code; if (c.length !== 8) return no(m.invite ? 'expired' : 'unknownCode'); if (!this.lookups.take(now)) return no('slow'); return c; };
    switch (t) {
      case 'me': return this.me; case 'history': return s.history; case 'newInvite': s.invite = s.code + secret(22); this.store(); return this.me;
      // The bot that steps in when nobody else is there counts for the trophies too, a little less than a person.
      case 'botresult': { const w = m.won, run = (s.run = w === false ? (s.run ?? 0) + 1 : 0), by = w === true ? BOT_TROPHIES.win : w === false ? soften(BOT_TROPHIES.loss, run) : BOT_TROPHIES.draw, was = s.rating; s.rating = Math.max(100, was + by); if (w === true) s.wins++; else if (w === false) s.losses++; else s.draws++; this.store(); this.push({ t: 'me', me: this.me! }); this.tellAll(); return { delta: s.rating - was, rating: s.rating, ...(run >= SOFT.after ? { run } : {}) }; }
      case 'rename': s.name = cleanName(m.name); this.store(); this.tellAll(); return this.me;
      case 'social': return { friends: s.friends.map((f): Friend => { const w = this.wire(f.code); return { ...f, presence: w ? w.presence : 'offline', trouble: w ? undefined : this.trouble.get(f.code) }; }), incoming: s.incoming.slice(), outgoing: s.outgoing.map((q) => (s.owed[q.code] ? { ...q, sure: true } : { ...q })) } satisfies Social;
      // What an invitation says by itself, without calling anybody.
      case 'known': { const c = cleanCode(String(m.invite).slice(0, 8)); if (c.length !== 8) return no('expired'); return { player: this.wire(c)?.player ?? s.friends.find((f) => f.code === c) ?? clean(c, { name: m.name }), relation: this.relation(c) }; }
      // The invitation is the sender's yes, this is ours. If their game is closed, the friendship starts when it opens.
      case 'befriend': {
        const c = target(); if (c === s.code) return no('self'); const who = this.wire(c)?.player ?? clean(c, { name: m.name }); if (this.isFriend(c)) return { state: 'friends', player: who }; if (s.friends.length + Object.keys(s.owed).length >= MAX) return no('full');
        s.owed[c] = String(m.invite); if (!s.outgoing.some((q) => q.code === c)) s.outgoing.push(who); this.store(); this.push({ t: 'social' }); this.paid = now;
        const state = await Promise.race([this.settle(c), new Promise<'later'>((r) => setTimeout(() => r('later'), 14000))]); return { state, player: s.friends.find((f) => f.code === c) ?? who, why: this.trouble.get(c) };
      }
      case 'peek': { const c = target(); if (c === s.code) return { player: this.card, relation: 'me' }; const w = await this.reach(c); await w.ask('peek', { invite: m.invite }); return { player: w.player, relation: this.relation(c) }; }
      case 'ask': {
        const c = target(); if (c === s.code) return no('self'); if (this.isFriend(c) || this.relation(c) === 'sent') return no('already'); if (s.friends.length >= MAX) return no('full'); const w = await this.reach(c); if (this.relation(c) === 'received') { await w.ask('accepted'); this.befriend(w.player); return { state: 'friends', player: w.player }; }
        const r = await w.ask<string>('ask', { invite: m.invite }); if (r === 'friends') this.befriend(w.player); else { s.outgoing.push(open(w.player)); this.store(); this.push({ t: 'social' }); } return { state: r === 'friends' ? 'friends' : 'sent', player: w.player };
      }
      case 'accept': { const q = s.incoming.find((x) => x.code === code); if (!q) return no('expired'); this.befriend(q); tell('accepted'); return null; }
      case 'decline': this.drop('incoming', code); tell('over'); return null; case 'withdraw': delete s.owed[code]; this.drop('outgoing', code); tell('over'); return null; case 'unfriend': this.drop('friends', code); tell('over'); return null;
      case 'queue': { free(); const deck = deckOf(m.deck); this.halt(); const n = this.search; this.meeting = this.seek(deck, n).catch((e) => { if (!(e instanceof NetError)) console.error(e); }); return { online: 0, searching: 1 }; }
      // Somebody may have been found in this very moment.
      case 'unqueue': { if (this.lobby || this.now) { if (!this.now) this.halt(); return null; } const busy = this.meeting; await Promise.race([busy, new Promise((r) => setTimeout(r, 3500))]); if (!this.now) this.halt(); return null; }
      case 'challenge': { free(); const deck = deckOf(m.deck); if (!this.isFriend(code)) return no('notFriends'); const w = await this.reach(code); this.asked = { to: code, deck, until: now + ONLINE.challengeSec * 1000 }; try { await w.ask('challenge'); } catch (e) { this.asked = null; throw e; } return null; }
      case 'unchallenge': { const a = this.asked; this.asked = null; if (a) this.wire(a.to)?.ask('unchallenge').catch(() => {}); return null; }
      case 'answer': { const until = this.askedBy.get(code); this.askedBy.delete(code); if (!until || until < now) return no('expired'); if (m.yes) free(); const w = await this.reach(code); if (m.yes) this.expect(code); return w.ask('answer', { yes: !!m.yes, deck: m.deck }); }
      case 'invite': { free(); const token = s.code + secret(22); s.room = { token, deck: deckOf(m.deck), until: now + ONLINE.roomMinutes * 60000 }; this.store(); return { token, minutes: ONLINE.roomMinutes }; }
      case 'uninvite': s.room = null; this.store(); return null;
      case 'peekInvite': { const c = cleanCode(String(m.token).slice(0, 8)); if (c.length !== 8) return no('expired'); if (c === s.code) return { player: this.card, relation: 'me', ready: false }; const w = await this.reach(c), ready = await w.ask<boolean>('peekRoom', { token: m.token }); return { player: w.player, relation: this.relation(c), ready }; }
      case 'join': { free(); const c = cleanCode(String(m.token).slice(0, 8)), w = await this.reach(c); this.expect(c); return w.ask('join', { token: m.token, deck: deckOf(m.deck) }); }
      case 'play': { if (!p || p.id !== m.match) return no('expired'); if (p.room) { const why = p.room.play(s.code, m.seq, m.card, m.x, m.y); return why ? no(why) : null; } if (!p.wire) throw new NetError('net'); return p.wire.ask('play', m); }
      // The other phone may be the one that is missing, so leaving never depends on its answer.
      case 'surrender': case 'leave': {
        if (!p || p.id !== m.match) return null; if (p.room) { if (t === 'leave') p.room.leave(s.code); else p.room.surrender(s.code); return null; }
        if (p.wire && !p.quiet) { try { await p.wire.ask(t, { match: p.id }, 1500); return null; } catch (e) { if (!(e instanceof NetError)) throw e; } } if (this.now !== p) return null;
        if (t === 'leave' && p.kind === 'friend' && p.quiet) this.finish(NONE, 'void', undefined, true); else this.finish({ ...NONE, winner: 1 }, 'surrender', undefined, true); return null;
      }
      case 'resync': { if (!p) return { match: null }; if (p.room) return { match: structuredClone(p.room.resume(s.code, now)) }; if (!p.wire) throw new NetError('net'); const r = await p.wire.ask<Resumed>('resume', { match: p.id }); if (r?.s !== 'on' || this.now !== p || p.room) return { match: null }; p.plays = r.start.plays.slice(); p.tick = r.start.tick; return { match: { ...r.start, me: this.card, foe: p.foe } }; }
      default: return no('bad');
    }
  }
}
