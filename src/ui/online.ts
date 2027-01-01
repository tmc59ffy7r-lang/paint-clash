import { CONFIG } from '../data';
import { net, NetError } from '../net/client';
import { OnlineGame } from '../net/game';
import type { Friend, MatchStart, PublicPlayer, Relation, Trouble, Social } from '../net/protocol';
import { restAnim } from '../render3/anim';
import { t } from '../text';
import ONLINE from '../data/online.json';
import { type Back } from './google';
import { button, drawPortrait, feedback, h, ICON, kit, liveCanvas, modal, palettes, svg, toast } from './dom';
import { save } from './save';
import { versus } from './versus';
import { splitApp } from './install';
import { copy, isLocal, linkFor, linkRaw, type Link, whatsappButton } from './share';

export const errorText = (e: unknown): string => t(`online.err.${e instanceof NetError ? e.code : 'bad'}`);
export const fail = (e: unknown): void => { if (e instanceof NetError && e.code === 'version') { feedback.play('deny'); versions(); return; } if (!(e instanceof NetError)) console.error(e); feedback.play('deny'); toast(errorText(e)); };
/** Small round badge with the first letter of a name. */
export const face = (p: { name: string; code: string }): HTMLElement => { const f = h('span', 'face0', [...p.name][0]?.toUpperCase() ?? '?'); f.style.setProperty('--h', String([...p.code].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 360)); return f; };
export const pretty = (c: string) => `${c.slice(0, 4)}-${c.slice(4)}`;
export const playerLine = (p: PublicPlayer, ...more: (Node | null)[]): HTMLElement => h('div', 'pline', face(p), h('div', 'pwho', h('b', '', p.name), h('small', '', t('modes.rating', { n: p.rating }))), ...more);

/** Friends and requests, refreshed whenever the server says something changed. */
export const social: Social & { changed: Set<() => void> } = { friends: [], incoming: [], outgoing: [], changed: new Set() };
export async function loadSocial(): Promise<void> { try { Object.assign(social, await net.ask<Social>('social')); } catch (e) { if (!(e instanceof NetError)) throw e; } for (const f of social.changed) f(); }

interface Host { /** Opens the Friends screen. */ friends(): void; play(game: OnlineGame): void; /** Nobody was found: a battle against a bot, said openly. */ bot(): void; /** Freezes or resumes a practice battle behind a question. */ hold(on: boolean): void; refresh(): void }
let host: Host; const open: Record<string, { root: HTMLElement; close: () => void } | undefined> = {};
const put = (key: string, m: { root: HTMLElement; close: () => void }) => { open[key]?.close(); open[key] = m; return m; };
const shut = (key: string) => { open[key]?.close(); open[key] = undefined; };

// ---------------------------------------------------------------- finding an opponent
const hero = (side: 0 | 1, size: number) => { const card = side ? 'needle' : save.deck.find((c) => c === 'bristle' || c === 'bigBucket' || c === 'sponge') ?? 'bristle'; return liveCanvas(size, size, (g, w, ht, time) => { const a = restAnim(), c = time % 2.4, d = side ? 0.8 : 0.45; a.t = time; if (c < d) a.wind = c / d; else if (c < d + 0.65) a.rel = (c - d) / 0.65; drawPortrait(g, card, w, ht, a, palettes()[side], side === 1, 0.8); }); };
export function searchGlobal(): void {
  if (!net.possible) { fail(new NetError('net')); return; } feedback.play('pick'); net.wake();
  const sec = h('b', '', t('online.wait', { s: 0 })), count = h('p', 'count', ''), t0 = Date.now();
  const end = () => { clearInterval(tick); clearTimeout(giveUp); off(); back(); }, stop = () => { end(); shut('search'); net.ask('unqueue').catch(() => {}); };
  const m = put('search', modal('search', h('div', 'radar', h('i'), h('i'), h('i'), hero(0, 150)), h('h1', '', t('online.searching')), kit('gauge', 'sgauge'), sec, h('p', '', t('online.searchHint')), count, h('p', 'small', t('online.level')), button('btn plain', stop, kit('i-back2'), t('online.cancel'))));
  const show = (n: number) => { if (net.phone) { count.textContent = ''; return; } count.textContent = n > 1 ? t('online.others', { n }) : t('online.alone'); };
  const off = net.onPush((q) => { if (q.t === 'queue') show(q.online); }), tick = setInterval(() => { if (!m.root.isConnected) { end(); return; } sec.textContent = t('online.wait', { s: Math.floor((Date.now() - t0) / 1000) }); }, 500);
  const join = () => net.ask<{ online: number }>('queue', { deck: save.deck }).then((r) => show(r.online)); { if (net.state === 'on') join().catch((e) => { if (e instanceof NetError && e.code === 'net') return; end(); shut('search'); net.ask('unqueue').catch(() => {}); fail(e); if (e instanceof NetError && e.code !== 'version') host.bot(); }); else count.textContent = t('modes.connecting'); }
  const back = net.onState((s) => { if (!m.root.isConnected || open.search !== m) { end(); return; } if (s === 'on') join().catch(() => {}); else count.textContent = t('modes.connecting'); });
  // Leave the queue first. If somebody was found in that very moment, their battle has already closed this window.
  const giveUp = setTimeout(() => { void Promise.race([net.ask('unqueue').catch(() => {}), new Promise((r) => setTimeout(r, net.phone ? 4500 : 1500))]).then(() => { if (open.search !== m || !m.root.isConnected) return; end(); shut('search'); toast(t('online.noOne')); host.bot(); }); }, ONLINE.botAfterSec * 1000);
}

/** Opponent found: both players slide in while the server counts down, then the battle is already there. */
function begin(start: MatchStart, foeAway = false): void {
  for (const k of Object.keys(open)) shut(k); document.querySelectorAll('.modal.results, .modal.cinfo, .modal.small, .modal.scan').forEach((e) => e.remove());
  document.querySelector('.modal.versusx')?.remove(); const game = new OnlineGame(start, foeAway); host.play(game); if (start.startIn <= 300) return;
  versus({ kind: start.kind, you: { name: start.me.name, sub: t('modes.rating', { n: start.me.rating }) }, foe: { name: start.foe.name, sub: t('modes.rating', { n: start.foe.rating }) }, deck: save.deck, sec: start.startIn / 1000, over: () => !!game.end });
}

// ---------------------------------------------------------------- friends
let asking = '', caller = '';
export function challenge(f: PublicPlayer): void {
  if (open.challenge && caller === f.code) { shut('challenge'); host.hold(false); net.ask('answer', { code: f.code, yes: true, deck: save.deck }).catch(fail); return; } // they asked first
  asking = f.code;   net.ask('challenge', { code: f.code, deck: save.deck }).then(() => { feedback.play('pick'); put('asking', modal('small asking', h('div', 'sheet', h('h2', '', t('friends.waitingFor', { name: f.name })), playerLine(f), h('div', 'dots', h('i'), h('i'), h('i')), button('btn plain', () => { asking = ''; shut('asking'); net.ask('unchallenge').catch(() => {}); }, t('online.cancel'))))); }).catch((e) => { asking = ''; fail(e); });
}
/** After a friendly battle: the same friend again. Somebody who only came through a link is not in the list, so that ends on the Friends screen. */
export function rematch(f: PublicPlayer): void { if (social.friends.some((q) => q.code === f.code)) challenge(f); }
function challenged(from: PublicPlayer): void {
  // Both asked each other: that is a yes from both, and one of the two phones says it.
  if (asking === from.code && open.asking) { if ((net.me?.code ?? '') < from.code) net.ask('answer', { code: from.code, yes: true, deck: save.deck }).catch(fail); return; }
  caller = from.code; host.hold(true); feedback.play('fast'); feedback.buzz([40, 60, 40]); const done = () => { shut('challenge'); host.hold(false); };
  put('challenge', modal('small ask', h('div', 'sheet', h('h2', '', t('friends.challengeFrom', { name: from.name })), playerLine(from), h('p', 'small', t('online.level')), h('div', 'btns2', button('btn plain', () => { done(); net.ask('answer', { code: from.code, yes: false }).catch(() => {}); }, t('friends.decline')), button('btn go', () => { net.ask('answer', { code: from.code, yes: true, deck: save.deck }).catch((e) => { done(); fail(e); }); }, t('friends.fight'))))));
}
/** Friend battle: pick somebody who is online, or send a private link. */
export function friendBattle(): void {
  if (net.state !== 'on') { fail(new NetError('net')); return; } const list = h('div', 'plist'), room = h('div', 'roombox');
  const draw = () => { const on = social.friends.filter((f) => f.presence !== 'offline'); list.replaceChildren(...(on.length ? on.map((f) => friendRow(f)) : [h('p', 'none', t(social.friends.length ? 'friends.battleNone' : 'friends.battleNoFriends')), social.friends.length ? null : button('btn mini plain', () => { close(); host.friends(); }, t('friends.add'))].filter((e) => e !== null))); };
  const close = () => { social.changed.delete(draw); shut('friend'); net.ask('uninvite').catch(() => {}); }; draw(); social.changed.add(draw); void loadSocial();
  const make = button('btn go', () => { net.ask<{ token: string; minutes: number }>('invite', { deck: save.deck }).then((r) => { const url = linkFor({ kind: 'battle', token: r.token }); room.replaceChildren(h('p', 'linkbox', url), h('div', 'btns2', button('btn plain', () => void copy(url), t('friends.battleCopy')), whatsappButton(t('friends.battleSend'), t('friends.battleMessage', { game: CONFIG.gameName, link: url }))), h('p', 'small', t(net.phone ? 'friends.battleWaitPhone' : 'friends.battleWait')), isLocal() ? h('p', 'small lan', t('friends.lanHint')) : ''); room.dataset.url = url; }).catch(fail); }, t('friends.newBattleLink'));
  room.append(make);
  const m = put('friend', modal('sheetup', h('div', 'sheet', button('x', close, svg(ICON.close)), h('h2', '', t('friends.battleTitle')), h('h3', '', t('friends.battleOnline')), list, h('h3', '', t('friends.battleLink')), h('p', 'small', t('friends.battleLinkText', { n: 30 })), room))); m.root.addEventListener('click', (e) => { if (e.target === m.root) close(); });
}
/** The two phones have different versions of the game. Loading the page again brings the newest one. */
function versions(): void { put('versions', modal('small ask', h('div', 'sheet', h('h2', '', t('friends.versionTitle')), h('p', '', t('friends.versionText')), h('div', 'btns2', button('btn plain', () => shut('versions'), t('friends.later')), button('btn go', () => location.reload(), t('friends.update')))))); }
export function friendRow(f: Friend, more?: HTMLElement): HTMLElement {
  const go = f.presence === 'online' ? button('btn mini go', () => challenge(f), t('friends.challenge')) : f.trouble === 'version' ? button('btn mini gold', versions, t('friends.update')) : null, state = f.trouble ?? f.presence; return playerLine(f, h('span', `pres is-${f.presence}`, t(`friends.state.${state}`)), go, more ?? null);
}

// ---------------------------------------------------------------- invitation links
/** Without a server an invitation carries its sender's name, so it opens at once. One tap makes both friends, then the battle is one tap away. */
async function openInvite(l: Link): Promise<void> {
  const { player: p, relation } = await net.ask<{ player: PublicPlayer; relation: Relation }>('known', { invite: l.token, name: l.name }), n = { name: p.name }; if (relation === 'me') { shut('link'); toast(t('friends.isMe')); return; }
  const who = () => h('div', 'pline', face(p), h('div', 'pwho', h('b', '', p.name), h('small', '', pretty(p.code)))), box = (title: string, text: string, ...more: (Node | null)[]) => put('link', modal('small ask link', h('div', 'sheet', h('h2', '', title), who(), h('p', '', text), ...more)));
  const friends = () => { box(t('friends.now', n), t('friends.playNow', n), h('div', 'btns2', button('btn plain', () => shut('link'), t('friends.later')), button('btn go', () => { shut('link'); challenge(p); }, t('friends.challenge')))); };
  if (relation === 'friends') { friends(); return; }
  const yes = button('btn go', () => {
    yes.classList.add('off'); yes.replaceChildren(h('span', 'dots', h('i'), h('i'), h('i'))); const mine = open.link; feedback.play('tap');
    net.ask<{ state: 'friends' | 'later'; why?: Trouble }>('befriend', { invite: l.token, name: l.name }).then((r) => { void loadSocial(); if (open.link !== mine) return; feedback.play('ready'); if (r.state === 'friends') friends(); else if (r.why === 'version') { shut('link'); versions(); } else if (r.why) box(t('friends.blocked'), t('friends.blockedText', n), button('btn go', () => shut('link'), t('shop.done0'))); else box(t('friends.almost'), t('friends.almostText', n), button('btn go', () => shut('link'), t('shop.done0'))); }).catch((e) => { shut('link'); fail(e); });
  }, t('friends.addYes'));
  // On an iPhone the browser and the installed app keep separate accounts, and links always open in the browser.
  const app = splitApp() ? h('div', 'inapp', h('p', 'small', t('friends.inApp')), button('btn mini plain', () => void copy(linkRaw(l)), t('friends.inAppCopy'))) : null;
  box(t('friends.invited', n), t('friends.invitedText', n), h('div', 'btns2', button('btn plain', () => shut('link'), t('friends.later')), yes), app);
}
async function openLink(l: Link, tries = 0): Promise<void> {
  const box = (title: string, p: PublicPlayer | null, text: string, ...btns: (HTMLElement | null)[]) => put('link', modal('small ask link', h('div', 'sheet', h('h2', '', title), p && playerLine(p), h('p', '', text), h('div', 'btns2', ...btns)))), later = () => button('btn plain', () => shut('link'), t('friends.later'));
  try {
    if (l.kind === 'battle') {
      const r = await net.ask<{ player: PublicPlayer; relation: Relation; ready: boolean }>('peekInvite', { token: l.token }), n = { name: r.player.name }; if (r.relation === 'me') { toast(t('friends.isMe')); return; }
      box(t('friends.joinTitle', n), r.player, r.ready ? t('friends.joinText') : t('friends.joinWait', n), later(), button('btn go', () => { net.ask('join', { token: l.token, deck: save.deck }).catch(fail); }, t('friends.join'))); return;
    }
    if (net.phone) { await openInvite(l); return; }
    const r = await net.ask<{ player: PublicPlayer; relation: Relation }>('peek', { invite: l.token }), p = r.player, n = { name: p.name }, title = t('friends.invited', n);
    if (r.relation === 'me') { toast(t('friends.isMe')); return; }
    if (r.relation === 'friends' || r.relation === 'sent') { box(title, p, t(r.relation === 'sent' ? 'friends.isSent' : 'friends.isFriend', n), button('btn go', () => shut('link'), t('shop.done0'))); return; }
    const got = r.relation === 'received';
    box(title, p, t(got ? 'friends.acceptNow' : 'friends.invitedText', n), later(), button('btn go', () => { shut('link'); (got ? net.ask('accept', { code: p.code }) : net.ask('ask', { invite: l.token })).then(() => { feedback.play('ready'); toast(t(got ? 'friends.now' : 'friends.sent', n)); void loadSocial(); }).catch(fail); }, t(got ? 'friends.accept' : 'friends.ask')));
  } catch (e) {
    // Without a server the other phone has to be awake. Whoever sends a link is often still in WhatsApp, so keep trying for a while.
    if (!net.phone || !(e instanceof NetError) || (e.code !== 'offline' && e.code !== 'net')) { shut('link'); fail(e); return; } if (tries > 40) { shut('link'); fail(new NetError('offline')); return; }
    if (tries === 0) box(t('friends.wakeTitle'), null, t('friends.wakeText'), later()); const m = open.link; setTimeout(() => { if (m && open.link === m && m.root.isConnected) void openLink(l, tries + 1); }, 1500);
  }
}
let pending: Link | null = null;
export function useLink(l: Link): void { if (net.state === 'on' || (net.phone && net.possible && l.kind === 'invite')) void openLink(l); else { pending = l; net.wake(); } }

/** Back from Google's page: finish as soon as the server answers. */
let signing: Exclude<Back, string | null> | null = null;
export function finishSignIn(b: Back): void { if (!b) return; if (typeof b === 'string') { if (b === 'failed') toast(t('online.err.google')); return; } signing = b; if (net.state === 'on') void sign(); else net.wake(); }
async function sign(): Promise<void> { const s = signing; signing = null; if (!s) return; try { const r = await net.signIn(s.credential, s.nonce); feedback.play('ready'); toast(t(`google.${r}`)); host.refresh(); } catch (e) { fail(e); } }

export function startNet(h0: Host): void {
  host = h0;
  net.onPush((m) => {
    if (m.t === 'match') begin(m.start); else if (m.t === 'social') void loadSocial();
    else if (m.t === 'me') host.refresh(); else if (m.t === 'missed') toast(t('online.missed'));
    else if (m.t === 'notice') { feedback.play('ready'); toast(t(m.kind === 'request' ? 'friends.asks' : 'friends.now', { name: m.from.name })); }
    else if (m.t === 'challenge') challenged(m.from);
    else if (m.t === 'challengeOff') { if (open.asking && asking !== m.code) return; if (open.challenge) { shut('challenge'); host.hold(false); } if (open.asking) shut('asking'); const who = social.friends.find((f) => f.code === m.code); toast(t(`friends.challengeOff.${m.why}`, { name: who?.name ?? '' })); }
  });
  net.onState((s, w) => {
    if (s === 'on') { shut('replaced'); void loadSocial(); if (signing) void sign(); if (w?.match && !document.querySelector('.battle.net')) begin({ ...w.match }, w.foeAway); else if (pending) { const l = pending; pending = null; void openLink(l); } }
    if (s === 'off' && open.challenge) { shut('challenge'); host.hold(false); } if (s === 'off') shut('asking');
    if (s === 'replaced') put('replaced', modal('small ask', h('div', 'sheet', h('p', '', t('online.replaced')), button('btn go', () => net.takeOver(), t('online.resume')))));
    if (s !== 'connecting') host.refresh();
  });
  document.addEventListener('visibilitychange', () => net.hidden(document.hidden)); window.addEventListener('online', () => net.wake()); net.connect();
}
