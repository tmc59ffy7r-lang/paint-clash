import { createPublicKey, verify, type webcrypto } from 'node:crypto';

type Key = webcrypto.JsonWebKey & { kid?: string };
const CERTS = 'https://www.googleapis.com/oauth2/v3/certs', ISSUERS = ['https://accounts.google.com', 'accounts.google.com'], SLACK = 60;
const part = (s: string): any => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));
async function fromGoogle(): Promise<{ keys: Key[]; until: number }> {
  const r = await fetch(CERTS, { signal: AbortSignal.timeout(6000) }); if (!r.ok) throw new Error(`Google keys: ${r.status}`);
  const age = Number(/max-age=(\d+)/.exec(r.headers.get('cache-control') ?? '')?.[1] ?? 3600); return { keys: ((await r.json()) as { keys: Key[] }).keys, until: Date.now() + age * 1000 };
}
/**
 * Checks that a sign-in really comes from Google and was made for this game. Returns Google's permanent number for the person, or null.
 * The game asks Google for nothing else: no name, no email address.
 */
export class Google {
  private known: { keys: Key[]; until: number } = { keys: [], until: 0 }; private asked = 0;
  constructor(private readonly client: string, private readonly load: () => Promise<{ keys: Key[]; until: number }> = fromGoogle) {}
  get on(): boolean { return !!this.client; }
  private async key(kid: string): Promise<Key | undefined> {
    const find = () => this.known.keys.find((k) => k.kid === kid), now = Date.now();
    // An unknown key may simply be new, but invented key names must not make the server ask Google again and again.
    if (now > this.known.until || (!find() && now - this.asked > 60000)) { this.asked = now; this.known = await this.load(); }
    return find();
  }
  async check(credential: unknown, nonce: unknown): Promise<string | null> {
    if (!this.client || typeof credential !== 'string' || typeof nonce !== 'string' || nonce.length < 16) return null;
    const bits = credential.split('.'); if (bits.length !== 3) return null;
    let head: any, body: any; try { head = part(bits[0]); body = part(bits[1]); } catch { return null; }
    if (head?.alg !== 'RS256' || typeof head.kid !== 'string') return null; const jwk = await this.key(head.kid); if (!jwk) return null;
    if (!verify('RSA-SHA256', Buffer.from(`${bits[0]}.${bits[1]}`), createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(bits[2], 'base64url'))) return null;
    const now = Date.now() / 1000;
    return ISSUERS.includes(body.iss) && body.aud === this.client && body.nonce === nonce && typeof body.exp === 'number' && body.exp > now - SLACK && typeof body.iat === 'number' && body.iat < now + SLACK && typeof body.sub === 'string' && body.sub ? body.sub : null;
  }
}
