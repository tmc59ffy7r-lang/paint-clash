import { t } from '../text';
import { button, feedback, h, ICON, modal, svg, toast } from './dom';
import { pack, unpack } from './moveCode';
import { persist, save } from './save';
import { copy } from './share';

export function movingSheet(): void {
  const box = h('textarea', 'movein') as HTMLTextAreaElement; box.placeholder = t('moving.paste'); box.rows = 3; box.spellcheck = false; box.setAttribute('aria-label', t('moving.paste'));
  const take = button('btn go', () => {
    const got = unpack(box.value); if (!got) { feedback.play('deny'); toast(t('moving.bad')); return; }
    if (!take.dataset.sure) { take.dataset.sure = '1'; take.textContent = t('moving.sure', { n: got.save.owned.length, trophies: got.save.trophies }); return; }
    Object.assign(save, got.save); persist(); for (const [k, v] of Object.entries(got.also)) try { localStorage.setItem(k, v); } catch { /* private mode */ }
    location.reload();
  }, t('moving.load'));
  box.addEventListener('input', () => { delete take.dataset.sure; take.textContent = t('moving.load'); });
  const m = modal('small', h('div', 'sheet', button('x', () => m.close(), svg(ICON.close)), h('h2', '', t('moving.title')), h('p', 'movenote', t('moving.out')), button('btn gold', () => void copy(pack(localStorage)), t('moving.copy')), h('p', 'movenote', t('moving.in')), box, take, h('p', 'movenote small', t('moving.secret'))));
  m.root.addEventListener('click', (e) => { if (e.target === m.root) m.close(); });
}
