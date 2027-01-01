/** Bot-vs-bot balance report. Usage: npm run balance -- 4000 [easy|normal|hard] [first match number, to test on different decks] */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { CARD_IDS, RULES, type CardId, type Difficulty } from '../src/data';
import { Rng } from '../src/sim/rng';
import { playGame, randomDeck } from './lib';

interface Row { d0: CardId[]; d1: CardId[]; winner: number; takeover: boolean; down: number; overtime: boolean; time: number; mid: number; midT: number; maxUnits: number; stuck: number; plays: number; tiles: Record<string, number>; dmg: Record<string, number>; played: Record<string, number> }

function run(from: number, to: number, skill: Difficulty): Row[] {
  const rows: Row[] = [];
  for (let i = from; i < to; i++) {
    // Each pair of decks is played twice with the sides swapped.
    const r = new Rng(1000 + (i >> 1));
    const a = randomDeck(r), b = randomDeck(r);
    const decks: [CardId[], CardId[]] = i & 1 ? [b, a] : [a, b];
    const g = playGame(i + 1, decks, [skill, skill]);
    const res = g.match.result!;
    const tiles: Record<string, number> = {}, dmg: Record<string, number> = {}, played: Record<string, number> = {};
    for (const p of g.match.players) for (const [c, s] of Object.entries(p.stats)) { tiles[c] = (tiles[c] ?? 0) + s.tiles; dmg[c] = (dmg[c] ?? 0) + s.damage; played[c] = (played[c] ?? 0) + s.played; }
    rows.push({ d0: decks[0], d1: decks[1], winner: res.winner ?? -1, takeover: res.takeover, down: 4 - res.towers[0] - res.towers[1], overtime: res.overtime, time: res.time, mid: g.match.history[RULES.match.lengthSec / 2] ?? -1, midT: g.midTowers, maxUnits: g.maxUnits, stuck: g.stuck, plays: g.match.players[0].plays.length + g.match.players[1].plays.length, tiles, dmg, played });
  }
  return rows;
}

if (!isMainThread) {
  parentPort!.postMessage(run(workerData.from, workerData.to, workerData.skill));
} else {
  const N = Number(process.argv[2] ?? 2000);
  const skill = (process.argv[3] ?? 'hard') as Difficulty;
  const first = Number(process.argv[4] ?? 0);
  const W = Math.max(1, cpus().length);
  const step = Math.ceil(N / W / 2) * 2;
  const file = fileURLToPath(import.meta.url);
  const jobs = Array.from({ length: W }, (_, w) => new Promise<Row[]>((ok, no) => {
    const wk = new Worker(`import('tsx/esm/api').then(({ register }) => { register(); return import(${JSON.stringify(file)}); })`, { eval: true, workerData: { from: first + w * step, to: first + Math.min(N, (w + 1) * step), skill } });
    wk.on('message', ok); wk.on('error', no);
  }));
  const rows = (await Promise.all(jobs)).flat();
  const decided = rows.filter((r) => r.winner >= 0);
  const pct = (x: number) => (x * 100).toFixed(1) + '%';
  const flag = (ok: boolean) => (ok ? 'ok' : 'MISS');
  console.log(`${rows.length} matches, ${skill} bots, sides swapped for every deck pair\n`);
  console.log('card         win rate   target   plays/deck-match  tiles/play  damage/play');
  let miss = 0;
  for (const c of CARD_IDS) {
    let w = 0, n = 0, tiles = 0, dmg = 0, pl = 0, decks = 0;
    for (const r of rows) {
      const in0 = r.d0.includes(c), in1 = r.d1.includes(c);
      decks += +in0 + +in1; tiles += r.tiles[c] ?? 0; dmg += r.dmg[c] ?? 0; pl += r.played[c] ?? 0;
      // Only matches where exactly one player has the card say anything about it.
      if (r.winner >= 0 && in0 !== in1) { n++; if ((in0 ? 0 : 1) === r.winner) w++; }
    }
    const wr = w / n, ok = wr >= 0.45 && wr <= 0.55; if (!ok) miss++;
    console.log(c.padEnd(12), pct(wr).padStart(7), ' ', flag(ok).padEnd(6), (pl / decks).toFixed(1).padStart(12), (tiles / Math.max(1, pl)).toFixed(0).padStart(14), (dmg / Math.max(1, pl)).toFixed(0).padStart(11));
  }
  const bottom = decided.filter((r) => r.winner === 0).length / decided.length;
  const take = rows.filter((r) => r.takeover).length / rows.length;
  const behind = decided.filter((r) => r.mid >= 0 && r.mid !== 0.5);
  const back = behind.filter((r) => (r.mid > 0.5 ? 1 : 0) === r.winner).length / behind.length;
  // Matches already over by half time count as "leader won".
  const early = decided.filter((r) => r.mid < 0).length;
  const backAll = (back * behind.length) / (behind.length + early);
  console.log(`\nbottom side wins     ${pct(bottom)}  (target 48-52%)  ${flag(bottom >= 0.48 && bottom <= 0.52)}`);
  console.log(`both towers down     ${pct(take)}  (target 20-35%)  ${flag(take >= 0.2 && take <= 0.35)}`);
  // Towers decide the match, so "behind" means less tower health. Ground is reported next to it.
  const trailing = decided.filter((r) => Math.abs(r.midT) > 0.02), backT = trailing.filter((r) => (r.midT > 0 ? 1 : 0) === r.winner).length / trailing.length;
  console.log(`comebacks (towers)   ${pct(backT)}  (target 25-40%)  ${flag(backT >= 0.25 && backT <= 0.4)}   behind on ground instead: ${pct(backAll)}`);
  console.log(`average length       ${(rows.reduce((a, r) => a + r.time, 0) / rows.length).toFixed(0)}s   ended before half ${pct(early / rows.length)}`);
  console.log(`overtime             ${pct(rows.filter((r) => r.overtime).length / rows.length)}   draws ${pct((rows.length - decided.length) / rows.length)}`);
  console.log(`cards per match      ${(rows.reduce((a, r) => a + r.plays, 0) / rows.length).toFixed(0)}   most units at once ${Math.max(...rows.map((r) => r.maxUnits))}   stuck unit-ticks ${rows.reduce((a, r) => a + r.stuck, 0)}`);
  console.log(`towers felled        ${(rows.reduce((a, r) => a + r.down, 0) / rows.length).toFixed(2)} per match   no tower ${pct(rows.filter((r) => !r.down).length / rows.length)}`);
  console.log(`cards out of range   ${miss} of ${CARD_IDS.length}`);
}
