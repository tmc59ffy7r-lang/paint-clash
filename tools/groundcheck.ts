// How dependable is painting? Counts blows on the ground that changed nothing, and bombs that did not leave a full circle.
import { CARDS } from '../src/data';
import { COLS, Match } from '../src/sim/match';
import { Bot } from '../src/sim/bot';
const N = Number(process.argv[2] ?? 40), blows = { all: 0, none: 0 }, shots = { all: 0, none: 0 }, undone = { taken: 0, back: 0 }; let bombs = 0, holes = 0, bad = 0;
import decks from '../src/data/decks.json';
const list = Object.values(decks).flat(2).length ? (Object.values(decks) as unknown[]).filter((d): d is string[] => Array.isArray(d) && d.length === 8 && typeof d[0] === 'string') : [];
const pool = list.length ? list : ((decks as any).bots ?? (decks as any).pool);
for (let g = 0; g < N; g++) {
  const m = new Match({ seed: 100 + g, decks: [pool[g % pool.length], pool[(g * 7 + 3) % pool.length]] as any }), bots = [new Bot(m, 0, 'hard', g), new Bot(m, 1, 'hard', g + 9)];
  const own = m.grid.slice(), at = new Float64Array(own.length).fill(-1);
  while (!m.result) {
    bots.forEach((b) => b.update()); m.step();
    for (let i = 0; i < own.length; i++) if (m.grid[i] !== own[i]) { if (at[i] >= 0 && m.time - at[i] < 1.2) undone.back++; own[i] = m.grid[i]; at[i] = m.time; undone.taken++; }
    for (const e of m.events as any[]) {
      if (e.type === 'pound' && !CARDS[e.unit.card as 'bristle'].projectile) { blows.all++; if (!e.taken) blows.none++; }
      if (e.type === 'land' && e.shot.tile) { shots.all++; if (!e.taken) shots.none++; }
      if (e.type === 'spellLand' && CARDS[e.spell.card as 'bristle'].spell!.type === 'bomb' && CARDS[e.spell.card as 'bristle'].spell!.paints) { bombs++; const r = CARDS[e.spell.card as 'bristle'].spell!.radius; let h = 0; for (let i = 0; i < own.length; i++) if (Math.hypot((i % COLS) + 0.5 - e.spell.x, Math.floor(i / COLS) + 0.5 - e.spell.y) <= r && m.grid[i] !== e.spell.side) h++; holes += h; if (h) bad++; }
    }
  }
}
const pc = (a: number, b: number) => ((100 * a) / (b || 1)).toFixed(1) + '%';
console.log(`melee blows ${blows.all}, changed nothing ${pc(blows.none, blows.all)} | ground shots ${shots.all}, nothing ${pc(shots.none, shots.all)} | bombs ${bombs}, incomplete ${bad} (${holes} tiles) | tiles flipped back within 1.2s ${pc(undone.back, undone.taken)}`);
