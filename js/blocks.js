// Arkusze związane z blokami: szczegóły, formularz (dodaj/edytuj), „zrobione”.
import { h } from './dom.js';
import { get, update } from './store.js';
import { openSheet, confirmSheet, toast, field, chipRow, today, timeSelect } from './ui.js';
import { openLessonSheet } from './lessons.js';
import {
  DURATIONS, blockInfo, blockEndMin, timeRange, lessonProgress, lessonTitle, lessonOptionLabel,
  normalizeBlock, pendingLessons, setLessonStatus, uid, getLessons,
} from './model.js';
import { fmtDur, fmtLong, fromMin, isDateStr, nowWarsaw, toMin, weekdayIndex } from './dates.js';
import { findFirstFreeStart, isActiveBlock } from './scheduler.js';

// ---------- operacje na danych ----------

function patchBlock(id, patch) {
  update((s) => {
    const b = s.blocks.find((x) => x.id === id);
    if (b) Object.assign(b, patch);
  });
}

export function deleteBlock(id) {
  update((s) => { s.blocks = s.blocks.filter((b) => b.id !== id); });
}

function offerLesson(b) {
  if (!b.lessonRef) return;
  const st = get();
  const prog = lessonProgress(st, b.lessonRef.path)[b.lessonRef.id];
  if (prog && prog.status === 'done') return;
  const title = lessonTitle(st, b.lessonRef);
  if (!title) return;
  confirmSheet({
    title: 'Zaliczyć lekcję?',
    text: `Czy zaliczyć lekcję: „${title}”?`,
    confirmLabel: 'Tak, zalicz',
    cancelLabel: 'Jeszcze nie',
    onConfirm: () => {
      update((s) => setLessonStatus(s, b.lessonRef.path, b.lessonRef.id, 'done', today()));
      toast('Lekcja zaliczona');
    },
  });
}

// ---------- „zrobione” ----------

export function openDoneSheet(id, onDone) {
  const b0 = get().blocks.find((b) => b.id === id);
  if (!b0) return null;
  let minutes = b0.actualMin ?? b0.dur;
  return openSheet({
    title: 'Ile to trwało?',
    build(ctx) {
      const input = h('input', {
        type: 'number', inputmode: 'numeric', min: '5', max: '600', step: '5', value: String(minutes),
        oninput: (e) => { minutes = Number(e.target.value); },
      });
      return h('form', {
        class: 'stack',
        onsubmit: (e) => {
          e.preventDefault();
          const m = Math.round(Number(input.value));
          if (!(m >= 5 && m <= 600)) { toast('Podaj czas od 5 do 600 minut'); return; }
          patchBlock(id, { status: 'done', actualMin: m });
          ctx.close();
          if (onDone) onDone();
          toast(`Zapisano: ${fmtDur(m)}`);
          offerLesson({ ...get().blocks.find((x) => x.id === id) });
        },
      },
      h('p', { class: 'muted' }, `Zaplanowano ${fmtDur(b0.dur)}. Wpisz faktyczny czas – do celu liczy się właśnie on.`),
      field('Faktyczny czas (minuty)', input),
      h('div', { class: 'chips' }, [15, 30, 45, 60, 75, 90].map((m) =>
        h('button', { class: 'chip', type: 'button', onclick: () => { input.value = String(m); minutes = m; } }, `${m} min`))),
      h('button', { class: 'btn primary block', type: 'submit' }, 'Zapisz jako zrobione'));
    },
  });
}

// ---------- szczegóły bloku ----------

export function openBlockSheet(id) {
  return openSheet({
    title: 'Blok',
    live: true,
    build(ctx) {
      const st = get();
      const b = st.blocks.find((x) => x.id === id);
      if (!b) { setTimeout(() => ctx.close(), 0); return h('div'); }
      const info = blockInfo(st, b);
      const nudge = (delta) => {
        const s = Math.min(24 * 60 - b.dur, Math.max(0, toMin(b.start) + delta));
        patchBlock(id, { start: fromMin(s) });
      };
      const lessonLabel = b.lessonRef ? lessonTitle(st, b.lessonRef) : '';
      const statusText = b.status === 'done' ? `Zrobione – ${fmtDur(b.actualMin ?? b.dur)}`
        : b.status === 'skipped' ? 'Pominięty' : 'Zaplanowany';

      const actions = [];
      if (b.status === 'planned') {
        actions.push(
          h('button', { class: 'btn primary', type: 'button', onclick: () => openDoneSheet(id, () => ctx.close()) }, '✓ Zrobione'),
          h('button', { class: 'btn', type: 'button', onclick: () => { patchBlock(id, { status: 'skipped', actualMin: null }); ctx.close(); toast('Blok pominięty'); } }, 'Pomiń'),
        );
      } else {
        actions.push(h('button', { class: 'btn span2', type: 'button', onclick: () => { patchBlock(id, { status: 'planned', actualMin: null }); ctx.close(); } }, 'Cofnij do planu'));
      }
      actions.push(
        h('button', { class: 'btn', type: 'button', onclick: () => { ctx.close(); openBlockForm({ id }); } }, 'Edytuj'),
        h('button', { class: 'btn danger', type: 'button', onclick: () => confirmSheet({
          title: 'Usunąć blok?', text: `„${info.name}”, ${fmtLong(b.date)}, ${timeRange(b)}.`, confirmLabel: 'Usuń', danger: true,
          onConfirm: () => { deleteBlock(id); ctx.close(); toast('Blok usunięty'); },
        }) }, 'Usuń'),
      );

      return h('div', { class: 'stack' },
        h('div', { class: 'card', style: { '--c': info.color, borderLeft: `6px solid ${info.color}` } },
          h('div', { class: 'row' },
            h('span', { style: { fontSize: '28px' } }, info.icon),
            h('div', { class: 'grow' },
              h('h2', { style: { margin: 0 } }, info.name),
              h('div', { class: 'muted' }, `${fmtLong(b.date)} · ${timeRange(b)} (${fmtDur(b.dur)})`))),
          h('p', { class: 'mt' }, h('span', { class: 'badge' }, statusText)),
          b.note ? h('p', { class: 'mt' }, b.note) : null,
          lessonLabel ? h('div', { class: 'mt' },
            h('button', { class: 'btn small', type: 'button', onclick: () => openLessonSheet(b.lessonRef.path, b.lessonRef.id) }, `📖 ${lessonLabel}`)) : null),
        h('div', { class: 'btn-grid' }, actions),
        h('div', { class: 'two' },
          h('button', { class: 'btn', type: 'button', onclick: () => nudge(-15) }, '← 15 min'),
          h('button', { class: 'btn', type: 'button', onclick: () => nudge(15) }, '15 min →')),
        h('p', { class: 'hint center' }, 'Strzałki przesuwają blok w ciągu dnia. Inny dzień ustawisz w „Edytuj”.'));
    },
  });
}

// ---------- formularz bloku ----------

export function openBlockForm({ date, id = null, goalId = null } = {}) {
  const st0 = get();
  const editing = id ? st0.blocks.find((b) => b.id === id) : null;
  if (id && !editing) return null;
  const goals = st0.goals.filter((g) => g.active || (editing && editing.goalId === g.id));
  const preset = goalId ? st0.goals.find((g) => g.id === goalId) : null;
  const first = preset || goals[0] || null;

  const f = editing
    ? { goalId: editing.goalId, title: editing.title, dur: editing.dur, date: editing.date, start: editing.start, note: editing.note, lesson: editing.lessonRef ? editing.lessonRef.id : 'none' }
    : { goalId: first ? first.id : null, title: '', dur: first ? first.blockMin : 60, date, start: '', note: '', lesson: 'auto' };
  let touchedStart = !!editing;
  let error = '';

  const goalOf = () => get().goals.find((g) => g.id === f.goalId) || null;

  function suggest() {
    const st = get();
    const wins = st.settings.availability[weekdayIndex(f.date)];
    const others = st.blocks.filter((b) => b.date === f.date && b.id !== id);
    const now = nowWarsaw();
    const from = f.date === now.date ? Math.ceil(now.minutes / 5) * 5 : 0;
    const dur = Math.max(5, Math.round(Number(f.dur)) || 60);
    const s = findFirstFreeStart(wins, others, dur, st.settings.breakMin, from);
    if (s !== null) return { min: s, inWindow: true };
    const act = others.filter(isActiveBlock);
    const after = act.length ? Math.max(...act.map(blockEndMin)) + st.settings.breakMin : (wins[0] ? toMin(wins[0].start) : 18 * 60);
    return { min: Math.min(Math.max(after, from), 23 * 60), inWindow: false };
  }

  openSheet({
    title: editing ? 'Edytuj blok' : 'Dodaj blok',
    build(ctx) {
      const st = get();
      const goal = goalOf();
      const sug = suggest();
      if (!touchedStart) f.start = fromMin(sug.min);

      // ostrzeżenia
      const s = toMin(f.start);
      const dur = Math.round(Number(f.dur)) || 0;
      const conflicts = Number.isNaN(s) ? [] : st.blocks.filter((b) => b.id !== id && b.date === f.date && isActiveBlock(b)
        && toMin(b.start) < s + dur && s < blockEndMin(b));
      const wins = st.settings.availability[weekdayIndex(f.date)];
      const inWindow = !Number.isNaN(s) && wins.some((w) => s >= toMin(w.start) && s + dur <= toMin(w.end));

      const goalChips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Cel' },
        goals.map((g) => h('button', {
          class: 'chip', type: 'button', 'aria-pressed': String(f.goalId === g.id), style: { '--c': g.color },
          onclick: () => {
            f.goalId = g.id; f.lesson = 'auto';
            if (!editing) f.dur = g.blockMin;
            ctx.render();
          },
        }, h('span', {}, g.icon), g.name)),
        h('button', {
          class: 'chip', type: 'button', 'aria-pressed': String(f.goalId === null), style: { '--c': '#6b7a8c' },
          onclick: () => { f.goalId = null; ctx.render(); },
        }, h('span', {}, '📌'), 'Własny blok'));

      const durChips = chipRow(DURATIONS.map((d) => ({ value: d, label: `${d} min` })), Number(f.dur), (v) => { f.dur = v; ctx.render(); }, { color: goal ? goal.color : undefined });

      let lessonField = null;
      if (goal && goal.path) {
        const pending = pendingLessons(st, goal.path, id);
        const opts = [];
        if (pending[0]) opts.push({ value: 'auto', label: `Następna: ${lessonOptionLabel(pending[0])}` });
        opts.push({ value: 'none', label: 'Bez lekcji' });
        for (const l of pending) opts.push({ value: l.id, label: lessonOptionLabel(l) });
        if (!['auto', 'none'].includes(f.lesson) && !opts.some((o) => o.value === f.lesson)) {
          const cur = getLessons(st, goal.path).find((l) => l.id === f.lesson);
          if (cur) opts.push({ value: cur.id, label: lessonOptionLabel(cur) });
        }
        if (f.lesson === 'auto' && !pending[0]) f.lesson = 'none';
        const sel = h('select', { onchange: (e) => { f.lesson = e.target.value; } },
          opts.map((o) => h('option', { value: o.value, selected: o.value === f.lesson }, o.label)));
        lessonField = field('Lekcja', sel);
      }

      const startInput = timeSelect(Number.isNaN(toMin(f.start)) ? '18:00' : f.start, (v) => { f.start = v; touchedStart = true; ctx.render(); }, 'Start');
      const dateInput = h('input', {
        type: 'date', value: f.date, required: true,
        onchange: (e) => { if (isDateStr(e.target.value)) { f.date = e.target.value; ctx.render(); } },
      });
      const durInput = h('input', {
        type: 'number', inputmode: 'numeric', min: '5', max: '600', step: '5', value: String(f.dur),
        oninput: (e) => { f.dur = e.target.value; },
        onchange: () => ctx.render(),
      });

      return h('form', {
        class: 'stack', novalidate: true,
        onsubmit: (e) => { e.preventDefault(); save(ctx); },
      },
      error ? h('div', { class: 'notice danger', role: 'alert' }, error) : null,
      h('div', { class: 'field' }, h('span', { class: 'label' }, 'Cel'), goalChips),
      !goal ? field('Nazwa bloku (zajmuje tylko czas)', h('input', {
        type: 'text', value: f.title, placeholder: 'np. spotkanie, trening', maxlength: '80',
        oninput: (e) => { f.title = e.target.value; },
      })) : null,
      h('div', { class: 'field' }, h('span', { class: 'label' }, 'Długość'), durChips),
      field('Inna długość (minuty)', durInput),
      h('div', { class: 'two' }, field('Dzień', dateInput), h('div', { class: 'field' }, h('span', { class: 'label' }, 'Start (24 h)'), startInput)),
      h('div', { class: 'hint' }, touchedStart
        ? h('span', {}, 'Godzina ustawiona ręcznie. ', h('button', { class: 'btn ghost small', type: 'button', onclick: () => { touchedStart = false; ctx.render(); } }, 'Podpowiedz pierwsze wolne'))
        : (sug.inWindow ? `Podpowiedź: pierwsze wolne miejsce o ${fromMin(sug.min)}.` : 'Brak wolnego miejsca w godzinach dostępności – podpowiadam czas po ostatnim bloku.')),
      conflicts.length ? h('div', { class: 'hint warn' }, `Nakłada się na: ${conflicts.map((c) => `${blockInfo(st, c).name} ${timeRange(c)}`).join(', ')}.`) : null,
      !inWindow && !Number.isNaN(s) && dur > 0 ? h('div', { class: 'hint' }, 'Ten blok wychodzi poza godziny dostępności dnia.') : null,
      lessonField,
      field('Notatka', h('input', {
        type: 'text', value: f.note, placeholder: 'np. dział: kinematyka', maxlength: '200',
        oninput: (e) => { f.note = e.target.value; },
      })),
      h('button', { class: 'btn primary block', type: 'submit' }, editing ? 'Zapisz zmiany' : 'Dodaj blok'));
    },
  });

  function save(ctx) {
    const goal = goalOf();
    const title = f.title.trim();
    const dur = Math.round(Number(f.dur));
    if (!goal && !title) { error = 'Wpisz nazwę własnego bloku.'; ctx.render(); return; }
    if (!(dur >= 5 && dur <= 600)) { error = 'Długość bloku: od 5 do 600 minut.'; ctx.render(); return; }
    if (Number.isNaN(toMin(f.start))) { error = 'Podaj godzinę startu.'; ctx.render(); return; }
    if (!isDateStr(f.date)) { error = 'Podaj poprawny dzień.'; ctx.render(); return; }

    let ref = null;
    if (goal && goal.path && f.lesson !== 'none') {
      if (f.lesson === 'auto') {
        const next = pendingLessons(get(), goal.path, id)[0];
        ref = next ? { path: goal.path, id: next.id } : null;
      } else ref = { path: goal.path, id: f.lesson };
    }
    const base = {
      goalId: goal ? goal.id : null, title: goal ? '' : title, dur, date: f.date,
      start: fromMin(toMin(f.start)), note: f.note.trim(), lessonRef: ref,
    };
    update((s) => {
      if (editing) {
        const b = s.blocks.find((x) => x.id === id);
        Object.assign(b, base);
        if (b.status === 'done' && b.actualMin == null) b.actualMin = dur;
      } else {
        s.blocks.push(normalizeBlock({ id: uid(), status: 'planned', source: 'manual', ...base }));
      }
    });
    ctx.close();
    toast(editing ? 'Zapisano zmiany' : `Dodano blok: ${fmtLong(base.date)}, ${base.start}`);
  }
}
