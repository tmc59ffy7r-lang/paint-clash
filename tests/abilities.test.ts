import { describe, expect, it } from 'vitest';
import { CARD_IDS, CARDS, type CardId } from '../src/data';
import { DT, Match } from '../src/sim/match';
import type { SimEvent, Unit } from '../src/sim/types';

const arena = (seed = 4) => new Match({ seed, decks: [[], []], endless: true });
const add = (m: Match, side: 0 | 1, c: CardId, x: number, y: number) => { const us = m.deploy(side, c, x, y); us.forEach((u) => (u.deploy = 0)); return us[0]; };
const tough = (u: Unit) => { u.hp = u.maxHp = 1e6; return u; };
const still = (u: Unit) => { u.def = { ...u.def, speed: 0, damage: 0, power: undefined }; return u; };
const run = (m: Match, sec: number, each?: (e: SimEvent[]) => void) => { for (let t = 0; t < sec; t += DT) { m.step(); each?.(m.events); } };
const hits = (m: Match, sec: number, on: Unit) => { const out: number[] = []; run(m, sec, (es) => { for (const e of es) if (e.type === 'damage' && e.unit === on) out.push(e.amount); }); return out; };

describe('powers do something in an ordinary fight', () => {
  it('Royal Griffin placed on empty ground crashes down on its first enemy, and again later', () => {
    const m = arena(), g = m.deploy(0, 'royalGriffin', 9, 19)[0], a = tough(still(add(m, 1, 'bristle', 9, 13))), b = tough(still(add(m, 1, 'bristle', 10.4, 13))); let crashes = 0, stunned = false;
    run(m, 14, (es) => { g.hp = g.maxHp; if (es.some((e) => e.type === 'magic' && e.kind === 'landing' && m.units.some((u) => u.side === 1 && u.stunUntil > m.time))) { crashes++; stunned ||= a.stunUntil > m.time && b.stunUntil > m.time; } });
    expect(crashes).toBeGreaterThanOrEqual(2); expect(stunned).toBe(true); expect(b.hp).toBeLessThan(1e6 - CARDS.royalGriffin.power!.amount! + 1);
  });
  it('a catch of the Angler cannot bite straight back', () => { const m = arena(); tough(add(m, 0, 'angler', 9, 16)); const e = tough(add(m, 1, 'bristle', 9, 11.5)); let held = 0; run(m, 4, (es) => { if (es.some((q) => q.type === 'reel')) { expect(e.stunUntil).toBeGreaterThan(m.time); held++; } }); expect(held).toBeGreaterThan(0); });
  it('Star Weaver sends all three stars at a lone character, but only one at a tower', () => {
    let m = arena(); add(m, 0, 'starWeaver', 9, 16); const h = hits(m, 1.6, tough(still(add(m, 1, 'bristle', 9, 12)))); expect(h.length).toBe(3); expect(h[1]).toBeLessThan(h[0]);
    m = new Match({ seed: 1, decks: [[], []], endless: true }); const w = m.towers(1)[0]; if (w) { add(m, 0, 'starWeaver', w.x, w.y + 5); let n = 0, k = 0; run(m, 6, (es) => { for (const e of es) { if (e.type === 'shoot' && e.shot.card === 'starWeaver' && e.shot.target === w) n++; if (e.type === 'strike' && e.unit.card === 'starWeaver' && e.target === w) k++; } }); expect(n).toBe(k); }
  });
  it('Stormcaller strikes a lone enemy twice, and a group once each', () => {
    let m = arena(); add(m, 0, 'stormcaller', 9, 16); expect(hits(m, 1.6, tough(still(add(m, 1, 'bristle', 9, 12)))).length).toBe(2);
    m = arena(); add(m, 0, 'stormcaller', 9, 16); add(m, 1, 'bristle', 10, 12); const a = tough(still(m.units.find((u) => u.card === 'bristle')!)); tough(still(add(m, 1, 'bristle', 8.6, 12))); expect(hits(m, 1.6, a).length).toBe(1);
  });
  it('the shield of the Shield Badger stops part of what it takes over', () => {
    const lost = (guard: boolean) => { const m = arena(), f = tough(still(add(m, 0, 'bristle', 9, 17))), g = guard ? tough(add(m, 0, 'shieldBadger', 11, 18.2)) : null; if (g) g.def = { ...g.def, speed: 0, damage: 0 }; const n = tough(add(m, 1, 'needle', 9, 12)); n.def = { ...n.def, speed: 0 }; f.calmUntil = 1e9; if (g) g.calmUntil = 1e9; n.target = f; run(m, 5, () => { expect(n.target).toBe(f); }); return 1e6 - f.hp + (g ? 1e6 - g.hp : 0); };
    expect(lost(true)).toBeLessThan(lost(false) * 0.85);
  });
  for (const c of ['frostling', 'starWeaver'] as CardId[]) it(`${c}: a Tank in the way takes the shot`, () => { const m = arena(), t = tough(still(add(m, 1, 'bigBucket', 9, 13.6))); add(m, 0, c, 9, 16.5); expect(hits(m, 2, t).length).toBeGreaterThan(0); });
  it('a snowball that a Tank catches still bursts and slows everybody around it', () => {
    const m = arena(), tank = tough(still(add(m, 1, 'bigBucket', 9, 13))), back = tough(still(add(m, 1, 'popper', 9, 11.9))), s = add(m, 0, 'frostling', 9, 16.4); s.def = { ...s.def, speed: 0 }; let caught = false;
    run(m, 3, () => { s.target = back; for (const q of m.shots) q.target = q.target === tank ? tank : back; caught ||= m.events.some((e) => e.type === 'land' && e.blocked); });
    expect(caught).toBe(true); expect(tank.slowUntil).toBeGreaterThan(0); expect(back.slowUntil).toBeGreaterThan(0); expect(back.hp).toBeLessThan(1e6);
  });
  it('the pool of the Fountain wears down whoever stands in it, but not flyers', () => { const lost = (c: CardId) => { const m = arena(), f = add(m, 0, 'fountain', 9, 15); f.def = { ...f.def, damage: 0 }; const e = tough(still(add(m, 1, c, 9, 13))); e.calmUntil = 1e9; run(m, 12); return 1e6 - e.hp; }; expect(lost('bristle')).toBeGreaterThan(50); expect(lost('paperPlane')).toBeLessThan(1); });
  it('Mirror Idol also answers a boomerang', () => { const m = arena(); tough(add(m, 1, 'mirrorIdol', 9, 12)); const l = tough(add(m, 0, 'boomerangLynx', 9, 15.5)); let back = 0; run(m, 4, (es) => { back += es.filter((e) => e.type === 'magic' && e.kind === 'reflect').length; }); expect(back).toBeGreaterThan(0); expect(l.hp).toBeLessThan(1e6); });
});

describe('Bristle is an ordinary card', () => {
  /** What is left of both, in energy, after a fair meeting. */
  const trade = (a: CardId, b: CardId) => { let v = 0; for (let i = 0; i < 6; i++) { const s = (i % 2) as 0 | 1, m = arena(i); m.deploy(s, a, 6 + i, s ? 11 : 17); m.deploy((1 - s) as 0 | 1, b, 6.4 + i, s ? 17 : 11);
    const left = (q: number, c: CardId) => Math.min(1, m.units.filter((u) => u.side === q && !u.dead && !u.def.tower).reduce((n, u) => n + u.hp / u.maxHp, 0) / CARDS[c].count) * CARDS[c].cost; run(m, 14, () => {}); v += CARDS[b].cost - left(1 - s, b) - (CARDS[a].cost - left(s, a)); } return v / 6; };
  it('the legendary fighters who cost more beat it one against one', () => { for (const c of ['starWeaver', 'stormcaller', 'royalGriffin', 'inkwyrm', 'phoenix', 'slagheart'] as CardId[]) expect(trade(c, 'bristle'), c).toBeGreaterThan(0); });
  it('it neither beats nor loses to nearly everybody', () => { const foes = CARD_IDS.filter((c) => CARDS[c].kind === 'unit' && c !== 'bristle' && CARDS[c].targets !== 'buildings' && CARDS[c].hits), w = foes.filter((c) => trade('bristle', c) > 0.3).length; expect(w).toBeGreaterThan(foes.length * 0.2); expect(w).toBeLessThan(foes.length * 0.6); });
});
