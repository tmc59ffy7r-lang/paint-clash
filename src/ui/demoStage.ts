import { CARDS, type CardId } from '../data';
import type { BattleView } from '../render3/battleView';
import { Demo, filmOf, sceneOf, special, type Chapter, type Lineup, type Scene } from '../sim/demo';
import { DT } from '../sim/match';
import type { SimEvent } from '../sim/types';
import { t } from '../text';
import { getView } from './battleScreen';
import { button, feedback, frames, h, palettes } from './dom';
import { stageArena } from './arenas';
import { save } from './save';

/** How many arena tiles fit across the little stage. */
const WIDE = 11.5, HIGH = 9.6;
/** One chapter of the film. */
interface Entry { film: Chapter; scene: Scene; title: string; text: string; tone: '' | 'up' | 'down' }

const who = (l: Lineup[]) => l.map((q) => (q.n > 1 ? `${q.n} x ` : '') + t(`card.${q.card}.name`)).join(' + ');

/**
 * The bottom of a card screen: one short film that plays once by itself. The card in action, a second power if it has one, a card it beats and
 * a card that beats it. Every chapter is a real fight on its own private Match, started just before it gets interesting, so what you see is what happens in battle.
 */
export function demoSection(card: CardId): { root: HTMLElement; start(owner: HTMLElement): void } {
  const cap = h('div', 'dcap'), host = h('div', 'dhost'), verdict = h('div', 'dverdict'), names = h('div', 'dnames', h('span', 'you'), h('span', 'foe')), stage = h('div', 'dstage', host, names, cap, verdict);
  let at = -1, demo: Demo | null = null, view: BattleView | null = null, acc = 0, rest = 0, shown = false, /** Played to the end: waits for "again". */ over = false, capT = 0, seen = new Set<string>();
  const name = (c: CardId) => t(`card.${c}.name`);
  const entries: Entry[] = filmOf(card).map((film) => {
    const o = film.other!, scene = sceneOf(card, film);
    if (film.part === 'weak') return { film, scene, title: t('demo.weakTo', { name: name(o) }), text: t(`why.${o}>${card}`), tone: 'down' };
    if (film.part === 'strong') return { film, scene, title: t('demo.strongTo', { name: name(o) }), text: t(`why.${card}>${o}`), tone: 'up' };
    return { film, scene, title: t(`demo.${film.part}`), text: t(`demo.${film.part === 'extra' ? 'more' : 'special'}.${card}`), tone: '' };
  });
  const steps = entries.map(() => h('i')), title = h('h4'), text = h('p'), words0 = h('div', 'dtext', title, text), veil = h('div', 'dveil'), again = button('dagain', () => { feedback.play('tap'); play(0); }, h('i'), t('demo.again')); stage.append(veil, again);
  const root = h('section', 'demo', stage, h('div', 'dsteps', ...steps), words0);

  /** Seconds the chapter title still covers the stage. */ let hold = 0;
  const caption = (key: string, text: string, sec = 1.5, force = false) => { if (!force && (seen.has(key) || capT > 0.5)) return; seen.add(key); cap.textContent = text; cap.classList.add('on'); capT = sec; };
  let camY = 13.6;
  const play = (i: number) => {
    at = i; const e = entries[at]; demo = new Demo(e.scene, 1); acc = 0; rest = 0; shown = over = false; capT = 0; seen = new Set(); again.classList.remove('on');
    steps.forEach((q, k) => q.style.setProperty('--p', k < at ? '1' : '0')); title.textContent = veil.textContent = e.title; text.textContent = e.text; words0.className = `dtext ${e.tone}`; veil.classList.toggle('on', at > 0); hold = at > 0 ? 0.75 : 0; verdict.className = 'dverdict'; cap.classList.remove('on'); names.classList.toggle('on', !!e.tone);
    (names.firstChild as HTMLElement).textContent = who(e.scene.mine); (names.lastChild as HTMLElement).textContent = who(e.scene.foe);
    if (!view) return; const m = demo.match;
    if (e.film.from > 0) { while (m.time < e.film.from) demo.step(); m.events = m.units.map((unit) => ({ type: 'spawn' as const, unit })); } // skips the walk
    view.begin(m); view.handle(m.events, m); m.events = []; aim(0);
    view.frame(m, 0, 0, 1); // the stage is shared by all cards: never leave the last picture of the one before on it
  };
  const words = (events: SimEvent[]) => { const part = entries[at].film.part; if (entries[at].tone || seen.has('special')) return; if (events.some((e) => special(card, e, part))) caption('special', entries[at].text, 2.6, true); };
  const finish = () => {
    shown = true; const e = entries[at], o = demo!.outcome; if (!e.tone) return;
    if (!o) return; const side = o.side, who1 = side === null ? '' : (side === 0 ? e.scene.mine : e.scene.foe).map((q) => q.card).filter((c) => CARDS[c].kind !== 'spell' || (side === 0) === (c === card))[0] ?? card, hp = side === null ? 0 : Math.round(o.hp[side] * 100);
    verdict.replaceChildren(h('b', '', side === null ? t('demo.draw') : t('demo.wins', { name: t(`card.${who1}.name`) })), h('span', '', side === null ? '' : hp ? t('demo.left', { n: hp }) : t('demo.held')));
    verdict.className = `dverdict on ${side === 0 ? 'you' : side === 1 ? 'foe' : ''}`;
  };
  return {
    root,
    start(owner) {
      void getView().then((v) => {
        if (!owner.isConnected) return; view = v; v.silent = true; v.setPalette(palettes(), save.colorblind ? 0.2 : 0.11, stageArena().id); v.reducedMotion = save.reducedMotion; v.fromSky = false;
        v.canvas.className = ''; host.append(v.canvas); fit(); play(0);
        frames((dt) => {
          if (!host.contains(v.canvas) || !owner.isConnected) { v.silent = false; return false; }
          if (!demo || owner.style.pointerEvents === 'none') return true;
          const box = stage.getBoundingClientRect(), app = owner.getBoundingClientRect(); if (box.bottom < app.top || box.top > app.bottom || box.right < app.left + 30 || box.left > app.right - 30) return true; // off screen: wait
          if (capT > 0) { capT -= dt; if (capT <= 0) cap.classList.remove('on'); }
          if (hold > 0) { hold -= dt; if (hold <= 0.2) veil.classList.remove('on'); v.frame(demo.match, dt, 0, 1); return true; }
          const f = entries[at].film; if (!over) steps[at].style.setProperty('--p', Math.min(1, (demo.match.time - f.from) / (f.to - f.from)).toFixed(3)); if (shown) steps[at].style.setProperty('--p', '1');
          if (over) { v.frame(demo.match, dt, 0, 1); return true; }
          const run = Math.min(dt, 0.05) * f.speed; acc += run - v.takeFreeze(run);
          while (acc >= DT) { acc -= DT; const ev = demo.step(); v.handle(ev, demo.match); words(ev); }
          if (!shown && (demo.outcome || demo.match.time >= f.to)) finish();
          if (shown) { rest += dt; if (rest > (entries[at].tone ? 1.4 : 0.2)) { if (at + 1 < entries.length) play(at + 1); else { over = true; verdict.className = 'dverdict'; again.classList.add('on'); } } }
          aim(dt); v.frame(demo.match, dt, run, acc / DT); return true;
        });
      });
    },
  };
  /** The camera follows the fight up and down, so nobody walks out of the picture. */
  function aim(dt: number): void {
    const v = view!, us = demo?.match.units.filter((u) => !u.dead) ?? [];
    if (us.length) { const ys = us.map((u) => u.y - 0.5), want = Math.max(9, Math.min(18, (Math.min(...ys) + Math.max(...ys)) / 2)); camY += (want - camY) * (dt ? 1 - Math.exp(-dt * 2.2) : 1); }
    v.focus(stage.clientWidth, stage.clientHeight, 9, camY, WIDE);
  }
  function fit(): void { stage.style.height = Math.round(Math.min((stage.clientWidth * HIGH) / WIDE, innerHeight <= 740 ? 180 : 268)) + 'px'; aim(0); }
}
