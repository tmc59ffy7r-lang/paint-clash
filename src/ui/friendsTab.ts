import { canSignIn, googleButton } from './google';
import { net } from '../net/client';
import type { HistoryRow, PublicPlayer } from '../net/protocol';
import { t } from '../text';
import { button, feedback, h, ICON, kit, modal, svg, toast } from './dom';
import { face, fail, friendRow, loadSocial, playerLine, social, useLink } from './online';
import { copy, inviteText, isLocal, linkFor, qrCode, scanCode, whatsappButton } from './share';

const pretty = (c: string) => `${c.slice(0, 4)}-${c.slice(4)}`;
/** Asks once more before something that cannot be undone. */
function sure(text: string, yes: string, on: () => void): void { const m = modal('small ask', h('div', 'sheet', h('p', '', text), h('div', 'btns2', button('btn plain', () => m.close(), t('online.cancel')), button('btn plain danger', () => { m.close(); on(); }, yes)))); }
const act = (type: string, p: PublicPlayer, said?: string) => () => { net.ask(type, { code: p.code }).then(() => { feedback.play('tap'); if (said) toast(t(said, { name: p.name })); return loadSocial(); }).catch(fail); };

function myQr(): void {
  const box = h('div', 'qrbox'), draw = () => box.replaceChildren(qrCode(linkFor({ kind: 'invite', token: net.me!.invite }))); draw();
  const m = modal('small qrm', h('div', 'sheet', button('x', () => m.close(), svg(ICON.close)), h('h2', '', t('friends.qr')), box, h('b', 'bigcode', pretty(net.me!.code)), h('p', '', t('friends.qrHint')), isLocal() ? h('p', 'small lan', t('friends.lanHint')) : null, button('btn mini plain', () => sure(t('friends.newLinkAsk'), t('friends.newLink'), () => { net.ask<typeof net.me>('newInvite').then((me) => { net.me = me; draw(); }).catch(fail); }), t('friends.newLink')))); m.root.addEventListener('click', (e) => { if (e.target === m.root) m.close(); });
}

export function showProfile(refresh: () => void): void {
  const me = net.me; if (!me) return; const name = h('input'); name.value = me.name; name.maxLength = 16; name.setAttribute('aria-label', t('profile.name'));
  const badge = h('span', '', face(me));
  const rename = () => { net.ask<typeof net.me>('rename', { name: name.value }).then((r) => { net.me = r; name.value = r!.name; badge.replaceChildren(face(r!)); name.blur(); feedback.play('ready'); refresh(); }).catch(fail); };
  const log = h('div', 'hist'); net.ask<HistoryRow[]>('history').then((rows) => log.replaceChildren(...(rows.length ? rows.slice(0, 10).map((r) => h('div', `hrow ${r.outcome}`, h('b', '', t(`profile.outcome.${r.outcome}`)), h('span', '', r.name), h('i', '', `${Math.round(r.share * 100)}%`), h('em', r.delta < 0 ? 'down' : 'up', r.kind === 'global' ? `${r.delta > 0 ? '+' : ''}${r.delta}` : ''))) : [h('p', 'none', t('profile.noHistory'))]))).catch(() => {});
  const keyBox = h('div', 'keybox', button('btn mini plain', () => { net.ask<{ key: string }>('newKey').then((r) => keyBox.replaceChildren(h('p', 'linkbox', r.key), button('btn mini plain', () => void copy(r.key), t('friends.copy')))).catch(fail); }, t('profile.makeKey')), button('btn mini plain', () => { const k = h('input'); k.placeholder = t('profile.useKeyHint'); k.autocomplete = 'off'; k.setAttribute('aria-label', t('profile.useKeyHint')); keyBox.replaceChildren(k, button('btn mini go', () => { net.useKey(k.value).then(() => { m.close(); toast(t('friends.state.online')); }).catch(fail); }, t('profile.use'))); k.focus(); }, t('profile.useKey')));
  const m = modal('sheetup', h('div', 'sheet', button('x', () => m.close(), svg(ICON.close)), h('h2', '', t('profile.title')), h('div', 'field', badge, name, button('btn mini go', rename, t('profile.save'))), h('p', '', h('b', '', t('modes.rating', { n: me.rating })), ` · ${t('profile.recordLine', { w: me.wins, l: me.losses, d: me.draws })}`), h('h3', '', t('profile.history')), log, ...(me.google ? [h('h3', '', t('google.title')), h('p', 'small', t('google.on')), button('btn mini plain', () => sure(t('google.outAsk'), t('google.out'), () => { net.signOut().then(() => m.close()).catch(fail); }), t('google.out'))] : canSignIn() ? [h('h3', '', t('google.title')), h('p', 'small', t('google.why')), googleButton()] : []), ...(net.phone ? [h('p', 'small', t('profile.phone'))] : [h('h3', '', t('profile.key')), h('p', 'small', t('profile.keyText')), keyBox]))); m.root.addEventListener('click', (e) => { if (e.target === m.root) m.close(); });
}

let typed = '';
export function friendsTab(refresh: () => void): HTMLElement {
  const me = net.me; if (net.state !== 'on' || !me) return h('div', 'page friends', h('h1', '', kit('splat-blue', 'h1splat'), t('friends.title')), h('div', 'offcard', svg(ICON.friends), h('h2', '', t(net.possible && net.state === 'connecting' ? 'modes.connecting' : 'friends.offlineTitle')), h('p', '', t('friends.offlineText')), net.possible ? button('btn go', () => net.wake(), t('friends.retry')) : null));
  const code = h('input'); code.placeholder = t('friends.addHint'); code.value = typed; code.maxLength = 12; code.autocapitalize = 'characters'; code.autocomplete = 'off'; code.spellcheck = false; code.setAttribute('aria-label', t('friends.addHint')); code.addEventListener('input', () => (typed = code.value));
  const send = () => { net.ask<{ state: string; player: PublicPlayer }>('ask', { code: code.value }).then((r) => { typed = code.value = ''; feedback.play('ready'); toast(t(r.state === 'friends' ? 'friends.now' : 'friends.sent', { name: r.player.name })); return loadSocial(); }).catch(fail); }; code.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
  const section = (title: string, n: number, ...rows: HTMLElement[]) => h('section', 'psec', h('h2', '', title, n ? h('small', '', String(n)) : null), ...rows), order = { online: 0, battle: 1, offline: 2 };
  const list = social.friends.slice().sort((a, b) => order[a.presence] - order[b.presence]);
  return h('div', 'page friends', h('h1', '', kit('splat-blue', 'h1splat'), t('friends.title')),
    canSignIn() && !me.google ? h('div', 'gcard', h('p', '', t('google.why')), googleButton()) : null,
    h('div', 'mecard', button('mewho', () => showProfile(refresh), face(me), h('div', 'pwho', h('b', '', me.name), h('small', '', t('modes.rating', { n: me.rating }))), svg(ICON.gear)), h('div', 'codeline', h('div', '', h('small', '', t('friends.yourCode')), h('b', 'bigcode', pretty(me.code))), button('btn mini go', () => void copy(pretty(me.code)), t('friends.copy'))),
      h('div', 'btns2', button('btn mini plain', myQr, svg(ICON.qr), t('friends.qr')), button('btn mini plain', () => scanCode(useLink), svg(ICON.scan), t('friends.scan'))), whatsappButton(t('friends.whatsapp'), inviteText()), isLocal() ? h('p', 'small lan', t('friends.lanHint')) : null),
    social.incoming.length ? section(t('friends.incoming'), social.incoming.length, ...social.incoming.map((p) => h('div', 'req', playerLine(p), h('div', 'btns2', button('btn mini plain', act('decline', p), t('friends.decline')), button('btn mini go', act('accept', p, 'friends.now'), t('friends.accept')))))) : null,
    h('section', 'psec', h('h2', '', t('friends.add')), h('div', 'field', code, button('btn mini go', send, t('friends.send')))),
    section(t('friends.list'), list.length, ...(list.length ? list.map((f) => friendRow(f, button('more', () => sure(t('friends.removeAsk', { name: f.name }), t('friends.remove'), act('unfriend', f)), svg(ICON.close)))) : [h('p', 'none', t('friends.none'))])),
    social.outgoing.length ? section(t('friends.outgoing'), social.outgoing.length, ...social.outgoing.map((p) => playerLine(p, button('btn mini plain', act('withdraw', p), t('friends.withdraw'))))) : null);
}
