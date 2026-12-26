import { CARD_IDS, CARDS, RULES, type CardId, type Difficulty } from '../data';
import { net } from '../net/client';
import { photoStand } from '../render3/portrait';
import { t } from '../text';
import { button, cardPicture, feedback, h, ICON, kit, modal, palettes, svg } from './dom';
import { chestPicture } from './chestArt';
import { canInstall, install } from './install';
import { friendBattle, searchGlobal } from './online';
import { DAILY, dailyReady } from './rewards';
import { persist, save } from './save';

export interface HomeActions { refresh(): void; play(): void; how(): void; settings(): void; /** Opens the shop right at one of its things. */ shelf(cls: string): void; go(tab: 'shop' | 'cards' | 'friends' | 'profile'): void }
const units = (): CardId[] => save.deck.filter((c) => CARDS[c].kind !== 'spell');

/** The hill with the two fighters, always moving. Drawn at up to 30 pictures a second, and only while it can be seen. */
function stand(): HTMLElement {
  const c = h('canvas', 'stand'), g = c.getContext('2d')!, l = units(), you = l[0] ?? 'bristle', foe: CardId = l.includes('needle') && you !== 'needle' ? 'needle' : l[1] ?? 'needle', t0 = performance.now(); c.setAttribute('aria-hidden', 'true');
  let seen = false, last = -99, size = ''; const draw = (now: number) => { const w = c.clientWidth, ht = c.clientHeight; if (w < 2 || ht < 2) return; const d = Math.min(2, devicePixelRatio || 1, 960 / Math.max(w, ht)); if (size !== `${w}x${ht}`) { size = `${w}x${ht}`; c.width = Math.round(w * d); c.height = Math.round(ht * d); } last = now; const [a, b] = palettes(); photoStand(g, you, foe, a, b, save.reducedMotion ? 1.4 : (now - t0) / 1000); };
  const loop = (now: number) => { if (!c.isConnected) { if (seen) return; } else { seen = true; if (now - last > 31 && !c.closest('[data-idle]') && (last < 0 || !save.reducedMotion)) draw(now); } requestAnimationFrame(loop); }; requestAnimationFrame(loop); return c;
}

/** What the big button starts. Opens above the small button next to it, and only when asked for. */
function chooseMode(a: HomeActions, by: HTMLElement): void {
  const bot = save.mode === 'bot', off = !net.possible, close = () => { by.setAttribute('aria-expanded', 'false'); m.close(); };
  const row = (cls: string, on: boolean, icon: HTMLElement, name: string, text: string, go: () => void, more: HTMLElement | null = null) => { const b = button('mrow', go, h('span', 'mico', icon), h('span', 'mtx', h('b', '', name), h('small', '', text)), h('i', 'mdot')); b.setAttribute('aria-pressed', String(on)); return h('div', `mitem ${cls}${on ? ' on' : ''}`, b, more); };
  const pick = (set: () => void) => { set(); persist(); feedback.play('tap'); close(); a.refresh(); };
  const levels = h('div', 'mlevels', ...(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => { const b = button(`mlv ${d}${bot && save.difficulty === d ? ' on' : ''}`, () => pick(() => { save.mode = 'bot'; save.difficulty = d; }), t(`battle.difficulty.${d}`)); b.setAttribute('aria-pressed', String(bot && save.difficulty === d)); return b; }));
  const m = modal('modes', h('div', 'mbox', h('h2', '', t('home.pick')),
    row('random', !bot, svg(ICON.globe), t('home.random'), t(off || net.state === 'off' ? 'modes.offlineBot' : 'modes.global.hint'), () => pick(() => { save.mode = 'global'; net.wake(); })),
    row('friendly', false, svg(ICON.friends), t('home.friendly'), t('modes.friend.hint'), () => { close(); friendBattle(); }),
    row('practice', bot, svg(ICON.bot), t('home.practice'), t(bot ? `battle.difficultyHint.${save.difficulty}` : 'modes.bot.hint'), () => pick(() => { save.mode = 'bot'; }), levels)));
  const box = m.root.firstElementChild as HTMLElement, r = by.getBoundingClientRect(), app = m.root.getBoundingClientRect(); box.style.bottom = `${app.bottom - r.top + 14}px`; box.style.setProperty('--tip', `${app.right - r.left - r.width / 2 - 12}px`); by.setAttribute('aria-expanded', 'true'); feedback.play('pick');
  m.root.addEventListener('click', (e) => { if (e.target === m.root) close(); });
}

/** The home screen. Everything fits on one screen, so it never scrolls: who you are, the battlefield, and the way into a battle. */
export function battleTab(a: HomeActions): HTMLElement {
  const full = save.deck.length === RULES.deck.size, on = net.state === 'on', bot = save.mode === 'bot' || !net.possible, can = full && (bot || on || net.possible), lead = units()[0] ?? 'bristle';
  const start = () => { if (!can) return; feedback.unlock(); if (bot) a.play(); else searchGlobal(); };
  const tile = (cls: string, icon: HTMLElement, label: string, go: () => void) => { const b = button(`tile ${cls}`, go, icon); b.setAttribute('aria-label', label); return b; };
  const side = (cls: string, icon: HTMLElement, label: string, go: () => void, n = 0) => button(`hbtn ${cls}`, go, h('span', 'disc', icon), h('small', '', label), n ? h('i', 'dotn', String(n)) : null);
  const prize = save.prizes[0], owned = save.owned.length, all = CARD_IDS.length, got = h('i'); got.style.width = `${(owned / all) * 100}%`;
  const deck = button('deckbtn', () => a.go('cards'), h('span', 'fan', ...[2, 1, 0].map((i) => { const c = save.deck[i]; return h('span', `mini3 m${i}${c ? ` r-${CARDS[c].rarity}` : ''}`, c ? cardPicture(c) : null); })), h('small', '', t('home.deck')), full ? null : h('i', 'deckn bad', `${save.deck.length}/${RULES.deck.size}`));
  const mode = button(`modebtn${on ? '' : ' nonet'}`, () => chooseMode(a, mode), h('span', 'mring', svg(bot ? ICON.bot : ICON.globe)), h('small', '', t('home.mode'))); mode.setAttribute('aria-label', t('home.pick')); mode.setAttribute('aria-haspopup', 'dialog'); mode.setAttribute('aria-expanded', 'false');
  return h('div', 'page home',
    h('div', 'hhead', button('hcard', () => a.go('profile'), h('span', `medal r-${CARDS[lead].rarity}`, cardPicture(lead)), h('span', 'hname', h('b', '', net.me?.name ?? t('hud.you')), h('span', 'hbar', got, h('em', '', t('home.collection', { n: owned, m: all }))))),
      h('div', 'tiles', tile('', svg(ICON.friends), t('home.addFriend'), () => a.go('friends')), save.learned ? null : tile('howto', kit('i-play'), t('battle.how'), a.how), tile('gear', kit('i-gear'), t('settings.title'), a.settings))),
    h('div', 'hmid', stand(),
      h('div', 'hsides', prize ? side('hchest', chestPicture(prize.tier, 62).el, t('home.chest'), () => a.shelf('wintrack'), save.prizes.length) : null, side(`hchest${dailyReady() ? ' free' : ''}`, chestPicture(DAILY.look, 62).el, t(dailyReady() ? 'home.free' : 'home.daily'), () => a.shelf('freebie'), dailyReady() ? 1 : 0), canInstall() ? side('getapp', kit('i-bucket'), t('home.install'), () => void install()) : null)),
    h('div', 'hrow', deck,
      h('div', `bigplay${can ? '' : ' off'}`, h('i', 'bglow'), button(`btn play${can ? '' : ' off'}`, start, h('i', 'bshine'), h('span', 'btxt', h('b', '', t('modes.battle')), h('small', '', !full ? t('modes.needDeck') : bot ? t('hud.bot', { level: t(`battle.difficulty.${save.difficulty}`) }) : t('home.random'))))),
      mode));
}
