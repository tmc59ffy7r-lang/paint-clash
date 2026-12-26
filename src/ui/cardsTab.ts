import { CARD_IDS, CARDS, RARITIES, RULES, type CardId, type Rarity, type UnitClass } from '../data';
import { t } from '../text';
import { cardEl, button, classTag, feedback, h, kit } from './dom';
import { showDetails } from './details';
import { canUpgrade, owns, persist, save, upgradeNeeds } from './save';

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
/** The collection is on screen: new cards turn from grey to color now, and only this once. */
export function unveiled(done: () => void): void { if (!save.unveil.length) return; const now = save.unveil.slice(), t0 = performance.now(), wait = () => { if (document.querySelector('.unveil .soon') && performance.now() - t0 < 6000) { setTimeout(wait, 80); return; } feedback.play('revealRare'); setTimeout(() => { save.unveil = save.unveil.filter((c) => !now.includes(c)); persist(); done(); }, 2600); }; wait(); }
export function cardsTab(refresh: () => void): HTMLElement {
  const deck = save.deck, byCost = (a: CardId, b: CardId) => CARDS[a].cost - CARDS[b].cost, isNew = (c: CardId) => Number(save.unveil.includes(c));
  /** Under every card: how close it is to its next level. Green and hopping means it can be upgraded right now. */
  const boxed = (c: CardId, e: HTMLElement) => {
    const need = upgradeNeeds(c), have = save.copies[c], go = canUpgrade(c), bar = h('div', `upbar${!need ? ' max' : go ? ' go' : have >= need.copies ? ' full' : ''}`, h('i'), h('span', '', !need ? t('cards.max') : go ? t('cards.ready') : `${have}/${need.copies}`));
    bar.style.setProperty('--p', need ? Math.min(100, (have / need.copies) * 100) + '%' : '100%'); bar.addEventListener('click', () => e.click()); if (go) { e.classList.add('upready'); e.append(kit('i-up', 'uparrow')); } return h('div', 'cardbox', e, bar);
  };
  const deckEls = deck.map((c, i) => {
    const e = cardEl(c, { level: true }); if (swapping) e.classList.add('jiggle');
    e.addEventListener('click', () => { feedback.unlock(); if (swapping) { deck[i] = swapping; swapping = null; feedback.play('deploy', { size: 3 }); persist(); refresh(); } else { feedback.play('tap'); showDetails(c, refresh, { inDeck: true, use: () => {} }); } });
    return boxed(c, e);
  });
  const foundEl = (c: CardId): HTMLElement => {
    const e = cardEl(c, { level: true }); if (swapping === c) e.classList.add('picked'); if (save.unveil.includes(c)) { e.classList.add('unveil'); e.append(h('i', 'uray')); }
    e.addEventListener('click', () => { feedback.unlock(); feedback.play('tap'); showDetails(c, refresh, { inDeck: false, use: () => { swapping = c; refresh(); document.querySelector('.page.cards')?.scrollTo({ top: 0, behavior: 'smooth' }); } }); });
    return boxed(c, e);
  };
  /** Not found yet: the picture without its color, and where to look for it. Tapping still shows everything about it. */
  const lockedEl = (c: CardId): HTMLElement => { const e = cardEl(c); e.classList.add('locked'); e.append(h('i', 'mist')); e.addEventListener('click', () => { feedback.unlock(); feedback.play('tap'); showDetails(c, refresh); }); return h('div', 'cardbox', e, h('div', `where r-${CARDS[c].rarity}`, h('b', '', t('cards.locked')), h('small', '', t('cards.lockedIn')))); };
  // One shelf per rarity. Every card finds its shelf by its own data, so a new card needs nothing here.
  const shelf = (r: Rarity): HTMLElement => {
    const all = CARD_IDS.filter((c) => CARDS[c].rarity === r), mine = all.filter(owns), show = mine.filter((c) => !deck.includes(c)).sort((a, b) => isNew(b) - isNew(a) || byCost(a, b)), hidden = all.filter((c) => !owns(c)).sort(byCost), bar = h('i'); bar.style.width = `${(mine.length / all.length) * 100}%`;
    return h('section', `shelf sh-${r}`, h('header', 'shead', h('span', 'sgem', ...Array.from({ length: RARITIES.indexOf(r) + 1 }, () => h('i'))), h('h3', '', t(`rarity.${r}`)), h('span', 'scount', h('b', '', `${mine.length}/${all.length}`), h('em', '', bar))),
      show.length || hidden.length ? h('div', 'grid big', ...show.map(foundEl), ...hidden.map(lockedEl)) : h('p', 'sall', t('cards.allInDeck')));
  };
  const jump = h('div', 'sjump', ...RARITIES.map((r) => { const b = button(`sj sh-${r}`, () => document.querySelector(`.page.cards .shelf.sh-${r}`)?.scrollIntoView({ block: 'start', behavior: save.reducedMotion ? 'auto' : 'smooth' }), h('i')); b.append(t(`rarity.${r}`)); return b; }));
  const classes = (['tank', 'melee', 'ranged', 'support', 'building', 'spell'] as UnitClass[]).map((k) => [k, deck.filter((c) => CARDS[c].cls === k).length] as const).filter(([, n]) => n);
  const warn = deckWarnings(deck);
  return h('div', `page cards${swapping ? ' swapping' : ''}`, h('h1', '', t('cards.title')),
    h('section', 'deckbox', h('div', 'deckhead', h('h2', '', kit('i-brush'), t('cards.deck')), h('span', 'avg', kit('drop', 'dropico'), h('b', '', avgCost(deck)), h('small', '', t('cards.avg')))),
      swapping ? h('div', 'swapbar', h('span', '', t('cards.swapHint')), button('btn mini plain', () => { swapping = null; refresh(); }, t('cards.cancel'))) : null,
      h('div', 'grid', ...deckEls),
      h('div', 'roles', ...classes.map(([k, n]) => { const e = classTag(k); e.prepend(h('b', '', String(n))); return e; })),
      h('div', 'warns', ...(warn.length ? warn.map((w) => h('p', 'warn', w)) : [h('p', 'good', t('cards.good'))]))),
    h('h2', 'coll', t('cards.collection'), h('small', '', t('cards.found', { n: save.owned.length, of: CARD_IDS.length }))), jump, ...RARITIES.map(shelf));
}
