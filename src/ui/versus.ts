import { CARDS, type CardId } from '../data';
import { restAnim } from '../render3/anim';
import { t } from '../text';
import { cardEl, drawPortrait, feedback, frames, h, ICON, kit, liveCanvas, palettes, svg } from './dom';
import { save } from './save';

export interface Fighter { name: string; sub: string; bot?: boolean }
interface Options {
  kind: 'bot' | 'global' | 'friend'; you: Fighter; foe: Fighter; deck: CardId[];
  /** From the first frame until the doors open. An online battle gives the time the server chose. */ sec: number;
  /** The doors stay shut until this is done. */ ready?: Promise<unknown>;
  /** Asked now and then: is there still a battle behind the doors? */ over?: () => boolean;
}
/** The strongest looking character of the deck walks in first. */
const champion = (deck: CardId[]): CardId => deck.filter((c) => CARDS[c].kind === 'unit' && CARDS[c].count === 1).sort((a, b) => CARDS[b].cost - CARDS[a].cost)[0] ?? 'bristle';

/**
 * The doors in front of a battle. Two halves in the colors of the players crash together along a glowing seam, both champions
 * step into the light with their names, the emblem slams down, a countdown runs, and the doors fly open onto an arena that is
 * already loaded. Only your own cards are shown: finding out the opponent's is part of the battle.
 */
export function versus(o: Options): Promise<void> {
  const calm = save.reducedMotion, [me, foe] = palettes(), size = Math.round(Math.min(innerWidth * 0.94, innerHeight * 0.45, 460));
  const hero = (side: 0 | 1) => { const card = side ? 'needle' : champion(o.deck); return liveCanvas(size, size, (g, w, ht, time) => { const a = restAnim(), q = time - 0.3; a.t = time; a.spawn = Math.max(0, Math.min(1, q / 0.6)); const c = (q - 1) % 2.6; if (q > 1 && !calm) { if (c < 0.5) a.wind = c / 0.5; else if (c < 1.2) a.rel = (c - 0.5) / 0.7; } if (q > 0) drawPortrait(g, card, w, ht, a, side ? foe : me, side === 1, 0.86); }); };
  const plate = (side: 0 | 1, f: Fighter) => h('div', `vplate s${side}`, h('b', '', f.name), h('small', '', svg(f.bot ? ICON.bot : ICON.trophy), f.sub));
  const wall = (side: 0 | 1, f: Fighter) => h('div', `vwall s${side}`, h('i', 'vtiles'), h('i', 'vspot'), h('i', 'vspeed'), h('div', 'vhero', hero(side)), h('i', 'vshade'), plate(side, f));
  const cv = h('canvas', 'vcv'), badge = h('div', 'vbadge', h('i', 'vring'), kit('crest-vs', 'bigvs')), count = h('div', 'vscount'), kind = h('div', 'vkind', h('span', '', t(`versus.kind.${o.kind}`)));
  const deck = h('div', 'vdeck', ...o.deck.map((c, i) => { const e = h('div', 'vcard', cardEl(c)); e.style.setProperty('--i', String(i)); return e; }));
  const root = h('div', `modal versusx${calm ? ' calmx' : ''}`, wall(1, o.foe), wall(0, o.you), cv, kind, deck, badge, count); document.getElementById('app')!.append(root); requestAnimationFrame(() => root.classList.add('on'));
  root.style.setProperty('--hs', size + 'px');
  feedback.scene('versus'); feedback.play('whistle');

  // ---- sparks along the seam, dust in the light
  interface Bit { x: number; y: number; vx: number; vy: number; r: number; c: string; life: number; g: number } const bits: Bit[] = []; let time = 0, shake = 0, wave = -1, W = 0, H = 0, zap = 0, opened = false;
  const seam = (x: number) => H * 0.5 + (0.5 - x / W) * H * 0.13, spark = (n: number, v: number) => { for (let i = 0; i < (calm ? 0 : n); i++) { const x = Math.random() * W, a = Math.random() * 6.3, q = v * (0.2 + Math.random() * 0.8); bits.push({ x: W / 2 + (x - W / 2) * 0.35, y: seam(x), vx: Math.cos(a) * q * 1.3, vy: Math.sin(a) * q, r: 2 + Math.random() * 5, c: ['#fff', '#ffe27a', me.light, foe.light][i % 4], life: 0.5 + Math.random() * 0.8, g: 500 }); } };
  frames((dt) => {
    if (!cv.isConnected) return false; const D = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; if (cv.width !== Math.round(W * D) || cv.height !== Math.round(H * D)) { cv.width = Math.round(W * D); cv.height = Math.round(H * D); }
    const g = cv.getContext('2d')!; time += dt; shake *= Math.exp(-dt * 8); g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); root.style.setProperty('--sx', `${(Math.random() - 0.5) * shake}px`); root.style.setProperty('--sy', `${(Math.random() - 0.5) * shake}px`);
    if (!calm && bits.length < 90 && Math.random() < dt * 26) { const side = Math.random() < 0.5; bits.push({ x: Math.random() * W, y: side ? H + 5 : H * 0.5, vx: (Math.random() - 0.5) * 20, vy: -40 - Math.random() * 60, r: 1 + Math.random() * 2.4, c: Math.random() < 0.5 ? '#fff' : side ? me.light : foe.light, life: 2.4, g: 0 }); }
    // The seam: a dark joint, a golden edge, and light running along it.
    if (time > 0.3 && !opened) {
      const line = (w: number, c: string) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(-20, seam(-20)); g.lineTo(W + 20, seam(W + 20)); g.stroke(); }, k = Math.min(1, (time - 0.3) * 5), run = ((time * 0.55) % 1.6) - 0.3;
      g.globalAlpha = k * 0.5; line(26, 'rgba(255,190,80,.35)'); g.globalAlpha = k; line(13, '#1a0a2b'); line(7, '#ffb52e'); g.save(); g.translate(0, -1.6); line(2, '#fff3b8'); g.restore();
      const q = g.createLinearGradient((run - 0.16) * W, 0, (run + 0.16) * W, 0); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(0.5, '#fff'); q.addColorStop(1, 'rgba(255,255,255,0)'); if (!calm) { g.strokeStyle = q; g.lineWidth = 6; g.beginPath(); g.moveTo(0, seam(0)); g.lineTo(W, seam(W)); g.stroke(); } g.globalAlpha = 1;
    }
    if (wave >= 0 && wave < 1) { wave += dt * 1.9; g.globalAlpha = Math.max(0, 1 - wave); g.strokeStyle = '#fff'; g.lineWidth = 16 * (1 - wave) + 1; g.beginPath(); g.arc(W / 2, H / 2, W * 0.9 * Math.sqrt(Math.min(1, wave)), 0, 7); g.stroke(); g.globalAlpha = 1; }
    // Lightning crawls along the line where the two sides press on each other.
    if (zap > 0) { zap -= dt * 1.4; if (!calm) for (const [w, c, a] of [[9, '#ffe9a0', 0.35], [3, '#fff', 1]] as const) { g.globalAlpha = a * Math.min(1, zap * 1.5 + 0.2); g.strokeStyle = c; g.lineWidth = w; g.lineJoin = 'round'; g.beginPath(); for (let x = -10; x <= W + 10; x += 22) g.lineTo(x, seam(x) + (Math.random() - 0.5) * 24 * zap); g.stroke(); } g.globalAlpha = 1; }
    let n = 0; for (const b of bits) { b.life -= dt; if (b.life <= 0) continue; bits[n++] = b; b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; g.globalAlpha = Math.min(1, b.life * 2); g.fillStyle = b.c; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fill(); } bits.length = n; g.globalAlpha = 1; return true;
  });

  // ---- the order of events. Everything is counted back from the end, so an online battle opens exactly on time.
  const step = Math.min(0.62, o.sec / 6), from = o.sec - step * 3, slam = Math.min(0.85, o.sec * 0.22), cards = Math.min(1.25, o.sec * 0.3), seen = new Set<string>(); let at = 0, ready = !o.ready, last = performance.now(); void o.ready?.then(() => (ready = true), () => (ready = true));
  return new Promise((done) => {
    const once = (k: string, when: number, fn: () => void) => { if (at >= when && !seen.has(k)) { seen.add(k); fn(); } };
    const openUp = () => { if (opened) return; opened = true; clearInterval(tick); count.textContent = t('versus.fight'); count.className = 'vscount go'; feedback.play('clash'); feedback.buzz([30, 30, 70]); shake = calm ? 0 : 16; zap = 1; spark(40, 620); root.classList.add('open'); root.style.pointerEvents = 'none'; done(); setTimeout(() => root.remove(), calm ? 260 : 620); };
    const tick = window.setInterval(() => {
      const now = performance.now(), dt = (now - last) / 1000; last = now; if (!root.isConnected) { clearInterval(tick); done(); return; }
      if (o.kind === 'bot') { if (document.hidden) return; at += Math.min(0.25, dt); } else at += dt;
      once('meet', 0.3, () => { feedback.play('thud'); shake = calm ? 0 : 8; });
      once('slam', slam, () => { root.classList.add('met'); feedback.play('clash'); feedback.buzz([30, 40, 60]); shake = calm ? 0 : 18; wave = 0; zap = 1; spark(46, 560); });
      for (let i = 0; i < 8; i++) once(`c${i}`, cards + i * 0.055, () => { root.classList.add('deal'); feedback.play('deal', { size: 0.85 + i * 0.05 }); });
      once('riser', Math.max(cards + 0.5, from - 0.25), () => feedback.play('riser', { size: Math.max(0.6, (step * 3) / 1.4) }));
      for (const n of [3, 2, 1]) once(`n${n}`, from + (3 - n) * step, () => { root.classList.add('counting'); count.textContent = String(n); feedback.play('tick'); feedback.buzz(12); if (!calm) count.animate([{ transform: 'translate(-50%,-50%) scale(2.6)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(.9)', opacity: 1, offset: 0.45 }, { transform: 'translate(-50%,-50%)' }], step * 700); zap = 0.6; shake = calm ? 0 : 5; });
      if ((at >= o.sec && ready) || o.over?.()) openUp();
    }, 30);
    // In no hurry online, but a practice battle may be started with a tap.
    root.addEventListener('pointerdown', () => { feedback.unlock(); if (o.kind === 'bot' && at > slam + 0.35 && at < from) at = from; });
  });
}
