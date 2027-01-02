import { t } from '../text';
import { chestPicture } from './chestArt';
import { button, coins, feedback, gems, h, ICON, kit, modal, portrait, svg, toast } from './dom';
import { untilTomorrow, type Task } from './save';
import { allDone, claimTask, FIRST_WINS, rewardOf, taskDone, todayNow, waiting, type Bonus } from './today';

const KEY = { play: 'play', tiles: 'tiles', battles: 'battles', wins: 'winsT', towers: 'towers', spells: 'spells', ground: 'ground' } as const;
export const taskText = (k: Task): string => t(`today.${KEY[k.kind]}`, { n: k.need, card: k.card ? t(`card.${k.card}.name`) : '' });
const worth = (b: Bonus): HTMLElement => h('span', 'worth', b.coins ? coins(`+${b.coins}`) : null, b.gems ? gems(`+${b.gems}`) : null);
/** One paint drop for each first win; the won ones are full. */
export const winDrops = (wins: number, fresh = -1): HTMLElement => h('span', 'wdrops', ...FIRST_WINS.map((_, i) => h('i', `wd${i < wins ? ' full' : ''}${i === fresh ? ' fresh' : ''}`)));

/** The small note on the home screen. Everything else about the day is behind it. */
export function todayNote(open: () => void): HTMLElement {
  const d = todayNow(), n = waiting(), done = d.tasks.filter(taskDone).length, all = allDone();
  const b = button(`todaynote${all ? ' all' : ''}`, open, kit('i-today'), h('span', 'tnt', h('b', '', t('today.title')), all ? h('small', '', '✓') : h('span', 'tnl', winDrops(d.wins), h('small', '', `${done}/${d.tasks.length}`))), n ? h('i', 'dotn', String(n)) : null);
  b.setAttribute('aria-label', t('today.open', { w: d.wins, n: FIRST_WINS.length, t: done, m: d.tasks.length })); return b;
}
export function todaySheet(changed: () => void): void {
  const box = h('div', 'sheet tsheet'), m = modal('small todaym', box); let any = false; const close = () => { m.close(); if (any) changed(); };
  const show = () => {
    const d = todayNow();
    const win = (b: Bonus, i: number) => h('div', `fw${i < d.wins ? ' got' : i === d.wins ? ' next' : ''}`, h('small', '', t(`today.win${i + 1}`)), b.chest ? chestPicture(b.chest, 62).el : kit('coin', 'fwc'), h('b', '', `+${b.coins}`), i < d.wins ? h('i', 'tick', svg(ICON.check)) : null);
    const task = (k: Task, i: number) => {
      const ok = taskDone(k), bar = h('i'); bar.style.width = `${(k.have / k.need) * 100}%`;
      return h('div', `task${k.got ? ' got' : ok ? ' ok' : ''}`, k.card ? portrait(k.card, 46, 46) : kit(k.kind === 'towers' || k.kind === 'battles' || k.kind === 'wins' ? 'n-battle' : k.kind === 'spells' ? 'i-blot-orange' : 'i-roller'),
        h('div', 'tk', h('b', '', taskText(k)), h('span', 'tbar', bar, h('em', '', `${k.have}/${k.need}`))),
        k.got ? h('span', 'tgot', svg(ICON.check)) : ok ? button('btn go tclaim', () => { const b = claimTask(i); if (!b) return; any = true; feedback.play(b.gems ? 'crystal' : 'coin'); feedback.buzz(30); toast(b.gems ? `+${b.gems} ${t('shop.gems')}` : `+${b.coins} ${t('shop.coins')}`); show(); }, t('today.claim'), worth(rewardOf(k))) : worth(rewardOf(k)));
    };
    const chest = FIRST_WINS[FIRST_WINS.length - 1];
    box.replaceChildren(button('x', close, svg(ICON.close)), h('h2', '', kit('i-today'), t('today.title')),
      h('div', 'tdhead', h('h3', '', t('today.wins')), h('small', '', t('today.hint'))), h('div', 'fws', ...FIRST_WINS.map(win)), chest.chest ? h('p', 'tnote', `${t('today.win3')}: ${t('today.steel')}`) : h('i'),
      h('div', 'tdhead', h('h3', '', t('today.tasks')), h('small', '', t('today.fresh', { time: untilTomorrow() }))), h('div', 'tasks', ...d.tasks.map(task)), ...(allDone() ? [h('p', 'tall', t('today.all'))] : []));
  };
  show(); m.root.addEventListener('click', (e) => { if (e.target === m.root) close(); });
}
