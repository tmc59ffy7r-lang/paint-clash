import { describe, expect, it } from 'vitest';
import { CARD_IDS, CARDS, RARITIES, STARTERS, type CardId } from '../src/data';
import { shelves } from '../src/ui/collection';
import { adopt, collect, isNews, readNews, save, sawNews } from '../src/ui/save';

const of = (...r: string[]) => CARD_IDS.filter((c) => r.includes(CARDS[c].rarity));
/** Both parts together hold every card once, on the shelf of its rarity, in the order of the rarities, and on the right side. */
const check = (owned: CardId[]) => {
  const { mine, missing } = shelves(owned), flat = (s: typeof mine) => s.flatMap((q) => q.cards), rank = (s: typeof mine) => s.map((q) => RARITIES.indexOf(q.rarity));
  expect([...flat(mine), ...flat(missing)].sort()).toEqual([...CARD_IDS].sort()); expect(flat(mine).sort()).toEqual([...new Set(owned)].sort());
  for (const s of [mine, missing]) { expect(rank(s)).toEqual([...rank(s)].sort((a, b) => a - b)); for (const q of s) { expect(q.cards.length).toBeGreaterThan(0); expect(q.of).toBe(of(q.rarity).length); for (const c of q.cards) expect(CARDS[c].rarity).toBe(q.rarity); } }
  return { mine: mine.map((s) => s.rarity), missing: missing.map((s) => s.rarity) };
};
describe('the collection: my cards first, missing cards after', () => {
  it('one card of every rarity', () => { const r = check(RARITIES.map((q) => of(q)[0])); expect(r).toEqual({ mine: RARITIES, missing: RARITIES }); });
  it('only Common and Uncommon', () => { const r = check(of('common', 'uncommon')); expect([...r.mine].sort()).toEqual(['common', 'uncommon']); expect([...r.missing].sort()).toEqual(['epic', 'legendary', 'rare']); });
  it('the starting cards, everything, and a list with a card twice', () => { check([...STARTERS]); expect(check([...CARD_IDS]).missing).toEqual([]); check(['needle', 'needle', 'bristle']); });
  it('a new Legendary moves over as soon as it is collected, to the front of its shelf', () => {
    save.owned = of('common'); save.unveil = []; expect(check(save.owned).mine).not.toContain('legendary'); const last = of('legendary').sort((a, b) => CARDS[b].cost - CARDS[a].cost)[0]; collect(of('legendary').find((c) => c !== last)!, 1); save.unveil = [];
    expect(collect(last, 1)).toBe(true); check(save.owned); expect(shelves(save.owned, save.unveil).mine.at(-1)!.cards[0]).toBe(last); expect(collect(last, 1)).toBe(false); check(save.owned);
  });
  it('a new card wears NEW until it is opened, or was seen on three visits', () => {
    const [a, b] = of('rare'); save.owned = of('common'); save.news = {}; collect(a, 1); collect(b, 1); collect(b, 1); expect(isNews(a) && isNews(b)).toBe(true);
    readNews(a); expect(isNews(a)).toBe(false); sawNews([b]); sawNews([b]); expect(isNews(b)).toBe(true); expect(adopt(JSON.parse(JSON.stringify(save))).news).toEqual({ [b]: 2 }); sawNews([b]); expect(isNews(b)).toBe(false);
    collect(b, 1); expect(isNews(b)).toBe(false); expect(adopt({ v: 1 }).news).toEqual({});
  });
});
