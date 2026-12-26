import type { ErrorCode, MatchStart, Me, Push } from './protocol';

export type NetState = 'off' | 'connecting' | 'on' | 'replaced';
export class NetError extends Error { constructor(readonly code: ErrorCode | 'net') { super(code); } }
export interface Welcome { token?: string; me: Me; url: string; google: boolean; match: MatchStart | null; foeAway: boolean }

/** What the game needs from "online", whether a server or one of the phones is behind it. */
export abstract class NetBase {
  state: NetState = 'off'; me: Me | null = null; url = ''; /** The server accepts Google sign-in. */ google = false; /** A battle is on: silence means trouble much sooner. */ busy = false;
  abstract readonly possible: boolean; /** No server: battles run on the phone of one of the players. */ readonly phone: boolean = false;
  private pushes = new Set<(m: Push) => void>(); private changes = new Set<(s: NetState, w: Welcome | null) => void>();
  onPush(f: (m: Push) => void): () => void { this.pushes.add(f); return () => this.pushes.delete(f); }
  onState(f: (s: NetState, w: Welcome | null) => void): () => void { this.changes.add(f); return () => this.changes.delete(f); }
  protected set(s: NetState, w: Welcome | null = null): void { this.state = s; for (const f of [...this.changes]) f(s, w); }
  protected push(m: Push): void { for (const f of [...this.pushes]) f(m); }
  abstract connect(): void; abstract wake(): void; abstract takeOver(): void; abstract ask<T = null>(t: string, body?: object): Promise<T>;
  /** The game went to the background, or came back. */
  hidden(yes: boolean): void { if (!yes) this.wake(); }
  useKey(_key: string): Promise<void> { return Promise.reject(new NetError('bad')); }
  signIn(_credential: string, _nonce: string): Promise<'linked' | 'opened'> { return Promise.reject(new NetError('google')); }
  signOut(): Promise<void> { return Promise.resolve(); }
}
