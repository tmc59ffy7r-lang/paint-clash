import { describe, expect, it } from 'vitest';
import { CARD_IDS, CARDS, CLASSES, type CardId } from '../src/data';
import { DT, Match } from '../src/sim/match';
import type { SimEvent, Unit } from '../src/sim/types';
import { canTarget } from '../src/sim/targeting';
import { auditMatches } from '../tools/audit';
import { compareFormation } from '../tools/duels';

const arena = (seed = 4) => new Match({ seed, decks: [[], []], endless: true });
const add = (m: Match, side: 0 | 1, c: CardId, x: number, y: number) => { const us = m.deploy(side, c, x, y); us.forEach((u) => (u.deploy = 0)); return us[0]; };
const gap = (a: Unit, b: Unit) => Math.hypot(a.x - b.x, a.y - b.y) - a.def.radius - b.def.radius;
const tough = (u: Unit) => { u.hp = u.maxHp = 1e6; return u; };
const run = (m: Match, sec: number, each?: (e: SimEvent[]) => void) => { for (let t = 0; t < sec; t += DT) { m.step(); each?.(m.events); } };
const fights = (a: CardId, b: CardId) => canTarget(CARDS[a], CARDS[b]);
/** Fizz goes off on its first strike, so it has tests of its own. */
const ground = CARD_IDS.filter((c) => CARDS[c].kind === 'unit' && !CARDS[c].flying && CARDS[c].power?.type !== 'detonate');

describe('meeting an enemy', () => {
  for (const a of ground) for (const b of ground) if (a <= b && fights(a, b) && fights(b, a)) it(`${a} and ${b} stop and fight instead of passing`, () => {
    const m = arena(), A = tough(add(m, 0, a, 9, 18)), B = tough(add(m, 1, b, 9.6, 9));
    let foughtA = false, foughtB = false;
    for (let i = 0; i < 26 / DT && !(foughtA && foughtB); i++) { m.step(); foughtA ||= A.combat; foughtB ||= B.combat; } if (m.time < 20) run(m, 2);
    expect(foughtA && foughtB).toBe(true);
    expect(A.y).toBeGreaterThan(B.y - 0.8); // nobody walked through
    let both = !!(A.target && B.target); for (let i = 0; i < 5 / DT && !both; i++) { m.step(); both = !!(A.target && B.target); } expect(both).toBe(true); // Shade can be out of sight for a moment, and a Sponge turns to the paint beside it
  });
  it('stands still while fighting and walks on after the win', () => {
    const m = arena(), a = tough(add(m, 0, 'bristle', 9, 21)), b = add(m, 1, 'bristle', 9, 18); b.hp = b.maxHp = 260;
    let end = 0, x = 0, y = 0, drift = 0, won = false;
    for (let i = 0; i < 12 / DT && !end; i++) { m.step(); if (a.combat && !b.dead) { if (x) drift = Math.max(drift, Math.hypot(a.x - x, a.y - y)); else { x = a.x; y = a.y; } } if (m.events.some((e) => e.type === 'disengage' && e.unit === a && e.won)) { won = true; end = m.time; } }
    expect(won).toBe(true); expect(drift).toBeLessThan(0.7);
    const from = a.y; run(m, 3); expect(from - a.y).toBeGreaterThan(1.5);
  });
  it('an enemy in contact comes before a better target further away', () => {
    const m = arena(), d = tough(add(m, 0, 'bristle', 9, 15)); tough(add(m, 1, 'needle', 9, 10)); const wall = tough(add(m, 1, 'bigBucket', 9, 13));
    run(m, 2); expect(d.target).toBe(wall);
  });
});

describe('class: Tank', () => {
  it('catches a shot meant for the friend behind it', () => {
    const m = arena(), shooter = tough(add(m, 0, 'needle', 9, 16)), victim = tough(add(m, 1, 'popper', 9, 10.6)); victim.deploy = 1e9;
    shooter.target = victim; const tank = tough(add(m, 1, 'bigBucket', 9, 12.6)); tank.deploy = 1e9;
    let blocks = 0; run(m, 6, (e) => { shooter.target = shooter.windup > 0 ? victim : shooter.target; blocks += e.filter((q) => q.type === 'block').length; });
    expect(victim.hp).toBeGreaterThan(1e6 - 100); expect(tank.hp).toBeLessThan(1e6 - 200); expect(blocks).toBeGreaterThan(0);
  });
  it('takes less from Melee and more from Ranged', () => {
    const hit = (by: CardId) => { const m = arena(), t = tough(add(m, 0, 'bigBucket', 9, 15)); t.deploy = 1e9; const u = add(m, 1, by, 9, CARDS[by].range > 1 ? 11 : 13.2); u.lungeCooldown = 99; tough(u); let first = 0; run(m, 4, (e) => { for (const q of e) if (!first && q.type === 'damage' && q.unit === t) first = q.amount; }); return first / CARDS[by].damage; };
    expect(hit('bristle')).toBeCloseTo(1 - CLASSES.tank.armorVsMelee, 1); expect(hit('needle')).toBeCloseTo(CLASSES.ranged.vsTank, 1);
  });
  it('goes for whoever is attacking a friendly shooter', () => {
    const m = arena(), tank = tough(add(m, 0, 'bigBucket', 7, 16)), pal = tough(add(m, 0, 'needle', 10, 17.5)); pal.deploy = 1e9; tough(add(m, 1, 'sponge', 5, 13.5)).deploy = 1e9;
    const raider = tough(add(m, 1, 'bristle', 10, 15.6)); raider.target = pal; run(m, 0.3); expect(tank.target).toBe(raider);
  });
});

describe('class: Melee', () => {
  it('lunges at an enemy a few tiles away', () => { const m = arena(), a = tough(add(m, 0, 'bristle', 9, 16)); tough(add(m, 1, 'popper', 9, 11.5)).deploy = 1e9; let n = 0, v = 0; run(m, 2, (e) => { n += e.filter((q) => q.type === 'lunge').length; v = Math.max(v, Math.hypot(a.vx, a.vy)); }); expect(n).toBe(1); expect(v).toBeGreaterThan(CARDS.bristle.speed * 1.5); });
  it('hits Ranged harder', () => { const m = arena(), a = add(m, 0, 'bristle', 9, 15); a.lungeCooldown = 99; const t = tough(add(m, 1, 'popper', 9, 13.6)); t.deploy = 1e9; let first = 0; run(m, 2, (e) => { for (const q of e) if (!first && q.type === 'damage' && q.unit === t) { first = q.amount; expect(q.tag).toBe('strong'); } }); expect(first).toBe(Math.round(CARDS.bristle.damage * CLASSES.melee.vsRanged)); });
});

describe('class: Ranged', () => {
  it('stops at its range instead of walking up to the enemy', () => { for (const c of ['needle', 'popper'] as CardId[]) { const m = arena(), a = tough(add(m, 0, c, 9, 20)), t = tough(add(m, 1, 'bigBucket', 9, 10)); t.deploy = 1e9; run(m, 12); expect(gap(a, t), c).toBeGreaterThan(CARDS[c].range - 0.8); expect(gap(a, t), c).toBeLessThan(CARDS[c].range + 0.2); } });
  it('backs away from a front-liner, but not for ever', () => { const m = arena(), a = tough(add(m, 0, 'popper', 9, 16)), t = tough(add(m, 1, 'sponge', 9, 13.6)); t.target = a; const y = a.y; run(m, 3); expect(a.y - y).toBeGreaterThan(0.6); run(m, 12); expect(gap(a, t)).toBeLessThan(0.8); });
  it('shoots faster with a front-liner ahead, slower with an enemy in its face', () => {
    const shots = (cover: boolean, pressed: boolean) => { const m = arena(), a = tough(add(m, 0, 'needle', 9, 18)); a.stamina = 0; const t = tough(add(m, 1, 'paperPlane', 9, 14)); t.deploy = 1e9; if (cover) tough(add(m, 0, 'bigBucket', 9, 15.6)).deploy = 1e9; if (pressed) { const p = tough(add(m, 1, 'sponge', 10.2, 18)); p.damage = 0; } let n = 0; run(m, 20, (e) => { n += e.filter((q) => q.type === 'strike' && q.unit === a).length; }); return n; };
    const plain = shots(false, false); expect(shots(true, false)).toBeGreaterThan(plain); expect(shots(false, true)).toBeLessThan(plain);
  });
  it('walks behind a Tank, not in front of it', () => { const m = arena(), tank = tough(add(m, 0, 'bigBucket', 9, 17)), s = tough(add(m, 0, 'needle', 9, 18)); let ahead = 0, n = 0; run(m, 10, () => { if (m.time > 2) { n++; if (s.y < tank.y) ahead++; } }); expect(ahead / n).toBeLessThan(0.05); });
  it('does not waste shots on somebody shielded by a Tank', () => { const m = arena(), a = tough(add(m, 0, 'popper', 9, 18)); a.def = { ...a.def, projectile: { kind: 'needle', speed: 26 }, prefers: [] }; const hidden = tough(add(m, 1, 'popper', 9, 13)); hidden.deploy = 1e9; tough(add(m, 1, 'sponge', 9, 14.6)).deploy = 1e9; run(m, 6); expect(a.target).not.toBe(hidden); expect(hidden.hp).toBe(hidden.maxHp); });
});

describe('positioning', () => {
  it('a shooter behind a Tank lives longer and achieves more than one in front of it', () => {
    const r = compareFormation('needle', 'bigBucket', 15);
    expect(r.front.alive).toBeGreaterThan(r.behind.alive * 1.4); expect(r.front.value).toBeGreaterThan(r.behind.value); expect(r.better).toBeGreaterThan(0.7);
  });
});

it("real matches: nobody ignores, passes or attacks thin air", { timeout: 60000 }, () => {
  const s = auditMatches(25, 900);
  expect(s.ignoring / s.unitSeconds).toBeLessThan(0.001); expect(s.unaware / s.unitSeconds).toBeLessThan(0.001); expect(s.passes / s.meetings).toBeLessThan(0.001); expect(s.crossings / s.meetings).toBeLessThan(0.01); expect(s.badAttacks / s.attacks).toBeLessThan(0.002); expect(s.idle).toBeLessThan(1);
});
