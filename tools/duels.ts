import { CARDS, type CardId } from '../src/data';
import { unitValue } from '../src/sim/bot';
import { DT, Match } from '../src/sim/match';
import type { Side } from '../src/sim/types';

export interface Matchup { a: CardId; na: number; b: CardId; nb: number }
/** Every counter named in the design, at equal energy. "a" is the card that should have the advantage. */
export const MATCHUPS: Matchup[] = [
  { a: 'droplets', na: 2, b: 'needle', nb: 1 },
  { a: 'popper', na: 1, b: 'droplets', nb: 2 },
  { a: 'paintBomb', na: 1, b: 'droplets', nb: 1 },
  { a: 'needle', na: 3, b: 'bigBucket', nb: 2 },
  { a: 'bristle', na: 1, b: 'roller', nb: 1 },
  { a: 'bigBucket', na: 1, b: 'roller', nb: 2 },
  { a: 'fountain', na: 3, b: 'roller', nb: 4 },
  { a: 'paperPlane', na: 1, b: 'bristle', nb: 1 },
  { a: 'paperPlane', na: 4, b: 'popper', nb: 3 },
  { a: 'needle', na: 3, b: 'paperPlane', nb: 4 },
  { a: 'fountain', na: 3, b: 'paperPlane', nb: 4 },
  { a: 'needle', na: 3, b: 'sponge', nb: 4 },
  // The class triangle: Tank holds Melee, Melee tears into Ranged, Ranged wears down Tank (needle vs bigBucket above).
  { a: 'popper', na: 3, b: 'sponge', nb: 4 },
  { a: 'bigBucket', na: 1, b: 'bristle', nb: 2 },
  { a: 'bigBucket', na: 1, b: 'droplets', nb: 3 },
  { a: 'sponge', na: 1, b: 'bristle', nb: 1 },
  { a: 'bristle', na: 4, b: 'needle', nb: 3 },
  { a: 'roller', na: 4, b: 'popper', nb: 3 },
  { a: 'roller', na: 4, b: 'needle', nb: 3 },
];

/** Plays one staged fight and returns the advantage of "a" in energy points (units left + ground gained). */
export function duel(mu: Matchup, seed: number, seconds = CARDS[mu.a].kind === 'spell' ? 8 : 20): number {
  const side = (seed & 1) as Side, other = (1 - side) as Side;
  const m = new Match({ seed, decks: [[], []], endless: true });
  const place = (s: Side, card: CardId, n: number, depth: number) => {
    const y0 = s === 0 ? 14 + depth : 14 - depth;
    for (let i = 0; i < n; i++) m.deploy(s, card, 9 + (i - (n - 1) / 2) * 2.4 + m.rng.range(-0.7, 0.7), y0 + m.rng.range(-0.8, 0.8));
  };
  const spellA = CARDS[mu.a].kind === 'spell';
  if (!spellA) place(side, mu.a, mu.na, CARDS[mu.a].range > 2 ? 3 : 1.5);
  place(other, mu.b, mu.nb, CARDS[mu.b].range > 2 ? 3 : 1.5);
  const before = m.counts[side];
  for (let t = 0; t < seconds; t += DT) {
    if (spellA && Math.abs(t - 0.5) < DT / 2) {
      const foes = m.units.filter((u) => u.side === other);
      const n = foes.length;
      m.deploy(side, mu.a, foes.reduce((a, f) => a + f.x, 0) / n, foes.reduce((a, f) => a + f.y, 0) / n + (other === 0 ? -1 : 1) * 0.8);
    }
    m.step();
  }
  let v = (m.counts[side] - before) / 15;
  for (const u of m.units) v += u.side === side ? unitValue(u) : -unitValue(u);
  return v;
}
/** A spell leaves nobody behind, so wiping out the same energy (an even trade, 0) already counts as a win for it. */
export function runMatchup(mu: Matchup, n: number) {
  let wins = 0, sum = 0;
  for (let i = 0; i < n; i++) { const v = duel(mu, i + 1); if (v > (CARDS[mu.a].kind === 'spell' ? -0.25 : 0)) wins++; sum += v; }
  return { winRate: wins / n, average: sum / n, energy: mu.na * CARDS[mu.a].cost };
}

export interface Formation { name: string; cards: [CardId, number, number][]; cost: number }
/** Same cards, same energy, different places. x = offset from the middle, depth = tiles behind the front line. */
export const FORMATIONS: { shooter: CardId; tank: CardId }[] = [{ shooter: 'needle', tank: 'bigBucket' }, { shooter: 'popper', tank: 'bigBucket' }, { shooter: 'needle', tank: 'sponge' }, { shooter: 'popper', tank: 'sponge' }];
export const ATTACKS: [CardId, number][][] = [[['bristle', 0], ['needle', 3]], [['bristle', -1], ['bristle', 1]], [['droplets', 0], ['needle', 3]], [['roller', 0], ['bristle', 1]]];

/** Lets one attack hit a shooter + tank pair and reports what the shooter got out of it. */
export function holdLine(shooter: CardId, tank: CardId, tankInFront: boolean, attack: [CardId, number][], seed: number, seconds = 16) {
  const side = (seed & 1) as Side, back = side === 0 ? 1 : -1, m = new Match({ seed, decks: [[], []], endless: true }), j = () => m.rng.range(-0.6, 0.6);
  const mid = 14, x = 9 + j();
  const s = m.deploy(side, shooter, x, mid + back * (tankInFront ? 4 : 1.2))[0];
  m.deploy(side, tank, x + j() * 0.5, mid + back * (tankInFront ? 1.2 : 4));
  for (const [c, dx] of attack) m.deploy((1 - side) as Side, c, 9 + dx + j(), mid - back * (3.5 + Math.abs(dx) * (CARDS[c].range > 1 ? 1 : 0)) + j());
  let alive = 0;
  for (let t = 0; t < seconds; t += DT) { m.step(); if (!s.dead) alive += DT; }
  let v = (m.counts[side] - 252) / 15; for (const u of m.units) v += u.side === side ? unitValue(u) : -unitValue(u);
  return { alive, damage: m.players[side].stats[shooter]?.damage ?? 0, value: v };
}
export function compareFormation(shooter: CardId, tank: CardId, n: number) {
  const sum = { front: { alive: 0, damage: 0, value: 0 }, behind: { alive: 0, damage: 0, value: 0 } };
  let k = 0, better = 0;
  for (const a of ATTACKS) for (let i = 1; i <= n; i++) {
    const good = holdLine(shooter, tank, true, a, i), bad = holdLine(shooter, tank, false, a, i); k++;
    for (const q of ['alive', 'damage', 'value'] as const) { sum.front[q] += good[q]; sum.behind[q] += bad[q]; }
    if (good.value > bad.value) better++;
  }
  for (const s of [sum.front, sum.behind]) for (const q of ['alive', 'damage', 'value'] as const) s[q] /= k;
  return { ...sum, better: better / k };
}
