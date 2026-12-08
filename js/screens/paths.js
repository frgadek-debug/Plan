// Ekran „Ścieżki”: ścieżka Pythona, listy lekcji Tradingu i 3D wklejane przez użytkownika.
import { h } from '../dom.js';
import { get, update } from '../store.js';
import { view, toast } from '../ui.js';
import { openLessonSheet } from '../lessons.js';
import { progressBar } from '../widgets.js';
import {
  PATHS, PYTHON_LESSONS, getLessons, lessonProgress, pythonStageProgress, saveCustomList, lessonOptionLabel,
} from '../model.js';

export function pathsScreen(rerender) {
  const st = get();
  const tabs = h('div', { class: 'seg', role: 'group', 'aria-label': 'Ścieżka' },
    Object.values(PATHS).map((p) => h('button', {
      type: 'button', 'aria-pressed': String(view.pathTab === p.id),
      onclick: () => { view.pathTab = p.id; view.editingList = false; rerender(); },
    }, p.id === 'trading' ? 'Trading' : p.id === '3d' ? 'Projekt. 3D' : p.name)));

  return h('div', { class: 'stack' },
    h('h1', {}, 'Ścieżki'),
    tabs,
    view.pathTab === 'python' ? pythonView(st, rerender) : customView(st, view.pathTab, rerender));
}

function statusMark(status) {
  return status === 'done' ? '✓' : status === 'skipped' ? '–' : '';
}

function pythonView(st, rerender) {
  const prog = lessonProgress(st, 'python');
  const stages = pythonStageProgress(st);
  const doneTotal = stages.reduce((s, x) => s + x.done, 0);
  const next = PYTHON_LESSONS.find((l) => !prog[String(l.n)]);
  const nextStage = next ? next.stage : 0;
  const open = view.openStage === null ? nextStage : view.openStage;

  return [
    h('div', { class: 'card stack' },
      h('div', { class: 'row between' }, h('h2', { style: { margin: 0 } }, 'Python'), h('span', { class: 'muted' }, `${doneTotal} z ${PYTHON_LESSONS.length} lekcji`)),
      progressBar({ done: doneTotal, planned: 0, target: PYTHON_LESSONS.length, color: 'var(--accent)' }),
      next
        ? h('button', { class: 'btn block', type: 'button', onclick: () => openLessonSheet('python', String(next.n)) }, `Następna: lekcja ${next.n} – ${next.title}`)
        : h('div', { class: 'notice' }, 'Ścieżka ukończona. Gratulacje!'),
      h('p', { class: 'hint' }, '52 sesje po 75 minut = 26 tygodni po 2 sesje.')),
    stages.map((s) => {
      const lessons = PYTHON_LESSONS.filter((l) => l.stage === s.id);
      const isOpen = open === s.id;
      return h('div', { class: 'stage' },
        h('button', {
          class: 'stage-head', type: 'button', 'aria-expanded': String(isOpen),
          onclick: () => { view.openStage = isOpen ? 0 : s.id; rerender(); },
        },
        h('div', { class: 'row between' },
          h('b', {}, `Etap ${s.id}: ${s.title}`),
          h('span', { class: 'muted' }, `${s.done}/${s.total}${s.skipped ? ` (+${s.skipped} pom.)` : ''}`)),
        progressBar({ done: s.done, planned: 0, target: s.total, color: 'var(--accent)' })),
        isOpen ? lessons.map((l) => {
          const status = (prog[String(l.n)] || {}).status || '';
          return h('button', {
            class: `lesson ${status}${next && next.n === l.n ? ' next' : ''}`, type: 'button',
            onclick: () => openLessonSheet('python', String(l.n)),
          },
          h('span', { class: 'no' }, String(l.n)),
          h('span', { class: 'st', 'aria-hidden': 'true' }, statusMark(status)),
          h('span', { class: 'tl grow' }, l.title),
          status ? h('span', { class: 'sr-only', style: 'position:absolute;left:-9999px' }, status === 'done' ? 'ukończona' : 'pominięta') : null);
        }) : null);
    }),
  ];
}

function customView(st, path, rerender) {
  const meta = PATHS[path];
  const lessons = getLessons(st, path);
  const prog = lessonProgress(st, path);
  const editing = view.editingList || lessons.length === 0;

  if (editing) {
    const ta = h('textarea', {
      rows: '12', placeholder: 'Wklej tutaj listę lekcji z kursu.\nJedna linia = jedna lekcja.',
      'aria-label': `Lista lekcji: ${meta.name}`,
    });
    ta.value = lessons.map((l) => l.title).join('\n');
    return h('div', { class: 'card stack' },
      h('h2', {}, meta.name),
      h('p', {}, 'Wklej listę lekcji z kursu – jedna linia = jedna lekcja. Numery i punktory na początku linii usunę. Nic od siebie nie dodaję.'),
      ta,
      h('div', { class: lessons.length ? 'btn-grid' : 'stack' },
        h('button', { class: 'btn primary', type: 'button', onclick: () => {
          const n = (ta.value.match(/\S/) ? ta.value : '').split(/\r?\n/).filter((l) => l.trim()).length;
          update((s) => saveCustomList(s, path, ta.value));
          view.editingList = false;
          toast(n ? `Zapisano ${n} lekcji` : 'Lista wyczyszczona');
        } }, 'Zapisz listę'),
        lessons.length ? h('button', { class: 'btn', type: 'button', onclick: () => { view.editingList = false; rerender(); } }, 'Anuluj') : null),
      lessons.length === 0 ? h('p', { class: 'hint' }, 'Dopóki lista jest pusta, bloki tego celu nie dostają lekcji – planowanie działa normalnie.') : null);
  }

  const done = lessons.filter((l) => prog[l.id] && prog[l.id].status === 'done').length;
  const firstOpen = lessons.find((l) => !prog[l.id]);
  return [
    h('div', { class: 'card stack' },
      h('div', { class: 'row between' }, h('h2', { style: { margin: 0 } }, meta.name), h('span', { class: 'muted' }, `${done} z ${lessons.length}`)),
      progressBar({ done, planned: 0, target: lessons.length, color: 'var(--accent)' }),
      firstOpen ? h('button', { class: 'btn block', type: 'button', onclick: () => openLessonSheet(path, firstOpen.id) }, `Następna: ${lessonOptionLabel(firstOpen)}`) : h('div', { class: 'notice' }, 'Wszystkie lekcje zamknięte.'),
      h('button', { class: 'btn small', type: 'button', onclick: () => { view.editingList = true; rerender(); } }, 'Edytuj listę')),
    h('div', { class: 'stage' }, lessons.map((l, i) => {
      const status = (prog[l.id] || {}).status || '';
      return h('button', {
        class: `lesson ${status}${firstOpen && firstOpen.id === l.id ? ' next' : ''}`, type: 'button',
        onclick: () => openLessonSheet(path, l.id),
      },
      h('span', { class: 'no' }, String(i + 1)),
      h('span', { class: 'st', 'aria-hidden': 'true' }, statusMark(status)),
      h('span', { class: 'tl grow' }, l.title));
    })),
  ];
}
