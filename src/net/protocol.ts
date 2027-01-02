import type { CardId } from '../data';
import type { Match } from '../sim/match';
import type { MatchResult, Side } from '../sim/types';

/** Messages between the game and the server. Requests carry "i" and get exactly one answer with the same "i". */
export const PROTOCOL = 20;
export type Presence = 'online' | 'battle' | 'offline';
/** Another player as others may see them. Internal ids and tokens are never sent. */
export interface PublicPlayer { code: string; name: string; rating: number }
export interface Me extends PublicPlayer { wins: number; losses: number; draws: number; invite: string; /** Tied to a Google account. */ google: boolean }
/** Why a phone that is on cannot be played with: another version of the game, or no way through between the two networks. */
export type Trouble = 'version' | 'net';
export interface Friend extends PublicPlayer { presence: Presence; trouble?: Trouble }
/** "sure": the other one already agreed by sending the invitation; the friendship starts when both games are open. */
export interface Outgoing extends PublicPlayer { sure?: boolean }
export interface Social { friends: Friend[]; incoming: PublicPlayer[]; outgoing: Outgoing[] }
export type Relation = 'me' | 'friends' | 'sent' | 'received' | 'none';
export type MatchKind = 'global' | 'friend';
export type EndReason = 'time' | 'takeover' | 'surrender' | 'left' | 'void';
export interface HistoryRow { name: string; code: string; kind: MatchKind; outcome: 'win' | 'lose' | 'draw'; share: number; reason: EndReason; delta: number; at: number }

/** A checked play: it happened right after simulation tick "k". */
export interface Play { k: number; s: Side; c: CardId; x: number; y: number }
export interface MatchStart { id: string; kind: MatchKind; side: Side; order: CardId[]; me: PublicPlayer; foe: PublicPlayer; tick: number; plays: Play[]; startIn: number; seq: number; /** Both play here: the arena of the player with fewer trophies. */ arena: string }
export interface MatchEnd { id: string; result: MatchResult; reason: EndReason; delta: number; rating: number; /** Who was gone at the end, with a bot in their place. Seen from the player who gets this. */ absent?: 'me' | 'foe'; /** Rated losses in a row, told from the third one on. */ run?: number }

/** Answer to a phone that asks for its battle back. "on": I run it, here is everything. "wait": I do not, you do. "gone": it is over for me, perhaps with a result. */
export type Resumed = { s: 'on'; start: MatchStart } | { s: 'wait' } | { s: 'gone'; end?: MatchEnd };

export type Push =
  | { t: 'social' } | { t: 'me'; me: Me }
  | { t: 'notice'; kind: 'request' | 'accepted'; from: PublicPlayer }
  | { t: 'challenge'; from: PublicPlayer } | { t: 'challengeOff'; code: string; why: 'cancelled' | 'declined' | 'expired' | 'gone' }
  | { t: 'queue'; online: number; searching: number }
  | { t: 'match'; start: MatchStart }
  /** The simulation may run up to tick n. "h" is a fingerprint of the state at that tick. */
  | { t: 'k'; n: number; p?: Play[]; h?: number }
  /** The opponent dropped out or came back. "left": seconds until a bot steps in (global) or the battle is called off (friends). "bot": it has stepped in. */
  | { t: 'foe'; here: boolean; left: number; bot?: boolean }
  /** Phones only, global battles: what the other phone needs to carry on if the one that runs the battle disappears. Never shown. */
  | { t: 'heir'; order: CardId[] }
  /** The phone that runs the battle was restarted: go on from here. */
  | { t: 'sync'; start: MatchStart }
  /** The game was closed in the middle of a global battle, and it is over by now. */
  | { t: 'missed' }
  | { t: 'end'; end: MatchEnd }
  | { t: 'replaced' }
  /** Sent now and then so a phone can notice that its connection has silently died. */
  | { t: 'beat' };

export type ErrorCode = 'bad' | 'auth' | 'slow' | 'unknownCode' | 'self' | 'already' | 'full' | 'notFriends' | 'offline' | 'busy' | 'expired' | 'name' | 'deck' | 'key' | 'google' | 'version' | 'rejected';

/** Fingerprint of everything that must be identical on both phones and the server. */
export function fingerprint(m: Match): number {
  let h = 2166136261; const add = (v: number) => { h = Math.imul(h ^ (v & 0xffff), 16777619); h = Math.imul(h ^ (v >>> 16), 16777619); };
  for (let i = 0; i < m.grid.length; i++) add(m.grid[i]);
  for (const u of m.units) { add(u.id); add(u.side); add(Math.round(u.x * 1000)); add(Math.round(u.y * 1000)); add(Math.round(u.hp * 10)); }
  add(m.shots.length); add(m.spells.length); return h >>> 0;
}
