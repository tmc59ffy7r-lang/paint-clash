import { CARDS, type CardId } from '../data';
import { arenaAt } from '../data/arenas';
import ONLINE from '../data/online.json';
import { fingerprint, type EndReason, type MatchKind, type MatchStart, type Play, type PublicPlayer, type Push } from './protocol';
import { Bot } from '../sim/bot';
import { DT, Match } from '../sim/match';
import type { MatchResult, Side } from '../sim/types';
import { open } from './check';

const below = (n: number) => { const a = new Uint32Array(1), top = Math.floor(2 ** 32 / n) * n; do crypto.getRandomValues(a); while (a[0] >= top); return a[0] % n; };
const shuffled = (deck: CardId[]) => { const a = deck.slice(); for (let i = a.length - 1; i > 0; i--) { const j = below(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

/** What is needed to continue a match somewhere else. */
export interface Kept { id: string; orders: [CardId[], CardId[]]; plays: Play[]; tick: number; arena: string }

/** One online match, run by the game server or by the phone of one of the players. This is the only place where energy, placement, fights, ground and the result are decided. */
export class Room<P extends PublicPlayer & { id: string } = PublicPlayer & { id: string }> {
  readonly id: string; readonly arena: string; readonly match: Match; readonly plays: Play[] = []; over = false;
  readonly orders: [CardId[], CardId[]]; private t0: number; private sent = 0; private fresh: Play[] = []; private seq: [number, number] = [0, 0];
  /** When each player's connection dropped, or 0. */
  private gone: [number, number] = [0, 0];
  /** Global battles go on without a player who dropped out: a bot plays that player's own cards until they return. */
  private bots: [Bot | null, Bot | null] = [null, null];
  constructor(readonly kind: MatchKind, readonly players: [P, P], decks: [CardId[], CardId[]], private readonly send: (id: string, m: Push) => void, private readonly onEnd: (room: Room<P>, r: MatchResult, reason: EndReason) => void, now: number, kept?: Kept) {
    this.id = kept?.id ?? newId(); this.arena = kept?.arena ?? arenaAt(Math.min(players[0].rating, players[1].rating)).id; this.orders = kept?.orders ?? [shuffled(decks[0]), shuffled(decks[1])]; this.match = new Match({ seed: 1, decks, orders: this.orders }); this.t0 = now + ONLINE.startSec * 1000;
    if (kept) { this.replay(kept); this.t0 = now - this.match.tick * DT * 1000; return; }
    for (const s of [0, 1] as Side[]) send(players[s].id, { t: 'match', start: this.start(s, now) });
  }
  /** The same plays at the same ticks always give the same battle. */
  private replay(k: Kept): void {
    const m = this.match, left = k.plays.slice(), due = () => { while (left.length && left[0].k <= m.tick) { const p = left.shift()!; if (!m.play(p.s, m.players[p.s].hand.indexOf(p.c), p.x, p.y)) throw new Error('this record cannot be continued'); this.plays.push(p); } };
    while (m.tick < k.tick && !m.result) { due(); m.step(); } due(); m.events = []; this.sent = m.tick;
  }
  sideOf(id: string): Side { return this.players[0].id === id ? 0 : 1; }
  /** Everything one player may know. The opponent's cards are left out on purpose. */
  start(side: Side, now: number): MatchStart { return { id: this.id, kind: this.kind, side, order: this.orders[side], me: open(this.players[side]), foe: open(this.players[1 - side]), tick: this.match.tick, plays: this.plays.slice(), startIn: Math.max(0, this.t0 - now), seq: this.seq[side], arena: this.arena }; }
  /** After a reconnect. Pending plays go out first, so the fresh start and the messages after it never overlap. */
  resume(id: string, now: number): MatchStart { if (this.match.tick) this.flush(false); return this.start(this.sideOf(id), now); }
  away(id: string): boolean { return !!this.gone[this.sideOf(id)]; }
  private all(m: Push): void { for (const p of this.players) this.send(p.id, m); }

  /** Returns why a play is refused, or null when it was played. Repeated or old messages change nothing. */
  play(id: string, seq: unknown, card: unknown, x: unknown, y: unknown): 'bad' | 'rejected' | null {
    const side = this.sideOf(id), m = this.match;
    if (typeof seq !== 'number' || !Number.isSafeInteger(seq) || typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y) || typeof card !== 'string' || !Object.hasOwn(CARDS, card)) return 'bad';
    if (seq <= this.seq[side]) return null; this.seq[side] = seq;
    const c = card as CardId, slot = m.players[side].hand.indexOf(c); if (this.over || m.tick === 0 || slot < 0) return 'rejected';
    // The ground may have changed while the message was on its way: the nearest own tile will do, but only right next to it.
    const spot = m.nearestSpot(side, c, Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000, 1.5); if (!spot || !m.play(side, slot, spot[0], spot[1])) return 'rejected';
    const p: Play = { k: m.tick, s: side, c, x: spot[0], y: spot[1] }; this.plays.push(p); this.fresh.push(p); return null;
  }
  surrender(id: string): void { if (!this.over) this.stop((1 - this.sideOf(id)) as Side, 'surrender'); }
  /** Going home. While the other one is away in a friendly battle that simply calls it off; otherwise it is a surrender. */
  leave(id: string): void { if (this.over) return; if (this.kind === 'friend' && this.gone[1 - this.sideOf(id)]) this.stop(null, 'void'); else this.surrender(id); }
  /** A connection dropped or came back. A friendly battle stands still until both are there, a global one goes on. */
  presence(id: string, here: boolean, now: number): void {
    const s = this.sideOf(id); if (here === !this.gone[s]) return; this.gone[s] = here ? 0 : now; this.bots[s] = null;
    if (here && this.kind === 'friend' && !this.gone[1 - s]) this.rebase(now, ONLINE.breathSec); this.send(this.players[1 - s].id, { t: 'foe', here, left: this.kind === 'friend' ? ONLINE.friendWaitSec : ONLINE.botStepsInSec });
  }
  /** The side a bot is playing for, if any. */
  get absent(): Side | null { return this.bots[0] ? 0 : this.bots[1] ? 1 : null; }
  /** Goes on from the present tick instead of catching up with the clock. */
  rebase(now: number, pause = 0): void { if (now >= this.t0) this.t0 = now - this.match.tick * DT * 1000 + pause * 1000; }
  private standIn(now: number): void {
    for (const s of [0, 1] as Side[]) { if (!this.gone[s] || this.gone[1 - s] || this.bots[s] || now - this.gone[s] < ONLINE.botStepsInSec * 1000) continue; this.bots[s] = new Bot(this.match, s, 'normal', this.match.tick + 1); this.send(this.players[1 - s].id, { t: 'foe', here: false, left: 0, bot: true }); }
  }
  /** The bot plays by the same rules, and its plays are written down like everybody's. */
  private think(): void { const m = this.match; if (m.tick) for (const s of [0, 1] as Side[]) { const b = this.bots[s], did = m.players[s].plays, n = did.length; if (!b || this.gone[1 - s]) continue; b.update(); for (const q of did.slice(n)) { const p: Play = { k: m.tick, s, c: q.card, x: q.x, y: q.y }; this.plays.push(p); this.fresh.push(p); } } }

  update(now: number): void {
    if (this.over) return; const m = this.match, [a, b] = this.gone;
    if (this.kind === 'friend' && (a || b)) { this.rebase(now); if (now - Math.min(a || now, b || now) > ONLINE.friendWaitSec * 1000) this.stop(null, 'void'); return; }
    if (a && b && now - Math.max(a, b) > ONLINE.leaveSec * 1000) { this.stop(null, 'void'); return; } this.standIn(now); const due = Math.floor((now - this.t0) / 1000 / DT);
    for (let n = 0; m.tick < due && n < 12 && !m.result; n++) { this.think(); m.step(); if (m.tick % ONLINE.ticksPerMessage === 0 || m.result) this.flush(true); }
    if (due - m.tick > 90) this.t0 = now - m.tick * DT * 1000; // the machine was asleep: go on from here instead of racing
    if (m.result) this.end(m.result, m.result.takeover ? 'takeover' : 'time');
  }
  private flush(mark: boolean): void { const m = this.match, msg: Push = { t: 'k', n: m.tick }; if (this.fresh.length) { msg.p = this.fresh; this.fresh = []; } if (mark && (Math.floor(m.tick / ONLINE.hashEveryTicks) !== Math.floor(this.sent / ONLINE.hashEveryTicks) || m.result)) msg.h = fingerprint(m); this.sent = m.tick; this.all(msg); }
  private stop(winner: Side | null, reason: EndReason): void { this.end({ winner, takeover: false, towers: [this.match.towers(0).length, this.match.towers(1).length], overtime: false, share: this.match.share(0), time: this.match.time }, reason); }
  private end(r: MatchResult, reason: EndReason): void { if (this.over) return; this.over = true; this.onEnd(this, r, reason); }
}
