import { CARD_IDS, CARDS, type CardId, type Rarity } from '../data';
import shop from '../data/shop.json';
import { collect, persist, save, type Prize } from './save';

/** The whole reward system. It decides what is inside a chest; the opening animation only shows the result. */
export type ChestTier = keyof typeof shop.chests;
export interface ChestDef { /** In diamonds. */ gemPrice: number; picks: number; copies: [number, number]; coins: [number, number]; gems: [number, number]; odds: Record<Rarity, number>; guarantee: Rarity | null }
export interface Loot { cards: { card: CardId; copies: number; rarity: Rarity; /** Never owned before. Decided when it enters the collection. */ isNew?: boolean }[]; coins: number; gems: number }

export const CHESTS = shop.chests as unknown as Record<ChestTier, ChestDef>;
export const TIERS = Object.keys(shop.chests) as ChestTier[];
const RANK: Record<Rarity, number> = { common: 0, rare: 1, epic: 2, legendary: 3 };
const byRarity = (r: Rarity) => CARD_IDS.filter((c) => CARDS[c].rarity === r);

/** Rolls the contents with exactly the odds shown in the shop. If the promised rarity has not come up, the last card is drawn from it or better. */
export function rollChest(tier: ChestTier, rnd: () => number = Math.random, owned: readonly CardId[] = save.owned): Loot {
  const c = CHESTS[tier], cards: Loot['cards'] = [], span = ([lo, hi]: [number, number]) => lo + Math.floor(rnd() * (hi - lo + 1));
  for (let i = 0; i < c.picks; i++) {
    const min = c.guarantee && i === c.picks - 1 && !cards.some((q) => RANK[q.rarity] >= RANK[c.guarantee!]) ? RANK[c.guarantee] : 0;
    const allowed = (['legendary', 'epic', 'rare', 'common'] as Rarity[]).filter((r) => RANK[r] >= min), total = allowed.reduce((a, r) => a + c.odds[r], 0);
    let x = rnd() * total, rarity = allowed[allowed.length - 1];
    for (const r of allowed) { if (x < c.odds[r]) { rarity = r; break; } x -= c.odds[r]; }
    const all = byRarity(rarity), fresh = all.filter((q) => !cards.some((o) => o.card === q)), unseen = fresh.filter((q) => !owned.includes(q)), pool = unseen.length && rnd() < shop.newCardFirst ? unseen : fresh.length ? fresh : all;
    cards.push({ card: pool[Math.floor(rnd() * pool.length)], copies: span(c.copies), rarity });
  }
  // Best cards last, so the reveal builds up. The order changes nothing about the contents.
  cards.sort((a, b) => RANK[a.rarity] - RANK[b.rarity]);
  return { cards, coins: span(c.coins), gems: span(c.gems) };
}
/** Puts the contents into the collection. Called before the animation starts, so closing the game cannot lose anything. */
export function grant(loot: Loot): void { for (const l of loot.cards) l.isNew = collect(l.card, l.copies); save.coins += loot.coins; save.gems += loot.gems; persist(); }

/** Chances of each chest after a win, from shop.json. They always add up to exactly 1 (a test checks it). */
export const WIN_ODDS = shop.winChest.odds as Record<ChestTier, number>;
export function rollWinTier(rnd: () => number = Math.random): ChestTier {
  let x = rnd(); for (const tier of TIERS) { if (x < WIN_ODDS[tier]) return tier; x -= WIN_ODDS[tier]; } return TIERS[0];
}
/** How many finished battles are remembered, so the same one can never pay twice. */
const REMEMBER = 60;
/**
 * The chest for a victory. Rarity and contents are decided and saved right here, before anything is shown.
 * The battle's id makes it safe to call again: the same battle always returns the same chest, or null once it was opened.
 */
export function awardWin(matchId: string, rnd: () => number = Math.random): Prize | null {
  if (save.paid.includes(matchId)) return save.prizes.find((p) => p.id === matchId) ?? null;
  const tier = rollWinTier(rnd), prize: Prize = { id: matchId, tier, loot: rollChest(tier, rnd) };
  save.paid = [...save.paid, matchId].slice(-REMEMBER); save.prizes.push(prize); persist(); return prize;
}
/** Takes a waiting chest and puts its contents into the collection, once. Called before the opening animation starts. */
export function claimPrize(id: string): Prize | null {
  const i = save.prizes.findIndex((p) => p.id === id); if (i < 0) return null;
  const [prize] = save.prizes.splice(i, 1); grant(prize.loot); return prize;
}
