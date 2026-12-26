import { CARDS, type CardId } from '../data';
import { Match } from '../sim/match';
import type { Unit } from '../sim/types';
import { t } from '../text';
import type { BattleScreen, Script } from './battleScreen';
import { classTag, h, kit } from './dom';

/** What a lesson step does. A step with "place" freezes the arena until the player drops that card near the spot. */
interface Step {
  tip?: string; number?: number;
  place?: { card: CardId; x: number; y: number };
  begin?: () => void;
  /** Seconds since the step began (time runs only while nothing has to be placed). */
  until?: (sec: number) => boolean;
}
const STEPS = 8;

/** A real match on rails: build a team, watch it fight, then see why the same cards need the right spots. */
export function tutorialScript(): Script {
  const deck: CardId[] = ['bigBucket', 'needle', 'bristle', 'droplets', 'popper', 'sponge', 'fountain', 'paperPlane'];
  const match = new Match({ seed: 5, decks: [deck, deck.slice()], keepOrder: true, endless: true }), p = match.players[0];
  let needle: Unit | null = null, tower: Unit | null = null, blocked = false, taken = 0;
  const attack = () => { match.deploy(1, 'bristle', 7.9, 10.5); match.deploy(1, 'bristle', 10.1, 10.5); };
  const give = (slot: number, card: CardId) => { if (p.hand[slot] === card) return; const q = p.queue.indexOf(card); p.queue[q] = p.hand[slot]; p.hand[slot] = card; };
  const foes = () => match.units.some((u) => u.side === 1);
  const steps: Step[] = [
    { tip: 'tank', number: 1, place: { card: 'bigBucket', x: 9, y: 16 } }, { until: (s) => s > 0.9 },
    { tip: 'ranged', number: 2, place: { card: 'needle', x: 9, y: 19.5 } }, { until: (s) => s > 0.9 },
    { tip: 'melee', number: 3, place: { card: 'bristle', x: 5, y: 16 } }, { until: (s) => s > 0.7 },
    { tip: 'fight', number: 4, begin: () => { match.deploy(1, 'bristle', 9, 9); match.deploy(1, 'needle', 9, 7.5); }, until: (s) => (s > 2.2 && blocked) || s > 7 },
    { tip: 'block', number: 4, until: (s) => (s > 3 && !foes()) || s > 7 },
    { tip: 'ground', number: 5, begin: () => { taken = match.counts[0]; }, until: (s) => (s > 3 && match.counts[0] >= taken + 14) || s > 9 },
    { tip: 'alone', number: 6, begin: () => { match.resetField(); needle = match.deploy(0, 'needle', 9, 17.5)[0]; attack(); }, until: () => !!needle?.dead },
    { tip: 'lost', number: 6, until: (s) => s > 2 },
    { tip: 'again', number: 7, begin: () => { match.resetField(); give(0, 'bigBucket'); needle = match.deploy(0, 'needle', 9, 19)[0]; needle.deploy = 0; attack(); for (const u of match.units) if (u.side === 1) u.deploy = 1.2; }, until: (s) => s > 0.75 },
    { place: { card: 'bigBucket', x: 9, y: 15.8 } },
    { tip: 'hold', number: 7, until: (s) => (s > 3 && !foes()) || s > 14 },
    { tip: 'tower', number: 8, begin: () => { match.resetField(); give(0, 'bristle'); tower = match.deploy(1, 'tower', 9, 11.4)[0]; tower.hp = tower.maxHp * 0.13; tower.damage = 18; }, place: { card: 'bristle', x: 9, y: 15.4 } },
    // Nobody gets stuck here: if Bristle dries out on the way, the next one follows.
    { until: () => { if (!tower!.dead && !match.units.some((u) => u.side === 0)) match.deploy(0, 'bristle', 9, 15.4); return tower!.dead; } },
    { tip: 'towerWon', number: 8, until: (s) => s > 3.2 },
  ];
  let at = -1, sec = 0, plays = 0, tip: HTMLElement | null = null, hand: HTMLElement | null = null, ended = false; const ring = h('div', 'tutring');

  const tell = (s: BattleScreen, key: string, n: number) => {
    const card = steps[at].place?.card, first = card && steps[at].number! < 4 ? CARDS[card].cls : null;
    const next = h('div', 'tuttip', h('div', 'thead', first ? classTag(first) : h('b', '', t(`tutorial.${key}.title`)), h('small', '', t('tutorial.step', { n, of: STEPS }))), h('p', '', card ? kit('i-slider', 'dragico') : null, t(`tutorial.${key}.text`)));
    tip?.remove(); tip = next; s.tipHost.append(next);
  };
  const point = (s: BattleScreen, card: CardId, x: number, y: number) => {
    s.slotEl(card)?.classList.add('hintcard'); hand = h('div', 'tuthand');
    hand.innerHTML = '<svg viewBox="0 0 60 70"><path d="M22 66c-8-6-14-17-17-24-2-5 4-8 8-4l5 6V11c0-7 10-7 10 0v17c0-5 9-5 9 1 1-5 9-4 9 2 1-4 8-3 8 3 0 14 0 22-7 32z" fill="#fff" stroke="#2b1b3d" stroke-width="4" stroke-linejoin="round"/></svg>';
    const a = s.slotEl(card)!.getBoundingClientRect(), [bx, by] = s.arenaPoint(x, y), root = s.root.getBoundingClientRect();
    for (const [k, v] of [['ax', a.left + a.width / 2 - root.left], ['ay', a.top + a.height / 2 - root.top], ['bx', bx - root.left], ['by', by + 34 - root.top]] as const) hand.style.setProperty('--' + k, v + 'px');
    ring.style.left = bx - root.left + 'px'; ring.style.top = by - root.top + 'px'; s.root.append(ring, hand);
  };
  const clear = (s: BattleScreen) => { hand?.remove(); hand = null; ring.remove(); s.root.querySelectorAll('.hintcard').forEach((e) => e.classList.remove('hintcard')); };
  const enter = (s: BattleScreen, i: number) => {
    at = i; sec = 0; plays = p.plays.length; const q = steps[i]; q.begin?.(); if (q.begin) s.refreshHand();
    if (q.tip) tell(s, q.tip, q.number!);
    if (q.place) { p.energy = Math.max(p.energy, CARDS[q.place.card].cost); point(s, q.place.card, q.place.x, q.place.y); }
  };
  return {
    match,
    speed: () => (at < 0 || steps[at].place ? 0 : 1),
    allow: (card, x, y) => { const w = steps[at]?.place; return !!w && card === w.card && Math.hypot(x - w.x, y - w.y) < 2.6; },
    update(dt, s) {
      if (ended) return;
      if (at < 0) { enter(s, 0); return; }
      sec += dt; const q = steps[at];
      if (match.units.some((u) => u.side === 0 && u.def.cls === 'tank' && u.hp < u.maxHp - 120)) blocked = true;
      const done = q.place ? p.plays.length > plays : q.until!(sec); if (!done) return;
      if (q.place) { clear(s); s.refreshHand(); }
      if (at === steps.length - 1) { ended = true; s.leave(); } else enter(s, at + 1);
    },
  };
}
