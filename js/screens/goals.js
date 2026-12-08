// Ekran „Cele”: postęp w bieżącym tygodniu, seria dni z nauką, historia.
import { h } from '../dom.js';
import { get } from '../store.js';
import { today } from '../ui.js';
import { openBlockForm } from '../blocks.js';
import { balanceCard, progressBar } from '../widgets.js';
import { fmtDur, fmtWeekRange, weekStart } from '../dates.js';
import { history, streak, weekSummary } from '../model.js';
import { backupBanner } from './banner.js';

export function goalsScreen() {
  const st = get();
  const td = today();
  const ws = weekStart(td);
  const sum = weekSummary(st, ws, td);
  const sr = streak(st, td);
  const hist = history(st, td, 12);
  const goalName = (id) => (id ? (st.goals.find((g) => g.id === id) || { name: 'Usunięty cel' }).name : 'Własne bloki');

  const rows = sum.rows.map((r) => {
    const g = r.goal;
    const sessions = g.type === 'sessions';
    const reached = sessions ? r.doneCount >= g.target : r.doneMin >= r.targetMin;
    const amount = sessions
      ? `${r.doneCount} z ${g.target} ${g.target === 1 ? 'sesji' : 'sesji'}${r.doneMin ? ` · ${fmtDur(r.doneMin)}` : ''}`
      : `${fmtDur(r.doneMin)} z ${fmtDur(r.targetMin)}`;
    const bar = sessions
      ? progressBar({ done: r.doneCount, planned: r.plannedCount, target: g.target, color: g.color })
      : progressBar({ done: r.doneMin, planned: r.plannedMin, target: r.targetMin, color: g.color });
    const notes = [];
    if (reached) notes.push('✓ Cel na ten tydzień osiągnięty');
    else {
      if (r.plannedMin) notes.push(`Zaplanowane jeszcze: ${fmtDur(r.plannedMin)}`);
      if (r.overdueMin) notes.push(`Nierozliczone: ${fmtDur(r.overdueMin)}`);
      if (r.needMin >= 10) notes.push(`Do zaplanowania: ${fmtDur(r.needMin)}`);
    }
    return h('div', { class: 'card goal-row' },
      h('div', { class: 'top' },
        h('span', { class: 'ic' }, g.icon),
        h('div', { class: 'grow' }, h('div', { class: 'nm' }, g.name), h('div', { class: 'amt' }, amount)),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': `Dodaj blok: ${g.name}`, onclick: () => openBlockForm({ date: td, goalId: g.id }) }, '+')),
      bar,
      notes.length ? h('div', { class: 'muted small-text' }, notes.join(' · ')) : null);
  });

  return h('div', { class: 'stack' },
    backupBanner(),
    h('div', {}, h('h1', {}, 'Cele'), h('div', { class: 'muted' }, `Tydzień ${fmtWeekRange(ws)}`)),
    balanceCard(sum),
    rows.length ? rows : h('div', { class: 'card empty' }, 'Nie masz aktywnych celów. Dodaj je w Ustawieniach.'),
    h('div', { class: 'card' },
      h('h2', {}, 'Seria dni z nauką'),
      h('div', { class: 'stat-grid' },
        h('div', { class: 'stat' }, h('b', {}, String(sr.current)), h('span', {}, sr.current === 1 ? 'dzień z rzędu' : 'dni z rzędu')),
        h('div', { class: 'stat' }, h('b', {}, String(sr.best)), h('span', {}, 'najdłuższa seria'))),
      h('p', { class: 'hint mt' }, 'Dzień liczy się, gdy oznaczysz choć jeden blok celu jako zrobiony.')),
    h('div', { class: 'card stack' },
      h('h2', {}, 'Poprzednie tygodnie'),
      hist.length ? hist.map((w) => h('div', { class: 'stack', style: { gap: '6px' } },
        h('div', { class: 'row between' }, h('b', {}, fmtWeekRange(w.weekStart)), h('span', {}, `${fmtDur(w.doneMin)} z ${fmtDur(w.targetMin)}`)),
        progressBar({ done: w.doneMin, planned: 0, target: Math.max(w.targetMin, w.doneMin), color: 'var(--accent)' }),
        h('div', { class: 'muted small-text' }, w.perGoal.sort((a, b) => b.minutes - a.minutes).map((p) => `${goalName(p.goalId)} ${fmtDur(p.minutes)}`).join(' · '))))
        : h('p', { class: 'muted' }, 'Historia pojawi się po pierwszym zakończonym tygodniu z oznaczonymi blokami.')));
}
