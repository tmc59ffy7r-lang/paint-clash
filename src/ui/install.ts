import { t } from '../text';
import { button, h, modal, svg } from './dom';

/** Chrome and Edge hand over their install question; Safari has none, so there the steps are shown instead. */
interface AskEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }
let ask: AskEvent | null = null, installed = false;
export const installChanged = new Set<() => void>();
const tell = () => { for (const f of installChanged) f(); };

export function startInstall(): void {
  if (import.meta.env.MODE === 'single') return;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e as AskEvent; tell(); });
  window.addEventListener('appinstalled', () => { installed = true; ask = null; tell(); });
  // The service worker keeps a copy of the game on the phone, so it opens without a connection. Only on https or this computer.
  if (import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('./sw.js').catch(() => { /* the game works without it */ });
}
const ios = (): boolean => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const running = (): boolean => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true;
/** Worth offering: not inside the installed app already, and not a copy shown inside another page. */
export const canInstall = (): boolean => import.meta.env.MODE !== 'single' && !installed && !running() && window === window.top;

const SHARE = '<svg viewBox="0 0 24 24" fill="none" stroke="#1f7bf2" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3M8 6.500L12 2.500l4 4M7 10H5v11h14V10h-2"/></svg>';
const PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="#2b1b3d" stroke-width="2.200" stroke-linecap="round"><rect x="3.500" y="3.500" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';
const MENU = '<svg viewBox="0 0 24 24" fill="#2b1b3d"><circle cx="12" cy="5" r="2.200"/><circle cx="12" cy="12" r="2.200"/><circle cx="12" cy="19" r="2.200"/></svg>';
const OPEN = '<svg viewBox="0 0 24 24" fill="none" stroke="#2b1b3d" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.500l4.500 4.500L19 7"/></svg>';

export async function install(): Promise<void> {
  if (ask) { const e = ask; ask = null; await e.prompt(); await e.userChoice.catch(() => null); tell(); return; }
  const steps = ios() ? [[SHARE, 'ios1'], [PLUS, 'ios2'], [OPEN, 'ios3']] : [[MENU, 'and1'], [PLUS, 'and2'], [OPEN, 'and3']];
  const icon = h('img', 'inst-icon'); icon.src = './icons/icon-192.png'; icon.alt = '';
  const m = modal('small', h('div', 'sheet inst', icon, h('h2', '', t('install.title')), h('ol', '', ...steps.map(([i, k]) => h('li', '', svg(i, 'inst-ico'), h('span', '', t(`install.${k}`))))), window.isSecureContext ? null : h('p', 'inst-note', t('install.insecure')), button('btn go', () => m.close(), t('install.ok'))));
  m.root.addEventListener('click', (e) => { if (e.target === m.root) m.close(); });
}
