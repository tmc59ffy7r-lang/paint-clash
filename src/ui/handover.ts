import { CARDS, type CardId } from '../data';
import { t } from '../text';
import { cardEl, feedback, h, newBadge } from './dom';
import { save } from './save';

/** A card the player never had gets a longer look. */
const SHOW = 720, SHOW_NEW = 1700, GAP = 130, FLY = 520, MOST = 5;

/** Cards that were just bought: shown for a moment, then they fly one after the other into the Cards tab. Everything is already saved; this only shows it and never blocks a tap. */
export function handOver(card: CardId, copies: number, fresh: boolean): void {
  const app = document.getElementById('app')!, tab = app.querySelector<HTMLElement>('.nav [data-go=cards]'), aim = tab?.querySelector('.kit'); if (!tab || !aim) return;
  const catchOne = (last: boolean) => {
    aim.animate({ scale: ['1', last ? '1.42' : '1.24', '1'] }, { duration: last ? 380 : 210, easing: 'cubic-bezier(.3,1.5,.5,1)' }); feedback.play(last ? 'ready' : 'pick'); feedback.buzz(last ? 28 : 10);
    if (last) { const a = app.getBoundingClientRect(), r = aim.getBoundingClientRect(), n = h('b', 'hocount', `+${copies}`); n.style.left = `${r.left - a.left + r.width / 2}px`; n.style.top = `${r.top - a.top}px`; app.append(n); setTimeout(() => n.remove(), 1100); }
  };
  if (save.reducedMotion) { catchOne(true); return; }
  document.querySelector('.handover')?.remove();
  const n = Math.min(MOST, copies), pack = Array.from({ length: n }, (_, i) => { const e = cardEl(card, { plain: i > 0 }); e.style.zIndex = String(n - i); return e; });
  const tag = h('div', 'hotag', t('shop.copies', { n: copies })), rays = h('i', 'horays'), stage = h('div', 'hostage', rays, ...pack, tag, fresh ? newBadge() : null), root = h('div', `handover r-${CARDS[card].rarity}`, stage); app.append(root);
  // The copies wait behind the first card like a fanned hand.
  const rest = (i: number) => { const k = i - (n - 1) / 2; return n > 1 ? `translate(${k * 15}px, ${Math.abs(k) * 5}px) rotate(${k * 6}deg)` : 'none'; };
  pack.forEach((e, i) => e.animate({ transform: ['translateY(46px) scale(.3)', `${rest(i)} scale(1.1)`, rest(i)], opacity: [0, 1, 1], offset: [0, 0.6, 1] }, { duration: 380, delay: i * 25, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'both' }));
  feedback.play(CARDS[card].rarity === 'epic' || CARDS[card].rarity === 'legendary' ? 'revealRare' : 'reveal');
  setTimeout(() => {
    if (!root.isConnected) return; root.classList.add('off');
    // Laid out once, here; the flight itself only moves finished pictures.
    const s = stage.getBoundingClientRect(), r = aim.getBoundingClientRect(), dx = r.left + r.width / 2 - (s.left + s.width / 2), dy = r.top + r.height / 2 - (s.top + s.height / 2), small = r.width / s.width * 0.62;
    pack.slice().reverse().forEach((e, k) => {
      const i = n - 1 - k, last = k === n - 1;
      const fly = e.animate([{ transform: rest(i), opacity: 1, easing: 'cubic-bezier(.4,0,.75,.6)' }, { transform: `translate(${dx * 0.28 + 34}px, ${dy * 0.36}px) rotate(${10 + k * 4}deg) scale(.72)`, opacity: 1, offset: 0.45, easing: 'cubic-bezier(.35,.4,.6,1)' }, { transform: `translate(${dx}px, ${dy}px) rotate(-8deg) scale(${small})`, opacity: 1, offset: 0.97 }, { transform: `translate(${dx}px, ${dy}px) scale(${small * 0.6})`, opacity: 0 }], { duration: FLY, delay: k * GAP, fill: 'forwards' });
      fly.onfinish = () => { catchOne(last); if (last) root.remove(); };
    });
    setTimeout(() => root.remove(), n * GAP + FLY + 900); // whatever happens, nothing stays behind
  }, fresh ? SHOW_NEW : SHOW);
}
