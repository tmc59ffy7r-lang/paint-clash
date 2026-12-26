import type { CardId } from '../data';
import ONLINE from '../data/online.json';
import { net, NetError } from './client';
import type { MatchEnd, MatchStart } from './protocol';
import { OnlineSession } from './session';

/** What the opponent's seat looks like: there, dropped out, or played by a bot since they left. */
export type Seat = 'here' | 'away' | 'bot';

/** Connects one online battle to the server until it is over. */
export class OnlineGame {
  readonly session: OnlineSession; end: MatchEnd | null = null; /** The connection of this phone is down. */ lost = false; foe: Seat = 'here';
  /** While the opponent is away: when a bot steps in (global) or the battle is called off (friends). */ foeUntil = 0;
  private seq: number; private off: (() => void)[]; private syncing = false; onFoeBack: () => void = () => {}; onBot: () => void = () => {};
  constructor(start: MatchStart, foeAway = false) {
    this.session = new OnlineSession(start); this.seq = start.seq; this.seat(foeAway); net.busy = true;
    this.off = [
      net.onPush((m) => {
        if (m.t === 'k') this.session.feed(m.n, m.p, m.h); else if (m.t === 'end' && m.end.id === start.id) this.over(m.end);
        else if (m.t === 'foe') {
          const was = this.foe; this.foe = m.here ? 'here' : m.bot ? 'bot' : 'away'; this.foeUntil = this.foe === 'away' ? Date.now() + m.left * 1000 : 0;
          if (was !== 'here' && m.here) this.onFoeBack(); if (was !== 'bot' && m.bot) this.onBot();
        }
      }),
      net.onState((s, w) => {
        if (s !== 'on') { this.lost = true; return; } this.lost = false; if (this.end) return;
        if (w?.match?.id === start.id) { this.seq = Math.max(this.seq, w.match.seq); this.session.restart(w.match); this.seat(w.foeAway); }
        else this.over({ id: start.id, reason: 'void', delta: 0, rating: net.me?.rating ?? 0, result: { winner: null, takeover: false, towers: [0, 0], overtime: false, share: 0.5, time: 0 } });
      }),
    ];
  }
  get kind() { return this.session.start.kind; }
  /** A friendly battle stands still until both are there again. */
  get paused(): boolean { return this.kind === 'friend' && !this.end && (this.lost || this.foe === 'away'); }
  private seat(away: boolean): void { this.foe = away ? 'away' : 'here'; this.foeUntil = away ? Date.now() + (this.kind === 'friend' ? ONLINE.friendWaitSec : ONLINE.botStepsInSec) * 1000 : 0; }
  private over(e: MatchEnd): void {
    if (this.end) return; const s = this.session.seat, r = e.result;
    // A battle that was broken off has no score of its own: show how it stood.
    this.end = r.time ? e : { ...e, result: { ...r, towers: [s.towers(0).length, s.towers(1).length], share: s.share(0), time: s.time } }; net.busy = false;
  }
  /** Position as seen on this screen. Resolves when the server accepted the card. */
  play(card: CardId, x: number, y: number): Promise<null> { const [sx, sy] = this.session.toServer(x, y); return net.ask('play', { match: this.session.start.id, seq: ++this.seq, card, x: sx, y: sy }); }
  /** Always ends the battle on this phone, even when nobody is there to hear it. "leave" calls off a friendly battle whose other player is gone. */
  quit(how: 'surrender' | 'leave'): void {
    const id = this.session.start.id, gone = how === 'leave' && this.paused; net.ask(how, { match: id }).catch(() => {});
    setTimeout(() => this.over({ id, reason: gone ? 'void' : 'surrender', delta: 0, rating: net.me?.rating ?? 0, result: { winner: gone ? null : 1, takeover: false, towers: [0, 0], overtime: false, share: 0.5, time: 0 } }), 2500);
  }
  /** Asks for the true state when this phone's picture differs from the server's. */
  repair(): void {
    if (!this.session.broken || this.syncing || this.lost) return; this.syncing = true;
    net.ask<{ match: MatchStart | null }>('resync').then((r) => { if (r.match) this.session.restart(r.match); }).catch((e) => { if (!(e instanceof NetError)) throw e; }).finally(() => (this.syncing = false));
  }
  stop(): void { net.busy = false; for (const f of this.off) f(); this.off = []; }
}
