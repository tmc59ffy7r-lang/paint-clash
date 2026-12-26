import { CARD_IDS, CARDS, RULES, type CardId, type Difficulty } from '../data';
import { net } from '../net/client';
import { restAnim } from '../render3/anim';
import { photoStand } from '../render3/portrait';
import { t } from '../text';
import { button, drawPortrait, feedback, h, ICON, kit, liveCanvas, modal, palettes, portrait, svg } from './dom';
import { chestPicture } from './chestArt';
import { canInstall, install } from './install';
import { friendBattle, searchGlobal } from './online';
import { DAILY, dailyReady } from './rewards';
import { persist, save } from './save';

export interface HomeActions { refresh(): void; play(): void; how(): void; settings(): void; /** Opens the shop right at one of its things. */ shelf(cls: string): void; go(tab: 'shop' | 'cards' | 'friends' | 'profile'): void }
const units = (): CardId[] => save.deck.filter((c) => CARDS[c].kind !== 'spell');

/** The battlefield in small, always moving. Drawn at up to 30 pictures a second, and only while it can be seen. */
function stand(): HTMLElement {
  const c = h('canvas', 'stand'), px = Math.min(880, Math.round(Math.min(430, innerWidth) * 0.8 * Math.min(2, devicePixelRatio || 1))), g = c.getContext('2d')!, l = units(), you = l[0] ?? 'bristle', foe: CardId = l.includes('needle') && you !== 'needle' ? 'needle' : l[1] ?? 'needle', t0 = performance.now(); c.width = c.height = px; c.setAttribute('aria-hidden', 'true');
  let seen = false, last = -99; const draw = (now: number) => { last = now; const [a, b] = palettes(); photoStand(g, you, foe, a, b, save.reducedMotion ? 1.4 : (now - t0) / 1000); };
  const loop = (now: number) => { if (!c.isConnected) { if (seen) return; } else { seen = true; if (now - last > 31 && !c.closest('[data-idle]') && (last < 0 || !save.reducedMotion)) draw(now); } requestAnimationFrame(loop); }; requestAnimationFrame(loop); return c;
}

/** Which battle the big button starts. */
function chooseMode(a: HomeActions): void {
  const row = (on: boolean, icon: HTMLElement, name: string, text: string, set: () => void) => { const b = button(`pick${on ? ' on' : ''}`, () => { set(); persist(); feedback.play('tap'); m.close(); a.refresh(); }, icon, h('div', '', h('b', '', name), h('small', '', text))); b.setAttribute('aria-pressed', String(on)); return b; };
  const m = modal('small modepick', h('div', 'sheet', button('x', () => m.close(), svg(ICON.close)), h('h2', '', t('home.pick')),
    row(save.mode !== 'bot', svg(ICON.globe), t('modes.global.name'), t('modes.global.hint'), () => { save.mode = 'global'; net.wake(); }),
    ...(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => row(save.mode === 'bot' && save.difficulty === d, kit(({ easy: 'i-brush', normal: 'i-roller', hard: 'i-spray' } as const)[d]), t('hud.bot', { level: t(`battle.difficulty.${d}`) }), t(`battle.difficultyHint.${d}`), () => { save.mode = 'bot'; save.difficulty = d; }))));
  m.root.addEventListener('click', (e) => { if (e.target === m.root) m.close(); });
}

/** The home screen. Everything fits on one screen, so it never scrolls: who you are, the battlefield, and the way into a battle. */
export function battleTab(a: HomeActions): HTMLElement {
  const full = save.deck.length === RULES.deck.size, on = net.state === 'on', bot = save.mode === 'bot' || !net.possible, can = full && (bot || on || net.possible), lead = units()[0] ?? 'bristle';
  const start = () => { if (!can) return; feedback.unlock(); if (bot) a.play(); else searchGlobal(); };
  const hero = liveCanvas(118, 118, (g, w, ht, time) => { const q = restAnim(); q.t = time; const c = time % 5; if (c < 0.5) q.wind = c / 0.5; else if (c < 1.15) q.rel = (c - 0.5) / 0.65; drawPortrait(g, lead, w, ht, q, palettes()[0], false, 0.88); });
  const tile = (cls: string, icon: HTMLElement, label: string, go: () => void) => { const b = button(`tile ${cls}`, go, icon); b.setAttribute('aria-label', label); return b; };
  const side = (cls: string, icon: HTMLElement, label: string, go: () => void, n = 0) => button(`hbtn ${cls}`, go, h('span', 'disc', icon), h('small', '', label), n ? h('i', 'dotn', String(n)) : null);
  const prize = save.prizes[0], owned = save.owned.length, all = CARD_IDS.length;
  const deck = button('deckbtn', () => a.go('cards'), h('span', 'fan', ...[2, 1, 0].map((i) => { const c = save.deck[i]; const e = h('span', `mini3 m${i}`, c && i === 0 ? portrait(c, 44, 44) : null); return e; })), h('small', '', t('home.deck')), h('i', `deckn${full ? '' : ' bad'}`, String(save.deck.length)));
  const name = net.me?.name ?? t('hud.you');
  return h('div', 'page home',
    h('div', 'hhead', button('hbanner', () => a.go('profile'), h('span', 'flag'), hero, h('span', 'bname', h('b', '', name))),
      h('div', 'tiles', tile('', svg(ICON.friends), t('home.addFriend'), () => a.go('friends')), tile('howto', kit('i-play'), t('battle.how'), a.how), tile('gear', kit('i-gear'), t('settings.title'), a.settings))),
    h('div', 'hmid', h('div', 'glow'), stand(),
      h('div', 'coll0', h('span', '', t('home.collection', { n: owned, m: all })), h('i', '', (() => { const f = h('b'); f.style.width = `${(owned / all) * 100}%`; return f; })())),
      h('div', 'hsides', prize ? side('hchest', chestPicture(prize.tier, 62).el, t('home.chest'), () => a.shelf('wintrack'), save.prizes.length) : null, side(`hchest${dailyReady() ? ' free' : ''}`, chestPicture(DAILY.look, 62).el, t(dailyReady() ? 'home.free' : 'home.daily'), () => a.shelf('freebie'), dailyReady() ? 1 : 0), canInstall() ? side('getapp', kit('i-bucket'), t('home.install'), () => void install()) : null)),
    button(`hmode${!bot && !on ? ' nonet' : ''}`, () => chooseMode(a), h('span', 'hmh', svg(bot ? ICON.bot : ICON.globe), h('b', '', t(bot ? 'modes.bot.name' : 'modes.global.name')), h('em', '', t('home.change'))), h('span', 'hmt', !full ? t('modes.needDeck') : bot ? t(`battle.difficultyHint.${save.difficulty}`) : on ? t('modes.global.hint') : t(net.state === 'connecting' ? 'modes.connecting' : 'modes.offlineBot'))),
    h('div', 'hrow', deck,
      h('div', `bigplay${can ? '' : ' off'}`, h('i', 'bglow'), button(`btn play${can ? '' : ' off'}`, start, h('i', 'bshine'), h('span', 'btxt', h('b', '', t('modes.battle')), h('small', '', bot ? t('hud.bot', { level: t(`battle.difficulty.${save.difficulty}`) }) : t('modes.global.go'))))),
      button('friendbtn', () => friendBattle(), svg(ICON.friends), h('small', '', t('home.friend')))));
}
