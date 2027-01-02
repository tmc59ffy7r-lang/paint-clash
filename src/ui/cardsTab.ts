import { CARD_IDS, CARDS, RULES, type CardId, type UnitClass } from '../data';
import { arenaNumber, arenaOf } from '../data/arenas';
import { t } from '../text';
import { cardEl, newBadge, button, classTag, feedback, h, ICON, kit, svg } from './dom';
import { showDetails } from './details';
import { shelves, type Shelf } from './collection';
import { canUpgrade, isNews, persist, readNews, save, sawNews, upgradeNeeds } from './save';

export const avgCost = (d: CardId[]) => (d.length ? d.reduce((a, c) => a + CARDS[c].cost, 0) / d.length : 0).toFixed(1);
/** Gentle, never blocking. Returns translated lines. */
export function deckWarnings(deck: CardId[]): string[] {
  const d = deck.map((c) => ({ id: c, ...CARDS[c] })), out: string[] = [];
  if (deck.length < RULES.deck.size) return [t('warnings.short', { n: RULES.deck.size - deck.length })];
  if (!d.some((c) => c.hits === 'both' && (c.range > 1 || c.flying || (c.spell?.damage ?? 0) > 60) && c.targets !== 'units')) out.push(t('warnings.noAir'));
  if (!d.some((c) => c.projectile?.splash || c.power?.type === 'burn' || (c.spell?.type === 'bomb' && c.targets !== 'buildings'))) out.push(t('warnings.noArea'));
  if (d.some((c) => c.cls === 'ranged' && !c.flying) && !d.some((c) => c.cls === 'tank')) out.push(t('warnings.noTank'));
  if (!d.some((c) => c.cls === 'ranged' && !c.flying)) out.push(t('warnings.noRanged'));
  else if (!d.some((c) => c.cls === 'ranged' && c.targets !== 'air' && c.damage / c.interval > 50)) out.push(t('warnings.noTankKiller'));
  if (Number(avgCost(deck)) >= 3.9) out.push(t('warnings.expensive'));
  if (d.filter((c) => c.targets === 'buildings' || c.targets === 'air').length >= 3) out.push(t('warnings.onlyBuildings'));
  if (d.filter((c) => c.kind === 'spell').length >= 3) out.push(t('warnings.manySpells'));
  return out;
}
let swapping: CardId | null = null;
/** Only cards that can be seen may shine. */
const eye = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((list) => list.forEach((s) => {
  s.target.classList.toggle('near', s.isIntersecting); const c = (s.target as HTMLElement).dataset.news as CardId | undefined;
  if (c && s.isIntersecting) setTimeout(() => { if (s.target.isConnected && s.target.classList.contains('near')) noticed.add(c); }, 1500);
}));
/** New cards whose badge was on screen for a good moment during this visit. */
const noticed = new Set<CardId>();
/** The player leaves the collection. Returns whether a badge came off. */
export function leftCards(): boolean { if (!noticed.size) return false; const had = Object.keys(save.news).length; sawNews(noticed); noticed.clear(); return Object.keys(save.news).length !== had; }
/** The collection is on screen: new cards turn from grey to color now, and only this once. */
export function unveiled(done: () => void): void { if (!save.unveil.length) return; const now = save.unveil.slice(), t0 = performance.now(), wait = () => { if (document.querySelector('.unveil .soon') && performance.now() - t0 < 6000) { setTimeout(wait, 80); return; } feedback.play('revealRare'); setTimeout(() => { save.unveil = save.unveil.filter((c) => !now.includes(c)); persist(); done(); }, 2600); }; wait(); }
export function cardsTab(refresh: () => void): HTMLElement {
  const deck = save.deck; eye?.disconnect(); const watched = (e: HTMLElement) => { eye?.observe(e); return e; };
  /** Under every card: how close it is to its next level. Green means it can be upgraded right now. */
  const boxed = (c: CardId, e: HTMLElement) => {
    const need = upgradeNeeds(c), have = save.copies[c], go = canUpgrade(c), bar = h('div', `upbar${!need ? ' max' : go ? ' go' : have >= need.copies ? ' full' : ''}`, h('i'), h('span', '', !need ? t('cards.max') : `${have}/${need.copies}`));
    bar.style.setProperty('--p', need ? Math.min(100, (have / need.copies) * 100) + '%' : '100%'); bar.addEventListener('click', () => e.click()); if (need) bar.prepend(h('u', '')); if (go) { e.classList.add('upready'); bar.setAttribute('aria-label', t('cards.ready')); } return watched(h('div', 'cardbox', e, bar));
  };
  const deckEls = deck.map((c, i) => {
    const e = cardEl(c, { level: true }); if (swapping) e.classList.add('jiggle');
    e.addEventListener('click', () => { feedback.unlock(); if (swapping) { deck[i] = swapping; swapping = null; feedback.play('deploy', { size: 3 }); persist(); refresh(); } else { feedback.play('tap'); showDetails(c, refresh, { inDeck: true, use: () => {} }); } });
    return boxed(c, e);
  });
  const foundEl = (c: CardId): HTMLElement => {
    const e = cardEl(c, { level: true }), used = deck.includes(c); if (used) { e.classList.add('indeck'); e.append(h('i', 'dtag', t('cards.inDeck'))); } if (swapping === c) e.classList.add('picked'); if (save.unveil.includes(c)) { e.classList.add('unveil'); e.append(h('i', 'uray')); }
    const news = isNews(c); if (news) { e.classList.add('isnew'); e.append(newBadge()); }
    e.addEventListener('click', () => { feedback.unlock(); feedback.play('tap'); if (news) { readNews(c); refresh(); } showDetails(c, refresh, { inDeck: used, use: () => { swapping = c; refresh(); document.querySelector('.page.cards')?.scrollTo({ top: 0, behavior: 'smooth' }); } }); });
    const box = boxed(c, e); if (news) box.dataset.news = c; return box;
  };
  /** Not found yet: the picture without its color, and where to look for it. Tapping still shows everything about it. */
  const lockedEl = (c: CardId): HTMLElement => { const e = cardEl(c); e.classList.add('locked'); e.append(h('i', 'mist')); e.addEventListener('click', () => { feedback.unlock(); feedback.play('tap'); showDetails(c, refresh); }); const from = arenaOf(c), later = !save.arenas.includes(from.id); return h('div', 'cardbox', e, h('div', `where${later ? ' later' : ''}`, h('b', '', t('cards.locked')), h('small', '', later ? t('arena.found', { n: arenaNumber(from) }) : t('cards.lockedIn')))); };
  // Two walls of cards that never mix: everything the player has, then everything still missing. The rarities follow each other without a break; the frame of a card says which it is.
  const { mine, missing } = shelves(save.owned, [...save.unveil, ...(Object.keys(save.news) as CardId[])]), all = (list: Shelf[]) => list.flatMap((s) => s.cards), left = CARD_IDS.length - save.owned.length;
  const wall = (cls: 'mine' | 'missing', name: string, side: HTMLElement | null, cards: HTMLElement[]) => h('section', `wall ${cls}`, h('header', 'whead', h('h2', '', name), side), cards.length ? h('div', 'grid big', ...cards) : h('p', 'wall-all', t('cards.complete')));
  const count = h('span', 'wcount', h('b', '', String(save.owned.length)), `/${CARD_IDS.length}`);
  const classes = (['tank', 'melee', 'ranged', 'support', 'building', 'spell'] as UnitClass[]).map((k) => [k, deck.filter((c) => CARDS[c].cls === k).length] as const).filter(([, n]) => n);
  const warn = deckWarnings(deck);
  return h('div', `page cards${swapping ? ' swapping' : ''}`, h('h1', '', t('cards.title')),
    h('section', 'deckbox', h('div', 'deckhead', h('h2', '', kit('i-brush'), t('cards.deck')), h('span', 'avg', kit('drop', 'dropico'), h('b', '', avgCost(deck)), h('small', '', t('cards.avg')))),
      swapping ? h('div', 'swapbar', h('span', '', t('cards.swapHint')), button('btn mini plain', () => { swapping = null; refresh(); }, t('cards.cancel'))) : null,
      h('div', 'grid', ...deckEls),
      h('div', 'roles', ...classes.map(([k, n]) => { const e = classTag(k); e.prepend(h('b', '', String(n))); return e; })),
      h('div', 'warns', ...(warn.length ? warn.map((w) => h('p', 'warn', w)) : [h('p', 'good', t('cards.good'))]))),
    wall('mine', t('cards.mine'), count, all(mine).map(foundEl)),
    wall('missing', t('cards.missing'), left ? h('span', 'wcount', svg(ICON.lock), h('b', '', String(left))) : null, all(missing).map(lockedEl)));
}
