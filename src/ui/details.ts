import { CARDS, RULES, type CardId } from '../data';
import { arenaNumber, arenaOf } from '../data/arenas';
import { t } from '../text';
import { nameOf, numberOf } from './diorama';
import { artUrl, button, cardEl, classTag, coins, feedback, h, ICON, kit, modal, svg, toast } from './dom';
import { demoSection } from './demoStage';
import { playLevelUp } from './levelUp';
import { aimText, cardStats, gains, powerText, statIcon } from './stats';
import { canUpgrade, owns, save, upgrade, upgradeNeeds } from './save';

/** Card details. "deck" adds the add/remove action used by the deck builder. */
export function showDetails(card: CardId, onChange: () => void, deck?: { inDeck: boolean; use: () => void }, /** On sale today: the sheet sells it instead of upgrading it. "take" returns whether it was paid for. */ offer?: { copies: number; price: number; take: () => boolean }): void {
  const from = arenaOf(card);
  const d = CARDS[card], hero = cardEl(card), back = h('i', 'cback0'); back.style.backgroundImage = `url("${artUrl(card)}")`;
  const lv = save.levels[card], need = upgradeNeeds(card), mine = owns(card), plus = mine && !offer ? gains(card) : {};
  const list = (key: 'strong' | 'weak' | 'partners') => h('div', `rel ${key}`, h('h3', '', t(`cards.${key}`)), h('div', 'minis', ...d[key].slice(0, 3).map((c) => { const e = cardEl(c); e.addEventListener('click', () => { feedback.play('tap'); m.close(); showDetails(c, onChange); }); return e; })));
  const demo = demoSection(card);
  // Three pages side by side: the film, the numbers, the friends and foes.
  let seen = lv; const facts = h('div', 'cpage cfacts'), drawFacts = () => facts.replaceChildren(...cardStats(card, seen).slice(0, 8).map((q) => { const bar = h('i'); if (q.bar) bar.style.width = q.bar * 100 + '%'; return h('div', 'cfact', statIcon(q.key), h('span', '', t(d.kind === 'building' && q.key === 'paint' ? 'stats.paintArea' : `stats.${q.key}`)), h('b', '', q.value, seen === lv && plus[q.key] ? h('u', '', plus[q.key]) : null), q.bar ? h('em', '', bar) : null); }),
    h('div', 'cfact wide', svg(ICON.aim, 'sico'), h('span', '', t('targets.title')), h('b', '', aimText(card).name))); drawFacts();
  const pages = [h('div', 'cpage film', demo.root), facts, h('div', 'cpage links', list('strong'), list('weak'), list('partners'), h('p', 'tip', t(`card.${card}.tip`)))];
  const track = h('div', 'ctrack', ...pages), names = ['cards.pageFilm', 'cards.pageStats', 'cards.pageLinks'];
  const go = (i: number) => { feedback.play('tap'); track.scrollTo({ left: i * track.clientWidth, behavior: save.reducedMotion ? 'auto' : 'smooth' }); };
  const dots = names.map((k, i) => { const b = button('cdot', () => go(i), h('i')); b.setAttribute('aria-label', t(k)); return b; }), word = h('b', 'cword', t(names[0]));
  const next = button('cnext', () => go((at + 1) % pages.length), h('i')); next.setAttribute('aria-label', t('cards.pageNext')); let at = 0;
  const label = () => (word.textContent = at === 1 && seen !== lv ? t('cards.levelAt', { n: seen }) : t(names[at]));
  const mark = () => { const i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth)); if (i !== at) { at = i; label(); } dots.forEach((b, k) => b.classList.toggle('on', k === at)); next.classList.toggle('back', at === pages.length - 1); }; track.addEventListener('scroll', mark, { passive: true });
  // Every level: the ones already unlocked open their numbers, the others say what is missing.
  const power = h('p', 'cpower', powerText(card)), steps = Array.from({ length: RULES.levels.max }, (_, i) => i + 1).map((n) => {
    const open = n <= lv, b = button(`lv${open ? '' : ' shut'}${n === lv ? ' now' : ''}${n === lv ? ' on' : ''}`, () => {
      if (!open) { feedback.play('deny'); b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); toast(t(n === lv + 1 ? 'cards.levelNeeds' : 'cards.levelFirst', { n: n === lv + 1 ? n : n - 1 })); return; }
      seen = n; steps.forEach((q, i) => q.classList.toggle('on', i + 1 === n)); drawFacts(); power.textContent = powerText(card, n); if (at === 1) feedback.play('tap'); label(); if (at !== 1) go(1);
    }, open ? String(n) : svg(ICON.lock)); b.dataset.level = String(n); b.setAttribute('aria-label', t(open ? 'cards.levelOpen' : 'cards.levelShut', { n })); return b;
  });
  // What an upgrade gives is written on the way to the button, before anything is paid.
  const gain = Object.entries(plus).slice(0, 3).map(([k, v]) => h('span', '', statIcon(k), h('b', '', v), h('small', '', t(`stats.${k}`))));
  const have = h('i'); have.style.width = need ? Math.min(100, (save.copies[card] / need.copies) * 100) + '%' : '100%';
  const up = !mine ? h('span', 'maxed', save.arenas.includes(from.id) ? t('cards.lockedBtn') : t('arena.reach', { n: arenaNumber(from), name: nameOf(from) })) : need ? button('btn gold up', () => { const before = cardStats(card); if (upgrade(card)) { m.close(); onChange(); playLevelUp(card, need.copies, before, () => showDetails(card, onChange, deck)); } else { feedback.play('deny'); toast(t(save.copies[card] < need.copies ? 'cards.needCopies' : 'shop.poor', { n: need.copies - save.copies[card] })); } }, h('span', '', t('cards.upgrade')), coins(need.coins)) : h('span', 'maxed', t('cards.max'));
  if (mine && need && !canUpgrade(card)) up.classList.add('off');
  const use = deck && !deck.inDeck ? button('btn go', () => { m.close(); deck.use(); }, t('cards.use')) : null;
  const foot = offer ? h('div', 'cfoot2 sale', h('div', 'have', h('b', '', t('shop.copies', { n: offer.copies })), h('small', '', t(mine ? 'shop.youHave' : 'shop.newCard', { n: save.copies[card] }))), button('btn gold', () => { if (offer.take()) m.close(); }, h('span', '', t('shop.buy')), coins(offer.price)))
    : h('div', 'cfoot2', gain.length ? h('div', 'gain', h('em', '', t('cards.nextLevel', { n: lv + 1 })), ...gain) : null, h('div', 'cbtns', use, up));
  const m = modal('cinfo', h('div', `csheet r-${d.rarity}${mine ? '' : ' notyet'}`,
    h('div', 'chero', back, h('i', 'cglow'), hero),
    h('div', 'cpanel', button('x', () => m.close(), svg(ICON.close)), h('div', 'cost', kit('drop-big', 'dropico'), h('b', '', String(d.cost))),
      h('h2', '', t(`card.${card}.name`)), h('p', 'ckind', h('span', 'rar', t(`rarity.${d.rarity}`)), classTag(d.cls), h('span', 'cfrom', numberOf(from))),
      mine ? h('div', 'clevel', h('div', 'lvs', ...steps), h('div', 'cbar', have, h('span', '', need ? `${save.copies[card]}/${need.copies}` : t('cards.max')))) : null,
      power,
      h('div', 'cview', track, next, h('div', 'cdots', ...dots, word)),
      foot)));
  mark(); demo.start(m.root);
  m.root.addEventListener('click', (e) => { if (e.target === m.root || (e.target as HTMLElement).classList.contains('csheet')) m.close(); });
}
