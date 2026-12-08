// Formularz celu: dodawanie, edycja, usuwanie.
import { h } from './dom.js';
import { get, update } from './store.js';
import { openSheet, confirmSheet, toast, field } from './ui.js';
import { COLORS, EFFORTS, ICONS, PATHS, uid } from './model.js';

export function openGoalForm(id = null) {
  const st0 = get();
  const editing = id ? st0.goals.find((g) => g.id === id) : null;
  if (id && !editing) return null;
  const unused = COLORS.find((c) => !st0.goals.some((g) => g.color === c)) || COLORS[st0.goals.length % COLORS.length];
  const f = editing
    ? { ...editing }
    : { name: '', icon: '📚', color: unused, type: 'hours', target: 2, blockMin: 60, effort: 'medium', path: null, active: true };
  let error = '';

  return openSheet({
    title: editing ? 'Edytuj cel' : 'Nowy cel',
    build(ctx) {
      const hours = f.type === 'hours';
      return h('form', {
        class: 'stack', novalidate: true,
        onsubmit: (e) => { e.preventDefault(); save(ctx); },
      },
      error ? h('div', { class: 'notice danger', role: 'alert' }, error) : null,
      field('Nazwa', h('input', { type: 'text', value: f.name, maxlength: '40', placeholder: 'np. Chemia', oninput: (e) => { f.name = e.target.value; } })),
      h('div', { class: 'field' }, h('span', { class: 'label' }, 'Ikona'),
        h('div', { class: 'chips' }, [...new Set([...ICONS, f.icon])].map((ic) => h('button', {
          class: 'emoji-btn', type: 'button', 'aria-pressed': String(f.icon === ic), 'aria-label': `Ikona ${ic}`,
          onclick: () => { f.icon = ic; ctx.render(); },
        }, ic)))),
      h('div', { class: 'field' }, h('span', { class: 'label' }, 'Kolor'),
        h('div', { class: 'chips' }, COLORS.map((c) => h('button', {
          class: 'swatch', type: 'button', style: { '--c': c }, 'aria-pressed': String(f.color === c), 'aria-label': `Kolor ${c}`,
          onclick: () => { f.color = c; ctx.render(); },
        })))),
      h('div', { class: 'field' }, h('span', { class: 'label' }, 'Typ celu'),
        h('div', { class: 'seg' },
          h('button', { type: 'button', 'aria-pressed': String(hours), onclick: () => { f.type = 'hours'; ctx.render(); } }, 'Godziny'),
          h('button', { type: 'button', 'aria-pressed': String(!hours), onclick: () => { f.type = 'sessions'; ctx.render(); } }, 'Sesje'))),
      h('div', { class: 'two' },
        field(hours ? 'Godzin na tydzień' : 'Sesji na tydzień', h('input', {
          type: 'number', inputmode: 'decimal', min: '0', step: hours ? '0.5' : '1', value: String(f.target),
          oninput: (e) => { f.target = e.target.value; },
        })),
        field('Długość bloku (min)', h('input', {
          type: 'number', inputmode: 'numeric', min: '15', max: '240', step: '5', value: String(f.blockMin),
          oninput: (e) => { f.blockMin = e.target.value; },
        }))),
      field('Pora wieczoru', h('select', { onchange: (e) => { f.effort = e.target.value; } },
        EFFORTS.map((o) => h('option', { value: o.id, selected: o.id === f.effort }, o.label))),
      'Trudniejsze cele plan układa wcześniej wieczorem.'),
      field('Lista lekcji', h('select', { onchange: (e) => { f.path = e.target.value || null; } },
        h('option', { value: '', selected: !f.path }, 'Brak'),
        Object.values(PATHS).map((p) => h('option', { value: p.id, selected: f.path === p.id }, p.name))),
      'Bloki tego celu dostaną kolejne nieukończone lekcje z wybranej ścieżki.'),
      h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: f.active, onchange: (e) => { f.active = e.target.checked; } }), 'Aktywny (wyłączony cel nie jest planowany ani liczony)'),
      h('button', { class: 'btn primary block', type: 'submit' }, editing ? 'Zapisz zmiany' : 'Dodaj cel'),
      editing ? h('button', { class: 'btn danger block', type: 'button', onclick: () => askDelete(ctx) }, 'Usuń cel') : null);
    },
  });

  function save(ctx) {
    const name = f.name.trim();
    const target = Number(f.target);
    const blockMin = Math.round(Number(f.blockMin));
    if (!name) { error = 'Wpisz nazwę celu.'; ctx.render(); return; }
    if (!(target > 0)) { error = 'Cel na tydzień musi być większy od zera.'; ctx.render(); return; }
    if (!(blockMin >= 15 && blockMin <= 240)) { error = 'Długość bloku: od 15 do 240 minut.'; ctx.render(); return; }
    const data = {
      name, icon: f.icon || '📚', color: f.color, type: f.type, effort: f.effort, path: f.path || null, active: f.active,
      target: f.type === 'sessions' ? Math.round(target) : target, blockMin,
    };
    update((s) => {
      if (editing) Object.assign(s.goals.find((g) => g.id === id), data);
      else s.goals.push({ id: `cel-${uid()}`, ...data });
    });
    ctx.close();
    toast(editing ? 'Zapisano cel' : 'Dodano cel');
  }

  function askDelete(ctx) {
    const count = get().blocks.filter((b) => b.goalId === id).length;
    confirmSheet({
      title: 'Usunąć cel?',
      text: count
        ? `Cel „${editing.name}” zniknie. Jego ${count} bloków zostanie w planie jako własne bloki o tej samej nazwie (przestaną się liczyć do celów).`
        : `Cel „${editing.name}” zniknie.`,
      confirmLabel: 'Usuń cel', danger: true,
      onConfirm: () => {
        update((s) => {
          for (const b of s.blocks) if (b.goalId === id) { b.goalId = null; b.title = editing.name; b.lessonRef = null; }
          s.goals = s.goals.filter((g) => g.id !== id);
          if (s.draft) s.draft.blocks = s.draft.blocks.filter((b) => b.goalId !== id);
        });
        ctx.close();
        toast('Cel usunięty');
      },
    });
  }
}
