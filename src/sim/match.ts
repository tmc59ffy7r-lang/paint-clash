import { CARDS, CLASSES, RULES, type CardId } from '../data';
import { Rng } from './rng';
import { drawnBy, flatShot, focusOf, gap, hidden, inTheWay, interrupts, isBack, isFront, isValid, lost, pickTarget } from './targeting';
import type { CardStats, DamageTag, Magic, MatchOptions, MatchResult, PendingSpell, Phase, PlayerState, Projectile, Side, SimEvent, Unit, UnitState } from './types';

export const COLS = RULES.arena.cols;
export const ROWS = RULES.arena.rows;
export const TILES = COLS * ROWS;
export const DT = 1 / RULES.tickRate;
const M = RULES.movement;
const S = RULES.siege;
const H = RULES.hunt;
const RO = RULES.roller;
const { tank: TANK, melee: MELEE, ranged: RANGED } = CLASSES;

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const dist = (ax: number, ay: number, bx: number, by: number) => Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by));
/** Fixed directions, so the simulation never needs sin/cos (which can differ between devices). */
const D = 0.70710678;
/** Not in anybody's way: below the ground, or covered up. Somebody under pixie dust is still solid. */
const under = (u: Unit) => u.cloakUntil <= 0 && hidden(u);
const leaps = (u: Unit) => u.lunge > 0 && u.def.power?.type === 'pounce';
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [D, D], [-D, -D], [D, -D], [-D, D]];
/** Where the members of a group stand around the spot a card was played on. */
export const SPAWN_OFFSETS: Record<number, number[][]> = { 1: [[0, 0]], 2: [[-0.5, 0], [0.5, 0]], 3: [[0, -0.55], [-0.8, 0.4], [0.8, 0.4]], 4: [[-0.55, -0.45], [0.55, -0.45], [-0.55, 0.45], [0.55, 0.45]], 6: [[-0.95, -0.4], [0, -0.6], [0.95, -0.4], [-0.95, 0.5], [0, 0.45], [0.95, 0.5]] };

export class Match {
  time = 0;
  tick = 0;
  phase: Phase = 'play';
  result: MatchResult | null = null;
  readonly grid = new Int8Array(TILES);
  readonly lockUntil = new Float32Array(TILES);
  /** When each tile last changed color. */
  /** Explosions of this tick, colored at its end. */
  private readonly blasts: { side: Side; card: CardId; x: number; y: number; r: number }[] = [];
  /** Resistance of each tile, 1 = firmly held. Enemy blows wear it down; at 0 the tile changes hands. */
  readonly hold = new Float32Array(TILES).fill(1);
  /** Last time a tile was hit. Ground recovers when it is left alone. */
  readonly touched = new Float32Array(TILES).fill(-99);
  /** How many enemy tiles surround each tile, per side. Refreshed a few times per second. */
  private readonly density = [new Int8Array(TILES), new Int8Array(TILES)];
  counts: [number, number] = [TILES / 2, TILES / 2];
  players: [PlayerState, PlayerState];
  units: Unit[] = [];
  shots: Projectile[] = [];
  spells: PendingSpell[] = [];
  /** Things that happened this tick, for graphics and sound. Cleared at the start of every step. */
  events: SimEvent[] = [];
  /** Share of the arena held by side 0, sampled once per second. */
  history: number[] = [0.5];
  readonly rng: Rng;
  /** Characters that fell a moment ago, for the Grave Oracle. */
  private fallen: { side: Side; card: CardId; x: number; y: number; t: number }[] = [];
  private nextId = 1;
  private damageQueue: { unit: Unit; amount: number; side: Side; card: CardId; tag: DamageTag; by: Unit | null; src: Unit | null; last: boolean }[] = [];
  private readonly endless: boolean;
  /** Ground lead of side 0 when the tick began, before falling towers change it. */
  private edgeBefore = 0;
  readonly hasTowers: boolean;
  /** Ground under a standing tower, which cannot be taken. */
  private readonly footing = new Uint8Array(TILES);

  constructor(opts: MatchOptions) {
    this.rng = new Rng(opts.seed);
    this.endless = !!opts.endless;
    for (let i = 0; i < TILES; i++) this.grid[i] = i < TILES / 2 ? 1 : 0;
    const make = (side: Side): PlayerState => {
      const deck = opts.decks[side].slice(), fixed = opts.orders?.[side];
      const order = opts.orders ? (fixed ?? []).slice() : opts.keepOrder ? deck.slice() : this.rng.shuffle(deck.slice());
      return {
        energy: RULES.energy.start, deck, hand: order.slice(0, RULES.deck.hand), queue: order.slice(RULES.deck.hand),
        levels: opts.levels?.[side] ?? {}, energySpent: 0, plays: [], stats: {},
      };
    };
    this.players = [make(0), make(1)];
    this.refreshDensity();
    this.hasTowers = opts.towers ?? !this.endless;
    this.raiseTowers();
  }
  private raiseTowers(): void {
    if (!this.hasTowers) return;
    for (const [x, y] of RULES.towers.spots) for (const s of [0, 1] as Side[]) this.deploy(s, 'tower', s === 0 ? x : COLS - x, s === 0 ? y : ROWS - y);
    this.events = [];
  }
  private refreshFooting(): void {
    this.footing.fill(0);
    for (const u of this.units) if (u.def.tower && !u.dead) for (let i = 0; i < TILES; i++) if (dist((i % COLS) + 0.5, Math.floor(i / COLS) + 0.5, u.x, u.y) <= RULES.towers.holdRadius) this.footing[i] = u.side + 1;
  }

  // ---------------------------------------------------------------- queries

  towers(side: Side): Unit[] { return this.units.filter((u) => u.def.tower && u.side === side && !u.dead); }
  /** This tile cannot change hands right now: varnished, or under a standing tower. */
  private fixed(i: number): boolean { return this.lockUntil[i] > this.time || this.footing[i] === this.grid[i] + 1; }

  share(side: Side): number { return this.counts[side] / TILES; }
  owner(x: number, y: number): Side | -1 {
    const c = Math.floor(x), r = Math.floor(y);
    return c < 0 || r < 0 || c >= COLS || r >= ROWS ? -1 : (this.grid[r * COLS + c] as Side);
  }
  comebackBonus(side: Side): number {
    const c = RULES.comeback;
    return clamp((c.below - this.share(side)) / (c.below - c.fullAt), 0, 1) * c.maxBonus;
  }
  energyRate(side: Side): number {
    const fast = this.phase === 'fast' || this.phase === 'overtime';
    return (1 / RULES.energy.secondsPerPoint) * (fast ? RULES.match.fastEnergyMultiplier : 1) * (1 + this.comebackBonus(side));
  }
  timeLeft(): number {
    const end = RULES.match.lengthSec + (this.phase === 'overtime' ? RULES.match.overtimeSec : 0);
    return Math.max(0, end - this.time);
  }
  canPlace(side: Side, card: CardId, x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return false;
    const def = CARDS[card];
    if (def.kind === 'spell') return true;
    if (this.owner(x, y) !== side && def.power?.type !== 'burrow') return false;
    if (def.kind === 'building') {
      if (x < 0.8 || x > COLS - 0.8 || y < 0.8 || y > ROWS - 0.8) return false;
      for (const u of this.units) if (u.def.kind === 'building' && dist(u.x, u.y, x, y) < u.def.radius + def.radius) return false;
    }
    return true;
  }
  /** The legal tile closest to a point, so a drop that lands just outside your color still counts. */
  nearestSpot(side: Side, card: CardId, x: number, y: number, reach: number): [number, number] | null {
    if (this.canPlace(side, card, x, y)) return [x, y];
    let best: [number, number] | null = null, bd = reach * reach;
    for (let r = Math.max(0, Math.floor(y - reach)); r <= Math.min(ROWS - 1, y + reach); r++) for (let c = Math.max(0, Math.floor(x - reach)); c <= Math.min(COLS - 1, x + reach); c++) {
      const tx = clamp(x, c + 0.2, c + 0.8), ty = clamp(y, r + 0.2, r + 0.8), d = (tx - x) ** 2 + (ty - y) ** 2;
      if (d < bd && this.canPlace(side, card, tx, ty)) { bd = d; best = [tx, ty]; }
    }
    return best;
  }
  /**
   * Where a card goes when the player points at ground it cannot stand on: straight down from the finger, toward the player's own
   * edge, onto the first legal spot. Only if there is none all the way down, the closest column beside it that has one below the finger.
   */
  homeSpot(side: Side, card: CardId, x: number, y: number): [number, number] | null {
    if (this.canPlace(side, card, x, y)) return [x, y];
    const home = side === 0 ? 1 : -1, down = (tx: number): [number, number] | null => {
      for (let ty = y; ty >= 0 && ty <= ROWS; ty += home * 0.25) { const r = Math.floor(ty), at = clamp(ty, r + 0.2, r + 0.8); if (this.canPlace(side, card, tx, at)) return [tx, at]; }
      return null;
    };
    for (let k = 0; k < COLS; k++) {
      const a = x - k >= 0.2 ? down(x - k) : null, b = k && x + k <= COLS - 0.2 ? down(x + k) : null;
      if (a || b) return !b || (a && (a[1] - b[1]) * home <= 0) ? a : b;
    }
    return null;
  }
  canPlay(side: Side, handIndex: number, x: number, y: number): boolean {
    const card = this.players[side].hand[handIndex];
    return !!card && !this.result && this.players[side].energy >= CARDS[card].cost && this.canPlace(side, card, x, y);
  }

  // ---------------------------------------------------------------- commands

  play(side: Side, handIndex: number, x: number, y: number): boolean {
    if (!this.canPlay(side, handIndex, x, y)) return false;
    const p = this.players[side];
    const card = p.hand[handIndex];
    const def = CARDS[card];
    p.energy -= def.cost;
    p.energySpent += def.cost;
    p.hand[handIndex] = p.queue.shift()!;
    p.queue.push(card);
    p.plays.push({ card, t: this.time, x, y });
    this.stat(side, card).played++;
    this.events.push({ type: 'play', side, card, x, y });
    this.deploy(side, card, x, y);
    return true;
  }

  /** Online: repeats a play of the opponent that the server has already checked. Their hand and energy stay unknown here. */
  playRemote(side: Side, card: CardId, x: number, y: number): void {
    this.players[side].energySpent += CARDS[card].cost;
    this.stat(side, card).played++;
    this.events.push({ type: 'play', side, card, x, y });
    this.deploy(side, card, x, y);
  }

  /** Empties the arena and splits it in half again. The tutorial uses it between lessons. */
  resetField(): void {
    this.units = []; this.shots = []; this.spells = []; this.damageQueue = []; this.fallen = [];
    for (let i = 0; i < TILES; i++) { this.grid[i] = i < TILES / 2 ? 1 : 0; this.lockUntil[i] = 0; this.hold[i] = 1; this.touched[i] = -99; }
    this.footing.fill(0); this.counts = [TILES / 2, TILES / 2]; this.refreshDensity(); this.raiseTowers();
  }

  /** Puts a card on the field without checking energy or hand. Used by play(), the tutorial and tests. */
  deploy(side: Side, card: CardId, x: number, y: number, count = CARDS[card].count): Unit[] {
    const def = CARDS[card];
    if (def.kind === 'spell') {
      const spell: PendingSpell = { id: this.nextId++, side, card, x, y, t: 0, total: def.spell!.delay, n: 0 };
      this.spells.push(spell);
      this.events.push({ type: 'spellCast', spell });
      return [];
    }
    const boost = 1 + RULES.levels.bonusPerLevel * ((this.players[side].levels[card] ?? 1) - 1);
    const flip = side === 0 ? 1 : -1;
    const out: Unit[] = [];
    (SPAWN_OFFSETS[count] ?? SPAWN_OFFSETS[1]).forEach(([ox, oy], i) => {
      const ux = clamp(x + ox * flip, M.wallMargin, COLS - M.wallMargin);
      const uy = clamp(y + oy * flip, M.wallMargin, ROWS - M.wallMargin);
      const hp = Math.round(def.hp * boost);
      const u: Unit = {
        id: this.nextId++, side, card, def, x: ux, y: uy, px: ux, py: uy, vx: 0, vy: 0,
        hp, maxHp: hp, damage: Math.round(def.damage * boost), age: 0, deploy: def.power?.type === 'burrow' || def.power?.type === 'landing' ? def.power.sec! : M.deploySec, dead: false,
        target: null, retarget: 0, chase: 0, ignoreId: -1, ignoreUntil: 0, windup: 0, cooldown: 0, hits: 0,
        goal: -1, regoal: 0, bannedGoal: -1, slowUntil: 0, moving: false,
        watchX: ux, watchY: uy, watchT: 0, stuckTime: 0, absorbed: 0,
        dirX: 0, dirY: side === 0 ? -1 : 1, pulse: def.power?.type === 'summon' ? 1.2 : def.power?.type === 'taunt' ? 0 : def.power?.pulseSec && def.power.type !== 'spread' ? def.power.pulseSec : 0, paintRadius: 0, slot: i, spilled: false, ghostUntil: 0,
        combat: false, recover: 0, lunge: 0, lungeCooldown: 0, lungeHit: false, cover: false, pressed: false, stamina: RANGED.retreatSec, hold: 0, freeUntil: 0, closest: 1e9, run: 0, kills: 0, shieldUntil: 0, coatUntil: 0, rustUntil: 0, extraLife: 0, streak: 0, streakId: -1, stunUntil: 0, hasteUntil: 0, haste: 0,
        copy: false, markUntil: 0, mightUntil: 0, might: 0, cloakUntil: 0, rootUntil: 0, iceUntil: 0, fireUntil: 0, fire: null, calmUntil: 0, readyAt: 0, webFreeAt: 0,
        siegeTile: -1, momentumUntil: 0, defending: -1, backup: 0, mired: false, state: 'landing', stateT: 0, hurtAt: -99,
      };
      this.units.push(u);
      out.push(u);
      this.events.push({ type: 'spawn', unit: u });
    });
    if (def.tower) { out[0].deploy = 0; this.refreshFooting(); }
    return out;
  }

  /** One weaker, see-through copy of a character. It lives by the same rules, but nothing can copy it or call it back again. */
  private copyOf(side: Side, card: CardId, x: number, y: number, share: number, wait = 0.35): Unit {
    const [u] = this.deploy(side, card, x, y, 1); u.copy = true; u.maxHp = Math.max(1, Math.round(u.maxHp * share)); u.hp = u.maxHp; u.deploy = wait; return u;
  }
  private magic(kind: Magic, unit: Unit | null, side: Side, x: number, y: number, r = 1): void { this.events.push({ type: 'magic', kind, unit, side, x, y, r }); }

  // ---------------------------------------------------------------- main step

  step(): void {
    this.events = [];
    if (this.result) return;
    this.tick++;
    this.time += DT;
    this.edgeBefore = this.counts[0] - this.counts[1];
    if (this.tick % 6 === 0) { this.refreshDensity(); this.settleGround(6 * DT); }

    const fast = this.time >= RULES.match.lengthSec - RULES.match.fastEnergyLastSec;
    if (this.phase === 'play' && fast && !this.endless) { this.phase = 'fast'; this.events.push({ type: 'phase', phase: 'fast' }); }
    for (const s of [0, 1] as Side[]) {
      const p = this.players[s];
      p.energy = Math.min(RULES.energy.max, p.energy + this.energyRate(s) * DT);
    }

    // Alternate the update order every tick so neither side gets a hidden advantage.
    const n = this.units.length;
    for (let i = 0; i < n; i++) { const u = this.units[this.tick & 1 ? i : n - 1 - i]; if (u.dead) continue; this.updateUnit(u); this.updateState(u); }
    this.separate();
    this.updateShots();
    this.updateSpells();
    if (this.phase === 'overtime') this.meltTowers();
    this.applyDamage();
    this.applyBlasts();
    if (this.units.some((u) => u.dead)) this.units = this.units.filter((u) => !u.dead);
    if (this.tick % RULES.tickRate === 0) this.history.push(this.share(0));
    this.checkEnd();
  }

  private checkEnd(): void {
    const R = RULES.match, lead: Side | null = this.edgeBefore > 0 ? 0 : this.edgeBefore < 0 ? 1 : null;
    if (!this.hasTowers) { for (const s of [0, 1] as Side[]) if (this.share(s) >= R.takeoverShare) return this.finish(s, true); return; }
    const a = this.towers(0).length, b = this.towers(1).length, ahead: Side | null = a > b ? 0 : b > a ? 1 : null;
    // Both towers down is the way to win. If the last ones fall in the same instant, ground decides.
    if (!a || !b) return this.finish(ahead ?? lead, true);
    if (this.endless) return;
    if (this.phase === 'overtime') {
      // The next tower to fall ends it.
      if (ahead !== null) this.finish(ahead, false);
      else if (this.time >= R.lengthSec + R.overtimeSec) this.finish(lead, false);
    } else if (this.time >= R.lengthSec) {
      if (ahead === null) { this.phase = 'overtime'; this.events.push({ type: 'phase', phase: 'overtime' }); }
      else this.finish(ahead, false);
    }
  }

  /** Overtime: all towers drip away, faster the more ground the enemy holds, so ground breaks every tie. */
  private meltTowers(): void {
    const held = [this.share(0), this.share(1)], fell: Unit[] = [];
    for (const u of this.units) if (u.def.tower && !u.dead) { u.hp -= u.maxHp * RULES.towers.melt * held[1 - u.side] * DT; if (u.hp <= 0) { this.defeat(u); fell.push(u); } }
    for (const u of fell) { this.events.push({ type: 'death', unit: u, killer: null }); this.towerFell(u); }
  }
  /** A fallen tower bursts and its ground goes to the attacker. */
  private towerFell(u: Unit): void {
    const foe = (1 - u.side) as Side, T = RULES.towers; this.refreshFooting();
    const taken = this.capture(foe, 'tower', u.x, u.y, T.fallRadius);
    this.events.push({ type: 'rout', side: foe, x: u.x, y: u.y, r: T.fallRadius, taken }, { type: 'towerDown', unit: u, left: this.towers(u.side).length });
  }

  private finish(winner: Side | null, takeover: boolean): void {
    const overtime = this.phase === 'overtime';
    this.phase = 'ended';
    this.result = { winner, takeover, towers: [this.towers(0).length, this.towers(1).length], overtime, share: this.share(0), time: this.time };
    this.history.push(this.share(0));
    this.events.push({ type: 'end', result: this.result });
  }

  /** One readable state per character, derived from what it really did this tick. */
  private updateState(u: Unit): void {
    const t = u.target, foe = !t && u.defending >= 0 ? this.units.find((e) => e.id === u.defending) : undefined;
    const s: UnitState = u.deploy > 0 ? 'landing'
      : u.recover > 0 ? 'recovering'
      : u.combat && t ? (u.def.cls === 'tank' && u.windup <= 0 && this.time - u.hurtAt < 0.5 ? 'defending' : 'attacking')
      : u.siegeTile >= 0 || u.backup > 0 ? 'breaking'
      : t ? 'approaching'
      : foe ? (this.owner(foe.x, foe.y) === u.side || foe.siegeTile >= 0 ? 'defending' : 'approaching')
      : !u.moving ? 'searching'
      : (u.state === 'recovering' || u.state === 'returning') && (u.state === 'recovering' || u.stateT < M.returnSec) ? 'returning' : 'moving';
    if (s === u.state) u.stateT += DT; else { if (s === 'defending' && foe) this.events.push({ type: 'defend', unit: u, target: foe }); u.state = s; u.stateT = 0; }
  }

  // ---------------------------------------------------------------- ground

  /** How firmly a side defends a spot, 0..guardMax: every character standing nearby adds to it, Tanks and buildings most. */
  guardAt(side: Side, x: number, y: number): number {
    let g = 0;
    for (const u of this.units) if (u.side === side && !u.dead && u.deploy <= 0 && !u.def.flying && !hidden(u) && dist(u.x, u.y, x, y) <= S.guardRadius) g += S.guard[u.def.cls] * (this.time < u.slowUntil ? S.frozenGuard : 1);
    return Math.min(S.guardMax, g);
  }
  /** Ground close to a player's own end of the arena is tougher. */
  private toughness(i: number): number {
    const r = Math.floor(i / COLS), deep = this.grid[i] === 0 ? r / (ROWS - 1) : 1 - r / (ROWS - 1);
    return 1 + S.homeDepthBonus * Math.max(0, deep * 2 - 1);
  }
  /**
   * The only way ground changes hands: blows wear down the hold of enemy tiles inside a circle.
   * Defenders nearby absorb part of it. Returns the tiles that gave way.
   */
  pressure(side: Side, card: CardId, x: number, y: number, r: number, power: number, guard = this.guardAt((1 - side) as Side, x, y), /** A blow meant for the ground: the tile it was aimed at always changes color. */ aimed = false): number {
    let n = 0; if (aimed && this.claim(side, x, y, r)) n++;
    const c0 = Math.max(0, Math.floor(x - r)), c1 = Math.min(COLS - 1, Math.floor(x + r));
    const r0 = Math.max(0, Math.floor(y - r)), r1 = Math.min(ROWS - 1, Math.floor(y + r));
    const cc = Math.floor(x), cr = Math.floor(y), force = power * (1 - guard);
    for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) {
      const d = dist(col + 0.5, row + 0.5, x, y), center = col === cc && row === cr;
      if ((d <= r || center) && this.wear(side, row * COLS + col, force * (center ? 1 : 1 - S.falloff * (d / r)))) n++;
    }
    if (n) this.stat(side, card).tiles += n;
    return n;
  }
  /**
   * Takes every tile inside a circle at once: no resistance, no defenders, no varnish, not even the ground under a tower.
   * Used by everything that explodes, so an explosion always leaves its full circle in the color of its owner.
   */
  capture(side: Side, card: CardId, x: number, y: number, r: number): number {
    let n = 0;
    for (let row = Math.max(0, Math.floor(y - r)); row <= Math.min(ROWS - 1, Math.floor(y + r)); row++) for (let col = Math.max(0, Math.floor(x - r)); col <= Math.min(COLS - 1, Math.floor(x + r)); col++) {
      const i = row * COLS + col; if (dist(col + 0.5, row + 0.5, x, y) > r && !(col === Math.floor(x) && row === Math.floor(y))) continue;
      if (this.grid[i] !== side) { this.lockUntil[i] = 0; this.turn(side, i, S.captureHold); n++; } else { this.hold[i] = Math.max(this.hold[i], S.captureHold); this.touched[i] = -99; }
    }
    if (n) this.stat(side, card).tiles += n;
    return n;
  }
  /** Turns over the nearest enemy tile inside a circle, however well it is held. Only varnish and a standing tower prevent it. */
  private claim(side: Side, x: number, y: number, r: number): boolean {
    let best = -1, bd = 1e9; r = Math.max(r, S.claimReach); // several small shots in a row each find a tile of their own
    for (let row = Math.max(0, Math.floor(y - r)); row <= Math.min(ROWS - 1, Math.floor(y + r)); row++) for (let col = Math.max(0, Math.floor(x - r)); col <= Math.min(COLS - 1, Math.floor(x + r)); col++) {
      const i = row * COLS + col, d = dist(col + 0.5, row + 0.5, x, y); if ((side ? d <= bd : d < bd) && d <= r && this.grid[i] !== side && !this.fixed(i)) { bd = d; best = i; } // of two equally near, the one further ahead
    }
    if (best < 0) return false; this.turn(side, best, S.freshHold); return true;
  }
  /** The one place where a tile changes color. */
  private turn(side: Side, i: number, hold: number): void { this.grid[i] = side; this.hold[i] = hold; this.touched[i] = -99; this.counts[side]++; this.counts[1 - side]--; }
  private wear(side: Side, i: number, amount: number): boolean {
    if (this.grid[i] === side || this.fixed(i)) return false;
    // The final push: ground gives way faster in the last stretch, so a match stays open to the end.
    const late = this.phase === 'play' ? 1 : 1 + S.finalPush;
    this.hold[i] -= (amount * S.power * late) / this.toughness(i); this.touched[i] = this.time;
    if (this.hold[i] > 1e-4) return false;
    this.turn(side, i, S.freshHold); return true; // firms up right away
  }
  private pressureLine(side: Side, card: CardId, x0: number, y0: number, x1: number, y1: number, power: number): number {
    const steps = Math.ceil(dist(x0, y0, x1, y1) * 2), force = power * (1 - this.guardAt((1 - side) as Side, x1, y1));
    let n = 0, last = -1;
    for (let s = 0; s <= steps; s++) {
      const c = Math.floor(x0 + ((x1 - x0) * s) / steps), r = Math.floor(y0 + ((y1 - y0) * s) / steps), i = r * COLS + c;
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS || i === last) continue;
      last = i; if (this.wear(side, i, force)) n++;
    }
    if (n) this.stat(side, card).tiles += n;
    return n;
  }
  /** Ground left alone regains its hold. It never changes color by itself: only blows, explosions and won fights do that. */
  private settleGround(dt: number): void {
    for (let i = 0; i < TILES; i++) if (this.hold[i] < 1 && this.time - this.touched[i] > S.recoverDelaySec) this.hold[i] = Math.min(1, this.hold[i] + S.recoverPerSec * dt);
  }

  private refreshDensity(): void {
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      let zero = 0, total = 0;
      for (let y = Math.max(0, r - 1); y <= Math.min(ROWS - 1, r + 1); y++)
        for (let x = Math.max(0, c - 1); x <= Math.min(COLS - 1, c + 1); x++) { total++; if (this.grid[y * COLS + x] === 0) zero++; }
      this.density[0][r * COLS + c] = total - zero;
      this.density[1][r * COLS + c] = zero;
    }
  }

  stat(side: Side, card: CardId): CardStats {
    card = CARDS[card].token ?? card;
    return (this.players[side].stats[card] ??= { played: 0, tiles: 0, damage: 0, kills: 0 });
  }

  // ---------------------------------------------------------------- units

  private fwd(side: Side): number { return side === 0 ? -1 : 1; }

  /** The friendly front-liner a ranged character at (x, y) would be standing behind, if any. Also used by the placement preview. */
  coverAt(side: Side, x: number, y: number, maxAhead = RANGED.coverMax): Unit | null {
    const f = this.fwd(side);
    let best: Unit | null = null, bestA = 1e9;
    for (const m of this.units) {
      if (m.side !== side || !isFront(m)) continue;
      const ahead = (m.y - y) * f;
      if (ahead < RANGED.coverMin || ahead > maxAhead || Math.abs(m.x - x) > RANGED.coverWidth) continue;
      if (ahead < bestA) { bestA = ahead; best = m; }
    }
    return best;
  }

  /** Refreshes what a ranged character knows about its surroundings. */
  private lookAround(u: Unit): void {
    if (!isBack(u.def)) return;
    u.cover = !!this.coverAt(u.side, u.x, u.y);
    const foe = this.nearestThreat(u);
    u.pressed = !!foe && gap(u, foe) < RANGED.pressedDistance;
  }
  private nearestThreat(u: Unit): Unit | null {
    let best: Unit | null = null, bestD = 1e9;
    for (const e of this.units) if (e.side !== u.side && isFront(e)) { const d = gap(u, e); if (d < bestD) { bestD = d; best = e; } }
    return best;
  }

  private setTarget(u: Unit, t: Unit | null): void {
    if (t === u.target) return;
    u.target = t; u.chase = 0; u.closest = 1e9;
  }
  private leaveCombat(u: Unit, won: boolean): void {
    if (!u.combat) return;
    u.combat = false;
    this.events.push({ type: 'disengage', unit: u, won });
  }

  private updateUnit(u: Unit): void {
    u.px = u.x; u.py = u.y;
    u.age += DT;
    u.moving = false;
    const def = u.def;
    if (u.deploy > 0) {
      u.deploy -= DT;
      if (u.deploy <= 0 && def.power?.type === 'burrow') this.burst(u, def.power.radius!, u.damage);
      if (u.deploy <= 0 && def.power?.type === 'landing' && !u.copy) {
        // Nobody stood there? Then the crash is not wasted: the first blow of the fight becomes one.
        if (this.crash(u, u.x, u.y)) u.readyAt = this.time + def.power.pulseSec!;
      }
      return;
    }
    // Characters are made of paint and slowly dry out, so a won fight is an opening, not a permanent army.
    if (def.kind === 'unit' && M.dryOutSec > 0) {
      u.mired = !def.flying && this.owner(u.x, u.y) !== u.side;
      // Whoever just won a fight catches its breath first: nothing may wear it down while no enemy is left.
      if (this.time >= u.calmUntil) u.hp -= u.maxHp * (1 / M.dryOutSec + (u.mired ? S.bitePerSec : 0)) * DT;
      if (u.hp <= 0) { this.defeat(u); this.deathPower(u); this.events.push({ type: 'expire', unit: u }); return; }
    }
    if (u.cloakUntil > 0 && u.cloakUntil <= this.time) u.cloakUntil = 0;
    if (u.fire && u.fireUntil > this.time && !u.fire.src.dead) { if (this.time >= u.fire.next) { u.fire.next += 0.5; this.queueDamage(u, u.fire.amount, u.fire.side, u.fire.card, 'normal', null, u.fire.src); } } else u.fire = null;
    // A building's time runs out even while something keeps it from working.
    if (def.lifetime && u.age >= def.lifetime + u.extraLife) { this.defeat(u); this.events.push({ type: 'expire', unit: u }); this.hatch(u); return; }
    if (this.time < u.stunUntil) { u.windup = 0; u.siegeTile = -1; this.brake(u); return; }
    const slow = (this.time < u.slowUntil ? 1 - CARDS.frostCan.spell!.slow! : 1) * (this.time < u.hasteUntil ? 1 + u.haste : 1) * (this.time < u.rustUntil ? 1 - CARDS.rustMoth.power!.share! : 1) * (def.power?.type === 'rage' ? 1 + def.power.haste! * (1 - u.hp / u.maxHp) : 1);
    const tempo = slow * (u.cover ? 1 + RANGED.coverHaste : 1) * (u.pressed ? RANGED.pressedTempo : 1);
    if (u.cooldown > 0) u.cooldown -= DT * tempo;
    if (u.lungeCooldown > 0) u.lungeCooldown -= DT;
    if (u.lunge > 0) u.lunge -= DT;
    this.updateAura(u, def.kind === 'building' ? slow : 1);
    if (u.dead) return;

    // Drop targets that died or got away.
    if (u.target && lost(u)) {
      const won = u.target.dead;
      this.setTarget(u, null); u.windup = 0; u.retarget = 0;
      if (won && u.combat) u.recover = M.recoverSec;
    }
    u.retarget -= DT;
    if (u.retarget <= 0 && (u.windup <= 0 || u.siegeTile >= 0)) {
      u.retarget = M.targetEverySec;
      this.lookAround(u);
      // A target is kept once chosen. See targeting.ts for the only reasons to change it.
      if (u.target?.def.tower && !this.towerOpen(u, u.target)) this.setTarget(u, null);
      if (!u.target) this.setTarget(u, pickTarget(u, this.units, this.time, (t) => this.towerOpen(u, t)));
      else { const near = interrupts(u, this.units, this.time); if (near) this.setTarget(u, near); }
      if (!u.target && u.recover <= 0) this.leaveCombat(u, false);
    }

    const t = u.target;
    const d = t ? gap(u, t) : 1e9;
    if (t && d <= def.range + (u.windup > 0 && u.siegeTile < 0 ? 0.9 : 0)) {
      if (u.siegeTile >= 0) { u.siegeTile = -1; u.windup = 0; }
      u.chase = 0; u.recover = 0; u.watchT = 0; u.defending = -1;
      if (!u.combat) { u.combat = true; u.stuckTime = 0; this.events.push({ type: 'engage', unit: u, target: t }); }
      if (def.power?.type === 'rush' && u.run >= def.power.runUp!) return this.ram(u, t);
      if (def.power?.type === 'charge' && u.run >= def.power.runUp!) { this.charge(u, t); return; }
      if (u.windup > 0) {
        u.windup -= DT * slow;
        if (u.windup <= 0) { this.strike(u, t); u.cooldown = def.interval * (1 - M.windupShare); }
      } else if (u.cooldown <= 0) {
        u.windup = def.interval * M.windupShare;
        this.events.push({ type: 'attack', unit: u, duration: u.windup / slow, target: t, tx: t.x, ty: t.y });
      } else if (this.backOff(u, slow)) return;
      if (def.kind !== 'building') { this.brake(u); u.run = 0; }
      return;
    }
    if (u.siegeTile >= 0 && this.dig(u, slow, d)) return;
    u.windup = 0;
    if (def.kind === 'building') { if (!t) this.leaveCombat(u, false); return; }
    if (def.minRange && t && d < def.minRange) this.setTarget(u, null);
    if (u.recover > 0) {
      // A breath after a win, then straight on to the next enemy or the next stretch of ground.
      u.recover -= DT; u.watchT = 0; this.brake(u);
      if (u.recover <= 0) this.leaveCombat(u, true);
      return;
    }
    if (!t) return this.advance(u, slow);
    this.approach(u, t, d, slow);
  }

  private brake(u: Unit): void { u.vx *= 0.6; u.vy *= 0.6; }

  private approach(u: Unit, t: Unit, d: number, slow: number): void {
    const def = u.def;
    // Give up only on somebody who keeps getting away, never on an enemy within reach.
    if (d < u.closest - 0.1) { u.closest = d; u.chase = 0; }
    u.chase += DT;
    if (u.chase > M.chaseGiveUpSec) { u.ignoreId = t.id; u.ignoreUntil = this.time + M.chaseIgnoreSec; this.setTarget(u, null); u.ghostUntil = this.time + 1; }
    const far = def.power?.type === 'dash' || def.power?.type === 'pounce' ? def.power : null;
    if (def.cls === 'melee' && def.power?.type !== 'rush' && u.lungeCooldown <= 0 && this.time >= u.rootUntil && d >= MELEE.lungeMin && d <= (far ? far.radius! : MELEE.lungeMax) && (far?.type === 'pounce' || !inTheWay(this.units, u, t, def.radius * 0.5, false))) {
      u.lunge = MELEE.lungeSec; u.lungeCooldown = far ? far.every! : MELEE.lungeCooldownSec; u.lungeHit = true;
      this.events.push({ type: 'lunge', unit: u, target: t });
    }
    // Each member of a group aims at its own side of the target, so swarms surround it.
    const s = def.count > 1 ? DIRS[(u.slot * 3) % 8] : [0, 0];
    this.moveToward(u, t.x + s[0] * t.def.radius, t.y + s[1] * t.def.radius, slow * (u.lunge > 0 ? MELEE.lungeSpeed * (far ? 1.5 : 1) : this.stride(u)));
  }
  /** Ramhorn picks up speed once it is rolling. */
  private stride(u: Unit): number { return u.def.power?.type === 'charge' && u.run >= u.def.power.runUp! ? 1 + u.def.power.haste! : 1; }

  /** Ranged characters step away from a front-liner between two shots, until they run out of breath or of room. */
  private backOff(u: Unit, slow: number): boolean {
    if (!isBack(u.def) || u.def.range < 1) return false;
    const foe = this.nearestThreat(u);
    if (!foe || gap(u, foe) > RANGED.safeDistance) { u.stamina = Math.min(RANGED.retreatSec, u.stamina + DT * RANGED.retreatRegen); return false; }
    if (u.stamina <= 0) return false;
    const d = dist(u.x, u.y, foe.x, foe.y) || 1, home = -this.fwd(u.side) * 0.5;
    const ax = (u.x - foe.x) / d, ay = (u.y - foe.y) / d + home;
    const m = M.wallMargin + 0.3;
    if ((ay * home > 0 && (u.y < m || u.y > ROWS - m)) || u.x < m || u.x > COLS - m) return false;
    u.stamina -= DT;
    this.moveToward(u, u.x + ax * 2, u.y + ay * 2, slow * RANGED.retreatSpeed);
    return true;
  }

  // ---- fighting for ground

  /** First enemy tile between u and a point, if it is within reach. Tiles under varnish cannot be broken, so they do not count. */
  private groundAhead(u: Unit, tx: number, ty: number, reach: number): number {
    const len = dist(u.x, u.y, tx, ty), steps = Math.ceil(Math.min(reach, len) * 4);
    for (let s = 0; s <= steps; s++) {
      const k = steps ? (Math.min(reach, len) * s) / steps / (len || 1) : 0;
      const c = clamp(Math.floor(u.x + (tx - u.x) * k), 0, COLS - 1), r = clamp(Math.floor(u.y + (ty - u.y) * k), 0, ROWS - 1), i = r * COLS + c;
      if (this.grid[i] !== u.side && !this.fixed(i)) return i;
    }
    return -1;
  }
  /** Stops in front of enemy ground on the way to a point and starts working on it. */
  private breakThrough(u: Unit, tx: number, ty: number): boolean {
    if (u.def.flying) return false;
    const i = this.groundAhead(u, tx, ty, u.def.range > 1 ? S.rangedReach : S.reach);
    if (i < 0) return false;
    this.startDig(u, i); return true;
  }
  private startDig(u: Unit, i: number): void { u.siegeTile = i; u.stuckTime = 0; u.watchT = 0; u.watchX = u.x; u.watchY = u.y; this.brake(u); }

  /** One blow against the tile it picked: the same preparation and rhythm as an attack. False when there is nothing left to hit. */
  private dig(u: Unit, slow: number, enemyGap: number): boolean {
    const i = u.siegeTile, x = (i % COLS) + 0.5, y = Math.floor(i / COLS) + 0.5;
    if (this.grid[i] === u.side || this.fixed(i) || (u.windup <= 0 && u.target && enemyGap < 1e8)) { u.siegeTile = -1; u.windup = 0; u.regoal = 0; return false; }
    this.brake(u);
    if (u.windup > 0) {
      u.windup -= DT * slow;
      if (u.windup > 0) return true;
      u.cooldown = u.def.interval * (1 - M.windupShare); u.siegeTile = -1; u.regoal = 0;
      this.pound(u, x, y);
    } else if (u.cooldown <= 0) {
      u.windup = u.def.interval * M.windupShare;
      this.events.push({ type: 'siege', unit: u, duration: u.windup / slow, x, y });
    }
    return true;
  }
  private groundPower(u: Unit): number { return u.def.siege.power * (u.damage / u.def.damage) * (this.time < u.momentumUntil ? 1 + S.momentumBonus : 1); }
  private pound(u: Unit, x: number, y: number): void {
    const def = u.def, pd = def.projectile;
    if (pd) {
      const shot: Projectile = { id: this.nextId++, side: u.side, card: u.card, def: pd, damage: u.damage, sx: u.x, sy: u.y, tx: x, ty: y, x: u.x, y: u.y, t: 0, total: Math.max(0.05, dist(u.x, u.y, x, y) / pd.speed), target: null, tile: this.groundPower(u), from: u.id, tag: 'normal' };
      this.shots.push(shot);
      this.events.push({ type: 'pound', unit: u, x, y, taken: 0, guard: 0, sweep: false, crash: false }, { type: 'shoot', shot });
      return;
    }
    u.hits++;
    const sweep = def.power?.type === 'sweep' && u.hits % def.power.every! === 0;
    this.breakGround(u, x, y, this.groundPower(u), sweep ? def.power!.paintRadius! : def.siege.radius, sweep, false);
  }
  /** Lands a blow on the ground by hand. The ground splashes back, harder when it is well defended. */
  private breakGround(u: Unit, x: number, y: number, power: number, r: number, sweep: boolean, crash: boolean): void {
    const guard = this.guardAt((1 - u.side) as Side, x, y), taken = this.pressure(u.side, u.card, x, y, r, power, guard, true);
    if (this.time >= u.calmUntil) u.hp = Math.max(1, u.hp - u.maxHp * S.backlash * (1 + 2 * guard));
    if (taken) this.onTilesTaken(u, taken);
    this.events.push({ type: 'pound', unit: u, x, y, taken, guard, sweep, crash });
  }

  /** Enemy ground that is still worth a visit within r tiles. A leftover speck only holds somebody back who stands right beside it. */
  private openGround(u: Unit, r: number): boolean {
    let n = 0;
    for (let y = Math.max(0, Math.floor(u.y - r)); y <= Math.min(ROWS - 1, Math.floor(u.y + r)); y++) for (let x = Math.max(0, Math.floor(u.x - r)); x <= Math.min(COLS - 1, Math.floor(u.x + r)); x++) {
      const i = y * COLS + x; if (this.grid[i] !== u.side && !this.fixed(i) && dist(x + 0.5, y + 0.5, u.x, u.y) <= r && (++n > 2 || dist(x + 0.5, y + 0.5, u.x, u.y) <= M.speck)) return true;
    }
    return false;
  }
  /** Whether a tower is any of u's business now: it is close, or the ground around is done. Once chosen it takes a little more to let go of it. */
  towerOpen(u: Unit, t: Unit): boolean {
    const f = focusOf(u.def), had = u.target === t || u.defending === t.id, off = gap(u, t);
    return u.def.kind === 'building' || off <= Math.max(f.tower && f.tower + (had ? 1.5 : 0), u.def.range > 1 ? u.def.range : 0) || !this.openGround(u, had ? f.near * 0.6 : f.near);
  }
  /**
   * Nobody in sight: what an enemy further away is worth to u, in tiles of walking. Null: nothing to do with it. Invaders come
   * before others, then the classes this character likes to fight. A few friends per enemy are enough, the rest push the front.
   */
  private huntCost(u: Unit, e: Unit, led: boolean, ground: number): number | null {
    const d = dist(e.x, e.y, u.x, u.y), had = e.id === u.defending, breaker = u.def.targets === 'buildings', f = focusOf(u.def);
    if (e.dead || !isValid(u.def, u.side, e) || e.deploy > 0 || (e.id === u.ignoreId && this.time < u.ignoreUntil)) return null;
    const back = Math.max(0, -(e.y - u.y) * this.fwd(u.side)) * H.behind; if (breaker) return d + back;
    if (e.def.tower) return led || !this.towerOpen(u, e) ? null : d + back + RULES.towers.huntPenalty;
    const invades = this.owner(e.x, e.y) === u.side || e.siegeTile >= 0 || e.mired, radius = f.foe && isBack(u.def) ? Math.min(f.foe, u.def.sight + H.rangedExtra) : f.foe;
    // A shooter that walks behind a leader leaves the hunting to the leader.
    if (!u.def.damage || d > radius + (had ? 1.5 : 0) || (led && !invades)) return null;
    // Painting comes first: somebody who is not on this side's ground is only worth a walk that is hardly longer than the one to the next enemy ground.
    if (!invades && d + back > ground + H.detour + (had ? 1.5 : 0)) return null;
    if (!had) { let n = 0; for (const m of this.units) if (m !== u && m.side === u.side && (m.defending === e.id || m.target === e)) n++; if (n >= (e.def.heavy ? H.perHeavy : H.perEnemy)) return null; }
    return d + back - (invades ? H.invader : 0) - (u.def.prefers?.includes(e.def.cls) ? H.preferred : 0);
  }
  /** Whom to walk to. The one it already walks to stays, unless somebody else is clearly the better choice by now. */
  private hunt(u: Unit): Unit | null {
    const led = !!this.escort(u), ground = this.groundCost(u); let now: Unit | null = null, nowC = 0, best: Unit | null = null, bestC = 1e9;
    for (const e of this.units) { if (e.side === u.side) continue; const c = this.huntCost(u, e, led, ground); if (c === null) continue; if (e.id === u.defending) { now = e; nowC = c; } if (c < bestC) { bestC = c; best = e; } }
    return now && bestC > nowC - H.switchGain ? now : best;
  }

  /** A repairer goes to a damaged building nearby and stays with it until it is whole. */
  private tend(u: Unit, slow: number): boolean {
    let best: Unit | null = null, bd = M.goalRadius;
    for (const b of this.units) if (b.side === u.side && b.def.kind === 'building' && !b.dead && b.hp < b.maxHp && !hidden(b)) { const d = gap(u, b); if (d < bd) { bd = d; best = b; } }
    if (!best) return false;
    u.watchT = 0; u.goal = -1; u.defending = -1; if (bd > 0.7) this.moveToward(u, best.x, best.y, slow); else this.brake(u); return true;
  }
  /** No enemy in sight: walk to one that is near enough, or go and break enemy ground. */
  private advance(u: Unit, slow: number): void {
    if (u.def.power?.type === 'rush') return this.rush(u, slow);
    if (u.def.power?.type === 'repair' && this.tend(u, slow)) return;
    if (u.retarget === M.targetEverySec || u.defending < 0) {
      const e = this.hunt(u);
      u.defending = e ? e.id : -1;
    }
    const foe = u.defending >= 0 ? this.units.find((e) => e.id === u.defending && !e.dead) : undefined;
    if (foe) {
      u.hold = 0; u.goal = -1;
      if (u.def.targets === 'buildings' || !this.breakThrough(u, foe.x, foe.y)) this.moveToward(u, foe.x, foe.y, slow * this.stride(u));
      return;
    }
    u.defending = -1;
    const lead = this.escort(u);
    // Forward limit for ranged characters: stay a few tiles behind the front-liner they follow.
    const limit = lead ? lead.y - this.fwd(u.side) * RANGED.followGap : null;
    if (lead && limit !== null) {
      const over = (u.y - limit) * this.fwd(u.side);
      if (over > 0.4 || (over > -0.4 && lead.combat && Math.abs(lead.x - u.x) < 1.5)) {
        u.hold += DT; u.goal = -1; u.watchT = 0;
        // Waiting in formation is no reason to be idle: shoot at the ground ahead of the leader.
        if (u.cooldown <= 0 && this.breakThrough(u, u.x, u.y + this.fwd(u.side) * S.rangedReach)) return;
        if (u.hold > M.holdFormationSec) { u.hold = 0; u.freeUntil = this.time + M.holdFormationSec * 1.5; }
        if (Math.abs(over) > 0.4 || Math.abs(lead.x - u.x) > 1) this.moveToward(u, lead.x + (u.x < lead.x ? -0.8 : 0.8), limit, slow * 0.6); else this.brake(u);
        return;
      }
    }
    u.hold = 0;
    u.regoal -= DT;
    // A stretch of ground stays the goal until it is done, cannot be had any more, or something clearly closer has turned up.
    if (u.goal < 0 || this.grid[u.goal] === u.side || this.fixed(u.goal) || u.regoal <= 0) {
      u.goal = this.pickGoal(u, limit);
      u.regoal = M.goalEverySec;
    }
    const gx = (u.goal % COLS) + 0.5, gy = Math.floor(u.goal / COLS) + 0.5;
    if (u.def.flying ? this.grid[u.goal] !== u.side && dist(u.x, u.y, gx, gy) <= u.def.range : false) return this.startDig(u, u.goal);
    if (this.breakThrough(u, gx, gy)) return;
    this.moveToward(u, gx, gy, slow);

    // Watchdog: if a walking unit hardly moved during the last second, send it somewhere else.
    u.watchT += DT;
    if (u.watchT >= 1) {
      if (dist(u.x, u.y, u.watchX, u.watchY) < u.def.speed * 0.2 * slow) { u.bannedGoal = u.goal; u.goal = -1; u.stuckTime += u.watchT; u.ghostUntil = this.time + 2.5; }
      else u.stuckTime = 0;
      u.watchX = u.x; u.watchY = u.y; u.watchT = 0;
    }
  }

  /** The front-liner a ranged character walks behind. Tanks are the first choice. */
  private escort(u: Unit): Unit | null {
    if (!isBack(u.def) || this.time < u.freeUntil) return null;
    let best: Unit | null = null, bestD = RANGED.followRadius;
    for (const m of this.units) {
      if (m.side !== u.side || m.deploy > 0 || !isFront(m) || m.def.power?.type === 'rush' || m.def.targets === 'buildings' && m.def.cls !== 'tank' || m.def.count > 1) continue;
      const d = dist(m.x, m.y, u.x, u.y) + (m.def.cls === 'tank' ? 0 : 2);
      if (d < bestD) { bestD = d; best = m; }
    }
    return best;
  }

  /** How far enemy ground is for u, as it counts when choosing: real distance, a little more behind its back or beyond the leader it follows. */
  private reachCost(u: Unit, i: number, limit: number | null): number {
    const dx = (i % COLS) + 0.5 - u.x, r = Math.floor(i / COLS) + 0.5, dy = r - u.y, f = this.fwd(u.side);
    return Math.sqrt(dx * dx + dy * dy) + Math.max(0, -dy * f) * M.behind + (limit !== null && (r - limit) * f > 0 ? M.beyondLeader : 0);
  }
  /** The closest enemy ground that can be painted, in tiles of walking. Everything that competes with painting is measured against it. */
  private groundCost(u: Unit, limit: number | null = null): number {
    let best = 1e9; for (let i = 0; i < TILES; i++) if (this.grid[i] !== u.side && !this.fixed(i)) best = Math.min(best, this.reachCost(u, i, limit)); return best;
  }
  /**
   * The next enemy ground to paint. Distance decides; only between tiles that are practically equally close do taste (full patches,
   * forward, no sharp turns, not where a friend works) and habit matter. So a far patch can never win from a near one.
   */
  private pickGoal(u: Unit, limit: number | null): number {
    if (this.time >= u.ghostUntil && u.def.power?.type !== 'rush') u.bannedGoal = -1;
    const fwd = this.fwd(u.side), dens = this.density[u.side], ban = u.bannedGoal, bx = ban % COLS, by = Math.floor(ban / COLS);
    const open = (i: number) => this.grid[i] !== u.side && !this.fixed(i) && (ban < 0 || dist(i % COLS, Math.floor(i / COLS), bx, by) > M.banRadius);
    let near = 1e9; const list: number[] = [], cost: number[] = [];
    // Between equally good tiles the first one wins, so each side looks from its own point of view.
    for (let k = 0; k < TILES; k++) { const i = u.side ? TILES - 1 - k : k; if (!open(i)) continue; const c = this.reachCost(u, i, limit); if (c < near) near = c; if (c <= near + M.nearSlack) { list.push(i); cost.push(c); } }
    if (u.goal >= 0 && open(u.goal) && this.reachCost(u, u.goal, limit) <= near + M.nearSlack + M.keepGoal) return u.goal;
    const v = Math.sqrt(u.vx * u.vx + u.vy * u.vy) || 1, hx = u.vx / v, hy = u.vy / v;
    const mates = this.units.filter((m) => m !== u && m.side === u.side && m.goal >= 0 && !m.target && dist(m.x, m.y, u.x, u.y) < 6);
    let best = -1, bestScore = -1e9;
    list.forEach((i, k) => {
      if (cost[k] > near + M.nearSlack) return; const c = i % COLS, r = Math.floor(i / COLS), dx = c + 0.5 - u.x, dy = r + 0.5 - u.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      let score = -cost[k] + dens[i] * M.densityWeight + clamp(dy * fwd, -2, 2) * M.forwardBias + ((dx * hx + dy * hy) / d) * M.momentum + (1 - this.hold[i]) * S.finishTile;
      for (const m of mates) if (Math.abs((m.goal % COLS) - c) <= 1 && Math.abs(Math.floor(m.goal / COLS) - r) <= 1) score -= M.crowdPenalty;
      if (score > bestScore) { bestScore = score; best = i; }
    });
    if (u.def.power?.type === 'rush') u.bannedGoal = -1;
    if (best >= 0) return best;
    u.bannedGoal = -1;
    // Everything reachable is locked: keep marching along the front instead of standing still.
    const right = u.x < 2 || (u.vx > 0.02 && u.x < COLS - 2);
    const col = right ? COLS - 1 : 0;
    return clamp(Math.floor(u.y) + fwd * 2, 1, ROWS - 2) * COLS + col;
  }

  private groundFactor(u: Unit): number {
    return this.owner(u.x, u.y) === u.side ? RULES.ground.ownSpeed : u.def.flying ? RULES.ground.flyEnemySpeed : u.def.targets === 'buildings' ? RULES.ground.breachSpeed : u.lunge > 0 ? 1 : u.target && u.def.cls === 'melee' ? MELEE.chargeGround : RULES.ground.enemySpeed;
  }

  private moveToward(u: Unit, tx: number, ty: number, slow: number): void {
    let dx = tx - u.x, dy = ty - u.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    dx /= d; dy /= d;
    if (!u.def.flying) {
      // Steer around buildings and around friends who are busy fighting.
      for (const b of this.units) {
        if (b === u || b === u.target || b.def.flying || hidden(b) || this.slipsPast(u, b)) continue;
        if (b.def.kind !== 'building' && !(b.side === u.side && b.combat) && !(b.side !== u.side && u.def.targets === 'buildings')) continue;
        const bx = b.x - u.x, by = b.y - u.y;
        const bd = Math.sqrt(bx * bx + by * by) || 1;
        const gap = bd - b.def.radius - u.def.radius;
        if (gap > 0.7 || bx * dx + by * dy <= 0) continue;
        const side = bx * dy - by * dx >= 0 ? 1 : -1;
        const w = 1.4 * (1 - Math.max(0, gap) / 0.7);
        dx += (-by / bd) * side * w; dy += (bx / bd) * side * w;
      }
      const l = Math.sqrt(dx * dx + dy * dy) || 1;
      dx /= l; dy /= l;
    }
    const speed = u.def.speed * this.groundFactor(u) * slow;
    u.vx += (dx * speed - u.vx) * M.turnRate;
    u.vy += (dy * speed - u.vy) * M.turnRate;
    this.applyMove(u);
  }

  private applyMove(u: Unit): void {
    if (this.time < u.rootUntil) { u.vx = u.vy = 0; u.run = 0; u.watchT = 0; u.stuckTime = 0; u.chase = 0; return; }
    u.x = clamp(u.x + u.vx * DT, M.wallMargin, COLS - M.wallMargin);
    u.y = clamp(u.y + u.vy * DT, M.wallMargin, ROWS - M.wallMargin);
    u.moving = true;
    u.run += Math.sqrt(u.vx * u.vx + u.vy * u.vy) * DT;
  }

  private onTilesTaken(u: Unit, n: number): void {
    if (u.def.power?.type !== 'absorb') return;
    u.absorbed += n;
    const heal = Math.min(u.maxHp - u.hp, n * u.def.power.healPerTile!);
    if (heal > 0) { u.hp += heal; this.events.push({ type: 'heal', unit: u, amount: heal }); }
  }

  /** Everything a character or building does to its surroundings by itself, and the end of a building's life. */
  private updateAura(u: Unit, tempo: number): void {
    const p = u.def.power, r = p?.radius ?? 0;
    if (p?.type === 'spread') {
      u.paintRadius = Math.min(1, u.age / p.growSec!) * r;
      u.pulse -= DT * tempo;
      if (u.pulse <= 0) { u.pulse = p.pulseSec!; this.pressure(u.side, u.card, u.x, u.y, Math.max(0.8, u.paintRadius), this.groundPower(u));
        // Whoever stands in the pool gets worn down with the ground.
        for (const e of this.units) if (e.side !== u.side && !e.dead && !hidden(e) && !e.def.flying && !e.def.tower && dist(e.x, e.y, u.x, u.y) - e.def.radius <= u.paintRadius) this.queueDamage(e, Math.round(p.amount! * (u.maxHp / u.def.hp)), u.side, u.card, 'normal', u); }
    } else if (p?.type === 'chillAura') {
      for (const e of this.units) if (e.side !== u.side && !e.dead && !hidden(e) && e.def.kind === 'unit' && dist(e.x, e.y, u.x, u.y) - e.def.radius <= r) e.slowUntil = Math.max(e.slowUntil, this.time + 0.3);
    } else if (p && p.pulseSec && (u.pulse -= DT * tempo) <= 0) {
      u.pulse = p.pulseSec; const power = u.maxHp / u.def.hp; let n = 0;
      if (p.type === 'heal') { for (const a of this.units) if (a !== u && a.side === u.side && a.def.kind === 'unit' && !a.dead && a.hp < a.maxHp && dist(a.x, a.y, u.x, u.y) <= r) { const h = Math.min(p.amount! * power, a.maxHp - a.hp); a.hp += h; n++; this.events.push({ type: 'heal', unit: a, amount: h }); } }
      else if (p.type === 'haste') { for (const a of this.units) if (a.side === u.side && a !== u && a.def.kind === 'unit' && !a.dead && dist(a.x, a.y, u.x, u.y) <= r) { this.hurry(a, p.haste!, p.pulseSec + 0.2); n++; } }
      else if (p.type === 'burn') { for (const e of this.units) if (e.side !== u.side && !e.dead && !hidden(e) && !e.def.flying && dist(e.x, e.y, u.x, u.y) - e.def.radius <= r) { this.queueDamage(e, Math.round(p.amount! * power), u.side, u.card, 'normal', u); n++; } }
      else if (p.type === 'summon') { for (const a of this.deploy(u.side, p.card!, u.x, u.y + this.fwd(u.side) * (u.def.radius + 0.5), p.every!)) { a.deploy = 0.4; n++; } }
      else if (p.type === 'repair') {
        for (const b of this.units) if (b.side === u.side && b.def.kind === 'building' && !b.dead && !hidden(b) && gap(u, b) <= r) { if (b.def.lifetime && b.extraLife < b.def.lifetime * 0.5) { b.extraLife += p.sec!; n++; } if (b.hp < b.maxHp) { this.mend(b, p.amount! * power * (b.def.tower ? p.share! : 1)); n++; } }
      } else if (p.type === 'bell') { for (const b of this.units) if (b !== u && b.side === u.side && b.def.kind === 'building' && !b.dead && !hidden(b) && dist(b.x, b.y, u.x, u.y) - b.def.radius <= r) { this.hurry(b, p.haste!, p.pulseSec + 0.3); n++; } }
      else if (p.type === 'taunt') {
        // Everybody who can hit it at all turns to it, and stays on it by the normal rule.
        for (const e of this.units) if (e.target !== u && drawnBy(e, u, this.time) && !(e.target?.def.power?.type === 'taunt' && !lost(e))) { this.setTarget(e, u); e.windup = 0; e.siegeTile = -1; e.recover = 0; n++; }
      } else if (p.type === 'trap' && u.age >= 1) {
        const near = (e: Unit, q: number) => e.side !== u.side && !e.dead && !hidden(e) && !e.def.flying && e.def.kind === 'unit' && e.deploy <= 0 && dist(e.x, e.y, u.x, u.y) - e.def.radius <= q;
        if (this.units.some((e) => near(e, 0.7))) {
          this.defeat(u); for (const e of this.units) if (near(e, r)) { this.queueDamage(e, Math.round(p.amount! * power), u.side, u.card, 'normal', u); e.stunUntil = Math.max(e.stunUntil, this.time + p.sec!); }
          this.events.push({ type: 'snap', unit: u, r }, { type: 'expire', unit: u }); this.capture(u.side, u.card, u.x, u.y, r * 0.75); return;
        }
      }
      else if (p.type === 'grow') { if (u.streak < p.every!) { const lvl = u.copy ? power : u.maxHp / u.def.hp / (1 + p.share! * u.streak); u.streak++; u.damage += Math.round(u.def.damage * lvl * p.amount!); const more = Math.round(u.def.hp * lvl * p.share!); u.maxHp += more; u.hp += more; this.magic('grow', u, u.side, u.x, u.y); } }
      else if (p.type === 'pack') { if (this.units.some((a) => a !== u && a.side === u.side && a.card === u.card && !a.dead && dist(a.x, a.y, u.x, u.y) <= r)) this.hurry(u, p.haste!, p.pulseSec + 0.2); }
      else if (p.type === 'banner') { for (const a of this.units) if (a !== u && a.side === u.side && a.def.damage && !a.dead && !a.def.tower && dist(a.x, a.y, u.x, u.y) - a.def.radius <= r) { a.might = p.share!; a.mightUntil = this.time + p.pulseSec + 0.3; n++; } }
      else if (p.type === 'regrow') { if (this.time - u.hurtAt > p.sec! && u.hp < u.maxHp) { this.mend(u, p.amount! * power); n++; } }
      else if (p.type === 'mint') { const me = this.players[u.side]; me.energy = Math.min(RULES.energy.max, me.energy + p.amount!); this.magic('mint', u, u.side, u.x, u.y); }
      else if (p.type === 'raise') {
        let i = -1, bd = r; this.fallen.forEach((f, k) => { const d = f.side === u.side ? dist(f.x, f.y, u.x, u.y) : 99; if (d <= bd) { bd = d; i = k; } });
        if (i < 0) u.pulse = 0.4; else { const [f] = this.fallen.splice(i, 1); this.magic('raise', this.copyOf(u.side, f.card, f.x, f.y, p.share!, 0.6), u.side, u.x, u.y); }
      }
      if (n) this.events.push({ type: 'aura', unit: u, r: r || 1.2, n });
    }
  }
  /** The egg of a Phoenix that nobody broke in time. */
  private hatch(u: Unit): void { const p = u.def.power; if (p?.type === 'hatch') this.magic('hatch', this.copyOf(u.side, p.card!, u.x, u.y, p.share!), u.side, u.x, u.y); }
  private freeze(e: Unit, sec: number): void { if (e.def.tower) sec *= 0.5; e.stunUntil = Math.max(e.stunUntil, this.time + sec); e.iceUntil = Math.max(e.iceUntil, this.time + sec); this.magic('freeze', e, e.side, e.x, e.y); }
  private earn(u: Unit, n: number): void { const p = this.players[u.side]; p.energy = Math.min(RULES.energy.max, p.energy + n); }
  /** Damage of a blow right now: next to a forge everybody hits harder. */
  private force(u: Unit): number { return u.damage * (this.time < u.mightUntil ? 1 + u.might : 1); }
  /** Pixie dust ends with the first blow, and that one lands harder. */
  private ambush(u: Unit): number {
    if (u.cloakUntil <= 0) return 1;
    const own = u.def.power?.type === 'dash' && u.cloakUntil <= u.readyAt; u.cloakUntil = 0; this.magic('reveal', u, u.side, u.x, u.y);
    return own ? 1 : 1 + CARDS.pixieDust.spell!.shield!; // Shade's own shadow only hides it
  }
  private mend(u: Unit, by: number): void { const had = u.hp; u.hp = Math.min(u.maxHp, u.hp + Math.round(by)); if (u.hp > had) this.events.push({ type: 'heal', unit: u, amount: u.hp - had }); }
  private hurry(u: Unit, by: number, sec: number): void { u.haste = this.time < u.hasteUntil ? Math.max(u.haste, by) : by; u.hasteUntil = Math.max(u.hasteUntil, this.time + sec); }
  /** Hurts enemies on the ground around a spot and takes the ground itself. */
  /** Royal Griffin comes down on a spot: damage and a stun for everybody around it. Returns how many it hit. */
  private crash(u: Unit, x: number, y: number): number {
    const p = u.def.power!; let n = 0; this.magic('landing', u, u.side, x, y, p.radius);
    for (const e of this.units) if (e.side !== u.side && !e.dead && !hidden(e) && dist(e.x, e.y, x, y) - e.def.radius <= p.radius!) { n++; this.queueDamage(e, Math.round(p.amount! * (u.maxHp / u.def.hp)), u.side, u.card, 'normal', u); if (!e.def.tower) e.stunUntil = Math.max(e.stunUntil, this.time + p.every!); }
    return n;
  }
  private burst(u: Unit, r: number, amount: number): void {
    for (const e of this.units) if (e.side !== u.side && !e.dead && !hidden(e) && !e.def.flying && dist(e.x, e.y, u.x, u.y) - e.def.radius <= r) this.queueDamage(e, Math.round(amount), u.side, u.card, 'normal', u);
    this.events.push({ type: 'blast', side: u.side, x: u.x, y: u.y, r });
    this.capture(u.side, u.card, u.x, u.y, r);
  }
  /** Ramhorn: the first blow after a run-up lands at once and hits much harder. */
  private charge(u: Unit, t: Unit): void {
    this.events.push({ type: 'ram', unit: u, target: t }, { type: 'strike', unit: u, sweep: false, target: t, lunge: true, tx: t.x, ty: t.y });
    this.hurt(t, u.damage * u.def.power!.ram!, u, 'ram'); u.run = 0; u.windup = 0; u.cooldown = u.def.interval * 0.8; this.brake(u);
  }

  /** Roller: a full-speed hit after a run-up. It shoves the victim, and keeps rolling only if the victim is knocked out. */
  private ram(u: Unit, t: Unit): void {
    const p = u.def.power!;
    const amount = Math.round(u.damage * p.ram! * (t.def.heavy ? p.vsHeavy! : 1));
    this.events.push({ type: 'ram', unit: u, target: t }, { type: 'strike', unit: u, sweep: false, target: t, lunge: false, tx: t.x, ty: t.y });
    this.hurt(t, amount, u, 'ram');
    if (t.def.kind !== 'building' && !t.def.heavy) {
      const d = dist(u.x, u.y, t.x, t.y) || 1, k = p.knock! * Math.min(1, u.def.mass / t.def.mass / 2);
      t.x = clamp(t.x + ((t.x - u.x) / d) * k, M.wallMargin, COLS - M.wallMargin); t.y = clamp(t.y + ((t.y - u.y) / d) * k, M.wallMargin, ROWS - M.wallMargin);
      t.windup = 0;
    }
    if (t.hp > amount) { u.run = 0; u.cooldown = u.def.interval * 0.5; this.brake(u); }
  }
  /**
   * Roller: clears the ground around it, one run-up after the other, closest and fullest patch first and never a patch deep in
   * enemy land while there is one beside it. Whoever stands in its way gets rammed. Towers only matter once the ground around is done.
   */
  private rush(u: Unit, slow: number): void {
    if (u.backup > 0) {
      // Rolls back the way it came for another run-up.
      u.backup -= DT;
      if (this.owner(u.x - u.dirX * 0.8, u.y - u.dirY * 0.8) === u.side) { const v = -u.def.speed * 0.75 * slow; u.vx += (u.dirX * v - u.vx) * 0.3; u.vy += (u.dirY * v - u.vy) * 0.3; this.applyMove(u); } else this.brake(u);
      u.run = 0; return;
    }
    u.regoal -= DT;
    if (u.goal >= 0 && u.regoal <= 0) { u.bannedGoal = u.goal; u.goal = -1; } // cannot get there: try another patch
    if (u.goal < 0 || this.grid[u.goal] === u.side || this.fixed(u.goal)) { u.goal = this.pickPatch(u); u.regoal = RO.giveUpSec; }
    if (u.goal < 0) {
      const e = this.hunt(u); u.defending = e ? e.id : -1; if (e) { this.moveToward(u, e.x, e.y, slow); return; }
      u.goal = this.pickGoal(u, null); // nothing close by and no tower: wherever the next enemy ground is
    }
    u.defending = -1; this.moveToward(u, (u.goal % COLS) + 0.5, Math.floor(u.goal / COLS) + 0.5, slow);
    const v = Math.sqrt(u.vx * u.vx + u.vy * u.vy) || 1, wall = this.groundAhead(u, u.x + (u.vx / v) * 0.95, u.y + (u.vy / v) * 0.95, 0.95);
    if (wall < 0) return;
    u.dirX = u.vx / v; u.dirY = u.vy / v;
    this.breakGround(u, (wall % COLS) + 0.5, Math.floor(wall / COLS) + 0.5, this.groundPower(u) * Math.min(1.5, 0.4 + u.run / u.def.power!.runUp!), u.def.siege.radius, false, true);
    u.backup = S.crashBackSec; this.brake(u);
    u.run = 0; u.stuckTime = 0; u.goal = -1;
  }
  /** The next patch for a Roller within its neighbourhood, or -1 when that is done. */
  private pickPatch(u: Unit): number {
    const R = focusOf(u.def).near, r = u.def.siege.radius, f = this.fwd(u.side), v = Math.sqrt(u.vx * u.vx + u.vy * u.vy) || 1, q = Math.floor(r);
    if (!this.openGround(u, R)) return -1;
    const mates = this.units.filter((m) => m !== u && m.side === u.side && m.card === u.card && m.goal >= 0), foes = this.units.filter((e) => e.def.kind === 'unit' && e.deploy <= 0 && isValid(u.def, u.side, e) && dist(e.x, e.y, u.x, u.y) < R + 2); let best = -1, bestC = 1e9;
    for (let a = 0; a < ROWS; a++) for (let b = 0; b < COLS; b++) {
      // Between equally good patches the first one wins, so each side looks from its own point of view.
      const y = u.side ? ROWS - 1 - a : a, x = u.side ? COLS - 1 - b : b, i = y * COLS + x, dx = x + 0.5 - u.x, dy = y + 0.5 - u.y, d = Math.sqrt(dx * dx + dy * dy);
      if (d > R || this.grid[i] === u.side || this.fixed(i) || i === u.bannedGoal) continue;
      let n = 0; for (let yy = Math.max(0, y - q); yy <= Math.min(ROWS - 1, y + q); yy++) for (let xx = Math.max(0, x - q); xx <= Math.min(COLS - 1, x + q); xx++) { const k = yy * COLS + xx; if (this.grid[k] !== u.side && !this.fixed(k) && dist(xx, yy, x, y) <= r) n++; }
      let c = d + Math.max(0, dy * f) * RO.depth - n * RO.value - ((dx * u.vx + dy * u.vy) / (v * (d || 1))) * RO.turn;
      for (const m of mates) if (dist(m.goal % COLS, Math.floor(m.goal / COLS), x, y) < r * 2) c += RO.mate;
      // A patch with somebody on it is worth more: rolled over, nobody is left to take it back. Shooters most of all.
      for (const e of foes) if (dist(e.x, e.y, x + 0.5, y + 0.5) < r) { c -= RO.foe + (u.def.prefers?.includes(e.def.cls) ? RO.prey : 0); break; }
      if (c < bestC) { bestC = c; best = i; }
    }
    u.bannedGoal = -1; return best;
  }

  private strike(u: Unit, t: Unit): void {
    u.hits++;
    const pw = u.def.power, lunge = u.lungeHit; u.lungeHit = false;
    if (pw?.type === 'detonate') {
      this.events.push({ type: 'strike', unit: u, sweep: false, target: t, lunge, tx: t.x, ty: t.y });
      this.defeat(u); this.burst(u, pw.radius!, u.damage); this.events.push({ type: 'expire', unit: u }); return;
    }
    const last = pw?.type === 'finish' && t.def.kind === 'unit' && t.hp <= t.maxHp * pw.share!, force = this.force(u) * this.ambush(u); if (last) this.magic('finish', t, u.side, u.x, u.y);
    const amount = Math.round(force * (lunge ? MELEE.lungeDamage : 1) * (last ? pw!.ram! : 1) * (lunge && pw?.type === 'dash' ? pw.ram ?? 1 : 1) * (t.def.heavy ? pw?.vsHeavy ?? 1 : 1));
    if (u.def.projectile) {
      const pd = u.def.projectile;
      const total = Math.max(0.05, dist(u.x, u.y, t.x, t.y) / pd.speed);
      const shot: Projectile = {
        id: this.nextId++, side: u.side, card: u.card, def: pd, damage: force, sx: u.x, sy: u.y,
        tx: t.x, ty: t.y, x: u.x, y: u.y, t: 0, total, target: t, tile: 0, from: u.id, tag: 'normal',
      };
      if (pw?.type === 'zeroIn') { u.streak = u.streakId === t.id ? Math.min(pw.every!, u.streak + 1) : 0; u.streakId = t.id; shot.damage = Math.round(force * (1 + pw.amount! * u.streak)); }
      if (pw?.type === 'pierce') { const d = dist(u.x, u.y, t.x, t.y) || 1; shot.tx = u.x + ((t.x - u.x) / d) * pw.radius!; shot.ty = u.y + ((t.y - u.y) / d) * pw.radius!; shot.total = pw.radius! / pd.speed; shot.target = null; shot.struck = []; }
      if (pw?.type === 'freezeHit' && u.hits % pw.every! === 0) shot.freeze = pw.sec!;
      this.shots.push(shot);
      this.events.push({ type: 'strike', unit: u, sweep: false, target: t, lunge: false, tx: t.x, ty: t.y }, { type: 'shoot', shot });
      if (pw?.type === 'volley') {
        const others = this.units.filter((e) => e !== t && isValid(u.def, u.side, e) && gap(u, e) <= u.def.range).sort((a, b) => gap(u, a) - gap(u, b) || a.id - b.id);
        // Stars without a target of their own follow the first one, a little weaker and one behind the other. Towers only take one.
        for (let i = 0; i < pw.every! - 1; i++) {
          const o = others[i] ?? (t.def.tower ? null : t); if (!o) break;
          const more: Projectile = { ...shot, id: this.nextId++, damage: o === t ? force * pw.share! : force, target: o, tx: o.x, ty: o.y, total: Math.max(0.05, dist(u.x, u.y, o.x, o.y) / pd.speed) + (o === t ? 0.13 * (i + 1) : 0) }; this.shots.push(more); this.events.push({ type: 'shoot', shot: more });
        }
      }
      return;
    }
    const sweep = pw?.type === 'sweep' && u.hits % pw.every! === 0;
    this.events.push({ type: 'strike', unit: u, sweep, target: t, lunge, tx: t.x, ty: t.y });
    if (pw?.type === 'landing' && !u.copy && this.time >= u.readyAt) { u.readyAt = this.time + pw.pulseSec!; this.crash(u, t.x, t.y); }
    if (pw?.type === 'rust') { t.rustUntil = this.time + pw.sec!; }
    if (pw?.type === 'pounce' && lunge) {
      this.magic('pounce', u, u.side, t.x, t.y, pw.paintRadius);
      for (const e of this.units) if (e !== t && isValid(u.def, u.side, e) && dist(e.x, e.y, t.x, t.y) - e.def.radius <= pw.paintRadius!) this.hurt(e, amount, u);
      this.pressure(u.side, u.card, t.x, t.y, pw.paintRadius!, this.groundPower(u));
    }
    if (pw?.type === 'gust') return this.gust(u, t, amount);
    if (!sweep) {
      // A heavy swing also catches whoever stands right around the target.
      const near = u.def.cleave ? this.units.filter((o) => o !== t && o.side !== u.side && !o.dead && !o.def.flying && dist(o.x, o.y, t.x, t.y) <= u.def.cleave! + o.def.radius) : [];
      if (lunge && pw?.type === 'dash') this.vanish(u);
      this.hurt(t, amount, u); for (const o of near) this.hurt(o, amount, u); return;
    }
    // Wide sweep: hits everyone in front and shakes the ground under them.
    const d = dist(u.x, u.y, t.x, t.y) || 1;
    const fx = (t.x - u.x) / d, fy = (t.y - u.y) / d;
    for (const e of this.units) {
      if (!isValid(u.def, u.side, e)) continue;
      if (e === t || (gap(u, e) <= pw!.radius! && (e.x - u.x) * fx + (e.y - u.y) * fy > 0)) this.hurt(e, amount, u);
    }
    this.pressure(u.side, u.card, u.x + fx * 1.2, u.y + fy * 1.2, pw!.paintRadius!, this.groundPower(u));
  }

  /** Bellows Bear: hits everybody in front of it and throws them back. Heavy characters only stagger. */
  private gust(u: Unit, t: Unit, amount: number): void {
    const p = u.def.power!, d = dist(u.x, u.y, t.x, t.y) || 1, fx = (t.x - u.x) / d, fy = (t.y - u.y) / d, hit: Unit[] = [];
    for (const e of this.units) {
      if (!isValid(u.def, u.side, e)) continue;
      const g = dist(u.x, u.y, e.x, e.y) || 1; if (e !== t && !(gap(u, e) <= p.radius! && ((e.x - u.x) * fx + (e.y - u.y) * fy) / g > 0.6)) continue;
      this.hurt(e, amount, u); if (e.def.kind === 'building') continue;
      const k = p.pull! * (e.def.mass > 6 ? 0.25 : 1); e.x = clamp(e.x + fx * k, M.wallMargin, COLS - M.wallMargin); e.y = clamp(e.y + fy * k, M.wallMargin, ROWS - M.wallMargin); if (e.def.mass <= 6) { e.windup = 0; e.siegeTile = -1; e.run = 0; } hit.push(e);
    }
    this.events.push({ type: 'gust', unit: u, dx: fx, dy: fy, r: p.radius!, hit });
  }

  /** Hand-to-hand damage. This is where class strengths apply: Melee tears into Ranged, Tanks shrug off close hits. */
  private hurt(unit: Unit, amount: number, by: Unit, tag: DamageTag = 'normal'): void {
    if (unit.dead) return;
    if ((unit.def.cls === 'ranged' || unit.def.cls === 'support') && by.def.cls === 'melee') { amount *= MELEE.vsRanged; if (tag === 'normal') tag = 'strong'; }
    else if (unit.def.cls === 'tank') { amount *= 1 - TANK.armorVsMelee; if (tag === 'normal') tag = 'armor'; }
    this.queueDamage(unit, Math.round(amount), by.side, by.card, tag, by);
    if (unit.def.power?.type === 'thorns' && this.time >= unit.stunUntil) this.queueDamage(by, Math.round(amount * unit.def.power.amount!), unit.side, unit.card, 'normal', unit);
  }
  private queueDamage(unit: Unit, amount: number, side: Side, card: CardId, tag: DamageTag = 'normal', by: Unit | null = null, src: Unit | null = by): void {
    if (unit.dead) return; const last = !!src?.dead;
    if (unit.def.tower) amount = Math.round(amount * (CARDS[card].vsTower ?? 1));
    // Moon Dancer slips away from a blow now and then, and appears a few steps further back.
    const bl = unit.def.power;
    if (bl?.type === 'blink' && this.time >= unit.readyAt && this.time >= unit.stunUntil && unit.deploy <= 0) {
      const from = by ?? unit.target, d = from ? dist(unit.x, unit.y, from.x, from.y) || 1 : 1, dx = from ? (unit.x - from.x) / d : 0, dy = from ? (unit.y - from.y) / d : -this.fwd(unit.side), x = unit.x, y = unit.y;
      unit.readyAt = this.time + bl.every!; unit.windup = 0; unit.siegeTile = -1;
      if (this.time >= unit.rootUntil) { unit.x = clamp(unit.x + dx * bl.radius!, M.wallMargin, COLS - M.wallMargin); unit.y = clamp(unit.y + dy * bl.radius!, M.wallMargin, ROWS - M.wallMargin); }
      this.magic('blink', unit, unit.side, x, y); return;
    }
    if (this.time < unit.markUntil) amount = Math.round(amount * (1 + CARDS.foxBard.power!.share!));
    if (unit.def.cls === 'tank' && CARDS[card].cls === 'ranged') { amount = Math.round(amount * RANGED.vsTank); tag = 'strong'; }
    if (this.time < unit.shieldUntil) { amount = Math.round(amount * (1 - CARDS.varnish.spell!.shield!)); tag = 'armor'; }
    if (unit.def.power?.type === 'shell') { const most = Math.round((unit.def.power.amount! * unit.maxHp) / unit.def.hp); if (amount > most) { amount = most; tag = 'armor'; } }
    if (this.time < unit.coatUntil) { amount = Math.round(amount * (1 - CARDS.stoneCoat.spell!.shield!)); tag = 'armor'; }
    // Shield Badger stands in for its friends: part of every hit on them lands on it instead.
    if (unit.def.kind === 'unit' && unit.def.power?.type !== 'guard') {
      const b = this.units.find((o) => o.side === unit.side && !o.dead && o.def.power?.type === 'guard' && o.deploy <= 0 && this.time >= o.stunUntil && dist(o.x, o.y, unit.x, unit.y) <= o.def.power.radius!);
      if (b) { const part = Math.round(amount * b.def.power!.share!), through = Math.round(part * b.def.power!.amount!); amount -= part; tag = 'armor'; if (through > 0) this.damageQueue.push({ unit: b, amount: through, side, card, tag, by, src, last }); }
    }
    this.damageQueue.push({ unit, amount, side, card, tag, by, src, last });
  }

  /**
   * The one way out of a battle, for characters, buildings and towers alike. From this moment on it does nothing any more: the
   * blow it was winding up, the shots it has in the air and the fire it lit are all gone with it.
   */
  private defeat(u: Unit): void {
    for (const o of this.units) if (o.side !== u.side && !o.dead && (o.target === u || u.target === o)) o.calmUntil = this.time + M.victoryCalmSec;
    u.dead = true; u.hp = 0; u.windup = 0; u.siegeTile = -1; u.lungeHit = false; u.target = null; u.fire = null;
    if (this.shots.some((s) => s.from === u.id)) this.shots = this.shots.filter((s) => s.from !== u.id);
  }

  /**
   * Damage of a tick lands blow by blow. A blow only counts while the one who dealt it still stands; the exceptions are powers that
   * happen by dying, like an explosion ('last'), and spells, which nobody on the field casts.
   */
  private applyDamage(): void {
    if (!this.damageQueue.length) return;
    // Which side's blows land first is a coin that every phone tosses the same way, so neither side gains from it.
    const first = Math.imul(this.tick, 2654435761) >>> 31, q = this.damageQueue.sort((a, b) => Number(a.side !== first) - Number(b.side !== first));
    this.damageQueue = [];
    const fallen: Unit[] = [];
    for (const { unit, amount, side, card, tag, by, src, last } of q) {
      if (unit.dead || (src?.dead && !last)) continue;
      const st = this.stat(side, card), dealt = Math.ceil(Math.min(amount, Math.max(0, unit.hp)));
      st.damage += dealt;
      unit.hp -= amount; unit.hurtAt = this.time;
      this.events.push({ type: 'damage', unit, amount: dealt, big: amount >= 200, tag, side, by });
      // Winning a fight is what moves the front: hits loosen the ground under the victim, and it gives way when the victim falls.
      const bp = by?.def.power;
      if (bp?.type === 'drain' && !by!.dead) this.mend(by!, dealt * bp.share!);
      const mp = unit.def.power;
      if (mp?.type === 'mirage' && !unit.copy && unit.readyAt === 0 && unit.hp > 0 && unit.hp <= unit.maxHp * mp.sec!) {
        unit.readyAt = 1; for (let i = 0; i < mp.every!; i++) { const c = this.copyOf(unit.side, unit.card, unit.x + (i % 2 ? 1.3 : -1.3), unit.y, mp.share!, 0.3); c.damage = Math.round(c.damage * mp.amount!); } this.magic('mirage', unit, unit.side, unit.x, unit.y);
      }
      this.pressure(side, card, unit.x, unit.y, S.hitRadius, dealt * S.hitPressure * CLASSES[CARDS[card].cls].groundPressure);
      if (unit.hp <= 0) { this.defeat(unit); fallen.push(unit); if (src && !src.dead) src.calmUntil = this.time + M.victoryCalmSec; st.kills++; if (by) { by.kills++; this.spoils(by, unit); } this.events.push({ type: 'death', unit, killer: by }); if (by) by.momentumUntil = this.time + S.momentumSec; if (unit.def.tower) this.towerFell(unit); else this.rout(unit, side, card); }
    }
    for (const unit of fallen) this.deathPower(unit);
  }

  /** Shade steps into the shadows: for a moment nobody can see it, so nobody can aim at it. */
  private vanish(u: Unit): void { const p = u.def.power!; if (!p.sec) return; u.readyAt = Math.max(u.readyAt, this.time + p.sec); u.cloakUntil = Math.max(u.cloakUntil, u.readyAt); this.magic('cloak', u, u.side, u.x, u.y); }
  /** What a kill gives to whoever made it. */
  private spoils(by: Unit, victim: Unit): void {
    const p = by.def.power; if (by.dead || by.copy || victim.copy || victim.def.token) return;
    if (p?.type === 'dash') { by.lungeCooldown = 0; this.vanish(by); }
    if (p?.type === 'loot' && by.kills <= p.every!) { this.earn(by, p.amount!); this.magic('loot', by, by.side, victim.x, victim.y); }
    if (p?.type === 'breed' && victim.def.kind === 'unit' && by.kills <= p.every!) { const u = this.deploy(by.side, by.card, victim.x, victim.y, 1)[0]; u.deploy = 0.4; u.kills = 99; this.magic('breed', u, by.side, victim.x, victim.y); }
  }

  /**
   * Explosions color the ground last, after everybody who died in them has fallen and spilled their own paint.
   * That is what makes the full circle certain every single time.
   */
  private applyBlasts(): void { for (const b of this.blasts.splice(0)) this.capture(b.side, b.card, b.x, b.y, b.r); }
  private rout(u: Unit, side: Side, card: CardId): void {
    const r = S.routRadius + S.routPerCost * (u.def.cost / u.def.count), taken = this.pressure(side, card, u.x, u.y, r, S.routPower / Math.sqrt(u.def.count), undefined, true);
    if (taken) this.events.push({ type: 'rout', side, x: u.x, y: u.y, r, taken });
  }
  private deathPower(u: Unit): void {
    const pw = u.def.power;
    if (u.def.kind === 'unit' && !u.copy && !u.spilled) {
      this.fallen = this.fallen.filter((f) => this.time - f.t < CARDS.graveOracle.power!.sec!); this.fallen.push({ side: u.side, card: u.card, x: u.x, y: u.y, t: this.time });
      if (pw?.type === 'rebirth') { u.spilled = true; this.fallen.pop(); this.deploy(u.side, pw.card!, u.x, u.y)[0].deploy = 0.2; this.magic('rebirth', u, u.side, u.x, u.y); return; }
    }
    if (u.spilled || (pw?.type !== 'deathSplat' && pw?.type !== 'avenge' && pw?.type !== 'carry')) return;
    u.spilled = true;
    if (pw.type === 'carry') { for (const a of this.deploy(u.side, pw.card!, u.x, u.y, pw.every!)) a.deploy = 0.35; this.events.push({ type: 'aura', unit: u, r: 1.4, n: pw.every! }); return; }
    if (pw.type === 'avenge') {
      // The nearest one of the same kind takes it personally.
      const pals = this.units.filter((a) => a !== u && a.side === u.side && a.card === u.card && !a.dead).sort((a, b) => dist(a.x, a.y, u.x, u.y) - dist(b.x, b.y, u.x, u.y) || a.id - b.id);
      if (pals[0] && dist(pals[0].x, pals[0].y, u.x, u.y) <= pw.radius!) { this.hurry(pals[0], pw.haste!, pw.sec!); this.events.push({ type: 'aura', unit: pals[0], r: 1.2, n: 1 }); }
      return;
    }
    if (pw.blast) return this.burst(u, pw.radius!, pw.blast * (u.maxHp / u.def.hp));
    this.pressure(u.side, u.card, u.x, u.y, pw.radius!, pw.spill!, undefined, true);
    this.events.push({ type: 'splat', side: u.side, x: u.x, y: u.y, r: pw.radius! });
  }

  /** Somebody who was boxed in may squeeze past friends and their buildings, or past an enemy building it has no way to attack. */
  private slipsPast(u: Unit, b: Unit): boolean { return u.ghostUntil > this.time && (b.side === u.side ? b.def.kind === 'building' || u.stuckTime > 0 : b.def.kind === 'building' && u.def.targets === 'units' && u.stuckTime > 0); }

  /** Units of the same layer push each other apart; heavier units move less. */
  private separate(): void {
    const us = this.units;
    for (let i = 0; i < us.length; i++) for (let j = i + 1; j < us.length; j++) {
      const a = us[i], b = us[j];
      if (a.def.flying !== b.def.flying || under(a) || under(b) || leaps(a) || leaps(b) || this.slipsPast(a, b) || this.slipsPast(b, a)) continue;
      const foes = a.side !== b.side, min = (a.def.radius + b.def.radius) * (foes ? 1 : 0.92);
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min) continue;
      const d = Math.sqrt(d2);
      let nx: number, ny: number;
      if (d < 1e-4) { const k = DIRS[(a.id + b.id) % 8]; nx = k[0]; ny = k[1]; } else { nx = dx / d; ny = dy / d; }
      // Enemies are solid to each other, and somebody in a fight stands firm.
      const push = (min - d) * (foes ? 0.8 : 0.35);
      const ma = a.def.mass * (a.combat ? 4 : 1), mb = b.def.mass * (b.combat ? 4 : 1), total = ma + mb;
      const pa = (push * mb) / total, pb = (push * ma) / total;
      if (a.def.kind !== 'building') { a.x = clamp(a.x - nx * pa, M.wallMargin, COLS - M.wallMargin); a.y = clamp(a.y - ny * pa, M.wallMargin, ROWS - M.wallMargin); }
      if (b.def.kind !== 'building') { b.x = clamp(b.x + nx * pb, M.wallMargin, COLS - M.wallMargin); b.y = clamp(b.y + ny * pb, M.wallMargin, ROWS - M.wallMargin); }
    }
  }

  // ---------------------------------------------------------------- projectiles and spells

  private updateShots(): void {
    if (!this.shots.length) return;
    const keep: Projectile[] = [];
    for (const s of this.shots) {
      s.t += DT;
      if (s.struck) { if (this.flyThrough(s)) keep.push(s); continue; }
      if (!s.def.lob && s.target && !s.target.dead) { s.tx = s.target.x; s.ty = s.target.y; }
      const k = Math.min(1, s.t / s.total), ox = s.x, oy = s.y;
      s.x = s.sx + (s.tx - s.sx) * k;
      s.y = s.sy + (s.ty - s.sy) * k;
      // A Tank catches flat shots that pass through it. Balloons fly over its head.
      if (s.target && flatShot(CARDS[s.card]) && !s.target.def.flying) {
        const by = this.catcher(s, ox, oy);
        if (by) { s.target = by; s.tx = s.x = by.x; s.ty = s.y = by.y; const n = s.def.linePaint ? this.pressureLine(s.side, s.card, s.sx, s.sy, by.x, by.y, CARDS[s.card].siege.power * 0.5) : 0; this.events.push({ type: 'land', shot: s, x: by.x, y: by.y, taken: n, r: 0, blocked: true }, { type: 'block', unit: by, shot: s }); this.hitBy(s, by); this.chill(by, s); this.jump(s, by); if (s.def.splash) for (const e of this.units) if (e !== by && isValid(CARDS[s.card], s.side, e) && dist(e.x, e.y, by.x, by.y) - e.def.radius <= s.def.splash) { this.hitBy(s, e); this.chill(e, s); } continue; }
      }
      if (k < 1) { keep.push(s); continue; }
      if (s.def.splash) {
        for (const e of this.units) if (isValid(CARDS[s.card], s.side, e) && dist(e.x, e.y, s.tx, s.ty) - e.def.radius <= s.def.splash) { this.hitBy(s, e); this.chill(e, s); }
      } else if (s.target && !s.target.dead) { this.hitBy(s, s.target); this.jump(s, s.target); this.reel(s, s.target); }
      // A shot at the ground hits it with full force. One that reaches a character still digs into the ground around it.
      const g = CARDS[s.card].siege, power = s.tile || (CARDS[s.card].cls === 'ranged' || CARDS[s.card].cls === 'support' ? g.power * RANGED.grazeGround : 0); let taken = 0;
      if (power && s.def.linePaint) taken += this.pressureLine(s.side, s.card, s.sx, s.sy, s.tx, s.ty, power * 0.6);
      if (power) taken += this.pressure(s.side, s.card, s.tx, s.ty, g.radius, power, undefined, s.tile > 0);
      this.events.push({ type: 'land', shot: s, x: s.tx, y: s.ty, taken, r: g.radius, blocked: false });
    }
    this.shots = keep;
  }

  /** A shot reaches somebody: its damage, and whatever else it carries. A Mirror Idol sends part of it back to the shooter. */
  private hitBy(s: Projectile, e: Unit): void {
    const p = CARDS[s.card].power, by = this.units.find((u) => u.id === s.from && !u.dead) ?? null, r = e.def.power;
    if (r?.type === 'reflect' && this.time >= e.stunUntil) { if (by) { this.queueDamage(by, Math.round(s.damage * r.share!), e.side, e.card, 'normal', e); this.magic('reflect', by, e.side, e.x, e.y); } this.queueDamage(e, Math.round(s.damage * (1 - r.amount!)), s.side, s.card, 'armor', null, by); return; }
    this.queueDamage(e, Math.round(s.damage), s.side, s.card, 'normal', null, by); const alive = !e.def.tower;
    if (s.freeze) this.freeze(e, s.freeze);
    if (p?.type === 'mark') e.markUntil = this.time + p.sec!;
    if (p?.type === 'root' && alive && e.def.kind === 'unit' && this.time >= e.webFreeAt) { e.rootUntil = this.time + p.sec!; e.webFreeAt = this.time + p.every!; this.magic('root', e, s.side, e.x, e.y); }
    if (p?.type === 'ignite' && by) { e.fireUntil = this.time + p.sec!; e.fire = { amount: Math.max(1, Math.round(p.amount! * (s.damage / CARDS[s.card].damage) * 10) / 10), side: s.side, card: s.card, src: by, next: e.fire?.next ?? this.time + 0.5 }; }
  }

  /** A boomerang hits everybody on its way out, and again on its way home. Returns false when it is caught. */
  private flyThrough(s: Projectile): boolean {
    const p = CARDS[s.card].power!, by = this.units.find((u) => u.id === s.from && !u.dead); if (s.back && by) { s.tx = by.x; s.ty = by.y; }
    const k = Math.min(1, s.t / s.total); s.x = s.sx + (s.tx - s.sx) * k; s.y = s.sy + (s.ty - s.sy) * k;
    for (const e of this.units) if (!s.struck!.includes(e.id) && isValid(CARDS[s.card], s.side, e) && dist(e.x, e.y, s.x, s.y) <= e.def.radius + 0.55) { const damage = s.damage * (s.back ? p.share! : 1); s.struck!.push(e.id); if (e.def.power?.type === 'reflect') this.hitBy({ ...s, damage }, e); else this.queueDamage(e, Math.round(damage), s.side, s.card, 'normal', by ?? null); }
    if (k < 1) return true; const g = CARDS[s.card].siege;
    if (s.back) return false;
    const taken = this.pressure(s.side, s.card, s.tx, s.ty, g.radius, g.power * RANGED.grazeGround); this.events.push({ type: 'land', shot: s, x: s.tx, y: s.ty, taken, r: g.radius, blocked: false });
    s.back = true; s.struck = []; s.t = 0; s.sx = s.tx; s.sy = s.ty; s.tx = by?.x ?? s.tx; s.ty = by?.y ?? s.ty; return !!by;
  }
  /** A spark goes on from its victim to the nearest enemies around it. */
  private jump(s: Projectile, from: Unit): void {
    const card = CARDS[s.card], p = card.power, by = this.units.find((u) => u.id === s.from) ?? null; if (p?.type !== 'chain') return;
    const seen = new Set([from]), path = [{ x: from.x, y: from.y, up: from.def.flying }]; let at = from;
    for (let i = 0; i < p.jumps!; i++) {
      let next: Unit | null = null, nd = p.radius!;
      for (const e of this.units) if (!seen.has(e) && isValid(card, s.side, e)) { const d = dist(e.x, e.y, at.x, at.y) - e.def.radius; if (d <= nd) { nd = d; next = e; } }
      // Alone? Then the spark strikes the same one a second time.
      if (!next && i === 0 && !from.def.tower) this.hitBy({ ...s, damage: s.damage * p.share! }, from);
      if (!next) break; seen.add(next); at = next; path.push({ x: next.x, y: next.y, up: next.def.flying }); this.queueDamage(next, Math.round(s.damage * p.share!), s.side, s.card, 'normal', null, by);
    }
    if (path.length > 1) this.events.push({ type: 'chain', side: s.side, path });
  }
  /** Drags a light victim towards the one who hooked it. Heavy characters and buildings stay where they are. */
  private reel(s: Projectile, t: Unit): void {
    const p = CARDS[s.card].power, by = this.units.find((u) => u.id === s.from); if (p?.type !== 'reel' || !by || by.dead || t.def.kind === 'building' || t.def.mass > 6) return;
    t.stunUntil = Math.max(t.stunUntil, this.time + p.sec!); // hangs on the hook for a moment, or the catch would only bite the angler
    const d = dist(t.x, t.y, by.x, by.y) || 1, k = Math.min(p.pull!, d - 1.8) / d; if (k <= 0) return;
    t.x = clamp(t.x + (by.x - t.x) * k, M.wallMargin, COLS - M.wallMargin); t.y = clamp(t.y + (by.y - t.y) * k, M.wallMargin, ROWS - M.wallMargin); t.windup = 0; t.siegeTile = -1; this.events.push({ type: 'reel', by, unit: t });
  }
  private chill(e: Unit, s: Projectile): void { const p = CARDS[s.card].power; if (p?.type === 'chill' && e.def.kind === 'unit') e.slowUntil = Math.max(e.slowUntil, this.time + p.sec!); }
  private catcher(s: Projectile, ox: number, oy: number): Unit | null {
    const dx = s.x - ox, dy = s.y - oy, len2 = dx * dx + dy * dy;
    for (const e of this.units) {
      if (e === s.target || e.dead || e.side === s.side || !(e.def.cls === 'tank' || e.def.power?.type === 'reflect') || !isValid(CARDS[s.card], s.side, e)) continue;
      const k = len2 > 0 ? clamp(((e.x - ox) * dx + (e.y - oy) * dy) / len2, 0, 1) : 0;
      if (dist(e.x, e.y, ox + dx * k, oy + dy * k) <= e.def.radius + (e.def.power?.type === 'reflect' ? e.def.power.radius! : TANK.blockMargin)) return e;
    }
    return null;
  }

  private updateSpells(): void {
    if (!this.spells.length) return;
    const keep: PendingSpell[] = [];
    for (const s of this.spells) {
      s.t += DT;
      if (s.t < s.total) { keep.push(s); continue; }
      const def = CARDS[s.card].spell!;
      const boost = 1 + RULES.levels.bonusPerLevel * ((this.players[s.side].levels[s.card] ?? 1) - 1);
      this.events.push({ type: s.n ? 'spellPulse' : 'spellLand', spell: s });
      this.cast(s, boost);
      if (++s.n < (def.pulses ?? 1)) { s.t -= def.pulseSec!; keep.push(s); }
    }
    this.spells = keep;
  }
  private cast(s: PendingSpell, boost: number): void {
    const card = CARDS[s.card], def = card.spell!, near = (u: Unit) => !u.dead && dist(u.x, u.y, s.x, s.y) - u.def.radius <= def.radius, foe = (u: Unit) => near(u) && isValid(card, s.side, u), mine = (u: Unit) => near(u) && u.side === s.side && !u.def.tower;
    // Many small hits keep one decimal, or some upgrades would add nothing.
    const fine = (def.pulses ?? 1) > 1 ? 10 : 1, power = (u: Unit) => Math.round(def.damage! * boost * (u.def.kind === 'building' ? def.vsBuilding ?? 1 : 1) * (u.def.tower ? RULES.towers.spellDamage : 1) * fine) / fine;
    switch (def.type) {
      case 'bomb': for (const u of this.units) if (foe(u)) { this.queueDamage(u, power(u), s.side, s.card); if (def.stun && u.def.kind === 'unit') u.stunUntil = Math.max(u.stunUntil, this.time + def.stun); } break;
      case 'frost': for (const u of this.units) if (foe(u)) { u.slowUntil = this.time + def.duration! * boost; if (def.damage) this.queueDamage(u, power(u), s.side, s.card); } break;
      case 'rally': for (const u of this.units) if (mine(u) && u.def.kind === 'unit') { this.hurry(u, def.haste!, def.duration! * boost); if (def.heal) this.mend(u, def.heal * boost); } break;
      case 'pull':
        for (const u of this.units) if (foe(u)) {
          this.queueDamage(u, power(u), s.side, s.card);
          const d = dist(u.x, u.y, s.x, s.y), k = Math.min(d, def.pull! * (u.def.mass > 6 ? 0.25 : 1)) / (d || 1); u.windup = 0; u.siegeTile = -1;
          u.x += (s.x - u.x) * k; u.y += (s.y - u.y) * k;
        }
        break;
      case 'zap': {
        const hits = this.units.filter(foe).sort((a, b) => b.hp - a.hp || a.id - b.id).slice(0, def.count!);
        for (const u of hits) { this.queueDamage(u, power(u), s.side, s.card); if (u.def.kind === 'unit') u.stunUntil = Math.max(u.stunUntil, this.time + def.stun!); this.blasts.push({ side: s.side, card: s.card, x: u.x, y: u.y, r: def.splash! }); }
        if (!hits.length) this.blasts.push({ side: s.side, card: s.card, x: s.x, y: s.y, r: def.splash! });
        this.events.push({ type: 'zap', side: s.side, x: s.x, y: s.y, hits }); return;
      }
      // Sticky: buildings and towers stop doing whatever they do. Stone Coat is the opposite.
      case 'jam': for (const u of this.units) if (foe(u)) { u.stunUntil = Math.max(u.stunUntil, this.time + def.duration! * boost); if (def.damage) this.queueDamage(u, power(u), s.side, s.card); } break;
      case 'fortify': for (const u of this.units) if (near(u) && u.side === s.side && u.def.kind === 'building' && !hidden(u)) { u.coatUntil = this.time + def.duration! * boost; this.mend(u, def.heal! * boost); } break;
      case 'freeze': for (const u of this.units) if (foe(u)) { this.freeze(u, def.duration! * boost); if (def.damage) this.queueDamage(u, power(u), s.side, s.card); } break;
      case 'cloak': for (const u of this.units) if (mine(u) && u.def.kind === 'unit') { u.cloakUntil = this.time + def.duration! * boost; this.magic('cloak', u, s.side, u.x, u.y); } break;
      case 'clone': {
        const list = this.units.filter((u) => mine(u) && u.def.kind === 'unit' && !u.copy && u.deploy <= 0).sort((a, b) => b.def.cost / b.def.count - a.def.cost / a.def.count || a.id - b.id).slice(0, def.count!);
        for (const u of list) { const c = this.copyOf(u.side, u.card, u.x + (u.x < COLS / 2 ? 0.9 : -0.9), u.y, def.shield! * boost, 0.3); c.hp = Math.min(c.maxHp, Math.max(1, Math.round((c.maxHp * u.hp) / u.maxHp))); this.magic('clone', c, s.side, u.x, u.y); }
        break;
      }
      case 'lock':
        for (const u of this.units) if (mine(u)) u.shieldUntil = this.time + def.duration! * boost;
        for (let i = 0; i < TILES; i++) if (this.grid[i] === s.side && dist((i % COLS) + 0.5, Math.floor(i / COLS) + 0.5, s.x, s.y) <= def.radius) this.lockUntil[i] = this.time + def.duration! * boost;
        break;
    }
    if (def.paints) this.blasts.push({ side: s.side, card: s.card, x: s.x, y: s.y, r: def.radius });
  }
}
