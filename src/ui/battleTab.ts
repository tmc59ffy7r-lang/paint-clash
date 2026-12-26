import { CARDS, CONFIG, RULES, type CardId, type Difficulty } from '../data';
import { INK, type Palette } from '../render/pen';
import { restAnim } from '../render3/anim';
import { t } from '../text';
import { button, drawPortrait, h, ICON, kit, liveCanvas, palettes, svg, feedback } from './dom';
import { net } from '../net/client';
import { canInstall, install } from './install';
import { friendBattle, searchGlobal } from './online';
import { persist, save, type Save } from './save';

/** Two-color painted wordmark, drawn from the configurable game name. */
function logo(): HTMLElement {
  const words = CONFIG.gameName.split(' '), [a, b] = palettes(), w = h('h1', 'logo'); w.setAttribute('aria-label', CONFIG.gameName);
  words.forEach((word, i) => { const s = h('span', `w${i % 2}`); s.style.setProperty('--c', (i % 2 ? b : a).base); s.style.setProperty('--d', (i % 2 ? b : a).deep); [...word].forEach((ch, k) => { const l = h('i', '', ch); l.style.setProperty('--r', `${((k * 37 + i * 11) % 9) - 4}deg`); l.style.setProperty('--y', `${((k * 23) % 5) - 2}px`); s.append(l); }); w.append(s); });
  return w;
}
function heroes(): HTMLElement {
  const W = Math.min(430, innerWidth), H = Math.max(96, Math.min(300, innerHeight * (innerHeight < 700 ? 0.22 : 0.32))), units = save.deck.filter((c) => CARDS[c].kind !== 'spell'), l = units[0] ?? 'bristle', foe: CardId = units.includes('needle') ? 'needle' : units[1] ?? 'needle';
  const blob = (g: CanvasRenderingContext2D, x: number, y: number, r: number, p: Palette, time: number) => { g.beginPath(); for (let i = 0; i <= 90; i++) { const q = (i / 90) * Math.PI * 2, k = r * (1 + 0.1 * Math.sin(q * 5 + time * 0.8) + 0.07 * Math.sin(q * 3 - time)); const px = x + Math.cos(q) * k * 1.25, py = y + Math.sin(q) * k * 0.62; if (i) g.lineTo(px, py); else g.moveTo(px, py); } g.closePath(); g.lineWidth = r * 0.07; g.strokeStyle = INK; g.stroke(); g.fillStyle = p.floor; g.fill(); g.save(); g.clip(); g.fillStyle = p.floorDeep; g.globalAlpha = 0.45; g.beginPath(); g.ellipse(x, y + r * 0.7, r * 1.4, r * 0.45, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.globalAlpha = 0.5; g.beginPath(); g.ellipse(x - r * 0.55, y - r * 0.38, r * 0.3, r * 0.06, -0.25, 0, 7); g.fill(); g.restore(); };
  return liveCanvas(W, H, (g, w, ht, time) => {
    const [p0, p1] = palettes(), r = ht * 0.42; blob(g, w * 0.71, ht * 0.66, r, p1, time + 3); blob(g, w * 0.29, ht * 0.68, r, p0, time);
    const act = (off: number, dur: number) => { const a = restAnim(); a.t = time + off; const c = (time + off) % 4.4; if (c < dur) a.wind = c / dur; else if (c < dur + 0.65) a.rel = (c - dur) / 0.65; return a; };
    const S = ht * 1.08, at = (card: CardId, x: number, y: number, a: ReturnType<typeof act>, pal: Palette, flip: boolean) => { const c = scratch(S), q = c.getContext('2d')!; q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, c.width, c.height); drawPortrait(q, card, c.width, c.height, a, pal, flip, 0.68); g.drawImage(c, x - c.width / 2, y - c.height * 0.9); };
    at(foe, w * 0.71, ht * 0.8, act(1.7, foe === 'needle' ? 0.8 : 0.45), p1, true); at(l, w * 0.29, ht * 0.8, act(0, 0.45), p0, false);
  });
}
let sc: HTMLCanvasElement | null = null;
const scratch = (s: number) => { const n = Math.ceil(s); if (!sc || sc.width !== n) { sc = document.createElement('canvas'); sc.width = sc.height = n; } return sc; };

export function battleTab(refresh: () => void, play: () => void, how: () => void): HTMLElement {
  const seg = h('div', 'seg', ...(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => button(save.difficulty === d ? 'on' : '', () => { save.difficulty = d; persist(); refresh(); }, kit(({ easy: 'i-brush', normal: 'i-roller', hard: 'i-spray' } as const)[d]), t(`battle.difficulty.${d}`))));
  const ready = save.deck.length === RULES.deck.size;
  // Three ways to play. The big button starts the chosen one.
  const online = net.state === 'on', mode: Save['mode'] = net.possible ? save.mode : 'bot', icon = { global: ICON.globe, friend: ICON.friends, bot: ICON.bot };
  const modes = h('div', 'modes', ...(['global', 'friend', 'bot'] as const).map((k) => { const b = button(`mode${mode === k ? ' on' : ''}${k !== 'bot' && !online ? ' nonet' : ''}`, () => { save.mode = k; persist(); feedback.play('tap'); if (k !== 'bot') net.wake(); refresh(); }, svg(icon[k]), h('b', '', t(`modes.${k}.name`))); b.setAttribute('aria-pressed', String(mode === k)); return b; }));
  const info = mode === 'bot' ? h('div', 'minfo', seg, h('p', 'hint', t(`battle.difficultyHint.${save.difficulty}`))) : h('div', 'minfo', h('p', 'mline', online ? t(`modes.${mode}.hint`) : t(net.possible && net.state === 'connecting' ? 'modes.connecting' : 'modes.offline')), h('p', 'hint', online && net.me ? (mode === 'global' ? t('modes.rating', { n: net.me.rating }) : t('online.level')) : t('friends.offlineText')));
  const can = ready && (mode === 'bot' || online || (mode === 'global' && net.possible)), start = () => { if (!can) return; feedback.unlock(); if (mode === 'global') searchGlobal(); else if (mode === 'friend') friendBattle(); else play(); };
  return h('div', 'page home', logo(), h('div', 'heroes', kit('splat-you', 'hs a'), kit('splat-foe', 'hs b'), heroes(), kit('vs', 'hvs')),
    // The one thing to do here: right under the two fighters, bigger and brighter than anything else.
    h('div', `bigplay${can ? '' : ' off'}`, h('i', 'bglow'), button(`btn play${can ? '' : ' off'}`, start, h('i', 'bshine'), kit('i-swords', 'bico'), h('span', 'btxt', h('b', '', t('modes.battle')), h('small', '', mode === 'bot' ? t('hud.bot', { level: t(`battle.difficulty.${save.difficulty}`) }) : t(`modes.${mode}.go`))), kit('i-swords', 'bico r'))),
    h('div', 'versus', h('p', 'opp', t('modes.title'), button('howto', how, kit('i-play'), t('battle.how'))), modes, info), canInstall() ? button('btn mini plain getapp', () => void install(), kit('i-bucket'), t('install.button')) : null);
}
