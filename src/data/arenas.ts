import raw from './arenas.json';
import { CARD_IDS, CARDS, type CardId, type Difficulty } from './index';

/** One stop on the trophy road. Everything about it comes from arenas.json, so a new arena is one more entry there, its texts and its picture. */
export interface Arena { id: string; trophies: number; /** What it took before the steps grew. */ was?: number; bot: Difficulty; colors: [string, string]; shades?: [Partial<Shades>, Partial<Shades>]; /** Made for this arena. */ fresh: CardId[]; /** Older cards that are found from here on. */ cards: CardId[] }
export interface Shades { light: string; dark: string; deep: string; floor: string; floorDeep: string }
export const ARENAS = raw.arenas as unknown as Arena[];
/** Trophies for a battle against the bot that steps in when nobody else is looking for one. */
export const BOT_TROPHIES = raw.bot;

/** Counts up whenever the trophies an arena takes are changed, so every save goes through held() once. */
export const ROAD: number = raw.road;
export const arenaById = (id: unknown): Arena | undefined => ARENAS.find((a) => a.id === id);
/** 1 for the first arena. */
export const arenaNumber = (a: Arena): number => ARENAS.indexOf(a) + 1;
/** Where somebody with so many trophies plays. */
export function arenaAt(trophies: number): Arena { let at = ARENAS[0]; for (const a of ARENAS) if (trophies >= a.trophies) at = a; return at; }
export const arenaAfter = (a: Arena): Arena | null => ARENAS[ARENAS.indexOf(a) + 1] ?? null;
/** 0 to 1 on the way from the arena of these trophies to the next one. */
export function progressAt(trophies: number, a = arenaAt(trophies)): number { const n = arenaAfter(a), from = trophies < a.trophies ? a.was ?? a.trophies : a.trophies; return n ? Math.max(0, Math.min(1, (trophies - from) / (n.trophies - from))) : 1; }
/** The arenas somebody had opened by the old numbers, and the one they stood in. */
export const held = (trophies: number): Arena[] => ARENAS.filter((a) => (a.was ?? a.trophies) <= trophies);

const HOME = new Map<CardId, Arena>(ARENAS.flatMap((a) => [...a.fresh, ...a.cards].map((c) => [c, a] as const)));
/** The arena from which a card can be found. */
export const arenaOf = (card: CardId): Arena => HOME.get(card) ?? ARENAS[0];

/** Arenas reached with these trophies but not on the list yet, lowest first. */
export const newlyReached = (unlocked: readonly string[], trophies: number): Arena[] => ARENAS.filter((a) => a.trophies <= trophies && !unlocked.includes(a.id));
/** Whatever an older or damaged save says: the first arena is always open, unknown names are dropped. */
export const knownArenas = (v: unknown): string[] => { const had = Array.isArray(v) ? v : []; return ARENAS.filter((a, i) => !i || had.includes(a.id)).map((a) => a.id); };
/** The furthest arena on the list. */
export const highest = (unlocked: readonly string[]): Arena => [...ARENAS].reverse().find((a) => unlocked.includes(a.id)) ?? ARENAS[0];
/** Every card that chests and offers may hold: those of the unlocked arenas, and nothing else. */
export const findable = (unlocked: readonly string[]): CardId[] => CARD_IDS.filter((c) => arenaOf(c) === ARENAS[0] || unlocked.includes(arenaOf(c).id));

/** A bot in an arena only plays cards that belong there or come before. Others are replaced by something of the same kind. */
export function deckFor(deck: readonly CardId[], arena: Arena): CardId[] {
  const n = arenaNumber(arena), fits = (c: CardId) => arenaNumber(arenaOf(c)) <= n, out = deck.filter(fits), near = (c: CardId, q: CardId) => (CARDS[c].cls === CARDS[q].cls ? 0 : 4) + (CARDS[c].kind === CARDS[q].kind ? 0 : 6) + Math.abs(CARDS[c].cost - CARDS[q].cost);
  for (const c of deck) if (!fits(c)) { const free = CARD_IDS.filter((q) => fits(q) && !out.includes(q) && !deck.includes(q)).sort((a, b) => near(c, a) - near(c, b) || arenaNumber(arenaOf(b)) - arenaNumber(arenaOf(a))); if (free.length) out.push(free[0]); }
  return out;
}
