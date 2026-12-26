import { CARD_IDS, CARDS, CONFIG, DECKS, RULES, STARTERS, type CardId, type Difficulty } from '../data';
import shop from '../data/shop.json';
import type { ChestTier, Loot } from './rewards';

export interface Prize { id: string; tier: ChestTier; loot: Loot }
export interface Save {
  v: 1; coins: number; /** Diamonds: found in chests, spent on chests. */ gems: number; deck: CardId[]; levels: Record<CardId, number>; copies: Record<CardId, number>;
  /** Cards already found. Only these can go into a deck. */ owned: CardId[];
  /** Which kind of battle the big button starts. */ mode: 'global' | 'friend' | 'bot';
  difficulty: Difficulty; tutorialDone: boolean; /** Which version of the how-to-play guide was seen. */ guide: number; wins: number; losses: number; draws: number;
  /** 0 to 1. */ music: number; sfx: number; vibration: boolean; reducedMotion: boolean; colorblind: boolean; daily: { day: string; bought: number[] };
  /** Chests won but not opened yet, with their contents already decided. */
  prizes: Prize[];
  /** The day the free chest was last opened. */ freeChest: string;
  /** Gifts for watching ads, counted per day. */ ads: { day: string; gems: number; coins: number };
  /** Real purchases already delivered, so none is ever delivered twice. */ receipts: string[];
  /** Battles that already paid their chest. */
  paid: string[];
}
const fresh = (): Save => ({
  v: 1, coins: shop.startCoins, gems: shop.startGems, deck: DECKS.starter.slice(), levels: Object.fromEntries(CARD_IDS.map((c) => [c, 1])) as any, copies: Object.fromEntries(CARD_IDS.map((c) => [c, 0])) as any,
  owned: STARTERS.slice(), mode: 'global', difficulty: 'easy', tutorialDone: false, guide: 0, wins: 0, losses: 0, draws: 0, music: 0.6, sfx: 0.9, vibration: true,
  reducedMotion: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches, colorblind: false, daily: { day: '', bought: [] }, prizes: [], freeChest: '', ads: { day: '', gems: 0, coins: 0 }, receipts: [], paid: [],
});
function load(): Save {
  const base = fresh();
  try {
    const raw = JSON.parse(localStorage.getItem(CONFIG.saveKey) ?? 'null');
    if (raw?.v === 1) {
      const s: Save = { ...base, ...raw, levels: { ...base.levels, ...raw.levels }, copies: { ...base.copies, ...raw.copies } };
      s.owned = [...new Set([...STARTERS, ...s.owned])].filter((c) => CARD_IDS.includes(c)); if (raw.sound === false) s.music = s.sfx = 0; delete (s as any).sound;
      s.deck = [...new Set(s.deck)].filter((c) => s.owned.includes(c)).slice(0, RULES.deck.size);
      for (const c of s.owned) if (s.deck.length < RULES.deck.size && !s.deck.includes(c)) s.deck.push(c);
      // Chests won before diamonds existed, or when cards had other rarities.
      s.prizes = s.prizes.map((p) => ({ ...p, loot: { ...p.loot, gems: p.loot.gems ?? shop.chests[p.tier].gems[0], cards: p.loot.cards.map((c) => ({ ...c, rarity: CARDS[c.card].rarity })) } }));
      return s;
    }
  } catch { /* damaged or blocked storage: start fresh */ }
  return base;
}
export const save: Save = load();
export function persist(): void { try { localStorage.setItem(CONFIG.saveKey, JSON.stringify(save)); } catch { /* private mode */ } }
export function resetSave(): void { Object.assign(save, fresh()); persist(); }

export const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
export function upgradeNeeds(card: CardId): { copies: number; coins: number } | null {
  const l = save.levels[card]; if (l >= RULES.levels.max) return null;
  return { copies: shop.upgradeCopies[l - 1], coins: shop.upgradeCoins[l - 1] };
}
export const owns = (card: CardId) => save.owned.includes(card);
/** Adds copies to the collection. A card that comes for the first time is yours right away. Returns whether it was new. */
export function collect(card: CardId, copies: number): boolean { const isNew = !owns(card); if (isNew) save.owned.push(card); save.copies[card] += copies; return isNew; }
export function canUpgrade(card: CardId): boolean { const n = upgradeNeeds(card); return !!n && owns(card) && save.copies[card] >= n.copies && save.coins >= n.coins; }
export function upgrade(card: CardId): boolean {
  const n = upgradeNeeds(card); if (!n || !canUpgrade(card)) return false;
  save.copies[card] -= n.copies; save.coins -= n.coins; save.levels[card]++; persist(); return true;
}
