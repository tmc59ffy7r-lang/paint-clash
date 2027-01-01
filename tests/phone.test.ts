import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CARDS, DECKS, type CardId } from '../src/data';
import { NetError } from '../src/net/base';
import { createHmac } from 'node:crypto';
import { iceServers, type Conn, type Station, type Transport } from '../src/net/peer';
import { PhoneNet } from '../src/net/phone';
import { fingerprint, type MatchEnd, type MatchStart, type Push } from '../src/net/protocol';
import { OnlineSession } from '../src/net/session';

const deck = DECKS.starter as CardId[], other = DECKS.bot[0] as CardId[];
/** An address book and lines between phones, all in memory. Messages are copied, as on a real line. */
function world() {
  const book = new Map<string, { s: Station; token: string; dead: boolean }>(), lines: { cut(): void; ids: string[] }[] = [];
  const transport: Transport = async (id, token) => {
    const old = book.get(id); if (old && old.token !== token) throw new NetError('busy');
    const s: Station = {
      onConn: () => {}, onDown: () => {}, release: () => { if (book.get(id)?.s === s) book.delete(id); }, close: () => { s.release(); for (const l of lines) if (l.ids.includes(id)) l.cut(); }, again: async () => { book.set(id, { s, token, dead: false }); return true; },
      dial: async (to) => {
        const t = book.get(to); await Promise.resolve(); if (!t || t.dead) throw new NetError('offline'); let up = true;
        const end = (peer: string): Conn & { twin?: Conn } => ({ peer, onMessage: () => {}, onClose: () => {}, send(m) { const c = JSON.stringify(m), q = this.twin!; setTimeout(() => { if (up) q.onMessage(JSON.parse(c)); }, 20); }, close: () => cut() });
        const a = end(to), b = end(id), cut = () => { if (!up) return; up = false; setTimeout(() => { a.onClose(); b.onClose(); }, 5); }; a.twin = b; b.twin = a; lines.push({ cut, ids: [id, to] }); t.s.onConn(b); return a;
      },
    };
    book.set(id, { s, token, dead: false }); return s;
  };
  return { transport, book, lines };
}
function phone(w: ReturnType<typeof world>, name: string, memory: string | null = null) {
  let kept = memory; const net = new PhoneNet(w.transport, 'https://x/game', true, { get: () => kept, set: (v) => (kept = v) }), got: Push[] = [];
  const p = { net, got, session: null as OnlineSession | null, end: null as MatchEnd | null, broken: 0, states: [] as string[], get code() { return net.me!.code; }, last: (t: string) => got.filter((m) => m.t === t).pop() as any, kept: () => kept };
  net.onPush((m) => { got.push(m); if (m.t === 'match') { p.session = new OnlineSession(m.start); p.end = null; } else if (m.t === 'k') p.session!.feed(m.n, m.p, m.h); else if (m.t === 'end') p.end = m.end; });
  net.onState((s, q) => { p.states.push(s); if (s === 'on' && q?.match) p.session!.restart(q.match); });
  setInterval(() => { p.session?.advance(0.033, () => {}); if (p.session?.broken) { p.broken++; void net.ask<{ match: MatchStart | null }>('resync').then((r) => r.match && p.session!.restart(r.match)).catch(() => {}); } }, 33); net.connect(); void net.ask('rename', { name }); return p;
}
type P = ReturnType<typeof phone>;
const run = (ms: number) => vi.advanceTimersByTimeAsync(ms), quietly = async <T,>(q: Promise<T>): Promise<T> => { let r: T, e: unknown, done = false; q.then((v) => { r = v; done = true; }, (x) => { e = x ?? 'failed'; done = true; }); for (let i = 0; i < 400 && !done; i++) await run(50); if (e) throw e; return r!; };
/** The game is closed: nothing of it runs or answers any more. */
const kill = (w: ReturnType<typeof world>, p: P): string => { const n = p.net as any; clearInterval(n.loop); n.tick = () => {}; n.set = n.push = () => {}; n.connect = () => {}; n.keep = () => {}; w.book.delete(`paintclash-${p.code}`); for (const l of w.lines) if (l.ids.includes(`paintclash-${p.code}`)) l.cut(); return p.kept()!; };
const hostOf = (a: P, b: P): [P, P] => ((a.net as any).now?.room ? [a, b] : [b, a]);
/** Plays the first unit that can be paid for. The hand is dealt at random, so that may take a moment. */
const playOne = (p: P, seq: number) => ({ sent: (async () => { for (;;) { const s = p.session!, me = s.seat.players[0], card = me.hand.find((c) => CARDS[c]?.kind === 'unit' && CARDS[c].cost <= me.energy); if (card) { // A bot may have painted a spot over in the meantime; then the next one.
  const spot = [[9, 20], [4, 23], [14, 23], [9, 26]].find(([x, y]) => s.seat.canPlace(0, card, x, y)) ?? [9, 20], [x, y] = s.toServer(spot[0], spot[1]); return p.net.ask('play', { match: s.start.id, seq, card, x, y }); } await new Promise((r) => setTimeout(r, 200)); } })() });
const same = (a: P, b: P) => { expect(a.session!.broken).toBe(false); expect(b.session!.broken).toBe(false); expect(a.broken + b.broken).toBe(0); expect(a.session!.checked).toBeGreaterThan(2); expect(b.session!.checked).toBeGreaterThan(2); };

describe('online battles without a server', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('BroadcastChannel', undefined); }); afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  const friends = async (w = world()) => { const a = phone(w, 'Anna'), b = phone(w, 'Ben'); await run(300); expect(await quietly(a.net.ask<any>('befriend', { invite: b.net.me!.invite }))).toMatchObject({ state: 'friends', player: { name: 'Ben' } }); await run(500); return { w, a, b }; };
  const battle = async () => { const f = await friends(); await quietly(f.a.net.ask('challenge', { code: f.b.code, deck })); await run(100); expect(f.b.last('challenge').from.name).toBe('Anna'); await quietly(f.b.net.ask('answer', { code: f.a.code, yes: true, deck: other })); await run(6500); return f; };

  it('makes friends only when the other one agrees, and only with the right link', async () => {
    const w = world(), a = phone(w, 'Anna'), b = phone(w, 'Ben'); await run(300);
    await expect(quietly(a.net.ask('ask', { invite: b.code + 'x'.repeat(22) }))).rejects.toThrow('expired'); await expect(quietly(a.net.ask('ask', { code: 'ZZZZZZZZ' }))).rejects.toThrow('offline'); await expect(quietly(a.net.ask('challenge', { code: b.code, deck }))).rejects.toThrow('notFriends');
    await quietly(a.net.ask('ask', { code: b.code })); await run(200); let s: any = await quietly(b.net.ask('social')); expect(s.incoming.map((p: any) => p.name)).toEqual(['Anna']); expect(s.friends).toEqual([]);
    // Saying "accepted" without having been asked changes nothing.
    const c = phone(w, 'Cheat'); await run(300); const line = await quietly((c.net as any).reach(b.code)) as any; await expect(quietly(line.ask('accepted'))).rejects.toThrow('expired'); expect((await quietly(b.net.ask<any>('social'))).friends).toEqual([]);
    await quietly(b.net.ask('accept', { code: a.code })); await run(300); for (const p of [a, b]) { s = await quietly(p.net.ask('social')); expect(s.friends).toHaveLength(1); expect(s.friends[0].presence).toBe('online'); }
    await quietly(b.net.ask('unfriend', { code: a.code })); await run(300); expect((await quietly(a.net.ask<any>('social'))).friends).toEqual([]);
  });
  it('an invitation makes friends with one tap, even while the sender is away', async () => {
    const w = world(), a = phone(w, 'Anna'), b = phone(w, 'Ben'); await run(300); const invite = a.net.me!.invite, list = async (p: P) => (await quietly(p.net.ask<any>('social'))); a.net.hidden(true); w.book.get(`paintclash-${a.code}`)!.dead = true;
    expect(await quietly(b.net.ask<any>('known', { invite, name: 'Anna' }))).toMatchObject({ player: { name: 'Anna', code: a.code }, relation: 'none' });
    expect(await quietly(b.net.ask<any>('befriend', { invite, name: 'Anna' }))).toMatchObject({ state: 'later', player: { name: 'Anna' } }); let s = await list(b); expect(s.friends).toEqual([]); expect(s.outgoing).toMatchObject([{ name: 'Anna', sure: true }]);
    await run(20000); expect((await list(b)).outgoing).toHaveLength(1); w.book.get(`paintclash-${a.code}`)!.dead = false; a.net.hidden(false); await run(10000);
    for (const [p, n] of [[a, 'Ben'], [b, 'Anna']] as const) { s = await list(p); expect(s.friends).toMatchObject([{ name: n, presence: 'online' }]); expect(s.outgoing).toEqual([]); expect(s.incoming).toEqual([]); expect(p.last('notice').from.name).toBe(n); }
    await quietly(b.net.ask('challenge', { code: a.code, deck })); await run(100); expect(a.last('challenge').from.name).toBe('Ben');
  });
  it('an invitation that was replaced, or never existed, makes no friends', async () => {
    const w = world(), a = phone(w, 'Anna'), b = phone(w, 'Ben'); await run(300); const old = a.net.me!.invite; await quietly(a.net.ask('newInvite')); await expect(quietly(b.net.ask('befriend', { invite: old }))).rejects.toThrow('expired'); await expect(quietly(b.net.ask('befriend', { invite: a.code + 'z'.repeat(22) }))).rejects.toThrow('expired');
    await expect(quietly(a.net.ask('befriend', { invite: a.net.me!.invite }))).rejects.toThrow('self'); for (const p of [a, b]) { const s = await quietly(p.net.ask<any>('social')); expect([s.friends, s.incoming, s.outgoing]).toEqual([[], [], []]); }
  });
  it('plays a whole battle: both phones agree, one runs it, both keep score', async () => {
    const { a, b } = await battle(); expect((a.net as any).now.room).toBeTruthy(); expect((b.net as any).now.room).toBe(null); expect(b.session!.start.foe.name).toBe('Anna'); expect(new Set([a.session!.start.side, b.session!.start.side]).size).toBe(2);
    for (let i = 1; i <= 12 && !a.end; i++) { for (const p of [a, b]) { const s = p.session!.seat; if (s.players[0].hand.some((c) => CARDS[c]?.kind === 'unit' && CARDS[c].cost <= s.players[0].energy)) playOne(p, i).sent.catch(() => {}); } await run(5000); }
    same(a, b); expect(a.session!.seat.units.length + a.session!.seat.history.length).toBeGreaterThan(5); for (let k = 0; k < 60 && !a.end; k++) await run(5000); await run(500);
    expect(a.end).not.toBe(null); expect(b.end!.id).toBe(a.end!.id); expect(b.end!.result.share).toBeCloseTo(1 - a.end!.result.share, 9); if (a.end!.result.winner !== null) expect(b.end!.result.winner).toBe(1 - a.end!.result.winner);
    await run(1500); expect(fingerprint(b.session!.seat)).toBeTypeOf('number'); same(a, b); expect(a.net.state).toBe('on'); expect(b.net.state).toBe('on'); expect((await quietly(b.net.ask<any[]>('history')))[0].name).toBe('Anna');
  });
  it('refuses a guest who cheats, and a stranger who pretends to be the host', async () => {
    const { w, a, b } = await battle(), m = b.session!.start.id, mine = b.session!.seat.players[0], foreign = (Object.keys(CARDS) as CardId[]).find((c) => !b.session!.start.order.includes(c))!;
    const [ex, ey] = b.session!.toServer(9, 3); await expect(quietly(b.net.ask('play', { match: m, seq: 1, card: foreign, x: 9, y: 9 }))).rejects.toThrow('rejected'); await expect(quietly(b.net.ask('play', { match: m, seq: 2, card: mine.hand.find((c) => CARDS[c].kind === 'unit'), x: ex, y: ey }))).rejects.toThrow('rejected');
    expect(JSON.stringify(b.got.find((q) => q.t === 'match'))).not.toContain(JSON.stringify(a.session!.start.order).slice(1, 40));
    const c = phone(w, 'Cheat'); await run(300); const line = await quietly((c.net as any).reach(b.code)) as any; line.tell({ t: 'end', end: { id: m, result: { winner: 1 }, reason: 'time' } }); line.tell({ t: 'k', n: 99999 }); await expect(quietly(line.ask('surrender', { match: m })).then(() => quietly(line.ask('play', { match: m, seq: 9, card: 'bristle', x: 9, y: 20 })))).rejects.toThrow('expired'); await run(500); expect(b.end).toBe(null); expect(a.end).toBe(null); expect(b.session!.behind).toBeLessThan(200);
  });
  const strangers = async () => { const w = world(), a = phone(w, 'Anna'), b = phone(w, 'Ben'); await run(300); void a.net.ask('queue', { deck }); await run(700); void b.net.ask('queue', { deck: other }); await run(9000); const [host, guest] = hostOf(a, b); expect(guest.session!.start.kind).toBe('global'); return { w, host, guest }; };
  const finished = async (...ps: P[]) => { for (let k = 0; k < 260 && ps.some((p) => !p.end); k++) await run(1000); for (const p of ps) expect(p.end).toBeTruthy(); };

  it('goes on after the line breaks', async () => {
    const { w, a, b } = await battle(); const first = playOne(a, 1); await quietly(first.sent); await run(1000); for (const l of w.lines) l.cut(); await run(5200); expect(b.net.state).toBe('on'); expect(b.last('foe')?.here ?? true).toBe(true); expect(a.last('foe').here).toBe(true);
    const n = b.session!.checked; const again = playOne(b, 5); await quietly(again.sent); await run(4000); expect(b.session!.checked).toBeGreaterThan(n); same(a, b); expect(a.end).toBe(null);
  });
  it('friends: waits while the host is in another app, however long the guest is willing to wait', async () => {
    const { a, b } = await battle(); const t0 = a.session!.seat.tick; a.net.hidden(true); await run(60000); expect(b.last('foe').here).toBe(false); expect(a.session!.seat.tick - t0).toBeLessThan(20); expect(a.end ?? b.end).toBe(null);
    a.net.hidden(false); await run(5000); expect(b.last('foe').here).toBe(true); expect(a.session!.seat.tick).toBeGreaterThan(t0 + 30); same(a, b); await quietly(playOne(b, 5).sent); await run(1000); same(a, b);
  });
  it('friends: whoever is left can always leave, whether they run the battle or not', async () => {
    for (const hostGone of [true, false]) {
      const { w, a, b } = await battle(), [gone, left] = hostGone ? [a, b] : [b, a]; const memory = kill(w, gone); await run(9000); expect(left.last('foe').here).toBe(false); expect(left.end).toBe(null); const t = left.session!.seat.tick; await run(5000); expect(left.session!.seat.tick).toBe(t);
      await quietly(left.net.ask('leave', { match: left.session!.start.id })); await run(100); expect(left.end).toMatchObject({ reason: 'void', delta: 0 }); expect(left.net.state).toBe('on');
      const back = phone(w, 'Back', memory); await run(9000); expect(back.end?.reason).toBe('void'); expect((back.net as any).now).toBe(null); // not trapped either
    }
  });
  it('friends: a phone whose game was closed comes back into the same battle', async () => {
    for (const hostGone of [true, false]) {
      const { w, a, b } = await battle(), [gone, left] = hostGone ? [a, b] : [b, a]; await quietly(playOne(a, 1).sent); await run(3000); const t = left.session!.seat.tick, memory = kill(w, gone); await run(20000); expect(left.end).toBe(null);
      const back = phone(w, 'Back', memory); await run(9000); expect(back.session!.start.id).toBe(left.session!.start.id); expect(back.session!.seat.tick).toBeGreaterThan(t); expect(left.last('foe').here).toBe(true); expect(Math.abs(back.session!.seat.tick - left.session!.seat.tick)).toBeLessThan(15);
      await quietly(playOne(back, 900).sent); await run(1500); expect(back.session!.broken || left.session!.broken).toBe(false); expect(back.session!.checked).toBeGreaterThan(2); expect(fingerprint(back.session!.seat)).toBeTruthy(); expect(left.end ?? back.end).toBe(null);
    }
  });
  it('strangers: when the guest disappears the host plays on against a bot to a real end', async () => {
    const { w, host, guest } = await strangers(); const memory = kill(w, guest); await run(12000); expect(host.last('foe')).toMatchObject({ here: false, bot: true }); const t = host.session!.seat.tick; await run(3000); expect(host.session!.seat.tick).toBeGreaterThan(t + 60); await finished(host);
    expect(['time', 'takeover']).toContain(host.end!.reason); expect(host.end!.absent).toBe('foe'); expect(host.end!.delta).toBeGreaterThanOrEqual(0); expect(host.broken).toBe(0); expect(host.session!.seat.units.length + host.session!.seat.players[1].energySpent).toBeGreaterThan(10);
    // The one who left hears how it ended, and gains nothing.
    const back = phone(w, 'Back', memory); await run(6000); if (back.end) { expect(back.end.reason).toBe(host.end!.reason); expect(back.end.delta).toBeLessThanOrEqual(0); } else expect(back.last('missed')).toBeTruthy(); expect(JSON.parse(back.kept()!).playing).toBe(null);
  });
  it('strangers: when the host disappears the guest runs the battle, plays on and gets a real end', async () => {
    const { w, host, guest } = await strangers(); await quietly(playOne(guest, 1).sent); await run(1000); const t = guest.session!.seat.tick; kill(w, host); await run(16000); expect(guest.last('foe')).toMatchObject({ here: false, bot: true }); expect(guest.session!.seat.tick).toBeGreaterThan(t + 60);
    await quietly(playOne(guest, 50).sent); await run(1000); expect(guest.broken).toBe(0); await finished(guest); expect(['time', 'takeover']).toContain(guest.end!.reason); expect(guest.end!.absent).toBe('foe'); expect(guest.net.state).toBe('on');
  });
  it('strangers: a host who was only in another app gets the seat back from the bot', async () => {
    const { host, guest } = await strangers(); host.net.hidden(true); await run(9000); expect(guest.last('foe')).toMatchObject({ here: false, bot: true }); await run(5000); host.net.hidden(false); await run(5000);
    expect(guest.last('foe').here).toBe(true); expect((guest.net as any).now.room).toBeTruthy(); expect((host.net as any).now.room).toBe(null); expect(Math.abs(host.session!.seat.tick - guest.session!.seat.tick)).toBeLessThan(15); await quietly(playOne(host, 900).sent); await run(1500); same(host, guest);
    await finished(host, guest); expect(host.end!.reason).toBe(guest.end!.reason); expect(host.end!.result.winner === null ? null : 1 - host.end!.result.winner).toBe(guest.end!.result.winner); expect(host.end!.absent).toBeUndefined(); expect(host.end!.delta).toBe(-guest.end!.delta || 0);
  });
  it('a guest who listens to the wrong line finds the battle again', async () => {
    const { a, b } = await battle(); const p = (b.net as any).now, dead = { alive: true, heard: Infinity, tell() {}, ask: async () => null, code: 'x' }; await run(1000); p.wire = dead; await run(1500); expect(p.wire).not.toBe(dead);
    (a.net as any).now.room.presence(b.code, false, Date.now()); (a.net as any).now.quiet = 0; const t = b.session!.seat.tick; await run(12000); expect(b.session!.seat.tick).toBeGreaterThan(t + 60); expect(a.end ?? b.end).toBe(null);
  });
  it('strangers: a short drop changes nothing', async () => { const { host, guest } = await strangers(); host.net.hidden(true); await run(3500); host.net.hidden(false); await run(4000); expect((host.net as any).now.room).toBeTruthy(); expect((guest.net as any).now.room).toBe(null); expect(guest.got.some((m) => m.t === 'foe' && m.bot)).toBe(false); same(host, guest); });
  it('strangers: surrender works even when the host is gone', async () => { const { w, host, guest } = await strangers(); kill(w, host); await run(4000); await quietly(guest.net.ask('surrender', { match: guest.session!.start.id })); await run(100); expect(guest.end).toMatchObject({ reason: 'surrender', result: { winner: 1 } }); });
  it('strangers: a battle left long ago counts as a loss, once', async () => { const { w, guest } = await strangers(); const memory = kill(w, guest); await run(400000); let back = phone(w, 'Back', memory); await run(1000); expect(back.last('missed')).toBeTruthy(); const r = JSON.parse(back.kept()!); expect(r.losses).toBe(1); expect(r.rating).toBeLessThan(1000); back = phone(w, 'Again', kill(w, back)); await run(1000); expect(back.last('missed')).toBeUndefined(); expect(JSON.parse(back.kept()!).losses).toBe(1); });
  it('surrender ends it for both', async () => { const { a, b } = await battle(); await quietly(b.net.ask('surrender', { match: b.session!.start.id })); await run(200); expect(a.end).toMatchObject({ reason: 'surrender', result: { winner: 0 } }); expect(b.end).toMatchObject({ reason: 'surrender', result: { winner: 1 } }); });
  it('private links: one guest, right token only, and never the maker', async () => {
    const w = world(), a = phone(w, 'Anna'), b = phone(w, 'Ben'), c = phone(w, 'Cleo'); await run(300); const { token } = await quietly(a.net.ask<{ token: string }>('invite', { deck }));
    await expect(quietly(b.net.ask('join', { token: a.code + 'y'.repeat(22), deck }))).rejects.toThrow('expired'); expect((await quietly(b.net.ask<any>('peekInvite', { token }))).player.name).toBe('Anna'); expect((await quietly(a.net.ask<any>('peekInvite', { token }))).relation).toBe('me'); await expect(quietly(b.net.ask('join', { token, deck: deck.slice(1) }))).rejects.toThrow('deck');
    await quietly(b.net.ask('join', { token, deck })); await run(1000); expect(a.session).toBeTruthy(); expect(b.session).toBeTruthy(); await expect(quietly(c.net.ask('join', { token, deck }))).rejects.toThrow('expired');
  });
  it('strangers who search meet each other in pairs, and leaving the search is clean', async () => {
    const w = world(), ps = ['Anna', 'Ben', 'Cleo', 'Dan'].map((n) => phone(w, n)); await run(300); await quietly(ps[0].net.ask('queue', { deck })); await run(300); await quietly(ps[0].net.ask('unqueue')); await run(200); expect([...w.book.keys()].filter((k) => k.includes('lobby'))).toEqual([]);
    for (const p of ps) { void p.net.ask('queue', { deck }); await run(700); } await run(8000); for (const p of ps) { expect(p.session).toBeTruthy(); expect(p.session!.start.kind).toBe('global'); } expect(new Set(ps.map((p) => p.session!.start.id)).size).toBe(2); expect([...w.book.keys()].filter((k) => k.includes('lobby'))).toEqual([]);
    const [h, g] = hostOf(ps[0], ps[1]); await quietly(g.net.ask('surrender', { match: g.session!.start.id })); await run(300); expect(h.end!.delta).toBeGreaterThan(0); expect(g.end!.delta).toBeLessThan(0); expect(JSON.parse(h.kept()!).rating).toBeGreaterThan(1000);
  });
});

describe('phones that cannot play together', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('BroadcastChannel', undefined); }); afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  const pair = async () => { const w = world(), a = phone(w, 'Ana'), b = phone(w, 'Ben'); await run(500); return { w, a, b }; };
  const row = async (p: P) => ((await p.net.ask('social')) as any).friends[0];
  it('says so when the versions differ, on both phones, and forgets it once they match', async () => {
    const { a, b } = await pair(), n = b.net as any, real = n.answer.bind(n); n.answer = (q: unknown, t: string, x: any) => real(q, t, t === 'hi' ? { ...x, v: 1 } : x);
    const r = (await quietly(a.net.ask('befriend', { invite: b.net.me!.invite, name: 'Ben' }))) as any; expect(r).toMatchObject({ state: 'later', why: 'version' });
    n.answer = real; await run(20000); expect(await row(a)).toMatchObject({ presence: 'online', trouble: undefined });
  });
  it('tells a closed game from networks that do not let it through', async () => {
    const { w, a, b } = await pair(), st = w.book.get(`paintclash-${a.code}`)!.s, dial = st.dial; st.dial = async () => { throw new NetError('net'); };
    expect(await quietly(a.net.ask('befriend', { invite: b.net.me!.invite, name: 'Ben' }))).toMatchObject({ state: 'later', why: 'net' });
    st.dial = async () => { throw new NetError('offline'); }; await run(20000); expect(await quietly(a.net.ask('befriend', { invite: b.net.me!.invite, name: 'Ben' }))).toMatchObject({ state: 'later', why: undefined }); st.dial = dial;
  });
  it('an invitation tapped before the game has signed in still goes through', async () => {
    const w = world(), a = phone(w, 'Ana'); await run(500); let open!: () => void; const gate = new Promise<void>((r) => (open = r)), slow = { ...w, transport: (async (id, token) => { await gate; return w.transport(id, token); }) as Transport }, b = phone(slow, 'Ben');
    const r = b.net.ask('befriend', { invite: a.net.me!.invite, name: 'Ana' }); await run(1500); open(); expect(await quietly(r)).toMatchObject({ state: 'friends' });
  });
  it('the relay gets a name that runs out and the matching password', async () => {
    const [stun, relay] = await iceServers({ urls: ['turn:x:80'], publicSecret: 'key', hours: 1 }, 1_700_000_000_000); expect(stun.urls.length).toBeGreaterThan(1); expect(relay.username).toBe('1700003600');
    expect(relay.credential).toBe(createHmac('sha1', 'key').update('1700003600').digest('base64'));
  });
});
