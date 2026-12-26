import { CARDS, CLASSES, type CardId } from '../data';
import { restAnim } from '../render3/anim';
import { t } from '../text';
import { button, cardEl, classTag, CLASS_ICON, coins, drawPortrait, feedback, h, ICON, kit, liveCanvas, modal, palettes, svg } from './dom';
import { demoSection } from './demoStage';
import { playLevelUp } from './levelUp';
import { aimText, cardStats, powerText, statIcon } from './stats';
import { canUpgrade, owns, save, upgrade, upgradeNeeds } from './save';

/** Card details. "deck" adds the add/remove action used by the deck builder. */
export function showDetails(card: CardId, onChange: () => void, deck?: { inDeck: boolean; use: () => void }, /** On sale today: the sheet sells it instead of upgrading it. "take" returns whether it was paid for. */ offer?: { copies: number; price: number; take: () => boolean }): void {
  const d = CARDS[card], pal = palettes()[0];
  const stage = liveCanvas(300, 190, (g, w, ht, time) => {
    const a = restAnim(); a.t = time; const c = time % 6.4, un = w / 300;
    if (time < 0.65) a.spawn = time / 0.65;
    if (d.kind !== 'spell') {
      if (d.kind === 'unit' && c < 2.4) { a.walk = Math.min(1, c * 5, (2.4 - c) * 5); a.step = time * (card === 'droplets' ? 7 : card === 'bigBucket' ? 4 : 8); }
      const u = c > 2.7 ? (c - 2.7) % 1.75 : -1; const wd = card === 'needle' ? 0.8 : 0.45;
      if (u >= 0 && u < wd) a.wind = u / wd; else if (u >= wd && u < wd + 0.65) a.rel = (u - wd) / 0.65;
      if (card === 'bristle' && c > 5.0 && c < 5.5) { a.special = 1 - (c - 5.0) / 0.5; a.wind = 0; a.rel = 1; }
      a.swell = card === 'sponge' ? Math.min(1, c / 5) : card === 'fountain' ? Math.min(1, c / 5) : 0;
    }
    g.fillStyle = pal.floorDeep; g.globalAlpha = 0.22; g.beginPath(); g.ellipse(w / 2, ht * 0.89, 88 * un, 15 * un, 0, 0, 7); g.fill(); g.globalAlpha = 1;
    drawPortrait(g, card, w, ht, a, pal, false, 0.82);
  });
  const list = (key: 'strong' | 'weak' | 'partners') => h('div', `rel ${key}`, h('h3', '', t(key === 'partners' ? 'cards.partners' : `demo.${key}`)), h('div', 'minis', ...d[key].map((c) => { const e = cardEl(c); e.addEventListener('click', () => { feedback.play('tap'); m.close(); showDetails(c, onChange); }); return e; })));
  const demo = demoSection(card);
  const lv = save.levels[card], need = upgradeNeeds(card);
  const statBox = h('div', 'stats', ...cardStats(card).map((q) => { const bar = h('i'); if (q.bar) bar.style.width = q.bar * 100 + '%'; return h('div', q.bar ? 'main' : '', statIcon(q.key), h('span', '', t(d.kind === 'building' && q.key === 'paint' ? 'stats.paintArea' : `stats.${q.key}`)), h('b', '', q.value), q.bar ? h('em', '', bar) : null); }));
  const duel = d.cls === 'tank' || d.cls === 'melee' || d.cls === 'ranged' ? h('p', 'duel', h('span', 'up', t(`classes.${d.cls}.beats`)), h('span', 'down', t(`classes.${d.cls}.loses`))) : null;
  const classBox = h('div', 'classbox', svg(CLASS_ICON[d.cls]), h('div', '', h('h3', '', `${t(`classes.${d.cls}.name`)}: ${t(`classes.${d.cls}.short`)}`), h('p', '', t(`classes.${d.cls}.rule`)), duel));
  classBox.style.setProperty('--cls', CLASSES[d.cls].color);
  const have = h('i'); have.style.width = need ? Math.min(100, (save.copies[card] / need.copies) * 100) + '%' : '100%';
  const have0 = owns(card), up = !have0 ? h('span', 'maxed', t('cards.lockedBtn')) : need ? button('btn gold up', () => { const before = cardStats(card); if (upgrade(card)) { m.close(); onChange(); playLevelUp(card, need.copies, before, () => showDetails(card, onChange, deck)); } else feedback.play('deny'); }, kit('i-up'), t('cards.upgrade'), coins(need.coins)) : h('span', 'maxed', t('cards.max'));
  if (have0 && need && !canUpgrade(card)) up.classList.add('off');
  const m = modal('details', h('div', `sheet r-${d.rarity}${d.cls === 'spell' ? ' spellcard' : ''}`, button('x', () => m.close(), svg(ICON.close)),
    h('div', 'stage', stage,  h('div', 'cost', kit('drop-big', 'dropico'), h('b', '', String(d.cost))), h('strong', 'sname', t(`card.${card}.name`))),
    h('div', 'dbody', h('div', 'dhead', h('h2', '', t(`card.${card}.name`)), h('div', `lvplate${need ? '' : ' max'}`, kit(need ? 'level-blue' : 'level-foe', 'plate'), h('b', 'shieldn', String(lv)), h('span', 'pname', t('cards.levelWord')))), h('p', 'tags', classTag(d.cls), d.cls !== 'building' && d.cls !== 'spell' ? h('span', '', t(`roles.${d.role}`)) : null, h('span', 'rar', t(`rarity.${d.rarity}`)), null),
      h('p', 'desc', t(`card.${card}.desc`)), h('div', 'how', h('h3', '', t('cards.how')), h('p', '', t(`card.${card}.tip`))), statBox, h('div', 'aimbox', svg(ICON.aim), h('div', '', h('h3', '', `${t('targets.title')}: ${aimText(card).name}`), h('p', '', aimText(card).rule))), classBox, h('div', 'power', h('h3', '', t('cards.power')), h('p', '', powerText(card))), list('strong'), list('weak'), list('partners'), demo.root),
    offer ? h('div', 'dfoot sale', h('b', '', t('shop.copies', { n: offer.copies })), h('span', 'have', t(have0 ? 'shop.youHave' : 'shop.newCard', { n: save.copies[card] })), button('btn gold', () => { if (offer.take()) m.close(); }, t('shop.buy'), coins(offer.price))) : h('div', deck && !deck.inDeck ? 'dfoot two' : 'dfoot', have0 && need ? h('div', 'copies', h('div', 'cbar gauge', have), h('span', '', t('cards.copies', { have: save.copies[card], need: need.copies }))) : null, up, deck && !deck.inDeck ? button('btn go', () => { m.close(); deck.use(); }, t('cards.use')) : null)));
  demo.start(m.root);
  m.root.addEventListener('click', (e) => { if (e.target === m.root) m.close(); });
}
