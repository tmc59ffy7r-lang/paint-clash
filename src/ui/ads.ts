import { CARD_IDS, CARDS } from '../data';
import shop from '../data/shop.json';
import { t } from '../text';
import { demoSection } from './demoStage';
import { button, classTag, feedback, frames, h, ICON, modal, svg } from './dom';
import { owns } from './save';

/** Shows one ad and tells whether it was watched to the end. An ad network can be connected here without touching the shop. */
export interface AdProvider { show(gift: HTMLElement): Promise<boolean> }

/** The game's own ad: a card the player has not found yet, in a real fight. It says clearly whose ad it is. */
const house: AdProvider = {
  show: (gift) => new Promise((done) => {
    const pool = CARD_IDS.filter((c) => !owns(c) && CARDS[c].kind !== 'spell'), all = pool.length ? pool : CARD_IDS, card = all[Math.floor(Math.random() * all.length)], demo = demoSection(card), sec = shop.ads.seconds;
    const bar = h('i'), word = h('b', '', ''), take = button('btn go', () => end(true), t('shop.ad.claim')), foot = h('div', 'adfoot', gift, h('div', 'adbar', bar, word), take); take.hidden = true;
    let left = sec, over = false; const end = (seen: boolean) => { if (over) return; over = true; m.close(); done(seen); };
    const m = modal(`adview r-${CARDS[card].rarity}`, h('div', 'adhead', h('span', '', t('shop.ad.label')), button('x', () => end(left <= 0), svg(ICON.close))), h('div', 'adcard', h('h2', '', t('shop.ad.meet', { name: t(`card.${card}.name`) })), h('p', 'ckind', h('span', 'rar', t(`rarity.${CARDS[card].rarity}`)), classTag(CARDS[card].cls)), demo.root), foot);
    demo.start(m.root);
    frames((dt) => {
      if (over || !m.root.isConnected) return false; if (document.hidden) return true;
      left -= dt; bar.style.transform = `scaleX(${Math.min(1, 1 - left / sec)})`; const text = t('shop.ad.wait', { n: Math.max(1, Math.ceil(left)) }); if (word.textContent !== text) word.textContent = text;
      if (left > 0) return true; take.hidden = false; foot.classList.add('ready'); word.textContent = t('shop.ad.ready'); feedback.play('ready'); return false;
    });
  }),
};
let provider: AdProvider = house;
export const connectAds = (p: AdProvider): void => { provider = p; };
export const watchAd = (gift: HTMLElement): Promise<boolean> => provider.show(gift).catch(() => false);
