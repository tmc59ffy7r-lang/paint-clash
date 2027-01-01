import { describe, expect, it } from 'vitest';
import { CARD_IDS, CARDS, RULES, type CardId } from '../src/data';
import { COLS, DT, Match, ROWS, TILES } from '../src/sim/match';
import type { SimEvent, Unit } from '../src/sim/types';

const arena = (seed = 4) => new Match({ seed, decks: [[], []], endless: true });
const add = (m: Match, side: 0 | 1, c: CardId, x: number, y: number) => { const us = m.deploy(side, c, x, y); us.forEach((u) => (u.deploy = 0)); return us[0]; };
const tough = (u: Unit) => { u.hp = u.maxHp = 1e6; return u; };
const run = (m: Match, sec: number, each?: (e: SimEvent[]) => void) => { for (let t = 0; t < sec; t += DT) { m.step(); each?.(m.events); } };
const walkers = CARD_IDS.filter((c) => CARDS[c].kind === 'unit' && !CARDS[c].flying);

describe('ground is won by fighting, never by walking', () => {
  for (const c of CARD_IDS.filter((c) => CARDS[c].kind === 'unit')) it(`${c}: no tile changes hands without a blow landing`, () => {
    const m = arena(); add(m, 0, c, 9, 17); let landed = false, moved = false;
    for (let i = 0; i < 14 / DT; i++) { const before = m.counts[0]; m.step(); if (CARDS[c].power?.type === 'summon') m.units = m.units.filter((u) => u.card === c); landed = m.events.some((e) => (e.type === 'pound' && !CARDS[c].projectile) || e.type === 'land'); if (m.counts[0] !== before) { moved = true; expect(landed, `t=${m.time.toFixed(2)}`).toBe(true); } }
    expect(moved).toBe(true);
  });
  it('walking across enemy ground changes nothing', () => {
    const m = arena(), u = tough(add(m, 0, 'bristle', 9, 3)), foe = tough(add(m, 1, 'paperPlane', 9, 9)); foe.deploy = 1e9; void foe;
    m.lockUntil.fill(0); const grid = m.grid.slice(); u.cooldown = 1e9;
    for (let i = 0; i < 60; i++) { u.x = 3 + i * 0.2; m.step(); } expect([...m.grid]).toEqual([...grid]);
  });
  for (const c of walkers.filter((c) => c !== 'roller')) it(`${c} stops at the border and breaks through step by step`, () => {
    const m = arena(), u = tough(add(m, 0, c, 9, 17)); let deepest = 99, blows = 0; const steps: number[] = [];
    run(m, 16, (e) => { if (m.owner(u.x, u.y) !== 0) deepest = Math.min(deepest, u.y); blows += e.filter((q) => q.type === 'pound').length; if (m.tick % 60 === 0) steps.push(m.counts[0]); });
    expect(deepest, 'never strolls into enemy paint').toBe(99); expect(blows).toBeGreaterThan(3);
    expect(steps.at(-1)).toBeGreaterThan(252); for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeGreaterThanOrEqual(steps[i - 1]);
  });
  it('a tile takes more than one blow, and new ground starts out weak and firms up', () => {
    const m = arena(), i = 13 * COLS + 9, hit = () => m.pressure(0, 'bristle', 9.5, 13.5, 0.4, CARDS.bristle.siege.power);
    expect(hit()).toBe(0); expect(m.hold[i]).toBeLessThan(1); expect(hit()).toBe(1); expect(m.hold[i]).toBeCloseTo(RULES.siege.freshHold); add(m, 0, 'fountain', 9, 16); m.units[0].damage = 0; run(m, RULES.siege.recoverDelaySec + 7); expect(m.hold[i]).toBeGreaterThan(0.9);
  });
});

describe('painted stays painted', () => {
  it('not a single tile changes color by itself, however small and cut off it is', () => {
    const m = arena(); for (const [x, y] of [[9, 8], [3, 10], [4, 10], [0, 0], [9, 20], [14, 18], [17, 27]]) { const i = y * COLS + x; m.grid[i] = y < 14 ? 0 : 1; }
    const before = m.grid.slice(); run(m, 60); expect([...m.grid]).toEqual([...before]);
  });
});
describe('defending ground', () => {
  it('a guarded front falls slower, and a formation holds best', () => {
    const taken = (guards: CardId[]) => { const m = arena(); guards.forEach((c, k) => { m.deploy(1, c, 8.5 + k, 12)[0].deploy = 0; }); let blows = 0; for (let n = 0; n < 7 && blows < 500; blows++) n += m.pressure(0, 'bristle', 9.5, 12.5, 1.6, 0.05); return blows; };
    const open = taken([]), one = taken(['bristle']), wall = taken(['bristle', 'bigBucket']); expect(one).toBeGreaterThan(open * 1.2); expect(wall).toBeGreaterThan(one * 1.2);
  });
  it('frozen defenders barely hold their ground', () => { const m = arena(), u = add(m, 1, 'bigBucket', 9, 12); const g = m.guardAt(1, 9, 12); u.slowUntil = 99; expect(m.guardAt(1, 9, 12)).toBeLessThan(g / 2); });
  it('runs to stop an invader who is out of sight', () => {
    const m = arena(); tough(add(m, 0, 'bristle', 5, 14.8)); const d = tough(add(m, 1, 'shellback', 10.8, 10)); let called = false, met = false;
    run(m, 9, (e) => { called ||= e.some((q) => q.type === 'defend' && q.unit === d); met ||= d.combat; }); expect(called).toBe(true); expect(met).toBe(true);
  });
  it('winning a fight makes the ground around the loser give way', () => {
    const m = arena(), a = tough(add(m, 0, 'bristle', 9, 14.6)), b = add(m, 1, 'needle', 9, 13); b.deploy = 1e9; b.hp = 1; let taken = 0;
    run(m, 3, (e) => { for (const q of e) if (q.type === 'rout') taken += q.taken; }); expect(b.dead).toBe(true); expect(taken).toBeGreaterThan(3); expect(a.momentumUntil).toBeGreaterThan(0);
  });
  it('enemy ground hurts and slows whoever stands in it', () => { const lose = (y: number) => { const m = arena(), u = add(m, 0, 'bigBucket', 9, y); u.cooldown = 1e9; run(m, 3); return u.maxHp - u.hp; }; expect(lose(4)).toBeGreaterThan(lose(24) * 1.8); });
});

describe('deploying', () => {
  it('works on every tile of your color, exactly where you point, and nowhere else', () => {
    const m = arena(); m.pressure(0, 'bristle', 6, 8, 2.5, 9);
    for (let i = 0; i < TILES; i++) { const x = (i % COLS) + 0.5, y = Math.floor(i / COLS) + 0.5, ok = m.canPlace(0, 'bristle', x, y); expect(ok).toBe(m.grid[i] === 0); if (ok) { const [u] = m.deploy(0, 'bristle', x, y); expect([u.x, u.y]).toEqual([x, y]); m.units = []; } }
    expect(m.canPlace(0, 'bristle', 6, 8)).toBe(true); expect(ROWS).toBe(28);
  });
});

describe('painting is dependable', () => {
  const circle = (m: Match, x: number, y: number, r: number, side: 0 | 1) => { let holes = 0; for (let i = 0; i < TILES; i++) if (Math.hypot((i % COLS) + 0.5 - x, Math.floor(i / COLS) + 0.5 - y) <= r && m.grid[i] !== side) holes++; return holes; };
  const land = (m: Match) => { for (let i = 0; i < 3 / DT; i++) { m.step(); if (m.events.some((e) => e.type === 'spellLand')) return; } throw new Error('never landed'); };
  const R = CARDS.paintBomb.spell!.radius;
  it('the Paint Bomb has a power of 3', () => { expect(R).toBe(3); });
  it('a Paint Bomb fills its circle even when somebody who dies in it spills paint', () => { const m = arena(), u = add(m, 1, 'bigBucket', 9, 8); u.hp = 1; for (let k = 0; k < 3; k++) add(m, 1, 'droplets', 8 + k, 8); m.deploy(0, 'paintBomb', 9, 8); land(m); expect(u.dead).toBe(true); expect(circle(m, 9, 8, R, 0)).toBe(0); });
  it('a Paint Bomb fills its circle on varnish, among defenders and beside a tower', () => { const m = new Match({ seed: 3, decks: [[], []] }), w = m.towers(1)[0]; tough(add(m, 1, 'bigBucket', w.x, w.y + 2)); m.deploy(1, 'varnish', w.x, w.y); run(m, 1.5); m.deploy(0, 'paintBomb', w.x, w.y); land(m); expect(circle(m, w.x, w.y, R, 0)).toBe(0); });
  it('three bombs in a row all fill their circles, and the paint is still there ten seconds later', () => { const m = arena(), at = [[4, 5], [9, 9], [14, 4]]; for (const [x, y] of at) { m.deploy(0, 'paintBomb', x, y); land(m); expect(circle(m, x, y, R, 0)).toBe(0); } run(m, 10); for (const [x, y] of at) expect(circle(m, x, y, R, 0)).toBe(0); });
  for (const c of walkers.filter((c) => CARDS[c].damage && CARDS[c].targets !== 'buildings')) it(`${c}: every blow at the ground colors a tile, even well-defended ground`, () => {
const m = arena(); m.guardAt = () => RULES.siege.guardMax; add(m, 0, c, 9, 15.2); let blows = 0;
    run(m, 12, (es) => { for (const e of es) if ((e.type === 'pound' && !e.unit.def.projectile) || (e.type === 'land' && e.shot.tile)) { blows++; expect(e.taken).toBeGreaterThan(0); } }); expect(blows).toBeGreaterThan(0);
  });
});
