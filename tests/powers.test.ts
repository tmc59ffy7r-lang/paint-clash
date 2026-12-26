import { describe, expect, it } from 'vitest';
import { CARDS, type CardId } from '../src/data';
import { DT, Match } from '../src/sim/match';
import type { SimEvent, Unit } from '../src/sim/types';

const arena = () => new Match({ seed: 4, decks: [[], []], endless: true });
const add = (m: Match, side: 0 | 1, c: CardId, x: number, y: number) => { const us = m.deploy(side, c, x, y); us.forEach((u) => (u.deploy = 0)); return us; };
const tough = (u: Unit) => { u.hp = u.maxHp = 1e6; return u; };
const run = (m: Match, sec: number, each?: (e: SimEvent[]) => void) => { for (let t = 0; t < sec; t += DT) { m.step(); each?.(m.events); m.events = []; } };

describe('the newest powers', () => {
  it('Fizz goes off once, hurts everybody around it and is gone', () => {
    const m = arena(), [f] = add(m, 0, 'fizz', 9, 14), foes = add(m, 1, 'quills', 9, 12.4).map(tough); let blasts = 0;
    run(m, 4, (e) => { blasts += e.filter((q) => q.type === 'blast').length; }); expect(blasts).toBe(1); expect(f.dead).toBe(true); for (const u of foes) expect(u.maxHp - u.hp).toBeGreaterThan(CARDS.fizz.damage * 0.9);
  });
  it('no single hit gets more than the limit through the shell', () => {
    const m = arena(), [s] = add(m, 0, 'shellback', 9, 14); tough(add(m, 1, 'needle', 9, 9)[0]); const max = CARDS.shellback.power!.amount!; let hits = 0;
    run(m, 6, (e) => { for (const q of e) if (q.type === 'damage' && q.unit === s) { hits++; expect(q.amount).toBeLessThanOrEqual(max); } }); expect(hits).toBeGreaterThan(1);
  });
  it('a Grumbler gets faster only after the other one fell', () => {
    const m = arena(), [a, b] = add(m, 0, 'grumblers', 9, 18); run(m, 0.5); expect(b.haste && m.time < b.hasteUntil).toBeFalsy();
    a.hp = 1; add(m, 1, 'needle', 9, 14); run(m, 4); expect(a.dead).toBe(true); expect(b.haste).toBe(CARDS.grumblers.power!.haste);
  });
  it('Wildtusk strikes faster when hurt', () => {
    const blows = (share: number) => { const m = arena(), [w] = add(m, 0, 'wildtusk', 9, 14).map(tough); tough(add(m, 1, 'fountain', 9, 12)[0]); let n = 0; run(m, 8, (e) => { w.hp = w.maxHp * share; n += e.filter((q) => q.type === 'strike' && q.unit === w).length; }); return n; };
    expect(blows(0.1)).toBeGreaterThan(blows(1) * 1.4);
  });
  it('a spark jumps on, but only to enemies close by', () => {
    const m = arena(); add(m, 0, 'stormcaller', 9, 16); const near = add(m, 1, 'quills', 9, 12).map(tough), far = tough(add(m, 1, 'popper', 2, 5)[0]); far.deploy = 1e9; let jumps = 0;
    run(m, 4, (e) => { for (const q of e) if (q.type === 'chain') { jumps++; expect(q.path.length).toBeLessThanOrEqual(1 + CARDS.stormcaller.power!.jumps!); } }); expect(jumps).toBeGreaterThan(0); expect(near.every((u) => u.hp < u.maxHp)).toBe(true); expect(far.hp).toBeGreaterThan(far.maxHp * 0.99);
  });
  it('the Angler pulls light characters closer and leaves heavy ones', () => {
    const pulls = (c: CardId) => { const m = arena(); add(m, 0, 'angler', 9, 16); tough(add(m, 1, c, 9, 11)[0]); let n = 0; run(m, 4, (e) => { n += e.filter((q) => q.type === 'reel').length; }); return n; };
    expect(pulls('popper')).toBeGreaterThan(0); expect(pulls('bigBucket')).toBe(0);
  });
  it('the Ink Cloud hurts many times and takes no ground', () => {
    const m = arena(), foe = tough(add(m, 1, 'fountain', 9, 9)[0]); foe.damage = 0; const before = m.counts[0]; m.deploy(0, 'inkCloud', 9, 9); run(m, 9); expect(foe.maxHp - foe.hp).toBeGreaterThan(CARDS.inkCloud.spell!.damage! * 6); expect(m.counts[0]).toBeLessThanOrEqual(before);
  });
  it('the Falling Star stuns whoever it hits', () => {
    const m = arena(), foe = tough(add(m, 1, 'bristle', 9, 9)[0]); m.deploy(0, 'fallingStar', 9, 9); let stunned = false; run(m, 2.2, () => { stunned ||= m.time < foe.stunUntil; }); expect(stunned).toBe(true);
  });
});
