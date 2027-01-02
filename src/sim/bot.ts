import { BOTS, CARDS, CLASSES, RULES, type BotDef, type CardDef, type CardId, type Difficulty, type UnitClass } from '../data';
import { COLS, DT, ROWS, type Match } from './match';
import { Rng } from './rng';
import { canTarget, hidden, isBack } from './targeting';
import type { Side, Unit } from './types';

/** The class triangle: Tank holds Melee, Melee tears into Ranged, Ranged wears down Tank. */
const CLASS_EDGE: Partial<Record<UnitClass, Partial<Record<UnitClass, number>>>> = {
  tank: { melee: 0.35, ranged: -0.35 }, melee: { ranged: 0.35, tank: -0.35 }, ranged: { tank: 0.35, melee: -0.35 },
};

/** Rough tiles per second a card breaks when nobody defends. */
const digRate = (d: CardDef) => (d.siege.power * d.siege.radius * d.siege.radius * 1.5 * d.count) / d.interval;

interface Option { hand: number; card: CardId; x: number; y: number; score: number }

const dist = (ax: number, ay: number, bx: number, by: number) => Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by));

/**
 * Computer opponent. It only uses Match.play(), so energy, hand and placement rules are identical to the player's.
 * Difficulty changes how fast it reacts and how well it judges a move, never card stats.
 * Scores are roughly in "energy points": +1 means the move is worth about one energy more than it costs.
 */
export class Bot {
  private readonly def: BotDef;
  private readonly rng: Rng;
  private wait: number;

  constructor(private readonly match: Match, private readonly side: Side, difficulty: Difficulty, seed: number) {
    this.def = BOTS[difficulty];
    this.rng = new Rng(seed);
    this.wait = 0.6 + this.rng.next() * this.def.thinkSec;
  }

  update(): void {
    this.wait -= DT;
    if (this.wait > 0 || this.match.result) return;
    this.wait = this.def.thinkSec * this.rng.range(0.75, 1.25);
    this.think();
  }

  private think(): void {
    const m = this.match, me = m.players[this.side];
    const seen = m.units.filter((u) => u.side !== this.side && !u.def.tower && !hidden(u) && u.age >= this.def.reactionSec);
    const mine = m.units.filter((u) => u.side === this.side && !u.def.tower);

    const options: Option[] = [];
    for (let h = 0; h < me.hand.length; h++) {
      const card = me.hand[h];
      const def = CARDS[card];
      if (def.kind === 'spell') this.spellOptions(options, h, card, seen, mine);
      else this.unitOptions(options, h, card, seen, mine);
    }
    if (!options.length) return;
    if (this.rng.chance(this.def.wasteChance)) {
      const o = options[this.rng.int(options.length)];
      if (CARDS[o.card].kind !== 'spell') m.play(this.side, o.hand, o.x, o.y);
      return;
    }
    for (const o of options) o.score += this.rng.range(-1, 1) * this.def.noise;
    options.sort((a, b) => b.score - a.score);

    const threshold = this.threshold(seen, mine);
    const top = options[0];
    if (top.score < threshold) return;
    // With nothing to answer and nobody to support, it does not spend the paint it may need for the next defense.
    if (this.def.plan && me.energy - CARDS[top.card].cost < 2.5 * this.def.plan && me.energy < 8.5 && m.timeLeft() > 20 && CARDS[top.card].cost > 2 && !this.danger(seen) && !mine.some((u) => this.attacking(u))) return;
    if (me.energy >= CARDS[top.card].cost) { m.play(this.side, top.hand, top.x, top.y); return; }
    // The best card is not affordable yet. Save up for it, unless something must be answered right now.
    const now = options.find((o) => me.energy >= CARDS[o.card].cost);
    const underAttack = value(seen) > value(mine) + 1.5;
    if (now && now.score >= threshold && (underAttack || now.score > top.score - 0.15)) m.play(this.side, now.hand, now.x, now.y);
  }

  /** An enemy on this side's half, or close to one of its towers. */
  private danger(seen: Unit[]): boolean { const fwd = this.side === 0 ? -1 : 1; return seen.some((e) => e.def.kind === 'unit' && (e.y - ROWS / 2) * fwd < 2.5); }
  /** A healthy friend on the way to the enemy's end: worth following. */
  private attacking(u: Unit): boolean { const fwd = this.side === 0 ? -1 : 1; return u.def.kind === 'unit' && !u.copy && u.hp > u.maxHp * 0.4 && (u.y - ROWS / 2) * fwd > -2.5; }
  /** What a new character adds to the attack that is already under way: one strong lane beats two weak ones. */
  private push(x: number, y: number, fwd: number, seen: Unit[], mine: Unit[]): number {
    let force = 0, other = 0;
    for (const a of mine) if (this.attacking(a)) { const ahead = (a.y - y) * fwd; if (Math.abs(a.x - x) < 4 && ahead > -3 && ahead < 8) force += unitValue(a); else if (Math.abs(a.x - x) >= 6) other += unitValue(a); }
    if (!force && !other) return 0;
    let guard = 0; for (const e of seen) if (Math.abs(e.x - x) < 4.5 && (e.y - y) * fwd > 0) guard += unitValue(e);
    return Math.min(1.3, force * 0.32) * (guard > force + 4 ? 0.4 : 1) - (force ? 0 : Math.min(0.6, other * 0.15));
  }

  /** How good a move must be right now. Falls as energy fills up, so energy is never wasted. */
  private threshold(seen: Unit[], mine: Unit[]): number {
    const m = this.match, e = m.players[this.side].energy;
    let t = 2.6 - e * 0.36 + this.def.hold * 0.5 * (this.def.plan && this.danger(seen) ? 0.3 : 1); // patient while nothing happens, quick once somebody is at the door
    if (e >= 9) t -= 3;
    const left = m.timeLeft();
    const share = m.share(this.side);
    if (left < 25) t -= 1;
    if (share < 0.4) t -= 0.5;
    if (this.def.trackEnergy) {
      // Every card the opponent plays is visible, so a careful player can work out this number too.
      const lead = e - m.players[this.side === 0 ? 1 : 0].energy;
      t -= Math.max(-1, Math.min(1, lead * 0.2));
    }
    if (value(seen) > value(mine) + 1) t -= 0.8;
    return t;
  }

  /** +1 when a beats b, -1 when b beats a. */
  private edge(a: CardId, b: CardId): number {
    const A = CARDS[a], B = CARDS[b];
    let s = CLASS_EDGE[A.cls]?.[B.cls] ?? 0;
    if (A.strong.includes(b) || B.weak.includes(a)) s += 1;
    if (B.strong.includes(a) || A.weak.includes(b)) s -= 1;
    return s;
  }

  private unitOptions(out: Option[], hand: number, card: CardId, seen: Unit[], mine: Unit[]): void {
    const m = this.match, def = CARDS[card];
    const fwd = this.side === 0 ? -1 : 1;
    const ranged = def.range > 2;
    const spots: [number, number][] = [];
    for (let i = 0; i < this.def.placementTries; i++) {
      const r = this.rng.next();
      if (seen.length && r < 0.45) {
        // Answer a threat: between it and home, or further back for ranged cards.
        const t = seen[this.rng.int(seen.length)];
        const back = ranged ? this.rng.range(2.5, def.range) : this.rng.range(0.5, 2.5);
        spots.push([t.x + this.rng.range(-2, 2), t.y - fwd * back]);
      } else if (mine.length && r < 0.65) {
        const a = mine[this.rng.int(mine.length)];
        // Shooters go behind friends; front-liners go in front of friendly shooters.
        const off = ranged ? this.rng.range(1.5, 3.5) : isBack(a.def) ? -this.rng.range(1.5, 3) : this.rng.range(-0.5, 1.5);
        spots.push([a.x + this.rng.range(-2, 2), a.y - fwd * off]);
      } else {
        // Push: the most advanced own tile of a random column.
        const c = this.rng.int(COLS);
        for (let k = 0; k < ROWS; k++) {
          const row = fwd < 0 ? k : ROWS - 1 - k;
          if (m.grid[row * COLS + c] === this.side) { spots.push([c + 0.5, row + 0.5 - fwd * (ranged ? 2 : this.rng.int(3))]); break; }
        }
      }
    }
    // Straight at the weakest enemy tower: from the closest own ground.
    const prey = this.prey();
    if (prey) { const near = this.nearestOwn(prey.x, prey.y - fwd * (prey.def.radius + (ranged ? 3 : 1.5))); if (near) spots.push([near[0], near[1] - fwd * (ranged ? 1.5 : 0)]); }
    let best: Option | null = null;
    for (let [x, y] of spots) {
      x = Math.max(0.5, Math.min(COLS - 0.5, x)); y = Math.max(0.5, Math.min(ROWS - 0.5, y));
      if (!m.canPlace(this.side, card, x, y)) {
        const near = this.nearestOwn(x, y);
        if (!near || !m.canPlace(this.side, card, near[0], near[1])) continue;
        [x, y] = near;
      }
      const score = this.scoreUnit(card, x, y, fwd, seen, mine);
      if (!best || score > best.score) best = { hand, card, x, y, score };
    }
    if (best) out.push(best);
  }

  /** The enemy tower with the least health left. */
  private prey(): Unit | null {
    let best: Unit | null = null; for (const u of this.match.towers(this.side === 0 ? 1 : 0)) if (!best || u.hp < best.hp) best = u; return best;
  }
  /** Towers decide the match: worth reaching with somebody who hits hard, and worth defending once enemies are close. */
  private towerScore(card: CardId, x: number, y: number, seen: Unit[]): number {
    const m = this.match, def = CARDS[card], W = this.def.towers; let s = 0;
    for (const u of m.towers(this.side === 0 ? 1 : 0)) {
      const d = dist(u.x, u.y, x, y); if (d > 9) continue;
      s += W * (0.5 + 1.1 * (1 - u.hp / u.maxHp)) * (1 - d / 11) * (def.role === 'swarm' ? 0.8 : 1);
    }
    for (const u of m.towers(this.side)) {
      let danger = 0; for (const e of seen) { const d = dist(e.x, e.y, u.x, u.y); if (d < 8) danger += unitValue(e) * (1 - d / 10); }
      const d = dist(u.x, u.y, x, y); if (danger && d < 6) s += W * Math.min(1.4, danger * 0.3) * (1.5 - 0.6 * (u.hp / u.maxHp)) * (1 - d / 8);
    }
    return s;
  }

  private nearestOwn(x: number, y: number): [number, number] | null {
    let best: [number, number] | null = null, bd = 1e9;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (this.match.grid[r * COLS + c] !== this.side) continue;
      const d = dist(c + 0.5, r + 0.5, x, y);
      if (d < bd) { bd = d; best = [c + 0.5, r + 0.5]; }
    }
    return best;
  }

  private scoreUnit(card: CardId, x: number, y: number, fwd: number, seen: Unit[], mine: Unit[]): number {
    const m = this.match, def = CARDS[card];
    let s = 0;
    // Local fight: what is near, and who wins against whom?
    let foe = 0, friend = 0;
    for (const e of seen) {
      const d = dist(e.x, e.y, x, y);
      if (d > 8) continue;
      const v = unitValue(e) * (1 - d / 10);
      s += this.edge(card, e.card) * v * 0.75 * this.def.useCounters;
      if (!def.damage || !canTarget(def, e.def)) continue;
      foe += v;
    }
    for (const a of mine) {
      const d = dist(a.x, a.y, x, y);
      if (d > 7) continue;
      friend += unitValue(a) * (1 - d / 10);
      if (def.partners.includes(a.card) || a.def.partners.includes(card)) s += 0.9 * this.def.useCombos * (1 - d / 10);
    }
    s += this.formation(card, x, y, fwd, seen, mine) * this.def.useCombos;
    if (this.def.plan && def.kind === 'unit' && !this.danger(seen)) s += this.push(x, y, fwd, seen, mine) * this.def.plan;
    // Send help where it is needed, but do not pile onto a fight that is already won.
    s += Math.max(-1, Math.min(1.6, (foe - friend) * 0.35));

    // Ground to win in front of this spot.
    let open = 0;
    for (let r = Math.max(0, Math.floor(y - 5)); r <= Math.min(ROWS - 1, Math.floor(y + 5)); r++)
      for (let c = Math.max(0, Math.floor(x - 4)); c <= Math.min(COLS - 1, Math.floor(x + 4)); c++)
        if (m.grid[r * COLS + c] !== this.side) open += (r - y) * fwd > 0 ? 1 : 0.7;
    const painting = def.speed ? Math.min(1.5, digRate(def) / 1.2) : 0.3;
    s += (open / 45 - 0.4) * painting * 1.4 + this.towerScore(card, x, y, seen);

    if (card === 'roller') {
      // Needs a few clear tiles for the run-up, then enemy ground or an enemy to crash into.
      let run = 0; for (let k = 1; k < 8 && m.owner(x, y + fwd * k) === this.side; k++) run++;
      s += run >= 3 && run <= 6 ? 0.5 : -0.6;
      for (const e of seen) if (e.def.heavy && Math.abs(e.x - x) < 1.8 && (e.y - y) * fwd > 0) s -= 1.4 * this.def.useCounters;
    } else if (def.kind === 'building') {
      const home = Math.abs(y - (fwd < 0 ? ROWS : 0));
      const p = def.power?.type; let near = 0; for (const e of seen) { const d = dist(e.x, e.y, x, y); if (d < 8 && !(p === 'trap' && (e.def.flying || (e.y - y) * fwd < 0))) near += unitValue(e) * (1 - d / 10); }
      // The bell is worth as much as the buildings that hear it; decoys and traps need somebody to fool.
      const heard = p === 'bell' ? m.units.filter((b) => b.side === this.side && b.def.kind === 'building' && !hidden(b) && dist(b.x, b.y, x, y) <= def.power!.radius! + b.def.radius).reduce((a, b) => a + (b.def.power?.type === 'bell' ? -2 : b.def.damage || b.def.power ? 0.9 : 0), 0) : 0;
      s += p === 'bell' ? heard - 1.1 + Math.min(1, near * 0.3) : p === 'taunt' || p === 'trap' ? (near > 1 ? 0.9 : -0.5) : p === 'summon' ? 0.8 : p === 'mint' ? (near < 1 && m.timeLeft() > 25 ? 1.3 : -0.9) : p === 'reflect' ? Math.min(1.4, seen.filter((e) => e.def.projectile && dist(e.x, e.y, x, y) < 8).reduce((a, e) => a + unitValue(e), 0) * 0.4) - 0.4 : p === 'heal' || p === 'banner' ? Math.min(1.6, friend * 0.5) - 0.6 : foe > 1 ? 0.7 : -0.6;
      if (home < 4) s -= 0.8;
    } else if (def.targets === 'air') {
      s += seen.some((e) => e.def.flying) ? 1 : -0.7;
    } else if (def.power?.type === 'repair') {
      let need = 0; for (const b of m.units) if (b.side === this.side && b.def.kind === 'building' && !hidden(b) && dist(b.x, b.y, x, y) < 5.5) need += (b.def.tower ? 1.6 : 0.8) * (0.25 + 1.5 * (1 - b.hp / b.maxHp));
      s += Math.min(2, need) - 0.6;
    } else if (def.role === 'support') {
      s += Math.min(1.8, friend * 0.45) - 0.7;
    } else if (def.role === 'tank') {
      if (m.timeLeft() < 15) s -= 2;
      s += 0.9;
    } else if (def.flying) {
      for (const e of seen) if (e.def.hits === 'both' && e.def.range > 2 && dist(e.x, e.y, x, y) < 8) s -= 0.7 * this.def.useCounters;
    }
    return s;
  }

  /** Positioning: shooters want somebody in front of them, front-liners want to stand between the enemy and their shooters. */
  private formation(card: CardId, x: number, y: number, fwd: number, seen: Unit[], mine: Unit[]): number {
    const def = CARDS[card];
    if (isBack(def)) {
      let danger = 0;
      for (const e of seen) {
        const d = dist(e.x, e.y, x, y);
        if (!e.def.flying && (e.def.cls === 'melee' || e.def.cls === 'tank') && d < 5.5) danger = Math.max(danger, (5.5 - d) / 3.5);
      }
      const cover = this.match.coverAt(this.side, x, y);
      if (cover) return 0.9 + (cover.def.cls === 'tank' ? 0.3 : 0);
      return -0.3 - Math.min(1.5, danger) * 1.1;
    }
    if (def.cls === 'tank' || def.cls === 'melee') {
      let best = 0;
      for (const a of mine) {
        if (!isBack(a.def)) continue;
        const ahead = (y - a.y) * fwd;
        if (ahead < CLASSES.ranged.coverMin || ahead > CLASSES.ranged.coverMax || Math.abs(a.x - x) > CLASSES.ranged.coverWidth) continue;
        best = Math.max(best, a.cover ? 0.2 : def.cls === 'tank' ? 1 : 0.7);
      }
      return best;
    }
    return 0;
  }

  private spellOptions(out: Option[], hand: number, card: CardId, seen: Unit[], mine: Unit[]): void {
    const m = this.match, spell = CARDS[card].spell!, cost = CARDS[card].cost;
    const skill = this.def.spellSkill;
    let best: Option | null = null;
    const consider = (x: number, y: number, score: number) => {
      x = Math.max(0.5, Math.min(COLS - 0.5, x)); y = Math.max(0.5, Math.min(ROWS - 0.5, y));
      if (!best || score > best.score) best = { hand, card, x, y, score };
    };
    const R = spell.radius;
    if (spell.type === 'lock') {
      // Protect front-line tiles that enemy painters are about to take.
      for (const e of seen) {
        if (e.def.kind === 'building') continue;
        const x = e.x + e.vx * 1.2, y = e.y + e.vy * 1.2;
        const own = this.countTiles(x, y, R, this.side);
        const near = seen.filter((o) => dist(o.x, o.y, x, y) < R + 1.5 && !o.target).reduce((a, o) => a + digRate(o.def) / o.def.count, 0);
        // Tiles that would really be saved, at roughly 8 tiles per energy point. The last seconds count double.
        const saved = Math.min(own * 0.7, near * spell.duration! * 0.5) * (m.timeLeft() < spell.duration! ? 1.8 : 1);
        consider(x, y, saved / 8 - cost);
      }
      // Shield friends in the middle of a fight. Healthy, expensive ones are worth it most.
      for (const a of mine) {
        let v = this.countTiles(a.x, a.y, R, this.side) * 0.012;
        for (const b of mine) if (dist(a.x, a.y, b.x, b.y) <= R && (b.combat || seen.some((o) => o.target === b))) v += unitValue(b) * spell.shield! * 1.1;
        consider(a.x, a.y, v * this.def.useCombos - cost);
      }
    } else if (spell.type === 'jam') {
      // Worth it right before friends reach the building, or while it is hurting them.
      const foes = m.units.filter((u) => u.side !== this.side && u.def.kind === 'building' && !hidden(u) && m.time >= u.stunUntil);
      for (const e of foes) { let v = 0; for (const b of foes) if (dist(e.x, e.y, b.x, b.y) - b.def.radius <= R) { let hurt = 0; for (const a of mine) if (a.def.kind === 'unit' && dist(a.x, a.y, b.x, b.y) < Math.max(4.5, b.def.range + 0.5)) hurt += unitValue(a); v += Math.min(b.def.tower ? 3.4 : 2.6, hurt * (b.def.damage || b.def.power ? 0.5 : 0.1)); } consider(e.x, e.y, v * this.def.useCombos - cost * 0.8); }
    } else if (spell.type === 'fortify') {
      const own = m.units.filter((u) => u.side === this.side && u.def.kind === 'building' && !hidden(u) && m.time >= u.coatUntil);
      for (const e of own) { let v = 0; for (const b of own) if (dist(e.x, e.y, b.x, b.y) - b.def.radius <= R) { let threat = 0; for (const a of seen) if (a.target === b || (canTarget(a.def, b.def) && a.def.damage && dist(a.x, a.y, b.x, b.y) < 3.5)) threat += unitValue(a); v += Math.min(b.def.tower ? 3.6 : 2.4, threat * 0.6) + (threat ? Math.min(1, (b.maxHp - b.hp) / b.maxHp) * 0.5 : 0); } consider(e.x, e.y, v * this.def.useCombos - cost * 0.8); }
    } else if (spell.type === 'clone') {
      for (const a of mine) { const v = mine.filter((b) => b.def.kind === 'unit' && !b.copy && b.deploy <= 0 && dist(a.x, a.y, b.x, b.y) <= R).map(unitValue).sort((p, q) => q - p).slice(0, spell.count!).reduce((p, q) => p + q, 0); consider(a.x, a.y, v * (0.2 + spell.shield!) * this.def.useCombos * (seen.length ? 1 : 0.8) - cost * 0.8); }
    } else if (spell.type === 'cloak') {
      // Worth it for friends who are being aimed at, or who are about to strike.
      for (const a of mine) { let v = 0; for (const b of mine) if (b.def.kind === 'unit' && dist(a.x, a.y, b.x, b.y) <= R) v += unitValue(b) * (m.units.some((e) => e.target === b) ? 0.7 : seen.some((e) => dist(e.x, e.y, b.x, b.y) < 5) ? 0.4 : 0.1); consider(a.x, a.y, v * this.def.useCombos - cost); }
    } else if (spell.type === 'rally') {
      for (const a of mine) { let v = 0; for (const b of mine) if (b.def.kind === 'unit' && dist(a.x, a.y, b.x, b.y) <= R) v += unitValue(b) * (b.combat || b.siegeTile >= 0 ? 0.62 : 0.3); consider(a.x, a.y, v * this.def.useCombos - cost); }
    } else {
      const card0 = CARDS[card], pulses = spell.pulses ?? 1, foeSide: Side = this.side === 0 ? 1 : 0;
      for (const e of seen) {
        const x = e.x + e.vx * spell.delay * skill, y = e.y + e.vy * spell.delay * skill;
        let v = 0;
        for (const o of seen) {
          const d = dist(o.x + o.vx * spell.delay, o.y + o.vy * spell.delay, x, y) - o.def.radius;
          if (d > R * (0.6 + 0.4 * skill) || !canTarget(card0, o.def)) continue;
          if (spell.type === 'bomb' || spell.type === 'zap') v += (Math.min(spell.damage! * pulses * (o.def.kind === 'building' ? spell.vsBuilding ?? 1 : 1), o.hp) / o.maxHp) * (o.def.cost / o.def.count);
          else if (spell.type === 'pull') v += o.def.mass > 6 ? 0.1 : (o.def.cost / o.def.count) * 0.3 + (mine.some((a) => a.def.projectile?.splash && dist(a.x, a.y, x, y) < 7) ? 0.5 : 0.1);
          else {
            const engaged = mine.some((a) => dist(a.x, a.y, o.x, o.y) < Math.max(3, a.def.range + 1));
            v += unitValue(o) * (engaged ? (spell.type === 'freeze' ? 0.75 : 0.5) : 0.08);
          }
        }
        if (spell.type === 'freeze') for (const u of m.towers(foeSide)) if (dist(u.x, u.y, x, y) < R + u.def.radius) v += Math.min(1.6, mine.filter((a) => a.def.kind === 'unit' && dist(a.x, a.y, u.x, u.y) < 5.5).reduce((q, a) => q + unitValue(a), 0) * 0.35);
        if (spell.type === 'frost') v += Math.min(1, mine.filter((a) => a.def.kind === 'unit' && dist(a.x, a.y, x, y) < R + 1.5).length * 0.3);
        if (spell.type === 'zap') v = Math.min(v, 5);
        if (spell.paints && spell.type === 'bomb') v += this.countTiles(x, y, R, foeSide) * 0.075;
        consider(x, y, v - cost * (spell.type === 'bomb' ? 0.8 : 1));
      }
      // Finishing off a tower is worth more than anything else.
      if (spell.type === 'bomb') for (const u of m.towers(this.side === 0 ? 1 : 0)) { const hit = spell.damage! * pulses * (spell.vsBuilding ?? 1) * RULES.towers.spellDamage; consider(u.x, u.y, u.hp <= hit ? 6 : (hit / u.maxHp) * 8 - cost * 0.6); }
      if (spell.type === 'bomb' && spell.paints) {
        // Pure painting is a fair use too, mostly near the end of the match.
        const x = this.rng.range(2.5, COLS - 2.5), y = this.rng.range(2.5, ROWS - 2.5);
        const late = m.timeLeft() < 12 ? 1.2 : 0;
        consider(x, y, this.countTiles(x, y, R, this.side === 0 ? 1 : 0) * 0.1 - cost * 0.6 + late);
      }
    }
    // A spell leaves nothing on the field, so a careful bot keeps it until it is really worth its cost.
    if (best && (best as Option).score > (spell.type === 'bomb' ? -2 : spell.type === 'lock' ? 0.9 : 1.4) * skill - 1.5 * (1 - skill)) out.push(best);
  }

  private countTiles(x: number, y: number, r: number, owner: Side): number {
    let n = 0;
    for (let row = Math.max(0, Math.floor(y - r)); row <= Math.min(ROWS - 1, Math.floor(y + r)); row++)
      for (let c = Math.max(0, Math.floor(x - r)); c <= Math.min(COLS - 1, Math.floor(x + r)); c++)
        if (this.match.grid[row * COLS + c] === owner && dist(c + 0.5, row + 0.5, x, y) <= r) n++;
    return n;
  }
}

/** Remaining worth of a unit in energy points. */
export function unitValue(u: Unit): number {
  return (u.def.cost / Math.max(1, u.def.count)) * (0.35 + 0.65 * (u.hp / u.maxHp));
}
function value(us: Unit[]): number { return us.reduce((a, u) => a + unitValue(u), 0); }

