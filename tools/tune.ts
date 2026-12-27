/** Semi-automatic tuner: nudges one strength value per card toward a 50% win rate and writes cards.json. Usage: npx tsx tools/tune.ts [rounds] [matches] */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const FILE = new URL('../src/data/cards.json', import.meta.url), rounds = Number(process.argv[2] ?? 4), N = process.argv[3] ?? '1200';
const CARDS0 = JSON.parse(readFileSync(FILE, 'utf8'));
/** Which numbers grow (+) or shrink (-) when a card needs help, and how strongly. */
const SPELL: Record<string, [string, number][]> = { lock: [['spell.radius', 0.3], ['spell.shield', 0.5]], bomb: [['spell.damage', 0.6], ['spell.radius', 0.25]], frost: [['spell.damage', 1.2]], rally: [['spell.haste', 0.6], ['spell.heal', 1]], pull: [['spell.damage', 1], ['spell.radius', 0.3]], zap: [['spell.damage', 0.8], ['spell.splash', 0.3]] };
/** Numbers never grow past what still reads well on the battlefield. */
const CAP: Record<string, number> = { 'spell.radius': 4.2, 'spell.shield': 0.75, 'spell.haste': 0.6, 'spell.damage': 960, 'power.radius': 4.4 };
const knobs = (id: string): [string, number][] => { const c = CARDS0[id]; return c.spell ? SPELL[c.spell.type] ?? [["spell.radius", 0.3], ["spell.damage", 0.6], ["spell.sec", 0.5]] : c.damage ? [['hp', 0.8], ['damage', 0.6]] : [['hp', 1], ['power.pulseSec', -0.6], ['power.radius', 0.3]]; };
for (let i = 0; i < rounds; i++) {
  const out = execFileSync('npx', ['tsx', 'tools/balance.ts', N, 'hard', String(7 + i * 31)], { encoding: 'utf8' }), cards = JSON.parse(readFileSync(FILE, 'utf8')), line: string[] = [];
  for (const m of out.matchAll(/^(\w+)\s+([\d.]+)%\s+(ok|MISS)/gm)) {
    const [, id, wr] = m, d = 0.5 - Number(wr) / 100; line.push(`${id} ${wr}`); if (Math.abs(d) < 0.02 || !CARDS0[id]) continue;
    for (const [path, w] of knobs(id)) { if ((path === 'power.radius' && id === 'bubblePit') || (path === 'spell.radius' && id === 'paintBomb')) continue; const ks = path.split('.'), o = ks.length > 1 ? cards[id][ks[0]] : cards[id], k = ks[ks.length - 1]; if (o?.[k] === undefined) continue; const cap = CAP[path] ?? Infinity, v = Math.min(cap, o[k] * (1 + Math.max(-0.1, Math.min(0.1, d * 1.1)) * w)); o[k] = v > 60 ? Math.round(v / 5) * 5 : v > 20 ? Math.round(v) : Math.round(v * 100) / 100; }
  }
  writeFileSync(FILE, JSON.stringify(cards, null, 2)); console.log(line.join('  '), '\n  ', [...out.matchAll(/(takeovers|half|unit-ticks)\s+([\d.]+)/g)].map((x) => x[0]).join(' | '));
}
