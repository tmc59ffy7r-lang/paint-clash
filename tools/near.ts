/**
 * Do characters really go for the closest enemy ground? Watches whole battles; only time spent walking toward ground (no enemy chosen) counts.
 *   extra  how many tiles further away the chosen ground is than the closest one   off%  share of the time it is 2+ tiles further   wild%  4+ tiles further
 *   foe%   share of the walking time spent on a far enemy or tower (5+ tiles) while enemy ground lies within 2 tiles
 * npx tsx tools/near.ts 60 [seed]
 */
import { CARD_IDS, CARDS, type CardId } from '../src/data';
import { Bot } from '../src/sim/bot';
import { COLS, Match, TILES } from '../src/sim/match';
import { Rng } from '../src/sim/rng';
import { gap } from '../src/sim/targeting';
import { randomDeck } from './lib';
const rows = new Map<string, number[]>(), n = Number(process.argv[2] ?? 60), from = Number(process.argv[3] ?? 1);
let why = 0; const kinds: Record<string, number> = {}; const add = (k: string, v: number[]) => { const r = rows.get(k) ?? [0, 0, 0, 0, 0, 0]; v.forEach((q, i) => (r[i] += q)); rows.set(k, r); };
for (let g = from; g < from + n; g++) {
  const r = new Rng(g * 31 + 7), m = new Match({ seed: g, decks: [randomDeck(r), randomDeck(r)] as [CardId[], CardId[]] }), b = [new Bot(m, 0, 'hard', g * 7 + 1), new Bot(m, 1, 'hard', g * 13 + 5)], all = m as any;
  while (!m.result) {
    b.forEach((q) => q.update()); m.step(); if (m.tick % 6) continue;
    for (const u of m.units) {
      if (u.def.kind !== 'unit' || u.deploy > 0 || u.combat || u.windup > 0 || !u.moving || u.backup > 0 || u.def.targets === 'buildings') continue;
      let near = 99; for (let i = 0; i < TILES; i++) if (m.grid[i] !== u.side && !all.fixed(i)) near = Math.min(near, Math.hypot((i % COLS) + 0.5 - u.x, Math.floor(i / COLS) + 0.5 - u.y));
      const foe = u.target ?? m.units.find((e) => e.id === u.defending), bad = foe && near < 2 && gap(u, foe) > 5 && m.owner(foe.x, foe.y) !== u.side ? 1 : 0;
      if (bad) { const k = (foe!.def.tower ? 'tower' : foe!.def.kind) + (u.target ? ' target' : ' hunt'); kinds[k] = (kinds[k] ?? 0) + 1; }
      if (foe) { for (const k of [u.card, 'ALL']) add(k, [0, 0, 0, 0, 1, bad]); continue; } if (u.goal < 0 || near > 90) continue;
      if (process.env.WHY && Math.hypot((u.goal % COLS) + 0.5 - u.x, Math.floor(u.goal / COLS) + 0.5 - u.y) - near > 2 && why++ < 25) console.log(g, m.time.toFixed(1), u.card, u.side, u.x.toFixed(1), u.y.toFixed(1), 'goal', u.goal % COLS, Math.floor(u.goal / COLS), 'near', near.toFixed(1), 'ghost', u.ghostUntil > m.time, 'ban', u.bannedGoal, 'led', !!all.escort(u));
      const d = Math.hypot((u.goal % COLS) + 0.5 - u.x, Math.floor(u.goal / COLS) + 0.5 - u.y) - near; for (const k of [u.card, 'ALL']) add(k, [1, d, d >= 2 ? 1 : 0, d >= 4 ? 1 : 0, 1, 0]);
    }
  }
}
console.log(''.padEnd(15), 'extra   off%  wild%   foe%'); for (const c of [...CARD_IDS.filter((c) => CARDS[c].kind === 'unit'), 'ALL']) { const q = rows.get(c); if (q && q[0] > 20) console.log(c.padEnd(15), (q[1] / q[0]).toFixed(2).padStart(5), ((100 * q[2]) / q[0]).toFixed(1).padStart(6), ((100 * q[3]) / q[0]).toFixed(1).padStart(6), ((100 * q[5]) / q[4]).toFixed(1).padStart(6)); }
if (process.env.WHY) console.log(kinds);
