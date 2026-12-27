import { CARD_IDS, CARDS, RARITIES, type CardId, type Rarity } from '../data';

export interface Shelf { rarity: Rarity; /** Of this part of the collection, cheapest first. Never empty. */ cards: CardId[]; /** How many cards of this rarity the game has. */ of: number }
/**
 * The collection in two parts: what the player has, then what is still missing, each by rarity in the order of RARITIES.
 * Only the saved list of cards decides who belongs where. Every card of the game is in exactly one shelf, so a new card needs nothing here.
 */
export function shelves(owned: readonly CardId[], fresh: readonly CardId[] = []): { mine: Shelf[]; missing: Shelf[] } {
  const has = new Set(owned), isNew = (c: CardId) => Number(fresh.includes(c)), part = (want: boolean) => RARITIES.map((rarity) => {
    const all = CARD_IDS.filter((c) => CARDS[c].rarity === rarity);
    return { rarity, of: all.length, cards: all.filter((c) => has.has(c) === want).sort((a, b) => isNew(b) - isNew(a) || CARDS[a].cost - CARDS[b].cost) };
  }).filter((s) => s.cards.length);
  return { mine: part(true), missing: part(false) };
}
