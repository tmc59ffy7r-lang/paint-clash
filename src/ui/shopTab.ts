import { CARD_IDS, CARDS, type CardId, type Rarity } from '../data';
import shop from '../data/shop.json';
import { Rng } from '../sim/rng';
import { t } from '../text';
import { openChest } from './chest';
import { chestPicture } from './chestArt';
import { button, cardEl, coins, feedback, h, kit, toast } from './dom';
import { CHESTS, claimPrize, grant, rollChest, TIERS, WIN_ODDS, type ChestTier } from './rewards';
import { collect, owns, persist, save, today } from './save';

/** Three offers that change every day. The date is the seed, so reopening the game shows the same ones. */
function offers(): { card: CardId; copies: number; price: number }[] {
  const day = today(); if (save.daily.day !== day) { save.daily = { day, bought: [] }; persist(); }
  const seed = [...day].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);
  return new Rng(seed).shuffle(CARD_IDS.slice()).slice(0, shop.daily.offers).map((card) => { const r = CARDS[card].rarity; return { card, copies: shop.daily.copies[r], price: shop.daily.price[r] * shop.daily.copies[r] }; });
}
/** Chests won in battle that are still closed, and the chances for the next win. */
function prizeStrip(refresh: () => void): HTMLElement {
  const next = save.prizes[0], n = save.prizes.length, odds = h('div', 'wodds', ...TIERS.map((k) => h('span', `t-${k}`, h('i'), `${t(`shop.tier.${k}`)} ${Math.round(WIN_ODDS[k] * 100)}%`)));
  if (!next) return h('div', 'wintrack', h('div', 'tinfo', h('b', '', t('shop.winTitle')), h('p', '', t('shop.winText'))), odds);
  const art = h('div', 'chestart mini', chestPicture(next.tier, 74).el);
  return h('div', `wintrack ready t-${next.tier}`, art, h('div', 'tinfo', h('b', '', t(`shop.chest.${next.tier}`)), h('p', '', t(n === 1 ? 'shop.waiting1' : 'shop.waiting', { n }))), button('btn go', () => { const p = claimPrize(next.id); if (p) openChest(p.tier, p.loot, refresh); }, t('shop.claim')), odds);
}

export function shopTab(refresh: () => void): HTMLElement {
  const buy = (price: number, then: () => void) => { if (save.coins < price) { feedback.play('deny'); toast(t('shop.poor')); return; } save.coins -= price; persist(); feedback.play('coin'); then(); };
  /** Rolled and saved first, shown second. */
  const open = (tier: ChestTier) => { const loot = rollChest(tier); grant(loot); openChest(tier, loot, refresh); };
  const chest = (tier: ChestTier) => {
    const c = CHESTS[tier], art = h('div', 'chestart', chestPicture(tier, 150).el);
    const odds = h('div', 'odds', h('span', 'ot', t('shop.odds')), ...(['common', 'rare', 'epic', 'legendary'] as Rarity[]).map((r) => h('span', `o r-${r}`, kit(({ common: 'i-blot-orange', rare: 'i-blot-blue', epic: 'i-blot-purple', legendary: 'i-blot-orange' } as const)[r]), `${t(`rarity.${r}`)} ${Math.round(c.odds[r] * 100)}%`)), c.guarantee ? h('span', 'sure', t(`shop.sure.${c.guarantee}`)) : null);
    return h('div', `offer chest t-${tier}`, h('span', 'tier', t(`shop.tier.${tier}`)), art, h('h3', '', t(`shop.chest.${tier}`)), h('p', 'inside', t('shop.contains', { n: c.picks, lo: c.copies[0], hi: c.copies[1] })), h('p', 'inside', t('shop.coinsIn', { lo: c.coins[0], hi: c.coins[1] })), odds, button('btn gold price', () => buy(c.price, () => open(tier)), coins(c.price)));
  };
  const daily = offers().map((o, i) => {
    const sold = save.daily.bought.includes(i);
    return h('div', `offer day${sold ? ' sold' : ''}`, cardEl(o.card), owns(o.card) ? null : h('span', 'newtag', t('cards.newTag')), h('span', 'qty', t('shop.copies', { n: o.copies })), sold ? h('span', 'soldtag', t('shop.sold')) : button('btn gold price', () => buy(o.price, () => { save.daily.bought.push(i); collect(o.card, o.copies); persist(); feedback.play('reveal'); refresh(); }), coins(o.price)));
  });
  return h('div', 'page shop', h('h1', '', kit('splat-orange', 'h1splat'), t('shop.title')), prizeStrip(refresh), h('h2', '', kit('i-bucket'), t('shop.chests')), h('div', 'chests', ...TIERS.map(chest)), h('h2', '', kit('i-messy'), t('shop.daily'), h('small', '', t('shop.dailyHint'))), h('div', 'daily', ...daily));
}
