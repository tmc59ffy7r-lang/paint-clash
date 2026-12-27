import { CARD_IDS, CARDS, RULES, type CardId, type Difficulty } from '../src/data';
import { Bot } from '../src/sim/bot';
import { Match } from '../src/sim/match';
import { Rng } from '../src/sim/rng';

/** Try numbers without editing the data files: PATCH='{"cards":{"needle":{"hp":200}},"rules":{}}' npm run balance */
function merge(into: any, from: any): void { for (const k in from) { if (from[k] && typeof from[k] === 'object' && !Array.isArray(from[k])) merge((into[k] ??= {}), from[k]); else into[k] = from[k]; } }
if (process.env.PATCH) { const p = JSON.parse(process.env.PATCH); merge(CARDS, p.cards ?? {}); merge(RULES, p.rules ?? {}); }

/** Random valid deck: 8 different cards, at least 5 characters, and at least one answer to flying units. */
export function randomDeck(rng: Rng): CardId[] {
  for (;;) {
    const d = rng.shuffle(CARD_IDS.slice()).slice(0, 8);
    if (d.filter((c) => CARDS[c].kind === 'unit').length >= 5 && d.some((c) => CARDS[c].hits === 'both')) return d;
  }
}
export interface GameReport { decks: [CardId[], CardId[]]; match: Match; maxUnits: number; stuck: number; /** Tower health of side 0 minus side 1 at half time, in towers. */ midTowers: number }
export function playGame(seed: number, decks: [CardId[], CardId[]], skill: [Difficulty, Difficulty] = ['hard', 'hard']): GameReport {
  const match = new Match({ seed, decks });
  const bots = [new Bot(match, 0, skill[0], seed * 7 + 1), new Bot(match, 1, skill[1], seed * 13 + 5)];
  let maxUnits = 0, stuck = 0, midTowers = 0;
  while (!match.result) {
    const order = match.tick & 1 ? [1, 0] : [0, 1];
    for (const i of order) bots[i].update();
    match.step();
    if (match.tick === (RULES.match.lengthSec / 2) * RULES.tickRate) for (const s of [0, 1] as const) for (const u of match.towers(s)) midTowers += ((s ? -1 : 1) * u.hp) / u.maxHp;
    if (match.units.length > maxUnits) maxUnits = match.units.length;
    for (const u of match.units) if (u.stuckTime > 2) { stuck++; if (process.env.STUCK && stuck === 30) console.error('stuck', seed, u.card, u.side, match.time.toFixed(1), u.x.toFixed(1), u.y.toFixed(1), u.goal, u.target?.card, match.units.filter((o) => o !== u && Math.hypot(o.x - u.x, o.y - u.y) < 2.5).map((o) => o.card + o.side).join()); }
  }
  return { decks, match, maxUnits, stuck, midTowers };
}
