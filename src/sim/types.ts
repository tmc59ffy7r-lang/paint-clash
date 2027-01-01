import type { CardDef, CardId, ProjectileDef } from '../data';

/** 0 = bottom of the arena (the local player), 1 = top (the opponent). */
export type Side = 0 | 1;

export interface Unit {
  id: number; side: Side; card: CardId; def: CardDef;
  x: number; y: number; px: number; py: number; vx: number; vy: number;
  hp: number; maxHp: number; damage: number;
  age: number; deploy: number; dead: boolean;
  target: Unit | null; retarget: number; chase: number;
  ignoreId: number; ignoreUntil: number;
  windup: number; cooldown: number; hits: number;
  goal: number; regoal: number; bannedGoal: number;
  slowUntil: number; moving: boolean;
  watchX: number; watchY: number; watchT: number; stuckTime: number;
  /** Total tiles taken from the enemy (Sponge swells with it). */
  absorbed: number;
  /** Roller: which way it was going when it last crashed. */
  dirX: number; dirY: number;
  pulse: number; paintRadius: number;
  slot: number; spilled: boolean; ghostUntil: number;
  /** True from the first moment an enemy is within attack range until the fight is over. */
  combat: boolean;
  /** Pause after winning a fight, before walking on. */
  recover: number;
  /** Melee: time left in the current lunge, time until the next one, and whether the next hit gets the lunge bonus. */
  lunge: number; lungeCooldown: number; lungeHit: boolean;
  /** Ranged: a friendly front-liner stands ahead / an enemy is in its face / seconds of backing off it has left. */
  cover: boolean; pressed: boolean; stamina: number; hold: number; freeUntil: number;
  /** Closest it got to the current target, to notice a hopeless chase. */
  closest: number;
  /** Roller: tiles run since the last ram. */
  run: number; kills: number;
  /** Varnish: takes less damage until this time. */
  shieldUntil: number;
  /** Stone Coat on a building / rust from a moth, until this time. */ coatUntil: number; rustUntil: number;
  /** Seconds a repaired building stands longer, and shots in a row at the same building. */ extraLife: number; streak: number; streakId: number;
  /** Stunned: does nothing until this time. */
  stunUntil: number;
  /** Hurried on by a Thumper or War Paint, and by how much. */
  hasteUntil: number; haste: number;
  /** A ghostly copy of somebody else: weaker, and it can never be copied or called back again. */ copy: boolean;
  /** Marked by a Fox Bard / hit harder next to a forge / hidden by pixie dust / tied down by a web / frozen solid / on fire, until this time. */
  markUntil: number; mightUntil: number; might: number; cloakUntil: number; rootUntil: number; iceUntil: number; fireUntil: number; fire: { amount: number; side: Side; card: CardId; /** Who lit it. It goes out with them. */ src: Unit; next: number } | null;
  /** Just won a fight: does not dry out or sink into enemy paint until this time. */ calmUntil: number;
  /** When its once-in-a-while trick is ready again. */ readyAt: number; /** No web holds it before this time. */ webFreeAt: number;
  /** Tile of enemy ground it is breaking right now, or -1. */
  siegeTile: number;
  /** Extra strength against ground after a won fight, until this time. */
  momentumUntil: number;
  /** Enemy out of sight range it is walking to, or -1. */
  defending: number;
  /** Roller: time left rolling back after crashing into enemy ground. */
  backup: number;
  /** Standing in enemy paint: slowed and slowly hurt. */
  mired: boolean;
  /** What it is doing right now, and for how long. Graphics and texts read this instead of guessing. */
  state: UnitState; stateT: number;
  /** Last time an enemy hurt it. */
  hurtAt: number;
}
/**
 * landing: just placed. moving: on the way to the front. searching: nothing to do yet. approaching: walking to a chosen enemy.
 * attacking: trading blows. defending: running to stop an invader on own ground, or a Tank taking hits between two blows.
 * breaking: working on enemy ground. recovering: the breath after a win. returning: setting off again afterwards.
 */
export type UnitState = 'landing' | 'moving' | 'searching' | 'approaching' | 'attacking' | 'defending' | 'breaking' | 'recovering' | 'returning';
export type DamageTag = 'normal' | 'strong' | 'armor' | 'ram';

export interface Projectile {
  id: number; side: Side; card: CardId; def: ProjectileDef; damage: number;
  sx: number; sy: number; tx: number; ty: number; x: number; y: number;
  t: number; total: number; target: Unit | null; /** Aimed at enemy ground instead of a character. */ tile: number; from: number; tag: DamageTag;
  /** Boomerang: who it already hit on this way, and whether it is flying home. */ struck?: number[]; back?: boolean; /** Freezes whoever it hits, for this many seconds. */ freeze?: number;
}

export interface PendingSpell { id: number; side: Side; card: CardId; x: number; y: number; t: number; total: number; /** How often it already worked. */ n: number }

export interface PlayerState {
  energy: number; deck: CardId[]; hand: CardId[]; queue: CardId[];
  levels: Partial<Record<CardId, number>>;
  energySpent: number; plays: { card: CardId; t: number; x: number; y: number }[];
  stats: Partial<Record<CardId, CardStats>>;
}
export interface CardStats { played: number; tiles: number; damage: number; kills: number }

export type SimEvent =
  | { type: 'spawn'; unit: Unit }
  | { type: 'play'; side: Side; card: CardId; x: number; y: number }
  | { type: 'attack'; unit: Unit; duration: number; target: Unit; tx: number; ty: number }
  | { type: 'strike'; unit: Unit; sweep: boolean; target: Unit; lunge: boolean; tx: number; ty: number }
  /** Starts a blow against enemy ground / the blow lands ("taken" tiles changed hands, "guard" 0..1 is how well it was defended). */
  | { type: 'siege'; unit: Unit; duration: number; x: number; y: number }
  | { type: 'pound'; unit: Unit; x: number; y: number; taken: number; guard: number; sweep: boolean; crash: boolean }
  /** A defender fell and the ground around it gave way. */
  | { type: 'rout'; side: Side; x: number; y: number; r: number; taken: number }
  | { type: 'defend'; unit: Unit; target: Unit }
  | { type: 'engage'; unit: Unit; target: Unit }
  | { type: 'disengage'; unit: Unit; won: boolean }
  | { type: 'lunge'; unit: Unit; target: Unit }
  | { type: 'ram'; unit: Unit; target: Unit }
  /** A Tank stopped a shot that was meant for somebody behind it. */
  | { type: 'block'; unit: Unit; shot: Projectile }
  | { type: 'shoot'; shot: Projectile }
  /** "taken" = tiles this impact turned over, "r" = how wide it hit the ground. */
  | { type: 'land'; shot: Projectile; x: number; y: number; taken: number; r: number; blocked: boolean }
  | { type: 'damage'; unit: Unit; amount: number; big: boolean; tag: DamageTag; side: Side; by: Unit | null }
  | { type: 'heal'; unit: Unit; amount: number }
  | { type: 'death'; unit: Unit; killer: Unit | null }
  | { type: 'expire'; unit: Unit }
  /** A tower fell. "left" = how many its owner still has. */
  | { type: 'towerDown'; unit: Unit; left: number }
  | { type: 'spellCast'; spell: PendingSpell }
  | { type: 'spellLand'; spell: PendingSpell }
  /** Second and later pulses of a spell that works more than once. */
  | { type: 'spellPulse'; spell: PendingSpell }
  | { type: 'zap'; side: Side; x: number; y: number; hits: Unit[] }
  /** A spark jumped on from enemy to enemy. "path" starts at the first victim. */
  | { type: 'chain'; side: Side; path: { x: number; y: number; up: boolean }[] }
  /** Somebody was dragged towards the one who hooked them. */
  | { type: 'reel'; by: Unit; unit: Unit }
  /** A building or character did its special thing to everybody around it. */
  | { type: 'aura'; unit: Unit; r: number; n: number }
  /** Burst that hurts, as when Old Gravel falls or Digger surfaces. */
  | { type: 'blast'; side: Side; x: number; y: number; r: number }
  /** Characters thrown back by a gust. */
  | { type: 'gust'; unit: Unit; dx: number; dy: number; r: number; hit: Unit[] }
  /** A special power did its thing. "x, y" is where it came from, when that is somewhere else. */
  | { type: 'magic'; kind: Magic; side: Side; unit: Unit | null; x: number; y: number; r: number }
  /** A Snap Jar went off. */
  | { type: 'snap'; unit: Unit; r: number }
  | { type: 'splat'; side: Side; x: number; y: number; r: number }
  | { type: 'phase'; phase: Phase }
  | { type: 'end'; result: MatchResult };

export type Magic = 'pounce' | 'grow' | 'breed' | 'mirage' | 'freeze' | 'rebirth' | 'hatch' | 'root' | 'finish' | 'mint' | 'landing' | 'reflect' | 'loot' | 'raise' | 'blink' | 'clone' | 'cloak' | 'reveal';
export type Phase = 'play' | 'fast' | 'overtime' | 'ended';
/** takeover = both towers of the loser fell. towers = how many each side has left. */
export interface MatchResult { winner: Side | null; takeover: boolean; towers: [number, number]; overtime: boolean; share: number; time: number }

export interface MatchOptions {
  seed: number;
  decks: [CardId[], CardId[]];
  levels?: [Partial<Record<CardId, number>>, Partial<Record<CardId, number>>];
  /** Tutorial uses a fixed card order and disables the timer. */
  keepOrder?: boolean;
  /** Card order decided elsewhere (the online server). null = that player's cards are not known here. */
  orders?: [CardId[] | null, CardId[] | null];
  endless?: boolean;
  /** Towers stand in every normal match. Lessons and staged demos have none unless they ask. */
  towers?: boolean;
}
