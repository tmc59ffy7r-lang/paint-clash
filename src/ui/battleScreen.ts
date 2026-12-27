import { CARDS, DECKS, RULES, type CardId, type Difficulty } from '../data';
import { deckFor, type Arena } from '../data/arenas';
import { stageArena } from './arenas';
import { BattleView } from '../render3/battleView';
import { Bot } from '../sim/bot';
import { NetError } from '../net/client';
import type { OnlineGame } from '../net/game';
import type { MatchEnd } from '../net/protocol';
import { DT, Match } from '../sim/match';
import type { MatchResult, SimEvent, Unit } from '../sim/types';
import { t } from '../text';
import { playFinale } from './finale';
import { drawTug } from './tugbar';
import { aimText, cardStats, powerText, speedWord, statIcon } from './stats';
import { button, cardEl, classTag, feedback, frames, h, ICON, kit, modal, palettes, svg, toast } from './dom';
import { social } from './online';
import { save } from './save';

/** Holding a card this long shows its numbers. */
const HOLD_MS = 280;
/** How far past the border (in tiles) a drop still counts. */
const SNAP = 2;
let view: BattleView | null = null;
export async function getView(): Promise<BattleView> { return (view ??= await BattleView.create(palettes(), 0.1, stageArena().id, feedback)); }

/** Lets the tutorial take control of a match. */
export interface Script {
  match: Match;
  /** "real" = seconds on the wall, also while the arena stands still. */
  update(dt: number, screen: BattleScreen, real: number): void;
  /** Return false to reject a drop. */
  allow?(card: CardId, x: number, y: number): boolean;
  speed?(): number;
  /** Where the card of this moment belongs. An accepted drop lands exactly there. */
  spot?(): { card: CardId; x: number; y: number } | null;
  /** The dragged card is over the right place, or not any more. */
  hover?(on: boolean): void;
  /** The player tried something else: another card, or another place. */
  miss?(screen: BattleScreen, why: 'wrongCard' | 'wrongSpot'): void;
}
/** How a battle against a bot is set up. */
export interface Setup { arena: Arena; difficulty: Difficulty; /** Stands in for a random opponent, so it counts for trophies. */ ranked: boolean }
export interface BattleEnd { /** Never the same twice: a battle pays its reward once. */ id: string; match: Match; result: MatchResult; difficulty: Difficulty; /** Trophies won or lost against a stand-in bot. */ trophies?: number; /** Only after an online battle. */ online?: MatchEnd & { foe: string; kind: 'global' | 'friend'; me: string; /** On the friend list, so a rematch is one tap away. */ known: boolean } }

export class BattleScreen {
  readonly root = h('div', 'battle');
  readonly match: Match;
  private readonly battleId: string;
  private bot: Bot | null = null;
  private view!: BattleView;
  private readonly host = h('div', 'arena');
  private readonly hand = h('div', 'hand');
  private readonly nextSlot = h('div', 'next');
  private readonly slots: HTMLElement[] = [];
  private shown: (CardId | null)[] = [null, null, null, null];
  private shownNext: CardId | null = null;
  private readonly tug = h('canvas', 'tug'); private tugW = 0;
  /** Two small towers per side that empty together with the real ones. */
  private readonly tws = [0, 1].map((s) => [0, 1].map(() => svg(ICON.tower, `tw s${s}`))); private twHp = [[1, 1], [1, 1]];
  private readonly clock = h('div', 'clock');
  private readonly liquid = h('div', 'liquid', h('i', 'flow'), h('i', 'glint'), h('i', 'crest')); private readonly want = h('i', 'want'); private cellShown = -1; private level = -1; private whole = -1; private readonly clockSub = h('small', 'csub'); private readonly clockText = h('b', 'ctext', ''); private readonly energyNum = h('b', '', '5'); private readonly energyBar = h('div', 'energy');
  private readonly boost = h('div', 'boost'); private readonly boostBot = h('div', 'boost foe');
  readonly banner = h('div', 'banner');
  private drag: { slot: number; card: CardId; el: HTMLElement; x: number; y: number; sx: number; sy: number; moved: boolean; out: boolean; touch: boolean; id: number; rx: number; ry: number; scale: number; tilt: number; ox: number; oy: number } | null = null;
  private selected = -1;
  private readonly label = h('div', 'glabel'); private readonly info = h('div', 'info'); private readonly peek = h('div', 'peek'); private held: { card: CardId; hp: HTMLElement | null; bar: HTMLElement | null } | null = null; private holdTimer = 0;
  /** The tutorial puts its messages here. */
  readonly tipHost = h('div', 'tiphost');
  private acc = 0; private paused = false; private over = false; private lastTick = 99; private endT = -1; private stopped = false; private intro = 1.1; private lastClock = '';

  constructor(private readonly difficulty: Difficulty, private readonly onEnd: (e: BattleEnd | null) => void, private readonly script?: Script, private readonly online?: OnlineGame) {
    const seed = (Math.random() * 2 ** 31) | 0; this.battleId = online ? `net-${online.session.start.id}` : `bot-${Date.now().toString(36)}-${seed.toString(36)}`;
    if (online) { this.match = online.session.seat; this.intro = 0; online.onFoeBack = () => { this.seatName(); toast(t('online.foeBack', { name: this.foe })); }; online.onBot = () => { this.seatName(); this.botNote = 4; feedback.play('fast'); }; }
    else if (script) this.match = script.match;
    else {
      const avg = Math.floor(save.deck.reduce((a, c) => a + save.levels[c], 0) / save.deck.length);
      const deck = deckFor(DECKS.bot[seed % DECKS.bot.length], stageArena());
      this.match = new Match({ seed, decks: [save.deck.slice(), deck.slice()], levels: [save.levels, Object.fromEntries(deck.map((c) => [c, avg]))] });
      this.bot = new Bot(this.match, 1, difficulty, seed + 1);
    }
    this.build();
  }
  private get foe(): string { return this.online!.session.start.foe.name; }
  /** "opened" resolves when the doors in front of the battle open. Until then the battle is loaded but stands still. */
  async start(opened?: Promise<void>): Promise<void> {
    this.gated = !!opened;
    this.view = await getView();
    this.view.setPalette(palettes(), save.colorblind ? 0.2 : 0.11, stageArena().id); this.view.reducedMotion = save.reducedMotion; this.view.warm([this.match.players[0].deck, this.match.players[1].deck]); this.view.fromSky = !!this.script;
    this.view.canvas.className = 'scene'; this.root.prepend(this.view.canvas);
    this.layout(); this.view.begin(this.match);
    window.addEventListener('resize', this.layout); document.addEventListener('visibilitychange', this.onHide);
    if (import.meta.env.DEV || import.meta.env.VITE_BROKER) (window as any).__battle = this; // used by the automated browser checks
    const go = () => { if (this.stopped) return; this.gated = false; this.intro = opened ? 0.45 : this.intro; this.refreshHand(true); feedback.play('start'); feedback.scene('battle'); if (!this.script && !this.online) this.say(t('hud.go'), 1000, 'strip'); };
    if (opened) void opened.then(go); else go();
    frames((dt) => this.frame(dt));
  }
  private stop(): void { this.stopped = true; this.online?.stop(); window.removeEventListener('resize', this.layout); document.removeEventListener('visibilitychange', this.onHide); window.removeEventListener('keydown', this.onKey); }
  /** Desktop shortcut: 1-4 picks a card, Escape puts it back. */
  private onKey = (e: KeyboardEvent): void => { if (!this.view || this.drag || this.over || this.paused || this.halt) return; const i = Number(e.key) - 1; if (i >= 0 && i < 4) { feedback.unlock(); feedback.play('pick'); this.select(this.selected === i ? -1 : i); } else if (e.key === 'Escape') this.select(-1); };
  private layout = (): void => { const a = this.root.getBoundingClientRect(), r = this.host.getBoundingClientRect(); if (r.width && r.height) this.view.resize(a.width, a.height, { x: r.left - a.left, y: r.top - a.top, w: r.width, h: r.height }); };
  private onHide = (): void => { if (document.hidden) { feedback.suspend(); if (!this.over && !this.script && !this.online && !this.gated) this.pause(); } else feedback.unlock(); };

  private build(): void {
    const name = this.online ? this.foe : this.script ? t('result.bot') : t('hud.bot', { level: t(`battle.difficulty.${this.difficulty}`) });
    const top = h('div', 'hudtop',
      h('div', 'hudrow', this.plate(0, this.online ? this.online.session.start.me.name : t('hud.you')), this.clock, this.plate(1, name), button('kbtn kpause', () => this.pause(), kit('i-pause'))),
      h('div', 'tugwrap', this.tug, this.boost, this.boostBot));
    for (let i = 0; i < 4; i++) { const s = h('div', 'slot'); this.slots.push(s); this.hand.append(s); s.addEventListener('pointerdown', (e) => this.grab(e, i));
      s.addEventListener('contextmenu', (e) => e.preventDefault()); }
    this.clock.append(this.clockText, this.clockSub); this.energyBar.append(h('div', 'tube', this.want, this.liquid, h('div', 'ticks', ...Array.from({ length: RULES.energy.max - 1 }, () => h('i')))), kit('drop-empty', 'edrop none'), kit('drop-big', 'edrop'), this.energyNum);
    const tray = h('div', 'tray', h('div', 'row', h('div', 'nextwrap', h('span', '', t('hud.next')), this.nextSlot), this.hand), this.energyBar);
    // The empty part of the tray is the "never mind" area.
    tray.addEventListener('pointerdown', (e) => { if (this.selected >= 0 && !this.drag && !(e.target as HTMLElement).closest('.slot')) this.select(-1); });
    this.host.append(this.banner, this.label, this.info, this.tipHost, this.note);
    this.root.append(top, this.host, tray, this.peek);
    this.host.addEventListener('pointerdown', (e) => this.tapArena(e));
    this.host.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && this.selected >= 0 && !this.drag && !this.placing) this.preview(this.match.players[0].hand[this.selected], e.clientX, e.clientY); });
    this.host.addEventListener('pointerleave', () => { if (!this.drag && !this.placing) this.preview(null); });
    window.addEventListener('keydown', this.onKey);
    if (this.script) this.root.classList.add('tut');
  }

  /** Shield with the number of towers still standing, the name, and a small picture of each tower. */
  private readonly alive = [h('b', 'shieldn', '2'), h('b', 'shieldn', '2')];
  private plate(side: 0 | 1, name: string): HTMLElement { const towers = this.match.hasTowers || !!this.online; return h('div', `who s${side}${side ? ' r' : ''}`, kit(side ? 'level-foe' : 'level-you', 'plate'), towers ? this.alive[side] : side && !this.online ? svg(ICON.bot, 'shieldn') : null, side ? (this.foeName = h('span', 'pname', name)) : h('span', 'pname', name), towers ? h('span', 'ptw', ...this.tws[side]) : null); }
  say(text: string, ms = 1400, cls = '', under = ''): void { const b = h('div', `say ${cls}`, text, under ? h('small', '', under) : null); this.banner.replaceChildren(b); setTimeout(() => b.classList.add('off'), ms); setTimeout(() => b.remove(), ms + 260); }

  // ---------------------------------------------------------------- playing cards

  private grab(e: PointerEvent, slot: number): void {
    const card = this.match.players[0].hand[slot]; if (!card || !this.view || this.drag || this.over || this.paused || this.halt) return;
    e.preventDefault(); feedback.unlock(); feedback.play('pick'); feedback.buzz(8);
    const src = this.slots[slot], r = src.getBoundingClientRect(), el = cardEl(card, { plain: true }); el.classList.add('dragging'); el.style.width = r.width + 'px'; el.style.height = r.height + 'px';
    document.getElementById('app')!.append(el); src.classList.add('lifted'); window.clearTimeout(this.holdTimer); this.holdTimer = window.setTimeout(() => { if (this.drag?.card === card && !this.drag.moved) this.showPeek(card, slot); }, HOLD_MS);
    const app = document.getElementById('app')!.getBoundingClientRect(), hx = r.left + r.width / 2, hy = r.top + r.height / 2;
    this.drag = { slot, card, el, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, out: false, touch: e.pointerType !== 'mouse', id: e.pointerId, rx: hx, ry: hy, scale: 1, tilt: 0, ox: app.left, oy: app.top };
    const move = (q: PointerEvent) => { const d = this.drag; if (!d || q.pointerId !== d.id) return; d.x = q.clientX; d.y = q.clientY; if (Math.hypot(d.x - d.sx, d.y - d.sy) > 9 && !d.moved) { d.moved = true; this.hidePeek(); } };
    const end = (drop: boolean) => (q: PointerEvent) => { if (this.drag && q.pointerId !== this.drag.id) return; if (this.drag) { this.drag.x = q.clientX || this.drag.x; this.drag.y = q.clientY || this.drag.y; } window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel); this.release(drop); };
    const up = end(true), cancel = end(false);
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel);
    this.root.classList.add('dragnow'); this.moveDrag(0);
  }
  /** Finger position in arena tiles. On touch the target sits a little above the finger so it stays visible. */
  private tileAt(x: number, y: number, touch: boolean): [number, number, boolean] {
    const r = this.view.canvas.getBoundingClientRect(), py = y - (touch ? 34 : 0), [tx, ty] = this.view.toTile(x - r.left, py - r.top);
    // Over the cards means "changed my mind": letting go there never plays anything.
    const inside = tx > -1.6 && tx < RULES.arena.cols + 1.6 && ty > -1 && ty < RULES.arena.rows + 0.8 && y < this.host.getBoundingClientRect().bottom + (touch ? 12 : 2);
    return [Math.max(0.5, Math.min(RULES.arena.cols - 0.5, tx)), Math.max(0.5, Math.min(RULES.arena.rows - 0.5, ty)), inside];
  }
  /** Where a card would really land: the pointed spot, or the nearest legal one when the finger is just past the border. */
  private aim(card: CardId, x: number, y: number): { x: number; y: number; legal: boolean } {
    const at = this.match.nearestSpot(0, card, x, y, SNAP), [ax, ay] = at ?? [x, y], goal = this.script?.spot?.();
    if (goal && (this.script!.allow!(card, x, y) || (at && this.script!.allow!(card, ax, ay)))) return { x: goal.x, y: goal.y, legal: true };
    return { x: ax, y: ay, legal: !!at && this.script?.allow?.(card, ax, ay) !== false };
  }
  private preview(card: CardId | null, px = 0, py = 0, touch = false): boolean {
    const spot = card ? this.tileAt(px, py, touch) : null;
    if (!card || !spot?.[2]) { this.view.ghost = null; this.label.classList.remove('on'); this.script?.hover?.(false); return false; }
    const a = this.aim(card, spot[0], spot[1]), need = Math.ceil(CARDS[card].cost - this.energy() - 1e-6), ok = a.legal && need <= 0;
    this.script?.hover?.(ok); this.view.ghost = { card, x: a.x, y: a.y, valid: ok, waiting: a.legal && !ok, px: spot[0], py: spot[1] };
    const [text, tone] = !a.legal ? [t('hud.badSpot'), 'no'] : need > 0 ? [t('hud.waitEnergy', { n: need }), 'mid'] : [t(`card.${card}.name`), 'name'];
    const [lx, ly] = this.arenaPoint(a.x, a.y), r = this.host.getBoundingClientRect(), half = this.label.offsetWidth / 2 + 6;
    this.set(this.label, text); this.label.className = `glabel ${tone}${text ? ' on' : ''}`;
    const up = ly - r.top - this.view.tw * 3.4, y = up < 26 ? ly - r.top + this.view.tw * 1.6 : up;
    this.label.style.transform = `translate(${Math.max(half, Math.min(r.width - half, lx - r.left))}px, ${y}px) translate(-50%, -50%)`;
    return true;
  }
  /** Every frame: the card eases after the finger, leans into the movement, and melts into the preview over the arena. */
  private moveDrag(dt: number): void {
    const d = this.drag; if (!d) return;
    const over = this.preview(d.moved ? d.card : null, d.x, d.y, d.touch); if (over) d.out = true;
    const k = 1 - Math.exp(-dt * 60), tx = d.x, ty = d.y - (d.touch ? d.el.offsetHeight * 0.3 : 0), dx = (tx - d.rx) * k;
    d.rx += dx; d.ry += (ty - d.ry) * k; d.scale += ((over ? 0.3 : 1.14) - d.scale) * (1 - Math.exp(-dt * 22));
    d.tilt += ((dt ? Math.max(-20, Math.min(20, (dx / dt) * 0.02)) : 0) - d.tilt) * (1 - Math.exp(-dt * 14));
    d.el.style.transform = `translate(${d.rx - d.ox}px, ${d.ry - d.oy}px) translate(-50%, -50%) rotate(${d.tilt.toFixed(2)}deg) scale(${d.scale.toFixed(3)})`;
    d.el.style.opacity = String(Math.max(0, Math.min(1, (d.scale - 0.34) / 0.4)));
  }
  private release(drop: boolean): void {
    const d = this.drag; if (!d) return; this.drag = null; this.preview(null); this.root.classList.remove('dragnow'); const looked = !!this.held; this.hidePeek();
    const slot = this.slots[d.slot];
    if (drop && d.moved && d.out) {
      // Dropped on the arena: play it. If it cannot be played yet it stays picked, ready for another try. Back on the tray means never mind.
      const [x, y, inside] = this.tileAt(d.x, d.y, d.touch);
      if (inside && this.tryPlay(d.slot, x, y)) { this.select(-1); d.el.remove(); slot.classList.remove('lifted'); return; }
      if (!inside) this.script?.miss?.(this, d.card === this.script.spot?.()?.card ? 'wrongSpot' : 'wrongCard');
      this.select(inside && !this.script ? d.slot : -1);
    } else if (drop && !looked) this.select(this.selected === d.slot && !d.moved ? -1 : d.slot); // a shaky tap is still a tap
    else this.select(this.selected);
    // Not played: the card glides home instead of vanishing.
    const r = slot.getBoundingClientRect(), home = () => { d.el.remove(); slot.classList.remove('lifted'); };
    if (save.reducedMotion || !r.width) { home(); return; }
    d.el.animate([{ transform: d.el.style.transform, opacity: d.el.style.opacity }, { transform: `translate(${r.left - d.ox + r.width / 2}px, ${r.top - d.oy + r.height / 2}px) translate(-50%, -50%)`, opacity: 1 }], { duration: d.moved ? 230 : 110, easing: 'cubic-bezier(.2,.9,.3,1.05)', fill: 'forwards' }).onfinish = home;
    setTimeout(home, 400);
  }
  private select(i: number): void {
    if (i >= 0 && i !== this.selected) this.wasReady = this.energy() >= CARDS[this.match.players[0].hand[i]].cost;
    this.selected = i; this.slots.forEach((s, k) => s.classList.toggle('sel', k === i)); this.hand.classList.toggle('choosing', i >= 0);
    if (i < 0) { this.preview(null); this.root.classList.remove('waiting'); } this.showInfo(i < 0 ? null : this.match.players[0].hand[i]);
  }
  /** A short line above the hand while a card is picked: what to do next. */
  private showInfo(card: CardId | null): void { this.info.classList.toggle('on', !!card); this.hintKey = ''; }
  /** Held down: a small panel right above the card with everything about it. The battle goes on behind it. */
  private showPeek(card: CardId, slot: number): void {
    const d = CARDS[card], s = cardStats(card), get = (k: string) => s.find((q) => q.key === k)?.value, aim = aimText(card), boost = 1 + RULES.levels.bonusPerLevel * ((this.match.players[0].levels[card] ?? 1) - 1), rows: [string, string][] = [];
    const hpText = h('b'), hpBar = h('i'), hpRow = d.spell ? null : h('div', 'php', statIcon('hp'), h('div', 'pbar', hpBar, hpText));
    if (get('damage')) rows.push(['damage', get('damage')! + (d.count > 1 ? ` x${d.count}` : '')]); if (get('interval')) rows.push(['interval', get('interval')!]); if (d.speed) rows.push(['speed', speedWord(d.speed)]);
    if (d.spell) rows.push(['radius', get('radius')!]); else if (get('range')) rows.push(['range', get('range')!]); if (d.spell?.duration || d.lifetime) rows.push(['duration', get('duration')!]);
    this.peek.replaceChildren(h('div', 'phead', h('b', '', t(`card.${card}.name`)), classTag(d.cls)), hpRow ?? '', h('div', 'prows', ...rows.map(([k, v]) => h('span', '', statIcon(k), h('small', '', t(`stats.${k}`)), h('b', '', v)))), h('p', 'paim', svg(ICON.aim), h('span', '', `${t('targets.title')}: ${aim.name}`)), h('p', 'ppow', powerText(card)));
    this.held = { card, hp: hpRow && hpText, bar: hpRow && hpBar }; this.heldMax = Math.round(d.hp * boost); this.followHeld(); feedback.buzz(12);
    const r = this.slots[slot].getBoundingClientRect(), a = this.root.getBoundingClientRect(), w = Math.min(256, a.width - 16), x = Math.max(8, Math.min(a.width - w - 8, r.left - a.left + r.width / 2 - w / 2)); this.peek.style.width = w + 'px'; this.peek.style.left = x + 'px'; this.peek.style.bottom = a.bottom - r.top + 16 + 'px'; this.peek.style.setProperty('--tip', r.left - a.left + r.width / 2 - x + 'px'); this.peek.classList.add('on');
  }
  private heldMax = 0;
  private hidePeek(): void { window.clearTimeout(this.holdTimer); this.held = null; this.peek.classList.remove('on'); }
  /** If this card is already fighting, the panel shows the health it has right now. */
  private followHeld(): void {
    const q = this.held; if (!q?.hp) return; let u: Unit | null = null; for (const o of this.match.units) if (o.side === 0 && o.card === q.card && (!u || o.id > u.id)) u = o;
    const max = u?.maxHp ?? this.heldMax, now = Math.max(0, Math.round(u?.hp ?? max)); this.set(q.hp, `${now} / ${max}`); q.bar!.style.width = (now / max) * 100 + '%';
  }
  /** Tap a card and then the arena. */
  private tapArena(e: PointerEvent): void {
    if (!this.view || this.drag || this.over || this.paused || this.halt) return;
    if (!this.tileAt(e.clientX, e.clientY, false)[2]) return;
    if (this.selected >= 0) { this.place(e); return; }
  }
  /** Second tap: press to see exactly where the card lands, slide to adjust, let go to play. Sliding off the arena cancels. */
  private placing = false;
  private place(e: PointerEvent): void {
    if (this.placing) return; e.preventDefault(); this.placing = true;
    const slot = this.selected, card = this.match.players[0].hand[slot], id = e.pointerId, show = (q: PointerEvent) => this.preview(card, q.clientX, q.clientY);
    show(e);
    const move = (q: PointerEvent) => { if (q.pointerId === id) show(q); };
    const end = (drop: boolean) => (q: PointerEvent) => {
      if (q.pointerId !== id) return;
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', stop); this.placing = false;
      const [x, y, inside] = this.tileAt(q.clientX, q.clientY, false);
      if (drop && inside && this.selected === slot) { if (this.tryPlay(slot, x, y)) { this.select(-1); return; } }
      if (q.pointerType !== 'mouse' || !inside) this.preview(null);
    };
    const up = end(true), stop = end(false);
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', stop);
  }
  private tryPlay(slot: number, x: number, y: number): boolean {
    const m = this.match, card = m.players[0].hand[slot]; if (this.over || this.paused || this.halt) return false;
    const need = Math.ceil(CARDS[card].cost - this.energy() - 1e-6), a = this.aim(card, x, y);
    if (this.online && this.sent?.slot === slot) return false;
    if (need > 0) { feedback.play('deny'); feedback.buzz([12, 40, 12]); this.energyBar.classList.remove('shake'); void this.energyBar.offsetWidth; this.energyBar.classList.add('shake'); return false; }
    if (!a.legal && this.script?.miss) { this.script.miss(this, card === this.script.spot?.()?.card ? 'wrongSpot' : 'wrongCard'); this.view.reject(x, y); return false; }
    if (!a.legal) { this.deny(t('hud.badSpot')); this.view.reject(x, y); return false; }
    if (this.online) return this.sendPlay(slot, card, a.x, a.y);
    m.events = []; if (!m.play(0, slot, a.x, a.y)) return false;
    this.view.handle(m.events, m); m.events = []; this.showInfo(null); this.refreshHand();
    this.root.classList.remove('played'); void this.root.offsetWidth; this.root.classList.add('played'); return true;
  }
  /** Online: the server decides. Until its answer arrives the card waits, dimmed, and its energy counts as spent. */
  private sent: { slot: number; card: CardId; cost: number } | null = null;
  private readonly note = h('div', 'netnote');
  private sendPlay(slot: number, card: CardId, x: number, y: number): boolean {
    if (this.sent) return false; if (this.online!.lost) { this.deny(t('online.err.net')); return false; }
    this.sent = { slot, card, cost: CARDS[card].cost }; this.slots[slot].classList.add('sent'); this.view.mark(x, y); feedback.play('pick'); feedback.buzz(10); this.showInfo(null);
    this.online!.play(card, x, y).catch((e) => { if (this.stopped) return; this.clearSent(); if (!this.over) this.deny(t(`online.err.${e instanceof NetError ? e.code : 'bad'}`)); }); return true;
  }
  private clearSent(): void { if (this.sent) this.slots[this.sent.slot].classList.remove('sent'); this.sent = null; }
  /** Energy that is really free to use. */
  private energy(): number { return this.match.players[0].energy - (this.sent?.cost ?? 0); }
  private netFrame(dt: number): void {
    const o = this.online!, s = o.session, m = this.match; o.repair();
    s.advance(dt, () => {
      this.view.handle(m.events, m); for (const e of m.events) { this.onEvent(e); if (e.type === 'play' && e.side === 0) { if (this.sent?.card === e.card) this.clearSent(); this.refreshHand(); this.root.classList.remove('played'); void this.root.offsetWidth; this.root.classList.add('played'); } }
    });
    if (s.jumped) { s.jumped = false; this.clearSent(); this.view.begin(m); this.view.handle(m.units.map((unit) => ({ type: 'spawn' as const, unit })), m); this.refreshHand(); }
    this.view.takeFreeze(dt);
    const left = Math.max(0, Math.ceil((o.foeUntil - Date.now()) / 1000)), text = o.end || o.paused ? '' : o.lost ? t('online.reconnecting') : s.broken ? t('online.syncing') : o.foe === 'away' ? t(left ? 'online.foeAway' : 'online.foeSoon', { name: this.foe, n: left }) : this.botNote > 0 && (this.botNote -= dt) > 0 ? t('online.foeBot', { name: this.foe }) : ''; this.halted(); this.set(this.note, text); this.note.classList.toggle('on', !!text);
    if (o.end) { const natural = o.end.reason === 'time' || o.end.reason === 'takeover'; this.endWait += dt; if (!natural || s.behind <= 0 || this.endWait > 2) { this.clearSent(); m.result = o.end.result; this.finish(o.end.result); } }
  }
  private endWait = 0; private botNote = 0; private foeName: HTMLElement | null = null; private halt: { root: HTMLElement; clock: HTMLElement; text: HTMLElement } | null = null;
  /** A bot in the opponent's seat is always called a bot. */
  private seatName(): void { const bot = this.online?.foe === 'bot'; if (!this.foeName) return; this.foeName.replaceChildren(...(bot ? [svg(ICON.bot, 'botico')] : []), bot ? t('result.bot') : this.foe); this.foeName.classList.toggle('isbot', bot); }
  /** A friendly battle stands still while somebody is missing. This says why, and is always a way out. */
  private halted(): void {
    const o = this.online!; if (!o.paused || this.over) { this.halt?.root.remove(); this.halt = null; return; }
    if (!this.halt) {
      this.release(false); this.select(-1); this.leaving?.(); const clock = h('b', 'hclock'), text = h('p'), out = button('btn plain', () => { out.classList.add('off'); feedback.play('tap'); o.quit('leave'); }, t('online.leaveMatch'));
      this.halt = { clock, text, root: h('div', 'halt', h('div', 'sheet', h('div', 'hico', svg(ICON.offline)), h('h2', '', t('online.pausedTitle')), text, h('div', 'dots', h('i'), h('i'), h('i')), clock, out, h('p', 'small', t('online.leaveFree')))) }; this.halt.root.setAttribute('role', 'alertdialog'); this.root.append(this.halt.root); feedback.play('deny');
    }
    this.set(this.halt.text, t(o.lost ? 'online.pausedMe' : 'online.pausedFoe', { name: this.foe })); const n = Math.max(0, Math.ceil((o.foeUntil - Date.now()) / 1000)); this.set(this.halt.clock, o.lost || !o.foeUntil ? '' : `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`);
  }
  private deny(text: string): void { feedback.play('deny'); feedback.buzz([12, 40, 12]); toast(text); }

  refreshHand(first = false): void {
    const p = this.match.players[0], from = this.nextSlot.getBoundingClientRect();
    p.hand.forEach((c, i) => {
      if (this.shown[i] === c) return; this.shown[i] = c;
      if (!c) { this.slots[i].replaceChildren(); return; }
      const el = cardEl(c, { plain: true }); el.append(h('div', 'dim')); this.slots[i].replaceChildren(el); if (save.reducedMotion) return;
      // A drawn card travels from "Next" to its slot. The opening hand is dealt from below.
      const r = this.slots[i].getBoundingClientRect(), k = Math.max(0.3, from.width / (r.width || 1));
      const start = first ? 'translateY(90px) rotate(9deg) scale(.7)' : `translate(${from.left + from.width / 2 - r.left - r.width / 2}px, ${from.top + from.height / 2 - r.top - r.height / 2}px) scale(${k})`;
      el.animate([{ transform: start, opacity: first ? 0 : 1 }, { transform: first ? 'translateY(-6px)' : 'translateY(-9px) scale(1.05)', opacity: 1, offset: 0.72 }, { transform: 'none' }], { duration: 380, delay: first ? i * 75 : 0, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'backwards' });
    });
    const n = p.queue[0] ?? null; if (n !== this.shownNext) { this.shownNext = n; const e = n && cardEl(n, { plain: true }); this.nextSlot.replaceChildren(...(e ? [e] : [])); if (e && !save.reducedMotion) e.animate([{ transform: 'scale(.3)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, delay: first ? 380 : 170, easing: 'cubic-bezier(.2,.9,.3,1.2)', fill: 'backwards' }); }
  }
  /** The lesson lights up the energy bar while it talks about it. */
  teachEnergy(on: boolean): void { this.energyBar.classList.toggle('teach', on); }
  slotEl(card: CardId): HTMLElement | null { const i = this.match.players[0].hand.indexOf(card); return i < 0 ? null : this.slots[i]; }
  arenaPoint(x: number, y: number): [number, number] { const r = this.view.canvas.getBoundingClientRect(); const p = this.view.cam.at(x, y); return [r.left + p.x, r.top + p.y]; }

  // ---------------------------------------------------------------- loop

  private frame(dt: number): boolean {
    if (this.stopped) return false;
    if (this.paused) return true;
    // Behind closed doors: draw a few times so everything is ready, then leave the phone alone.
    if (this.gated && this.warmed++ > 4) return true;
    const m = this.match; let simDt = 0;
    if (this.gated && !this.online) simDt = 0;
    else if (this.intro > 0 && !this.script && !this.online) this.intro -= dt;
    else if (this.online && !this.over) { this.netFrame(dt); simDt = dt; }
    else if (!this.over) {
      const run = (dt - this.view.takeFreeze(dt)) * (this.script?.speed?.() ?? 1);
      this.acc = Math.min(0.2, this.acc + run); simDt = run;
      this.script?.update(run, this, dt); this.flush();
      while (this.acc >= DT) { this.acc -= DT; this.bot?.update(); this.flush(); m.step(); this.view.handle(m.events, m); for (const e of m.events) this.onEvent(e); m.events = []; if (m.result) { this.finish(m.result); break; } }
    } else simDt = dt * 0.35;
    const painted = this.view.frame(m, dt, simDt, this.over ? 1 : this.online ? this.online.session.alpha : this.acc / DT);
    if (painted && !this.over) feedback.play('paint');
    const picked = this.drag?.card ?? (this.selected >= 0 ? m.players[0].hand[this.selected] : null); this.hud(dt, picked); this.moveDrag(dt); this.view.choosing = !!picked && CARDS[picked].kind !== 'spell';
    this.watchPick(); this.followHeld();
    if (this.endT > 0) { this.endT -= dt; if (this.endT <= 0) { this.stop(); this.onEnd({ id: this.battleId, match: m, result: m.result!, difficulty: this.difficulty, online: this.online && { ...this.online.end!, foe: this.online.end!.absent === 'foe' ? t('online.standIn', { name: this.foe }) : this.foe, kind: this.online.session.start.kind, known: social.friends.some((f) => f.code === this.online!.session.start.foe.code), me: this.online.session.start.me.name } }); return false; } }
    return true;
  }
  /** The picked card waits for energy by itself: a ring fills around it, and it calls out the moment it can be played. */
  private wasReady = true; private hintKey = '';
  private watchPick(): void {
    if (this.selected < 0 || this.over || this.drag) { if (this.selected < 0) this.hintKey = ''; return; }
    const p = this.match.players[0], card = p.hand[this.selected]; if (!card) return;
    const cost = CARDS[card].cost, need = Math.ceil(cost - this.energy() - 1e-6), ready = need <= 0;
    this.slots[this.selected].style.setProperty('--fill', String(Math.min(1, p.energy / cost))); this.root.classList.toggle('waiting', !ready);
    if (ready !== this.wasReady) this.preview(null); // the shown spot was judged with the old energy
    if (ready && !this.wasReady) { feedback.play('ready'); feedback.buzz(14); const s = this.slots[this.selected]; s.classList.remove('now'); void s.offsetWidth; s.classList.add('now'); }
    this.wasReady = ready;
    const key = ready ? 'r' + CARDS[card].kind : 'w' + need; if (key === this.hintKey) return; this.hintKey = key;
    this.info.className = `info on ${ready ? 'go' : 'wait'}`; this.info.textContent = ready ? t(CARDS[card].kind === 'spell' ? 'hud.readySpell' : 'hud.readyTap') : t('hud.waitEnergy', { n: need });
  }
  /** step() clears events, so anything a card play produced must be shown before the next step. */
  private flush(): void { if (this.match.events.length) { this.view.handle(this.match.events, this.match); this.match.events = []; } }

  private onEvent(e: SimEvent): void { if (e.type === 'phase') this.onPhase(e.phase); else if (e.type === 'towerDown' && e.left && !this.match.result && this.match.phase !== 'overtime' && !this.script) this.say(t(e.unit.side === 1 ? 'hud.towerWon' : 'hud.towerLost'), 1300, e.unit.side === 1 ? 'mine' : 'alert'); }
  private onPhase(p: string): void { if (p === 'fast') { this.say(t('hud.fast'), 1500, 'ribbon'); this.energyBar.classList.add('fast'); feedback.play('fast'); feedback.scene('fast'); feedback.buzz([20, 40, 20]); } else if (p === 'overtime') { this.say(t('hud.overtime'), 2000, 'glass', t('hud.overtimeRule')); feedback.play('fast'); this.lastTick = 99; } }
  private finish(r: MatchResult): void {
    this.release(false); this.select(-1); this.over = true; this.endT = 60; this.root.classList.add('over'); feedback.scene('off');
    const why = this.online?.end?.reason; if (this.leaving) this.leaving();
    const headline = why === 'surrender' ? (r.winner === 0 ? t('online.foeQuit', { name: this.foe }) : t('online.youQuit')) : why === 'left' && r.winner === 0 ? t('online.foeLeft', { name: this.foe }) : why === 'void' ? t('online.voided') : t(r.takeover ? (r.winner === 1 ? 'hud.takenOver' : 'hud.takeover') : r.winner === null || r.towers[0] === r.towers[1] ? 'hud.timeUp' : r.overtime ? 'hud.lastTower' : 'hud.moreTowers');
    this.say(headline, 850, 'big'); feedback.play('thud');
    // First the arena has its moment, then the bar is shown and the winner's color takes all of it.
    setTimeout(() => { if (!this.stopped) playFinale(this.root, r, [t('hud.you'), this.online ? this.foe : t('result.bot')], headline, () => r.winner !== null && this.view.flood(r.winner), () => (this.endT = 0.01)); }, r.takeover ? 1500 : 1000);
  }
  private gated = false; private warmed = 0; private heatT = 0;
  /** Fighters in contact, fallen towers, a close score and little time all raise the music. */
  private warmth(dt: number): void { this.heatT -= dt; if (this.heatT > 0) return; this.heatT = 0.6; const m = this.match, w = m.units.filter((u) => !u.def.tower && u.hp < u.maxHp).length, down = m.units.filter((u) => u.def.tower).length, low = m.units.some((u) => u.def.tower && u.hp < u.maxHp * 0.35); feedback.heat(0.12 + Math.min(0.4, w * 0.06) + (m.hasTowers ? (4 - down) * 0.18 : 0) + (low ? 0.2 : 0) + (1 - m.timeLeft() / RULES.match.lengthSec) * 0.15 + (m.phase === 'overtime' ? 0.4 : 0)); }
  private shareShown = 0.5; private trend = 0;
  private hud(dt: number, picked: CardId | null): void {
    const m = this.match, p = m.players[0]; const s = m.share(0); if (!this.over) this.warmth(dt);
    this.shareShown += (s - this.shareShown) * Math.min(1, dt * 9);
    // Who is pushing right now: arrows run along the bar in the direction the front is moving.
    this.trend += (s - this.trend) * Math.min(1, dt * 0.35); if (m.tick < 5) this.trend = s; const push = this.over ? 0 : Math.max(-1, Math.min(1, (s - this.trend) * 14));
    this.drawTug(s, push);
    for (const side of [0, 1] as const) { this.tws[side].forEach((el, i) => { const left = m.units.find((u) => u.def.tower && u.side === side && (u.x > RULES.arena.cols / 2) === (i === 1)), hp = left ? Math.max(0, left.hp / left.maxHp) : 0; if (hp === this.twHp[side][i]) return; if (hp < this.twHp[side][i] - 0.01 && !el.classList.contains('ouch')) { el.classList.add('ouch'); setTimeout(() => el.classList.remove('ouch'), 300); } this.twHp[side][i] = hp; this.set(this.alive[side], String(this.twHp[side].filter((q) => q > 0).length)); el.style.setProperty('--hp', String(hp)); el.classList.toggle('down', hp <= 0); }); }
    const left = m.timeLeft(), sec = Math.ceil(left - 0.001), txt = this.script ? '' : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    if (txt !== this.lastClock) { this.lastClock = txt; this.clockText.textContent = txt; this.clock.classList.toggle('hot', sec <= 10 || m.phase === 'overtime'); if (sec <= 10 && sec > 0 && sec < this.lastTick && !this.over) { this.lastTick = sec; feedback.play('tick'); this.say(String(sec), 520, 'count'); } }
    this.set(this.clockSub, m.phase === 'overtime' ? t('hud.extra') : m.phase === 'fast' ? t('hud.x2') : t('hud.left'));
    const max = RULES.energy.max, now = Math.max(0, this.energy()), whole = Math.floor(now + 1e-6), cost = picked ? CARDS[picked].cost : 0;
    // The meter glides on every picture, between the steps of the battle: slowly while it fills, quickly when something was paid.
    this.level = this.level < 0 || save.reducedMotion ? now : this.level + (now - this.level) * (1 - Math.exp(-dt * (now < this.level ? 13 : 9))); const e = Math.round((this.level / max) * 2000) / 2000;
    if (e !== this.cellShown) { this.cellShown = e; this.liquid.style.transform = `translate3d(${(e - 1) * 100}%,0,0)`; } this.energyBar.classList.toggle('dry', now < 1); this.energyBar.classList.toggle('full', now >= max - 0.01);
    // A drop lands: the number hops and a light runs through the tube.
    if (whole !== this.whole) { if (whole > this.whole && this.whole >= 0 && !save.reducedMotion) { this.energyNum.animate([{ transform: 'scale(1.55)' }, { transform: 'scale(.92)', offset: 0.55 }, { transform: 'none' }], 320); this.liquid.animate([{ filter: 'brightness(1.75)' }, { filter: 'none' }], 380); this.energyBar.querySelector('.edrop:last-of-type')?.animate([{ transform: 'scale(1.2,.86)' }, { transform: 'scale(.93,1.1)', offset: 0.45 }, { transform: 'none' }], 340); } this.whole = whole; this.set(this.energyNum, String(whole)); this.energyNum.classList.toggle('two', whole >= max); }
    this.energyBar.style.setProperty('--c', String(cost / max)); this.energyBar.classList.toggle('short', cost > this.energy() + 1e-6);
    p.hand.forEach((c, i) => { const el = this.slots[i].firstElementChild as HTMLElement | null; if (!el || !c) return; const need = Math.min(1, Math.max(0, this.energy()) / CARDS[c].cost), dim = el.lastElementChild as HTMLElement; dim.style.transform = `scaleY(${1 - need})`; el.classList.toggle('ready', need >= 1); el.classList.toggle('poor', need < 1); });
    for (const [side, el] of [[0, this.boost], [1, this.boostBot]] as const) { const b = Math.round(m.comebackBonus(side) * 100); el.classList.toggle('on', b >= 1); if (b >= 1) this.set(el, t('hud.comeback', { n: b })); }
    this.energyBar.classList.toggle('back', m.comebackBonus(0) >= 0.01);
  }
  private drawTug(share: number, push: number): void {
    const c = this.tug, d = Math.min(2.5, window.devicePixelRatio || 1), w = c.clientWidth, ht = c.clientHeight; if (!w) return;
    if (this.tugW !== w * d) { this.tugW = w * d; c.width = Math.round(w * d); c.height = Math.round(ht * d); }
    const g = c.getContext('2d')!, a = Math.round(share * 100), pal = palettes(); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, ht);
    drawTug(g, 5, 4, w - 10, ht - 11, { share: this.shareShown, time: performance.now() / 1000, you: pal[0], foe: pal[1], push, wild: Math.abs(push) * 0.35, text: [a, 100 - a] });
    if (Math.abs(push) > 0.15) { const f = Math.sign(push), x = 5 + (w - 10) * this.shareShown; for (let i = 0; i < 3; i++) { const k = (performance.now() / 620 + i / 3) % 1, px = x - f * (24 - k * 18), y = 4 + (ht - 11) / 2; g.globalAlpha = Math.sin(k * Math.PI) * Math.min(1, Math.abs(push) * 2); g.beginPath(); g.moveTo(px - f * 3, y - 5); g.lineTo(px + f * 3, y); g.lineTo(px - f * 3, y + 5); g.lineWidth = 3; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.stroke(); } g.globalAlpha = 1; }
  }
  private set(e: HTMLElement, v: string): void { if (e.textContent !== v) e.textContent = v; }

  private leaving: (() => void) | null = null;
  /** Stands still while a question is on screen. Online battles never stand still. */
  hold(on: boolean): void { if (this.online || this.over) return; this.release(false); this.paused = on; }
  private pause(): void {
    if (this.paused || this.over) return;
    if (this.online) { if (this.leaving) return; const d = modal('small', h('div', 'sheet', h('h2', '', t('online.surrenderAsk')), h('p', '', t('online.menu')), button('btn go', () => this.leaving?.(), t('online.stay')), button('btn plain danger', () => { this.leaving?.(); this.online!.quit('surrender'); }, t('online.surrender')))); this.leaving = () => { d.close(); this.leaving = null; }; return; } this.paused = true; this.release(false);
    const d = modal('small', h('div', 'sheet', h('h2', '', t('hud.pause')),
      button('btn go', () => { d.close(); this.paused = false; }, t('hud.resume')), button('btn plain', () => { d.close(); this.leave(); }, t(this.script ? 'tutorial.skip' : 'hud.quit'))));
  }
  /** Another battle takes over: stop quietly. */
  abandon(): void { if (this.stopped) return; this.release(false); this.stop(); }
  leave(): void { this.stop(); this.onEnd(null); }
}
