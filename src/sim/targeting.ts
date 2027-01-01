import { CARDS, CLASSES, RULES, type CardDef } from '../data';
import type { Side, Unit } from './types';

/**
 * Who may be attacked, who is chosen and when a choice may change. Every character, building and spell goes through this file.
 *
 * 1. A card says what it can attack in one word ("targets" in cards.json). Nothing else is ever attacked.
 * 2. What a character lives for ("focus" in rules.json) says what comes first. Fighters: an enemy in sight, then the nearest ground.
 *    Painters: the nearest ground; they only fight whoever stands in contact. Breakers: buildings. A tower is nobody's business but
 *    the breakers' until it is close, or until the ground around is done (see "towerOpen" in match.ts).
 * 3. A chosen target is kept until it dies, stops being valid or gets away (see "lost").
 * 4. A Straw Man takes over the target of everybody it can draw, and keeps it while they stay near (see "drawnBy").
 * 5. The only other exceptions are in "interrupts": an enemy character that steps right in front of somebody who has not reached
 *    its target yet, or who is busy with a building.
 */
export type Targets = 'all' | 'ground' | 'air' | 'units' | 'buildings';

const T = RULES.targeting, M = RULES.movement, TANK = CLASSES.tank;
const dist = (ax: number, ay: number, bx: number, by: number) => Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by));

export function canTarget(def: CardDef, t: CardDef): boolean {
  switch (def.targets) {
    case 'all': return true;
    case 'ground': return !t.flying;
    case 'air': return t.flying;
    case 'units': return t.kind === 'unit';
    case 'buildings': return t.kind === 'building';
  }
}
/** Diggers are under the ground until they surface, a Snap Jar is covered with leaves until it snaps, and pixie dust hides friends for a while. */
export const hidden = (u: Unit) => (u.deploy > 0 && u.def.power?.type === 'burrow') || u.def.power?.type === 'trap' || u.cloakUntil > 0;
export const focusOf = (d: CardDef) => RULES.focus[d.focus ?? (d.targets === 'buildings' ? 'breaker' : 'fighter')];
/** How far away an enemy catches its eye. */
const reach = (d: CardDef) => Math.min(Math.max(d.sight, d.range), focusOf(d).sight);
export const isValid = (def: CardDef, side: Side, t: Unit) => !t.dead && t.side !== side && !hidden(t) && canTarget(def, t.def);
export const gap = (a: Unit, b: Unit) => dist(a.x, a.y, b.x, b.y) - a.def.radius - b.def.radius;
/** Fights hand to hand on the ground. */
export const isFront = (u: Unit) => !u.dead && !u.def.flying && (u.def.cls === 'tank' || u.def.cls === 'melee' || (u.def.cls === 'support' && u.def.range < 1));
/** Shooters and helpers with a long reach: they stay behind the front line. */
export const isBack = (d: CardDef) => (d.cls === 'ranged' || (d.cls === 'support' && d.range > 1)) && !d.flying;

export function lost(u: Unit): boolean { const t = u.target!; return !isValid(u.def, u.side, t) || gap(u, t) > (t.def.power?.type === 'taunt' ? Math.max(u.def.sight, u.def.range) : reach(u.def)) + 0.8; }

/** Whether the Straw Man t can draw u: u is close enough, t is something u may attack at all, and u did not just give up on reaching it. Rollers never turn; a building only turns to what it can hit from where it stands. */
export function drawnBy(u: Unit, t: Unit, time: number): boolean {
  const d = u.def, p = t.def.power; if (p?.type !== 'taunt' || t.deploy > 0 || u.deploy > 0 || !d.damage || d.power?.type === 'rush' || !isValid(d, u.side, t)) return false;
  if ((u.ignoreId === t.id && time < u.ignoreUntil) || dist(u.x, u.y, t.x, t.y) - d.radius > p.radius!) return false;
  const off = gap(u, t); return d.kind === 'unit' || (off <= d.range && off >= (d.minRange ?? -9));
}

/** An enemy character right in front of u that u may turn to, although it already has a target. */
export function interrupts(u: Unit, units: Unit[], time: number): Unit | null {
  const t = u.target!, d = u.def, off = gap(u, t);
  // Nothing takes the eyes off a Straw Man. Without this, anybody standing next to it breaks its spell at once.
  if (drawnBy(u, t, time)) return null;
  // Nobody walks on towards a distant target while another enemy is already within reach.
  if (d.targets !== 'buildings' && d.damage > 0 && d.power?.type !== 'rush' && off > d.range + 0.4) {
    let near: Unit | null = null, nd = Math.min(d.range, 2);
    for (const e of units) if (e !== t && isValid(d, u.side, e)) { const g = gap(u, e); if (g <= nd && g >= (d.minRange ?? -9)) { nd = g; near = e; } }
    if (near) return near;
  }
  if (d.targets === 'buildings' || d.targets === 'air' || !isFront(u)) return null;
  if (t.def.kind === 'unit' && gap(u, t) <= d.range + 0.1) return null;
  let best: Unit | null = null, bd = M.contactRange;
  for (const e of units) if (e !== t && e.def.kind === 'unit' && !e.def.flying && isValid(d, u.side, e)) { const g = gap(u, e); if (g <= bd) { bd = g; best = e; } }
  return best;
}

/** First enemy of "u" standing in the straight line towards t. tanksOnly = who would catch a flat shot. */
export function inTheWay(units: Unit[], u: { x: number; y: number; side: Side }, t: Unit, width: number, tanksOnly: boolean): Unit | null {
  const dx = t.x - u.x, dy = t.y - u.y, len = Math.sqrt(dx * dx + dy * dy);
  if (len < 0.5) return null;
  const nx = dx / len, ny = dy / len;
  let best: Unit | null = null, bestA = len - 0.3;
  for (const e of units) {
    if (e === t || e.dead || e.side === u.side || e.def.flying || hidden(e) || (tanksOnly && e.def.cls !== 'tank')) continue;
    const ex = e.x - u.x, ey = e.y - u.y, along = ex * nx + ey * ny;
    if (along <= 0.2 || along >= bestA) continue;
    if (Math.abs(ex * ny - ey * nx) <= e.def.radius + width) { best = e; bestA = along; }
  }
  return best;
}
export const flatShot = (def: CardDef) => !!def.projectile && !def.projectile.lob && !def.flying;

/**
 * Chooses a new target. Every valid enemy in sight gets a cost in tiles: its distance, adjusted by what this class cares about.
 * An enemy in contact always comes first for front-liners, so nobody walks past somebody standing in front of them.
 */
export function pickTarget(u: Unit, units: Unit[], time: number, towerOpen: (t: Unit) => boolean = () => true): Unit | null {
  const def = u.def, front = isFront(u), f = u.side === 0 ? -1 : 1, within = reach(def);
  if (!def.damage) return null;
  let best: Unit | null = null, bestC = 1e9, contact = false;
  for (const t of units) {
    if (!isValid(def, u.side, t)) continue;
    const d = gap(u, t);
    if (d > within || (def.minRange && d < def.minRange)) continue;
    if (t.def.tower && !towerOpen(t)) continue;
    const near = front && !t.def.flying && d <= M.contactRange;
    if (!near && t.id === u.ignoreId && time < u.ignoreUntil) continue;
    if (contact && !near) continue;
    let c = d + (t.hp / t.maxHp) * T.wounded;
    if ((t.y - u.y) * f < -0.5) c += T.behind;
    if (t.target === u) c -= T.attackingMe;
    // Spread out instead of piling on one enemy, and deal with whoever can hurt us most first.
    for (const m of units) if (m !== u && m.side === u.side && m.target === t && m.combat) c += T.engaged * Math.min(1, m.def.mass / 4);
    c -= T.threat * Math.min(1, (t.damage * t.def.count) / t.def.interval / 80);
    if (def.prefers?.includes(t.def.cls)) c -= T.preferredClass;
    if (t.def.kind === 'building' && def.targets !== 'buildings') c += t.def.tower ? RULES.towers.cost : T.building;
    if (def.cls === 'tank' && t.target && t.target.side === u.side && isBack(t.target.def)) c -= TANK.defendAllyBonus;
    if (def.range > 1) {
      if (d <= def.range) c -= T.inRange;
      if (t.hp <= u.damage) c -= T.finishable;
      if (def.projectile?.splash) { for (const o of units) if (o !== t && isValid(def, u.side, o) && dist(o.x, o.y, t.x, t.y) <= def.projectile.splash) c -= T.perSplashVictim; }
      else if (!t.def.flying && flatShot(def) && inTheWay(units, u, t, TANK.blockMargin, true)) c += T.blockedShot;
    } else if (!near && !def.flying && inTheWay(units, u, t, def.radius * 0.8, false)) c += T.blockedPath;
    if (near && !contact) { contact = true; bestC = 1e9; }
    if (c < bestC || (c === bestC && best && t.id < best.id)) { best = t; bestC = c; }
  }
  return best;
}
void CARDS;
