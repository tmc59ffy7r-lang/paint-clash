/** Win rate of one card: it is always in one deck and never in the other. npx tsx tools/one.ts roller 400   (PATCH works as everywhere) */
import { playGame, randomDeck } from './lib'; import { Rng } from '../src/sim/rng'; import type { CardId } from '../src/data';
const c = process.argv[2] as CardId, n = Number(process.argv[3] ?? 400); let w = 0, d = 0, tiles = 0, dmg = 0, plays = 0;
for (let i = 0; i < n; i++) {
  const r = new Rng(900000 + (i >> 1)); let a = randomDeck(r), b = randomDeck(r); while (!a.includes(c)) a = randomDeck(r); while (b.includes(c)) b = randomDeck(r);
  const g = playGame(i + 1, i & 1 ? [b, a] : [a, b], ['hard', 'hard']), side = i & 1, res = g.match.result!; if (res.winner === null) continue; d++; if (res.winner === side) w++;
  const s = g.match.players[side].stats[c]; if (s) { tiles += s.tiles; dmg += s.damage; plays += s.played; }
}
console.log(c.padEnd(8), ((100 * w) / d).toFixed(1) + '%', `tiles/play ${(tiles / plays).toFixed(1)} damage/play ${(dmg / plays).toFixed(0)}`, process.env.PATCH ?? '');
