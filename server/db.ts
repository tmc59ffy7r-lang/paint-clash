import { mkdirSync } from 'node:fs';
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { EndReason, HistoryRow, Me, MatchKind, PublicPlayer, Relation } from '../src/net/protocol';

/** Each entry runs once, in order. To change the database add a new entry at the end; never edit an old one. */
const MIGRATIONS = [
  `CREATE TABLE players (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, rating INTEGER NOT NULL DEFAULT 1000, wins INTEGER NOT NULL DEFAULT 0, losses INTEGER NOT NULL DEFAULT 0, draws INTEGER NOT NULL DEFAULT 0,
     invite TEXT NOT NULL UNIQUE, key_hash TEXT UNIQUE, created INTEGER NOT NULL, seen INTEGER NOT NULL);
   CREATE TABLE sessions (hash TEXT PRIMARY KEY, player TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE, created INTEGER NOT NULL);
   CREATE TABLE friends (a TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE, b TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE, created INTEGER NOT NULL, PRIMARY KEY (a, b), CHECK (a < b));
   CREATE INDEX friends_b ON friends(b);
   CREATE TABLE requests (sender TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE, receiver TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE, created INTEGER NOT NULL, PRIMARY KEY (sender, receiver));
   CREATE INDEX requests_receiver ON requests(receiver);
   CREATE TABLE matches (id TEXT PRIMARY KEY, kind TEXT NOT NULL, a TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE, b TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE, winner INTEGER, share REAL NOT NULL, reason TEXT NOT NULL, delta_a INTEGER NOT NULL, delta_b INTEGER NOT NULL, ended INTEGER NOT NULL);
   CREATE INDEX matches_a ON matches(a, ended); CREATE INDEX matches_b ON matches(b, ended);`,
  `ALTER TABLE players ADD COLUMN google TEXT; CREATE UNIQUE INDEX players_google ON players(google);`,
];
/** No 0/O, 1/I/L: codes are read out loud and typed by hand. */
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const pick = (n: number) => Array.from({ length: n }, () => LETTERS[randomInt(LETTERS.length)]).join('');
const token = (bytes: number) => randomBytes(bytes).toString('base64url');
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
export const MAX_FRIENDS = 100, MAX_PENDING = 50;

export interface PlayerRow { id: string; code: string; name: string; rating: number; wins: number; losses: number; draws: number; invite: string; /** Hash of the Google account it belongs to, if any. */ google?: string | null }
const COLUMNS = 'id, code, name, rating, wins, losses, draws, invite, google';
export const open = (p: PlayerRow): PublicPlayer => ({ code: p.code, name: p.name, rating: p.rating });
export const meOf = (p: PlayerRow): Me => ({ ...open(p), wins: p.wins, losses: p.losses, draws: p.draws, invite: p.invite, google: !!p.google });
export const cleanCode = (s: unknown) => String(s ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 24);

export class Store {
  private db: DatabaseSync;
  constructor(file: string) {
    if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
    this.db = new DatabaseSync(file); this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA synchronous = NORMAL;');
    const at = (this.db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
    for (let v = at; v < MIGRATIONS.length; v++) this.all(() => { this.db.exec(MIGRATIONS[v]); this.db.exec(`PRAGMA user_version = ${v + 1}`); });
  }
  close(): void { this.db.close(); }
  private all<T>(fn: () => T): T { this.db.exec('BEGIN IMMEDIATE'); try { const r = fn(); this.db.exec('COMMIT'); return r; } catch (e) { this.db.exec('ROLLBACK'); throw e; } }
  private one<T>(sql: string, ...a: (string | number | null)[]): T | undefined { return this.db.prepare(sql).get(...a) as T | undefined; }
  private many<T>(sql: string, ...a: (string | number | null)[]): T[] { return this.db.prepare(sql).all(...a) as T[]; }
  private run(sql: string, ...a: (string | number | null)[]): number { return Number(this.db.prepare(sql).run(...a).changes); }

  // ---- accounts. Only hashes of the secrets are stored.
  create(): { token: string; player: PlayerRow } {
    const id = randomUUID(), now = Date.now(); let code = pick(8); while (this.one('SELECT 1 FROM players WHERE code = ?', code)) code = pick(8);
    this.run('INSERT INTO players (id, code, name, invite, created, seen) VALUES (?, ?, ?, ?, ?, ?)', id, code, `Player ${code.slice(0, 4)}`, token(16), now, now);
    return { token: this.session(id), player: this.byId(id)! };
  }
  private session(player: string): string { const t = token(32); this.run('INSERT INTO sessions (hash, player, created) VALUES (?, ?, ?)', sha(t), player, Date.now()); return t; }
  byToken(t: string): PlayerRow | undefined { const p = this.one<PlayerRow>(`SELECT ${COLUMNS} FROM players WHERE id = (SELECT player FROM sessions WHERE hash = ?)`, sha(t)); if (p) this.run('UPDATE players SET seen = ? WHERE id = ?', Date.now(), p.id); return p; }
  byId(id: string): PlayerRow | undefined { return this.one(`SELECT ${COLUMNS} FROM players WHERE id = ?`, id); }
  byCode(code: unknown): PlayerRow | undefined { return this.one(`SELECT ${COLUMNS} FROM players WHERE code = ?`, cleanCode(code)); }
  byInvite(t: unknown): PlayerRow | undefined { return typeof t === 'string' && t.length < 64 ? this.one(`SELECT ${COLUMNS} FROM players WHERE invite = ?`, t) : undefined; }
  rename(id: string, name: string): void { this.run('UPDATE players SET name = ? WHERE id = ?', name, id); }
  newInvite(id: string): void { this.run('UPDATE players SET invite = ? WHERE id = ?', token(16), id); }
  /** A key for moving the account to another phone. Making a new one cancels the old one. */
  newKey(id: string): string { const k = pick(20); this.run('UPDATE players SET key_hash = ? WHERE id = ?', sha(k), id); return k.match(/.{5}/g)!.join('-'); }
  /** Signing in: opens the account that belongs to this Google user, or ties the current one to them. A device that already belongs to somebody else gets a new account. */
  google(id: string, sub: string): { token: string | null; player: PlayerRow } {
    const g = sha('google:' + sub);
    return this.all(() => {
      const own = this.one<PlayerRow>(`SELECT ${COLUMNS} FROM players WHERE google = ?`, g); if (own) return { token: own.id === id ? null : this.session(own.id), player: own };
      let to = id, token: string | null = null; if (this.byId(id)!.google) { const n = this.create(); to = n.player.id; token = n.token; }
      this.run('UPDATE players SET google = ? WHERE id = ?', g, to); return { token, player: this.byId(to)! };
    });
  }
  logout(token: string): void { this.run('DELETE FROM sessions WHERE hash = ?', sha(token)); }
  login(key: unknown): { token: string; player: PlayerRow } | null { const p = this.one<PlayerRow>(`SELECT ${COLUMNS} FROM players WHERE key_hash = ?`, sha(cleanCode(key))); return p ? { token: this.session(p.id), player: p } : null; }

  // ---- friends
  friends(id: string): PlayerRow[] { return this.many(`SELECT ${COLUMNS} FROM players WHERE id IN (SELECT b FROM friends WHERE a = ?1 UNION SELECT a FROM friends WHERE b = ?1) ORDER BY name COLLATE NOCASE`, id); }
  incoming(id: string): PlayerRow[] { return this.many(`SELECT ${COLUMNS} FROM players JOIN requests ON sender = id WHERE receiver = ? ORDER BY requests.created DESC`, id); }
  outgoing(id: string): PlayerRow[] { return this.many(`SELECT ${COLUMNS} FROM players JOIN requests ON receiver = id WHERE sender = ? ORDER BY requests.created DESC`, id); }
  areFriends(x: string, y: string): boolean { return !!this.one('SELECT 1 FROM friends WHERE a = ? AND b = ?', x < y ? x : y, x < y ? y : x); }
  private asked(from: string, to: string): boolean { return !!this.one('SELECT 1 FROM requests WHERE sender = ? AND receiver = ?', from, to); }
  relation(me: string, other: string): Relation { return me === other ? 'me' : this.areFriends(me, other) ? 'friends' : this.asked(me, other) ? 'sent' : this.asked(other, me) ? 'received' : 'none'; }
  private count(sql: string, id: string): number { return (this.one<{ n: number }>(sql, id))!.n; }
  private room(id: string): boolean { return this.count('SELECT count(*) n FROM friends WHERE a = ?1 OR b = ?1', id) < MAX_FRIENDS; }
  /** Asking somebody who already asked you means both agree. */
  ask(me: string, other: string): 'sent' | 'friends' | 'self' | 'already' | 'full' {
    return this.all(() => {
      const r = this.relation(me, other); if (r === 'me') return 'self'; if (r === 'friends' || r === 'sent') return 'already';
      if (r === 'received') return this.link(me, other) ? 'friends' : 'full';
      if (!this.room(me) || this.count('SELECT count(*) n FROM requests WHERE sender = ?', me) >= MAX_PENDING || this.count('SELECT count(*) n FROM requests WHERE receiver = ?', other) >= MAX_PENDING) return 'full';
      this.run('INSERT INTO requests (sender, receiver, created) VALUES (?, ?, ?)', me, other, Date.now()); return 'sent';
    });
  }
  private link(x: string, y: string): boolean { if (!this.room(x) || !this.room(y)) return false; this.run('DELETE FROM requests WHERE (sender = ?1 AND receiver = ?2) OR (sender = ?2 AND receiver = ?1)', x, y); this.run('INSERT OR IGNORE INTO friends (a, b, created) VALUES (?, ?, ?)', x < y ? x : y, x < y ? y : x, Date.now()); return true; }
  accept(me: string, from: string): boolean { return this.all(() => this.asked(from, me) && this.link(me, from)); }
  dropRequest(from: string, to: string): boolean { return this.run('DELETE FROM requests WHERE sender = ? AND receiver = ?', from, to) > 0; }
  unfriend(x: string, y: string): boolean { return this.run('DELETE FROM friends WHERE a = ? AND b = ?', x < y ? x : y, x < y ? y : x) > 0; }

  // ---- matches
  record(m: { id: string; kind: MatchKind; a: string; b: string; winner: 0 | 1 | null; share: number; reason: EndReason; deltas: [number, number] }): void {
    this.all(() => {
      this.run('INSERT OR IGNORE INTO matches (id, kind, a, b, winner, share, reason, delta_a, delta_b, ended) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', m.id, m.kind, m.a, m.b, m.winner, m.share, m.reason, m.deltas[0], m.deltas[1], Date.now());
      for (const [i, id] of [m.a, m.b].entries()) { const w = m.winner === null ? 'draws' : m.winner === i ? 'wins' : 'losses'; this.run(`UPDATE players SET ${w} = ${w} + 1, rating = max(100, rating + ?) WHERE id = ?`, m.deltas[i], id); }
    });
  }
  history(id: string, limit = 20): HistoryRow[] {
    return this.many<any>(`SELECT m.*, p.name, p.code FROM matches m JOIN players p ON p.id = CASE WHEN m.a = ?1 THEN m.b ELSE m.a END WHERE m.a = ?1 OR m.b = ?1 ORDER BY ended DESC LIMIT ?2`, id, limit).map((r) => { const i = r.a === id ? 0 : 1; return { name: r.name, code: r.code, kind: r.kind, outcome: r.winner === null ? 'draw' : r.winner === i ? 'win' : 'lose', share: i ? 1 - r.share : r.share, reason: r.reason, delta: i ? r.delta_b : r.delta_a, at: r.ended }; });
  }
}
