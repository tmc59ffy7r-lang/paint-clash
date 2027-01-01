import { describe, expect, it } from 'vitest';
import { CARD_IDS, CARDS, CLASSES, DECKS, RULES, type CardId } from '../src/data';
import { COLS, DT, Match, ROWS, TILES } from '../src/sim/match';
import { Bot } from '../src/sim/bot';
import type { Unit } from '../src/sim/types';
import { playGame } from '../tools/lib';

const deck = DECKS.starter;
const fresh = (endless = true) => new Match({ seed: 3, decks: [deck, deck], keepOrder: true, endless });
const run = (m: Match, sec: number) => { for (let t = 0; t < sec; t += DT) m.step(); };
const fill = (m: Match, side: 0 | 1, share: number) => { const n = Math.round(TILES * share); for (let i = 0; i < TILES; i++) m.grid[side === 0 ? TILES - 1 - i : i] = i < n ? side : side === 0 ? 1 : 0; m.hold.fill(1); m.counts = side === 0 ? [n, TILES - n] : [TILES - n, n]; };
/** One fatal blow from side 0. */
const hit = (m: Match, u: Unit) => { u.hp = 1; (m as any).queueDamage(u, 99, 1 - u.side, 'bristle'); m.step(); };
const freeze = (u: Unit) => { u.deploy = 1e9; return u; };

describe('match rules', () => {
  it('starts half and half on an 18 x 28 grid', () => { const m = fresh(); expect([COLS, ROWS]).toEqual([18, 28]); expect(m.share(0)).toBe(0.5); expect(m.owner(9, 27)).toBe(0); expect(m.owner(9, 0)).toBe(1); });
  it('energy: starts at 5, gains 1 per 2s, stops at 10', () => { const m = fresh(); run(m, 2); expect(m.players[0].energy).toBeCloseTo(6, 1); run(m, 20); expect(m.players[0].energy).toBe(10); });
  it('energy doubles in the last stretch', () => { const m = fresh(false); m.time = RULES.match.lengthSec - RULES.match.fastEnergyLastSec - 1; const a = m.energyRate(0); run(m, 2); expect(m.phase).toBe('fast'); expect(m.energyRate(0)).toBeCloseTo(a * 2); });
  it('comeback bonus scales from 40% territory up to +30%', () => { const m = fresh(); fill(m, 0, 0.41); expect(m.comebackBonus(0)).toBe(0); fill(m, 0, 0.33); expect(m.comebackBonus(0)).toBeCloseTo(0.15, 1); fill(m, 0, 0.12); expect(m.comebackBonus(0)).toBeCloseTo(0.3); });
  it('hand of 4, played card goes to the back of the cycle', () => { const m = fresh(); const p = m.players[0], next = p.queue[0], card = p.hand[0]; expect(m.play(0, 0, 9, 20)).toBe(true); expect(p.hand.length).toBe(4); expect(p.hand[0]).toBe(next); expect(p.queue[3]).toBe(card); expect(p.energy).toBe(5 - CARDS[card].cost); });
  it('characters and buildings only on own color, spells anywhere', () => { const m = fresh(); expect(m.canPlace(0, 'bristle', 9, 5)).toBe(false); expect(m.canPlace(0, 'fountain', 9, 5)).toBe(false); expect(m.canPlace(0, 'paintBomb', 9, 5)).toBe(true); expect(m.canPlace(0, 'bristle', 9, 20)).toBe(true); expect(m.canPlace(0, 'paintBomb', -1, 5)).toBe(false); });
  it('cannot play without enough energy', () => { const m = fresh(); m.players[0].energy = 1; expect(m.play(0, 0, 9, 20)).toBe(false); });
  it('two towers per side, mirrored, and never on a lesson or demo field', () => { const m = fresh(false); expect(m.towers(0).length).toBe(2); expect(m.towers(1).length).toBe(2); for (const u of m.towers(0)) expect(m.towers(1).some((q) => q.x === COLS - u.x && q.y === ROWS - u.y)).toBe(true); expect(fresh().units.length).toBe(0); expect(CARD_IDS).not.toContain('tower'); });
  it('both enemy towers down wins at once, one is not enough', () => { const m = fresh(false), [a, b] = m.towers(1); hit(m, a); expect(m.towers(1).length).toBe(1); expect(m.result).toBeNull(); hit(m, b); expect(m.result).toMatchObject({ winner: 0, takeover: true, towers: [2, 0] }); });
  it('ground alone does not win while towers stand', () => { const m = fresh(false); fill(m, 0, 0.97); run(m, 1); expect(m.result).toBeNull(); });
  it('time out: more towers standing wins, whatever the ground', () => { const m = fresh(false); hit(m, m.towers(1)[0]); fill(m, 1, 0.7); m.time = RULES.match.lengthSec - 0.01; m.step(); expect(m.result).toMatchObject({ winner: 0, takeover: false, towers: [2, 1] }); });
  it('equal towers: overtime melts them, faster where the enemy holds more ground, and the next to fall decides', () => { const m = fresh(false); m.time = RULES.match.lengthSec - 0.01; m.step(); expect(m.phase).toBe('overtime'); fill(m, 0, 0.6); run(m, 31); expect(m.result).toMatchObject({ winner: 0, overtime: true }); });
  it('a perfectly even overtime is a draw', () => { const m = fresh(false); m.time = RULES.match.lengthSec - 0.01; run(m, 31); expect(m.result!.winner).toBeNull(); });
  it('ground under a tower cannot be taken until it falls, then the area goes to the attacker', () => { const m = fresh(false), u = m.towers(1)[0], before = m.counts[0]; m.pressure(0, 'bristle', u.x, u.y, 1, 99, 0); expect(m.owner(u.x, u.y)).toBe(1); hit(m, u); expect(m.owner(u.x, u.y)).toBe(0); expect(m.counts[0]).toBeGreaterThan(before + 20); });
  it('towers shoot at walkers and flyers in reach, and only then', () => { for (const c of ['bristle', 'paperPlane'] as CardId[]) { const m = fresh(false), t = m.towers(1)[0], u = freeze(m.deploy(0, c, t.x, t.y + 4)[0]); run(m, 4); expect(u.hp, c).toBeLessThan(u.maxHp); } const m = fresh(false), far = freeze(m.deploy(0, 'bristle', 9, 24)[0]); run(m, 4); expect(far.hp).toBe(far.maxHp); });
  it('fighters turn from a tower to a defender next to them', () => { const m = fresh(false), t = m.towers(1)[0], u = m.deploy(0, 'bristle', t.x, t.y + 1.7)[0]; u.deploy = 0; u.hp = u.maxHp = 1e6; run(m, 1.5); expect(u.target).toBe(t); const e = m.deploy(1, 'sponge', t.x + 0.3, t.y + 3.2)[0]; e.deploy = 0; run(m, 1.5); expect(u.target).toBe(e); });
  it('own ground is 15% faster, enemy ground is a slog', () => { expect(RULES.ground.ownSpeed).toBe(1.15); const m = fresh(), u = m.deploy(0, 'popper', 9, 5)[0]; u.deploy = 0; m.lockUntil.fill(1e9); run(m, 1.5); expect(u.mired).toBe(true); expect(Math.hypot(u.vx, u.vy)).toBeCloseTo(CARDS.popper.speed * RULES.ground.enemySpeed, 1); });
  it('same seed gives exactly the same match', () => { const a = playGame(77, [deck, DECKS.bot[1]]), b = playGame(77, [deck, DECKS.bot[1]]); expect(a.match.result).toEqual(b.match.result); expect([...a.match.grid]).toEqual([...b.match.grid]); });
});

describe('cards', () => {
  it('has 80 cards with relationships that point at real cards', () => { expect(CARD_IDS.length).toBe(80); for (const c of CARD_IDS) { expect(CARDS[c].strong.length && CARDS[c].weak.length && CARDS[c].partners.length).toBeTruthy(); for (const k of [...CARDS[c].strong, ...CARDS[c].weak, ...CARDS[c].partners]) expect(CARDS[k], `${c} -> ${k}`).toBeTruthy(); } });
  it('Bristle: third hit sweeps several enemies and paints', () => { const m = fresh(); m.deploy(0, 'bristle', 9, 14.6)[0].deploy = 0; for (const x of [8.2, 9, 9.8]) { const f = freeze(m.deploy(1, 'bigBucket', x, 13)[0]); f.hp = f.maxHp = 1e6; } let sweeps = 0, most = 0; for (let i = 0; i < 6 / DT; i++) { m.step(); if (m.events.some((e) => e.type === 'strike' && e.sweep)) { sweeps++; most = Math.max(most, m.events.filter((e) => e.type === 'damage').length); } } expect(sweeps).toBeGreaterThan(0); expect(most).toBeGreaterThan(1); });
  it('Droplets: six units, each leaves a splat', () => { const m = fresh(), us = m.deploy(0, 'droplets', 9, 10); expect(us.length).toBe(6); const before = m.counts[0]; m.deploy(1, 'paintBomb', 9, 10); run(m, 1.1); expect(us.every((u) => u.dead)).toBe(true); expect(m.counts[0]).toBeGreaterThanOrEqual(before); });
  it('Big Bucket: spills paint in a radius of 3 on death', () => { const m = fresh(), u = freeze(m.deploy(0, 'bigBucket', 9, 7)[0]); u.hp = 1; const before = m.counts[0]; m.deploy(1, 'frostCan', 9, 7); run(m, 1.1); expect(u.dead).toBe(true); expect(m.counts[0] - before).toBeGreaterThan(20); });
  it('Popper: splash hits several, paints, and ignores flyers', () => { const m = fresh(); m.deploy(0, 'popper', 9, 17)[0].deploy = 0; const foes = [8.5, 9.5].map((x) => freeze(m.deploy(1, 'bristle', x, 14)[0])), fly = freeze(m.deploy(1, 'paperPlane', 9, 14)[0]); run(m, 3); expect(foes.every((f) => f.hp < f.maxHp)).toBe(true); expect(fly.hp).toBe(fly.maxHp); });
  it('Needle: hits flyers and leaves a line of paint', () => { const m = fresh(); m.deploy(0, 'needle', 9, 14.5)[0].deploy = 0; const t = freeze(m.deploy(1, 'paperPlane', 9, 9)[0]); const before = m.counts[0]; run(m, 1.3); expect(t.dead).toBe(true); expect(m.counts[0] - before).toBeGreaterThanOrEqual(4); });
  it('Roller: rams after a run-up, rolls on after a knock-out, stops at whoever survives', () => {
    const go = (c: CardId, hp: number) => { const m = fresh(), r = m.deploy(0, 'roller', 9, 21)[0]; r.deploy = 0; r.hp = r.maxHp = 1e6; const e = freeze(m.deploy(1, c, 9, 15)[0]); e.hp = e.maxHp = hp; let first = 0; for (let i = 0; i < 5 / DT; i++) { m.step(); for (const q of m.events) if (!first && q.type === 'damage' && q.unit === e) first = q.amount; } return { y: r.y, first }; };
    const p = CARDS.roller.power!, weak = go('needle', 100), alive = go('needle', 1e6), heavy = go('bristle', 1e6);
    expect(weak.y).toBeLessThan(15); expect(alive.y).toBeGreaterThan(12.5); expect(alive.first).toBe(Math.round(Math.round(CARDS.roller.damage * p.ram!) * CLASSES.melee.vsRanged)); expect(heavy.y).toBeGreaterThan(15); expect(heavy.first).toBe(Math.round(CARDS.roller.damage * p.ram! * p.vsHeavy!));
  });
  it('Varnish: shields friends in the circle', () => { const m = fresh(), u = freeze(m.deploy(0, 'bristle', 9, 18)[0]); u.hp = u.maxHp = 1e5; m.deploy(0, 'varnish', 9, 18); run(m, 0.3); m.deploy(1, 'paintBomb', 9, 18); run(m, 1.2); expect(1e5 - u.hp).toBe(Math.round(CARDS.paintBomb.spell!.damage! * (1 - CARDS.varnish.spell!.shield!))); });
  it('Sponge: heals 15 per absorbed tile', () => { const m = fresh(), u = m.deploy(0, 'sponge', 9, 14.5)[0]; u.deploy = 0; u.hp = 300; run(m, 4); expect(u.absorbed).toBeGreaterThan(5); expect(u.hp).toBeGreaterThan(300); });
  it('Paper Plane: melee cannot touch it', () => { const m = fresh(), p = freeze(m.deploy(0, 'paperPlane', 9, 14)[0]); for (const c of ['bristle', 'droplets', 'sponge', 'bigBucket', 'roller'] as CardId[]) m.deploy(1, c, 9, 12); run(m, 6); expect(p.hp).toBe(p.maxHp); });
  it('Fountain: spreads paint and lasts 25 seconds', () => { const m = fresh(), u = m.deploy(0, 'fountain', 9, 14.2)[0]; const before = m.counts[0]; run(m, 23); expect(m.counts[0] - before).toBeGreaterThan(8); expect(u.dead).toBe(false); run(m, 5.2); expect(u.dead).toBe(true); });
  it('Varnish: own tiles cannot be repainted until it wears off', () => { const m = fresh(); m.deploy(0, 'varnish', 9, 16); run(m, 0.3); expect(m.pressure(1, 'bristle', 9, 17, 0.6, 9)).toBe(0); run(m, CARDS.varnish.spell!.duration!); expect(m.pressure(1, 'bristle', 9, 17, 0.6, 9)).toBeGreaterThan(0); });
  it('Paint Bomb: one second warning, then damage to ground and air', () => { const m = fresh(), g = freeze(m.deploy(1, 'bristle', 9, 8)[0]), f = freeze(m.deploy(1, 'paperPlane', 9, 8)[0]); m.deploy(0, 'paintBomb', 9, 8); run(m, 0.9); expect(g.hp).toBe(g.maxHp); run(m, 0.2); expect(g.hp).toBe(g.maxHp - CARDS.paintBomb.spell!.damage!); expect(f.hp).toBeLessThan(f.maxHp); });
  it('Frost Can: slows movement by 40% for a while', () => { const go = (frost: boolean) => { const m = fresh(), u = m.deploy(1, 'bristle', 9, 13)[0]; u.deploy = 0; if (frost) m.deploy(0, 'frostCan', 9, 13); run(m, 3.5); return Math.abs(m.counts[1] - 252); }; expect(go(true)).toBeLessThan(go(false)); });
  it('levels add 5% health and damage each', () => { const m = new Match({ seed: 1, decks: [deck, deck], levels: [{ bristle: 5 }, {}] }), u = m.deploy(0, 'bristle', 9, 20)[0]; expect(u.maxHp).toBe(Math.round(CARDS.bristle.hp * (1 + 4 * RULES.levels.bonusPerLevel))); expect(u.damage).toBe(Math.round(CARDS.bristle.damage * 1.2)); });
});

describe('behavior', () => {
  it('no character stays stuck or idle in real bot matches', () => {
    for (let s = 0; s < 6; s++) { const g = playGame(500 + s, [DECKS.bot[s % 4], DECKS.bot[(s + 1) % 4]]); expect(g.stuck, `seed ${500 + s}`).toBe(0); }
  });
  it('bot obeys energy and placement rules', () => { const m = new Match({ seed: 9, decks: [deck, deck] }), b = [new Bot(m, 0, 'easy', 1), new Bot(m, 1, 'hard', 2)]; while (!m.result) { b.forEach((x) => x.update()); for (const p of m.players) expect(p.energy).toBeGreaterThanOrEqual(-1e-6); m.step(); } expect(m.players[1].plays.length).toBeGreaterThan(m.time / 9); expect(m.players[1].energySpent).toBeLessThanOrEqual(5 + m.time); });
});

describe('pointing at the opponent\'s ground', () => {
  it('lands straight behind the finger, on the own side of the border', () => { const m = fresh(); for (const y of [1, 6, 13]) { const at = m.homeSpot(0, 'bristle', 5.5, y)!; expect(at[0]).toBeCloseTo(5.5); expect(at[1]).toBeCloseTo(14.2); } expect(m.homeSpot(1, 'bristle', 5.5, 24)![1]).toBeCloseTo(13.8, 0); });
  it('own ground and spells stay exactly where the finger is', () => { const m = fresh(); expect(m.homeSpot(0, 'bristle', 5.3, 20.4)).toEqual([5.3, 20.4]); expect(m.homeSpot(0, 'paintBomb', 5.3, 3.1)).toEqual([5.3, 3.1]); });
  it('only looks straight down: closer ground beside or above the finger does not count', () => {
    const m = fresh(); m.grid.fill(1); m.grid[10 * COLS + 9] = m.grid[13 * COLS + 10] = m.grid[14 * COLS + 8] = m.grid[24 * COLS + 9] = 0; const at = m.homeSpot(0, 'bristle', 9.5, 13)!;
    expect(at[0]).toBeCloseTo(9.5); expect(Math.floor(at[1])).toBe(24); });
  it('nothing below in that column: the closest column beside it, still below the finger', () => { const m = fresh(); m.grid.fill(1); m.grid[10 * COLS + 9] = m.grid[20 * COLS + 11] = 0; const at = m.homeSpot(0, 'bristle', 9.5, 13)!; expect([Math.floor(at[0]), Math.floor(at[1])]).toEqual([11, 20]); });
  it('a building goes below another building, never onto it', () => { const m = fresh(); m.deploy(0, 'fountain', 9, 14.8); const at = m.homeSpot(0, 'fountain', 9, 4)!; expect(m.canPlace(0, 'fountain', at[0], at[1])).toBe(true); expect(at[1]).toBeLessThan(18); });
  it('whatever the ground looks like, the answer can be played', () => { const m = fresh(); let n = 7; const rnd = () => (n = (n * 48271) % 2147483647) / 2147483647; for (let i = 0; i < TILES; i++) m.grid[i] = rnd() < 0.2 ? 0 : 1; for (let k = 0; k < 300; k++) for (const c of ['bristle', 'fountain'] as const) { const at = m.homeSpot(0, c, rnd() * COLS, rnd() * ROWS); if (at) expect(m.canPlace(0, c, at[0], at[1])).toBe(true); } });
  it('no own ground at all: nowhere to go', () => { const m = fresh(); m.grid.fill(1); expect(m.homeSpot(0, 'bristle', 9, 20)).toBeNull(); });
});
