import { describe, expect, it } from 'vitest';
import { MATCHUPS, runMatchup } from '../tools/duels';
describe('counters at equal energy', () => { for (const m of MATCHUPS) it(`${m.na}x ${m.a} beats ${m.nb}x ${m.b}`, () => { expect(runMatchup(m, 200).winRate).toBeGreaterThan(0.55); }); });
