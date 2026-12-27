import type { CardId } from '../data';
import { ARENAS, arenaAfter, arenaNumber, type Arena } from '../data/arenas';
import { t } from '../text';
import { bestArena, homeArena, trophies } from './arenas';
import { showDetails } from './details';
import { diorama, nameOf, numberOf, progress, tinted } from './diorama';
import { button, cardEl, feedback, h, ICON, kit, modal, svg } from './dom';
import { owns, save } from './save';

/** The trophy road: every arena from the first at the bottom to the last at the top, with what it takes and what it brings. */
export function arenaRoad(o: { practice(a: Arena): void; close(): void }): void {
  const n = trophies(), here = homeArena(), best = bestArena(), next = arenaAfter(here), shut = () => { m.close(); o.close(); };
  const card = (c: CardId, open: boolean) => { const e = cardEl(c), has = owns(c); if (!has) e.classList.add('locked'); if (has) e.append(h('i', 'rhas')); e.addEventListener('click', () => { feedback.unlock(); feedback.play('tap'); showDetails(c, () => {}); }); e.dataset.open = String(open); return e; };
  const stop = (a: Arena): HTMLElement => {
    const open = save.arenas.includes(a.id), now = a === here, i = arenaNumber(a), tag = now ? h('span', 'atag now', t('arena.here')) : a === best ? h('span', 'atag best', t('arena.best')) : null;
    const top = h('div', 'astage', h('i', 'aray'), diorama(a, now), open ? null : h('span', 'alock', svg(ICON.lock)), tag);
    const el = h('section', `astop${open ? '' : ' shut'}${now ? ' here' : ''}`, top,
      h('h2', 'aname', nameOf(a)), h('div', 'aplate', h('b', '', numberOf(a)), h('span', '', kit('cup'), String(a.trophies)), h('i', 'aswatch', h('i'), h('i'))), h('p', 'atext', t(`arena.${a.id}.text`)),
      now && next ? h('div', 'anext', progress(n, a), h('small', '', t('arena.next', { n: next.trophies - n, name: nameOf(next) }))) : now ? h('div', 'anext', h('small', '', t('arena.top'))) : open ? null : h('div', 'anext', h('small', 'need', svg(ICON.lock), t('arena.needs', { n: a.trophies }))),
      open ? button('btn mini plain aprac', () => { m.close(); o.practice(a); }, kit('i-swords'), h('span', '', h('b', '', t('arena.practice')), h('small', '', t('arena.practiceNote')))) : null,
      h('h3', 'abring', h('span', '', t('arena.unlocks'))), h('div', 'grid acards', ...a.fresh.map((c) => card(c, open))),
      h('h3', 'abring more', h('span', '', t('arena.also'))), h('div', 'grid acards', ...a.cards.map((c) => card(c, open))));
    el.dataset.arena = a.id; el.style.setProperty('--n', String(i)); return tinted(el, a);
  };
  const stops = [...ARENAS].reverse().map(stop), scroll = h('div', 'ascroll', ...stops.flatMap((e, i) => (i ? [h('div', `alink${ARENAS[ARENAS.length - 1 - i] === here ? ' to' : ''}`, h('i'), h('i'), h('i')), e] : [e])));
  const mine = stops[ARENAS.length - 1 - ARENAS.indexOf(here)], to = (smooth: boolean) => scroll.scrollTo({ top: mine.offsetTop - 18, behavior: smooth && !save.reducedMotion ? 'smooth' : 'auto' });
  const jump = button('ajump', () => to(true), h('i')); jump.setAttribute('aria-label', t('arena.toHere')); jump.hidden = true;
  const chip = (cls: string, a: Arena, label: string) => tinted(h('div', `achip ${cls}`, h('small', '', label), h('b', '', nameOf(a))), a);
  const m = modal('road', h('header', 'ahead', h('h1', '', t('arena.title')), h('div', 'atro', kit('cup'), h('b', '', String(n))), h('div', 'achips', chip('now', here, t('arena.now')), chip('best', best, t('arena.best')))), h('div', 'awrap', scroll, jump), h('footer', 'afoot', h('small', '', t('arena.keep')), button('btn go x-ok', shut, t('arena.ok'))));
  m.root.classList.add('modal'); m.root.append(button('x ghost', shut)); // the phone's back button looks for this one
  scroll.addEventListener('scroll', () => { const y = mine.offsetTop - scroll.scrollTop, off = y > scroll.clientHeight * 0.75 ? 1 : y < -mine.offsetHeight * 0.75 ? -1 : 0; jump.hidden = !off; jump.classList.toggle('up', off < 0); }, { passive: true });
  to(false); requestAnimationFrame(() => to(false)); feedback.play('start');
}
