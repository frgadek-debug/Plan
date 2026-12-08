// Wspólne kawałki widoków: bilans celów, pasek postępu.
import { h } from './dom.js';
import { fmtDur } from './dates.js';

/** „Cele: X h / Dostępne: Y h” i ostrzeżenie, gdy cele się nie mieszczą. */
export function balanceCard({ needed, available }) {
  const over = needed - available;
  return h('div', { class: 'card stack' },
    h('div', { class: 'balance' }, h('span', {}, `Cele: ${fmtDur(needed)}`), h('span', { 'aria-hidden': 'true' }, '/'), h('span', {}, `Dostępne: ${fmtDur(available)}`)),
    over > 0
      ? h('div', { class: 'notice warn', role: 'alert' },
        h('strong', {}, 'Cele nie mieszczą się w tygodniu. '),
        `Brakuje ${fmtDur(over)} dostępnego czasu (a między blokami dojdą jeszcze przerwy). Zwiększ dostępność albo zmniejsz cele w Ustawieniach.`)
      : h('div', { class: 'muted small-text' }, available - needed < 90
        ? `Zapas tylko ${fmtDur(available - needed)} – przerwy między blokami mogą nie pozwolić wszystkiego zmieścić.`
        : `Zapas: ${fmtDur(available - needed)}.`));
}

/** Pasek: zrobione (pełny kolor) + zaplanowane (jaśniejszy). Wartości w minutach. */
export function progressBar({ done, planned, target, color }) {
  const t = Math.max(target, 1);
  const d = Math.min(100, (done / t) * 100);
  const p = Math.min(100 - d, (planned / t) * 100);
  return h('div', {
    class: 'bar', style: { '--c': color }, role: 'progressbar',
    'aria-valuemin': '0', 'aria-valuemax': String(target), 'aria-valuenow': String(Math.round(done)),
  }, h('i', { class: 'done', style: { width: `${d}%` } }), h('i', { class: 'plan', style: { width: `${p}%` } }));
}
