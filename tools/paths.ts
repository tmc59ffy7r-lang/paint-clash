/**
 * Does every character know where it is going? Watches whole battles and counts, per minute of walking around:
 *   switch  gave up something it was still able to do, for something no nearer   bounce  went back within 3 s to what it had just given up
 *   far     chose ground 3+ tiles further than the nearest    tower  heads for a tower although it stands next to plenty of enemy paint
 *   past    walks to a distant enemy past paint at its feet    turn  turned around on the spot    idle  seconds of doing nothing
 * npx tsx tools/paths.ts 200 [seed]
 */
import { CARD_IDS, CARDS, type CardId } from '../src/data';
import { Bot } from '../src/sim/bot';
import { COLS, DT, Match, TILES } from '../src/sim/match';
import { Rng } from '../src/sim/rng';
import { gap, isValid } from '../src/sim/targeting';
import type { Unit } from '../src/sim/types';
import { randomDeck } from './lib';

const dist = (a: number, b: number, c: number, d: number) => Math.hypot(a - c, b - d);
const KEYS = ['switch', 'bounce', 'far', 'tower', 'past', 'turn', 'idle'] as const; type Row = Record<(typeof KEYS)[number] | 'min' | 'n' | 'tiles', number>;
const rows = new Map<CardId, Row>(), row = (c: CardId): Row => { let r = rows.get(c); if (!r) rows.set(c, (r = { min: 0, n: 0, tiles: 0, switch: 0, bounce: 0, far: 0, tower: 0, past: 0, turn: 0, idle: 0 })); return r; };
interface Seen { key: string; left: Map<string, number>; hx: number; hy: number; ht: number; idle: number; goal: number }
const games = Number(process.argv[2] ?? 100), from = Number(process.argv[3] ?? 1);
for (let g = from; g < from + games; g++) {
  const rng = new Rng(g * 31 + 7), m = new Match({ seed: g, decks: [randomDeck(rng), randomDeck(rng)] }), bots = [new Bot(m, 0, 'hard', g * 7 + 1), new Bot(m, 1, 'hard', g * 13 + 5)], seen = new Map<number, Seen>(), all = m as any;
  const openAt = (u: Unit, i: number) => m.grid[i] !== u.side && !all.fixed(i);
  const around = (u: Unit, r: number): [number, number] => { let n = 0, near = 99; for (let i = 0; i < TILES; i++) if (openAt(u, i)) { const d = dist((i % COLS) + 0.5, Math.floor(i / COLS) + 0.5, u.x, u.y); if (d <= r) n++; if (d < near) near = d; } return [n, near]; };
  while (!m.result) {
    for (const i of m.tick & 1 ? [1, 0] : [0, 1]) bots[i].update(); m.step();
    for (const u of m.units) {
      if (u.def.kind !== 'unit' || u.dead || u.deploy > 0) continue; const r = row(u.card); r.min += DT / 60;
      let s = seen.get(u.id); if (!s) { seen.set(u.id, (s = { key: '', left: new Map(), hx: 0, hy: 0, ht: 0, idle: 0, goal: -1 })); r.n++; }
      const foe = u.target ?? (u.defending >= 0 ? m.units.find((e) => e.id === u.defending) ?? null : null), tile = u.goal >= 0 ? u.goal : u.siegeTile, key = foe ? 'u' + foe.id : tile >= 0 ? 'g' + tile : s.key;
      if (key !== s.key) {
        const old = s.key, t = m.time; let still = false, step = false;
        if (old[0] === 'u') { const e = m.units.find((q) => q.id === Number(old.slice(1))); still = !!e && isValid(u.def, u.side, e) && gap(u, e) < 8; }
        else if (old[0] === 'g') { const i = Number(old.slice(1)); still = openAt(u, i); step = !foe && tile >= 0 && Math.hypot((i % COLS) - (tile % COLS), Math.floor(i / COLS) - Math.floor(tile / COLS)) <= 2.3; }
        const close = !!foe && !foe.def.tower && gap(u, foe) <= Math.max(1.3, u.def.range);
        const off = (k: string) => { if (k[0] === 'u') { const e = m.units.find((q) => q.id === Number(k.slice(1))); return e ? gap(u, e) : 99; } const i = Number(k.slice(1)); return dist((i % COLS) + 0.5, Math.floor(i / COLS) + 0.5, u.x, u.y); };
        // Something that is nearer, or an enemy who was not there before, is a good reason.
        const better = key[0] === 'u' && old[0] === 'g' && !s.left.has(key) && !foe?.def.tower || off(key) < off(old) - 1;
        if (still && !step && !close && !better) r.switch++; if (still && !step && !close && (s.left.get(key) ?? -99) > t - 3) r.bounce++; if (still) s.left.set(old, t); s.key = key;
        if (!foe && tile >= 0 && u.siegeTile < 0) { const d = dist((tile % COLS) + 0.5, Math.floor(tile / COLS) + 0.5, u.x, u.y); if (d > around(u, 1)[1] + 3) r.far++; }
      }
      if (m.tick % 6 === 0 && foe && !u.combat && u.def.targets !== 'buildings') { const [n] = around(u, 3), off = gap(u, foe); if (foe.def.tower && n >= 8 && off > u.def.range + 0.5) r.tower += 0.2; else if (!foe.def.tower && off > 5 && n >= 8) r.past += 0.2; }
      const v = Math.hypot(u.vx, u.vy); if (v > u.def.speed * 0.3) { const hx = u.vx / v, hy = u.vy / v; if (m.time - s.ht > 0.5) { if (s.ht > m.time - 0.8 && hx * s.hx + hy * s.hy < -0.5) r.turn++; s.hx = hx; s.hy = hy; s.ht = m.time; } }
      const busy = u.moving || u.combat || u.windup > 0 || u.siegeTile >= 0 || u.recover > 0 || m.time < u.stunUntil || m.time < u.rootUntil || u.backup > 0; s.idle = busy ? 0 : s.idle + DT; if (s.idle > 1) r.idle += DT;
    }
  }
  for (const p of m.players) for (const c in p.stats) if (CARDS[c as CardId].kind === 'unit') row(c as CardId).tiles += p.stats[c as CardId]!.tiles;
}
const sum = row('tower' as CardId); for (const [c, r] of rows) if (c !== ('tower' as CardId)) for (const k in r) (sum as any)[k] += (r as any)[k];
if (process.argv[4] === 'json') console.log(JSON.stringify([...rows]));
else { const show = (n: string, r: Row) => console.log(n.padEnd(15), KEYS.map((k) => (r[k] / r.min).toFixed(k === 'tower' || k === 'past' ? 1 : 2).padStart(7)).join(''), (r.tiles / Math.max(1, r.n)).toFixed(1).padStart(8)); console.log(''.padEnd(15), KEYS.map((k) => k.padStart(7)).join(''), 'tiles/each'.padStart(11)); for (const c of CARD_IDS) { const r = rows.get(c); if (r && r.min > 0.5) show(c, r); } show('ALL', sum); }
