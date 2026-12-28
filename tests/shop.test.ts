import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RARITIES } from '../src/data';
import shop from '../src/data/shop.json';
import { Rng } from '../src/sim/rng';
import { t } from '../src/text';
import { buyPack, connectPayments, deliver, PACKS } from '../src/ui/payments';
import { adGift, adsLeft, CHESTS, claimDaily, DAILY, dailyReady, rollChest } from '../src/ui/rewards';
import { resetSave, save } from '../src/ui/save';

beforeEach(() => { resetSave(); connectPayments(null); vi.useFakeTimers(); vi.setSystemTime(new Date(2027, 0, 5, 12)); return () => { vi.useRealTimers(); }; });

describe('the daily chest', () => {
  it('opens once a day and comes back the next day', () => {
    expect(dailyReady()).toBe(true); const l = claimDaily(() => 0.4)!; expect(l.cards.length).toBe(DAILY.picks); expect(save.coins).toBe(shop.startCoins + l.coins); expect(save.gems).toBe(shop.startGems + l.gems);
    expect(dailyReady()).toBe(false); expect(claimDaily()).toBeNull(); vi.setSystemTime(new Date(2027, 0, 6, 0, 1)); expect(dailyReady()).toBe(true); expect(claimDaily()).not.toBeNull();
  });
  it('is better than the wooden chest but gives few strong cards', () => {
    expect(RARITIES.reduce((a, r) => a + DAILY.odds[r], 0)).toBeCloseTo(1); const strong = (o: typeof DAILY.odds) => o.epic + o.legendary, w = CHESTS.common, s = CHESTS.rare;
    expect(strong(DAILY.odds)).toBeLessThanOrEqual(strong(w.odds)); expect(DAILY.odds.uncommon).toBeLessThan(w.odds.uncommon); expect(DAILY.coins[0]).toBeGreaterThan(w.coins[0]); expect(DAILY.gems[1]).toBeLessThan(s.gems[0]); expect(DAILY.picks).toBeLessThan(s.picks);
    const r = new Rng(5); let hit = 0; for (let i = 0; i < 8000; i++) hit += rollChest(DAILY, () => r.next()).cards.filter((c) => c.rarity === 'epic' || c.rarity === 'legendary').length; expect(hit / 24000).toBeCloseTo(strong(DAILY.odds), 1);
  });
});
describe('gifts for ads', () => {
  it('are small, limited per day, and counted separately', () => {
    const { gems, coins } = shop.ads; for (let i = 0; i < gems.perDay; i++) expect(adGift('gems')).toBe(gems.amount); expect(adGift('gems')).toBe(0); expect(save.gems).toBe(shop.startGems + gems.amount * gems.perDay);
    expect(adsLeft('coins')).toBe(coins.perDay); expect(adGift('coins')).toBe(coins.amount); vi.setSystemTime(new Date(2027, 0, 6, 9)); expect(adsLeft('gems')).toBe(gems.perDay);
    expect(gems.amount * gems.perDay).toBeLessThan(CHESTS.common.gemPrice); expect(coins.amount * coins.perDay).toBeLessThan(shop.rewards.win * 2);
  });
});
describe('packs for real money', () => {
  it('give nothing while no payment service is connected', async () => { for (const p of PACKS.gems) expect(await buyPack('gems', p)).toBe('closed'); expect(await buyPack('coins', PACKS.coins[0])).toBe('closed'); expect([save.gems, save.coins]).toEqual([shop.startGems, shop.startCoins]); });
  it('give the pack only for a verified receipt, and each receipt once', async () => {
    const p = PACKS.gems[1]; let r: string | null = null; connectPayments({ pay: async () => r }); expect(await buyPack('gems', p)).toBe('cancelled'); expect(save.gems).toBe(shop.startGems);
    r = 'r1'; expect(await buyPack('gems', p)).toBe('done'); expect(save.gems).toBe(shop.startGems + p.amount); expect(await buyPack('gems', p)).toBe('failed'); expect(deliver('gems', p, '')).toBe(false); expect(save.gems).toBe(shop.startGems + p.amount);
    connectPayments({ pay: async () => { throw new Error('offline'); } }); expect(await buyPack('gems', p)).toBe('failed'); expect(save.gems).toBe(shop.startGems + p.amount);
  });
  it('bigger packs are better value, and every pack has a name and a price', () => { for (const l of [PACKS.gems, PACKS.coins]) l.forEach((p, i) => { expect(t(`shop.pack.${p.id}`)).not.toContain('shop.'); expect(p.price).toBeGreaterThan(0); if (i) expect(p.amount / p.price).toBeGreaterThan(l[i - 1].amount / l[i - 1].price); }); });
});
describe('cards of the day', () => { it('a rarer card always costs more, as a deal and per copy', () => { const { price, copies } = shop.daily, r = RARITIES; for (let i = 1; i < r.length; i++) { expect(price[r[i]], r[i]).toBeGreaterThan(price[r[i - 1]]); expect(price[r[i]] * copies[r[i]], r[i]).toBeGreaterThan(price[r[i - 1]] * copies[r[i - 1]]); } }); });
