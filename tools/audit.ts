/** Watches real matches and counts combat mistakes. Usage: npm run audit -- 100 */
import { fileURLToPath } from 'node:url';
import { CARDS, type CardId } from '../src/data';
import { Bot } from '../src/sim/bot';
import { DT, Match } from '../src/sim/match';
import { focusOf, isValid } from '../src/sim/targeting';
import { Rng } from '../src/sim/rng';
import type { Unit } from '../src/sim/types';
import { randomDeck } from './lib';

const gap = (a: Unit, b: Unit) => Math.hypot(a.x - b.x, a.y - b.y) - a.def.radius - b.def.radius;
const canHit = (a: Unit, b: Unit) => a.damage > 0 && isValid(a.def, a.side, b);

/** Mistakes per match, collected while somebody else steps the match. */
export class Audit {
  /** Seconds a character spent next to an enemy it can hit without fighting anybody. */
  ignoring = 0; ignoringBy: Record<string, number> = {};
  /** Two ground enemies swapped places (one walked past the other within 1.6 tiles) and neither was fighting. */
  passes = 0;
  /** The same, but both were already on their way to another enemy, as when two swarms mix, or one was chasing the other. */
  crossings = 0;
  /** Meetings: ground enemies that came within 1.6 tiles of each other. */
  meetings = 0;
  /** Attacks started with a target that is dead or out of range. */
  badAttacks = 0; attacks = 0; idle = 0; unitSeconds = 0;
  /** Seconds a front-liner had a reachable enemy within 4 tiles and no target at all. */
  unaware = 0;
  /** Seconds a character walked about with an enemy it can hit within 7 tiles, without going for anybody and without friends already on it. */
  drifting = 0;
  /** Changes of opponent while the old one was alive and in range. */
  switches = 0; private last = new Map<number, Unit | null>();
  private blind = new Map<number, number>();
  private quiet = new Map<number, number>();
  private pairs = new Map<string, { sign: number; fought: boolean }>();
  /** Crossed without a blow so far. It counts as walking past unless they come to blows within a second and a half. */
  private late: { p: { fought: boolean }; by: number }[] = [];
  constructor(private readonly m: Match) {}
  after(): void {
    const m = this.m;
    for (const e of m.events) if (e.type === 'attack') { this.attacks++; const t = e.target; if (!t || (t.dead && !m.events.some((q) => (q.type === 'death' || q.type === 'expire') && q.unit === t)) || gap(e.unit, t) > e.unit.def.range + 0.3) this.badAttacks++; }
    const live = m.units.filter((u) => u.deploy <= 0);
    for (const u of live) {
      this.unitSeconds += DT;
      const near = live.some((e) => e.side !== u.side && canHit(u, e) && gap(u, e) <= Math.min(u.def.range, 2) + 0.05 && gap(u, e) >= (u.def.minRange ?? -9));
      const fighting = u.stunUntil > m.time || u.windup > 0 || u.cooldown > 0 || (u.target && gap(u, u.target) <= u.def.range + 0.1);
      const q = near && !fighting ? (this.quiet.get(u.id) ?? 0) + DT : 0; this.quiet.set(u.id, q);
      if (q > 0.4) { this.ignoring += DT; this.ignoringBy[u.card] = (this.ignoringBy[u.card] ?? 0) + DT; }
      const visible = u.def.kind === 'unit' && u.def.range <= 1 && live.some((e) => e.side !== u.side && canHit(u, e) && gap(u, e) <= Math.min(4, focusOf(u.def).sight) && (!e.def.tower || m.towerOpen(u, e)));
      const b = visible && !u.target && u.stunUntil <= m.time ? (this.blind.get(u.id) ?? 0) + DT : 0; this.blind.set(u.id, b); if (b > 0.5) this.unaware += DT;
      if (u.stuckTime > 2) this.idle += DT;
      if (u.def.kind === 'unit' && u.def.power?.type !== 'rush' && !u.target && u.defending < 0 && u.recover <= 0 && live.some((e) => e.side !== u.side && canHit(u, e) && Math.hypot(e.x - u.x, e.y - u.y) <= 7 && live.filter((o) => o.side === u.side && (o.target === e || o.defending === e.id)).length < 2)) this.drifting += DT;
      const was = this.last.get(u.id); if (was && u.target && was !== u.target && !was.dead && gap(u, was) <= u.def.range) this.switches++; this.last.set(u.id, u.target);
    }
    this.late = this.late.filter((l) => { if (l.p.fought) return false; if (m.time < l.by) return true; this.passes++; return false; });
    const ground = live.filter((u) => u.def.kind === 'unit' && !u.def.flying);
    for (const a of ground) if (a.side === 0) for (const b of ground) if (b.side === 1) {
      if (!canHit(a, b) && !canHit(b, a)) continue; const key = a.id + ':' + b.id, dx = Math.abs(a.x - b.x), d = gap(a, b);
      if (d > 1.6 || dx > 2.5) { if (d > 3.5) this.pairs.delete(key); else { const p = this.pairs.get(key); if (p && ((a.target === b && a.windup > 0) || (b.target === a && b.windup > 0))) p.fought = true; } continue; }
      let p = this.pairs.get(key); const sign = Math.sign(a.y - b.y) || 1;
      if (!p) { this.meetings++; this.pairs.set(key, (p = { sign, fought: false })); }
      if (a.windup > 0 || b.windup > 0 || a.cooldown > 0 || b.cooldown > 0) p.fought = true;
      if (sign !== p.sign) { p.sign = sign; if (!p.fought) { if ((a.target && b.target) || a.target === b || b.target === a) this.crossings++; else this.late.push({ p, by: m.time + 1.5 }); } }
    }
  }
}
export function auditMatches(n: number, seed0 = 1) {
  const sum = { matches: n, ignoring: 0, passes: 0, crossings: 0, meetings: 0, unaware: 0, badAttacks: 0, attacks: 0, idle: 0, unitSeconds: 0, drifting: 0, switches: 0, by: {} as Record<string, number> };
  for (let i = 0; i < n; i++) {
    const r = new Rng(seed0 + i), decks: [CardId[], CardId[]] = [randomDeck(r), randomDeck(r)];
    const m = new Match({ seed: seed0 + i, decks }), bots = [new Bot(m, 0, 'hard', i * 7 + 1), new Bot(m, 1, 'hard', i * 13 + 5)], a = new Audit(m);
    while (!m.result) { for (const b of bots) b.update(); m.step(); a.after(); }
    sum.ignoring += a.ignoring; sum.passes += a.passes; sum.crossings += a.crossings; sum.drifting += a.drifting; sum.switches += a.switches; sum.unaware += a.unaware; sum.meetings += a.meetings; sum.badAttacks += a.badAttacks; sum.attacks += a.attacks; sum.idle += a.idle; sum.unitSeconds += a.unitSeconds;
    for (const k in a.ignoringBy) sum.by[k] = (sum.by[k] ?? 0) + a.ignoringBy[k];
  }
  return sum;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const s = auditMatches(Number(process.argv[2] ?? 60)), pct = (a: number, b: number) => ((100 * a) / Math.max(1, b)).toFixed(2) + '%';
  console.log(`${s.matches} matches of hard bots, ${Math.round(s.unitSeconds)} character-seconds`);
  console.log(`next to an enemy without fighting  ${s.ignoring.toFixed(0)}s  (${pct(s.ignoring, s.unitSeconds)} of the time)`, Object.entries(s.by).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${v.toFixed(0)}s`).join(', '));
  console.log(`front-liner unaware of an enemy 4 tiles away  ${s.unaware.toFixed(0)}s  (${pct(s.unaware, s.unitSeconds)})`);
  console.log(`enemy within 7 tiles, nobody going for it  ${s.drifting.toFixed(0)}s  (${pct(s.drifting, s.unitSeconds)})`);
  console.log(`changes of opponent while still in reach   ${s.switches}  (${(s.switches / (s.unitSeconds / 60)).toFixed(2)} per character-minute)`);
  console.log(`walked past each other, no fight   ${s.passes} of ${s.meetings} meetings  (${pct(s.passes, s.meetings)})`);
  console.log(`crossed on the way to others   ${s.crossings} of ${s.meetings} meetings  (${((s.crossings / s.meetings) * 100).toFixed(2)}%)`);
  console.log(`attacks without a valid target     ${s.badAttacks} of ${s.attacks}`);
  console.log(`stuck                              ${s.idle.toFixed(0)}s`);
}
void CARDS;
