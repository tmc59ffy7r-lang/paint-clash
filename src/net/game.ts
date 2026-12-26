import type { CardId } from '../data';
import ONLINE from '../data/online.json';
import { net, NetError } from './client';
import type { MatchEnd, MatchStart } from './protocol';
import { OnlineSession } from './session';

/** Connects one online battle to the server until it is over. */
export class OnlineGame {
  readonly session: OnlineSession; end: MatchEnd | null = null; /** The connection of this phone is down. */ lost = false; /** When the opponent loses the battle if they do not return, or 0. */ foeUntil = 0;
  private seq: number; private off: (() => void)[]; private syncing = false; onFoeBack: () => void = () => {};
  constructor(start: MatchStart, foeAway = false) {
    this.session = new OnlineSession(start); this.seq = start.seq; if (foeAway) this.foeUntil = Date.now() + ONLINE.leaveSec * 1000;
    net.busy = true;
    this.off = [
      net.onPush((m) => {
        if (m.t === 'k') this.session.feed(m.n, m.p, m.h); else if (m.t === 'end' && m.end.id === start.id) { this.end = m.end; net.busy = false; }
        else if (m.t === 'foe') { if (m.here && this.foeUntil) this.onFoeBack(); this.foeUntil = m.here ? 0 : Date.now() + m.left * 1000; }
      }),
      net.onState((s, w) => {
        if (s !== 'on') { this.lost = true; return; } this.lost = false; if (this.end) return;
        if (w?.match?.id === start.id) { this.seq = Math.max(this.seq, w.match.seq); this.session.restart(w.match); this.foeUntil = w.foeAway ? Date.now() + ONLINE.leaveSec * 1000 : 0; }
        else this.end = { id: start.id, reason: 'void', delta: 0, rating: net.me?.rating ?? 0, result: { winner: null, takeover: false, towers: [0, 0], overtime: false, share: this.session.seat.share(0), time: this.session.seat.time } };
      }),
    ];
  }
  /** Position as seen on this screen. Resolves when the server accepted the card. */
  play(card: CardId, x: number, y: number): Promise<null> { const [sx, sy] = this.session.toServer(x, y); return net.ask('play', { match: this.session.start.id, seq: ++this.seq, card, x: sx, y: sy }); }
  surrender(): void { net.ask('surrender', { match: this.session.start.id }).catch(() => {}); }
  /** Asks for the true state when this phone's picture differs from the server's. */
  repair(): void {
    if (!this.session.broken || this.syncing || this.lost) return; this.syncing = true;
    net.ask<{ match: MatchStart | null }>('resync').then((r) => { if (r.match) this.session.restart(r.match); }).catch((e) => { if (!(e instanceof NetError)) throw e; }).finally(() => (this.syncing = false));
  }
  stop(): void { net.busy = false; for (const f of this.off) f(); this.off = []; }
}
