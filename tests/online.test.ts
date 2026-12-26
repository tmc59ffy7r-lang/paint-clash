import { mkdtempSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { createApp, type App } from '../server/app';
import { Store, type PlayerRow } from '../server/db';
import { Room } from '../src/net/room';
import { CARDS, DECKS, type CardId } from '../src/data';
import { fingerprint, PROTOCOL, type MatchEnd, type MatchStart, type Push } from '../src/net/protocol';
import { OnlineSession } from '../src/net/session';
import { Bot } from '../src/sim/bot';

const deck = DECKS.starter as CardId[];
const row = (id: string): PlayerRow => ({ id, code: id, name: id, rating: 1000, wins: 0, losses: 0, draws: 0, invite: id });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (f: () => unknown, ms = 8000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error('timed out: ' + f); await wait(15); } };

/** A room with a hand-made clock, and two phones that only know what the server sends them. */
function table(seed = 1, kind: 'global' | 'friend' = 'global') {
  let now = 1000; const inbox: Record<string, Push[]> = { a: [], b: [] }; let end: { winner: number | null; reason: string } | null = null;
  const start: Record<string, MatchStart> = {}, offline = new Set<string>();
  const room = new Room(kind, [row('a'), row('b')], [deck, DECKS.bot[seed % DECKS.bot.length] as CardId[]], (id, m) => { if (m.t === 'match') start[id] = m.start; else if (!offline.has(id)) inbox[id].push(m); }, (_r, r, reason) => (end = { winner: r.winner, reason }), now);
  const phones = { a: new OnlineSession(start.a), b: new OnlineSession(start.b) };
  const read = (id: 'a' | 'b') => { for (const m of inbox[id].splice(0)) if (m.t === 'k') phones[id].feed(m.n, m.p, m.h); };
  return { room, phones, start, offline, inbox, read, get now() { return now; }, get end() { return end; }, tick(ms = 33) { now += ms; room.update(now); } };
}
describe('one online match', () => {
  it('server and both phones agree from start to finish, with plays from both sides', () => {
    for (const seed of [1, 2, 3]) {
      const g = table(seed), bots = [new Bot(g.room.match, 0, 'hard', seed), new Bot(g.room.match, 1, 'hard', seed + 9)], seq = [0, 0]; let plays = 0;
      // The bots only pick the moves here; every move goes through the same check as a player's message.
      const real = g.room.match.play.bind(g.room.match); let through = false;
      g.room.match.play = (s, i, x, y) => { if (through) return real(s, i, x, y); through = true; const why = g.room.play(s ? 'b' : 'a', ++seq[s], g.room.match.players[s].hand[i], x, y); through = false; if (!why) plays++; return !why; };
      while (!g.end) { g.tick(); if (g.room.match.tick) for (const b of bots) b.update(); for (const id of ['a', 'b'] as const) { g.read(id); g.phones[id].advance(0.033, () => {}); expect(g.phones[id].broken).toBe(false); } }
      for (const id of ['a', 'b'] as const) { for (let k = 0; k < 40; k++) g.phones[id].advance(0.033, () => {}); }
      expect(plays).toBeGreaterThan(20); expect(g.phones.a.checked).toBeGreaterThan(20); expect(g.phones.b.checked).toBe(g.phones.a.checked); expect(g.phones.a.seat.tick).toBe(g.room.match.tick);
      // Each player sees themselves at the bottom, as side 0.
      expect(g.phones.a.seat.share(0)).toBeCloseTo(1 - g.phones.b.seat.share(0), 9); expect(fingerprint(g.phones.a.seat)).toBe(fingerprint(g.room.match));
      expect(g.phones.b.seat.units.map((u) => [u.side, +(18 - u.x).toFixed(6), +(28 - u.y).toFixed(6)])).toEqual(g.room.match.units.map((u) => [1 - u.side, +u.x.toFixed(6), +u.y.toFixed(6)]));
    }
  });
  const started = () => { const g = table(); while (g.room.match.tick < 30) g.tick(); return g; };
  it('refuses cheating and ignores repeated messages', () => {
    const g = started(), m = g.room.match, p = m.players[0], cheap = p.hand.find((c) => CARDS[c].cost <= p.energy && CARDS[c].kind === 'unit')!, notHeld = deck.find((c) => !p.hand.includes(c))!;
    expect(g.room.play('a', 1, notHeld, 9, 20)).toBe('rejected'); expect(g.room.play('a', 2, cheap, 9, 4)).toBe('rejected'); // not in hand, enemy ground
    for (const bad of [[NaN, 5], ['9', 5], [9, Infinity], [9, null]]) expect(g.room.play('a', 3, cheap, bad[0], bad[1])).toBe('bad'); expect(g.room.play('a', 3, '__proto__', 9, 20)).toBe('bad'); expect(g.room.play('a', 1.5, cheap, 9, 20)).toBe('bad');
    const e = p.energy; expect(g.room.play('a', 4, cheap, 9, 20)).toBe(null); expect(m.units.length).toBeGreaterThan(0); expect(p.energy).toBeCloseTo(e - CARDS[cheap].cost, 9);
    const n = m.units.length, used = p.energy; expect(g.room.play('a', 4, p.hand[0], 9, 20)).toBe(null); expect(g.room.play('a', 2, p.hand[1], 9, 20)).toBe(null); expect(m.units.length).toBe(n); expect(p.energy).toBe(used); // same or older number: nothing happens
    p.energy = 0.5; expect(g.room.play('a', 5, p.hand[0], 9, 20)).toBe('rejected'); expect(m.units.length).toBe(n);
  });
  it('never tells a player what the other one holds', () => { const g = started(), text = JSON.stringify(g.start.a), other = g.room.match.players[1]; expect(g.start.a.order).toEqual([...g.room.match.players[0].hand, ...g.room.match.players[0].queue]); expect(text).not.toContain(JSON.stringify(other.hand).slice(1, -1)); expect(g.phones.a.seat.players[1].hand).toEqual([]); });
  it('a player who drops out and returns continues in the same match', () => {
    const g = started(); g.read('a'); g.offline.add('a'); g.room.presence('a', false, g.now); const c = g.room.match.players[1].hand.find((q) => CARDS[q].cost <= 5)!; expect(g.room.play('b', 1, c, 9, 8)).toBe(null);
    for (let k = 0; k < 150; k++) g.tick(); expect(g.end).toBe(null); g.offline.delete('a'); g.inbox.a.length = 0; g.room.presence('a', true, g.now);
    const mine = g.room.match.players[0].hand.find((q) => CARDS[q].cost <= 5 && CARDS[q].kind === 'unit')!; expect(g.room.play('a', 7, mine, 9, 20)).toBe(null); // played in the very same tick as the return
    const s = g.room.resume('a', g.now); g.inbox.a.length = 0; g.phones.a.restart(s); expect(g.phones.a.jumped).toBe(true);
    // The unit may well fall in the fight, so what counts is that the phone saw it and ends up with exactly the server's match.
    let seen = false; for (let k = 0; k < 120; k++) { g.tick(); g.read('a'); g.phones.a.advance(0.033, () => {}); seen ||= g.phones.a.seat.units.some((u) => u.side === 0 && u.card === mine); }
    for (let k = 0; k < 40; k++) g.phones.a.advance(0.033, () => {}); expect(g.phones.a.broken).toBe(false); expect(g.phones.a.checked).toBeGreaterThan(2); expect(seen).toBe(true);
    expect(g.phones.a.seat.tick).toBeGreaterThan(g.room.match.tick - 10); while (g.phones.a.seat.tick < g.room.match.tick && !g.end) { g.tick(1); g.read('a'); g.phones.a.advance(0.033, () => {}); } expect(fingerprint(g.phones.a.seat)).toBe(fingerprint(g.room.match));
  });
  it('global: a bot takes the empty seat, the match reaches its end, and both phones could follow it', () => {
    const g = started(); g.room.presence('b', false, g.now); for (let k = 0; k < 150; k++) g.tick(); expect(g.room.absent).toBe(null); // a short drop changes nothing
    g.room.presence('b', true, g.now); g.tick(); g.room.presence('b', false, g.now); const n = g.room.plays.length;
    for (let k = 0; k < 9000 && !g.end; k++) { g.tick(); for (const id of ['a', 'b'] as const) { g.read(id); g.phones[id].advance(0.033, () => {}); } }
    expect(['time', 'takeover']).toContain(g.end!.reason); expect(g.room.absent).toBe(1); expect(g.room.plays.filter((p) => p.s === 1).length).toBeGreaterThan(n + 8); for (const id of ['a', 'b'] as const) { expect(g.phones[id].broken).toBe(false); expect(g.phones[id].checked).toBeGreaterThan(20); }
  });
  it('global: the player who comes back gets the seat back from the bot', () => {
    const g = started(); g.room.presence('b', false, g.now); for (let k = 0; k < 900; k++) g.tick(); expect(g.room.absent).toBe(1); g.room.presence('b', true, g.now); expect(g.room.absent).toBe(null); const n = g.room.plays.length; for (let k = 0; k < 300; k++) g.tick(); expect(g.room.plays.length).toBe(n);
    const m = g.room.match, c = m.players[1].hand.find((q) => CARDS[q].kind === 'unit' && CARDS[q].cost <= m.players[1].energy)!; expect(g.room.play('b', 50, c, 9, 8)).toBe(null);
  });
  it('friends: stands still while somebody is missing, and goes on afterwards', () => {
    const g = table(1, 'friend'); while (g.room.match.tick < 30) g.tick(); g.room.presence('b', false, g.now); const t = g.room.match.tick; for (let k = 0; k < 2000; k++) g.tick(); expect(g.room.match.tick).toBe(t); expect(g.end).toBe(null);
    g.room.presence('b', true, g.now); for (let k = 0; k < 150; k++) g.tick(); expect(g.room.match.tick).toBeGreaterThan(t + 60); expect(g.room.match.tick).toBeLessThan(t + 150);
  });
  it('friends: leaving a paused battle calls it off, leaving a running one is a surrender, waiting has an end', () => {
    const mk = () => { const g = table(1, 'friend'); while (g.room.match.tick < 30) g.tick(); return g; }; let g = mk(); g.room.presence('b', false, g.now); g.room.leave('a'); expect(g.end).toEqual({ winner: null, reason: 'void' });
    g = mk(); g.room.leave('a'); expect(g.end).toEqual({ winner: 1, reason: 'surrender' }); g = mk(); g.room.presence('b', false, g.now); for (let k = 0; k < 6200 && !g.end; k++) g.tick(); expect(g.end).toEqual({ winner: null, reason: 'void' });
  });
  it('if both leave a global match it does not count', () => { const q = started(); q.room.presence('a', false, q.now); q.room.presence('b', false, q.now); for (let k = 0; k < 1300 && !q.end; k++) q.tick(); expect(q.end).toEqual({ winner: null, reason: 'void' }); });
  it('notices when a phone drifted away', () => { const g = started(); g.phones.a.feed(60, undefined, 12345); for (let k = 0; k < 90; k++) g.phones.a.advance(0.033, () => {}); expect(g.phones.a.broken).toBe(true); });
});

describe('accounts and friends in the database', () => {
  it('survives a restart, stores no secrets, and needs consent for friendship', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'pc-')), 'g.db'); let s = new Store(file); const a = s.create(), b = s.create(), c = s.create();
    expect(a.player.code).toMatch(/^[2-9A-HJ-NP-Z]{8}$/); expect(s.ask(a.player.id, b.player.id)).toBe('sent'); expect(s.areFriends(a.player.id, b.player.id)).toBe(false); expect(s.ask(a.player.id, b.player.id)).toBe('already'); expect(s.ask(a.player.id, a.player.id)).toBe('self');
    expect(s.accept(a.player.id, b.player.id)).toBe(false); // the sender cannot accept their own request
    expect(s.accept(b.player.id, a.player.id)).toBe(true); expect(s.friends(a.player.id).map((p) => p.code)).toEqual([b.player.code]); expect(s.friends(b.player.id).map((p) => p.code)).toEqual([a.player.code]);
    s.ask(c.player.id, a.player.id); expect(s.ask(a.player.id, c.player.id)).toBe('friends'); expect(s.unfriend(a.player.id, c.player.id)).toBe(true); const key = s.newKey(a.player.id); s.close();
    s = new Store(file); expect(s.byToken(a.token)?.code).toBe(a.player.code); expect(s.login(key.toLowerCase())?.player.code).toBe(a.player.code); const key2 = s.newKey(a.player.id); expect(s.login(key)).toBe(null); expect(s.login(key2)).not.toBe(null); expect(s.byToken('nope')).toBeUndefined(); s.close();
  });
});

describe('real connections', () => {
  let app: App, url = '';
  beforeAll(async () => { app = createApp({ file: ':memory:', root: join(import.meta.dirname, '..', 'web'), publicUrl: '', origins: [], trustProxy: false }); await new Promise<void>((r) => app.http.listen(0, '127.0.0.1', r)); url = `127.0.0.1:${(app.http.address() as AddressInfo).port}`; });
  afterAll(() => app.stop());
  class Phone {
    ws!: WebSocket; n = 0; got: Push[] = []; waits = new Map<number, (v: any) => void>(); token = ''; me: any; closed = 0; hello: any;
    async open(extra: object = {}) { this.ws = new WebSocket(`ws://${url}/ws`); this.ws.on('close', (c) => (this.closed = c)); this.ws.on('message', (d) => { const m = JSON.parse(String(d)); if ('i' in m) this.waits.get(m.i)?.(m); else this.got.push(m); }); await new Promise((r, j) => { this.ws.on('open', r); this.ws.on('error', j); }); this.hello = await this.ask('hello', { v: PROTOCOL, token: this.token || undefined, ...extra }); this.token = this.hello.token ?? this.token; this.me = this.hello.me; return this; }
    ask(t: string, body: object = {}): Promise<any> { const i = ++this.n; return new Promise((r, j) => { this.waits.set(i, (m) => (m.err ? j(new Error(m.err)) : r(m.ok))); this.ws.send(JSON.stringify({ i, t, ...body })); }); }
    last<T extends Push['t']>(t: T) { return this.got.filter((m) => m.t === t).at(-1) as Extract<Push, { t: T }> | undefined; }
  }
  const pair = async () => { const a = await new Phone().open(), b = await new Phone().open(); await a.ask('ask', { code: b.me.code }); await b.ask('accept', { code: a.me.code }); return [a, b]; };

  it('friend codes, invitations, requests, presence and removal', async () => {
    const a = await new Phone().open(), b = await new Phone().open(); expect(a.me.code).not.toBe(b.me.code); await expect(a.ask('ask', { code: 'ZZZZZZZZ' })).rejects.toThrow('unknownCode'); await expect(a.ask('ask', { code: a.me.code })).rejects.toThrow('self');
    const peek = await b.ask('peek', { invite: a.me.invite }); expect(peek).toEqual({ player: { code: a.me.code, name: a.me.name, rating: 1000 }, relation: 'none' }); expect((await b.ask('social')).friends).toEqual([]); // opening a link befriends nobody
    await b.ask('ask', { invite: a.me.invite }); await until(() => a.last('notice')); expect((await a.ask('social')).incoming[0].code).toBe(b.me.code); await expect(b.ask('accept', { code: a.me.code })).rejects.toThrow('expired');
    await a.ask('accept', { code: b.me.code }); expect((await a.ask('social')).friends[0]).toMatchObject({ code: b.me.code, presence: 'online' }); expect((await b.ask('social')).friends[0].code).toBe(a.me.code);
    const old = a.me.invite; await a.ask('newInvite'); await expect(b.ask('peek', { invite: old })).rejects.toThrow('expired'); await expect(a.ask('rename', { name: ' x ' })).rejects.toThrow('name'); expect((await a.ask('rename', { name: '  Dana\u202e  B ' })).name).toBe('Dana B');
    b.ws.close(); await wait(80); expect((await a.ask('social')).friends[0].presence).toBe('offline'); await a.ask('unfriend', { code: b.me.code }); expect((await a.ask('social')).friends).toEqual([]);
  });
  it('global search joins two waiting players, a dropped one returns, and a surrender is rated once', async () => {
    const a = await new Phone().open(), b = await new Phone().open(); await expect(a.ask('queue', { deck: deck.slice(1) })).rejects.toThrow('deck'); await a.ask('queue', { deck }); await wait(60); expect(a.last('match')).toBeUndefined(); await b.ask('queue', { deck });
    await until(() => a.last('match') && b.last('match')); const s = a.last('match')!.start; expect(s.foe.code).toBe(b.me.code); expect(b.last('match')!.start.side).toBe(1 - s.side); await expect(a.ask('queue', { deck })).rejects.toThrow('busy');
    await until(() => (a.last('k')?.n ?? 0) > 20); b.ws.terminate(); await until(() => a.last('foe')?.here === false); await b.open(); expect(b.hello.match.id).toBe(s.id); await until(() => a.last('foe')?.here === true);
    await b.ask('surrender', { match: s.id }); await until(() => a.last('end') && b.last('end')); const e = a.last('end')!.end as MatchEnd; expect(e).toMatchObject({ reason: 'surrender', delta: 16, rating: 1016 }); expect(e.result.winner).toBe(0); expect(b.last('end')!.end).toMatchObject({ delta: -16, rating: 984 }); expect(b.last('end')!.end.result.winner).toBe(1);
    await b.ask('surrender', { match: s.id }); expect(await b.ask('me')).toMatchObject({ losses: 1, rating: 984 }); expect(await a.ask('history')).toMatchObject([{ outcome: 'win', kind: 'global', delta: 16, code: b.me.code }]);
  });
  it('friend battles: challenge, decline, accept, and links that work once', async () => {
    const [a, b] = await pair(), c = await new Phone().open(); await expect(c.ask('challenge', { code: a.me.code, deck })).rejects.toThrow('notFriends');
    await a.ask('challenge', { code: b.me.code, deck }); await until(() => b.last('challenge')); await expect(c.ask('answer', { code: a.me.code, yes: true, deck })).rejects.toThrow('expired'); await b.ask('answer', { code: a.me.code, yes: false }); await until(() => a.last('challengeOff')); expect(a.last('challengeOff')!.why).toBe('declined');
    await a.ask('challenge', { code: b.me.code, deck }); await b.ask('answer', { code: a.me.code, yes: true, deck }); await until(() => a.last('match') && b.last('match')); expect(a.last('match')!.start.kind).toBe('friend'); await a.ask('surrender', { match: a.last('match')!.start.id }); await until(() => b.last('end')); expect(b.last('end')!.end.delta).toBe(0);
    const { token } = await a.ask('invite', { deck }); expect(token.length).toBeGreaterThan(20); await expect(a.ask('join', { token, deck })).rejects.toThrow('self'); expect((await c.ask('peekInvite', { token })).player.code).toBe(a.me.code); await c.ask('join', { token, deck }); await until(() => c.last('match')); const d = await new Phone().open(); await expect(d.ask('join', { token, deck })).rejects.toThrow('expired');
  });
  it('one account plays from one place, other websites are kept out, junk is dropped', async () => {
    const a = await new Phone().open(), again = new Phone(); again.token = a.token; await again.open(); expect(again.me.code).toBe(a.me.code); await until(() => a.closed === 4002); const bad = new Phone(); bad.token = 'x'.repeat(43); await expect(bad.open()).rejects.toThrow('auth'); await expect(new Phone().open({ v: 0 })).rejects.toThrow('version');
    const evil = new WebSocket(`ws://${url}/ws`, { origin: 'https://evil.example' }); await expect(new Promise((r, j) => { evil.on('open', r); evil.on('error', j); })).rejects.toThrow('401'); again.ws.send('{oops'); await until(() => again.closed === 4007);
    for (const p of ['/../package.json', '/%2e%2e/package.json', '/..%2fpackage.json']) expect((await fetch(`http://${url}${p}`)).status).toBe(404); expect((await fetch(`http://${url}/healthz`)).status).toBe(200);
  });
  it('matchmaking takes the closest rating', async () => {
    const [x, y, z] = [await new Phone().open(), await new Phone().open(), await new Phone().open()]; const rate = (p: Phone, d: number) => { const me = app.store.byCode(p.me.code)!, foe = app.store.create().player; app.store.record({ id: p.me.code, kind: 'global', a: me.id, b: foe.id, winner: 0, share: 1, reason: 'time', deltas: [d, 0] }); };
    rate(y, 600); rate(z, 580); await x.ask('queue', { deck }); await y.ask('queue', { deck }); await wait(60); expect(y.last('match')).toBeUndefined(); await z.ask('queue', { deck }); await until(() => y.last('match') && z.last('match')); expect(y.last('match')!.start.foe.code).toBe(z.me.code); expect(x.last('match')).toBeUndefined();
  });
});
