import { CARDS, RARITIES, type CardId, type Rarity } from '../data';
import { findable } from '../data/arenas';
import shop from '../data/shop.json';
import { collect, persist, save, today, type Prize } from './save';

/** The whole reward system. It decides what is inside a chest; the opening animation only shows the result. */
export type ChestTier = keyof typeof shop.chests;
export interface ChestDef { /** In diamonds. */ gemPrice?: number; picks: number; copies: [number, number]; coins: [number, number]; gems: [number, number]; odds: Record<Rarity, number>; guarantee: Rarity | null }
export interface Loot { cards: { card: CardId; copies: number; rarity: Rarity; /** Never owned before. Decided when it enters the collection. */ isNew?: boolean }[]; coins: number; gems: number }

export const CHESTS = shop.chests as unknown as Record<ChestTier, ChestDef & { gemPrice: number }>;
/** The free chest of the day. It borrows the look of a tier but has its own, modest contents. */
export const DAILY = shop.dailyChest as unknown as ChestDef & { look: ChestTier };
export const TIERS = Object.keys(shop.chests) as ChestTier[];
const RANK = Object.fromEntries(RARITIES.map((r, i) => [r, i])) as Record<Rarity, number>;

/** Rolls the contents with exactly the odds shown in the shop, from the cards of the arenas reached so far and no others. If the promised rarity has not come up, the last card is drawn from it or better. */
export function rollChest(tier: ChestTier | ChestDef, rnd: () => number = Math.random, owned: readonly CardId[] = save.owned, pool0: readonly CardId[] = findable(save.arenas)): Loot {
  const c = typeof tier === 'string' ? CHESTS[tier] : tier, cards: Loot['cards'] = [], span = ([lo, hi]: [number, number]) => lo + Math.floor(rnd() * (hi - lo + 1));
  for (let i = 0; i < c.picks; i++) {
    const min = c.guarantee && i === c.picks - 1 && !cards.some((q) => RANK[q.rarity] >= RANK[c.guarantee!]) ? RANK[c.guarantee] : 0;
    const allowed = [...RARITIES].reverse().filter((r) => RANK[r] >= min), total = allowed.reduce((a, r) => a + c.odds[r], 0);
    let x = rnd() * total, rarity = allowed[allowed.length - 1];
    for (const r of allowed) { if (x < c.odds[r]) { rarity = r; break; } x -= c.odds[r]; }
    const all = pool0.filter((q) => CARDS[q].rarity === rarity), fresh = all.filter((q) => !cards.some((o) => o.card === q)), unseen = fresh.filter((q) => !owned.includes(q)), pool = unseen.length && rnd() < shop.newCardFirst ? unseen : fresh.length ? fresh : all;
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
 * atLeast lifts a plain chest to that one; it is the bonus of a day's third win.
 * The battle's id makes it safe to call again: the same battle always returns the same chest, or null once it was opened.
 */
export function awardWin(matchId: string, rnd: () => number = Math.random, atLeast: ChestTier = TIERS[0]): Prize | null {
  if (save.paid.includes(matchId)) return save.prizes.find((p) => p.id === matchId) ?? null;
  const drawn = rollWinTier(rnd), tier = TIERS.indexOf(drawn) < TIERS.indexOf(atLeast) ? atLeast : drawn, prize: Prize = { id: matchId, tier, loot: rollChest(tier, rnd) };
  save.paid = [...save.paid, matchId].slice(-REMEMBER); save.prizes.push(prize); persist(); return prize;
}
/** Takes a waiting chest and puts its contents into the collection, once. Called before the opening animation starts. */
export function claimPrize(id: string): Prize | null {
  const i = save.prizes.findIndex((p) => p.id === id); if (i < 0) return null;
  const [prize] = save.prizes.splice(i, 1); grant(prize.loot); return prize;
}

export const dailyReady = (): boolean => save.freeChest !== today();
/** Opens the free chest, once a day. Marked and granted before anything is shown. */
export function claimDaily(rnd: () => number = Math.random): Loot | null {
  if (!dailyReady()) return null; save.freeChest = today(); const loot = rollChest(DAILY, rnd); grant(loot); return loot;
}
export type Money = 'gems' | 'coins';
/** How many ad gifts of this kind are left today. */
export function adsLeft(kind: Money): number { if (save.ads.day !== today()) save.ads = { day: today(), gems: 0, coins: 0 }; return Math.max(0, shop.ads[kind].perDay - save.ads[kind]); }
/** The gift for an ad that was watched to its end. Returns the amount, or 0 when today's gifts are used up. */
export function adGift(kind: Money): number { if (!adsLeft(kind)) return 0; save.ads[kind]++; save[kind] += shop.ads[kind].amount; persist(); return shop.ads[kind].amount; }
