import shop from '../data/shop.json';
import { CARDS, type CardId } from '../data';
import { restAnim } from '../render3/anim';
import type { CardStats } from '../sim/types';
import { t } from '../text';
import type { BattleEnd } from './battleScreen';
import { openChest } from './chest';
import { awardWin, claimPrize, type ChestTier, type Loot } from './rewards';
import { FANFARE_LENGTH } from '../audio/fanfare';
import { chestPicture } from './chestArt';
import { photoPodium } from '../render3/portrait';
import { PODIUM_RATIO } from '../render3/podium';
import { drawTug } from './tugbar';
import { backdrop } from './vista';
import { button, cardEl, coins, gems, feedback, frames, h, ICON, kit, liveCanvas, modal, palettes, portrait, STAT_ICON, svg } from './dom';
import { persist, save } from './save';

/** Territory graph: one line around the 50% mark. Above it you lead, below it the bot leads. Drag a finger over it for exact values. */
function graph(history: number[], foeName: string): HTMLElement {
  const W = 320, H = 116, L = 30, R = 8, T = 8, B = 18, [you, foe] = palettes();
  const n = history.length - 1 || 1, X = (i: number) => L + ((W - L - R) * i) / n, Y = (v: number) => T + (H - T - B) * (1 - v);
  const pts = history.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' '), area = `M${X(0)},${Y(0.5)} L${pts.split(' ').join(' L')} L${X(n)},${Y(0.5)}Z`;
  const box = h('div', 'graph'), time = (i: number) => { const s = Math.min(180, i); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const ticks = [0, 0.5, 1].map((k) => { const i = Math.round(n * k); return `<text x="${X(i)}" y="${H - 4}" text-anchor="${k === 0 ? 'start' : k === 1 ? 'end' : 'middle'}">${time(i)}</text>`; }).join('');
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${t('result.graph')}"><defs><clipPath id="up"><rect x="0" y="0" width="${W}" height="${Y(0.5)}"/></clipPath><clipPath id="dn"><rect x="0" y="${Y(0.5)}" width="${W}" height="${H}"/></clipPath></defs>
    ${[1, 0.5, 0].map((v) => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="${v === 0.5 ? 'mid' : 'grid'}"/><text x="${L - 5}" y="${Y(v) + 3.5}" text-anchor="end">${v * 100}%</text>`).join('')}
    <path d="${area}" fill="${you.base}" opacity=".45" clip-path="url(#up)"/><path d="${area}" fill="${foe.base}" opacity=".45" clip-path="url(#dn)"/>
    <polyline points="${pts}" class="ln"/><text x="${W - R - 3}" y="${T + 9}" text-anchor="end" class="who">${t('result.you')}</text><text x="${W - R - 3}" y="${H - B - 4}" text-anchor="end" class="who">${foeName.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)}</text>${ticks}
    <g class="cur" visibility="hidden"><line y1="${T}" y2="${H - B}"/><circle r="4.5"/></g></svg>`;
  const tip = h('div', 'gtip'); box.append(tip); const cur = box.querySelector('.cur')!, line = cur.querySelector('line')!, dot = cur.querySelector('circle')!;
  const show = (e: PointerEvent) => { const r = box.getBoundingClientRect(), i = Math.max(0, Math.min(n, Math.round((((e.clientX - r.left) / r.width) * W - L) / (W - L - R) * n))), v = history[i]; cur.setAttribute('visibility', 'visible'); line.setAttribute('x1', String(X(i))); line.setAttribute('x2', String(X(i))); dot.setAttribute('cx', String(X(i))); dot.setAttribute('cy', String(Y(v))); tip.textContent = `${time(i)}  ${Math.round(v * 100)}%`; tip.style.left = Math.max(14, Math.min(86, (X(i) / W) * 100)) + '%'; tip.classList.add('on'); };
  const hide = () => { cur.setAttribute('visibility', 'hidden'); tip.classList.remove('on'); };
  box.addEventListener('pointermove', show); box.addEventListener('pointerdown', show); box.addEventListener('pointerleave', hide); return box;
}

/** The light around each chest, and how strong it is. */
const GLOW: Record<ChestTier, { c: string[]; rays: number }> = {
  common: { c: ['#ffe2ae', '#d79a5c', '#ffffff'], rays: 0.2 }, rare: { c: ['#8fd0ff', '#3f8fe8', '#ffffff'], rays: 0.45 },
  epic: { c: ['#d9a3ff', '#9a3df0', '#ff9df2'], rays: 0.7 }, legendary: { c: ['#ffe27a', '#ffb92b', '#ffffff'], rays: 1 },
};
type Stage = 'cheer' | 'ready' | 'open' | 'done';

/**
 * The end of a battle. A winged crown falls into the light, the word lands letter by letter, your champion rises with a cup for
 * every tower you took, the score is read out, and the rewards line up underneath. A tap jumps to the end of the show.
 * The chest and its contents were decided and saved before the first frame; everything here only shows them.
 */
export function showResults(end: BattleEnd, again: () => void, home: () => void): void {
  const { match, result, difficulty } = end, w = result.winner, voided = end.online?.reason === 'void', fresh = !settled.has(end.id); settled.add(end.id);
  const R = shop.rewards, earn = voided ? 0 : Math.round((w === 0 ? R.win + (result.takeover ? R.takeoverBonus : 0) : w === null ? R.draw : R.loss) * R.difficulty[difficulty]);
  if (fresh) { save.coins += earn; if (w === 0) save.wins++; else if (w === 1) save.losses++; else if (!voided) save.draws++; persist(); }
  const prize = w === 0 && !voided ? awardWin(end.id) : null;

  const you = end.online?.me ?? t('result.you'), foe = end.online?.foe ?? t(`hud.bot`, { level: t(`battle.difficulty.${difficulty}`) }), delta = end.online ? end.online.delta : end.trophies ?? 0, rated = (end.online?.kind === 'global' && !voided) || end.trophies !== undefined;
  const score = (s: CardStats) => s.tiles * 12 + s.damage, ranking = (side: 0 | 1) => (Object.entries(match.players[side].stats) as [CardId, CardStats][]).filter(([c]) => !CARDS[c].tower).sort((a, b) => score(b[1]) - score(a[1])), stats = ranking(0);
  const kind = w === 0 ? 'win' : w === 1 ? 'lose' : 'draw', sub = voided ? 'voided' : end.online?.reason === 'surrender' || end.online?.reason === 'left' ? (w === 0 ? 'foeLeft' : 'youLeft') : w === null ? 'even' : result.takeover ? (w === 0 ? 'takeover' : 'lostTakeover') : result.towers[0] === result.towers[1] ? (w === 0 ? 'groundWin' : 'groundLoss') : w === 0 ? 'byTime' : 'lostTime';
  const pal = palettes(), ground = Math.round(result.share * 100), calm = save.reducedMotion, sent = stats.reduce((a, [c, s]) => a + (CARDS[c].kind === 'spell' ? 0 : s.played * Math.max(1, CARDS[c].count)), 0), sec = Math.round(match.time);

  // ---- the first screen
  const word = t(voided ? 'result.off' : `result.${kind}`), head = h('h1', '', ...['ink', 'deep', 'rim', 'face', 'gleam'].map((cls) => h('span', `rl ${cls}`, ...[...word].map((c, i) => { const e = h('i', '', c), at = i - (word.length - 1) / 2; e.style.setProperty('--i', String(i)); e.style.setProperty('--a', `${at * 2.2}deg`); e.style.setProperty('--y', `${(at * at * 0.014).toFixed(3)}em`); return e; }))));
  head.setAttribute('aria-label', word); for (const e of head.children) e.setAttribute('aria-hidden', 'true');
  const title = h('div', 'rword', h('i', 'rlight'), h('i', 'rlight two'), kit(`crest-${kind}`, 'rcrest'), head, h('p', '', h('span', '', t(`result.${sub}`))));
  /** Cups are the towers a player brought down. Without towers in the battle there is nothing to count. */
  const won = (side: 0 | 1) => (match.hasTowers ? 2 - result.towers[side === 0 ? 1 : 0] : 0), hero = (side: 0 | 1) => (ranking(side).find(([c]) => CARDS[c].kind === 'unit' && !CARDS[c].flying && CARDS[c].count < 2) ?? [null])[0] ?? (end.online || side === 0 ? save.deck.find((c) => CARDS[c].kind === 'unit' && !CARDS[c].flying && CARDS[c].count < 2) ?? 'bristle' : 'bristle');
  // When everything happens, in seconds.
  const T = { you: 1.05, cups: 1.7, step: 0.45, light: 0, gifts: 0 }; T.light = T.cups + won(0) * T.step + 0.15; T.gifts = T.light + 0.45;
  let skip = calm ? 99 : 0; const t0 = performance.now(), now = () => (performance.now() - t0) / 1000 + skip;
  const cupAt = (i: number) => T.cups + i * T.step + 0.3;
  const pod = (() => {
    const width = Math.min(innerWidth * 0.94, Math.min(innerHeight * (innerHeight < 700 ? 0.265 : 0.31), 290) * PODIUM_RATIO), el = h('div', `pod ${kind}`, h('b', '', you)), cv = h('canvas'), d = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(width * d); cv.height = Math.round((width / PODIUM_RATIO) * d); el.style.width = width + 'px'; el.prepend(cv);
    const g = cv.getContext('2d')!, who = hero(0), n = won(0); let odd = false, seen = false;
    frames(() => {
      if (!cv.isConnected) return !seen; seen = true; if (document.querySelector('.chestopen')) return true; const at = now(); if (at > T.gifts + 2 && (odd = !odd)) return true;
      const a = restAnim(), lit = Math.max(0, Math.min(1, (at - T.light) / 0.35)); a.t = at; a.spawn = calm ? 1 : Math.max(0.01, Math.min(1, (at - T.you - 0.3) / 0.6));
      if (w === 1) a.sad = lit; else if (w === 0 && lit > 0 && !calm) { const c = (at - T.light) % 2.6; if (c < 0.9) a.cheer = 1 - c / 0.9; else if (c > 1.5 && c < 1.92) a.wind = (c - 1.5) / 0.42; else if (c >= 1.92) a.rel = (c - 1.92) / 0.68; }
      photoPodium(g, { pal: pal[0], hero: who, anim: a, t: at, glory: w === 0 ? lit : 0, low: w === 1, cups: [0, 1].map((i) => (i < n ? at - cupAt(i) : null)) }); return true;
    });
    return el;
  })();
  const bar = h('div', 'rtug', liveCanvas(320, 34, (g, cw, ch) => { const d = ch / 34, at = now(), k = Math.min(1, Math.max(0, (at - T.you - 0.5) / 0.8)), v = 0.5 + (result.share - 0.5) * (1 - (1 - k) ** 3); drawTug(g, 5 * d, 4 * d, cw - 10 * d, ch - 11 * d, { share: v, time: at, you: pal[0], foe: pal[1], text: [Math.round(v * 100), 100 - Math.round(v * 100)] }); }));
  /** The score: towers taken by each side, over the ground both of them held. */
  const camp = (side: 0 | 1) => h('div', `rcamp s${side}`, h('b', '', side ? foe : you), match.hasTowers ? h('span', '', ...[0, 1].map((i) => svg(ICON.tower, `tw s${side}${i < result.towers[side] ? '' : ' down'}`))) : null);
  const panel = h('div', `rscore${match.hasTowers ? '' : ' flat'}`, camp(0), match.hasTowers ? h('div', 'rnum', h('b', 's0', String(won(0))), h('i', '', ':'), h('b', 's1', String(won(1)))) : h('i', 'rnum'), camp(1), bar);
  /** A number that runs up once its tile is there. */
  const run = (to: number, sign = '+') => { const b = h('b', '', ''), show = (n: number) => (b.textContent = `${n < 0 ? '-' : sign}${Math.abs(n)}`); show(0); let last = 0, seen = false; frames(() => { if (!b.isConnected) return !seen; seen = true; const k = Math.max(0, Math.min(1, (now() - T.gifts - 0.35) / 0.8)), n = Math.round(to * (1 - (1 - k) ** 3)); if (n !== last) { last = n; show(n); if (!skip) feedback.play('tick'); } return k < 1; }); return b; };
  const gift = (cls: string, name: string, ...kids: (HTMLElement | null)[]) => h('div', `gift ${cls}`, h('div', 'gpic', ...kids), h('small', '', name));
  const mvp = stats.find(([c]) => CARDS[c].kind !== 'spell') ?? stats[0], chest = prize ? gift(`gchest t-${prize.tier}`, t(`shop.tier.${prize.tier}`), h('i', 'gray'), chestPicture(prize.tier, 116, { charge: 0.5 }).el, h('span', 'gtap', t('result.tap'))) : null;
  const gifts = h('div', 'gifts', chest, voided ? null : gift('gcoin', t('result.coinsWon'), kit('coin'), run(earn)), rated ? gift(delta < 0 ? 'grate down' : 'grate', t('result.rating'), kit('cup'), run(delta)) : null, mvp ? gift('gmvp', t('result.mvp'), portrait(mvp[0], 78, 78)) : null); [...gifts.children].forEach((e, i) => (e as HTMLElement).style.setProperty('--i', String(i)));

  // ---- further down: how the battle went
  const maxT = Math.max(1, ...stats.map((s) => s[1].tiles)), maxD = Math.max(1, ...stats.map((s) => s[1].damage));
  const fact = (icon: HTMLElement, value: string, name: string) => h('div', 'fact', icon, h('b', '', value), h('small', '', name));
  const cell = (v: number, max: number) => { const c = h('span', 'cell', h('b', '', String(Math.round(v)))), i = h('i'); i.style.width = (v / max) * 100 + '%'; c.append(i); return c; };
  const rows = stats.map(([c, s]) => h('div', 'trow', h('span', 'tc', portrait(c, 30, 30), t(`card.${c}.name`)), h('span', 'num', String(s.played)), cell(s.tiles, maxT), cell(s.damage, maxD)));
  const more = h('div', 'rbody', liveCanvas(300, 40, (g, cw, ch, time) => { const d = ch / 40; drawTug(g, 5 * d, 4 * d, cw - 10 * d, ch - 11 * d, { share: result.share, time, you: pal[0], foe: pal[1], text: [ground, 100 - ground] }); }),
    h('div', 'facts', fact(svg(STAT_ICON.interval), `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`, t('result.time')), fact(kit('i-swords'), String(sent), t('result.units')), fact(kit('meter'), String(Math.round(match.players[0].energySpent)), t('result.energy'))),
    mvp ? h('section', 'mvp', portrait(mvp[0], 64, 64), h('div', '', h('span', 'tag', t('result.mvp')), h('h3', '', t(`card.${mvp[0]}.name`)), h('p', '', t('result.mvpLine', { tiles: mvp[1].tiles, damage: Math.round(mvp[1].damage) })))) : null,
    h('section', '', h('h2', '', t('result.graph')), graph(match.history, end.online?.foe ?? t('result.bot'))), h('section', 'spent', kit('meter'), h('span', '', t('result.energy')), h('b', '', `${match.players[0].energySpent} : ${match.players[1].energySpent}`)),
    stats.length ? h('section', 'table', h('div', 'trow th', h('span', '', t('result.card')), h('span', 'num', t('result.played')), h('span', '', t('result.tiles')), h('span', '', t('result.damage'))), ...rows) : null);
  const down = button('rmore', () => scroll.scrollTo({ top: scroll.scrollTop > 40 ? 0 : first.offsetHeight - 30, behavior: calm ? 'auto' : 'smooth' }), t('result.details'), kit('i-fwd3'));
  const foot = h('div', 'rfoot'), first = h('div', 'rfirst', title, h('div', 'pods', pod), panel, gifts, down), scroll = h('div', 'rscroll', first, more), sky = h('canvas', 'rsky');
  const m = modal(`results ${kind}`, backdrop(kind), sky, scroll, foot), leave = (then: () => void) => () => { feedback.hush(); m.close(); then(); };
  const finalButtons = () => foot.replaceChildren(button('btn plain', leave(home), svg(ICON.home, 'homeico'), t('result.cont')), button('btn go', leave(again), t(end.online?.kind === 'friend' ? (end.online.known ? 'online.back' : 'tabs.friends') : 'result.again'), kit('n-battle')));

  // ---- the show
  const show = scenery(sky, w, pal[0], pal[0].base); let at: Stage = 'cheer', timers: number[] = [];
  const later = (s: number, fn: () => void) => timers.push(window.setTimeout(() => { if (m.root.isConnected) fn(); }, s * 1000)), go = (s: Stage) => { at = s; m.root.dataset.stage = s; };
  const land = (i: number) => { feedback.play('crown', { size: 1 + i * 0.15 }); feedback.play('thud', { size: 0.5 }); feedback.buzz(30); const b = pod.getBoundingClientRect(); show.sparks(b.left + b.width * (i ? 0.77 : 0.23), b.top + b.height * 0.42, pal[0].light, 18); show.shake(5); pod.animate([{ transform: 'translateY(5px)' }, { transform: 'none' }], 180); };
  const glory = () => { m.root.classList.add('lit'); show.light(); if (w === 0) { feedback.play('boom', { size: 0.5 }); feedback.buzz([40, 50, 90]); show.shake(8); } };
  const finish = () => { if (at !== 'cheer') return; timers.forEach(clearTimeout); timers = []; if (!m.root.classList.contains('lit')) { skip = Math.max(skip, 99); m.root.classList.add('quick'); glory(); } m.root.classList.add('gifted'); go('ready'); if (prize) { const glow = GLOW[prize.tier]; feedback.play(({ common: 'reveal', rare: 'revealRare', epic: 'revealEpic', legendary: 'openLegendary' } as const)[prize.tier]); if (!calm) requestAnimationFrame(() => { const b = chest!.getBoundingClientRect(); show.sparks(b.left + b.width / 2, b.top + b.height * 0.4, glow.c[0], 10 + glow.rays * 40, glow.c); }); foot.replaceChildren(button('btn plain', leave(home), t('result.later')), button('btn go', open, t('result.openChest'))); } else finalButtons(); };
  const open = () => { if (at !== 'ready' || !prize) return; const got = claimPrize(prize.id); go('open'); if (!got) { finalButtons(); return; } openChest(got.tier, got.loot, () => received(got.loot), true); };
  const received = (loot: Loot) => { go('done'); feedback.play('coin'); gifts.classList.add('got'); gifts.replaceChildren(...loot.cards.map((l, i) => { const e = h('div', 'wl', cardEl(l.card), h('b', '', t('shop.copies', { n: l.copies }))); e.style.setProperty('--i', String(i)); return e; }), h('div', 'wl coinsw', coins(`+${loot.coins + earn}`), gems(`+${loot.gems}`))); finalButtons(); };
  chest?.addEventListener('click', open); first.addEventListener('pointerdown', (e) => { if (at === 'cheer' && now() > 0.5 && !(e.target as HTMLElement).closest('button')) finish(); });

  go('cheer'); feedback.play(kind); window.setTimeout(() => { if (m.root.isConnected && !m.root.style.pointerEvents) feedback.scene(w === 0 ? 'glory' : 'dusk'); }, FANFARE_LENGTH[kind] * 1000); feedback.buzz(w === 0 ? [40, 60, 40, 60, 90] : 60); foot.append(button('btn plain', finish, t('shop.skip'), kit('i-fwd2')));
  if (calm) { finish(); return; }
  later(0.16, () => { show.shake(w === 0 ? 12 : 5); if (w === 0) { const b = title.getBoundingClientRect(); show.sparks(b.left + b.width / 2, b.top + b.height * 0.45, '#ffe27a', 44); } else feedback.play('thud', { size: 0.8 }); });
  later(T.you + 0.25, () => { feedback.play('slam', { size: 0.5 }); show.shake(4); });
  for (let i = 0; i < won(0); i++) later(cupAt(i), () => land(i));
  later(T.light, glory); later(T.gifts, finish);
}
/** Battles whose coins and record were already written down. */
const settled = new Set<string>();

interface Bit { x: number; y: number; vx: number; vy: number; g: number; r: number; a: number; va: number; f: number; life: number; max: number; c: string; back: string; k: 'paper' | 'spark' | 'ember' | 'rain' }
/** Confetti, fireworks and gold dust for a win; slow falling ash for a defeat. */
function scenery(cv: HTMLCanvasElement, winner: number | null, pal: { light: string; base: string; dark: string }, mine: string) {
  const calm = save.reducedMotion, bits: Bit[] = []; let W = 0, H = 0, time = 0, shake = 0, on = false, seen = false, next = 0, shots = 0, bolt = 1.1, flash = 0;
  const host = cv.parentElement!, papers: [string, string][] = [['#ffd84d', '#c98a10'], [pal.base, pal.dark], ['#fff6df', '#cbb99a'], [mine, pal.dark]];
  const add = (b: Partial<Bit> & { x: number; y: number; c: string; k: Bit['k'] }) => { if (bits.length < 240) { const life = b.life ?? 1; bits.push({ vx: 0, vy: 0, g: 0, r: 3, a: Math.random() * 6.3, va: Math.random() * 8 - 4, f: Math.random() * 6.3, back: b.c, ...b, life, max: life }); } };
  const paper = (x: number, y: number, o: Partial<Bit>) => { const [c, back] = papers[(Math.random() * papers.length) | 0]; add({ x, y, c, back, k: 'paper', g: 150, r: 4 + Math.random() * 4, life: 4 + Math.random() * 2, ...o }); };
  frames((dt) => {
    if (!cv.isConnected) return !seen; seen = true; if (document.querySelector('.chestopen')) return true; const D = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; if (cv.width !== Math.round(W * D)) cv.width = Math.round(W * D); if (cv.height !== Math.round(H * D)) cv.height = Math.round(H * D);
    const g = cv.getContext('2d')!; time += dt; g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H);
    // The whole picture trembles, not only this layer.
    if (shake > 0.1) { shake *= Math.exp(-dt * 9); host.style.setProperty('--shake', `${((Math.random() - 0.5) * shake).toFixed(1)}px ${((Math.random() - 0.5) * shake).toFixed(1)}px`); if (shake <= 0.1) host.style.removeProperty('--shake'); }
    if (!calm && winner === 0 && on) {
      if (Math.random() < dt * 14) paper(Math.random() * W, -12, { vy: 40, vx: Math.random() * 40 - 20, g: 45 }); if (Math.random() < dt * 9) add({ x: Math.random() * W, y: H * (0.25 + Math.random() * 0.7), vx: Math.random() * 14 - 7, vy: -14 - Math.random() * 22, r: 1 + Math.random() * 1.7, c: '#ffe08a', k: 'ember', life: 2.6 });
      // Fireworks: a thick volley first, then one now and then.
      if ((next -= dt) < 0) { shots++; next = shots < 6 ? 0.42 : 1.6 + Math.random() * 1.6; const x = W * (shots % 2 ? 0.08 + Math.random() * 0.24 : 0.68 + Math.random() * 0.24), y = H * (0.07 + Math.random() * 0.26), c = ['#ffd84d', pal.light, '#ff8ad0', '#8fd8ff'][shots % 4]; for (let i = 0; i < 30; i++) { const q = (i / 30) * 6.283, v = (i % 3 ? 210 : 130) * (0.92 + Math.random() * 0.16); add({ x, y, vx: Math.cos(q) * v, vy: Math.sin(q) * v, g: 90, r: 2.2, c: i % 3 ? c : '#fff6d0', k: 'spark', life: 0.75 + Math.random() * 0.35 }); } }
    }
    if (!calm && winner !== 0 && Math.random() < dt * 9) add({ x: Math.random() * W, y: -6, vx: Math.random() * 18 - 9, vy: 26 + Math.random() * 34, r: 1 + Math.random() * 2, c: winner === 1 ? '#aab6dc' : '#cfe6ff', k: 'ember', life: 9 });
    if (!calm && winner === 1) { for (let i = Math.random() < dt * 75 ? 2 : 0; i > 0; i--) add({ x: Math.random() * (W + 80), y: -20, vx: -90, vy: 720 + Math.random() * 260, r: 0.8 + Math.random() * 0.8, c: '#c9d8ff', k: 'rain', life: 1.5 }); if ((bolt -= dt) < 0) { bolt = 5 + Math.random() * 6; flash = 1; } if (flash > 0) { flash -= dt * 2.6; g.fillStyle = `rgba(196,214,255,${Math.max(0, flash) * (0.2 + 0.12 * Math.sin(flash * 22))})`; g.fillRect(0, 0, W, H); } }
    let n = 0; for (const b of bits) {
      b.life -= dt; if (b.life <= 0 || b.y > H + 20) continue; bits[n++] = b; b.vy += b.g * dt; const drag = Math.exp(-dt * (b.k === 'paper' ? 1.5 : b.k === 'rain' ? 0 : 1.1)); b.vx *= drag; b.vy *= drag; b.x += (b.vx + (b.k === 'paper' ? Math.sin(time * 2.4 + b.f) * 26 : 0)) * dt; b.y += b.vy * dt; b.a += b.va * dt; b.f += dt * 7; g.globalAlpha = Math.min(1, (b.life / b.max) * 3);
      if (b.k === 'paper') { const s = Math.cos(b.f); g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.scale(1, s); g.fillStyle = s > 0 ? b.c : b.back; g.fillRect(-b.r, -b.r * 0.55, b.r * 2, b.r * 1.1); g.restore(); }
      else if (b.k === 'rain') { g.globalAlpha = 0.34; g.strokeStyle = b.c; g.lineWidth = b.r; g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.x - b.vx * 0.032, b.y - b.vy * 0.032); g.stroke(); }
      else if (b.k === 'ember') { g.globalAlpha *= 0.7; g.fillStyle = b.c; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fill(); }
      else { const v = Math.hypot(b.vx, b.vy), l = Math.min(26, v * 0.05) + 2; g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = b.c; g.lineCap = 'round'; g.lineWidth = b.r; g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.x - (b.vx / (v || 1)) * l, b.y - (b.vy / (v || 1)) * l); g.stroke(); g.restore(); }
    } bits.length = n; g.globalAlpha = 1; return true;
  });
  return {
    shake: (v: number) => { if (!calm) shake = Math.max(shake, v); },
    /** Glowing splinters from a point on the screen. */
    sparks: (x: number, y: number, c: string, n: number, more: string[] = ['#fff3c4']) => { const o = cv.getBoundingClientRect(); for (let i = 0; i < (calm ? 0 : n); i++) { const q = Math.random() * 6.3, v = 120 + Math.random() * 330; add({ x: x - o.left, y: y - o.top, vx: Math.cos(q) * v, vy: Math.sin(q) * v * 0.8 - 90, g: 520, r: 1.6 + Math.random() * 2, c: i % 2 ? c : more[i % more.length], k: 'spark', life: 0.35 + Math.random() * 0.45 }); } },
    light: () => { on = true; if (winner !== 0 || calm) return; W = cv.clientWidth; H = cv.clientHeight; for (const s of [0, 1]) for (let i = 0; i < 48; i++) paper(s ? W + 6 : -6, H * 0.72, { vx: (s ? -1 : 1) * (160 + Math.random() * 520), vy: -380 - Math.random() * 640, g: 330 }); },
  };
}
