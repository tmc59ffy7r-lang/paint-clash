import { canSignIn, googleButton } from './google';
import { net } from '../net/client';
import type { PublicPlayer } from '../net/protocol';
import { t } from '../text';
import { button, feedback, h, ICON, kit, modal, svg, toast } from './dom';
import { fail, friendRow, loadSocial, playerLine, pretty, social, useLink } from './online';
import { sure } from './profileTab';
import { copy, inviteText, isLocal, linkFor, qrCode, readLink, scanCode, whatsappButton } from './share';

const act = (type: string, p: PublicPlayer, said?: string) => () => { net.ask(type, { code: p.code }).then(() => { feedback.play('tap'); if (said) toast(t(said, { name: p.name })); return loadSocial(); }).catch(fail); };
const myLink = () => linkFor({ kind: 'invite', token: net.me!.invite });

/** The code in full size, for a friend to scan. */
export function myQr(): void {
  const box = h('div', 'qrbox'), draw = () => box.replaceChildren(qrCode(myLink())); draw();
  const m = modal('small qrm', h('div', 'sheet', button('x', () => m.close(), svg(ICON.close)), h('h2', '', t('friends.qr')), box, h('b', 'bigcode', pretty(net.me!.code)), h('p', '', t('friends.qrHint')), isLocal() ? h('p', 'small lan', t('friends.lanHint')) : null, button('btn mini plain', () => sure(t('friends.newLinkAsk'), t('friends.newLink'), () => { net.ask<typeof net.me>('newInvite').then((me) => { net.me = me; draw(); }).catch(fail); }), t('friends.newLink')))); m.root.addEventListener('click', (e) => { if (e.target === m.root) m.close(); });
}

let typed = '';
export function friendsTab(): HTMLElement {
  // Codes, links and the list live on this phone, so they are here with or without a connection.
  const me = net.me, on = net.state === 'on'; if (!me || !net.possible || (!net.phone && !on)) return h('div', 'page friends', h('h1', '', kit('splat-blue', 'h1splat'), t('friends.title')), h('div', 'offcard', svg(ICON.friends), h('h2', '', t(net.possible && net.state === 'connecting' ? 'modes.connecting' : 'friends.offlineTitle')), h('p', '', t('friends.offlineText')), net.possible ? button('btn go', () => net.wake(), t('friends.retry')) : null));
  const code = h('input'); code.placeholder = t('friends.addHint'); code.value = typed; code.maxLength = 300; code.autocapitalize = 'off'; code.autocomplete = 'off'; code.spellcheck = false; code.setAttribute('aria-label', t('friends.addHint')); code.addEventListener('input', () => (typed = code.value));
  const send = () => {
    const l = readLink(code.value); if (l) { typed = code.value = ''; code.blur(); useLink(l); return; }
    net.ask<{ state: string; player: PublicPlayer }>('ask', { code: code.value }).then((r) => { typed = code.value = ''; feedback.play('ready'); toast(t(r.state === 'friends' ? 'friends.now' : 'friends.sent', { name: r.player.name })); return loadSocial(); }).catch(fail);
  }; code.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
  const section = (title: string, n: number, ...rows: HTMLElement[]) => h('section', 'psec', h('h2', '', title, n ? h('small', '', String(n)) : null), ...rows), order = { online: 0, battle: 1, offline: 2 };
  const list = social.friends.slice().sort((a, b) => order[a.presence] - order[b.presence]), qr = button('qrtile', myQr, qrCode(myLink()), h('small', '', t('friends.qrTap'))); qr.setAttribute('aria-label', t('friends.qr'));
  const mine = section(t('friends.list'), list.length, ...(list.length ? list.map((f) => friendRow(f, button('more', () => sure(t('friends.removeAsk', { name: f.name }), t('friends.remove'), act('unfriend', f)), svg(ICON.close)))) : [h('p', 'none', t('friends.none'))]));
  return h('div', 'page friends', h('h1', '', kit('splat-blue', 'h1splat'), t('friends.title'), button(`link0 ${net.state}`, () => { if (!on) net.wake(); }, t(on ? 'friends.linkOn' : net.state === 'connecting' ? 'modes.connecting' : 'friends.linkOff'))),
    canSignIn() && !me.google ? h('div', 'gcard', h('p', '', t('google.why')), googleButton()) : null,
    social.incoming.length ? section(t('friends.incoming'), social.incoming.length, ...social.incoming.map((p) => h('div', 'req', playerLine(p), h('div', 'btns2', button('btn mini plain', act('decline', p), t('friends.decline')), button('btn mini go', act('accept', p, 'friends.now'), t('friends.accept')))))) : null,
    list.length ? mine : null,
    h('div', 'mecard addcard', h('h2', '', t('friends.add')),
      whatsappButton(t('friends.whatsapp'), inviteText()),
      h('div', 'addrow', qr, h('div', 'addcol', button('btn go scanbtn', () => scanCode(useLink), svg(ICON.scan), t('friends.scan')), h('div', 'codeline', h('div', '', h('small', '', t('friends.yourCode')), h('b', 'bigcode', pretty(me.code))), button('btn mini plain', () => void copy(myLink()), t('friends.copyLink'))))),
      h('div', 'field', code, button('btn mini go', send, t('friends.send'))), isLocal() ? h('p', 'small lan', t('friends.lanHint')) : null),
    list.length ? null : mine,
    social.outgoing.length ? section(t('friends.outgoing'), social.outgoing.length, ...social.outgoing.map((p) => playerLine(p, h('span', 'soon', p.sure ? t('friends.soon') : ''), button('btn mini plain', act('withdraw', p), t('friends.withdraw'))))) : null);
}
