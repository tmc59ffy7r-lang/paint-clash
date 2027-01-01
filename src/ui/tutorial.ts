import { CARDS, type CardId } from '../data';
import { Match } from '../sim/match';
import type { Unit } from '../sim/types';
import { t } from '../text';
import type { BattleScreen, Script } from './battleScreen';
import { cardEl, feedback, h, svg } from './dom';
import { CHECK } from './graduate';
import { save } from './save';

/** What a lesson step does. A step with "place" freezes the arena until the player drops that card on the glowing circle. */
interface Step {
  tip?: string; number?: number;
  place?: { card: CardId; x: number; y: number };
  begin?: (s: BattleScreen) => void;
  /** Seconds since the step began (time runs only while nothing has to be placed). */
  until?: (sec: number) => boolean;
}
const STEPS = 5;
/** How far from the middle of the circle a drop still counts, in tiles. The card then lands exactly in the middle. */
const REACH = 2.6;
const HAND = '<path d="M22 66c-8-6-14-17-17-24-2-5 4-8 8-4l5 6V11c0-7 10-7 10 0v17c0-5 9-5 9 1 1-5 9-4 9 2 1-4 8-3 8 3 0 14 0 22-7 32z" fill="#fff" stroke="#1b0f29" stroke-width="4" stroke-linejoin="round"/>';

/** A real match on rails. Every move is shown first by a hand that drags the real card to the real spot, then the player does it. */
export function tutorialScript(completed: () => void): Script {
  const deck: CardId[] = ['bristle', 'bigBucket', 'needle', 'droplets', 'popper', 'sponge', 'fountain', 'paperPlane'];
  const match = new Match({ seed: 5, decks: [deck, deck.slice()], keepOrder: true, endless: true }), p = match.players[0];
  let tower: Unit | null = null, taken = 0;
  const give = (slot: number, card: CardId) => { if (p.hand[slot] === card) return; const other = p.hand.indexOf(card); if (other >= 0) { p.hand[other] = p.hand[slot]; p.hand[slot] = card; return; } const q = p.queue.indexOf(card); p.queue[q] = p.hand[slot]; p.hand[slot] = card; };
  const foes = () => match.units.some((u) => u.side === 1);
  const steps: Step[] = [
    { tip: 'drag', number: 1, place: { card: 'bristle', x: 9, y: 16.5 } },
    { tip: 'ground', number: 2, begin: () => { taken = match.counts[0]; }, until: (s) => (s > 3.2 && match.counts[0] >= taken + 9) || s > 9 },
    { tip: 'tank', number: 3, begin: () => { match.resetField(); give(1, 'bigBucket'); for (const x of [7.9, 10.1]) match.deploy(1, 'bristle', x, 9.5)[0].deploy = 0.4; }, place: { card: 'bigBucket', x: 9, y: 16 } },
    { tip: 'ranged', number: 4, begin: () => give(2, 'needle'), place: { card: 'needle', x: 9, y: 20 } },
    { tip: 'hold', number: 4, until: (s) => (s > 3 && !foes()) || s > 14 },
    { tip: 'tower', number: 5, begin: () => { match.resetField(); give(0, 'bristle'); tower = match.deploy(1, 'tower', 9, 11.4)[0]; tower.hp = tower.maxHp * 0.0935; tower.damage = 18; }, place: { card: 'bristle', x: 9, y: 15.8 } },
    // Nobody gets stuck here: if Sir Splash dries out on the way, the next one follows.
    { until: () => { if (!tower!.dead && !match.units.some((u) => u.side === 0)) match.deploy(0, 'bristle', 9, 15.8); return tower!.dead; } },
    { tip: 'won', number: 5, until: (s) => s > 1.9 },
  ];
  let at = -1, sec = 0, plays = 0, tip: HTMLElement | null = null, ended = false, warn = 0; let gone: (() => void) | null = null;
  const goal = h('div', 'tgoal', h('i', 'p'), h('i'), h('b', '', t('tutorial.here')));

  /** The message. "mood": watch = the hand shows it, go = the player's turn, no = not like that. */
  const tell = (s: BattleScreen, key: string, n: number, mood: '' | 'watch' | 'go' | 'no' = '') => {
    const dots = h('span', 'tdots', ...Array.from({ length: STEPS }, (_, i) => h('i', i + 1 < n ? 'on' : i + 1 === n ? 'now' : ''))); dots.setAttribute('aria-label', t('tutorial.step', { n, of: STEPS }));
    const next = h('div', `tuttip${mood === 'no' ? ' no' : ''}`, h('div', 'thead', h('b', '', t(`tutorial.${key}.title`)), dots), h('p', '', mood ? h('span', `tturn ${mood}`, t(`tutorial.turn.${mood}`)) : null, t(`tutorial.${key}.text`)));
    tip?.remove(); tip = next; s.tipHost.append(next);
  };
  /** Shows the move: a hand presses the card, carries it along the dotted line and drops it in the circle, again and again. */
  const demonstrate = (s: BattleScreen, w: NonNullable<Step['place']>) => {
    gone?.(); const slot = s.slotEl(w.card)!; slot.classList.add('hintcard'); s.root.classList.add('asking');
    const make = () => {
      const root = s.root.getBoundingClientRect(), a = slot.getBoundingClientRect(), [bx, by] = s.arenaPoint(w.x, w.y), [ex] = s.arenaPoint(w.x + 1.55, w.y), r = Math.max(30, ex - bx), x0 = a.left + a.width / 2 - root.left, y0 = a.top + a.height / 2 - root.top, x1 = bx - root.left, y1 = by - root.top;
      goal.style.left = x1 + 'px'; goal.style.top = y1 + 'px'; goal.style.setProperty('--r', r + 'px');
      // A gentle arc, so the eye can follow it.
      const mx = (x0 + x1) / 2 + (x0 < root.width / 2 ? -34 : 34), my = (y0 + y1) / 2, curve = `M${x0} ${y0 - a.height * 0.42} Q${mx} ${my} ${x1} ${y1 + r * 0.8}`, path = h('div', 'tpath'); path.innerHTML = `<svg width="100%" height="100%" style="overflow:visible"><path class="u" d="${curve}"/><path class="o" d="${curve}"/></svg>`;
      const card = cardEl(w.card, { plain: true }); card.style.width = a.width + 'px'; card.style.height = a.height + 'px'; const box = h('div', 'tdemo', card); box.insertAdjacentHTML('beforeend', `<svg class="thand" viewBox="0 0 60 70">${HAND}</svg>`); const hand = box.lastElementChild as SVGElement;
      s.root.append(path, goal); if (!save.reducedMotion) s.root.append(box);
      const on = (k: number) => [x0 + (2 * mx - 2 * x0) * k + (x0 - 2 * mx + x1) * k * k, y0 + (2 * my - 2 * y0) * k + (y0 - 2 * my + y1) * k * k], T = { duration: 2600, iterations: Infinity };
      const carry = Array.from({ length: 11 }, (_, i) => { const k = i / 10, e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2, [x, y] = on(e); return { x, y, e, at: 0.24 + k * 0.44 }; });
      const cardAt = (x: number, y: number, z: number, tilt = 0) => `translate(${x - a.width / 2}px, ${y - a.height / 2}px) rotate(${tilt}deg) scale(${z})`, handAt = (x: number, y: number, z: number) => `translate(${x - 26}px, ${y - 6}px) scale(${z})`;
      const plays = save.reducedMotion ? [] : [
        card.animate([{ offset: 0, opacity: 0, transform: cardAt(x0, y0, 1) }, { offset: 0.16, opacity: 0, transform: cardAt(x0, y0, 1) }, { offset: 0.2, opacity: 1, transform: cardAt(x0, y0, 1.1) }, ...carry.map((q) => ({ offset: q.at, opacity: 1, transform: cardAt(q.x, q.y, 1.1 - q.e * 0.35, Math.sin(q.e * Math.PI) * 9) })), { offset: 0.74, opacity: 1, transform: cardAt(x1, y1, 0.82) }, { offset: 0.8, opacity: 0, transform: cardAt(x1, y1, 0.2) }, { offset: 1, opacity: 0, transform: cardAt(x1, y1, 0.2) }], T),
        hand.animate([{ offset: 0, opacity: 0, transform: handAt(x0 + 30, y0 + 46, 1.15) }, { offset: 0.1, opacity: 1, transform: handAt(x0, y0, 1.15) }, { offset: 0.17, opacity: 1, transform: handAt(x0, y0, 0.9) }, ...carry.map((q) => ({ offset: q.at, opacity: 1, transform: handAt(q.x, q.y, 0.9) })), { offset: 0.77, opacity: 1, transform: handAt(x1, y1, 1.15) }, { offset: 0.88, opacity: 1, transform: handAt(x1 + 8, y1 + 12, 1.15) }, { offset: 0.96, opacity: 0, transform: handAt(x1 + 22, y1 + 34, 1.15) }, { offset: 1, opacity: 0, transform: handAt(x1 + 22, y1 + 34, 1.15) }], T)];
      return () => { plays.forEach((q) => q.cancel()); box.remove(); path.remove(); };
    };
    // The first look waits until the hand of cards has been dealt; a turned or resized screen gets a new line.
    let drop = make(); const again = () => { drop(); drop = make(); }; addEventListener('resize', again); const settle = window.setTimeout(again, 480);
    gone = () => { clearTimeout(settle); removeEventListener('resize', again); drop(); goal.remove(); goal.className = 'tgoal'; slot.classList.remove('hintcard'); s.root.classList.remove('asking'); gone = null; };
  };
  const cheer = (s: BattleScreen, w: NonNullable<Step['place']>) => {
    const [x, y] = s.arenaPoint(w.x, w.y), root = s.root.getBoundingClientRect(), e = h('div', 'tyes', svg(CHECK, ''), h('b', '', t(`tutorial.yes${1 + (at % 3)}`))); e.style.left = Math.max(104, Math.min(root.width - 104, x - root.left)) + 'px'; e.style.top = y - root.top + 'px'; s.root.append(e); setTimeout(() => e.remove(), 1200); feedback.play('crown', { size: 1.1 }); feedback.buzz([20, 30, 40]);
  };
  const enter = (s: BattleScreen, i: number) => {
    at = i; sec = 0; warn = 0; plays = p.plays.length; const q = steps[i]; q.begin?.(s); if (q.begin) s.refreshHand();
    if (q.tip) tell(s, q.tip, q.number!, q.place ? 'watch' : ''); s.teachEnergy(q.tip === 'ground');
    if (q.place) { p.energy = Math.max(p.energy, CARDS[q.place.card].cost); demonstrate(s, q.place); }
  };
  return {
    match,
    speed: () => (at < 0 || steps[at].place ? 0 : 1),
    allow: (card, x, y) => { const w = steps[at]?.place; return !!w && card === w.card && Math.hypot(x - w.x, y - w.y) < REACH; },
    spot: () => steps[at]?.place ?? null,
    hover: (on) => { goal.classList.toggle('hot', on); goal.lastElementChild!.textContent = t(on ? 'tutorial.letGo' : 'tutorial.here'); },
    miss(s, why) {
      const q = steps[at]; if (!q?.place || ended) return;
      feedback.play('deny'); feedback.buzz([12, 40, 12]); goal.classList.remove('bad'); void goal.offsetWidth; goal.classList.add('bad'); tell(s, why, q.number!, 'no'); warn = 2.6;
    },
    update(dt, s, real) {
      if (ended) return;
      if (at < 0) { enter(s, 0); return; }
      sec += dt; const q = steps[at];
      // After one showing it is the player's turn; a "not like that" goes back to the instruction by itself.
      if (q.place) { const was = warn; warn -= real; if (was > 0 && warn <= 0) { goal.classList.remove('bad'); tell(s, q.tip!, q.number!, 'go'); } else if (was <= 0 && was > -2.6 && warn <= -2.6 && !tip?.querySelector('.go')) tell(s, q.tip!, q.number!, 'go'); }
      const done = q.place ? p.plays.length > plays : q.until!(sec); if (!done) return;
      if (q.place) { gone?.(); cheer(s, q.place); s.refreshHand(); }
      if (at === steps.length - 1) { ended = true; completed(); s.leave(); } else enter(s, at + 1);
    },
  };
}
