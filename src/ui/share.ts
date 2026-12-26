import qrcode from 'qrcode-generator';
import { CONFIG } from '../data';
import { cleanName } from '../net/check';
import { net } from '../net/client';
import { t } from '../text';
import { button, feedback, h, ICON, modal, svg, toast } from './dom';

export type Link = { kind: 'invite' | 'battle'; token: string; /** Who sent it, as written in the link. */ name?: string };
/** The secret sits after "#", so it never reaches server logs. */
export const linkFor = (l: Link): string => `${net.url}/#${l.kind}=${l.token}${net.phone && net.me ? `&from=${encodeURIComponent(net.me.name)}` : ''}`;
/** The same invitation again, for passing it on as it came. */
export const linkRaw = (l: Link): string => `${net.url}/#${l.kind}=${l.token}${l.name ? `&from=${encodeURIComponent(l.name)}` : ''}`;
/** Takes only the token out of any text. Nothing found this way is ever opened as an address. */
export function readLink(text: string): Link | null { const m = /[#&](invite|battle)=([\w-]{16,64})(?:$|[&\s])/.exec(text); if (!m) return null; const n = /&from=([^&\s]{1,150})/.exec(text); let name: string | undefined; try { if (n) name = cleanName(decodeURIComponent(n[1])); } catch { /* not a usable name */ } return { kind: m[1] as Link['kind'], token: m[2], name }; }
/** Is the address one that only works at home? */
export const isLocal = (): boolean => { try { return /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(new URL(net.url).hostname); } catch { return true; } };

export async function copy(text: string): Promise<void> {
  try { await navigator.clipboard.writeText(text); }
  catch { const a = h('textarea', 'offpage'); a.value = text; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); if (!ok) { window.prompt(t('friends.copy'), text); return; } } // http pages on the home Wi-Fi have no clipboard access
  feedback.play('tap'); toast(t('friends.copied'));
}
export const whatsappUrl = (text: string): string => `https://wa.me/?text=${encodeURIComponent(text)}`;
export const inviteText = (): string => t('friends.message', { game: CONFIG.gameName, link: linkFor({ kind: 'invite', token: net.me!.invite }) });
/** A real link, so phones hand it to WhatsApp and nothing blocks it as a pop-up. */
export function whatsappButton(label: string, text: string, cls = 'btn wa'): HTMLElement { const a = h('a', cls, svg(ICON.whatsapp), label); a.href = whatsappUrl(text); a.target = '_blank'; a.rel = 'noopener noreferrer'; a.addEventListener('click', () => feedback.play('tap')); return a; }

export function qrCode(text: string): HTMLElement {
  const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`;
  return svg(`<svg viewBox="0 0 ${n + 8} ${n + 8}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#2b1b3d"/></svg>`, 'qr');
}

type Decoder = (img: ImageData) => string | null;
const decoder = async (): Promise<Decoder> => { const jsQR = (await import('jsqr')).default; return (i) => jsQR(i.data, i.width, i.height)?.data ?? null; };
/** Live camera where the browser allows it (https), a photo everywhere else. */
export function scanCode(found: (l: Link) => void): void {
  const video = h('video', 'cam'), canvas = h('canvas'), g = canvas.getContext('2d', { willReadFrequently: true })!, note = h('p', 'hint', t('friends.scanHint')), pick = h('input'); pick.type = 'file'; pick.accept = 'image/*'; pick.setAttribute('capture', 'environment'); pick.hidden = true; video.playsInline = true; video.muted = true;
  const frame = h('div', 'camwrap', video, h('i')); let stream: MediaStream | null = null, open = true;
  const close = () => { open = false; stream?.getTracks().forEach((q) => q.stop()); m.close(); };
  const m = modal('scan', h('div', 'sheet', button('x', close, svg(ICON.close)), h('h2', '', t('friends.scan')), frame, note, button('btn plain', () => pick.click(), t('friends.scanPhoto')), pick)); m.root.addEventListener('click', (e) => { if (e.target === m.root) close(); });
  const use = (text: string | null): boolean => { if (!text) return false; const l = readLink(text); if (!l) { note.textContent = t('friends.scanOther'); return false; } feedback.play('ready'); feedback.buzz(25); close(); found(l); return true; };
  const read = (src: CanvasImageSource, w: number, ht: number, size: number, dec: Decoder) => { const k = Math.min(1, size / Math.max(w, ht)); canvas.width = Math.round(w * k); canvas.height = Math.round(ht * k); g.drawImage(src, 0, 0, canvas.width, canvas.height); return dec(g.getImageData(0, 0, canvas.width, canvas.height)); };
  pick.addEventListener('change', async () => { const f = pick.files?.[0]; pick.value = ''; if (!f) return; const dec = await decoder(); try { const b = await createImageBitmap(f); let s: string | null = null; for (const size of [900, 1600, 500]) if ((s = read(b, b.width, b.height, size, dec))) break; b.close(); if (!s) note.textContent = t('friends.scanFail'); else use(s); } catch { note.textContent = t('friends.scanFail'); } });
  void (async () => {
    if (!navigator.mediaDevices?.getUserMedia) { frame.remove(); note.textContent = t('friends.noCamera'); return; }
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); } catch { frame.remove(); note.textContent = t('friends.noCamera'); return; }
    if (!open) { stream.getTracks().forEach((q) => q.stop()); return; } video.srcObject = stream; await video.play(); const dec = await decoder();
    const look = () => { if (!open || !m.root.isConnected) { stream?.getTracks().forEach((q) => q.stop()); return; } if (video.videoWidth && use(read(video, video.videoWidth, video.videoHeight, 640, dec))) return; setTimeout(look, 160); }; look();
  })();
}
