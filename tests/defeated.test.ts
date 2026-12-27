import { describe, expect, it } from 'vitest';
import { CARD_IDS, CARDS, DECKS, RULES, type CardId } from '../src/data';
import { Bot } from '../src/sim/bot';
import { DT, Match } from '../src/sim/match';
import type { Unit } from '../src/sim/types';

/** Whoever is defeated deals no more damage. Only what happens by dying itself, an explosion, may still hurt, and only once. */
const arena = (seed = 4) => new Match({ seed, decks: [[], []], endless: true });
const add = (m: Match, side: 0 | 1, c: CardId, x: number, y: number) => { const us = m.deploy(side, c, x, y); us.forEach((u) => (u.deploy = 0)); return us; };
const tough = (u: Unit) => { u.hp = u.maxHp = 1e6; return u; };
const slay = (m: Match, u: Unit, by: Unit) => (m as any).queueDamage(u, 1e9, by.side, by.card, 'normal', by);
const mute = (u: Unit) => { u.def = { ...u.def, damage: 0, power: undefined }; u.damage = 0; return u; };
const P = (c: CardId) => CARDS[c].power, explodes = (c: CardId) => !!P(c)?.blast || P(c)?.type === 'detonate';
const fighters = CARD_IDS.filter((c) => CARDS[c].kind !== 'spell' && !CARDS[c].tower && CARDS[c].damage > 0);

describe('a defeated opponent deals no more damage', () => {
  for (const c of fighters) it(c, () => {
    let fought = 0;
    // Cut the fight short at many different moments: before, during and right after a blow, with shots in the air and fires burning.
    for (let cut = 0; cut < 75; cut += 1) {
      const m = arena(cut + 1), foes = add(m, 1, c, 9, CARDS[c].minRange ? 9 : 12.4), me = mute(tough(add(m, 0, CARDS[c].targets === 'buildings' ? 'fountain' : 'bigBucket', 9, 15)[0])); foes.forEach(tough); let hits = 0;
      for (let i = 0; i < 45 + cut * (CARDS[c].minRange ? 3 : 1); i++) { m.step(); hits += m.events.filter((e) => e.type === 'damage' && e.unit === me).length; }
      if (hits || m.shots.length) fought++;
      // Everything on the other side goes at once, summoned helpers included.
      for (const u of m.units.filter((q) => q.side === 1)) { u.maxHp = 100; u.hp = 50; u.shieldUntil = u.coatUntil = 0; if (P(u.card)?.type === 'shell') u.def = { ...u.def, power: undefined }; u.readyAt = 1e9; u.spilled ||= !explodes(u.card); slay(m, u, me); }
      m.step(); expect(m.units.filter((u) => u.side === 1 && u.card === c && !u.copy)).toHaveLength(0); expect(m.shots.filter((s) => s.side === 1)).toHaveLength(0);
      const hp = me.hp; let after = 0; for (let i = 0; i < 6 / DT; i++) { for (const u of m.units) if (u.side === 1) u.damage = 0; m.step(); after += m.events.filter((e) => e.type === 'damage' && e.unit === me && e.amount > 0).length; if (i === 100 && !explodes(c)) expect(me.hp, `${c} ${cut}`).toBe(hp); }
      expect(after, `${c}, cut at ${cut}`).toBeLessThanOrEqual(explodes(c) ? foes.length : 0); expect(me.target === null || !me.target.dead).toBe(true); expect(me.dead).toBe(false);
    }
    expect(fought).toBeGreaterThan(0);
  });
});

describe('details of a defeat', () => {
  it('a fire goes out with the one who lit it', () => {
    const c = fighters.filter((q) => P(q)?.type === 'ignite'); expect(c.length).toBeGreaterThan(0);
    for (const q of c) { const m = arena(), f = tough(add(m, 1, q, 9, 12.4)[0]), me = mute(tough(add(m, 0, 'bigBucket', 9, 15)[0])); for (let i = 0; i < 300 && !me.fire; i++) m.step(); expect(me.fire).toBeTruthy(); slay(m, f, me); m.step(); m.step(); expect(me.fire).toBe(null); }
  });
  it('a fallen tower takes its shells with it', () => {
    const m = new Match({ seed: 3, decks: [DECKS.starter, DECKS.starter] }), t = m.towers(1)[0], me = mute(tough(add(m, 0, 'bigBucket', t.x, t.y + 3.5)[0])); for (let i = 0; i < 300 && !m.shots.some((s) => s.from === t.id); i++) m.step();
    expect(m.shots.some((s) => s.from === t.id)).toBe(true); slay(m, t, me); m.step(); expect(m.shots.some((s) => s.from === t.id)).toBe(false);
  });
  it('two last blows in the same instant: the first one counts, and somebody is left standing', () => {
    for (const seed of [1, 2]) { const m = arena(seed), a = add(m, 0, 'bristle', 9, 15)[0], b = add(m, 1, 'bristle', 9, 14)[0]; a.hp = b.hp = 5; slay(m, a, b); slay(m, b, a); m.step(); expect([a.dead, b.dead]).toEqual([true, false]); expect(b.hp).toBeGreaterThan(4); }
  });
  it('the winner keeps its health for a few seconds, then lives on as always', () => {
    const m = arena(), a = add(m, 0, 'bristle', 9, 15)[0], b = add(m, 1, 'bristle', 9, 14)[0]; a.hp = 20; a.target = b; slay(m, b, a); m.step(); const hp = a.hp; expect(a.dead).toBe(false);
    for (let i = 0; i < (RULES.movement.victoryCalmSec - 0.2) / DT; i++) m.step(); expect(a.hp).toBe(hp); for (let i = 0; i < 1 / DT; i++) m.step(); expect(a.hp).toBeLessThan(hp);
  });
  it('spells still land after everybody on their side is gone', () => { const m = arena(), t = tough(add(m, 1, 'bigBucket', 9, 12)[0]); m.deploy(0, 'paintBomb', 9, 12); let hit = false; for (let i = 0; i < 90; i++) { m.step(); hit ||= m.events.some((e) => e.type === 'damage' && e.unit === t); } expect(hit).toBe(true); });
  it('explosions of the dying still happen', () => { for (const c of fighters.filter((q) => P(q)?.blast)) { const m = arena(), f = add(m, 1, c, 9, 13.6)[0], me = mute(tough(add(m, 0, 'bristle', 9, 15)[0])); slay(m, f, me); let n = 0; for (let i = 0; i < 5; i++) { m.step(); n += m.events.filter((e) => e.type === 'damage' && e.unit === me).length; } expect(n, c).toBeGreaterThan(0); } });
  it('in whole battles nobody is hurt by the dead, and two phones agree on every step', () => {
    for (let g = 0; g < 6; g++) {
      const make = () => { const d: [CardId[], CardId[]] = [DECKS.bot[g], DECKS.bot[(g + 5) % DECKS.bot.length]], m = new Match({ seed: g + 1, decks: d }); return { m, b: [new Bot(m, 0, 'hard', g + 1), new Bot(m, 1, 'hard', g + 9)] }; }, one = make(), two = make();
     
      while (!one.m.result) {
        for (const x of [one, two]) { x.b.forEach((b) => b.update()); x.m.step(); }
        const ids = new Set(one.m.units.map((u) => u.id)); for (const s of one.m.shots) expect(ids.has(s.from)).toBe(true); for (const u of one.m.units) { expect(u.hp).toBeGreaterThan(0); expect(!u.fire || u.fire.src).toBeTruthy(); expect(!u.target || !u.target.dead || u.target.hp === 0).toBe(true); }
        if (one.m.tick % 30 === 0) expect(one.m.units.map((u) => [u.id, u.hp, u.x, u.y])).toEqual(two.m.units.map((u) => [u.id, u.hp, u.x, u.y]));
      }
      expect(one.m.result).toEqual(two.m.result);
    }
  });
});
