import './lib'; // applies the PATCH override
import { CARD_IDS, CARDS } from '../src/data';
import { Match, DT } from '../src/sim/match';
import { compareFormation, FORMATIONS, MATCHUPS, runMatchup } from './duels';
const N = Number(process.argv[2] ?? 200);
console.log(`Counter matchups at equal energy, ${N} staged fights each\n`);
for (const mu of MATCHUPS) {
  const r = runMatchup(mu, N);
  const mark = r.winRate > 0.55 ? 'ok  ' : 'FAIL';
  console.log(mark, `${mu.na}x ${mu.a} vs ${mu.nb}x ${mu.b}`.padEnd(38), `(${r.energy} energy)`.padEnd(13), `win ${(r.winRate * 100).toFixed(0)}%`.padEnd(9), `advantage ${r.average >= 0 ? '+' : ''}${r.average.toFixed(1)}`);
}
console.log('\nSame two cards, same energy: Tank in front of the shooter, or behind it');
for (const f of FORMATIONS) {
  const r = compareFormation(f.shooter, f.tank, Math.ceil(N / 4));
  console.log(' ', `${f.tank} + ${f.shooter}`.padEnd(20), `shooter lives ${r.front.alive.toFixed(1)}s / ${r.behind.alive.toFixed(1)}s`.padEnd(32), `deals ${r.front.damage.toFixed(0)} / ${r.behind.damage.toFixed(0)}`.padEnd(20), `result ${r.front.value.toFixed(1)} / ${r.behind.value.toFixed(1)}`.padEnd(22), `front is better in ${(r.better * 100).toFixed(0)}%`);
}
console.log('\nOpen ground: tiles taken by one undefended card in 12s, per energy');
for (const c of CARD_IDS.filter((c) => CARDS[c].kind === 'unit')) {
  let t = 0;
  for (let i = 0; i < 20; i++) { const m = new Match({ seed: i, decks: [[], []], endless: true }); m.deploy(0, c, 3 + (i % 12), 15); for (let k = 0; k < 12 / DT; k++) m.step(); t += m.counts[0] - 252; }
  console.log(' ', c.padEnd(12), (t / 20).toFixed(0).padStart(4), 'tiles', (t / 20 / CARDS[c].cost).toFixed(1).padStart(6), 'per energy');
}
