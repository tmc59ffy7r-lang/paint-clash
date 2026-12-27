import { describe, expect, it } from 'vitest';
import { CARD_IDS, CARDS, type CardId } from '../src/data';
import { basicsScene, Demo, matchupScene, pairs } from '../src/sim/demo';
import type { SimEvent } from '../src/sim/types';
import { t } from '../src/text';

const winner = (a: CardId, b: CardId, won: boolean) => { const d = new Demo(matchupScene(a, b, won), 1); while (!d.outcome) d.step(); return d.outcome.side; };
/** What has to be seen in the first film for the card's power to be shown at all. */
const SPECIAL: Partial<Record<CardId, SimEvent['type']>> = { cloverHare: 'magic', turnipTitan: 'magic', foxBard: 'land', scarabs: 'magic', tombGuard: 'heal', duneDjinn: 'magic', frostWolves: 'strike', icicleTower: 'magic', deepFreeze: 'magic', coalImps: 'damage', obsidianForge: 'aura', phoenix: 'magic', pixieDust: 'magic', webSpinner: 'magic', elderTreant: 'aura', crownDuelist: 'magic', treasury: 'magic', royalGriffin: 'magic', mirrorIdol: 'magic', relicRaider: 'magic', graveOracle: 'magic', moonDancer: 'magic', twinMoon: 'magic', starWeaver: 'shoot', tinkerToad: 'aura', strawMan: 'aura', signalBell: 'aura', trojanDuck: 'aura', rustMoth: 'strike', snapJar: 'snap', bellowsBear: 'gust', boomerangLynx: 'land', ballistaBeetle: 'land', shieldBadger: 'damage', bristle: 'strike', droplets: 'splat', bigBucket: 'damage', popper: 'land', needle: 'land', roller: 'ram', sponge: 'heal', paperPlane: 'shoot', fountain: 'shoot', cinders: 'strike', frostling: 'land', skyhook: 'land', shade: 'strike', digger: 'strike', ramhorn: 'ram', gravel: 'blast', wispKeeper: 'aura', thumper: 'aura', slagheart: 'aura', inkwyrm: 'land', inkMortar: 'land', bubblePit: 'aura', chillTotem: 'attack', thornwall: 'damage', rumble: 'spellPulse', whirlpool: 'spellPulse', sparkJar: 'zap', quills: 'land', grumblers: 'aura', fizz: 'blast', shellback: 'damage', moonWell: 'aura', angler: 'reel', wildtusk: 'strike', puffwhale: 'strike', stormcaller: 'chain', queenBlot: 'aura', inkCloud: 'spellPulse' };
describe('demos on the card screens', () => {
  it('every card has a strong and a weak matchup, and all its texts', () => { for (const c of CARD_IDS) { expect(CARDS[c].strong.length, c).toBeGreaterThan(0); expect(CARDS[c].weak.length, c).toBeGreaterThan(0); for (const k of ['name', 'desc', 'power', 'tip']) expect(t(`card.${c}.${k}`), c).not.toContain('card.'); expect(t(`demo.special.${c}`)).not.toContain('demo.'); } });
  for (const [a, b] of pairs()) it(`${a} beats ${b}, seen from both cards, and says why`, () => {
    expect(winner(a, b, true)).toBe(0); expect(winner(b, a, false)).toBe(1); expect(t(`why.${a}>${b}`)).not.toContain('why.');
  });
  for (const c of CARD_IDS) it(`the basics show the special power of ${c}`, () => {
    const d = new Demo(basicsScene(c), 1), seen = new Set<string>(); while (!d.outcome) for (const e of d.step()) if (e.type !== 'strike' || c !== 'bristle' || e.sweep) seen.add(e.type); expect([...seen]).toContain(SPECIAL[c] ?? 'spellLand');
  });
});
