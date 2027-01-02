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

describe('the nearest enemy ground comes first', () => {
  const WALKERS = CARD_IDS.filter((c) => CARDS[c].kind === 'unit' && CARDS[c].targets !== 'buildings' && CARDS[c].power?.type !== 'rush');
  const paint = (m: Match, spots: [number, number][]) => { m.grid.fill(0); for (const [x, y] of spots) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) m.grid[(y + a) * 18 + x + b] = 1; m.step(); };
  for (const c of WALKERS) it(`${c} takes the patch beside it, not the ones further away`, () => {
    for (const [near, far] of [[[12, 18], [9, 10]], [[5, 19], [14, 12]], [[9, 14], [2, 6]], [[12, 21], [8, 8]]] as [number, number][][]) {
      const m = new Match({ seed: 3, decks: [[], []], endless: true }); paint(m, [near, far]); const [u] = m.deploy(0, c, 9, 18); u.deploy = 0; for (let i = 0; i < 20 && u.goal < 0 && u.siegeTile < 0; i++) m.step();
      const g = u.goal >= 0 ? u.goal : u.siegeTile; expect(Math.hypot((g % 18) - near[0], Math.floor(g / 18) - near[1]), `${near}`).toBeLessThan(2.5);
    }
  });
  it('ground that turns hostile close by becomes the new goal, a small difference does not', () => {
    const m = new Match({ seed: 3, decks: [[], []], endless: true }); paint(m, [[9, 6]]); const [u] = m.deploy(0, 'bristle', 9, 20); u.deploy = 0; for (let i = 0; i < 30; i++) m.step(); expect(Math.floor(u.goal / 18)).toBeLessThan(8);
    for (const i of [18 * 18 + 11, 18 * 18 + 12, 19 * 18 + 11, 19 * 18 + 12]) m.grid[i] = 1; for (let i = 0; i < 20; i++) m.step(); expect(Math.floor((u.goal >= 0 ? u.goal : u.siegeTile) / 18)).toBeGreaterThan(16);
  });
  it('many at once: hardly anybody ever walks to ground that is far beyond the closest', () => {
    const m = new Match({ seed: 9, decks: [[], []], endless: true }), cards: CardId[] = ['bristle', 'droplets', 'bigBucket', 'popper', 'needle', 'sponge', 'paperPlane', 'grumblers', 'stormcaller', 'elderTreant']; let n = 0, off = 0, turns = 0; const last = new Map<number, number>();
    cards.forEach((c, i) => { m.deploy(0, c, 2 + i * 1.5, 17); m.deploy(1, c, 2 + i * 1.5, 11); });
    for (let k = 0; k < 1500; k++) { m.step(); for (const u of m.units) { if (u.goal < 0 || u.target || u.def.kind !== 'unit' || m.grid[u.goal] === u.side) continue; let near = 99; for (let i = 0; i < 504; i++) if (m.grid[i] !== u.side) near = Math.min(near, Math.hypot((i % 18) + 0.5 - u.x, Math.floor(i / 18) + 0.5 - u.y)); n++; if (Math.hypot((u.goal % 18) + 0.5 - u.x, Math.floor(u.goal / 18) + 0.5 - u.y) > near + 3.2) off++; const p = last.get(u.id); if (p !== undefined && p !== u.goal && m.grid[p] !== u.side) turns++; last.set(u.id, u.goal); } }
    expect(n).toBeGreaterThan(1000); expect(off / n).toBeLessThan(0.02); expect(turns / n).toBeLessThan(0.02);
  });
});
