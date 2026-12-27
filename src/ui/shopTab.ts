import { CARDS, RARITIES, type CardId } from '../data';
import shop from '../data/shop.json';
import { Rng } from '../sim/rng';
import { t } from '../text';
import { watchAd } from './ads';
import { openChest } from './chest';
import { chestPicture } from './chestArt';
import { button, cardEl, coins, feedback, gems, h, ICON, kit, modal, svg, toast } from './dom';
import { showDetails } from './details';
import { buyPack, PACKS, priceText, type Pack } from './payments';
import { adGift, adsLeft, CHESTS, claimDaily, claimPrize, DAILY, dailyReady, grant, rollChest, TIERS, WIN_ODDS, type ChestDef, type ChestTier, type Money } from './rewards';
import { findable } from '../data/arenas';
import { collect, owns, persist, save, today, upgradeNeeds } from './save';

/** The offers of the day. The date is the seed, so reopening the game shows the same ones. */
function offers(): { card: CardId; copies: number; price: number }[] {
  const day = today(); const n = shop.daily.offers, seed = [...day].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);
  if (save.daily.day !== day || save.daily.cards.length !== n) { save.daily = { day, bought: save.daily.day === day ? save.daily.bought : [], cards: new Rng(seed).shuffle(findable(save.arenas)).slice(0, n) }; persist(); }
  return save.daily.cards.map((card) => { const r = CARDS[card].rarity; return { card, copies: shop.daily.copies[r], price: shop.daily.price[r] * shop.daily.copies[r] }; });
}
/** Time until midnight on this phone, when the deals and the free chest come back. */
function untilTomorrow(): string { const n = new Date(), m = Math.max(1, Math.ceil((new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1).getTime() - n.getTime()) / 60000)); return m >= 60 ? t('shop.hours', { h: Math.floor(m / 60), m: m % 60 }) : t('shop.minutes', { m }); }
const money = (n: number) => n.toLocaleString('en-US').replace(/,/g, ' ');
const ribbon = (key: string, cls = '', note?: HTMLElement) => h('div', `rib ${cls}`, h('h2', '', h('span', '', t(key))), note ?? null);
const oddsList = (c: ChestDef) => h('div', 'odds', ...RARITIES.map((r) => h('span', `o r-${r}`, h('i', 'rdot'), h('span', '', t(`rarity.${r}`)), h('b', '', `${Math.round(c.odds[r] * 1000) / 10}%`))));

/** What a chest can hold and the exact chances, before anything is opened. */
function chestSheet(tier: ChestTier, name: string, c: ChestDef, action: HTMLElement | null): { close: () => void } {
  const m = modal('small chinfo', h('div', `sheet t-${tier}`, button('x', () => m.close(), svg(ICON.close)), h('div', 'chtop', h('i', 'chglow'), chestPicture(tier, 170).el), h('h2', '', name), h('p', 'chsure', t(`shop.sure.${c.guarantee ?? 'none'}`)),
    h('div', 'chin', h('span', '', kit('n-cards'), t('shop.cardsRow', { n: c.picks, lo: c.copies[0], hi: c.copies[1] })), h('span', '', kit('coin'), t('shop.coinsIn', { lo: c.coins[0], hi: c.coins[1] })), h('span', '', kit('gem'), t('shop.gemsIn', { lo: c.gems[0], hi: c.gems[1] }))),
    h('b', 'chodds', t('shop.oddsHint')), oddsList(c), action));
  m.root.addEventListener('click', (e) => { if (e.target === m.root) m.close(); }); return m;
}
/** Chests won in battle that are still closed. */
function prizeStrip(refresh: () => void): HTMLElement | null {
  const next = save.prizes[0], n = save.prizes.length; if (!next) return null;
  return h('div', `wintrack ready t-${next.tier}`, h('div', 'chestart mini', chestPicture(next.tier, 74).el), h('div', 'tinfo', h('b', '', t(`shop.chest.${next.tier}`)), h('p', '', t(n === 1 ? 'shop.waiting1' : 'shop.waiting', { n }))), button('btn go', () => { const p = claimPrize(next.id); if (p) openChest(p.tier, p.loot, refresh); }, t('shop.claim')));
}

export function shopTab(refresh: () => void): HTMLElement {
  const buy = (kind: Money, price: number, then: () => void) => { if (save[kind] < price) { feedback.play('deny'); toast(t(kind === 'gems' ? 'shop.poorGems' : 'shop.poor')); return false; } save[kind] -= price; persist(); feedback.play(kind === 'gems' ? 'crystal' : 'coin'); then(); return true; };

  // ---- the free chest and the cards of the day
  const ready = dailyReady(), gift = button(`stile freebie${ready ? '' : ' sold'}`, () => { if (!ready) { chestSheet(DAILY.look, t('shop.dailyChest'), DAILY, null); return; } const loot = claimDaily(); if (loot) openChest(DAILY.look, loot, refresh, false, t('shop.dailyChest')); },
    h('b', 'dname', t('shop.dailyChest')), h('span', 'dart', h('i', 'dglow'), chestPicture(DAILY.look, 120).el), h('span', 'dprice', ready ? t('shop.free') : t('shop.tomorrow')));
  const about = button('ibadge', () => chestSheet(DAILY.look, t('shop.dailyChest'), DAILY, null), 'i'); about.setAttribute('aria-label', t('shop.contentsTitle'));
  const deals = offers().map((o, i) => {
    const sold = save.daily.bought.includes(i), need = upgradeNeeds(o.card), have = save.copies[o.card], full = !!need && have >= need.copies, bar = h('i'); bar.style.width = need ? `${Math.min(100, (have / need.copies) * 100)}%` : '100%';
    const take = () => buy('coins', o.price, () => { save.daily.bought.push(i); collect(o.card, o.copies); persist(); feedback.play('reveal'); refresh(); });
    // A tap tells what the card is and does; it is bought from there.
    const e = button(`stile r-${CARDS[o.card].rarity}${sold ? ' sold' : ''}`, () => showDetails(o.card, refresh, undefined, sold ? undefined : { copies: o.copies, price: o.price, take }),
      h('b', 'dname', t(`card.${o.card}.name`)), h('small', 'rar', t(`rarity.${CARDS[o.card].rarity}`)), h('span', 'dpic', cardEl(o.card), h('b', 'qty', t('shop.copies', { n: o.copies })), owns(o.card) ? null : h('span', 'newtag', t('cards.newTag'))),
      h('span', `dbar${full ? ' full' : ''}`, bar, h('b', '', need ? `${have}/${need.copies}` : t('cards.max'))), sold ? h('span', 'dprice done', t('shop.sold')) : h('span', `dprice${save.coins < o.price ? ' poor' : ''}`, coins(o.price)));
    e.setAttribute('aria-label', t('shop.look', { card: t(`card.${o.card}.name`) })); return e;
  });
  const clock = h('small', 'ribnote', t('shop.dailyIn', { time: untilTomorrow() })), day = today();
  const timer = window.setInterval(() => { if (!clock.isConnected) { clearInterval(timer); return; } if (today() !== day) { if (!document.querySelector('.battle, .modal')) refresh(); return; } clock.textContent = t('shop.dailyIn', { time: untilTomorrow() }); }, 15000);

  // ---- gifts for a short ad
  const ad = (kind: Money) => {
    const left = adsLeft(kind), n = shop.ads[kind].amount, pile = () => (kind === 'gems' ? gems : coins)(`+${n}`);
    const b = button(`adgift ${kind}${left ? '' : ' sold'}`, () => { if (!left) return; void watchAd(pile()).then((seen) => { if (!seen) return; const got = adGift(kind); if (got) { feedback.play(kind === 'gems' ? 'crystal' : 'coin'); feedback.buzz(30); toast(`+${got} ${t(`shop.${kind}`)}`); refresh(); } }); },
      kit('s-video', 'advid'), h('span', 'adtext', pile(), h('small', '', left ? t('shop.left', { n: left }) : t('shop.adsDone'))), left ? h('span', 'adgo', t('shop.watch')) : null); b.disabled = !left; return b;
  };

  // ---- chests for diamonds
  /** Rolled and saved first, shown second. */
  const open = (tier: ChestTier) => { const loot = rollChest(tier); grant(loot); openChest(tier, loot, refresh); };
  const chest = (tier: ChestTier) => {
    const c = CHESTS[tier], name = t(`shop.chest.${tier}`);
    return button(`stile chestd t-${tier}`, () => { const m = chestSheet(tier, name, c, button('btn gold price', () => { if (buy('gems', c.gemPrice, () => open(tier))) m.close(); }, h('span', '', t('shop.gemPrice')), gems(c.gemPrice))); },
      h('b', 'dname', name), h('small', 'dsure', t(`shop.sure.${c.guarantee ?? 'none'}`)), h('span', 'dart', h('i', 'dglow'), chestPicture(tier, 150).el), h('span', `dprice${save.gems < c.gemPrice ? ' poor' : ''}`, gems(c.gemPrice)));
  };
  const odds = h('div', 'wodds', h('span', 'wt', t('shop.winTitle')), ...TIERS.map((k) => h('span', `t-${k}`, h('i'), `${t(`shop.tier.${k}`)} ${Math.round(WIN_ODDS[k] * 100)}%`)));

  // ---- packs for real money
  const pack = (kind: Money, p: Pack, i: number) => button(`stile pack ${kind} p${i}`, () => void purchase(kind, p, i, refresh), h('b', 'dname', t(`shop.pack.${p.id}`)), h('span', 'dpic', h('i', 'pglow'), kit(`s-${kind === 'gems' ? 'gem' : 'coin'}${i + 1}`, 'ppic'), h('b', 'amount', money(p.amount))), h('span', 'dprice', priceText(p)));

  return h('div', 'page shop', prizeStrip(refresh),
    ribbon('shop.daily', '', clock), h('div', 'deals', h('div', 'giftwrap', gift, about), ...deals),
    ribbon('shop.gifts', 'green', h('small', 'ribnote', t('shop.giftsHint'))), h('div', 'gifts2', ad('gems'), ad('coins')),
    ribbon('shop.chests'), h('div', 'deals two', ...TIERS.map(chest)), odds,
    ribbon('shop.gems', 'gold gemsat'), h('div', 'deals', ...PACKS.gems.map((p, i) => pack('gems', p, i))),
    ribbon('shop.coins', 'gold coinsat'), h('div', 'deals', ...PACKS.coins.map((p, i) => pack('coins', p, i))));
}
async function purchase(kind: Money, p: Pack, i: number, refresh: () => void): Promise<void> {
  const out = await buyPack(kind, p);
  if (out === 'done') { feedback.play('coin'); feedback.buzz([30, 40, 60]); toast(t('shop.thanks')); refresh(); return; }
  if (out === 'cancelled') return; if (out === 'failed') { feedback.play('deny'); toast(t('shop.payFailed')); return; }
  // No payment service is connected: say so plainly, take nothing and give nothing.
  const m = modal('small packinfo', h('div', 'sheet', button('x', () => m.close(), svg(ICON.close)), h('div', 'chtop', h('i', 'chglow'), kit(`s-${kind === 'gems' ? 'gem' : 'coin'}${i + 1}`, 'ppic')), h('h2', '', `${money(p.amount)} ${t(`shop.${kind}`)}`), h('b', 'pcost', priceText(p)), h('p', 'closed', h('b', '', t('shop.closedTitle')), t('shop.closedText')), button('btn go', () => m.close(), t('shop.closedOk'))));
  m.root.addEventListener('click', (e) => { if (e.target === m.root) m.close(); });
}
