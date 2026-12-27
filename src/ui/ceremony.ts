import type { CardId } from '../data';
import { ARENAS, type Arena } from '../data/arenas';
import { t } from '../text';
import { diorama, nameOf, numberOf, tinted } from './diorama';
import { button, cardEl, feedback, h, kit, modal } from './dom';
import { save } from './save';

/** A new arena opens: the old one breaks away, the new one comes down from above, and its cards follow. */
export function ceremony(a: Arena, cards: CardId[], done: () => void): void {
  const calm = save.reducedMotion, old = ARENAS[Math.max(0, ARENAS.indexOf(a) - 1)], fresh = [...a.fresh, ...cards.filter((c) => !a.fresh.includes(c))].slice(0, 8);
  const word = h('h1', 'cname1', ...[...nameOf(a)].map((c, i) => { const e = h('span', c === ' ' ? 'gap' : '', c); e.style.setProperty('--i', String(i)); return e; })); word.setAttribute('aria-label', nameOf(a));
  const stage = h('div', 'cstage', h('i', 'cbeam'), h('i', 'cbeam two'), tinted(h('div', 'cold', diorama(old, true)), old), h('div', 'cnew', diorama(a, true)), h('i', 'cring'), h('i', 'cring two'), h('div', 'cdust', ...Array.from({ length: 26 }, (_, i) => { const e = h('i'), q = (i / 26) * 6.283; e.style.cssText = `--x:${Math.round(Math.cos(q) * (120 + (i * 37) % 110))}px;--y:${Math.round(Math.sin(q) * (46 + (i * 23) % 60) - 24)}px;--s:${5 + (i * 7) % 9}px;--p:var(--${['c1', 'c2', 'c1l'][i % 3]})`; return e; })));
  const go = button('btn go cgo', () => { timers.forEach(clearTimeout); m.close(); done(); }, t('arena.goThere'));
  const m = modal(`rise${calm ? ' still' : ''}`, stage, h('p', 'cnews', t('arena.opened')), word, h('div', 'aplate', h('b', '', numberOf(a)), h('span', '', kit('cup'), String(a.trophies)), h('i', 'aswatch', h('i'), h('i'))),
    h('div', 'ccards', ...fresh.map((c, i) => { const e = h('div', 'cc', cardEl(c, { plain: true })); e.style.setProperty('--i', String(i)); return e; })), h('p', 'csay', t('arena.openedText', { n: cards.length })), go);
  tinted(m.root, a); feedback.scene('off');
  const timers: number[] = [], later = (s: number, f: () => void) => timers.push(window.setTimeout(() => { if (m.root.isConnected) f(); }, calm ? 0 : s * 1000));
  later(0.15, () => { feedback.play('charge'); feedback.buzz(30); }); later(0.75, () => feedback.play('swish'));
  later(1.35, () => { m.root.classList.add('landed'); feedback.play('boom', { size: 1 }); feedback.play('crown', { size: 1.2 }); feedback.buzz([60, 40, 120]); });
  later(1.8, () => feedback.play('revealEpic')); fresh.forEach((_, i) => later(2.35 + i * 0.13, () => feedback.play('reveal'))); later(3.3, () => feedback.scene('menu'));
  m.root.addEventListener('pointerdown', (e) => { if (!(e.target as HTMLElement).closest('button')) m.root.classList.add('still', 'landed'); });
}
