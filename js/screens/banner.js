// Delikatne przypomnienie o kopii zapasowej.
import { h } from '../dom.js';
import { get } from '../store.js';
import { view, today } from '../ui.js';
import { diffDays } from '../dates.js';

export function backupBanner() {
  const st = get();
  if (view.bannerDismissed || st.blocks.length < 5) return null;
  const last = st.meta.lastBackup ? st.meta.lastBackup.slice(0, 10) : null;
  const days = last ? diffDays(today(), last) : Infinity;
  if (days < 14) return null;
  return h('div', { class: 'notice warn' },
    h('div', {}, h('strong', {}, 'Zrób kopię zapasową. '), last ? `Ostatnia: ${days} dni temu.` : 'Nie zrobiono jeszcze żadnej.', ' Dane są tylko na tym telefonie.'),
    h('div', { class: 'row mt' },
      h('a', { class: 'btn small primary', href: '#/ustawienia' }, 'Przejdź do kopii'),
      h('button', { class: 'btn small ghost', type: 'button', onclick: (e) => { view.bannerDismissed = true; e.target.closest('.notice').remove(); } }, 'Później')));
}
