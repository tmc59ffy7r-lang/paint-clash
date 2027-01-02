import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CARD_IDS, CARDS, STARTERS, DECKS, type CardId } from '../src/data';
import data from '../src/data/today.json';
import { PhoneNet } from '../src/net/phone';
import { soften } from '../src/net/check';
import { awardWin } from '../src/ui/rewards';
import { adopt, save } from '../src/ui/save';
import { allDone, claimTask, countBattle, FIRST_WINS, nextUpgrade, taskDone, todayNow } from '../src/ui/today';

const day = (d: number) => vi.setSystemTime(new Date(2027, 0, d, 12));
const stats = (o: Partial<Record<CardId, [number, number]>>) => Object.entries(o).map(([c, [tiles, played]]) => [c, { tiles, played, damage: 0, kills: 0 }] as any);
beforeEach(() => { vi.useFakeTimers(); day(2); save.owned = STARTERS.slice(); save.deck = DECKS.starter.slice(); save.today = { day: '', wins: 0, tasks: [] }; save.coins = save.gems = 0; save.paid = []; save.prizes = []; });

describe('a day', () => {
  it('pays for the first wins only, and starts over the next day', () => {
    const win = () => countBattle({ won: true, stats: [], towers: 0 }).bonus; expect([win(), win(), win(), win(), win()]).toEqual([...FIRST_WINS, null, null]); expect(save.coins).toBe(270);
    expect(countBattle({ won: false, stats: [], towers: 0 }).bonus).toBeNull(); day(3); expect(todayNow().wins).toBe(0); expect(win()).toEqual(FIRST_WINS[0]);
  });
  it('the third win never gives a chest below the promised one, and never lowers a better one', () => { let i = 0; for (const [r, want] of [[0, 'rare'], [0.7, 'rare'], [0.9, 'epic'], [0.99, 'legendary']] as const) expect(awardWin(`w${i++}`, () => r, 'rare')!.tier).toBe(want); expect(awardWin('plain', () => 0)!.tier).toBe('common'); });
  it('gives three different tasks that this player can do, the same ones all day', () => {
    const kinds = new Set<string>(); for (let d = 1; d <= 60; d++) { day(d); const q = JSON.stringify(todayNow().tasks), k = todayNow().tasks; expect(k.length).toBe(3); expect(new Set(k.map((x) => x.kind + (x.card ?? ''))).size).toBe(3); expect(JSON.stringify(todayNow().tasks)).toBe(q); for (const x of k) { kinds.add(x.kind); expect(x.need).toBeGreaterThan(0); if (x.card) expect(save.owned).toContain(x.card); }
      expect(save.deck).not.toContain(k[0].card); if (k[1].card) expect(save.deck).toContain(k[1].card); } expect(kinds.size).toBe(7);
  });
  it('tasks only name cards that exist and paint', () => { for (const c of Object.keys(data.tasks.paint.need)) { expect(CARD_IDS).toContain(c); expect(CARDS[c as CardId]).toBeTruthy(); } });
  it('counts a task up to its goal and pays it once', () => {
    const [k] = todayNow().tasks, c = k.card!; countBattle({ won: false, stats: stats({ [c]: [0, 2] }), towers: 0 }); expect(k.have).toBe(2); expect(claimTask(0)).toBeNull();
    expect(countBattle({ won: false, stats: stats({ [c]: [0, 9] }), towers: 0 }).done).toEqual([k]); expect(k.have).toBe(k.need); expect(claimTask(0)).toEqual({ coins: 60 }); expect(claimTask(0)).toBeNull(); expect(save.coins).toBe(60);
  });
  it('a finished task that was not collected is paid when the day changes', () => { const k = todayNow().tasks[0]; k.have = k.need; day(3); todayNow(); expect(save.coins).toBe(60); todayNow(); expect(save.coins).toBe(60); });
  it('knows when everything is done', () => { expect(allDone()).toBe(false); save.today.wins = 3; for (const k of todayNow().tasks) { k.have = k.need; } expect(save.today.tasks.every(taskDone)).toBe(true); [0, 1, 2].forEach(claimTask); expect(allDone()).toBe(true); expect(save.gems).toBe(2); });
  it('an older or damaged save still opens', () => { expect(adopt({ v: 1, coins: 7 }).today).toEqual({ day: '', wins: 0, tasks: [] }); expect(adopt({ v: 1, today: { day: '2027-1-2', wins: 2, tasks: [null, { slot: 'x' }, { slot: 'try', card: 'nobody', need: 2 }] } }).today).toEqual({ day: '2027-1-2', wins: 2, tasks: [] }); });
  it('points at the card closest to its next level', () => { for (const c of CARD_IDS) save.copies[c] = 0; save.copies[save.deck[3]] = 1; expect(nextUpgrade()).toMatchObject({ card: save.deck[3], copies: 1 }); save.copies[save.deck[3]] = 2; save.coins = 1000; expect(nextUpgrade()).toMatchObject({ copies: 0, coins: 0 }); save.copies[save.deck[3]] = 0; });
});
describe('a losing streak', () => {
  it('costs half from the fourth loss in a row, until the next win', async () => {
    let kept: string | null = null; const net = new PhoneNet(async () => { throw new Error('offline'); }, 'x', false, { get: () => kept, set: (v) => (kept = v) }), d = async (won: boolean | null) => ((await net.ask('botresult', { won })) as any);
    expect((await d(false)).delta).toBe(-12); expect((await d(false)).run).toBeUndefined(); expect(await d(false)).toMatchObject({ delta: -12, run: 3 }); expect(await d(false)).toMatchObject({ delta: -6, run: 4 }); expect(await d(false)).toMatchObject({ delta: -6, run: 5 }); expect((await d(true)).delta).toBe(24); expect((await d(false)).delta).toBe(-12);
  });
  it('never turns a loss into a gift', () => { for (let v = -40; v <= 40; v++) { expect(soften(v, 9)).toBe(v < 0 ? -Math.ceil(-v / 2) : v); expect(soften(v, 3)).toBe(v); } });
});
