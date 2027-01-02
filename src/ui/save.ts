import { t } from '../text';
import { CARD_IDS, CARDS, CONFIG, DECKS, RULES, STARTERS, type CardId, type Difficulty } from '../data';
import { arenaAt, held, knownArenas, ROAD } from '../data/arenas';
import shop from '../data/shop.json';
import type { ChestTier, Loot } from './rewards';

/** One of the day's tasks. */
export interface Task { slot: 'try' | 'paint' | 'any'; kind: 'play' | 'tiles' | 'battles' | 'wins' | 'towers' | 'spells' | 'ground'; card?: CardId; need: number; have: number; /** Reward collected. */ got: boolean }
export interface Prize { id: string; tier: ChestTier; loot: Loot }
export interface Save {
  v: 1; coins: number; /** Diamonds: found in chests, spent on chests. */ gems: number; deck: CardId[]; levels: Record<CardId, number>; copies: Record<CardId, number>;
  /** Cards already found. Only these can go into a deck. */ owned: CardId[];
  /** Found, but not yet seen in the collection: these come to life there once. */ unveil: CardId[];
  /** Cards that still wear the NEW badge, and on how many visits to the collection it was seen. Opening the card takes it off at once. */ news: Partial<Record<CardId, number>>;
  /** Which kind of battle the big button starts. */ mode: 'global' | 'friend' | 'bot';
  difficulty: Difficulty; tutorialDone: boolean; /** Played the lesson to its end, not just skipped it. */ learned: boolean; /** Which version of the how-to-play guide was seen. */ guide: number; wins: number; losses: number; draws: number;
  /** 0 to 1. */ music: number; sfx: number; vibration: boolean; reducedMotion: boolean; colorblind: boolean; daily: { day: string; bought: number[]; /** What is on offer that day. */ cards: CardId[] };
  /** Last known trophies. The account has the real number; this is for the moment before it is loaded. */ trophies: number;
  /** Arenas reached once. Nothing ever leaves this list. */ arenas: string[]; /** Reached, but not celebrated yet. */ fanfare: string[];
  /** Which version of the trophy road this save knows, and the arena it already stood in when the steps grew: that one stays home. */ road: number; hold: string;
  /** Chests won but not opened yet, with their contents already decided. */
  prizes: Prize[];
  /** The day the free chest was last opened. */ freeChest: string;
  /** First wins and tasks of the day. */ today: { day: string; wins: number; tasks: Task[] };
  /** Gifts for watching ads, counted per day. */ ads: { day: string; gems: number; coins: number };
  /** Real purchases already delivered, so none is ever delivered twice. */ receipts: string[];
  /** Battles that already paid their chest. */
  paid: string[];
}
const fresh = (): Save => ({
  v: 1, coins: shop.startCoins, gems: shop.startGems, deck: DECKS.starter.slice(), levels: Object.fromEntries(CARD_IDS.map((c) => [c, 1])) as any, copies: Object.fromEntries(CARD_IDS.map((c) => [c, 0])) as any,
  owned: STARTERS.slice(), unveil: [], news: {}, mode: 'global', difficulty: 'easy', tutorialDone: false, learned: false, guide: 0, wins: 0, losses: 0, draws: 0, music: 0.6, sfx: 0.9, vibration: true,
  reducedMotion: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches, colorblind: false, daily: { day: '', bought: [], cards: [] }, trophies: 1000, arenas: knownArenas([]), fanfare: [], road: ROAD, hold: '', prizes: [], freeChest: '', today: { day: '', wins: 0, tasks: [] }, ads: { day: '', gems: 0, coins: 0 }, receipts: [], paid: [],
});
const count = (v: unknown, lo: number, hi = 1e9) => { const n = Math.round(Number(v)); return v === null || !Number.isFinite(n) ? lo : Math.max(lo, Math.min(hi, n)); };
/** Turns whatever an older version wrote into a complete save. Progress is only ever kept or completed, never taken away. */
export function adopt(raw: any): Save {
  const base = fresh(), s: Save = { ...base, ...raw, levels: { ...base.levels }, copies: { ...base.copies } };
  for (const c of CARD_IDS) { s.levels[c] = count(raw.levels?.[c], 1, RULES.levels.max); s.copies[c] = count(raw.copies?.[c], 0); }
  // A card that was upgraded, collected or played with is yours, even if an older version did not write that down.
  const list = (v: unknown): CardId[] => (Array.isArray(v) ? v : []), had = CARD_IDS.filter((c) => s.levels[c] > 1 || s.copies[c] > 0);
  s.owned = [...new Set([...STARTERS, ...list(raw.owned), ...list(raw.deck), ...had])].filter((c) => CARD_IDS.includes(c)); if (raw.sound === false) s.music = s.sfx = 0; delete (s as any).sound;
  s.news = Object.fromEntries(Object.entries(raw.news ?? {}).filter(([c]) => s.owned.includes(c as CardId)).map(([c, n]) => [c, count(n, 0)]));
  s.unveil = list(raw.unveil).filter((c) => s.owned.includes(c)); if (raw.learned === undefined) s.learned = !!raw.tutorialDone; // older versions did not tell the two apart
  s.arenas = knownArenas(raw.arenas); s.fanfare = (Array.isArray(raw.fanfare) ? raw.fanfare : []).filter((a: string) => s.arenas.includes(a)); s.trophies = count(raw.trophies ?? base.trophies, 0); if (raw.road !== ROAD) { const had = held(s.trophies), at = had[had.length - 1]; for (const a of had) if (!s.arenas.includes(a.id)) { s.arenas.push(a.id); s.fanfare.push(a.id); } s.arenas = knownArenas(s.arenas); s.hold = at.trophies > arenaAt(s.trophies).trophies ? at.id : ''; s.road = ROAD; }
  s.daily = { ...base.daily, ...raw.daily, cards: list(raw.daily?.cards).filter((c) => CARD_IDS.includes(c)) };
  s.today = { day: String(raw.today?.day ?? ''), wins: count(raw.today?.wins, 0), tasks: (Array.isArray(raw.today?.tasks) ? raw.today.tasks : []).filter((k: Task) => k && ['try', 'paint', 'any'].includes(k.slot) && k.need > 0 && (!k.card || CARD_IDS.includes(k.card))).map((k: Task) => ({ ...k, have: count(k.have, 0) })) };
  s.deck = [...new Set(list(s.deck))].filter((c) => s.owned.includes(c)).slice(0, RULES.deck.size);
  for (const c of s.owned) if (s.deck.length < RULES.deck.size && !s.deck.includes(c)) s.deck.push(c);
  // Chests won before diamonds existed, or when cards had other rarities.
  s.prizes = s.prizes.map((p) => ({ ...p, loot: { ...p.loot, gems: p.loot.gems ?? shop.chests[p.tier].gems[0], cards: p.loot.cards.map((c) => ({ ...c, rarity: CARDS[c.card].rarity })) } }));
  return s;
}
const SPARE = CONFIG.saveKey + '-spare';
function read(key: string): Save | null { try { const raw = JSON.parse(localStorage.getItem(key) ?? 'null'); return raw?.v === 1 ? adopt(raw) : null; } catch { return null; } }
/** The save, or the copy of it from the last start when it cannot be read. Only a phone with neither starts from the beginning. */
function load(): Save {
  const s = read(CONFIG.saveKey); if (s) { try { localStorage.setItem(SPARE, JSON.stringify(s)); } catch { /* full or private */ } return s; }
  return read(SPARE) ?? fresh();
}
export const save: Save = load();
export function persist(): void { try { localStorage.setItem(CONFIG.saveKey, JSON.stringify(save)); } catch { /* private mode */ } }
/** Asks the phone not to throw the save away, and follows a second window of the game so neither overwrites the other's progress. */
export function keepSafe(changed: () => void): void {
  void navigator.storage?.persist?.().catch(() => false);
  window.addEventListener('storage', (e) => { if (e.key !== CONFIG.saveKey || !e.newValue) return; const s = read(CONFIG.saveKey); if (s) { Object.assign(save, s); changed(); } });
}
export function resetSave(): void { Object.assign(save, fresh()); persist(); }

export const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
/** Time until midnight on this phone, when the deals and the free chest come back. */
export function untilTomorrow(): string { const n = new Date(), m = Math.max(1, Math.ceil((new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1).getTime() - n.getTime()) / 60000)); return m >= 60 ? t('shop.hours', { h: Math.floor(m / 60), m: m % 60 }) : t('shop.minutes', { m }); }
export function upgradeNeeds(card: CardId): { copies: number; coins: number } | null {
  const l = save.levels[card]; if (l >= RULES.levels.max) return null;
  return { copies: shop.upgradeCopies[l - 1], coins: shop.upgradeCoins[l - 1] };
}
export const owns = (card: CardId) => save.owned.includes(card);
const NEWS_VISITS = 3;
export const isNews = (c: CardId) => save.news[c] !== undefined;
/** The player looked at the card itself: no longer news. */
export function readNews(c: CardId): void { if (isNews(c)) { delete save.news[c]; persist(); } }
/** A visit to the collection is over and these badges were on screen long enough to be read. */
export function sawNews(cards: Iterable<CardId>): void { let any = false; for (const c of cards) if (isNews(c)) { any = true; if (++save.news[c]! >= NEWS_VISITS) delete save.news[c]; } if (any) persist(); }
/** Adds copies to the collection. A card that comes for the first time is yours right away. Returns whether it was new. */
export function collect(card: CardId, copies: number): boolean { const isNew = !owns(card); if (isNew) { save.owned.push(card); save.unveil.push(card); save.news[card] = 0; } save.copies[card] += copies; return isNew; }
export function canUpgrade(card: CardId): boolean { const n = upgradeNeeds(card); return !!n && owns(card) && save.copies[card] >= n.copies && save.coins >= n.coins; }
export function upgrade(card: CardId): boolean {
  const n = upgradeNeeds(card); if (!n || !canUpgrade(card)) return false;
  save.copies[card] -= n.copies; save.coins -= n.coins; save.levels[card]++; persist(); return true;
}
