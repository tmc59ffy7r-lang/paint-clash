import { CARDS, type CardId } from '../data';
import type { BattleView } from '../render3/battleView';
import { basicsScene, Demo, matchupScene, type Lineup, type Scene } from '../sim/demo';
import { DT } from '../sim/match';
import type { SimEvent, Unit } from '../sim/types';
import { t } from '../text';
import { getView } from './battleScreen';
import { frames, h, palettes } from './dom';
import { stageArena } from './arenas';
import { save } from './save';

/** How many arena tiles fit across the little stage. */
const WIDE = 11.5, HIGH = 9.6;
/** One chapter of the film. */
interface Entry { scene: Scene; title: string; text: string; tone: '' | 'up' | 'down' }

/** Did something happen that shows off the card's special power? */
function special(card: CardId, e: SimEvent): boolean {
  switch (card) {
    case 'bristle': return (e.type === 'strike' || e.type === 'pound') && e.sweep && e.unit.side === 0;
    case 'droplets': return e.type === 'splat' && e.side === 0;
    case 'bigBucket': return e.type === 'damage' && e.unit.side === 0 && e.unit.card === card;
    case 'popper': case 'needle': return e.type === 'land' && e.shot.side === 0 && !!e.shot.target;
    case 'roller': return e.type === 'ram' && e.unit.side === 0;
    case 'sponge': return e.type === 'heal' && e.unit.side === 0;
    case 'paperPlane': case 'fountain': return e.type === 'shoot' && e.shot.side === 0 && !!e.shot.target;
    case 'digger': return e.type === 'strike' && e.unit.side === 0;
    case 'ramhorn': return e.type === 'ram' && e.unit.side === 0;
    case 'gravel': return e.type === 'blast' && e.side === 0;
    case 'wispKeeper': case 'thumper': case 'slagheart': case 'bubblePit': return e.type === 'aura' && e.unit.side === 0 && e.unit.card === card;
    case 'grumblers': case 'moonWell': case 'queenBlot': return e.type === 'aura' && e.unit.side === 0 && e.unit.card === card;
    case 'fizz': return e.type === 'blast' && e.side === 0;
    case 'shellback': return e.type === 'damage' && e.unit.side === 0 && e.unit.card === card;
    case 'angler': return e.type === 'reel';
    case 'stormcaller': return e.type === 'chain';
    case 'wildtusk': case 'puffwhale': return e.type === 'strike' && e.unit.side === 0 && e.unit.card === card;
    case 'quills': return e.type === 'land' && e.shot.side === 0 && e.shot.card === card;
    case 'thornwall': return e.type === 'damage' && e.unit.side === 0 && e.unit.card === card;
    case 'chillTotem': return e.type === 'attack' && e.unit.side === 1;
    case 'cinders': case 'shade': return e.type === 'strike' && e.unit.side === 0 && e.unit.card === card;
    case 'frostling': case 'skyhook': case 'inkwyrm': case 'inkMortar': return e.type === 'land' && e.shot.side === 0 && e.shot.card === card;
    case 'tinkerToad': case 'strawMan': case 'signalBell': return e.type === 'aura' && e.unit.side === 0 && e.unit.card === card;
    case 'rustMoth': return e.type === 'strike' && e.unit.side === 0 && e.unit.card === card;
    case 'snapJar': return e.type === 'snap';
    case 'bellowsBear': return e.type === 'gust';
    case 'boomerangLynx': case 'ballistaBeetle': return e.type === 'land' && e.shot.side === 0 && e.shot.card === card;
    case 'trojanDuck': return e.type === 'aura' && e.unit.card === card;
    case 'shieldBadger': return e.type === 'damage' && e.unit.side === 0 && e.unit.card === card;
    case 'foxBard': case 'coalImps': case 'starWeaver': return e.type === 'land' && e.shot.side === 0 && e.shot.card === card;
    case 'tombGuard': return e.type === 'heal' && e.unit.side === 0;
    case 'frostWolves': return e.type === 'strike' && e.unit.side === 0 && e.unit.card === card;
    case 'obsidianForge': case 'elderTreant': return e.type === 'aura' && e.unit.card === card;
    case 'cloverHare': case 'turnipTitan': case 'scarabs': case 'duneDjinn': case 'icicleTower': case 'phoenix': case 'webSpinner': case 'crownDuelist': case 'treasury': case 'royalGriffin': case 'mirrorIdol': case 'relicRaider': case 'graveOracle': case 'moonDancer': return e.type === 'magic';
    default: return e.type === 'spellLand' && e.spell.card === card;
  }
}
const who = (l: Lineup[]) => l.map((q) => (q.n > 1 ? `${q.n} x ` : '') + t(`card.${q.card}.name`)).join(' + ');

/**
 * The bottom of a card screen: one film that plays by itself. First the card in action, then against a card that beats it,
 * then against a card it beats, and around again. Every chapter is a real fight on its own private Match, so what you see is what happens in battle.
 */
export function demoSection(card: CardId): { root: HTMLElement; start(owner: HTMLElement): void } {
  const cap = h('div', 'dcap'), host = h('div', 'dhost'), verdict = h('div', 'dverdict'), names = h('div', 'dnames', h('span', 'you'), h('span', 'foe')), stage = h('div', 'dstage', host, names, cap, verdict);
  let at = -1, demo: Demo | null = null, view: BattleView | null = null, acc = 0, rest = 0, shown = false, capT = 0, seen = new Set<string>();
  const name = (c: CardId) => t(`card.${c}.name`), foe = CARDS[card].weak[0], prey = CARDS[card].strong[0];
  const entries: Entry[] = [
    { scene: basicsScene(card), title: t('demo.basics'), text: t(`demo.special.${card}`), tone: '' },
    { scene: matchupScene(card, foe, false), title: t('demo.weakTo', { name: name(foe) }), text: t(`why.${foe}>${card}`), tone: 'down' },
    { scene: matchupScene(card, prey, true), title: t('demo.strongTo', { name: name(prey) }), text: t(`why.${card}>${prey}`), tone: 'up' },
  ];
  const steps = entries.map(() => h('i')), title = h('h4'), text = h('p'), words0 = h('div', 'dtext', title, text), veil = h('div', 'dveil'); stage.append(veil);
  const root = h('section', 'demo', stage, h('div', 'dsteps', ...steps), words0);

  /** Seconds the chapter title still covers the stage. */ let hold = 0;
  const caption = (key: string, text: string, sec = 1.5, force = false) => { if (!force && (seen.has(key) || capT > 0.5)) return; seen.add(key); cap.textContent = text; cap.classList.add('on'); capT = sec; };
  let camY = 13.6;
  const play = (i: number) => {
    at = i % entries.length; const e = entries[at]; demo = new Demo(e.scene, 1); acc = 0; rest = 0; shown = false; capT = 0; seen = new Set();
    steps.forEach((q, k) => q.style.setProperty('--p', k < at ? '1' : '0')); title.textContent = veil.textContent = e.title; text.textContent = e.text; words0.className = `dtext ${e.tone}`; veil.classList.toggle('on', at > 0); hold = at > 0 ? 0.95 : 0; verdict.className = 'dverdict'; cap.classList.remove('on'); names.classList.toggle('on', at > 0);
    (names.firstChild as HTMLElement).textContent = who(e.scene.mine); (names.lastChild as HTMLElement).textContent = who(e.scene.foe);
    if (!view) return; view.begin(demo.match); view.handle(demo.match.events, demo.match); demo.match.events = []; for (const u of demo.match.units) u.deploy = 0.45; aim(0);
  };
  const words = (events: SimEvent[]) => {
    if (at !== 0) return; const mine = (u: Unit) => u.side === 0 && u.card === card;
    for (const e of events) if (special(card, e)) return caption('special', t(`demo.special.${card}`), 2.2, !seen.has('special'));
    for (const e of events) {
      if ((e.type === 'attack' && mine(e.unit))) caption('attack', t('demo.attack')); else if (e.type === 'siege' && mine(e.unit)) caption('ground', t('demo.ground')); else if (e.type === 'spellCast' && e.spell.side === 0) caption('cast', t('demo.cast'), 0.8);
    }
    if (demo!.match.units.some((u) => mine(u) && u.moving)) caption('move', t('demo.move'), 1);
  };
  const finish = () => {
    shown = true; const e = entries[at], o = demo!.outcome!; if (at === 0) return;
    const side = o.side, who1 = side === null ? '' : (side === 0 ? e.scene.mine : e.scene.foe).map((q) => q.card).filter((c) => CARDS[c].kind !== 'spell' || (side === 0) === (c === card))[0] ?? card, hp = side === null ? 0 : Math.round(o.hp[side] * 100);
    verdict.replaceChildren(h('b', '', side === null ? t('demo.draw') : t('demo.wins', { name: t(`card.${who1}.name`) })), h('span', '', side === null ? '' : hp ? t('demo.left', { n: hp }) : t('demo.held')));
    verdict.className = `dverdict on ${side === 0 ? 'you' : side === 1 ? 'foe' : ''}`;
  };
  return {
    root,
    start(owner) {
      void getView().then((v) => {
        if (!owner.isConnected) return; view = v; v.silent = true; v.setPalette(palettes(), save.colorblind ? 0.2 : 0.11, stageArena().id); v.reducedMotion = save.reducedMotion; v.fromSky = true;
        v.canvas.className = ''; host.append(v.canvas); fit(); play(0);
        frames((dt) => {
          if (!host.contains(v.canvas) || !owner.isConnected) { v.silent = false; return false; }
          if (!demo || owner.style.pointerEvents === 'none') return true;
          const box = stage.getBoundingClientRect(), app = owner.getBoundingClientRect(); if (box.bottom < app.top || box.top > app.bottom || box.right < app.left + 30 || box.left > app.right - 30) return true; // off screen: wait
          if (capT > 0) { capT -= dt; if (capT <= 0) cap.classList.remove('on'); }
          if (hold > 0) { hold -= dt; if (hold <= 0.2) veil.classList.remove('on'); v.frame(demo.match, dt, 0, 1); return true; }
          steps[at].style.setProperty('--p', Math.min(1, demo.match.time / entries[at].scene.def.sec).toFixed(3)); if (shown) steps[at].style.setProperty('--p', '1');
          const run = Math.min(dt, 0.05); acc += run - v.takeFreeze(run);
          while (acc >= DT) { acc -= DT; const ev = demo.step(); v.handle(ev, demo.match); words(ev); }
          if (demo.outcome && !shown) finish(); if (shown) { rest += dt; if (rest > (at === 0 ? 0.6 : 2)) play(at + 1); }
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
