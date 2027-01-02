import cardsJson from './cards.json';
import rulesJson from './rules.json';
import botsJson from './bots.json';
import decksJson from './decks.json';
import classesJson from './classes.json';
import type { Targets } from '../sim/targeting';
import configJson from './config.json';

export type CardId = keyof typeof cardsJson;
export type Role = 'fighter' | 'swarm' | 'tank' | 'area' | 'sniper' | 'rusher' | 'painter' | 'flyer' | 'support' | 'building' | 'spell';
/** Decides how a character behaves in a fight. The rules of each class live in classes.json. */
export type UnitClass = keyof typeof classesJson;
/** From the most ordinary to the rarest. */
export type Rarity = 'uncommon' | 'common' | 'rare' | 'epic' | 'legendary';

export interface ProjectileDef { kind: 'balloon' | 'needle' | 'dart' | 'blob' | 'ice' | 'hook' | 'wisp' | 'breath' | 'shell' | 'nib' | 'lure' | 'spark' | 'bolt' | 'boomerang' | 'note' | 'coal' | 'web' | 'star' | 'skull' | 'sand' | 'fire'; speed: number; splash?: number; linePaint?: boolean; /** Flies in a high arc to where the target stood, over the heads of Tanks. */ lob?: boolean }
export interface SpellDef {
  type: 'lock' | 'bomb' | 'frost' | 'pull' | 'zap' | 'rally' | 'jam' | 'fortify' | 'freeze' | 'cloak' | 'clone'; radius: number; delay: number; duration?: number; damage?: number;
  /** Takes the whole area for its owner, always and everywhere. */ paints?: boolean;
  /** Works several times: how often, and the time between. */ pulses?: number; pulseSec?: number;
  vsBuilding?: number; /** Tiles per pulse towards the center. */ pull?: number; /** Zap: how many enemies, how long they are stunned, and how far each bolt splashes. */ count?: number; stun?: number; splash?: number; haste?: number; /** Health a rally gives back. */ heal?: number; slow?: number; /** Share of damage a varnished friend ignores. */ shield?: number }
export interface PowerDef {
  type: 'sweep' | 'deathSplat' | 'splashPaint' | 'linePaint' | 'rush' | 'absorb' | 'fly' | 'spread' | 'chill' | 'skyhunt' | 'dash' | 'burrow' | 'charge' | 'heal' | 'haste' | 'burn' | 'bombard' | 'summon' | 'chillAura' | 'thorns' | 'shell' | 'avenge' | 'detonate' | 'rage' | 'chain' | 'reel'
    /* Fighting buildings, and helping them. */ | 'zeroIn' | 'rust' | 'carry' | 'repair' | 'bell' | 'taunt' | 'trap' /* Characters. */ | 'gust' | 'pierce' | 'guard'
    /* Cards of the arenas. */ | 'pounce' | 'grow' | 'mark' | 'breed' | 'drain' | 'mirage' | 'pack' | 'freezeHit' | 'ignite' | 'banner' | 'rebirth' | 'hatch' | 'root' | 'regrow' | 'finish' | 'mint' | 'landing' | 'reflect' | 'loot' | 'raise' | 'blink' | 'volley';
  /** Healing or burn damage per pulse, or the share of a blow that thorns give back. */ amount?: number; sec?: number; haste?: number; card?: CardId; /** Damage to enemies when it falls. */ blast?: number;
  /** Chain: how many more enemies, and the share of the damage they take. */ jumps?: number; share?: number; /** Reel: tiles the victim is pulled. */ pull?: number;
  every?: number; radius?: number; paintRadius?: number; healPerTile?: number; growSec?: number; pulseSec?: number; vsHeavy?: number; /** How hard spilled paint hits enemy ground. */ spill?: number;
  /** Rush: damage multiplier of a ram, tiles of run-up it needs, and how far it shoves the victim. */
  ram?: number; runUp?: number; knock?: number;
}
export type Focus = 'fighter' | 'painter' | 'roller' | 'breaker';
export interface CardDef {
  cls: UnitClass;
  /** Classes this character goes for first when it has a choice. */
  prefers?: UnitClass[];
  cost: number; kind: 'unit' | 'building' | 'spell'; count: number; role: Role; rarity: Rarity;
  hp: number; damage: number; interval: number; speed: number; range: number; sight: number; /** A swing hits everyone this close to the target. */ cleave?: number;
  /** Fighting for ground: how much hold one blow takes off a tile (tiles start at 1), and how wide the blow is. */
  siege: { power: number; radius: number };
  /** What it lives for. Left out: enemies first (or buildings, if it only attacks those). "painter" and "roller": the ground first. See "focus" in rules.json. */ focus?: Focus;
  radius: number; mass: number; heavy: boolean; flying: boolean; /** The one thing that decides who this card may attack. */ targets: Targets; /** Derived: can it reach the sky at all? */ hits: 'ground' | 'both'; /** Cannot hit anybody closer than this. */ minRange?: number; lifetime?: number; /** Damage multiplier against towers, 1 when missing. */ vsTower?: number; /** Not a card: something another card leaves behind. Its numbers count for that card. */ token?: CardId; /** Stands in the arena from the start. A side that loses both of its towers loses the match. */ tower?: boolean;
  projectile?: ProjectileDef; power?: PowerDef; spell?: SpellDef;
  strong: CardId[]; weak: CardId[]; partners: CardId[];
}
export interface BotDef {
  thinkSec: number; reactionSec: number; noise: number; wasteChance: number; useCounters: number; useCombos: number;
  /** How much it cares about towers. */ towers: number; /** Plays with a plan: attacks together in one lane, strikes back after a won defense, and keeps some paint for the answer. */ plan: number; trackEnergy: boolean; spellSkill: number; placementTries: number; hold: number;
}
export type Difficulty = keyof typeof botsJson;

export const CARDS = cardsJson as unknown as Record<CardId, CardDef>;
for (const c of Object.values(CARDS)) c.hits = c.targets === 'all' || c.targets === 'air' || c.targets === 'units' ? 'both' : 'ground';
/** Every collectable card. Towers use the same numbers format but belong to the arena, so they are never in a deck. */
export const CARD_IDS = (Object.keys(cardsJson) as CardId[]).filter((c) => !CARDS[c].tower && !CARDS[c].token);
export const RARITIES: readonly Rarity[] = ['uncommon', 'common', 'rare', 'epic', 'legendary'];
export const CLASSES = classesJson;
export const RULES = rulesJson;
export const BOTS = botsJson as Record<Difficulty, BotDef>;
export const DECKS = decksJson as unknown as { starter: CardId[]; bot: CardId[][] };
export const CONFIG = configJson;

/** Yours from the first day. Everything else comes out of chests and the daily offers. */
export const STARTERS = decksJson.owned as unknown as CardId[];
