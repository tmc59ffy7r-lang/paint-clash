import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CARD_IDS, CARDS, DECKS, RARITIES, RULES, STARTERS } from '../src/data';
import { ARENAS, arenaAfter, arenaAt, arenaNumber, arenaOf, deckFor, findable, highest, knownArenas, progressAt } from '../src/data/arenas';
import { PhoneNet } from '../src/net/phone';
import { Room } from '../src/net/room';
import { hsl, pairOf } from '../src/render/palettes';
import { PAIRS } from '../src/render/pen';
import en from '../src/text/en.json';
import { bestArena, homeArena, setStage, stageArena, syncArenas, takeFanfare } from '../src/ui/arenas';
import { rollChest, TIERS } from '../src/ui/rewards';
import { adopt, collect, save } from '../src/ui/save';

// The screens' helpers look at the address of the page while they load.
vi.hoisted(() => { (globalThis as any).location = { protocol: 'http:', host: 'x', origin: 'http://x', pathname: '/' }; });
const root = join(import.meta.dirname, '..');
/** The player has this many trophies from now on. */
const trophies = (n: number) => { save.trophies = n; const list = ARENAS.filter((a) => a.trophies <= n && !save.arenas.includes(a.id)).length; const now = syncArenas(); expect(now).toBe(list > 0); };
/** The save, closed and opened again. */
const restart = () => Object.assign(save, adopt(JSON.parse(JSON.stringify(save))));
beforeEach(() => { Object.assign(save, adopt({})); setStage(null); });

describe('the arenas file', () => {
  it('starts at zero, climbs, and puts every card in exactly one arena', () => {
    expect(ARENAS[0].trophies).toBe(0); ARENAS.forEach((a, i) => i && expect(a.trophies).toBeGreaterThan(ARENAS[i - 1].trophies)); expect(new Set(ARENAS.map((a) => a.id)).size).toBe(ARENAS.length);
    const all = ARENAS.flatMap((a) => [...a.fresh, ...a.cards]); expect([...all].sort()).toEqual([...CARD_IDS].sort());
  });
  it('gives every arena new cards of several rarities, a name, a picture and its own scenery', () => {
    for (const a of ARENAS) {
      expect(a.fresh.length).toBeGreaterThanOrEqual(3); expect(new Set(a.fresh.map((c) => CARDS[c].rarity)).size).toBeGreaterThanOrEqual(2);
      const text = (en.arena as any)[a.id]; for (const k of ['name', 'theme', 'text']) expect(text[k]).toBeTruthy(); expect(readdirSync(join(root, 'src/assets/arenas'))).toContain(`${a.id}.webp`);
      for (const f of ['src/render3/looks.ts', 'src/ui/skies.ts']) expect(readFileSync(join(root, f), 'utf8')).toMatch(new RegExp(`^  ${a.id}: \\{`, 'm'));
    }
  });
  it('everything a new player owns belongs to the first arena, which has all rarities', () => { for (const c of [...STARTERS, ...DECKS.starter]) expect(arenaOf(c)).toBe(ARENAS[0]); expect(new Set(findable([]).map((c) => CARDS[c].rarity)).size).toBe(RARITIES.length); });
});
describe('going up and down', () => {
  it('a new player starts in the first arena', () => { syncArenas(); expect(homeArena()).toBe(ARENAS[0]); expect(bestArena()).toBe(ARENAS[0]); expect(save.arenas).toEqual([ARENAS[0].id]); expect(takeFanfare()).toBe(null); });
  it('each requirement opens its arena at exactly that number, once', () => {
    for (const a of ARENAS.slice(1)) { trophies(a.trophies - 1); expect(save.arenas).not.toContain(a.id); trophies(a.trophies); expect(save.arenas).toContain(a.id); expect(homeArena()).toBe(a); expect(takeFanfare()).toMatchObject({ arena: { id: a.id }, cards: [...a.fresh, ...a.cards] }); expect(takeFanfare()).toBe(null); expect(syncArenas()).toBe(false); }
    expect(arenaAfter(ARENAS.at(-1)!)).toBe(null); expect(progressAt(999999)).toBe(1);
  });
  it('losing trophies takes nothing away', () => { trophies(1300); takeFanfare(); const pool = findable(save.arenas); trophies(1020); expect(homeArena()).toBe(ARENAS[0]); expect(bestArena().id).toBe('frozen'); expect(findable(save.arenas)).toEqual(pool); trophies(1300); expect(takeFanfare()).toBe(null); });
  it('survives a restart, also with the celebration still waiting', () => { trophies(1510); restart(); expect(bestArena().id).toBe('volcanic'); expect(save.trophies).toBe(1510); expect(takeFanfare()!.arena.id).toBe('volcanic'); restart(); expect(takeFanfare()).toBe(null); expect(bestArena().id).toBe('volcanic'); });
  it('a jump over several arenas opens all of them', () => { trophies(2300); expect(save.arenas).toEqual(['grass', 'desert', 'frozen', 'volcanic', 'forest', 'royal']); expect(takeFanfare()!.cards.length).toBe(ARENAS.slice(1, 6).flatMap((a) => [...a.fresh, ...a.cards]).length); });
  it('older and damaged saves', () => { expect(adopt({ coins: 7, owned: ['phoenix'] })).toMatchObject({ coins: 7, trophies: 1000, arenas: ['grass'] }); expect(adopt({ owned: ['phoenix'] }).owned).toContain('phoenix'); expect(knownArenas(['royal', 'nowhere', 5])).toEqual(['grass', 'royal']); expect(knownArenas('x')).toEqual(['grass']); expect(highest(['royal', 'grass']).id).toBe('royal'); });
  it('the way to the next arena', () => { expect(progressAt(1100)).toBe(0); expect(progressAt(1175)).toBeCloseTo(0.5); expect(arenaAt(0)).toBe(ARENAS[0]); expect(arenaAt(-5)).toBe(ARENAS[0]); });
});
describe('longer steps', () => {
  it('every step is longer than the one before, and the first is still five won battles away', () => { const step = ARENAS.slice(2).map((a, i) => a.trophies - ARENAS[i + 1].trophies); step.forEach((v, i) => expect(v).toBeGreaterThan(i ? step[i - 1] : 100)); expect(ARENAS[1].trophies).toBe(1100); });
  it('nobody loses the arena they stood in, its cards or a trophy', () => {
    for (const a of ARENAS.slice(1)) for (const n of [a.was!, a.was! + 40]) {
      Object.assign(save, adopt({ trophies: n, arenas: ARENAS.filter((q) => (q.was ?? 0) <= n).map((q) => q.id) })); syncArenas(); expect(save.trophies).toBe(n); expect(homeArena()).toBe(a); expect(bestArena()).toBe(a); expect(takeFanfare()).toBe(null);
      const next = arenaAfter(a); if (next) { expect(progressAt(n, a)).toBeGreaterThanOrEqual(0); expect(progressAt(n, a)).toBeLessThan(1); } restart(); expect(homeArena()).toBe(a);
      if (next) { trophies(next.trophies - 1); expect(homeArena()).toBe(a); expect(save.arenas).not.toContain(next.id); trophies(next.trophies); expect(homeArena()).toBe(next); }
      trophies(a.was! - 1); expect(homeArena()).toBe(arenaAt(a.was! - 1)); expect(save.arenas).toContain(a.id);
    }
  });
  it('a save from before the arenas gets everything it had earned by the old numbers', () => { Object.assign(save, adopt({ trophies: 1360 })); expect(save.arenas).toEqual(['grass', 'desert', 'frozen', 'volcanic']); expect(takeFanfare()!.arena.id).toBe('volcanic'); });
  it('new players have nothing on hold', () => { expect(save.hold).toBe(''); trophies(1200); expect(homeArena().id).toBe('desert'); });
});
describe('cards of an arena', () => {
  it('chests hold cards of the arenas reached so far, never later ones, and all of those can come', () => {
    for (const a of ARENAS) {
      save.arenas = ARENAS.slice(0, arenaNumber(a)).map((q) => q.id); const may = new Set(findable(save.arenas)), seen = new Set<string>();
      for (let i = 0; i < 1500; i++) for (const tier of TIERS) for (const l of rollChest(tier).cards) { expect(may.has(l.card)).toBe(true); expect(arenaNumber(arenaOf(l.card))).toBeLessThanOrEqual(arenaNumber(a)); seen.add(l.card); }
      expect(seen.size).toBe(may.size);
    }
  });
  it('cards found earlier stay, wherever they come from', () => { collect('phoenix', 1); trophies(1000); restart(); expect(save.owned).toContain('phoenix'); });
  it('a bot only plays cards of its arena or before, and always a full deck', () => { for (const a of ARENAS) for (const d of DECKS.bot) { const q = deckFor(d, a); expect(new Set(q).size).toBe(RULES.deck.size); for (const c of q) expect(arenaNumber(arenaOf(c))).toBeLessThanOrEqual(arenaNumber(a)); } });
  it('every new card is in some deck of the bots', () => { const all = new Set(DECKS.bot.flat()); for (const a of ARENAS) for (const c of a.fresh) expect(all.has(c), c).toBe(true); });
});
describe('team colors', () => {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), far = (a: string, b: string) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
  it('both sides are easy to tell apart, in every shade and on the ground', () => { for (const a of ARENAS) { const [p, q] = pairOf(a); expect(p.base).toBe(a.colors[0]); expect(q.base).toBe(a.colors[1]); expect(far(p.base, q.base), a.id).toBeGreaterThan(130); expect(far(p.floor, q.floor), a.id).toBeGreaterThan(75); const [h1, , l1] = hsl(p.floor), [h2, , l2] = hsl(q.floor); expect(Math.min(Math.abs(h1 - h2), 360 - Math.abs(h1 - h2)) > 30 || Math.abs(l1 - l2) > 0.15).toBe(true); } });
  it('every arena has its own pair, and the color-blind pair wins everywhere', () => { expect(new Set(ARENAS.map((a) => a.colors.join())).size).toBe(ARENAS.length); for (const a of ARENAS) expect(pairOf(a, true)).toBe(PAIRS.colorblind); });
  it('a battle keeps its arena while the trophies change', () => { trophies(1260); expect(stageArena().id).toBe('frozen'); setStage(ARENAS[0]); trophies(1600); expect(stageArena()).toBe(ARENAS[0]); setStage(null); expect(stageArena().id).toBe('volcanic'); });
  it('no team color is written into the drawing code', () => {
    const files = (d: string): string[] => readdirSync(join(root, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(d, e.name)) : /\.(ts|css)$/.test(e.name) ? [join(d, e.name)] : [])), team = Object.values(PAIRS.classic[1]).filter((v) => v.startsWith('#'));
    for (const f of files('src/render3')) { const s = readFileSync(join(root, f), 'utf8').toLowerCase(); for (const c of [...team, PAIRS.classic[0].base]) expect(s.includes(c), `${c} in ${f}`).toBe(false); }
  });
});
describe('arenas and other players', () => {
  const who = (id: string, rating: number) => ({ id, code: id, name: id, rating });
  it('both play in the arena of the one with fewer trophies, also after a reconnect or on another phone', () => {
    const d: [any, any] = [DECKS.starter, DECKS.bot[0]], r = new Room('friend', [who('a', 1720), who('b', 1260)], d, () => {}, () => {}, 0); expect(r.arena).toBe('frozen'); expect(r.start(0, 0).arena).toBe('frozen'); expect(r.start(1, 0).arena).toBe('frozen'); expect(r.resume('a', 10).arena).toBe('frozen');
    const moved = new Room('friend', [who('a', 900), who('b', 900)], d, () => {}, () => {}, 0, { id: r.id, orders: r.orders, plays: [], tick: 0, arena: r.arena }); expect(moved.start(0, 0).arena).toBe('frozen');
  });
  it('a stand-in bot gives and takes trophies, and the account keeps them', async () => {
    let kept: string | null = null; const net = new PhoneNet(async () => { throw new Error('offline'); }, 'x', false, { get: () => kept, set: (v) => (kept = v) });
    expect(await net.ask('botresult', { won: true })).toEqual({ delta: 24, rating: 1024 }); expect(await net.ask('botresult', { won: false })).toEqual({ delta: -12, rating: 1012 }); expect(await net.ask('botresult', { won: null })).toEqual({ delta: 0, rating: 1012 }); expect(net.me).toMatchObject({ rating: 1012, wins: 1, losses: 1, draws: 1 });
    expect(new PhoneNet(async () => { throw new Error('offline'); }, 'x', false, { get: () => kept, set: () => {} }).me!.rating).toBe(1012);
  });
});
