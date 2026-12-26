import { describe, expect, it } from 'vitest';
import { CARD_IDS, RULES, STARTERS } from '../src/data';
import { adopt } from '../src/ui/save';

const later = CARD_IDS.filter((c) => !STARTERS.includes(c));
describe('saved progress', () => {
  it('a card that was upgraded or collected stays unlocked, even when an old save did not list it', () => {
    const s = adopt({ v: 1, levels: { [later[0]]: 4 }, copies: { [later[1]]: 3 } }); expect(s.owned).toContain(later[0]); expect(s.owned).toContain(later[1]); expect(s.owned).not.toContain(later[2]); expect(s.levels[later[0]]).toBe(4); expect(s.copies[later[1]]).toBe(3);
  });
  it('keeps every level, coin and chest through any number of restarts', () => {
    const levels = Object.fromEntries(CARD_IDS.map((c, i) => [c, 1 + (i % RULES.levels.max)])), raw = { v: 1, levels, coins: 777, gems: 55, owned: CARD_IDS.slice(), deck: CARD_IDS.slice(3, 11) }; let s = adopt(raw);
    for (let i = 0; i < 3; i++) s = adopt(JSON.parse(JSON.stringify(s))); expect(s.levels).toEqual(levels); expect(s).toMatchObject({ coins: 777, gems: 55, deck: raw.deck }); expect(s.owned.length).toBe(CARD_IDS.length);
  });
  it('repairs damaged numbers without unlocking anything', () => { const s = adopt({ v: 1, levels: { bristle: '3', droplets: null, [later[0]]: 99, [later[1]]: 'x' }, copies: { bristle: -4 }, owned: null, deck: null }); expect(s.levels.bristle).toBe(3); expect(s.levels.droplets).toBe(1); expect(s.levels[later[0]]).toBe(RULES.levels.max); expect(s.levels[later[1]]).toBe(1); expect(s.owned).not.toContain(later[1]); expect(s.copies.bristle).toBe(0); expect(s.deck.length).toBe(RULES.deck.size); });
  it('the lesson counts as learned for players who finished it in an older version, and not for new ones', () => { expect(adopt({ v: 1, tutorialDone: true }).learned).toBe(true); expect(adopt({ v: 1, tutorialDone: false }).learned).toBe(false); expect(adopt({ v: 1, tutorialDone: true, learned: false }).learned).toBe(false); });
  it('only owned cards wait to be unveiled', () => { expect(adopt({ v: 1, owned: ['shade'], unveil: ['shade', 'moonWell'] }).unveil).toEqual(['shade']); });
});
