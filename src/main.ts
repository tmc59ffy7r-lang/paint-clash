import '@fontsource-variable/rubik/index.css';
import '@fontsource/luckiest-guy/latin-400.css';
import './ui/style.css';
import './ui/kit.css';
import './ui/lux.css';
import './ui/stage.css';
import './ui/shop.css';
import './ui/launch.css';
import './ui/premium.css';
import './ui/results.css';
import './ui/studio.css';
import { paintCards } from './ui/cardArt';
import { CARD_IDS, CONFIG } from './data';
import { t } from './text';
import { BattleScreen, getView, type Setup } from './ui/battleScreen';
import { vista } from './ui/vista';
import { battleTab } from './ui/battleTab';
import { cardsTab, unveiled, leftCards } from './ui/cardsTab';
import { button, coins, gems, feedback, h, ICON, kit, modal, palettes, short, svg, toast } from './ui/dom';
import { friendsTab } from './ui/friendsTab';
import { finishSignIn, rematch, searchGlobal, social, startNet, useLink } from './ui/online';
import { readBack } from './ui/google';
import { readLink } from './ui/share';
import { backButton, canInstall, install, installChanged, startInstall, welcome } from './ui/install';
import { versus } from './ui/versus';
import { net } from './net/client';
import { showResults } from './ui/results';
import { dailyReady } from './ui/rewards';
import { canUpgrade, keepSafe, persist, resetSave, save } from './ui/save';
import { profileTab } from './ui/profileTab';
import { shopTab } from './ui/shopTab';
import { ceremony } from './ui/ceremony';
import { arenaRoad } from './ui/arenaRoad';
import { homeArena, setStage, stageArena, syncArenas, takeFanfare, trophies } from './ui/arenas';
import { arenaById, type Arena } from './data/arenas';
import { applyKit } from './ui/kit';
import { showIntro } from './ui/intro';
import { tutorialScript } from './ui/tutorial';
import { launch, relaunch, sweep } from './ui/launch';
import { fitScreen } from './ui/fit';
import { movingSheet } from './ui/moving';
import { graduate } from './ui/graduate';
import shop from './data/shop.json';

const app = document.getElementById('app')!;
type Tab = 'shop' | 'cards' | 'battle' | 'friends' | 'profile';
const TABS: Tab[] = ['shop', 'cards', 'battle', 'friends', 'profile'];
let tab: Tab = 'battle';
const pages: Record<Tab, HTMLElement> = { shop: h('div', 'pane'), cards: h('div', 'pane'), battle: h('div', 'pane'), friends: h('div', 'pane'), profile: h('div', 'pane') };
const track = h('div', 'track', ...TABS.map((k) => pages[k])), purse = button('purse', () => toShelf('coinsat')), jewels = button('purse', () => toShelf('gemsat')), rate = button('purse rate', () => go('profile')), nav = h('nav', 'nav');
const sky = h('div', 'sky');
const shell = h('div', 'shell', sky, h('header', 'top', purse, jewels, rate), h('div', 'view', track), nav);

function drawSky(): void { sky.replaceChildren(vista()); }
{ let wait = 0, was = innerWidth + innerHeight; window.addEventListener('resize', () => { clearTimeout(wait); wait = window.setTimeout(() => { if (Math.abs(innerWidth + innerHeight - was) > 90) { was = innerWidth + innerHeight; drawSky(); } }, 300); }); }
function applySettings(): void {
  applyKit(); feedback.volumes(save.music, save.sfx); feedback.vibration = save.vibration; document.body.classList.toggle('calm', save.reducedMotion);
  const [a, b] = palettes(), s = document.documentElement.style; const place = homeArena().id + a.base; if (stageArena() === homeArena() && sky.dataset.pal !== place) { sky.dataset.pal = place; drawSky(); }
  for (const [k, p] of [['you', a], ['bot', b]] as const) { s.setProperty(`--${k}`, p.base); s.setProperty(`--${k}-l`, p.light); s.setProperty(`--${k}-d`, p.dark); s.setProperty(`--${k}-floor`, p.floor); s.setProperty(`--${k}-deep`, p.deep); }
}
function refresh(): void {
  syncArenas(); if (sky.dataset.arena !== homeArena().id) { sky.dataset.arena = homeArena().id; applySettings(); }
  const keep = Object.fromEntries(TABS.map((k) => [k, pages[k].firstElementChild?.scrollTop ?? 0]));
  pages.shop.replaceChildren(shopTab(refresh)); pages.battle.replaceChildren(battleTab({ refresh, play: () => play(), how: howToPlay, settings, shelf: toShelf, go, road })); pages.cards.replaceChildren(cardsTab(refresh)); drawFriends();
  for (const k of TABS) pages[k].firstElementChild!.scrollTop = keep[k];
  purse.replaceChildren(coins(short(save.coins)), h('i', 'plus', '+')); purse.setAttribute('aria-label', t('home.coins', { n: save.coins })); jewels.replaceChildren(gems(short(save.gems)), h('i', 'plus', '+')); jewels.setAttribute('aria-label', t('home.gems', { n: save.gems })); rate.replaceChildren(h('span', 'coins cups', kit('cup', 'ico'), h('b', '', short(trophies())))); rate.setAttribute('aria-label', t('home.rating'));
  go(tab);
}
const fresh = () => { if (!app.querySelector('.battle')) refresh(); };
function drawFriends(): void { const typing = pages.friends.contains(document.activeElement) && document.activeElement?.tagName === 'INPUT', top = pages.friends.firstElementChild?.scrollTop ?? 0; if (!pages.profile.contains(document.activeElement) || document.activeElement?.tagName !== 'INPUT') pages.profile.replaceChildren(profileTab(refresh, settings, howToPlay)); pages.friends.replaceChildren(friendsTab()); pages.friends.firstElementChild!.scrollTop = top; if (typing) pages.friends.querySelector('input')?.focus(); const n = social.incoming.length; nav.children[TABS.indexOf('friends')]?.setAttribute('data-n', n ? String(n) : ''); const ups = CARD_IDS.filter(canUpgrade).length, tab = nav.children[TABS.indexOf('cards')]; const news = Object.keys(save.news).length; tab?.classList.toggle('gotup', !news); tab?.setAttribute('data-n', news || ups ? String(news || ups) : ''); /* red: new cards, green: upgrades */ const free = dailyReady() ? 1 : 0, stall = nav.children[TABS.indexOf('shop')]; stall?.classList.add('gotup'); stall?.setAttribute('data-n', free ? String(free) : ''); }
/** Opens the shop with one of its things in the middle of the screen, lit up for a moment. */
function toShelf(cls: string): void {
  go('shop'); const page = pages.shop.firstElementChild as HTMLElement, at = page.querySelector<HTMLElement>(`.${cls}`); if (!at) return;
  const a = at.getBoundingClientRect(), p = page.getBoundingClientRect(); page.scrollTop += a.top - p.top - Math.max(8, (p.height - a.height) / 2); // at once: a glide can be cut short by a redraw
  at.classList.remove('found'); void at.offsetWidth; at.classList.add('found'); setTimeout(() => at.classList.remove('found'), 2400);
}
/** Set while a finger is dragging the pages. */
let dragging = false, settling = 0; const waiting = new Set<() => void>();
/** News from outside redraws whole pages; in the middle of a slide that would be felt, so it waits for the end. */
const calmly = (fn: () => void) => { if (dragging || settling) waiting.add(fn); else fn(); };
/** Puts the row of pages on the current one, `off` pixels aside. */
const place = (off = 0) => { track.style.transform = `translate3d(calc(${(-TABS.indexOf(tab) * 100) / TABS.length}% + ${off}px),0,0)`; };
/** Waking a page and putting others to sleep is work, so it waits until nothing moves. */
function settle(): void { clearTimeout(settling); settling = 0; if (dragging) return; TABS.forEach((k) => { pages[k].toggleAttribute('data-idle', k !== tab); pages[k].toggleAttribute('inert', k !== tab); }); const now = [...waiting]; waiting.clear(); now.forEach((fn) => fn()); }
/** How much wider the open tab is than the others: `.tab.on` in stage.css. */
const WIDE = 1.62;
/** The bar takes its new shape at once and its tabs glide there, so nothing is laid out again while the pages move. */
function glide(from: number, to: number): void {
  const unit = nav.clientWidth / (TABS.length - 1 + WIDE), mid = (k: number, on: number) => (k + 0.5 + (k > on ? WIDE - 1 : k === on ? (WIDE - 1) / 2 : 0)) * unit;
  [...nav.children].forEach((c, k) => { const d = mid(k, from) - mid(k, to); if (Math.abs(d) > 0.5) c.animate({ transform: [`translateX(${d}px)`, 'none'] }, { duration: 260, easing: 'cubic-bezier(.22,.72,.2,1)' }); });
}
function go(next: Tab, ms = 400): void {
  const moved = next !== tab, off = moved && tab === 'cards' && leftCards(); if (moved && !save.reducedMotion && !shell.classList.contains('away')) glide(TABS.indexOf(tab), TABS.indexOf(next)); tab = next; if (shell.dataset.tab !== tab) shell.dataset.tab = tab; if (tab === 'cards' && !app.querySelector('.battle')) unveiled(refresh);
  [...nav.children].forEach((c, k) => { c.classList.toggle('on', TABS[k] === tab); });
  if (off) setTimeout(refresh, ms + 80); // once the pages stand still
  if (dragging) return; place();
  if (moved && !save.reducedMotion) { track.style.transitionDuration = `${ms}ms`; clearTimeout(settling); settling = window.setTimeout(settle, ms + 40); } else if (!settling) settle();
}
for (const k of TABS) { const b = button('tab', () => { if (tab !== k) feedback.play('tap'); go(k); }, kit(`n-${k}`), h('span', '', t(`tabs.${k}`))); b.dataset.go = k; b.setAttribute('aria-label', t(`tabs.${k}`)); nav.append(b); }
// Swipe between tabs. The page follows the finger, but only once the stroke is clearly sideways; anything smaller, or a stroke that begins up or down, moves nothing at all.
{ const START = 14; let x0 = 0, y0 = 0, id = -1, trail: [number, number][] = [];
  const width = () => track.parentElement!.clientWidth;
  const back = (ms: number) => { track.classList.remove('held'); track.style.transitionDuration = `${ms}ms`; void track.offsetWidth; place(); clearTimeout(settling); settling = window.setTimeout(settle, ms + 40); };
  track.addEventListener('pointerdown', (e) => { if (dragging) return; if (!e.isPrimary) { id = -1; return; } x0 = e.clientX; y0 = e.clientY; id = (e.target as HTMLElement).closest('input') ? -1 : e.pointerId; trail = [[e.timeStamp, e.clientX]]; }); // starts the trail too: a quick flick on a busy phone may bring a single move
  window.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return; const dx = e.clientX - x0, dy = e.clientY - y0;
    if (!dragging) { if (Math.hypot(dx, dy) < START) return; if (Math.abs(dx) < Math.abs(dy) * 1.7) { id = -1; return; } dragging = true; clearTimeout(settling); settling = 0; x0 += Math.sign(dx) * START; track.classList.add('held'); }
    const d = e.clientX - x0, i = TABS.indexOf(tab), end = (d > 0 && i === 0) || (d < 0 && i === TABS.length - 1); place(end ? d * 0.22 : Math.max(-width(), Math.min(width(), d))); // the last page gives a little and no more
    trail.push([e.timeStamp, e.clientX]); while (trail.length > 2 && e.timeStamp - trail[0][0] > 90) trail.shift();
  }, { passive: true });
  const drop = (e: PointerEvent, cancelled: boolean) => {
    if (e.pointerId !== id) return; id = -1; if (!dragging) return; dragging = false; const d = e.clientX - x0, w = width(), first = trail[0], last = trail[trail.length - 1], rested = e.timeStamp - last[0] > 110, speed = !cancelled && !rested && last[0] > first[0] ? (last[1] - first[1]) / (last[0] - first[0]) : 0; // px per ms, of the finger's last stretch
    // A flick is enough, and a page pulled back again stays.
    const flick = Math.abs(speed) > 0.28 && Math.abs(d) > 24, want = cancelled ? 0 : flick ? (Math.sign(speed) === Math.sign(d) ? -Math.sign(d) : 0) : Math.abs(d) > w * 0.33 ? -Math.sign(d) : 0, next = want ? TABS[TABS.indexOf(tab) + want] : undefined;
    const ms = Math.round(Math.max(200, Math.min(400, (next ? w - Math.abs(d) : Math.abs(d)) / Math.max(0.9, Math.abs(speed)) + 90)));
    if (next) { track.classList.remove('held'); void track.offsetWidth; feedback.play('tap'); go(next, save.reducedMotion ? 0 : ms); } else back(save.reducedMotion ? 0 : ms);
    const eat = (c: Event) => { c.stopPropagation(); c.preventDefault(); }; window.addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => window.removeEventListener('click', eat, true), 60); // the stroke is not also a tap
  };
  window.addEventListener('pointerup', (e) => drop(e, false)); window.addEventListener('pointercancel', (e) => drop(e, true)); }

function show(screen: HTMLElement | null): void { if (!screen) current = null; app.querySelector('.battle')?.remove(); shell.classList.toggle('away', !!screen); shell.toggleAttribute('data-idle', !!screen); if (screen) app.append(screen); else { stage(null); feedback.scene('menu'); refresh(); setTimeout(celebrate, 350); } }
/** Dresses the whole game for the arena of a battle, or for home again. */
function stage(a: Arena | null): void { setStage(a); applySettings(); }
/** A new arena is shown once, as soon as nothing else is going on. */
let soon = 0, seen: string[] = [];
function celebrate(): void { clearTimeout(soon); if (!save.fanfare.length || app.querySelector('.battle')) return; if (tab !== 'battle' || document.querySelector('.modal, .launch')) { soon = window.setTimeout(celebrate, 500); return; } seen = save.fanfare.slice(); const f = takeFanfare(); if (f) ceremony(f.arena, f.cards, () => { seen = []; refresh(); road(); }); }
/** An online battle begins: the arena screens make room. A celebration that was cut short comes back after the battle. */
function clear(): void { if (app.querySelector('.modal.rise')) { save.fanfare = [...seen, ...save.fanfare.filter((a) => !seen.includes(a))]; persist(); } seen = []; app.querySelectorAll('.modal.intro, .modal.welcome, .modal.rise, .modal.road').forEach((e) => e.remove()); }
function road(): void { arenaRoad({ practice: (a) => { save.mode = 'bot'; persist(); play({ arena: a, difficulty: save.difficulty, ranked: false }); }, close: refresh }); }
/** An easy battle against the bot with nothing at stake. */
const warmUp = (): void => play({ arena: homeArena(), difficulty: 'easy', ranked: false });
let current: BattleScreen | null = null;
/** Back to the home screen, whichever tab the battle was started from. */
function home(): void { tab = 'battle'; show(null); }
/** "again" is what the button after the battle does. */
function play(on: Setup = { arena: homeArena(), difficulty: save.difficulty, ranked: false }): void {
  const level = on.difficulty, count = async (won: boolean | null) => (on.ranked ? (await net.ask<{ delta: number; run?: number }>('botresult', { won }).catch(() => null)) : null);
  setStage(on.arena); applySettings();
  const s = current = new BattleScreen(level, (end) => {
    // Walking out of a battle that counts is a loss, like against a person.
    if (!end) { void count(false).then((r) => { show(null); if (r?.delta) toast(t('online.lostTrophies', { n: -r.delta })); }); return; }
    const w = end.result.winner; void count(w === null ? null : w === 0).then((r) => showResults({ ...end, trophies: r?.delta, run: r?.run }, () => { if (on.ranked) { show(null); searchGlobal(); } else play(on); }, home, warmUp));
  });
  const v = versus({ kind: 'bot', you: { name: net.me?.name ?? t('hud.you'), sub: t('versus.ready') }, foe: { name: t('hud.bot', { level: t(`battle.difficulty.${level}`) }), sub: t('versus.bot'), bot: true }, deck: save.deck, sec: 4.6, ready: getView() });
  // The menu stays until the doors have closed over it.
  setTimeout(() => { if (current !== s) return; show(s.root); void s.start(v); }, save.reducedMotion ? 0 : 340);
}
/** The guided introduction, then a playable lesson. Runs on first launch and from "How to play". */
function howToPlay(): void { showIntro(() => tutorial(), () => guideSeen(), !save.tutorialDone); }
function guideSeen(): number { const paid = save.tutorialDone ? 0 : shop.rewards.tutorial; save.guide = CONFIG.guideVersion; save.tutorialDone = true; save.coins += paid; persist(); show(null); return paid; }
function tutorial(): void {
  // Leaving early goes straight home. Only a lesson played to its end is celebrated.
  let completed = false; const done = () => { if (completed) save.learned = true; const paid = guideSeen(); if (!completed) return; feedback.scene('off'); go('battle'); graduate(paid, () => sweep(() => { app.querySelector('.modal.grad')?.remove(); feedback.scene('menu'); })); };
  const s = current = new BattleScreen('easy', done, tutorialScript(() => (completed = true))); show(s.root); void s.start();
}
function settings(): void {
  const toggle = (key: 'vibration' | 'reducedMotion' | 'colorblind', label: string) => { const b = button(`switch${save[key] ? ' on' : ''}`, () => { save[key] = !save[key]; persist(); applySettings(); b.classList.toggle('on', save[key]); b.setAttribute('aria-checked', String(save[key])); feedback.play('tap'); if (key === 'vibration') feedback.buzz(30); if (key === 'colorblind') refresh(); }, h('i')); b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', String(save[key])); b.setAttribute('aria-label', t(label)); return h('div', 'set', h('span', '', t(label)), b); };
  const slider = (key: 'music' | 'sfx', label: string) => { const i = h('input', 'vol') as HTMLInputElement; i.type = 'range'; i.min = '0'; i.max = '100'; i.step = '5'; i.value = String(Math.round(save[key] * 100)); i.setAttribute('aria-label', t(label)); const show = () => i.style.setProperty('--p', i.value + '%'); show(); i.addEventListener('input', () => { save[key] = Number(i.value) / 100; feedback.unlock(); feedback.volumes(save.music, save.sfx); show(); }); i.addEventListener('change', () => { persist(); if (key === 'sfx') feedback.play('ready'); }); return h('div', 'set', h('span', '', t(label)), i); };
  let sure = false; const reset = button('btn plain danger', () => { if (!sure) { sure = true; reset.textContent = t('settings.resetSure'); return; } resetSave(); applySettings(); m.close(); refresh(); }, t('settings.reset'));
  const m = modal('small', h('div', 'sheet', button('x', () => m.close(), svg(ICON.close)), h('h2', '', t('settings.title')), slider('music', 'settings.music'), slider('sfx', 'settings.sfx'), toggle('vibration', 'settings.vibration'), toggle('reducedMotion', 'settings.motion'), toggle('colorblind', 'settings.colors'), canInstall() ? button('btn go', () => { m.close(); void install(); }, t('install.button')) : null, button('btn plain', () => { m.close(); howToPlay(); }, t('settings.tutorial')), button('btn plain', () => { m.close(); movingSheet(); }, t('moving.title')), reset));
  m.root.addEventListener('click', (e) => { if (e.target === m.root) m.close(); });
}

async function boot(): Promise<void> {
  let loaded = () => {}; const opening = new Promise<void>((r) => (loaded = r));
  const invited = location.hash.length > 1; // the link is taken out of the address bar further down
  document.title = CONFIG.gameName; document.documentElement.lang = t('lang'); document.documentElement.dir = t('dir');
  applySettings(); const opened = launch(opening, true); paintCards(); feedback.scene('menu'); feedback.unlock();
  await Promise.race([Promise.all([document.fonts.load('900 20px "Rubik Variable"'), document.fonts.load('600 20px "Rubik Variable"')]), new Promise((r) => setTimeout(r, 1500))]);
  document.body.append(h('div', 'turn', t('install.turn'))); fitScreen(); startInstall(); app.append(shell); refresh(); installChanged.add(() => calmly(fresh));
  social.changed.add(() => calmly(drawFriends)); keepSafe(() => { applySettings(); if (!app.querySelector('.battle, .modal')) refresh(); });
  startNet({
    refresh: () => calmly(fresh), hold: (on) => current?.hold(on), bot: () => play({ arena: homeArena(), difficulty: homeArena().bot, ranked: true }), friends: () => go('friends'),
    play: (game) => {
      current?.abandon(); clear(); const { kind, foe, arena } = game.session.start; stage(arenaById(arena) ?? homeArena());
      const s = current = new BattleScreen('normal', (end) => { if (!end) { home(); return; } showResults(end, () => { show(null); if (kind === 'global') { if (net.possible) searchGlobal(); else play(); } else { go('friends'); rematch(foe); } }, home, warmUp); }, undefined, game);
      s.root.classList.add('net'); show(s.root); void s.start();
    },
  });
  // Invitation links: read the token, then take it out of the address bar.
  const link = () => { const g = readBack(location.hash); if (g) { history.replaceState(null, '', location.pathname + location.search); finishSignIn(g); return; } const l = readLink(location.hash); if (!l) return; history.replaceState(null, '', location.pathname + location.search); useLink(l); }; window.addEventListener('hashchange', link); link();
  // Phones differ in which part of a touch may start sound, so every part tries. Leaving the app stops the music, coming back starts it again.
  for (const k of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(k, () => feedback.unlock(), { passive: true, capture: true });
  document.addEventListener('visibilitychange', () => (document.hidden ? feedback.suspend() : feedback.unlock())); window.addEventListener('pageshow', () => feedback.unlock());
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  backButton(() => {
    const top = [...app.querySelectorAll<HTMLElement>('.modal.on')].pop(); if (top) { top.querySelector<HTMLElement>('.x')?.click(); return true; }
    if (app.querySelector('.battle')) { app.querySelector<HTMLElement>('.kpause')?.click(); return true; }
    if (tab !== 'battle') { go('battle'); return true; } return false;
  });
  net.onPush((m) => { if (m.t === 'me' && syncArenas() && !app.querySelector('.battle')) { refresh(); celebrate(); } }); loaded(); await opened; relaunch(() => !!app.querySelector('.battle, .modal') || (document.activeElement?.tagName === 'INPUT'));
  const first = () => { if (save.guide < CONFIG.guideVersion) howToPlay(); }; if (invited) first(); else welcome(first); celebrate();
}
void boot();
