import { CARDS, type CardId } from '../data';
import data from '../data/today.json';
import { Rng } from '../sim/rng';
import type { CardStats } from '../sim/types';
import type { ChestTier } from './rewards';
import { persist, save, today, upgradeNeeds, type Task } from './save';

/** What a day holds: a bonus for each of the first wins, and three small tasks. All numbers are in data/today.json. */
export interface Bonus { coins?: number; gems?: number; chest?: ChestTier }
export const FIRST_WINS = data.firstWins as Bonus[];
const T = data.tasks;
export const rewardOf = (task: Task): Bonus => T[task.slot].reward;
export const taskDone = (k: Task): boolean => k.have >= k.need;
const give = (b: Bonus): void => { save.coins += b.coins ?? 0; save.gems += b.gems ?? 0; };

/** The tasks of a day. The date decides, so reopening the game shows the same ones. */
function draw(day: string): Task[] {
  const r = new Rng([...day].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 11)), pick = <V>(l: readonly V[]): V => l[Math.floor(r.next() * l.length)];
  const spare = save.owned.filter((c) => !save.deck.includes(c)), paint = T.paint.need as Partial<Record<CardId, number>>, brush = save.deck.filter((c) => paint[c]), any = pick(T.any.of), out: Task[] = [];
  const tryOut = spare.length ? spare : save.owned; out.push({ slot: 'try', kind: 'play', card: pick(tryOut), need: T.try.need, have: 0, got: false });
  const b = brush.length ? pick(brush) : undefined; out.push(b ? { slot: 'paint', kind: 'tiles', card: b, need: paint[b]!, have: 0, got: false } : { slot: 'paint', kind: 'ground', need: T.paint.otherwise, have: 0, got: false });
  // Never the same thing twice.
  const last = any.kind === out[1].kind ? T.any.of[0] : any; out.push({ slot: 'any', kind: last.kind as Task['kind'], need: last.need, have: 0, got: false }); return out;
}
/** Today's wins and tasks. On a new day it starts over; a reward that was finished but not collected is paid out first. */
export function todayNow(): typeof save.today {
  const day = today(); if (save.today.day !== day || !save.today.tasks.length) { for (const k of save.today.tasks) if (taskDone(k) && !k.got) give(rewardOf(k)); save.today = { day, wins: 0, tasks: draw(day) }; persist(); }
  return save.today;
}
export interface Fought { won: boolean; stats: [CardId, CardStats][]; /** Enemy towers brought down. */ towers: number }
/** Counts a finished battle, once. Returns the bonus of a first win and the tasks this battle finished. */
export function countBattle(b: Fought): { bonus: Bonus | null; wins: number; done: Task[] } {
  const d = todayNow(), own = b.stats.filter(([c]) => !CARDS[c].tower), sum = (f: (c: CardId, s: CardStats) => number) => own.reduce((a, [c, s]) => a + f(c, s), 0), done: Task[] = [];
  for (const k of d.tasks) {
    if (taskDone(k)) continue; const s = k.card ? own.find(([c]) => c === k.card)?.[1] : undefined;
    k.have = Math.min(k.need, k.have + (k.kind === 'play' ? s?.played ?? 0 : k.kind === 'tiles' ? s?.tiles ?? 0 : k.kind === 'battles' ? 1 : k.kind === 'wins' ? Number(b.won) : k.kind === 'towers' ? b.towers : k.kind === 'spells' ? sum((c, q) => (CARDS[c].kind === 'spell' ? q.played : 0)) : sum((_, q) => q.tiles)));
    if (taskDone(k)) done.push(k);
  }
  const bonus = b.won ? FIRST_WINS[d.wins] ?? null : null; if (bonus) { d.wins++; give(bonus); } persist(); return { bonus, wins: d.wins, done };
}
/** Collects a finished task, once. */
export function claimTask(i: number): Bonus | null { const k = todayNow().tasks[i]; if (!k || k.got || !taskDone(k)) return null; k.got = true; const b = rewardOf(k); give(b); persist(); return b; }
export const waiting = (): number => todayNow().tasks.filter((k) => taskDone(k) && !k.got).length;
export const allDone = (): boolean => { const d = todayNow(); return d.wins >= FIRST_WINS.length && d.tasks.every((k) => k.got); };

/** The card of the deck that is closest to its next level. */
export function nextUpgrade(): { card: CardId; copies: number; coins: number; share: number } | null {
  const list = save.deck.flatMap((card) => { const n = upgradeNeeds(card); if (!n) return []; const have = save.copies[card]; return [{ card, copies: Math.max(0, n.copies - have), coins: Math.max(0, n.coins - save.coins), share: Math.min(1, have / n.copies) }]; });
  return list.sort((a, b) => Number(a.copies > 0) - Number(b.copies > 0) || a.copies - b.copies || b.share - a.share || a.coins - b.coins)[0] ?? null;
}
