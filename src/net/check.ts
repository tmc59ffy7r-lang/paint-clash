import today from '../data/today.json';
import { CARDS, RULES, type CardId } from '../data';
import ONLINE from '../data/online.json';
import type { ErrorCode, PublicPlayer } from './protocol';

/** Checks for everything that arrives from another device. Shared by the game server and by phones that host a battle. */
export class Refuse extends Error { constructor(readonly code: ErrorCode) { super(code); } }
export const no = (code: ErrorCode): never => { throw new Refuse(code); };
/** So many tries at once, refilled at a steady pace. */
export class Bucket { private n: number; private at = 0; constructor(private readonly size: number, private readonly perSec: number) { this.n = size; } take(now: number): boolean { if (this.at) this.n = Math.min(this.size, this.n + ((now - this.at) / 1000) * this.perSec); this.at = now; if (this.n < 1) return false; this.n--; return true; } }
export const deckOf = (v: unknown): CardId[] => { if (!Array.isArray(v) || v.length !== RULES.deck.size || new Set(v).size !== v.length || !v.every((c) => typeof c === 'string' && Object.hasOwn(CARDS, c))) return no('deck'); return v as CardId[]; };
export const cleanName = (v: unknown): string => { const s = String(v ?? '').normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim(), n = [...s].length; return n >= 2 && n <= 16 ? s : no('name'); };
/** Points the first player gains (or loses). score: 1 win, 0.5 draw, 0 loss. */
export const elo = (mine: number, theirs: number, score: number): number => Math.round(ONLINE.elo * (score - 1 / (1 + 10 ** ((theirs - mine) / 400))));
/** Losses in a row, this one included. After a few of them the next ones cost less, until something other than a loss. */
export const SOFT = today.softLoss;
export const soften = (delta: number, run: number): number => (delta < 0 && run > SOFT.after ? -Math.ceil(-delta * SOFT.share) : delta);
export const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const cleanCode = (s: unknown): string => String(s ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 24);
export const open = (p: PublicPlayer): PublicPlayer => ({ code: p.code, name: p.name, rating: p.rating });
