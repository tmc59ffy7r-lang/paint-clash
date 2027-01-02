import demosJson from '../data/demos.json';
import filmsJson from '../data/films.json';
import { CARD_IDS, CARDS, type CardId } from '../data';
import { unitValue } from './bot';
import { DT, Match, TILES } from './match';
import type { Side, SimEvent } from './types';

/**
 * Small staged fights for the card screens. They run on a Match of their own, with the real rules and real numbers,
 * and never touch the player's battle, energy or collection.
 */
type Put = [card: CardId, x: number, y: number];
export type Part = 'basics' | 'extra' | 'strong' | 'weak';
/** One chapter of a film as worked out by tools/films.ts: where to start, when it is over and how fast to play it. */
export interface Chapter { part: Part; other?: CardId; from: number; to: number; speed: number }
interface SceneDef { /** Share of health everybody of that side starts with, to get to the point quickly. */ hurt?: [number, number]; mine?: Put[]; foe?: Put[]; cast?: { side: Side; card: CardId; x: number; y: number; at: number }[]; sec?: number; /** Plays to the end even when one side is already gone. */ full?: boolean; /** Rows of extra ground for the side below the middle. */ line?: number }
const DEFS = demosJson as unknown as { /** Tiles each side stands away from the middle line, so both are easy to see. */ side: number; scenes: Record<string, SceneDef>; basics: Record<CardId, SceneDef>; extra: Partial<Record<CardId, SceneDef>> };

export interface Lineup { card: CardId; n: number }
export interface Scene { def: Required<Pick<SceneDef, 'mine' | 'foe' | 'cast' | 'sec'>> & { full?: boolean; hurt?: [number, number] }; mine: Lineup[]; foe: Lineup[] }

const count = (puts: Put[], casts: CardId[]): Lineup[] => { const out: Lineup[] = []; for (const c of [...puts.map((p) => p[0]), ...casts]) { const q = out.find((o) => o.card === c); if (q) q.n++; else out.push({ card: c, n: 1 }); } return out; };
/** One against one from their natural distances, unless demos.json stages it differently. "winner" stands on side 0 when mirror is false. */
function lineup(winner: CardId, loser: CardId): SceneDef {
  const own = DEFS.scenes[`${winner}>${loser}`]; if (own) return own;
  const depth = (c: CardId) => (CARDS[c].range > 2 ? 3 : 1.6);
  return { mine: [[winner, 9, 14 + depth(winner)]], foe: [[loser, 9, 14 - depth(loser)]] };
}
const aside = (p: Put, s: number): Put => [p[0], p[1] + s * DEFS.side, p[2]];
function finish(d: SceneDef): Scene {
  const def: Scene["def"] = { mine: (d.mine ?? []).map((p) => aside(p, -1)), foe: (d.foe ?? []).map((p) => aside(p, 1)), cast: (d.cast ?? []).map((c) => { const at = (d.mine ?? []).length && (d.foe ?? []).length ? 0 : (d.mine ?? []).length ? -1 : 1; return { ...c, x: c.x + at * DEFS.side }; }), sec: d.sec ?? 14, full: d.full, hurt: d.hurt };
  return { def, mine: count(def.mine, def.cast.filter((c) => c.side === 0).map((c) => c.card)), foe: count(def.foe, def.cast.filter((c) => c.side === 1).map((c) => c.card)) };
}
/** "card" always fights from below in green. won = whether it is the one with the advantage. */
export function matchupScene(card: CardId, other: CardId, won: boolean): Scene {
  const d = won ? lineup(card, other) : lineup(other, card); if (won) return finish(d);
  const turn = (p: Put): Put => [p[0], 18 - p[1], 28 - p[2]];
  return finish({ ...d, mine: d.foe?.map(turn), foe: d.mine?.map(turn), cast: d.cast?.map((c) => ({ ...c, side: (1 - c.side) as Side, x: 18 - c.x, y: 28 - c.y })) });
}
export const basicsScene = (card: CardId): Scene => finish({ ...DEFS.basics[card], full: true });
export const hasExtra = (card: CardId): boolean => !!DEFS.extra[card];
export const sceneOf = (card: CardId, c: Pick<Chapter, 'part' | 'other'>): Scene => (c.part === 'basics' ? basicsScene(card) : c.part === 'extra' ? finish({ ...DEFS.extra[card]!, full: true }) : matchupScene(card, c.other!, c.part === 'strong'));
/** The chapters of a card, in order: what it does, a second power if it has one, whom it beats, who beats it. Never the same fight twice. */
export const filmOf = (card: CardId): Chapter[] => (filmsJson as unknown as Record<CardId, Chapter[]>)[card];

/** Did something happen that shows off the card's special power? */
export function special(card: CardId, e: SimEvent, part: Part = 'basics'): boolean {
  if (part === 'extra') return more(card, e);
  switch (card) {
    case 'bristle': return (e.type === 'strike' || e.type === 'pound') && e.sweep && e.unit.side === 0;
    case 'roller': return e.type === 'pound' && e.unit.side === 0 && e.taken > 0;
    case 'droplets': return e.type === 'splat' && e.side === 0;
    case 'bigBucket': return e.type === 'damage' && e.unit.side === 0 && e.unit.card === card;
    case 'popper': case 'needle': return e.type === 'land' && e.shot.side === 0 && !!e.shot.target;
    case 'sponge': return e.type === 'heal' && e.unit.side === 0;
    case 'paperPlane': case 'fountain': return e.type === 'shoot' && e.shot.side === 0 && !!e.shot.target;
    case 'digger': return e.type === 'strike' && e.unit.side === 0;
    case 'ramhorn': return e.type === 'ram' && e.unit.side === 0;
    case 'gravel': case 'phoenix': case 'duneDjinn': return (e.type === 'strike' || e.type === 'shoot') && (e.type === 'shoot' ? e.shot.side === 0 : e.unit.side === 0 && e.unit.card === card);
    case 'wispKeeper': case 'thumper': case 'slagheart': case 'bubblePit': return e.type === 'aura' && e.unit.side === 0 && e.unit.card === card;
    case 'grumblers': case 'moonWell': case 'queenBlot': return e.type === 'aura' && e.unit.side === 0 && e.unit.card === card;
    case 'fizz': return e.type === 'blast' && e.side === 0;
    case 'shellback': return e.type === 'damage' && e.unit.side === 0 && e.unit.card === card;
    case 'angler': return e.type === 'reel';
    case 'stormcaller': return e.type === 'chain';
    case 'wildtusk': case 'puffwhale': return e.type === 'strike' && e.unit.side === 0 && e.unit.card === card;
    case 'quills': return e.type === 'land' && e.shot.side === 0 && e.shot.card === card;
    case 'thornwall': return e.type === 'damage' && e.unit.side === 0 && e.unit.card === card;
    case 'chillTotem': return e.type === 'attack' && e.unit.side === 1;
    case 'cinders': case 'shade': return e.type === 'strike' && e.unit.side === 0 && e.unit.card === card;
    case 'frostling': case 'skyhook': case 'inkwyrm': case 'inkMortar': return e.type === 'land' && e.shot.side === 0 && e.shot.card === card;
    case 'tinkerToad': case 'strawMan': case 'signalBell': return e.type === 'aura' && e.unit.side === 0 && e.unit.card === card;
    case 'rustMoth': return e.type === 'strike' && e.unit.side === 0 && e.unit.card === card;
    case 'snapJar': return e.type === 'snap';
    case 'bellowsBear': return e.type === 'gust';
    case 'boomerangLynx': case 'ballistaBeetle': return e.type === 'land' && e.shot.side === 0 && e.shot.card === card;
    case 'trojanDuck': return e.type === 'strike' && e.unit.card === card;
    case 'shieldBadger': return e.type === 'damage' && e.unit.side === 0 && e.unit.card === card;
    case 'foxBard': case 'coalImps': case 'starWeaver': return e.type === 'land' && e.shot.side === 0 && e.shot.card === card;
    case 'elderTreant': return e.type === 'strike' && e.unit.side === 0 && e.unit.card === card;
    case 'tombGuard': return e.type === 'heal' && e.unit.side === 0;
    case 'frostWolves': return e.type === 'strike' && e.unit.side === 0 && e.unit.card === card;
    case 'obsidianForge': return e.type === 'aura' && e.unit.card === card;
    case 'cloverHare': case 'turnipTitan': case 'scarabs': case 'icicleTower': case 'webSpinner': case 'crownDuelist': case 'treasury': case 'royalGriffin': case 'mirrorIdol': case 'relicRaider': case 'graveOracle': case 'moonDancer': return e.type === 'magic';
    default: return e.type === 'spellLand' && e.spell.card === card;
  }
}
/** The second power of a card that has one worth a chapter of its own. */
function more(card: CardId, e: SimEvent): boolean {
  switch (card) {
    case 'roller': return e.type === 'ram' && e.unit.side === 0;
    case 'bigBucket': return e.type === 'splat' && e.side === 0;
    case 'gravel': case 'puffwhale': return e.type === 'blast' && e.side === 0;
    case 'fountain': return e.type === 'damage' && e.unit.side === 1 && e.by?.card === card && e.amount < 20;
    case 'trojanDuck': case 'elderTreant': return e.type === 'aura' && e.unit.side === 0 && e.unit.card === card;
    default: return e.type === 'magic' && e.side === 0;
  }
}

export class Demo {
  readonly match: Match;
  /** Set once the fight is decided. */
  outcome: { side: Side | null; hp: [number, number]; score: number } | null = null;
  private casts: Scene['def']['cast']; private readonly start: [number, number] = [0, 0]; private quiet = 0; private spent: [number, number] = [0, 0];
  constructor(readonly scene: Scene, seed = 1, jitter = 0) {
    const m = (this.match = new Match({ seed, decks: [[], []], endless: true })), j = () => (jitter ? m.rng.range(-jitter, jitter) : 0);
    for (const [side, puts] of [[0, scene.def.mine], [1, scene.def.foe]] as const) for (const [c, x, y] of puts) for (const u of m.deploy(side, c, x + j(), y + j())) { if (scene.def.hurt) u.hp = Math.round(u.hp * scene.def.hurt[side]); this.start[side] += u.hp; }
    this.casts = scene.def.cast.slice(); for (const c of this.casts) this.spent[c.side] += CARDS[c.card].cost;
  }
  /** One tick. Returns what happened, for graphics. */
  step(): SimEvent[] {
    const m = this.match; for (const c of this.casts) if (m.time >= c.at) m.deploy(c.side, c.card, c.x, c.y); this.casts = this.casts.filter((c) => m.time < c.at);
    const before = m.events; m.step(); m.events = [...before, ...m.events]; const e = m.events; m.events = [];
    if (!this.outcome) {
      const alive = (s: Side) => m.units.some((u) => u.side === s), both = alive(0) && alive(1), had = this.start[0] > 0 && this.start[1] > 0;
      this.quiet = had && both ? 0 : this.quiet + DT;
      if (m.time >= this.scene.def.sec || (!this.scene.def.full && had && !both && !this.casts.length && !m.spells.length && this.quiet > 0.5)) this.outcome = this.judge();
    }
    return e;
  }
  private judge() {
    const m = this.match, hp = ([0, 1] as Side[]).map((s) => (this.start[s] ? m.units.filter((u) => u.side === s).reduce((a, u) => a + u.hp, 0) / this.start[s] : 0)) as [number, number];
    // Who got more out of it, in energy: characters left standing plus ground won, minus what was spent on spells.
    let score = (m.counts[0] - TILES / 2) / 14 - this.spent[0] + this.spent[1]; for (const u of m.units) score += (u.side === 0 ? 1 : -1) * unitValue(u);
    for (const [s, puts] of [[0, this.scene.def.mine], [1, this.scene.def.foe]] as const) score -= (s === 0 ? 1 : -1) * puts.reduce((a, p) => a + CARDS[p[0]].cost, 0);
    // Only one side had characters: a spell against them. Either they survived it or they did not.
    const only = ([0, 1] as Side[]).find((s) => this.start[s] > 0 && !this.start[1 - s]);
    if (only !== undefined) return { side: (hp[only] > 0 ? only : 1 - only) as Side, hp, score };
    const side: Side | null = Math.abs(hp[0] - hp[1]) < 0.02 && Math.abs(score) < 0.3 ? null : hp[0] > 0 !== hp[1] > 0 ? (hp[0] > 0 ? 0 : 1) : score > 0 ? 0 : 1;
    return { side, hp, score };
  }
}
/** Every pair the card screens talk about, as [winner, loser]. */
export function pairs(): [CardId, CardId][] { const out = new Map<string, [CardId, CardId]>(); for (const c of CARD_IDS) { for (const o of CARDS[c].strong) out.set(`${c}>${o}`, [c, o]); for (const o of CARDS[c].weak) out.set(`${o}>${c}`, [o, c]); } return [...out.values()]; }
