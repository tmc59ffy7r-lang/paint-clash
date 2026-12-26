import { generateKeyPairSync, sign } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { Store } from '../server/db';
import { Google } from '../server/google';

const real = generateKeyPairSync('rsa', { modulusLength: 2048 }), other = generateKeyPairSync('rsa', { modulusLength: 2048 }), NONCE = 'n'.repeat(24);
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url'), now = () => Math.floor(Date.now() / 1000);
const make = (body: object = {}, head: object = {}, key = real.privateKey) => { const s = `${b64({ alg: 'RS256', kid: 'k1', ...head })}.${b64({ iss: 'https://accounts.google.com', aud: 'game', sub: '42', nonce: NONCE, iat: now(), exp: now() + 3600, ...body })}`; return `${s}.${sign('RSA-SHA256', Buffer.from(s), key).toString('base64url')}`; };
let loads = 0; const google = () => new Google('game', async () => { loads++; return { keys: [{ ...real.publicKey.export({ format: 'jwk' }), kid: 'k1' }], until: Date.now() + 1e6 }; });

describe('Google sign-in', () => {
  it('accepts a real answer', async () => expect(await google().check(make(), NONCE)).toBe('42'));
  it.each([
    ['signed by somebody else', make({}, {}, other.privateKey), NONCE], ['made for another app', make({ aud: 'x' }), NONCE], ['from another company', make({ iss: 'https://evil.example' }), NONCE], ['too old', make({ exp: now() - 100 }), NONCE],
    ['from the future', make({ iat: now() + 500 }), NONCE], ['an answer to another question', make(), 'm'.repeat(24)], ['without a signature', make({}, { alg: 'none' }), NONCE], ['with an unknown key', make({}, { kid: 'zz' }), NONCE], ['nonsense', 'a.b.c', NONCE], ['not even text', 5, NONCE],
  ])('refuses one that is %s', async (_n, token, nonce) => expect(await google().check(token, nonce)).toBeNull());
  it('is off without a client id', async () => expect(await new Google('').check(make(), NONCE)).toBeNull());
  it('does not ask Google again for every invented key', async () => { const g = google(); loads = 0; for (let i = 0; i < 5; i++) await g.check(make({}, { kid: 'bad' + i }), NONCE); expect(loads).toBe(1); });
  it('keeps the guest account, finds it from another phone, and gives a second person their own', () => {
    const s = new Store(':memory:'), a = s.create(), first = s.google(a.player.id, '42'); expect(first.token).toBeNull(); expect(first.player.id).toBe(a.player.id);
    const b = s.create(), moved = s.google(b.player.id, '42'); expect(moved.player.id).toBe(a.player.id); expect(s.byToken(moved.token!)!.id).toBe(a.player.id);
    const c = s.google(a.player.id, '77'); expect(c.player.id).not.toBe(a.player.id); expect(s.byToken(c.token!)!.id).toBe(c.player.id);
    s.logout(moved.token!); expect(s.byToken(moved.token!)).toBeUndefined(); s.close();
  });
});
