import type { CardId } from '../data';
import { DT, COLS, Match, ROWS, TILES } from '../sim/match';
import type { MatchResult, PendingSpell, Projectile, Side, SimEvent, Unit } from '../sim/types';
import { fingerprint, type MatchStart, type Play } from './protocol';

export const flipResult = (r: MatchResult, side: Side): MatchResult => (side === 0 ? r : { ...r, winner: r.winner === null ? null : ((1 - r.winner) as Side), towers: [r.towers[1], r.towers[0]], share: 1 - r.share });

/** A picture of the real match, turned so that the local player is always side 0: bottom of the arena, green. */
class Seat extends Match {
  private seen = new Map<number, Unit>(); private shotsSeen = new Map<number, Projectile>(); private spellsSeen = new Map<number, PendingSpell>();
  constructor(private readonly me: Side) { super({ seed: 1, decks: [[], []], towers: false }); }
  private side1(s: Side): Side { return this.me === 0 ? s : ((1 - s) as Side); }
  private X(x: number): number { return this.me === 0 ? x : COLS - x; }
  private Y(y: number): number { return this.me === 0 ? y : ROWS - y; }
  private tile(i: number): number { return this.me === 0 || i < 0 ? i : TILES - 1 - i; }
  private unit(u: Unit | null): Unit | null {
    if (!u) return null; let o = this.seen.get(u.id); if (!o) { o = { ...u }; this.seen.set(u.id, o); } return o;
  }
  private fill(u: Unit): Unit {
    const o = this.unit(u)!, f = this.me === 0 ? 1 : -1;
    Object.assign(o, u); o.side = this.side1(u.side); o.x = this.X(u.x); o.y = this.Y(u.y); o.px = this.X(u.px); o.py = this.Y(u.py); o.vx = u.vx * f; o.vy = u.vy * f; o.dirY = u.dirY * f; o.laneX = this.X(u.laneX);
    o.siegeTile = this.tile(u.siegeTile); o.goal = this.tile(u.goal); o.target = this.unit(u.target); return o;
  }
  private shot(s: Projectile): Projectile {
    let o = this.shotsSeen.get(s.id); if (!o) { o = { ...s }; this.shotsSeen.set(s.id, o); }
    Object.assign(o, s); o.side = this.side1(s.side); o.sx = this.X(s.sx); o.sy = this.Y(s.sy); o.tx = this.X(s.tx); o.ty = this.Y(s.ty); o.x = this.X(s.x); o.y = this.Y(s.y); o.target = this.unit(s.target); return o;
  }
  private spell(s: PendingSpell): PendingSpell { let o = this.spellsSeen.get(s.id); if (!o) { o = { ...s }; this.spellsSeen.set(s.id, o); } Object.assign(o, s); o.side = this.side1(s.side); o.x = this.X(s.x); o.y = this.Y(s.y); return o; }
  private event(e: SimEvent): SimEvent {
    const o: Record<string, unknown> = { ...e }, q = e as unknown as Record<string, any>;
    for (const k of ['unit', 'target', 'by', 'killer']) if (q[k]) o[k] = this.unit(q[k]);
    if (q.shot) o.shot = this.shot(q.shot); if (q.spell) o.spell = this.spell(q.spell); if (typeof q.side === 'number') o.side = this.side1(q.side as Side);
    for (const k of ['x', 'tx']) if (typeof q[k] === 'number') o[k] = this.X(q[k]); for (const k of ['y', 'ty']) if (typeof q[k] === 'number') o[k] = this.Y(q[k]);
    if (e.type === 'end') o.result = flipResult(e.result, this.me); return o as unknown as SimEvent;
  }
  copy(m: Match, events: SimEvent[]): void {
    for (const e of events) for (const k of ['unit', 'target', 'by', 'killer']) { const u = (e as any)[k] as Unit | undefined; if (u) this.fill(u); }
    this.units = m.units.map((u) => this.fill(u)); this.shots = m.shots.map((s) => this.shot(s)); this.spells = m.spells.map((s) => this.spell(s));
    this.events = events.map((e) => this.event(e));
    for (let i = 0; i < TILES; i++) { const j = this.tile(i); this.grid[j] = this.side1(m.grid[i] as Side); this.lockUntil[j] = m.lockUntil[i]; this.hold[j] = m.hold[i]; this.touched[j] = m.touched[i]; }
    const a = this.me, b = (1 - a) as Side; this.counts = [m.counts[a], m.counts[b]]; this.players = [m.players[a], m.players[b]];
    this.time = m.time; this.tick = m.tick; this.phase = m.phase; this.history = a === 0 ? m.history.slice() : m.history.map((v) => 1 - v);
    if (this.seen.size > m.units.length + 40) { const live = new Set(m.units.map((u) => u.id)); for (const id of this.seen.keys()) if (!live.has(id)) this.seen.delete(id); }
    if (this.shotsSeen.size > m.shots.length + 60) this.shotsSeen.clear();
  }
}

/** Ticks kept in reserve so small network hiccups are not visible. */
const RESERVE = 3;
/** Further behind than this: jump instead of playing it all back. */
const JUMP = 45;

/**
 * The client's end of an online match. It only ever simulates ticks that the server has already completed, with plays the server
 * has already checked, so it can never decide anything by itself.
 */
export class OnlineSession {
  readonly seat: Seat; start: MatchStart;
  private real!: Match; private allowed = 0; private plays: Play[] = []; private marks = new Map<number, number>(); private acc = 0;
  /** Set when the picture jumped (reconnect or long pause), so the graphics start over from it. */
  jumped = false;
  /** The state differs from the server's. The owner asks for a fresh start and calls restart(). */
  broken = false; checked = 0;
  constructor(start: MatchStart) { this.start = start; this.seat = new Seat(start.side); this.restart(start); this.jumped = false; }
  restart(start: MatchStart): void {
    this.start = start; const none: CardId[] = []; const s = start.side;
    this.real = new Match({ seed: 1, decks: s === 0 ? [start.order, none] : [none, start.order], orders: s === 0 ? [start.order, null] : [null, start.order] });
    this.plays = start.plays.slice(); this.marks.clear(); this.allowed = start.tick; this.acc = 0; this.broken = false; this.jump();
  }
  feed(n: number, plays?: Play[], hash?: number): void { if (plays) this.plays.push(...plays); if (n > this.allowed) this.allowed = n; if (hash !== undefined) this.marks.set(n, hash); }
  get behind(): number { return this.allowed - this.real.tick; }
  get alpha(): number { return Math.min(1, this.acc); }
  private jump(): void { while (this.behind > RESERVE && !this.broken) this.tick(); this.seat.copy(this.real, []); this.jumped = true; }
  private tick(): SimEvent[] {
    const m = this.real, out: SimEvent[] = [];
    while (this.plays.length && this.plays[0].k <= m.tick) {
      const p = this.plays.shift()!; m.events = [];
      if (p.s === this.start.side) { if (!m.play(p.s, m.players[p.s].hand.indexOf(p.c), p.x, p.y)) { this.broken = true; return out; } } else m.playRemote(p.s, p.c, p.x, p.y);
      out.push(...m.events);
    }
    m.step(); out.push(...m.events); m.events = [];
    const h = this.marks.get(m.tick); if (h !== undefined) { this.marks.delete(m.tick); this.checked++; if (h !== fingerprint(m)) this.broken = true; }
    return out;
  }
  /** Moves on by dt seconds of real time. Calls "each" once per simulated tick, with seat.events filled in. */
  advance(dt: number, each: () => void): void {
    if (this.broken) return; if (this.behind > JUMP) { this.jump(); return; }
    const spare = this.behind - RESERVE, rate = 1 + Math.max(-0.35, Math.min(1.5, spare * 0.07));
    this.acc += (dt * rate) / DT;
    while (this.acc >= 1) { if (this.behind <= 0) { this.acc = 0.999; return; } this.acc -= 1; const e = this.tick(); if (this.broken) return; this.seat.copy(this.real, e); each(); this.seat.events = []; }
  }
  /** Screen position to server position. */
  toServer(x: number, y: number): [number, number] { return this.start.side === 0 ? [x, y] : [COLS - x, ROWS - y]; }
}
