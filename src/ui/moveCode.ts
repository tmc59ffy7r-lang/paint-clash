import { CONFIG } from '../data';
import { adopt, save, type Save } from './save';

/** The player's identity for friend battles moves along with the cards. */
const ALSO = [CONFIG.saveKey + '-account', CONFIG.saveKey + '-phone'], MARK = 'PC1.';

/** Everything this phone knows about the player, as one line of text. */
export function pack(store: Pick<Storage, 'getItem'>, s: Save = save): string {
  const also = Object.fromEntries(ALSO.map((k) => [k, store.getItem(k)]).filter(([, v]) => v)); const bytes = new TextEncoder().encode(JSON.stringify({ s, also }));
  let raw = ''; for (const b of bytes) raw += String.fromCharCode(b); return MARK + btoa(raw);
}
/** Reads such a line. Anything damaged or foreign gives null and changes nothing. */
export function unpack(text: string): { save: Save; also: Record<string, string> } | null {
  try {
    const m = /PC1\.([A-Za-z0-9+/=]+)/.exec(text.replace(/\s+/g, '')); if (!m) return null;
    const d = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0)))); if (d?.s?.v !== 1) return null;
    return { save: adopt(d.s), also: Object.fromEntries(ALSO.filter((k) => typeof d.also?.[k] === 'string').map((k) => [k, d.also[k]])) };
  } catch { return null; }
}
