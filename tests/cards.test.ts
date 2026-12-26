import { describe, expect, it } from 'vitest';
import { CARD_IDS, CARDS, type CardId } from '../src/data';
import { DT, Match, TILES } from '../src/sim/match';
import { canTarget } from '../src/sim/targeting';
import type { SimEvent, Unit } from '../src/sim/types';

const arena = (seed = 4) => new Match({ seed, decks: [[], []], endless: true });
const add = (m: Match, side: 0 | 1, c: CardId, x: number, y: number) => { const us = m.deploy(side, c, x, y); us.forEach((u) => (u.deploy = 0)); return us[0]; };
const tough = (u: Unit) => { u.hp = u.maxHp = 1e6; return u; };
const run = (m: Match, sec: number, each?: (e: SimEvent[]) => void) => { for (let t = 0; t < sec; t += DT) { m.step(); each?.(m.events); } };
const fighters = CARD_IDS.filter((c) => CARDS[c].kind !== 'spell' && CARDS[c].damage > 0), all = CARD_IDS.filter((c) => CARDS[c].kind !== 'spell');

describe('one targeting rule for every card', () => {
  for (const c of fighters) it(`${c} (${CARDS[c].targets}) only ever attacks what its card says`, () => {
    let hits = 0;
    for (const foe of all) { const m = arena(), a = tough(add(m, 0, c, 9, 16)), t = tough(add(m, 1, foe, 9, 12.5)); t.def = { ...t.def, power: undefined }; run(m, 7, (es) => { for (const e of es) { if (e.type === 'damage' && e.unit === t && !canTarget(a.def, t.def)) throw new Error(`${c} hurt ${foe}`); if (e.type === 'attack' && e.unit === a) { expect(canTarget(a.def, e.unit.target!.def), foe).toBe(true); hits++; } } if (a.target) expect(canTarget(a.def, a.target.def)).toBe(true); }); }
    expect(hits).toBeGreaterThan(0);
  });
  it('keeps its target while a second enemy walks up behind it', () => {
    for (const c of ['needle', 'popper', 'bristle', 'frostling', 'slagheart'] as CardId[]) { const m = arena(), a = tough(add(m, 0, c, 9, 16)), t = tough(add(m, 1, 'bigBucket', 9, 13.4)); t.deploy = 1e9; run(m, 1); expect(a.target, c).toBe(t); const late = tough(add(m, 1, 'sponge', 12, 13)); late.deploy = 1e9; run(m, 4, () => expect(a.target, c).toBe(t)); }
  });
});
describe('buildings stay where they are', () => { for (const c of CARD_IDS.filter((q) => CARDS[q].kind === 'building')) it(c, () => { const m = arena(), b = tough(add(m, 0, c, 9, 18)), x = b.x, y = b.y; add(m, 1, 'roller', 9, 12); add(m, 1, 'bigBucket', 8, 14); m.deploy(1, 'whirlpool', 9.6, 17); run(m, 10); expect([b.x, b.y]).toEqual([x, y]); }); });

describe('bombs always colour their whole area', () => {
  for (const c of CARD_IDS.filter((q) => CARDS[q].spell?.paints && CARDS[q].spell!.type === 'bomb')) it(`${c}: anywhere on the map, with and without defenders`, () => {
    const R = CARDS[c].spell!.radius;
    for (const [x, y] of [[9, 8], [1, 1], [17, 4], [0.5, 13.5], [9, 14], [17.5, 0.5], [9, 26]]) for (const guard of [false, true]) {
      const m = arena(); if (guard) tough(add(m, 1, 'fountain', Math.max(1, Math.min(17, x)), y)); let landed = false;
      for (let i = 0; i < 5 / DT && !landed; i++) { if (!i) m.deploy(0, c, x, y); m.step(); landed = m.events.some((e) => e.type === 'spellLand'); if (landed) for (let k = 0; k < TILES; k++) if (Math.hypot((k % 18) + 0.5 - x, Math.floor(k / 18) + 0.5 - y) <= R - 0.05) expect(m.grid[k], `${c} at ${x},${y} tile ${k}`).toBe(0); }
      expect(landed).toBe(true);
    }
  });
});

describe('special powers', () => {
  it('Wisp Keeper heals friends, never enemies', () => { const m = arena(), k = tough(add(m, 0, 'wispKeeper', 9, 18)), a = add(m, 0, 'bigBucket', 9, 17), e = tough(add(m, 1, 'bigBucket', 9, 12)); k.deploy = 0; a.hp = 200; e.hp = 5000; const h = a.hp; run(m, 1.2); expect(a.hp).toBeGreaterThan(h); expect(e.hp).toBeLessThanOrEqual(5000); });
  it('Digger comes up anywhere and cannot be hit on the way', () => { const m = arena(); m.players[0].hand[0] = 'digger'; m.players[0].energy = 10; expect(m.play(0, 0, 9, 4)).toBe(true); const d = m.units[0]; const g = tough(add(m, 1, 'needle', 9, 7)); run(m, 1); expect(d.hp).toBe(d.maxHp); expect(g.target).not.toBe(d); });
  it('Ink Mortar cannot hit somebody right beside it', () => { const m = arena(), b = tough(add(m, 0, 'inkMortar', 9, 18)); const e = tough(add(m, 1, 'bristle', 9, 16.8)); e.deploy = 1e9; run(m, 6); expect(e.hp).toBeGreaterThan(9e5); expect(b.windup).toBeLessThanOrEqual(0); });
  it('Chill Totem slows, Thornwall strikes back, Bubble Pit sends Droplets', () => {
    let m = arena(); add(m, 0, 'chillTotem', 9, 16); const s = tough(add(m, 1, 'bristle', 9, 13)); run(m, 0.5); expect(s.slowUntil).toBeGreaterThan(m.time);
    m = arena(); tough(add(m, 0, 'thornwall', 9, 16)); const a = tough(add(m, 1, 'bristle', 9, 14)); run(m, 4); expect(a.hp).toBeLessThan(1e6);
    m = arena(); add(m, 0, 'bubblePit', 9, 20); run(m, 3); expect(m.units.filter((u) => u.card === 'droplets' && u.side === 0).length).toBe(2);
  });
  it('Whirlpool gathers a crowd, Spark Jar stuns, War Paint speeds up', () => {
    let m = arena(); const us = [add(m, 1, 'bristle', 7, 10), add(m, 1, 'bristle', 11, 10)].map(tough); us.forEach((u) => (u.deploy = 1e9)); m.deploy(0, 'whirlpool', 9, 10); run(m, 2); expect(Math.abs(us[0].x - us[1].x)).toBeLessThan(2.6);
    m = arena(); const z = tough(add(m, 1, 'bristle', 9, 10)); m.deploy(0, 'sparkJar', 9, 10); run(m, 0.5); expect(z.stunUntil).toBeGreaterThan(m.time); expect(z.hp).toBeLessThan(1e6);
    m = arena(); const f = add(m, 0, 'bristle', 9, 18); f.hp = 100; m.deploy(0, 'warPaint', 9, 18); run(m, 0.5); expect(f.hasteUntil).toBeGreaterThan(m.time); expect(f.hp).toBeGreaterThan(100);
  });
});
