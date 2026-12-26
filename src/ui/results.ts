import shop from '../data/shop.json';
import { CARDS, type CardId } from '../data';
import { restAnim } from '../render3/anim';
import type { CardStats } from '../sim/types';
import { t } from '../text';
import type { BattleEnd } from './battleScreen';
import { openChest } from './chest';
import { awardWin, claimPrize, type ChestTier, type Loot } from './rewards';
import { chestPicture } from './chestArt';
import { photoPodium } from '../render3/portrait';
import { PODIUM_RATIO } from '../render3/podium';
import { drawTug } from './tugbar';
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
 * The end of a battle, shown over the arena itself. The word slams in, both players' stands slide up, the cups land one by one,
 * light falls on the winner, and the rewards line up underneath. A tap jumps to the end of the show.
 * The chest and its contents were decided and saved before the first frame; everything here only shows them.
 */
export function showResults(end: BattleEnd, again: () => void, home: () => void): void {
  const { match, result, difficulty } = end, w = result.winner, voided = end.online?.reason === 'void', fresh = !settled.has(end.id); settled.add(end.id);
  const R = shop.rewards, earn = voided ? 0 : Math.round((w === 0 ? R.win + (result.takeover ? R.takeoverBonus : 0) : w === null ? R.draw : R.loss) * R.difficulty[difficulty]);
  if (fresh) { save.coins += earn; if (w === 0) save.wins++; else if (w === 1) save.losses++; else if (!voided) save.draws++; persist(); }
  const prize = w === 0 && !voided ? awardWin(end.id) : null;

  const you = end.online?.me ?? t('result.you'), foe = end.online?.foe ?? t(`hud.bot`, { level: t(`battle.difficulty.${difficulty}`) }), rated = end.online?.kind === 'global' && !voided;
  const score = (s: CardStats) => s.tiles * 12 + s.damage, ranking = (side: 0 | 1) => (Object.entries(match.players[side].stats) as [CardId, CardStats][]).filter(([c]) => !CARDS[c].tower).sort((a, b) => score(b[1]) - score(a[1])), stats = ranking(0);
  const kind = w === 0 ? 'win' : w === 1 ? 'lose' : 'draw', sub = voided ? 'voided' : end.online?.reason === 'surrender' || end.online?.reason === 'left' ? (w === 0 ? 'foeLeft' : 'youLeft') : w === null ? 'even' : result.takeover ? (w === 0 ? 'takeover' : 'lostTakeover') : result.towers[0] === result.towers[1] ? (w === 0 ? 'groundWin' : 'groundLoss') : w === 0 ? 'byTime' : 'lostTime';
  const pal = palettes(), ground = Math.round(result.share * 100), calm = save.reducedMotion, sent = stats.reduce((a, [c, s]) => a + (CARDS[c].kind === 'spell' ? 0 : s.played * Math.max(1, CARDS[c].count)), 0), sec = Math.round(match.time);

  // ---- the first screen
  const word = t(`result.${kind}`), title = h('div', 'rword', h('h1', '', word), h('p', '', t(`result.${sub}`))); title.querySelector('h1')!.dataset.t = word;
  /** Cups are the towers a player brought down. Without towers in the battle there is nothing to count. */
  const won = (side: 0 | 1) => (match.hasTowers ? 2 - result.towers[side === 0 ? 1 : 0] : 0), hero = (side: 0 | 1) => (ranking(side).find(([c]) => CARDS[c].kind === 'unit' && !CARDS[c].flying && CARDS[c].count < 2) ?? [null])[0] ?? (end.online || side === 0 ? save.deck.find((c) => CARDS[c].kind === 'unit' && !CARDS[c].flying && CARDS[c].count < 2) ?? 'bristle' : 'bristle');
  // When everything happens, in seconds.
  const T = { foe: 1.0, you: 1.18, cups: 1.75, step: 0.32, light: 0, gifts: 0 }; T.light = T.cups + (won(0) + won(1)) * T.step + 0.12; T.gifts = T.light + 0.45;
  let skip = calm ? 99 : 0; const t0 = performance.now(), now = () => (performance.now() - t0) / 1000 + skip;
  const cupAt = (side: 0 | 1, i: number) => T.cups + ((side === 1 ? 0 : won(1)) + i) * T.step + 0.3, order: (0 | 1)[] = [1, 0];
  const stand = (side: 0 | 1) => {
    const width = Math.min(innerWidth * 0.96, Math.min(innerHeight * 0.255, 232) * PODIUM_RATIO), el = h('div', `pod s${side}${w === side ? ' won' : w === null ? '' : ' beaten'}`, h('b', '', side ? foe : you)), cv = h('canvas'), d = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(width * d); cv.height = Math.round((width / PODIUM_RATIO) * d); el.style.width = width + 'px'; el.prepend(cv);
    const g = cv.getContext('2d')!, who = hero(side), n = won(side); let odd = false, seen = false;
    frames(() => {
      if (!cv.isConnected) return !seen; seen = true; if (document.querySelector('.chestopen')) return true; const at = now(); if (at > T.gifts + 2 && (odd = !odd)) return true;
      const a = restAnim(), lit = Math.max(0, Math.min(1, (at - T.light) / 0.35)); a.t = at + side; a.spawn = calm ? 1 : Math.max(0.01, Math.min(1, (at - (side ? T.foe : T.you) - 0.3) / 0.6));
      if (w !== null && w !== side) a.sad = lit; else if (w === side && lit > 0 && !calm) { const c = (at - T.light) % 2.6; if (c < 0.9) a.cheer = 1 - c / 0.9; else if (c > 1.5 && c < 1.92) a.wind = (c - 1.5) / 0.42; else if (c >= 1.92) a.rel = (c - 1.92) / 0.68; }
      photoPodium(g, { pal: pal[side], hero: who, anim: a, t: at, glory: w === side ? lit : 0, cups: [0, 1].map((i) => (i < n ? at - cupAt(side, i) : null)) }); return true;
    });
    return el;
  };
  const pods = { 1: stand(1), 0: stand(0) }, best = pods[w ?? 0];
  const bar = h('div', 'rtug', liveCanvas(320, 34, (g, cw, ch) => { const d = ch / 34, at = now(), k = Math.min(1, Math.max(0, (at - T.you - 0.35) / 0.8)), v = 0.5 + (result.share - 0.5) * (1 - (1 - k) ** 3); drawTug(g, 5 * d, 4 * d, cw - 10 * d, ch - 11 * d, { share: v, time: at, you: pal[0], foe: pal[1], text: [Math.round(v * 100), 100 - Math.round(v * 100)] }); }));
  /** A number that runs up once its tile is there. */
  const run = (to: number, sign = '+') => { const b = h('b', '', ''), show = (n: number) => (b.textContent = `${n < 0 ? '-' : sign}${Math.abs(n)}`); show(0); let last = 0, seen = false; frames(() => { if (!b.isConnected) return !seen; seen = true; const k = Math.max(0, Math.min(1, (now() - T.gifts - 0.35) / 0.8)), n = Math.round(to * (1 - (1 - k) ** 3)); if (n !== last) { last = n; show(n); if (!skip) feedback.play('tick'); } return k < 1; }); return b; };
  const gift = (cls: string, name: string, ...kids: (HTMLElement | null)[]) => h('div', `gift ${cls}`, h('div', 'gpic', ...kids), h('small', '', name));
  const mvp = stats.find(([c]) => CARDS[c].kind !== 'spell') ?? stats[0], chest = prize ? gift(`gchest t-${prize.tier}`, t(`shop.tier.${prize.tier}`), h('i', 'gray'), chestPicture(prize.tier, 116, { charge: 0.5 }).el, h('span', 'gtap', t('result.tap'))) : null;
  const gifts = h('div', 'gifts', chest, voided ? null : gift('gcoin', t('result.coinsWon'), svg(ICON.coin), run(earn)), rated ? gift(end.online!.delta < 0 ? 'grate down' : 'grate', t('result.rating'), svg(ICON.trophy), run(end.online!.delta)) : null, mvp ? gift('gmvp', t('result.mvp'), portrait(mvp[0], 78, 78)) : null); [...gifts.children].forEach((e, i) => (e as HTMLElement).style.setProperty('--i', String(i)));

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
  const foot = h('div', 'rfoot'), first = h('div', 'rfirst', title, h('div', 'pods', pods[1], bar, pods[0]), gifts, down), scroll = h('div', 'rscroll', first, more), sky = h('canvas', 'rsky');
  const m = modal(`results ${kind}`, sky, scroll, foot), leave = (then: () => void) => () => { m.close(); then(); };
  const finalButtons = () => foot.replaceChildren(button('btn plain', leave(home), t('result.cont')), button('btn go', leave(again), t(end.online ? (end.online.kind === 'global' ? 'online.next' : 'online.back') : 'result.again')));

  // ---- the show
  const show = scenery(sky, () => best, w, pal[w ?? 0], pal[0].base); let at: Stage = 'cheer', timers: number[] = [];
  const later = (s: number, fn: () => void) => timers.push(window.setTimeout(() => { if (m.root.isConnected) fn(); }, s * 1000)), go = (s: Stage) => { at = s; m.root.dataset.stage = s; };
  const land = (side: 0 | 1, i: number, n: number) => { feedback.play('crown', { size: 1 + n * 0.12 }); feedback.play('thud', { size: 0.5 }); feedback.buzz(side === 0 ? 30 : 15); const b = pods[side].getBoundingClientRect(); show.sparks(b.left + b.width * (i ? 0.77 : 0.23), b.top + b.height * 0.42, pal[side].light, 14); show.shake(5); pods[side].animate([{ transform: 'translateY(5px)' }, { transform: 'none' }], 180); };
  const glory = () => { m.root.classList.add('lit'); show.light(); if (w === 0) { feedback.play('boom', { size: 0.6 }); feedback.buzz([40, 50, 90]); show.shake(9); } else if (w === 1) feedback.play('thud'); };
  const finish = () => { if (at !== 'cheer') return; timers.forEach(clearTimeout); timers = []; if (!m.root.classList.contains('lit')) { skip = Math.max(skip, 99); m.root.classList.add('quick'); glory(); } m.root.classList.add('gifted'); go('ready'); feedback.scene('menu'); if (prize) { const glow = GLOW[prize.tier]; feedback.play(({ common: 'reveal', rare: 'revealRare', epic: 'revealEpic', legendary: 'openLegendary' } as const)[prize.tier]); if (!calm) requestAnimationFrame(() => { const b = chest!.getBoundingClientRect(); show.sparks(b.left + b.width / 2, b.top + b.height * 0.4, glow.c[0], 10 + glow.rays * 40, glow.c); }); foot.replaceChildren(button('btn plain', leave(home), t('result.later')), button('btn go', open, t('result.openChest'))); } else finalButtons(); };
  const open = () => { if (at !== 'ready' || !prize) return; const got = claimPrize(prize.id); go('open'); if (!got) { finalButtons(); return; } openChest(got.tier, got.loot, () => received(got.loot), true); };
  const received = (loot: Loot) => { go('done'); feedback.play('coin'); gifts.classList.add('got'); gifts.replaceChildren(...loot.cards.map((l, i) => { const e = h('div', 'wl', cardEl(l.card), h('b', '', t('shop.copies', { n: l.copies }))); e.style.setProperty('--i', String(i)); return e; }), h('div', 'wl coinsw', coins(`+${loot.coins + earn}`), gems(`+${loot.gems}`))); finalButtons(); };
  chest?.addEventListener('click', open); first.addEventListener('pointerdown', (e) => { if (at === 'cheer' && now() > 0.5 && !(e.target as HTMLElement).closest('button')) finish(); });

  go('cheer'); feedback.play(w === 0 ? 'win' : w === 1 ? 'lose' : 'draw'); feedback.buzz(w === 0 ? [40, 60, 40, 60, 90] : 60); foot.append(button('btn plain', finish, t('shop.skip'), kit('i-fwd2')));
  if (calm) { finish(); return; }
  later(0.2, () => { feedback.play('thud', { size: 0.7 }); show.shake(w === 0 ? 11 : 6); });
  for (const s of order) later((s ? T.foe : T.you) + 0.25, () => { feedback.play('slam', { size: 0.6 }); show.shake(4); });
  let n = 0; for (const s of order) for (let i = 0; i < won(s); i++) { const k = n++; later(cupAt(s, i), () => land(s, i, k)); }
  later(T.light, glory); later(T.gifts, finish);
}
/** Battles whose coins and record were already written down. */
const settled = new Set<string>();

interface Bit { x: number; y: number; vx: number; vy: number; g: number; r: number; a: number; va: number; f: number; life: number; max: number; c: string; back: string; k: 'paper' | 'spark' | 'ember' }
/** Light and confetti between the arena and the stands. */
function scenery(cv: HTMLCanvasElement, focus: () => HTMLElement, winner: number | null, pal: { light: string; base: string; dark: string }, mine: string) {
  const calm = save.reducedMotion, bits: Bit[] = []; let W = 0, H = 0, time = 0, shake = 0, lit = 0, on = false, seen = false, flash = 0;
  const host = cv.parentElement!, papers: [string, string][] = [['#ffd84d', '#c98a10'], [pal.base, pal.dark], ['#fff6df', '#cbb99a'], [mine, pal.dark]];
  const add = (b: Partial<Bit> & { x: number; y: number; c: string; k: Bit['k'] }) => { if (bits.length < 240) { const life = b.life ?? 1; bits.push({ vx: 0, vy: 0, g: 0, r: 3, a: Math.random() * 6.3, va: Math.random() * 8 - 4, f: Math.random() * 6.3, back: b.c, ...b, life, max: life }); } };
  const paper = (x: number, y: number, o: Partial<Bit>) => { const [c, back] = papers[(Math.random() * papers.length) | 0]; add({ x, y, c, back, k: 'paper', g: 150, r: 4 + Math.random() * 4, life: 4 + Math.random() * 2, ...o }); };
  frames((dt) => {
    if (!cv.isConnected) return !seen; seen = true; if (document.querySelector('.chestopen')) return true; const D = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; if (cv.width !== Math.round(W * D)) cv.width = Math.round(W * D); if (cv.height !== Math.round(H * D)) cv.height = Math.round(H * D);
    const g = cv.getContext('2d')!; time += dt; if (on) lit += (1 - lit) * Math.min(1, dt * 5); flash *= Math.exp(-dt * 5); g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H);
    // The whole picture trembles, not only this layer.
    if (shake > 0.1) { shake *= Math.exp(-dt * 9); host.style.setProperty('--shake', `${((Math.random() - 0.5) * shake).toFixed(1)}px ${((Math.random() - 0.5) * shake).toFixed(1)}px`); if (shake <= 0.1) host.style.removeProperty('--shake'); }
    if (lit > 0.01 && winner !== null) { // light from behind the winner
      const a = cv.getBoundingClientRect(), b = focus().getBoundingClientRect(), cx = b.left - a.left + b.width / 2, cy = b.top - a.top + b.height * 0.46, R = b.width * 0.95; g.save(); g.globalCompositeOperation = 'lighter'; g.translate(cx, cy);
      let q = g.createRadialGradient(0, 0, 0, 0, 0, R); q.addColorStop(0, winner ? 'rgba(255,190,170,.75)' : 'rgba(255,248,205,.95)'); q.addColorStop(0.35, pal.base + '88'); q.addColorStop(1, pal.base + '00'); g.fillStyle = q; g.globalAlpha = lit * (0.72 + flash); g.fillRect(-W, -R, W * 2, R * 2);
      q = g.createRadialGradient(0, 0, R * 0.1, 0, 0, R * 1.25); q.addColorStop(0, 'rgba(255,240,190,.8)'); q.addColorStop(1, 'rgba(255,240,190,0)'); g.fillStyle = q; g.scale(1, 0.8); g.rotate(calm ? 0 : time * 0.12); for (let i = 0; i < 14; i++) { g.rotate((Math.PI * 2) / 14); const wd = R * (i % 2 ? 0.07 : 0.14); g.globalAlpha = lit * (i % 2 ? 0.3 : 0.42) * (winner ? 0.5 : 1); g.beginPath(); g.moveTo(0, 0); g.lineTo(-wd, -R * 1.25); g.lineTo(wd, -R * 1.25); g.fill(); } g.restore();
    }
    if (on && !calm && winner === 0 && Math.random() < dt * 22) paper(Math.random() * W, -12, { vy: 40, vx: Math.random() * 40 - 20, g: 45 }); if (!calm && winner === 1 && Math.random() < dt * 7) add({ x: Math.random() * W, y: H * (0.4 + Math.random() * 0.6), vx: Math.random() * 16 - 8, vy: -20 - Math.random() * 25, r: 1.2 + Math.random() * 1.8, c: '#ffb08a', k: 'ember', life: 2.5 });
    let n = 0; for (const b of bits) {
      b.life -= dt; if (b.life <= 0 || b.y > H + 20) continue; bits[n++] = b; b.vy += b.g * dt; const drag = Math.exp(-dt * (b.k === 'paper' ? 1.5 : 1.1)); b.vx *= drag; b.vy *= drag; b.x += (b.vx + (b.k === 'paper' ? Math.sin(time * 2.4 + b.f) * 26 : 0)) * dt; b.y += b.vy * dt; b.a += b.va * dt; b.f += dt * 7; g.globalAlpha = Math.min(1, (b.life / b.max) * 3);
      if (b.k === 'paper') { const s = Math.cos(b.f); g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.scale(1, s); g.fillStyle = s > 0 ? b.c : b.back; g.fillRect(-b.r, -b.r * 0.55, b.r * 2, b.r * 1.1); g.restore(); }
      else if (b.k === 'ember') { g.globalAlpha *= 0.7; g.fillStyle = b.c; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fill(); }
      else { const v = Math.hypot(b.vx, b.vy), l = Math.min(26, v * 0.05) + 2; g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = b.c; g.lineCap = 'round'; g.lineWidth = b.r; g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.x - (b.vx / (v || 1)) * l, b.y - (b.vy / (v || 1)) * l); g.stroke(); g.restore(); }
    } bits.length = n; g.globalAlpha = 1; return true;
  });
  return {
    shake: (v: number) => { if (!calm) shake = Math.max(shake, v); },
    /** Glowing splinters from a point on the screen. */
    sparks: (x: number, y: number, c: string, n: number, more: string[] = ['#fff3c4']) => { const o = cv.getBoundingClientRect(); for (let i = 0; i < (calm ? 0 : n); i++) { const q = Math.random() * 6.3, v = 120 + Math.random() * 330; add({ x: x - o.left, y: y - o.top, vx: Math.cos(q) * v, vy: Math.sin(q) * v * 0.8 - 90, g: 520, r: 1.6 + Math.random() * 2, c: i % 2 ? c : more[i % more.length], k: 'spark', life: 0.35 + Math.random() * 0.45 }); } },
    light: () => { on = true; flash = 0.6; if (winner !== 0 || calm) return; W = cv.clientWidth; H = cv.clientHeight; for (const s of [0, 1]) for (let i = 0; i < 48; i++) paper(s ? W + 6 : -6, H * 0.72, { vx: (s ? -1 : 1) * (160 + Math.random() * 520), vy: -380 - Math.random() * 640, g: 330 }); },
  };
}
