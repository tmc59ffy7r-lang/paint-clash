/**
 * Cuts the film of every card: starts just before something happens, ends right after the power was seen, never stages one fight twice.
 * Run it after changing a card or the rules: npx tsx tools/films.ts   (tests/demo.test.ts fails while films.json is out of date)
 */
import { writeFileSync } from 'node:fs';
import { CARD_IDS, CARDS, type CardId } from '../src/data';
import { Demo, hasExtra, sceneOf, special, type Chapter, type Part } from '../src/sim/demo';

const round = (n: number) => Math.round(n * 10) / 10;
/** Plays a chapter to the end and cuts it. sec = how long it takes to watch. Null: the power never shows. */
function cut(card: CardId, part: Part, other?: CardId): (Chapter & { sec: number }) | null {
  const d = new Demo(sceneOf(card, { part, other }), 1); let first = -1, shown = -1;
  while (!d.outcome) for (const e of d.step()) {
    if (first < 0 && ['attack', 'strike', 'shoot', 'damage', 'spellCast', 'spellLand', 'ram', 'pound', 'siege', 'aura', 'magic', 'snap', 'heal'].includes(e.type)) first = d.match.time;
    if (shown < 0 && special(card, e, part)) shown = d.match.time;
  }
  const own = part === 'basics' || part === 'extra'; if (own && shown < 0) return null;
  const from = round(Math.max(0, first - 0.9)), to = round(own ? Math.min(d.match.time, Math.max(shown + 2, from + 3.5)) : d.match.time);
  const speed = round(Math.min(2, Math.max(1, (to - from) / 6))); return { part, ...(other ? { other } : {}), from, to, speed, sec: (to - from) / speed };
}
const cast = (card: CardId, part: Part, other?: CardId) => { const s = sceneOf(card, { part, other }); return [s.mine, s.foe].map((q) => q.map((l) => l.card).sort().join()).join('|'); };
export function film(card: CardId): Chapter[] {
  const out = [cut(card, 'basics'), ...(hasExtra(card) ? [cut(card, 'extra')] : [])].map((c, i) => { if (!c) throw new Error(`${card}: the ${i ? 'second' : 'main'} power never shows`); return c; }), seen = new Set(out.map((c) => cast(card, c.part)));
  for (const part of ['strong', 'weak'] as const) {
    const all = CARDS[card][part].filter((o) => !seen.has(cast(card, part, o))).map((o) => cut(card, part, o)!);
    // The first one that is long enough to follow and short enough to keep watching; the shortest one otherwise.
    const pick = all.find((c) => c.sec >= 2.4 && c.sec <= 6.5) ?? all.sort((a, b) => a.sec - b.sec)[0]; if (pick) { seen.add(cast(card, part, pick.other)); out.push(pick); }
  }
  return out.map(({ sec: _, ...c }) => c);
}
if (process.argv[1]?.endsWith('films.ts')) {
  const all = Object.fromEntries(CARD_IDS.map((c) => { try { return [c, film(c)]; } catch (e) { console.log(String(e)); return [c, []]; } }));
  writeFileSync(new URL('../src/data/films.json', import.meta.url), '{\n' + CARD_IDS.map((c) => `  ${JSON.stringify(c)}: ${JSON.stringify(all[c])}`).join(',\n') + '\n}\n');
  let sum = 0, top = 0; for (const c of CARD_IDS) { const s = all[c].reduce((a, q) => a + (q.to - q.from) / q.speed, 0); sum += s; top = Math.max(top, s); console.log(c.padEnd(15), s.toFixed(1).padStart(5), all[c].map((q) => `${q.part}${q.other ? ' ' + q.other : ''} ${q.from}-${q.to}${q.speed > 1 ? ' x' + q.speed : ''}`).join(' | ')); } console.log('average', (sum / CARD_IDS.length).toFixed(1), 'longest', top.toFixed(1));
}
