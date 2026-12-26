/** Does thinking pay off? The same bot at the same speed, with and without strategy, on mirrored decks. Usage: npm run skill -- 200 */
import { BOTS, type BotDef, type CardId, type Difficulty } from '../src/data';
import { Rng } from '../src/sim/rng';
import { playGame, randomDeck } from './lib';
const N = Number(process.argv[2] ?? 200), bots = BOTS as Record<string, BotDef>;
bots.careless = { ...bots.hard, noise: 2.6, useCounters: 0, useCombos: 0, trackEnergy: false, spellSkill: 0.3, placementTries: 1 };
bots.noFormation = { ...bots.hard, useCombos: 0 };
bots.noCounters = { ...bots.hard, useCounters: 0 };
for (const [a, b] of [['hard', 'careless'], ['hard', 'noFormation'], ['hard', 'noCounters'], ['hard', 'normal'], ['normal', 'easy']]) {
  let w = 0, n = 0, spentA = 0, spentB = 0;
  for (let i = 0; i < N; i++) {
    const r = new Rng(50 + (i >> 1)), d = randomDeck(r) as CardId[], first = i & 1;
    const g = playGame(i + 1, [d, d.slice()], (first ? [a, b] : [b, a]) as [Difficulty, Difficulty]), me = first ? 0 : 1, res = g.match.result!;
    spentA += g.match.players[me].energySpent; spentB += g.match.players[1 - me].energySpent;
    if (res.winner !== null) { n++; if (res.winner === me) w++; }
  }
  console.log(`${a} beats ${b}`.padEnd(28), `${((100 * w) / n).toFixed(0)}%`.padStart(4), `  energy spent per match ${(spentA / N).toFixed(0)} vs ${(spentB / N).toFixed(0)}`);
}
