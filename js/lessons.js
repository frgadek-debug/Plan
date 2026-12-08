// Arkusz szczegółów lekcji (ścieżka Pythona i listy użytkownika).
import { h, rich } from './dom.js';
import { get, update } from './store.js';
import { openSheet, today } from './ui.js';
import { getLessons, lessonProgress, pythonLesson, setLessonStatus, PYTHON_STAGES } from './model.js';

const STATUS_LABEL = { done: 'Ukończona', skipped: 'Pominięta' };

export function openLessonSheet(path, id) {
  const isPy = path === 'python';
  return openSheet({
    title: isPy ? `Lekcja ${id}` : 'Lekcja',
    live: true,
    build(ctx) {
      const st = get();
      const lesson = getLessons(st, path).find((l) => l.id === String(id));
      if (!lesson) { setTimeout(() => ctx.close(), 0); return h('div'); }
      const status = (lessonProgress(st, path)[lesson.id] || {}).status || null;
      const set = (s) => update((state) => setLessonStatus(state, path, lesson.id, s, s ? today() : null));

      const info = isPy ? pythonLesson(id) : null;
      const stage = isPy ? PYTHON_STAGES.find((s) => s.id === info.stage) : null;

      const parts = [
        h('div', { class: 'stack' },
          h('div', { class: 'row wrap' },
            stage ? h('span', { class: 'badge accent' }, `Etap ${stage.id}: ${stage.title}`) : null,
            status ? h('span', { class: 'badge' }, STATUS_LABEL[status]) : null),
          h('h2', {}, lesson.title)),
      ];

      if (isPy) {
        const checks = (st.paths.python.checks[lesson.id]) || [];
        parts.push(
          h('section', {}, h('h3', {}, 'Cel sesji'), h('p', { class: 'mt' }, info.goal)),
          h('section', {}, h('h3', {}, 'Materiały'),
            h('ul', { class: 'links mt' }, info.materials.map((m) =>
              h('li', {}, h('a', { href: m.url, target: '_blank', rel: 'noopener noreferrer' }, m.title))))),
          h('section', {}, h('h3', {}, 'Zadanie'), h('p', { class: 'mt' }, rich(info.task))),
          h('section', {}, h('h3', {}, 'Umiem to'),
            h('div', { class: 'checklist mt' }, info.checklist.map((text, i) =>
              h('label', { class: 'check' },
                h('input', {
                  type: 'checkbox', checked: !!checks[i],
                  onchange: (e) => update((state) => {
                    const arr = state.paths.python.checks[lesson.id] || info.checklist.map(() => false);
                    arr[i] = e.target.checked;
                    state.paths.python.checks[lesson.id] = arr;
                  }),
                }),
                h('span', {}, rich(text)))))),
        );
      }

      const buttons = [];
      if (status !== 'done') buttons.push(h('button', { class: 'btn primary block', type: 'button', onclick: () => set('done') }, 'Oznacz jako ukończoną'));
      if (!status) buttons.push(h('button', { class: 'btn block', type: 'button', onclick: () => set('skipped') }, 'Pomiń lekcję'));
      if (status) buttons.push(h('button', { class: 'btn block', type: 'button', onclick: () => set(null) }, status === 'done' ? 'Cofnij ukończenie' : 'Cofnij pominięcie'));
      parts.push(h('div', { class: 'stack' }, buttons));
      return parts;
    },
  });
}
