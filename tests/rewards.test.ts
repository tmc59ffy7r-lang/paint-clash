import { describe, expect, it } from 'vitest';
import { CARD_IDS, CARDS, RARITIES, STARTERS, type Rarity } from '../src/data';
import { Rng } from '../src/sim/rng';
import { awardWin, CHESTS, claimPrize, grant, rollChest, rollWinTier, TIERS, WIN_ODDS } from '../src/ui/rewards';
import { save } from '../src/ui/save';

describe('chests', () => {
  for (const tier of TIERS) it(`${tier}: contents match the odds shown in the shop`, () => {
    const c = CHESTS[tier], r = new Rng(7), N = 20000, first: Record<Rarity, number> = { uncommon: 0, common: 0, rare: 0, epic: 0, legendary: 0 }; let slots = 0;
    expect(RARITIES.reduce((a, r) => a + c.odds[r], 0)).toBeCloseTo(1); expect(c.gems[1]).toBeLessThan(c.gemPrice);
    for (let i = 0; i < N; i++) {
      const l = rollChest(tier, () => r.next(), CARD_IDS); expect(l.cards.length).toBe(c.picks); expect(l.coins).toBeGreaterThanOrEqual(c.coins[0]); expect(l.coins).toBeLessThanOrEqual(c.coins[1]); expect(l.gems).toBeGreaterThanOrEqual(c.gems[0]); expect(l.gems).toBeLessThanOrEqual(c.gems[1]);
      for (const q of l.cards) { expect(q.copies).toBeGreaterThanOrEqual(c.copies[0]); expect(q.copies).toBeLessThanOrEqual(c.copies[1]); first[q.rarity]++; slots++; }
      if (c.guarantee === 'epic') expect(l.cards.some((q) => q.rarity === 'epic' || q.rarity === 'legendary')).toBe(true); if (c.guarantee === 'rare') expect(l.cards.some((q) => q.rarity !== 'common' && q.rarity !== 'uncommon')).toBe(true);
    }
    // The promise can only make things better than the listed chance, by at most its own share of one card.
    const tol = 0.012, p = c.odds, cards = c.picks;
    const miss = c.guarantee === 'epic' ? (1 - p.epic - p.legendary) ** cards : c.guarantee === 'rare' ? (p.uncommon + p.common) ** cards : 0;
    const epic = c.guarantee === 'epic' ? p.epic + (miss / cards) * (p.epic / (p.epic + p.legendary)) : c.guarantee === 'rare' ? p.epic + (miss / cards) * (p.epic / (p.epic + p.rare + p.legendary)) : p.epic;
    expect(first.epic / slots).toBeGreaterThan(epic - tol); expect(first.epic / slots).toBeLessThan(epic + tol); for (const r of ['uncommon', 'common'] as const) expect(first[r] / slots).toBeLessThan(p[r] + tol);
  });
  it('better chests are better value', () => { const worth = TIERS.map((t) => { const c = CHESTS[t]; return (c.picks * (c.copies[0] + c.copies[1])) / 2 / c.gemPrice * (1 + 0.5 * c.odds.common + 1.5 * c.odds.rare + 3 * c.odds.epic + 8 * c.odds.legendary); }); for (let i = 1; i < worth.length; i++) expect(worth[i]).toBeGreaterThan(worth[i - 1] * 0.95); });
  it('grant adds exactly what was rolled', () => { const l = rollChest('epic', () => 0.3), before = { ...save.copies }, coins = save.coins, had = save.gems; grant(l); expect(save.gems - had).toBe(l.gems); expect(save.coins - coins).toBe(l.coins); let n = 0; for (const k in before) n += save.copies[k as 'needle'] - before[k as 'needle']; expect(n).toBe(l.cards.reduce((a, q) => a + q.copies, 0)); });
});

describe('finding new cards', () => {
  it('a new card belongs to the player the moment it is granted, and only counts as new once', () => {
    save.owned = STARTERS.slice(); const loot = () => ({ cards: [{ card: 'inkwyrm' as const, copies: 2, rarity: 'legendary' as Rarity }], coins: 0, gems: 0 }), a = loot(), b = loot();
    grant(a); expect(a.cards[0]).toMatchObject({ isNew: true }); expect(save.owned).toContain('inkwyrm'); grant(b); expect(b.cards[0]).toMatchObject({ isNew: false }); expect(save.owned.filter((c) => c === 'inkwyrm').length).toBe(1); save.owned = STARTERS.slice();
  });
  it('chests prefer cards the player does not have, and every card can be found', () => {
    const r = new Rng(3), seen = new Set<string>(); let fresh = 0, n = 0; for (let i = 0; i < 6000; i++) for (const q of rollChest('epic', () => r.next(), STARTERS, CARD_IDS).cards) { seen.add(q.card); n++; if (!STARTERS.includes(q.card)) fresh++; }
    expect(seen.size).toBe(CARD_IDS.length); expect(fresh / n).toBeGreaterThan(0.75);
  });
  it('a collection can be completed with a sensible number of chests', () => {
    const r = new Rng(9); let sum = 0; for (let k = 0; k < 40; k++) { const own = STARTERS.slice(); let n = 0; while (own.length < CARD_IDS.length && n < 500) { n++; const tier = rollWinTier(() => r.next()); for (const q of rollChest(tier, () => r.next(), own, CARD_IDS).cards) if (!own.includes(q.card)) own.push(q.card); } sum += n; } /* chests per missing card, so new cards do not change the rule */ expect(sum / 40 / (CARD_IDS.length - STARTERS.length)).toBeLessThan(1.36);
  });
  it('diamonds: chests are harder to get than by winning alone, but never out of reach, and no chest pays for itself', () => {
    const mean = (k: (typeof TIERS)[number]) => (CHESTS[k].gems[0] + CHESTS[k].gems[1]) / 2, perWin = TIERS.reduce((a, k) => a + WIN_ODDS[k] * mean(k), 0);
    for (const k of TIERS) { expect(CHESTS[k].gemPrice / perWin).toBeGreaterThan(2); expect(CHESTS[k].gemPrice / perWin).toBeLessThan(40); expect(mean(k)).toBeLessThan(CHESTS[k].gemPrice * 0.3); }
  });
  it('all rarities exist', () => { for (const k of RARITIES) expect(CARD_IDS.some((c) => CARDS[c].rarity === k)).toBe(true); });
});
describe('win chests', () => {
  const reset = () => { save.prizes = []; save.paid = []; };
  it('chances add up to 100% and match real draws', () => {
    expect(TIERS.reduce((a, k) => a + WIN_ODDS[k], 0)).toBeCloseTo(1, 10); expect(WIN_ODDS).toEqual({ common: 0.6, rare: 0.25, epic: 0.12, legendary: 0.03 });
    const r = new Rng(11), N = 60000, n = Object.fromEntries(TIERS.map((k) => [k, 0])) as Record<string, number>; for (let i = 0; i < N; i++) n[rollWinTier(() => r.next())]++;
    for (const k of TIERS) expect(Math.abs(n[k] / N - WIN_ODDS[k])).toBeLessThan(0.007);
  });
  it('a battle pays one chest, however often its result is processed', () => {
    reset(); const a = awardWin('m1')!; expect(awardWin('m1')).toBe(a); expect(save.prizes.length).toBe(1); awardWin('m2'); expect(save.prizes.length).toBe(2);
  });
  it('contents are decided before opening and granted exactly once', () => {
    reset(); const a = awardWin('m3')!, told = JSON.stringify(a), coins = save.coins; const got = claimPrize('m3')!; expect(got.loot.cards.map((q) => [q.card, q.copies, q.rarity])).toEqual(JSON.parse(told).loot.cards.map((q: any) => [q.card, q.copies, q.rarity])); expect(save.coins - coins).toBe(a.loot.coins);
    expect(claimPrize('m3')).toBeNull(); expect(awardWin('m3')).toBeNull(); expect(save.coins - coins).toBe(a.loot.coins); expect(save.prizes.length).toBe(0);
  });
});
