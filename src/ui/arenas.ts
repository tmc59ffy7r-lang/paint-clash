import type { CardId } from '../data';
import { arenaAt, arenaById, type Arena, highest, newlyReached } from '../data/arenas';
import { net } from '../net/client';
import { pairOf, type Pair } from '../render/palettes';
import { persist, save } from './save';

/** What the arenas mean for this player. The rules are in data/arenas.ts; the trophies are the rating that online battles always had. */
export const trophies = (): number => net.me?.rating ?? save.trophies;
/** Where the player stands with this many trophies. Goes down again when trophies are lost, but never because an arena started to take more of them. */
export const placeAt = (n: number): Arena => { const at = arenaAt(n), kept = arenaById(save.hold); return kept && kept.trophies > at.trophies && n >= (kept.was ?? kept.trophies) ? kept : at; };
export const homeArena = (): Arena => placeAt(trophies());
/** The furthest arena ever reached. Never goes down. */
export const bestArena = (): Arena => highest(save.arenas);

let battle: Arena | null = null;
/** The arena of the battle on screen, or null on the way back home. */
export const setStage = (a: Arena | null): void => { battle = a; };
/** The arena everything on screen belongs to. */
export const stageArena = (): Arena => battle ?? homeArena();
/** The colors of both sides, everywhere in the game. */
export const palettes = (): Pair => pairOf(stageArena(), save.colorblind);

/** Writes down arenas that the trophies have opened. Saved at once; the celebration waits in save.fanfare for a quiet moment. Returns whether anything is new. */
export function syncArenas(): boolean {
  const n = trophies(), fresh = newlyReached(save.arenas, n), moved = save.trophies !== n; if (!fresh.length && !moved) return false;
  save.trophies = n; for (const a of fresh) { save.arenas.push(a.id); save.fanfare.push(a.id); }
  if (fresh.length) save.daily.day = ''; // the shop puts its new cards on the shelf right away
  persist(); return fresh.length > 0;
}
/** The arenas to celebrate, lowest first, and the cards they bring. Taken once. */
export function takeFanfare(): { arena: Arena; cards: CardId[] } | null {
  const list = save.fanfare.map(arenaById).filter((a): a is Arena => !!a); if (save.fanfare.length) { save.fanfare = []; persist(); }
  return list.length ? { arena: list[list.length - 1], cards: list.flatMap((a) => [...a.fresh, ...a.cards]) } : null;
}
