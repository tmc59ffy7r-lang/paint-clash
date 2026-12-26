import { CONFIG } from '../data';
import { net } from '../net/client';
import { t } from '../text';
import { button, svg } from './dom';

/** Google's own sign-in page opens in place of the game and sends the player back here. No Google code runs inside the game. */
const PAGE = 'https://accounts.google.com/o/oauth2/v2/auth', KEY = CONFIG.saveKey + '-google';
const home = (): string => location.origin + location.pathname.replace(/index\.html$/, '');
const secret = (): string => [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join('');
export const canSignIn = (): boolean => net.google && !!CONFIG.online.googleClientId && window.isSecureContext;

const MARK = '<svg viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.500c3.540 0 6.710 1.220 9.210 3.600l6.850-6.850C35.900 2.380 30.470 0 24 0 14.620 0 6.510 5.380 2.560 13.220l7.980 6.190C12.430 13.720 17.740 9.500 24 9.500z"/><path fill="#4285F4" d="M46.980 24.550c0-1.570-.150-3.090-.380-4.550H24v9.020h12.940c-.580 2.960-2.260 5.480-4.780 7.180l7.730 6c4.510-4.180 7.090-10.360 7.090-17.650z"/><path fill="#FBBC05" d="M10.530 28.590c-.480-1.450-.760-2.990-.760-4.590s.270-3.140.760-4.590l-7.980-6.190C.920 16.460 0 20.120 0 24c0 3.880.920 7.540 2.560 10.780l7.970-6.190z"/><path fill="#34A853" d="M24 48c6.480 0 11.930-2.130 15.890-5.810l-7.730-6c-2.150 1.450-4.920 2.300-8.160 2.300-6.260 0-11.570-4.220-13.470-9.910l-7.980 6.190C6.510 42.620 14.620 48 24 48z"/></svg>';
export const googleButton = (): HTMLElement => button('gbtn', leave, svg(MARK, 'gmark'), t('google.button'));

function leave(): void {
  const nonce = secret(), state = secret(); try { localStorage.setItem(KEY, JSON.stringify({ nonce, state, at: Date.now() })); } catch { return; }
  location.assign(`${PAGE}?${new URLSearchParams({ client_id: CONFIG.online.googleClientId, redirect_uri: home(), response_type: 'id_token', scope: 'openid', nonce, state, prompt: 'select_account' })}`);
}
export type Back = { credential: string; nonce: string } | 'failed' | 'cancelled' | null;
/** Reads what Google put after "#". Only an answer to a question this very device asked in the last ten minutes counts. */
export function readBack(hash: string): Back {
  const q = new URLSearchParams(hash.replace(/^#/, '')), credential = q.get('id_token'), error = q.get('error'); if (!q.get('state') || (!credential && !error)) return null;
  let saved: { nonce: string; state: string; at: number } | null = null; try { saved = JSON.parse(localStorage.getItem(KEY) ?? 'null'); localStorage.removeItem(KEY); } catch { /* nothing was saved */ }
  if (!saved || saved.state !== q.get('state') || Date.now() - saved.at > 600000) return 'failed';
  return credential ? { credential, nonce: saved.nonce } : error === 'access_denied' ? 'cancelled' : 'failed';
}
