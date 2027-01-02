import shop from '../data/shop.json';
import { CARDS, type CardId } from '../data';
import type { CardStats } from '../sim/types';
import { t } from '../text';
import type { BattleEnd } from './battleScreen';
import { openChest } from './chest';
import { awardWin, claimPrize, type Loot } from './rewards';
import { FANFARE_LENGTH } from '../audio/fanfare';
import { chestPicture } from './chestArt';
import { arenaAfter, progressAt } from '../data/arenas';
import { placeAt, trophies } from './arenas';
import { diorama, nameOf } from './diorama';
import { drawTug } from './tugbar';
import { SOFT } from '../net/check';
import { countBattle, nextUpgrade, todayNow } from './today';
import { taskText, winDrops } from './todaySheet';
import { backdrop } from './vista';
import { button, cardEl, coins, gems, feedback, frames, h, ICON, kit, liveCanvas, modal, palettes, portrait, STAT_ICON, svg } from './dom';
import { persist, save } from './save';

/** Territory graph: one line around the 50% mark. Above it you lead, below it the bot leads. Drag a finger over it for exact values. */
function graph(history: number[], length: number, foeName: string): HTMLElement {
  const W = 320, H = 116, L = 30, R = 8, T = 8, B = 18, [you, foe] = palettes();
  const n = history.length - 1 || 1, X = (i: number) => L + ((W - L - R) * i) / n, Y = (v: number) => T + (H - T - B) * (1 - v);
  const pts = history.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' '), area = `M${X(0)},${Y(0.5)} L${pts.split(' ').join(' L')} L${X(n)},${Y(0.5)}Z`;
  const box = h('div', 'graph'), time = (i: number) => { const s = Math.min(length, i); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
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

type Stage = 'show' | 'ready' | 'open' | 'done';

/**
 * The end of a battle, read from top to bottom: the word, the score, what it did for your trophies, what you earned, and one big
 * button to go on. The parts come in one after the other within three seconds; a tap shows everything at once.
 * The chest and its contents were decided and saved before the first frame; everything here only shows them.
 */
export function showResults(end: BattleEnd, again: () => void, home: () => void, practice: () => void): void {
  const { match, result, difficulty } = end, w = result.winner, voided = end.online?.reason === 'void', fresh = !settled.has(end.id); settled.add(end.id);
  const R = shop.rewards, earn = voided ? 0 : Math.round((w === 0 ? R.win + (result.takeover ? R.takeoverBonus : 0) : w === null ? R.draw : R.loss) * R.difficulty[difficulty]);
  if (fresh) { save.coins += earn; if (w === 0) save.wins++; else if (w === 1) save.losses++; else if (!voided) save.draws++; persist(); }
  const day = fresh && !voided ? countBattle({ won: w === 0, stats: Object.entries(match.players[0].stats) as [CardId, CardStats][], towers: match.hasTowers ? 2 - result.towers[1] : 0 }) : null, extra = day?.bonus?.coins ?? 0;
  const prize = w === 0 && !voided ? awardWin(end.id, undefined, day?.bonus?.chest) : null, lossRun = (w === 1 && (end.online ? end.online.run : end.run)) || 0;

  const you = end.online?.me ?? t('result.you'), foe = end.online?.foe ?? t(`hud.bot`, { level: t(`battle.difficulty.${difficulty}`) }), delta = end.online ? end.online.delta : end.trophies ?? 0, rated = (end.online?.kind === 'global' && !voided) || end.trophies !== undefined;
  const score = (s: CardStats) => s.tiles * 12 + s.damage, stats = (Object.entries(match.players[0].stats) as [CardId, CardStats][]).filter(([c]) => !CARDS[c].tower).sort((a, b) => score(b[1]) - score(a[1])), mvp = stats.find(([c]) => CARDS[c].kind !== 'spell') ?? stats[0];
  const kind = w === 0 ? 'win' : w === 1 ? 'lose' : 'draw', sub = voided ? 'voided' : end.online?.reason === 'surrender' || end.online?.reason === 'left' ? (w === 0 ? 'foeLeft' : 'youLeft') : w === null ? 'even' : result.takeover ? (w === 0 ? 'takeover' : 'lostTakeover') : result.towers[0] === result.towers[1] ? (w === 0 ? 'groundWin' : 'groundLoss') : w === 0 ? 'byTime' : 'lostTime';
  const pal = palettes(), ground = Math.round(result.share * 100), calm = save.reducedMotion, sent = stats.reduce((a, [c, s]) => a + (CARDS[c].kind === 'spell' ? 0 : s.played * Math.max(1, CARDS[c].count)), 0), sec = Math.round(match.time), clock = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

  // ---- the first screen. When each part comes in, in seconds:
  const T = { score: 0.95, road: 1.45, haul: 2.05, end: 2.9 }; let skip = calm ? 99 : 0; const t0 = performance.now(), now = () => (performance.now() - t0) / 1000 + skip, part = (e: HTMLElement, at: number) => { e.style.setProperty('--at', `${at}s`); return e; };
  const ease = (from: number, long: number) => 1 - (1 - Math.max(0, Math.min(1, (now() - from) / long))) ** 3;
  /** A number that runs from one value to another once its part has come in. */
  const run = (from: number, to: number, at: number, show: (n: number) => string, tick = false) => { const b = h('b', '', show(from)); let last = from, seen = false; frames(() => { if (!b.isConnected) return !seen; seen = true; const k = ease(at + 0.3, 0.8), n = Math.round(from + (to - from) * k); if (n !== last) { last = n; b.textContent = show(n); if (tick && !skip) feedback.play('tick'); } return k < 1; }); return b; };
  const word = t(voided ? 'result.off' : `result.${kind}`), head = h('h1', '', ...['ink', 'deep', 'rim', 'face', 'gleam'].map((cls) => h('span', `rl ${cls}`, ...[...word].map((c, i) => { const e = h('i', '', c), at = i - (word.length - 1) / 2; e.style.setProperty('--i', String(i)); e.style.setProperty('--a', `${at * 2.2}deg`); e.style.setProperty('--y', `${(at * at * 0.014).toFixed(3)}em`); return e; }))));
  head.setAttribute('aria-label', word); for (const e of head.children) e.setAttribute('aria-hidden', 'true');
  const title = h('div', 'rword', h('i', 'rlight'), kit(`crest-${kind}`, 'rcrest'), head, h('p', '', h('span', '', t(`result.${sub}`))));

  /** The score: towers taken by each side, over the ground both of them held. Without towers in the battle there is nothing to count. */
  const won = (side: 0 | 1) => (match.hasTowers ? 2 - result.towers[side === 0 ? 1 : 0] : 0);
  const bar = h('div', 'rtug', liveCanvas(320, 34, (g, cw, ch) => { const d = ch / 34, v = 0.5 + (result.share - 0.5) * ease(T.score + 0.2, 0.8); drawTug(g, 5 * d, 4 * d, cw - 10 * d, ch - 11 * d, { share: v, time: now(), you: pal[0], foe: pal[1], text: [Math.round(v * 100), 100 - Math.round(v * 100)] }); }));
  const camp = (side: 0 | 1) => h('div', `rcamp s${side}`, h('b', '', side ? foe : you), match.hasTowers ? h('span', '', ...[0, 1].map((i) => svg(ICON.tower, `tw s${side}${i < result.towers[side] ? '' : ' down'}`))) : null);
  const panel = part(h('section', `rpart rscore${match.hasTowers ? '' : ' flat'}`, camp(0), match.hasTowers ? h('div', 'rnum', h('b', 's0', String(won(0))), h('i', '', ':'), h('b', 's1', String(won(1)))) : h('i', 'rnum'), camp(1), bar), T.score);

  /** Trophies: what this battle gave or took, and how far it is to the next arena now. */
  const fact = (icon: HTMLElement, value: string, name: string) => h('div', 'fact', icon, h('b', '', value), h('small', '', name));
  const road = (() => {
    if (!rated) return h('section', 'rpart rfacts', fact(svg(STAT_ICON.interval), clock, t('result.time')), fact(kit('i-swords'), String(sent), t('result.units')), fact(kit('meter'), String(Math.round(match.players[0].energySpent)), t('result.energy')));
    const after = end.online?.rating || trophies(), before = Math.max(0, after - delta), a = placeAt(before), next = arenaAfter(a), up = !!next && after >= next.trophies, here = placeAt(after), fell = !up && here !== a, from = fell ? 1 : progressAt(before, a), to = up ? 1 : progressAt(after, fell ? here : a), fill = h('i');
    let seen = false; const paint = (k: number) => (fill.style.width = `${(from + (to - from) * k) * 100}%`); paint(0); frames(() => { if (!fill.isConnected) return !seen; seen = true; const k = ease(T.road + 0.3, 0.9); paint(k); return k < 1; });
    const text = up ? (save.arenas.includes(next!.id) ? t('result.back', { name: nameOf(next!) }) : t('result.newArena', { name: nameOf(next!) })) : fell ? t('result.down', { name: nameOf(here) }) : next ? t('arena.next', { n: next.trophies - after, name: nameOf(next) }) : t('arena.top'), soft = lossRun > SOFT.after && delta < 0;
    return h('section', `rpart rroad${delta < 0 ? ' down' : ''}${up ? ' up' : ''}`, kit('cup', 'rcup'), h('div', 'rgain', h('small', '', t('result.rating')), h('div', '', run(before, after, T.road, String), h('em', '', `${delta < 0 ? '−' : delta ? '+' : '±'}${Math.abs(delta)}`))), diorama(up ? next! : here, true), h('div', 'rway', h('span', 'abar', fill), h('small', '', text), soft ? h('small', 'rsoft', t('result.softer')) : null));
  })(); part(road, T.road);

  /** What was earned. The chest can be tapped, and the big button opens it too. */
  const chest = prize ? button(`ritem rchest t-${prize.tier}`, () => { if (at === 'show') finish(); else open(); }, h('i', 'gray'), chestPicture(prize.tier, 104, { charge: 0.35 }).el, h('small', '', t(`shop.tier.${prize.tier}`))) : null;
  const haul = voided ? null : part(h('section', 'rpart rhaul', h('h2', '', t('result.reward')), h('div', 'ritems', h('div', 'ritem', kit('coin'), run(0, earn + extra, T.haul, (n) => `+${n}`, true), h('small', extra ? 'rbonus' : '', extra ? t(`result.bonus${day!.wins}`) : t('result.coinsWon'))), chest)), T.haul);

  /** What is almost within reach: the next upgrade and today's wins. After a few losses in a row, a calm way out instead. */
  const near = (() => {
    if (lossRun >= SOFT.after) return h('section', 'rpart rnear rbreath', h('div', 'rn', h('b', '', t('result.breather', { n: lossRun })), h('small', '', t('result.breatherText'))), button('btn mini go', () => leave(practice)(), t('result.breatherGo')));
    const u = nextUpgrade(), task = day?.done[0]; if (!u && !task) return null; const bar = h('i'); if (u) bar.style.width = `${(u.copies ? u.share : 1) * 100}%`;
    return h('section', `rpart rnear${u && !u.copies && !u.coins ? ' ready' : ''}`, task ? kit('i-today') : portrait(u!.card, 42, 42), h('div', 'rn', h('b', '', task ? t('result.taskDone', { task: taskText(task) }) : ((name) => (!u!.copies && !u!.coins ? t('result.ready', { card: name }) : !u!.copies ? t('result.coinsTo', { card: name, n: u!.coins }) : t(u!.copies === 1 ? 'result.copies1' : 'result.copies', { card: name, n: u!.copies })))(t(`card.${u!.card}.name`))), task ? null : h('span', 'tbar', bar)), day ? winDrops(todayNow().wins, day.bonus ? day.wins - 1 : -1) : null);
  })(); if (near) part(near, T.haul + 0.35);

  // ---- further down: how the battle went
  const maxT = Math.max(1, ...stats.map((s) => s[1].tiles)), maxD = Math.max(1, ...stats.map((s) => s[1].damage));
  const cell = (v: number, max: number) => { const c = h('span', 'cell', h('b', '', String(Math.round(v)))), i = h('i'); i.style.width = (v / max) * 100 + '%'; c.append(i); return c; };
  const rows = stats.map(([c, s]) => h('div', 'trow', h('span', 'tc', portrait(c, 30, 30), t(`card.${c}.name`)), h('span', 'num', String(s.played)), cell(s.tiles, maxT), cell(s.damage, maxD)));
  const more = h('div', 'rbody', liveCanvas(300, 40, (g, cw, ch, time) => { const d = ch / 40; drawTug(g, 5 * d, 4 * d, cw - 10 * d, ch - 11 * d, { share: result.share, time, you: pal[0], foe: pal[1], text: [ground, 100 - ground] }); }),
    rated ? h('div', 'facts', fact(svg(STAT_ICON.interval), clock, t('result.time')), fact(kit('i-swords'), String(sent), t('result.units')), fact(kit('meter'), String(Math.round(match.players[0].energySpent)), t('result.energy'))) : null,
    mvp ? h('section', 'mvp', portrait(mvp[0], 64, 64), h('div', '', h('span', 'tag', t('result.mvp')), h('h3', '', t(`card.${mvp[0]}.name`)), h('p', '', t('result.mvpLine', { tiles: mvp[1].tiles, damage: Math.round(mvp[1].damage) })))) : null,
    h('section', '', h('h2', '', t('result.graph')), graph(match.history, Math.round(match.time), end.online?.foe ?? t('result.bot'))), h('section', 'spent', kit('meter'), h('span', '', t('result.energy')), h('b', '', `${match.players[0].energySpent} : ${match.players[1].energySpent}`)),
    stats.length ? h('section', 'table', h('div', 'trow th', h('span', '', t('result.card')), h('span', 'num', t('result.played')), h('span', '', t('result.tiles')), h('span', '', t('result.damage'))), ...rows) : null);
  const down = button('rmore', () => scroll.scrollTo({ top: scroll.scrollTop > 40 ? 0 : first.offsetHeight - 30, behavior: calm ? 'auto' : 'smooth' }), t('result.details'), kit('i-fwd3'));
  const foot = h('div', 'rfoot'), first = h('div', 'rfirst', title, h('div', 'rparts', panel, road, haul, near), down), scroll = h('div', 'rscroll', first, more), sky = h('canvas', 'rsky');
  const m = modal(`results ${kind}`, backdrop(kind), sky, scroll, foot), leave = (then: () => void) => () => { feedback.hush(); m.close(); then(); };

  // ---- one button that always goes on
  let at: Stage = 'show'; const go = (s: Stage) => { at = s; m.root.dataset.stage = s; }, air = scenery(sky, w, pal[0]);
  const cont = button('btn go rcont', () => { if (at === 'show') finish(); else if (at === 'ready' && prize) open(); else if (at !== 'open') leave(home)(); }, t('result.cont'));
  const more2 = button('btn plain ragain', leave(again), t(end.online?.kind === 'friend' ? (end.online.known ? 'online.back' : 'tabs.friends') : 'result.again')); foot.append(more2, cont);
  const finish = () => { if (at !== 'show') return; clearTimeout(timer); skip = Math.max(skip, 99); m.root.classList.add('shown'); air.light(); go(prize ? 'ready' : 'done'); if (prize) feedback.play(({ common: 'reveal', rare: 'revealRare', epic: 'revealEpic', legendary: 'openLegendary' } as const)[prize.tier]); };
  const open = () => { if (at !== 'ready' || !prize) return; const got = claimPrize(prize.id); go('open'); if (!got) { go('done'); return; } openChest(got.tier, got.loot, () => received(got.loot), true); };
  const received = (loot: Loot) => { feedback.play('coin'); haul?.classList.add('got'); haul?.replaceChildren(h('h2', '', t('result.received')), h('div', 'ritems', ...loot.cards.map((l, i) => { const e = h('div', 'wl', cardEl(l.card), h('b', '', t('shop.copies', { n: l.copies }))); e.style.setProperty('--i', String(i)); return e; }), h('div', 'wl coinsw', coins(`+${loot.coins + earn + extra}`), gems(`+${loot.gems}`)))); go('done'); };
  first.addEventListener('pointerdown', (e) => { if (at === 'show' && now() > 0.5 && !(e.target as HTMLElement).closest('button')) finish(); });

  go('show'); feedback.play(kind); feedback.buzz(w === 0 ? [40, 60, 90] : 40); window.setTimeout(() => { if (m.root.isConnected && !m.root.style.pointerEvents) feedback.scene(w === 0 ? 'glory' : 'dusk'); }, FANFARE_LENGTH[kind] * 1000);
  const timer = window.setTimeout(() => { if (m.root.isConnected) finish(); }, T.end * 1000); if (calm) finish(); else window.setTimeout(() => { if (m.root.isConnected) air.light(); }, 350);
}
/** Battles whose coins and record were already written down. */
const settled = new Set<string>();

interface Bit { x: number; y: number; vx: number; vy: number; g: number; r: number; a: number; va: number; f: number; life: number; max: number; c: string; back: string; paper: boolean }
/** What is in the air: one shower of confetti and then slow gold dust for a win, a few drifting sparks otherwise. */
function scenery(cv: HTMLCanvasElement, winner: number | null, pal: { light: string; base: string; dark: string }) {
  const calm = save.reducedMotion, bits: Bit[] = []; let time = 0, on = false, seen = false;
  const papers: [string, string][] = [['#ffd84d', '#c98a10'], [pal.base, pal.dark], ['#fff6df', '#cbb99a']];
  const add = (b: Partial<Bit> & { x: number; y: number; c: string }) => { if (bits.length < 130) { const life = b.life ?? 1; bits.push({ vx: 0, vy: 0, g: 0, r: 3, a: Math.random() * 6.3, va: Math.random() * 8 - 4, f: Math.random() * 6.3, back: b.c, paper: false, ...b, life, max: life }); } };
  frames((dt) => {
    if (!cv.isConnected) return !seen; seen = true; if (document.querySelector('.chestopen')) return true; const D = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight; if (cv.width !== Math.round(W * D)) cv.width = Math.round(W * D); if (cv.height !== Math.round(H * D)) cv.height = Math.round(H * D);
    const g = cv.getContext('2d')!; time += dt; g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); if (calm) return true;
    if (winner === 0) { if (on && Math.random() < dt * 7) add({ x: Math.random() * W, y: H * (0.3 + Math.random() * 0.7), vx: Math.random() * 12 - 6, vy: -12 - Math.random() * 18, r: 0.9 + Math.random() * 1.5, c: '#ffe08a', life: 3.4 }); }
    else if (Math.random() < dt * 6) add({ x: Math.random() * W, y: -6, vx: Math.random() * 14 - 7, vy: 22 + Math.random() * 26, r: 0.9 + Math.random() * 1.6, c: winner === 1 ? '#b4c1ea' : '#cfe6ff', life: 11 });
    let n = 0; for (const b of bits) {
      b.life -= dt; if (b.life <= 0 || b.y > H + 20) continue; bits[n++] = b; b.vy += b.g * dt; const drag = Math.exp(-dt * (b.paper ? 1.5 : 0.3)); b.vx *= drag; b.vy *= drag; b.x += (b.vx + (b.paper ? Math.sin(time * 2.4 + b.f) * 26 : 0)) * dt; b.y += b.vy * dt; b.a += b.va * dt; b.f += dt * 7; g.globalAlpha = Math.min(1, (b.life / b.max) * 3, b.paper ? 1 : (b.max - b.life) * 2) * (b.paper ? 1 : 0.65);
      if (b.paper) { const s = Math.cos(b.f); g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.scale(1, s); g.fillStyle = s > 0 ? b.c : b.back; g.fillRect(-b.r, -b.r * 0.55, b.r * 2, b.r * 1.1); g.restore(); }
      else { g.fillStyle = b.c; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fill(); }
    } bits.length = n; g.globalAlpha = 1; return true;
  });
  return { light: () => { if (on) return; on = true; if (winner !== 0 || calm) return; const W = cv.clientWidth, H = cv.clientHeight; for (const s of [0, 1]) for (let i = 0; i < 36; i++) { const [c, back] = papers[i % papers.length]; add({ x: s ? W + 6 : -6, y: H * 0.6, vx: (s ? -1 : 1) * (140 + Math.random() * 460), vy: -320 - Math.random() * 600, g: 300, c, back, paper: true, r: 3.5 + Math.random() * 3.5, life: 3.5 + Math.random() * 1.5 }); } } };
}
