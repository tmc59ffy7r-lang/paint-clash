import world from '../assets/world.webp';
import { h } from './dom';

/**
 * The world behind the home screen: one painted map, always as wide as the screen so both castles stay in view. Everything that
 * moves on it (clouds, birds, smoke, glints on the water, spray under the falls) sits in the same box and is placed in percent of the
 * picture. Only position and transparency ever change, so the phone does not have to paint anything again.
 */
const at = (cls: string, x: number, y: number, delay = 0): HTMLElement => { const e = h('i', cls); e.style.cssText = `left:${x}%;top:${y}%;--d:${-delay}s`; return e; };
/** Points along the river, from the mountains to the lake. */
const RIVER: [number, number][] = [[50.5, 15.5], [55, 20], [47, 28], [49, 33.5], [55, 43], [52, 48], [57, 54], [62, 60], [59, 66], [55, 72], [50, 91], [60, 94], [66, 92]];

export function worldMap(): HTMLElement {
  const img = h('img', 'wpic'), box = h('div', 'wbox', img); img.src = world; img.alt = ''; img.decoding = 'async'; const show = () => img.classList.add('in'); if (img.complete) show(); else img.addEventListener('load', show, { once: true });
  RIVER.forEach(([x, y], i) => box.append(at('wglint', x, y, i * 0.83)));
  for (const [x, y, d] of [[27, 45.2, 0], [22.500, 53.5, 2.4], [92, 47.500, 4.1]]) box.append(at('wsmoke', x, y, d), at('wsmoke', x, y, d + 3));
  box.append(at('wfall', 52, 84), at('wspray', 52, 89), at('wspray b', 53, 89.5, 1.6));
  for (const [x, y, d] of [[0, 25, 0], [0, 57, 11]]) box.append(h('span', 'wbirds', at('', 0, 0), at('', 14, 7, 0.3), at('', -13, 9, 0.5))), ((box.lastElementChild as HTMLElement).style.cssText = `left:${x}%;top:${y}%;--d:${-d}s`);
  const root = h('div', 'world', box, h('div', 'wcloud a'), h('div', 'wcloud b'), h('div', 'wshade')); root.setAttribute('aria-hidden', 'true'); return root;
}
