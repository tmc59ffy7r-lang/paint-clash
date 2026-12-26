import shop from '../data/shop.json';
import { CARDS, type CardId } from '../data';
import { restAnim } from '../render3/anim';
import type { CardStats } from '../sim/types';
import { t } from '../text';
import type { BattleEnd } from './battleScreen';
import { openChest } from './chest';
import { awardWin, claimPrize, type ChestTier, type Loot } from './rewards';
import { chestPicture, type ChestPicture } from './chestArt';
import { drawTug } from './tugbar';
import { button, cardEl, coins, drawPortrait, feedback, frames, h, ICON, kit, liveCanvas, modal, palettes, portrait, STAT_ICON, svg } from './dom';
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

/** What the light and the particles look like for each chest. "wait" is the drum roll before the rarity shows, in seconds. */
const GLOW: Record<ChestTier, { c: string[]; wait: number; rays: number }> = {
  common: { c: ['#ffe2ae', '#d79a5c', '#ffffff'], wait: 0.45, rays: 0.25 }, rare: { c: ['#8fd0ff', '#3f8fe8', '#ffffff'], wait: 0.6, rays: 0.45 },
  epic: { c: ['#d9a3ff', '#9a3df0', '#ff9df2'], wait: 1.0, rays: 0.65 }, legendary: { c: ['#ffe27a', '#ffb92b', '#ffffff'], wait: 1.6, rays: 1 },
};
type Stage = 'cheer' | 'drop' | 'hush' | 'ready' | 'open' | 'done';

/**
 * The end of a battle. A victory plays in steps: the banner, a chest that falls in, its rarity, a tap to open it, and the rewards.
 * The chest and its contents were decided and saved before the first frame; everything here only shows them.
 */
export function showResults(end: BattleEnd, again: () => void, home: () => void): void {
  const { match, result, difficulty } = end, w = result.winner, voided = end.online?.reason === 'void', fresh = !settled.has(end.id); settled.add(end.id);
  const R = shop.rewards, earn = voided ? 0 : Math.round((w === 0 ? R.win + (result.takeover ? R.takeoverBonus : 0) : w === null ? R.draw : R.loss) * R.difficulty[difficulty]);
  if (fresh) { save.coins += earn; if (w === 0) save.wins++; else if (w === 1) save.losses++; else if (!voided) save.draws++; persist(); }
  const prize = w === 0 && !voided ? awardWin(end.id) : null;

  const you = end.online?.me ?? t('result.you'), foe = end.online?.foe ?? t(`hud.bot`, { level: t(`battle.difficulty.${difficulty}`) }), rated = end.online?.kind === 'global' && !voided;
  const stats = (Object.entries(match.players[0].stats) as [CardId, CardStats][]).filter(([c]) => !CARDS[c].tower), score = (s: CardStats) => s.tiles * 12 + s.damage; stats.sort((a, b) => score(b[1]) - score(a[1]));
  const kind = w === 0 ? 'win' : w === 1 ? 'lose' : 'draw', sub = voided ? 'voided' : end.online?.reason === 'surrender' || end.online?.reason === 'left' ? (w === 0 ? 'foeLeft' : 'youLeft') : w === null ? 'even' : result.takeover ? (w === 0 ? 'takeover' : 'lostTakeover') : result.towers[0] === result.towers[1] ? (w === 0 ? 'groundWin' : 'groundLoss') : w === 0 ? 'byTime' : 'lostTime';
  const pal = palettes(), ground = Math.round(result.share * 100), sent = stats.reduce((a, [c, s]) => a + (CARDS[c].kind === 'spell' ? 0 : s.played * Math.max(1, CARDS[c].count)), 0), sec = Math.round(match.time);

  // ---- the first screen
  const banner = h('div', 'vban', kit(w === 0 ? 'victory-you' : w === 1 ? 'defeat-foe' : 'victory-blue'), h('h1', '', ...[...t(`result.${kind}`)].map((ch, i) => { const l = h('span', '', ch === ' ' ? '\u00a0' : ch); l.style.setProperty('--i', String(i)); return l; }))), why = h('p', 'vsub', kit(w === 0 ? 'strip-you' : 'strip-gray'), h('span', '', t(`result.${sub}`)));
  const best = stats.map(([c]) => c).filter((c) => CARDS[c].kind === 'unit'), chest = h('div', 'wchest'), label = h('div', 'wlabel'), hint = h('p', 'whint', ''), stage = h('div', 'wstage'); let box: ChestPicture | null = null;
  if (prize) { chest.classList.add('veiled', `t-${prize.tier}`); box = chestPicture(prize.tier, 260, { veil: true }); chest.append(box.el); stage.append(kit('pool-you', 'wpool'), h('div', 'wfan l', fan(best[0] ?? 'bristle', false, w)), h('div', 'wfan r', fan(best[1] ?? 'needle', true, w)), chest, label, hint); }
  else stage.append(kit(w === 1 ? 'pool-foe' : 'pool-you', 'wpool'), h('div', 'wfan c', fan(best[0] ?? 'bristle', false, w)));
  const tw = (s: 0 | 1) => h('span', `rtw s${s}`, ...[0, 1].map((i) => svg(ICON.tower, `tw s${s}${i < result.towers[s] ? '' : ' down'}`)));
  const fact = (icon: HTMLElement, value: HTMLElement, name: string) => h('div', 'fact', icon, value, h('small', '', name));
  /** Numbers that run up to their value once the panel is there. */
  const run = (to: number, show: (n: number) => string, wait: number) => { const b = h('b', '', show(save.reducedMotion ? to : 0)); if (!save.reducedMotion) { let last = 0; frames((_, time) => { const k = Math.max(0, Math.min(1, (time - wait) / 0.7)), n = Math.round(to * (1 - (1 - k) ** 3)); if (n !== last) { last = n; b.textContent = show(n); } return k < 1; }); } return b; };
  const top = stats.find(([c]) => CARDS[c].kind !== 'spell') ?? stats[0], taken = match.hasTowers ? [2 - result.towers[1], 2 - result.towers[0]] : null;
  const info = h('div', 'winfo',
    h('div', 'wscore', h('div', 'wside s0', h('b', '', you), match.hasTowers ? tw(0) : null), taken ? h('div', 'wnum', h('b', 'n0', String(taken[0])), h('i', '', '-'), h('b', 'n1', String(taken[1])), h('small', '', t('result.taken'))) : kit('vs', 'wvs'), h('div', 'wside s1', h('b', '', foe), match.hasTowers ? tw(1) : null)),
    h('div', 'wbar', liveCanvas(320, 34, (g, cw, ch, time) => { const d = ch / 34, k = save.reducedMotion ? 1 : Math.min(1, Math.max(0, (time - 0.5) / 0.8)), v = 0.5 + (result.share - 0.5) * (1 - (1 - k) ** 3); drawTug(g, 5 * d, 4 * d, cw - 10 * d, ch - 11 * d, { share: v, time, you: pal[0], foe: pal[1], text: [Math.round(v * 100), 100 - Math.round(v * 100)] }); })),
    h('div', 'facts', fact(svg(STAT_ICON.interval), run(sec, (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`, 0.6), t('result.time')), fact(kit('i-swords'), run(sent, String, 0.7), t('result.units')), fact(svg(ICON.coin), run(earn, (n) => `+${n}`, 0.8), t('result.coinsWon')), top ? h('div', 'fact star', portrait(top[0], 46, 46), h('b', '', t(`card.${top[0]}.name`)), h('small', '', t('result.mvp'))) : null));

  // ---- further down: how the battle went
  const maxT = Math.max(1, ...stats.map((s) => s[1].tiles)), maxD = Math.max(1, ...stats.map((s) => s[1].damage)), mvp = stats[0];
  const cell = (v: number, max: number) => { const c = h('span', 'cell', h('b', '', String(Math.round(v)))), i = h('i'); i.style.width = (v / max) * 100 + '%'; c.append(i); return c; };
  const rows = stats.map(([c, s]) => h('div', 'trow', h('span', 'tc', portrait(c, 30, 30), t(`card.${c}.name`)), h('span', 'num', String(s.played)), cell(s.tiles, maxT), cell(s.damage, maxD)));
  const more = h('div', 'rbody', liveCanvas(300, 40, (g, cw, ch, time) => { const d = ch / 40; drawTug(g, 5 * d, 4 * d, cw - 10 * d, ch - 11 * d, { share: result.share, time, you: pal[0], foe: pal[1], text: [ground, 100 - ground] }); }),
    mvp ? h('section', 'mvp', portrait(mvp[0], 64, 64), h('div', '', h('span', 'tag', t('result.mvp')), h('h3', '', t(`card.${mvp[0]}.name`)), h('p', '', t('result.mvpLine', { tiles: mvp[1].tiles, damage: Math.round(mvp[1].damage) })))) : null,
    h('section', '', h('h2', '', t('result.graph')), graph(match.history, end.online?.foe ?? t('result.bot'))), h('section', 'spent', kit('meter'), h('span', '', t('result.energy')), h('b', '', `${match.players[0].energySpent} : ${match.players[1].energySpent}`)),
    stats.length ? h('section', 'table', h('div', 'trow th', h('span', '', t('result.card')), h('span', 'num', t('result.played')), h('span', '', t('result.tiles')), h('span', '', t('result.damage'))), ...rows) : null);
  const down = button('rmore', () => scroll.scrollTo({ top: scroll.scrollTop > 40 ? 0 : first.offsetHeight - 30, behavior: save.reducedMotion ? 'auto' : 'smooth' }), t('result.details'), kit('i-fwd3'));
  const foot = h('div', 'rfoot'), first = h('div', 'rfirst', banner, why, rated ? h('p', 'rate', t('online.ratingNow', { n: end.online!.rating }), h('b', end.online!.delta < 0 ? 'down' : 'up', `${end.online!.delta < 0 ? '' : '+'}${end.online!.delta}`)) : null, stage, info, down), scroll = h('div', 'rscroll', first, more), sky = h('canvas', 'rsky');
  const m = modal(`results ${kind}`, sky, scroll, foot), leave = (then: () => void) => () => { m.close(); then(); };
  const finalButtons = () => foot.replaceChildren(button('btn plain', leave(home), t('result.cont')), button('btn go', leave(again), t(end.online ? (end.online.kind === 'global' ? 'online.next' : 'online.back') : 'result.again')));

  // ---- the show
  const show = scenery(sky, stage, w, pal[0].base, pal[1].base); let at: Stage = 'cheer', timers: number[] = [];
  const later = (s: number, fn: () => void) => timers.push(window.setTimeout(() => { if (m.root.isConnected) fn(); }, save.reducedMotion ? s * 300 : s * 1000)), go = (s: Stage) => { at = s; m.root.dataset.stage = s; };
  go('cheer'); feedback.play(w === 0 ? 'win' : w === 1 ? 'lose' : 'draw'); feedback.buzz(w === 0 ? [40, 60, 40, 60, 90] : 60); later(0.3, () => { feedback.play(w === 0 ? 'crown' : 'thud'); show.shake(w === 0 ? 10 : 6); show.burst(w === 1 ? pal[1].dark : pal[0].light, w === 0 ? 70 : 18, 0.14); }); later(w === 0 ? 3.4 : 3, () => feedback.scene('menu'));
  if (!prize) { finalButtons(); return; }
  const glow = GLOW[prize.tier], drop = () => { if (at !== 'cheer') return; go('drop'); feedback.play('whistle'); later(0.42, () => { feedback.play('thud', { size: 0.6 }); feedback.buzz(40); show.ring('#fff'); show.shake(9); }); later(0.95, hush); };
  /** The chest shakes in the dark before it shows what it is. Better chests take longer to give themselves away. */
  const hush = () => { if (at !== 'drop') return; go('hush'); feedback.play(prize.tier === 'legendary' ? 'beat' : 'rise', { size: 0.7 }); if (prize.tier === 'legendary') later(0.7, () => at === 'hush' && feedback.play('beat', { size: 1.4 })); show.gather(glow.c, glow.wait); later(glow.wait, reveal); };
  const reveal = () => {
    if (at === 'ready' || at === 'open' || at === 'done') return; timers.forEach(clearTimeout); timers = []; go('ready'); chest.classList.remove('veiled'); if (box) { box.pose.veil = false; box.pose.charge = 0.4; box.draw(); } m.root.classList.add(`t-${prize.tier}`); label.replaceChildren(h('small', '', t(`shop.tier.${prize.tier}`)), h('b', '', t(`shop.chest.${prize.tier}`)));
    show.reveal(glow.c, glow.rays); feedback.play(({ common: 'reveal', rare: 'revealRare', epic: 'revealEpic', legendary: 'openLegendary' } as const)[prize.tier]); feedback.buzz([30, 30, 60]); hint.textContent = t('result.tapChest');
    foot.replaceChildren(button('btn plain', leave(home), t('result.later')), button('btn go', open, t('result.openChest')));
  };
  const open = () => { if (at !== 'ready') return; const got = claimPrize(prize.id); go('open'); if (!got) { finalButtons(); return; } openChest(got.tier, got.loot, () => received(got.loot), true); };
  const received = (loot: Loot) => {
    go('done'); chest.classList.add('isopen'); if (box) { box.pose.open = 1; box.draw(); } feedback.play('coin');
    stage.replaceChildren(h('div', 'wgot', h('h2', '', t('result.received')), h('div', 'wloot', ...loot.cards.map((l, i) => { const e = h('div', 'wl', cardEl(l.card), h('b', '', t('shop.copies', { n: l.copies }))); e.style.setProperty('--i', String(i)); return e; }), h('div', 'wl coinsw', coins(`+${loot.coins + earn}`)))), h('div', 'wfrom', chest, h('small', '', t(`shop.chest.${prize.tier}`)))); finalButtons();
  };
  chest.addEventListener('click', () => (at === 'ready' ? open() : reveal())); first.addEventListener('pointerdown', (e) => { if (!(e.target as HTMLElement).closest('button') && (at === 'drop' || at === 'hush')) reveal(); else if (at === 'cheer') drop(); });
  foot.replaceChildren(button('btn plain', () => reveal(), t('shop.skip'), kit('i-fwd2'))); later(1.15, drop);
}
/** Battles whose coins and record were already written down. */
const settled = new Set<string>();

/** One of the player's own characters beside the chest: cheering after a win, slumped after a loss. */
function fan(card: CardId, flip: boolean, winner: number | null): HTMLElement {
  const calm = save.reducedMotion, n = Math.round(Math.min(winner === 0 ? innerWidth * 0.36 : innerWidth * 0.62, innerHeight * (winner === 0 ? 0.2 : 0.29))), off = flip ? 1.3 : 0;
  return liveCanvas(n, n, (g, cw, ch, time) => { const a = restAnim(), c = (time + off) % 2.6; a.t = time + off; a.spawn = Math.min(1, time / 0.7); if (winner === 1) a.sad = Math.min(1, time * 1.5); else if (!calm && winner === 0) { if (c < 0.9) a.cheer = 1 - c / 0.9; else if (c > 1.5 && c < 1.92) a.wind = (c - 1.5) / 0.42; else if (c >= 1.92) a.rel = (c - 1.92) / 0.68; } drawPortrait(g, card, cw, ch, a, palettes()[0], flip, 0.8); });
}

interface Bit { x: number; y: number; vx: number; vy: number; g: number; r: number; a: number; va: number; life: number; max: number; c: string; k: 0 | 1 | 2; pull: boolean }
/** Light, rays, confetti and bursts behind the whole screen. The battlefield stays visible underneath. */
function scenery(cv: HTMLCanvasElement, focus: HTMLElement, winner: number | null, mine: string, theirs: string) {
  const calm = save.reducedMotion, bits: Bit[] = [], rings: { t: number; c: string }[] = []; let W = 0, H = 0, time = 0, shake = 0, flash = 0, colors = [winner === 1 ? theirs : winner === 0 ? mine : '#8fb8e8'], rays = winner === 0 ? 0.3 : 0.08, lit = 0, seen = false;
  const center = (): [number, number] => { const a = cv.getBoundingClientRect(), b = focus.getBoundingClientRect(); return [b.left - a.left + b.width / 2, b.top - a.top + b.height * 0.52]; };
  const add = (x: number, y: number, v: number, c: string, k: Bit['k'], o: Partial<Bit> = {}) => { if (bits.length > 260) return; const q = Math.random() * 6.3, s = v * (0.3 + Math.random() * 0.7), life = o.life ?? 0.9 + Math.random() * 0.8; bits.push({ x, y, vx: Math.cos(q) * s, vy: Math.sin(q) * s - v * 0.3, g: 700, r: 3 + Math.random() * 5, a: q, va: Math.random() * 14 - 7, c, k, pull: false, ...o, life, max: life }); };
  frames((dt) => {
    if (!cv.isConnected) return !seen; seen = true; if (document.querySelector('.chestopen')) return true; const D = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; if (cv.width !== Math.round(W * D)) cv.width = Math.round(W * D); if (cv.height !== Math.round(H * D)) cv.height = Math.round(H * D);
    const g = cv.getContext('2d')!, [cx, cy] = center(); time += dt; lit += (1 - lit) * Math.min(1, dt * 3); shake *= Math.exp(-dt * 7); flash *= Math.exp(-dt * 4);
    g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); g.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    const c = colors[0], q = g.createRadialGradient(cx, cy, 0, cx, cy, H * 0.55); q.addColorStop(0, c); q.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = lit * (0.42 + 0.06 * Math.sin(time * 2)); g.fillStyle = q; g.fillRect(-20, -20, W + 40, H + 40);
    for (const [n, r, s, a] of [[10, H * 0.75, 0.13, 0.4], [7, H * 0.55, -0.2, 0.28]]) { g.save(); g.translate(cx, cy); g.rotate(calm ? 0.2 : time * s); const f = g.createRadialGradient(0, 0, 0, 0, 0, r); f.addColorStop(0, colors[2] ?? '#fff'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.globalAlpha = lit * rays * a; for (let i = 0; i < n; i++) { g.rotate((Math.PI * 2) / n); g.beginPath(); g.moveTo(0, 0); g.lineTo(-r * 0.12, -r); g.lineTo(r * 0.12, -r); g.fill(); } g.restore(); }
    g.globalAlpha = 1; for (let i = rings.length - 1; i >= 0; i--) { const o = rings[i]; o.t += dt * 1.7; if (o.t >= 1) { rings.splice(i, 1); continue; } g.globalAlpha = 1 - o.t; g.strokeStyle = o.c; g.lineWidth = 10 * (1 - o.t) + 1; g.beginPath(); g.ellipse(cx, cy + 40, 210 * Math.sqrt(o.t), 95 * Math.sqrt(o.t), 0, 0, 7); g.stroke(); }
    if (!calm && winner === 0 && Math.random() < dt * 34) add(Math.random() * W, -12, 40, ['#fff', '#ffc93c', mine, colors[1] ?? mine][(Math.random() * 4) | 0], 1, { g: 70, vy: 60 + Math.random() * 80, life: 4.5 }); else if (!calm && winner === 1 && Math.random() < dt * 9) add(Math.random() * W, -12, 10, theirs, 0, { g: 160, vy: 60, life: 3 });
    if (!calm && winner === 0 && Math.random() < dt * 9 * (1 + rays * 3)) add(cx + (Math.random() - 0.5) * 230, cy + 50, 12, colors[(Math.random() * colors.length) | 0], 2, { g: -60, life: 1.5, r: 2 + Math.random() * 4 });
    let n = 0; for (const b of bits) {
      b.life -= dt; if (b.life <= 0 || b.y > H + 20) continue; bits[n++] = b; if (b.pull) { const dx = cx - b.x, dy = cy - b.y, l = Math.hypot(dx, dy) || 1; if (l < 16) { b.life = 0; } b.vx += (dx / l) * 1500 * dt; b.vy += (dy / l) * 1500 * dt; } else b.vy += b.g * dt; b.vx *= Math.exp(-dt * 0.9); b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt;
      g.globalAlpha = Math.min(1, (b.life / b.max) * 2.5); g.fillStyle = b.c; g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.beginPath(); if (b.k === 1) g.rect(-b.r, -b.r * 0.5 * Math.abs(Math.cos(time * 5 + b.a)), b.r * 2, b.r * Math.abs(Math.cos(time * 5 + b.a)) + 1); else if (b.k === 2) for (let i = 0; i < 8; i++) { const r = i & 1 ? b.r * 0.35 : b.r * 1.7; g.lineTo(Math.cos((i * Math.PI) / 4) * r, Math.sin((i * Math.PI) / 4) * r); } else g.arc(0, 0, b.r, 0, 7); g.fill(); g.restore();
    } bits.length = n; g.globalAlpha = 1; if (flash > 0.02) { g.globalAlpha = Math.min(1, flash); g.fillStyle = colors[2] ?? '#fff'; g.fillRect(-20, -20, W + 40, H + 40); g.globalAlpha = 1; }
    return true;
  });
  return {
    shake: (v: number) => { if (!calm) shake = v; }, ring: (c: string) => rings.push({ t: 0, c }),
    /** "up" is how high on the screen, 0..1. */
    burst: (c: string, n: number, up: number) => { for (let i = 0; i < (calm ? 8 : n); i++) add(W / 2, H * up, 520, i % 3 ? c : '#ffc93c', i % 2 ? 1 : 0); },
    gather: (c: string[], sec: number) => { if (calm) return; const [x, y] = center(); for (let i = 0; i < 16 + sec * 26; i++) { const q = Math.random() * 6.3, r = 130 + Math.random() * 190; add(x + Math.cos(q) * r, y + Math.sin(q) * r, 30, c[i % c.length], i % 2 ? 2 : 0, { g: 0, pull: true, life: 0.4 + Math.random() * sec, r: 2 + Math.random() * 3 }); } },
    reveal: (c: string[], power: number) => { colors = c; rays = 0.4 + power * 0.7; lit = 0.4; flash = calm ? 0.1 : 0.25 + power * 0.5; if (!calm) shake = 5 + power * 9; const [x, y] = center(); for (let i = 0; i < (calm ? 10 : 24 + power * 70); i++) add(x, y, 330 + power * 330, c[i % c.length], i % 3 ? 2 : 1, { g: 330 }); rings.push({ t: 0, c: c[0] }); if (power > 0.6) rings.push({ t: -0.0, c: '#fff' }); },
  };
}
