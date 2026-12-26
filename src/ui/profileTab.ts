import { net } from '../net/client';
import type { HistoryRow, Me } from '../net/protocol';
import { t } from '../text';
import { button, feedback, h, ICON, kit, modal, svg, toast } from './dom';
import { canSignIn, googleButton } from './google';
import { face, fail } from './online';
import { save } from './save';
import { copy } from './share';

/** Asks once more before something that cannot be undone. */
export function sure(text: string, yes: string, on: () => void): void { const m = modal('small ask', h('div', 'sheet', h('p', '', text), h('div', 'btns2', button('btn plain', () => m.close(), t('online.cancel')), button('btn plain danger', () => { m.close(); on(); }, yes)))); }
const stat = (n: number, label: string) => h('div', 'pstat', h('b', '', String(n)), h('small', '', label));
let typing: string | null = null;

/** The player: name, record, last battles, and the way to settings and help. */
export function profileTab(refresh: () => void, settings: () => void, how: () => void): HTMLElement {
  const me = net.me, title = h('h1', '', kit('splat-orange', 'h1splat'), t('profile.title')), more = h('div', 'btns2 pmore', button('btn mini plain', how, kit('i-play'), t('battle.how')), button('btn mini plain gear', settings, kit('i-gear'), t('settings.title')));
  const games = h('div', 'pstats', stat(save.wins, t('profile.wins')), stat(save.losses, t('profile.losses')), stat(save.draws, t('profile.draws')));
  if (!me) return h('div', 'page friends profile', title, h('div', 'mecard', h('h3', '', t('profile.all')), games), more);
  const name = h('input'); name.value = typing ?? me.name; name.maxLength = 16; name.setAttribute('aria-label', t('profile.name')); name.addEventListener('input', () => (typing = name.value));
  const rename = () => { net.ask<Me>('rename', { name: name.value }).then((r) => { net.me = r; typing = null; name.blur(); feedback.play('ready'); toast(t('profile.saved')); refresh(); }).catch(fail); }; name.addEventListener('keydown', (e) => { if (e.key === 'Enter') rename(); });
  const log = h('div', 'hist'); net.ask<HistoryRow[]>('history').then((rows) => log.replaceChildren(...(rows.length ? rows.slice(0, 10).map((r) => h('div', `hrow ${r.outcome}`, h('b', '', t(`profile.outcome.${r.outcome}`)), h('span', '', r.name), h('i', '', `${Math.round(r.share * 100)}%`), h('em', r.delta < 0 ? 'down' : 'up', r.kind === 'global' ? `${r.delta > 0 ? '+' : ''}${r.delta}` : ''))) : [h('p', 'none', t('profile.noHistory'))]))).catch(() => log.replaceChildren(h('p', 'none', t('profile.noHistory'))));
  const keyBox = h('div', 'keybox', button('btn mini plain', () => { net.ask<{ key: string }>('newKey').then((r) => keyBox.replaceChildren(h('p', 'linkbox', r.key), button('btn mini plain', () => void copy(r.key), t('friends.copy')))).catch(fail); }, t('profile.makeKey')), button('btn mini plain', () => { const k = h('input'); k.placeholder = t('profile.useKeyHint'); k.autocomplete = 'off'; k.setAttribute('aria-label', t('profile.useKeyHint')); keyBox.replaceChildren(k, button('btn mini go', () => { net.useKey(k.value).then(() => { toast(t('friends.state.online')); refresh(); }).catch(fail); }, t('profile.use'))); k.focus(); }, t('profile.useKey')));
  return h('div', 'page friends profile', title,
    h('div', 'mecard', h('div', 'field', face(me), name, button('btn mini go', rename, t('profile.save'))), h('div', 'prating', svg(ICON.trophy), h('b', '', t('modes.rating', { n: me.rating })), h('small', '', t('profile.recordLine', { w: me.wins, l: me.losses, d: me.draws }))), h('h3', '', t('profile.all')), games, net.phone ? h('p', 'small', t('profile.phone')) : null), more,
    h('section', 'psec', h('h2', '', t('profile.history')), log),
    me.google ? h('div', 'mecard', h('h3', '', t('google.title')), h('p', 'small', t('google.on')), button('btn mini plain', () => sure(t('google.outAsk'), t('google.out'), () => { net.signOut().catch(fail); }), t('google.out'))) : canSignIn() ? h('div', 'gcard', h('p', '', t('google.why')), googleButton()) : null,
    net.phone || net.state !== 'on' ? null : h('div', 'mecard', h('h3', '', t('profile.key')), h('p', 'small', t('profile.keyText')), keyBox));
}
