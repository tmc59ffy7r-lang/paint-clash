/** How good is one bot against another, on mirrored decks? npx tsx tools/vs.ts '{"base":"hard","plan":1}' '{"base":"hard","plan":0}' 200 */
import { BOTS, type BotDef, type CardId, type Difficulty } from '../src/data';
import { Rng } from '../src/sim/rng';
import { playGame, randomDeck } from './lib';
const bots = BOTS as Record<string, BotDef>, [A, B] = [2, 3].map((k) => JSON.parse(process.argv[k])), N = Number(process.argv[4] ?? 200); let w = 0, n = 0;
bots.A = { ...bots[A.base], ...A }; bots.B = { ...bots[B.base], ...B };
for (let i = 0; i < N; i++) { const d = randomDeck(new Rng(50 + (i >> 1))) as CardId[], first = i & 1, g = playGame(i + 1, [d, d.slice()], (first ? ['A', 'B'] : ['B', 'A']) as unknown as [Difficulty, Difficulty]), r = g.match.result!; if (r.winner !== null) { n++; if (r.winner === (first ? 0 : 1)) w++; } }
console.log(process.argv[2], 'beats', process.argv[3], ((100 * w) / n).toFixed(0) + '%');
