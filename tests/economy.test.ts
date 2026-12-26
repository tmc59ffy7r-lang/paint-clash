import { describe, expect, it } from 'vitest';
import { CARDS, type CardId, RULES } from '../src/data';
import { Match } from '../src/sim/match';

describe('energy economy', () => {
  const costs: Partial<Record<CardId, number>> = { bristle: 3, droplets: 2, bigBucket: 6, popper: 4, needle: 4, roller: 3, sponge: 3, paperPlane: 3, fountain: 4, varnish: 2, paintBomb: 2, frostCan: 2 };
  it('Droplets cost exactly 2 and Paint Bomb costs 2 as well', () => { for (const [id, c] of Object.entries(costs)) expect(CARDS[id as CardId].cost, id).toBe(c); });
  it('playing Droplets takes exactly 2 energy, once', () => {
    const deck: CardId[] = ['droplets', 'bristle', 'needle', 'popper', 'sponge', 'roller', 'fountain', 'varnish'], m = new Match({ seed: 3, decks: [deck, deck], orders: [deck, deck] }), slot = m.players[0].hand.indexOf('droplets'), before = m.players[0].energy;
    expect(m.play(0, slot, 9, 20)).toBe(true); expect(before - m.players[0].energy).toBeCloseTo(2, 9);
  });
  it('is refused below 2 and allowed the moment 2 is reached', () => {
    const deck: CardId[] = ['droplets', 'bristle', 'needle', 'popper', 'sponge', 'roller', 'fountain', 'varnish'], m = new Match({ seed: 3, decks: [deck, deck], orders: [deck, deck] }); m.players[0].energy = 1.5;
    expect(m.play(0, 0, 9, 20)).toBe(false); expect(m.players[0].energy).toBe(1.5); let n = 0; while (!m.play(0, 0, 9, 20) && n++ < 200) m.step();
    expect(n / 30).toBeCloseTo(0.5 * RULES.energy.secondsPerPoint, 0);
  });
});
