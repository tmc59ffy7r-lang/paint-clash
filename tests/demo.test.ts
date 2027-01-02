import { describe, expect, it } from 'vitest';
import { CARD_IDS, CARDS, type CardId } from '../src/data';
import { Demo, filmOf, matchupScene, pairs, sceneOf } from '../src/sim/demo';
import { film } from '../tools/films';
import { t } from '../src/text';

const winner = (a: CardId, b: CardId, won: boolean) => { const d = new Demo(matchupScene(a, b, won), 1); while (!d.outcome) d.step(); return d.outcome.side; };
describe('demos on the card screens', () => {
  it('every card has a strong and a weak matchup, and all its texts', () => { for (const c of CARD_IDS) { expect(CARDS[c].strong.length, c).toBeGreaterThan(0); expect(CARDS[c].weak.length, c).toBeGreaterThan(0); for (const k of ['name', 'desc', 'power', 'tip']) expect(t(`card.${c}.${k}`), c).not.toContain('card.'); expect(t(`demo.special.${c}`)).not.toContain('demo.'); } });
  for (const [a, b] of pairs()) it(`${a} beats ${b}, seen from both cards, and says why`, () => {
    expect(winner(a, b, true)).toBe(0); expect(winner(b, a, false)).toBe(1); expect(t(`why.${a}>${b}`)).not.toContain('why.');
  });
  for (const c of CARD_IDS) it(`the film of ${c} is its own, up to date, short, and shows every power`, () => {
    const f = filmOf(c); expect(f, 'run: npx tsx tools/films.ts').toEqual(film(c)); // also throws when a power never shows
    expect(f.map((q) => q.part)).toEqual(['basics', ...(f.some((q) => q.part === 'extra') ? ['extra'] : []), 'strong', 'weak']);
    const fights = f.map((q) => { const s = sceneOf(c, q); expect([...s.mine, ...s.foe].some((l) => l.card === c), 'the card itself is in it').toBe(true); return JSON.stringify([s.mine, s.foe]); }); expect(new Set(fights).size).toBe(f.length);
    for (const q of f) { expect((q.to - q.from) / q.speed).toBeLessThan(8.1); expect(t(q.part === 'basics' ? `demo.special.${c}` : q.part === 'extra' ? `demo.more.${c}` : q.part === 'strong' ? `why.${c}>${q.other}` : `why.${q.other}>${c}`)).not.toMatch(/^(demo|why)\./); if (q.other) expect(CARDS[c][q.part as 'strong' | 'weak']).toContain(q.other); }
    expect(f.reduce((a, q) => a + (q.to - q.from) / q.speed, 0)).toBeLessThan(24);
  });
});
