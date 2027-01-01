import { describe, expect, it } from 'vitest';
import { CARD_IDS, CARDS, type CardId } from '../src/data';
import { COLS, DT, Match, TILES } from '../src/sim/match';
import type { Unit } from '../src/sim/types';

const arena = () => new Match({ seed: 4, decks: [[], []], endless: true });
const add = (m: Match, side: 0 | 1, c: CardId, x: number, y: number) => { const u = m.deploy(side, c, x, y)[0]; u.deploy = 0; u.hp = u.maxHp = 1e6; return u; };
const towerGround = (m: Match) => m.units.filter((u) => u.def.tower);
/** Enemy tiles around u that it could still paint (the ground a tower stands on is held by the tower). */
const near = (m: Match, u: Unit, r: number) => { let n = 0; for (let i = 0; i < TILES; i++) { const x = (i % COLS) + 0.5, y = Math.floor(i / COLS) + 0.5; if (m.grid[i] !== u.side && Math.hypot(x - u.x, y - u.y) <= r && !towerGround(m).some((t) => t.side !== u.side && Math.hypot(t.x - x, t.y - y) < 3)) n++; } return n; };

describe('Roller: the ground first', () => {
  for (const side of [0, 1] as const) for (const x of [4, 9, 14]) it(`clears the paint around it before it goes for a tower (side ${side}, from ${x})`, () => {
    const m = arena(), u = add(m, side, 'roller', x, side ? 10 : 18), before = m.counts[side]; let at = 0, left = 0;
    for (let i = 0; i < 60 / DT && !at; i++) { m.step(); const e = u.target ?? m.units.find((q) => q.id === u.defending); if (e?.def.tower) { at = m.time; left = near(m, u, 3); } }
    if (at) { expect(at).toBeGreaterThan(8); expect(left).toBeLessThan(8); }
    expect(m.counts[side] - before).toBeGreaterThan(40);
  });
  it('never goes for ground that is its own already', () => {
    const m = arena(), u = add(m, 0, 'roller', 9, 18); let bad = 0;
    for (let i = 0; i < 40 / DT; i++) { const g = u.goal; m.step(); if (g >= 0 && u.goal === g && m.grid[g] === 0 && u.backup <= 0) bad++; }
    expect(bad).toBeLessThan(8);
  });
  it('does not stand still or stay stuck', () => { const m = arena(), u = add(m, 0, 'roller', 3.8, 24.6); let worst = 0; for (let i = 0; i < 40 / DT; i++) { m.step(); worst = Math.max(worst, u.stuckTime); } expect(worst).toBeLessThan(2); });
});

describe('every character knows where it is going', () => {
  const walkers = CARD_IDS.filter((c) => CARDS[c].kind === 'unit' && c !== 'roller');
  for (const c of walkers) it(`${c} keeps its enemy instead of switching between two`, () => {
    const m = arena(), u = add(m, 0, c, 9, 19); for (const x of [6, 12]) { const e = add(m, 1, 'bristle', x, 13); e.stunUntil = 1e9; }
    const seen: number[] = []; for (let i = 0; i < 12 / DT && !u.dead; i++) { m.step(); const id = u.target?.id ?? u.defending; if (id >= 0 && !m.units.find((e) => e.id === id)?.def.tower && seen[seen.length - 1] !== id) seen.push(id); }
    expect(seen.length, seen.join(' ')).toBeLessThanOrEqual(2);
  });
});
