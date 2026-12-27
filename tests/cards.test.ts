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
  it('Shade leaps, hits much harder, and nobody can aim at it for a moment; a kill readies the next leap', () => {
    const p = CARDS.shade.power!, m = arena(), s = tough(add(m, 0, 'shade', 9, 17)), t = tough(add(m, 1, 'bristle', 9, 13)); t.def = { ...t.def, speed: 0 }; const hits: number[] = []; let gone = 0, aimed = 0, leapt = false;
    run(m, 5, (es) => { for (const e of es) { if (e.type === 'damage' && e.unit === t) hits.push(e.amount); if (e.type === 'strike' && e.unit === s && e.lunge) leapt = true; } if (s.cloakUntil > 0) { gone++; if (t.target === s) aimed++; } });
    expect(leapt).toBe(true); expect(Math.max(...hits)).toBeGreaterThan(Math.min(...hits) * 1.6); expect(gone * DT).toBeGreaterThan(p.sec! * 0.8); expect(aimed).toBeLessThan(4);
    const k = arena(), z = tough(add(k, 0, 'shade', 9, 17)); add(k, 1, 'needle', 9, 13.5).hp = 40; let ready = false; run(k, 4, (es) => { if (es.some((e) => e.type === 'death' && e.unit.card === 'needle')) ready = z.lungeCooldown <= 0 && z.cloakUntil > k.time; }); expect(ready).toBe(true);
  });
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

describe('cards about buildings', () => {
  it('Sticky Jam stops buildings and towers, nobody else', () => { const m = arena(), f = tough(add(m, 1, 'fountain', 9, 10)), b = tough(add(m, 1, 'bristle', 10, 10)); m.deploy(0, 'stickyJam', 9, 10); run(m, 1); expect(f.stunUntil).toBeGreaterThan(m.time); expect(b.stunUntil).toBeLessThanOrEqual(m.time); let shots = 0; tough(add(m, 0, 'bristle', 9, 12.5)); run(m, 3, (es) => { shots += es.filter((e) => e.type === 'shoot' && e.shot.from === f.id).length; }); expect(shots).toBe(0); });
  it('Stone Coat takes most of the damage off buildings only', () => { const hurt = (coat: boolean, c: CardId) => { const m = arena(), f = tough(add(m, 0, c, 9, 18)); f.deploy = c === 'bigBucket' ? 1e9 : 0; if (coat) m.deploy(0, 'stoneCoat', 9, 18); run(m, 0.6); f.hp = 1e5; m.deploy(1, 'sinker', 9, 18); run(m, 2.5); return 1e5 - f.hp; }; expect(hurt(true, 'fountain')).toBeLessThan(hurt(false, 'fountain') * 0.6); });
  it('Tinker Toad repairs buildings and leaves characters alone', () => { const m = arena(), f = add(m, 0, 'fountain', 9, 18), b = add(m, 0, 'bigBucket', 10, 18); f.hp = 200; b.hp = 200; b.deploy = 1e9; tough(add(m, 0, 'tinkerToad', 9, 19.5)); run(m, 3); expect(f.hp).toBeGreaterThan(230); expect(f.extraLife).toBeGreaterThan(0); expect(b.hp).toBeLessThanOrEqual(200); });
  it('Signal Bell hurries buildings, not characters', () => { const m = arena(), f = add(m, 0, 'fountain', 9, 18), b = add(m, 0, 'bristle', 10, 18); add(m, 0, 'signalBell', 8, 19); run(m, 2); expect(f.hasteUntil).toBeGreaterThan(m.time); expect(b.hasteUntil).toBeLessThanOrEqual(m.time); });
  it('Rust Moth makes its victim slower', () => { const m = arena(), f = tough(add(m, 1, 'inkMortar', 9, 10)); tough(add(m, 0, 'rustMoth', 9, 13)); run(m, 5); expect(f.rustUntil).toBeGreaterThan(m.time); });
  it('Straw Man draws everybody nearby', () => { const m = arena(), s = tough(add(m, 0, 'strawMan', 9, 16)), g = tough(add(m, 0, 'bigBucket', 9, 14.5)); g.deploy = 1e9; const e = tough(add(m, 1, 'bristle', 9, 13)); run(m, 2.5); expect(e.target).toBe(s); });
  it('Snap Jar is never attacked and snaps once, but not under flyers', () => {
    let m = arena(), snaps = 0; const j = add(m, 0, 'snapJar', 9, 13.4), e = tough(add(m, 1, 'bristle', 9, 10)); run(m, 9, (es) => { for (const q of es) { if (q.type === 'snap') snaps++; if (q.type === 'damage') expect(q.unit).not.toBe(j); } }); expect(snaps).toBe(1); expect(e.hp).toBeLessThan(1e6); expect(m.units.includes(j) && !j.dead).toBe(false);
    m = arena(); const k = add(m, 0, 'snapJar', 9, 16); add(m, 1, 'paperPlane', 9, 15.5).deploy = 1.5; run(m, 1.4); expect(k.dead).toBe(false);
  });
  it('Trojan Duck lets two Grumblers out, and they never carry anybody', () => { const m = arena(), d = add(m, 0, 'trojanDuck', 9, 16); d.hp = 1; add(m, 1, 'needle', 9, 12); let most = 0; run(m, 4, () => { most = Math.max(most, m.units.filter((u) => u.card === 'grumblers' && u.side === 0).length); }); expect(most).toBe(2); });
  it('Ballista Beetle ignores characters and hits the same building harder and harder', () => { const m = arena(), t = tough(add(m, 1, 'thornwall', 9, 10)), b = tough(add(m, 0, 'ballistaBeetle', 9, 16.5)); t.def = { ...t.def, power: undefined, lifetime: undefined }; const c = tough(add(m, 1, 'bigBucket', 9, 14)); const hits: number[] = []; run(m, 12, (es) => { for (const e of es) if (e.type === 'damage') { if (e.unit === t) hits.push(e.amount); if (e.unit === c) expect(b.target).toBe(t); } }); expect(hits.length).toBeGreaterThan(2); expect(hits[2]).toBeGreaterThan(hits[0]); });
});
describe('new fighters', () => {
  it('Boomerang Lynx hits a line, and again on the way back', () => { const m = arena(), a = tough(add(m, 1, 'bigBucket', 9, 12)), b = tough(add(m, 1, 'bigBucket', 9, 10.4)); a.deploy = b.deploy = 1e9; a.stunUntil = b.stunUntil = 1e9; tough(add(m, 0, 'boomerangLynx', 9, 15.5)); let n = 0; run(m, 2.2, (es) => { for (const e of es) if (e.type === 'damage' && e.unit === a) n++; }); expect(n).toBeGreaterThan(1); expect(b.hp).toBeLessThan(1e6); });
  it('Bellows Bear throws small ones back, not giants', () => { const far = (c: CardId) => { const m = arena(), e = tough(add(m, 1, c, 9, 13)); e.stunUntil = 1e9; tough(add(m, 0, 'bellowsBear', 9, 15)); let y = 13, moved = 0; run(m, 4, (es) => { if (es.some((q) => q.type === 'gust')) y = Math.min(y, e.y); moved = Math.max(moved, 13 - e.y); }); return moved; }; expect(far('bristle')).toBeGreaterThan(far('bigBucket')); });
  it('Shield Badger takes part of the damage for a friend next to it', () => { const m = arena(), g = tough(add(m, 0, 'shieldBadger', 9, 17)), f = tough(add(m, 0, 'bristle', 9.9, 17)); g.stunUntil = f.stunUntil = 1e9; tough(add(m, 1, 'needle', 9.9, 12)); run(m, 5); expect(f.hp + g.hp).toBeLessThan(2e6); expect(g.hp).toBeLessThan(1e6); });
});

describe('Straw Man', () => {
  const drawn = fighters.filter((c) => canTarget(CARDS[c], CARDS.strawMan) && CARDS[c].power?.type !== 'rush' && CARDS[c].kind === 'unit');
  for (const c of drawn) it(`${c} goes for it and stays on it, even with a Tank in the way`, () => {
    for (const side of [0, 1] as const) for (const [gx, gy] of [[9.4, 1.4], [10, 2.6], [9.6, -2]]) {
      const m = arena(), f = side ? 1 : -1, s = tough(add(m, side, 'strawMan', 9, 14 - f * 2)), g = tough(add(m, side, 'bigBucket', gx, s.y + f * gy)), e = tough(add(m, (1 - side) as 0 | 1, c, 9, s.y + f * 3.2)); s.def = { ...s.def, lifetime: 99 }; g.damage = 1; let at = 0;
      run(m, 6, () => { at += 1; if (at > 6 && m.units.includes(e)) expect(e.target, `side ${side}, tank at ${gx},${gy}`).toBe(s); });
    }
  });
  it('blows really land on it while somebody fights beside it', () => { const m = arena(), s = tough(add(m, 0, 'strawMan', 9, 16)); tough(add(m, 0, 'bigBucket', 10.2, 14.8)); tough(add(m, 1, 'bristle', 9, 13)); run(m, 6); expect(s.hp).toBeLessThan(1e6 - 200); });
  it('leaves alone who cannot attack it, who is far away, and mortars that are too close', () => {
    const m = arena(), s = tough(add(m, 0, 'strawMan', 9, 16)), shade = tough(add(m, 1, 'shade', 9, 14)), hook = tough(add(m, 1, 'skyhook', 8, 14)), far = tough(add(m, 1, 'bristle', 9, 8)); far.def = { ...far.def, speed: 0 }; run(m, 2); for (const u of [shade, hook, far]) expect(u.target).not.toBe(s);
    const n = arena(), q = tough(add(n, 0, 'strawMan', 9, 14.6)), mortar = tough(add(n, 1, 'inkMortar', 9, 12.4)); run(n, 3); expect(mortar.target).not.toBe(q);
  });
  it('lets go when it falls, and its time runs out', () => { const m = arena(), s = add(m, 0, 'strawMan', 9, 16), e = tough(add(m, 1, 'bristle', 9, 13.5)); e.damage = 1; run(m, 2); expect(e.target).toBe(s); run(m, CARDS.strawMan.lifetime!); expect(m.units).not.toContain(s); expect(e.target).not.toBe(s); });
  it('can be hurt, stopped and mended like any building', () => {
    const m = arena(), s = add(m, 0, 'strawMan', 9, 16); m.deploy(1, 'paintBomb', 9, 16); run(m, 2); expect(s.hp).toBeLessThan(s.maxHp); const low = s.hp; add(m, 0, 'tinkerToad', 9, 18); run(m, 4); expect(s.hp).toBeGreaterThan(low);
    const j = arena(), w = tough(add(j, 0, 'strawMan', 9, 16)); j.deploy(1, 'stickyJam', 9, 16); run(j, 1.4); expect(w.stunUntil).toBeGreaterThan(j.time); const e = tough(add(j, 1, 'bristle', 9, 13)); tough(add(j, 0, 'bigBucket', 9.8, 14.6)); run(j, 0.5); expect(e.target).not.toBe(w);
  });
  it('comes out of the hand onto the field, and only on own ground', () => { const m = new Match({ seed: 2, decks: [['strawMan', 'bristle', 'needle', 'popper', 'droplets', 'roller', 'sponge', 'fountain'], []] as any }); for (let i = 0; i < 40; i++) m.step(); const at = m.players[0].hand.indexOf('strawMan'); m.players[0].energy = 10; if (at < 0) m.players[0].hand[0] = 'strawMan'; const k = Math.max(0, at); expect(m.play(0, k, 9, 6)).toBe(false); expect(m.play(0, k, 9, 17)).toBe(true); expect(m.units.some((u) => u.card === 'strawMan' && u.x === 9 && u.y === 17)).toBe(true); expect(m.players[0].energy).toBeCloseTo(8, 1); });
});
