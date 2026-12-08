// Ekran „Ustawienia”: dostępność, cele, kopia zapasowa, reset.
import { h } from '../dom.js';
import { get, update, replace, makeBackupText, parseBackupText, saveBeforeImport, isPersisted, storageProblem } from '../store.js';
import { view, today, openSheet, confirmSheet, toast, field, timeSelect } from '../ui.js';
import { openGoalForm } from '../goalform.js';
import { defaultState } from '../model.js';
import { APP_VERSION } from '../version.js';
import { diffDays, fmtDur, fmtLong, toMin } from '../dates.js';
import { targetMinutes } from '../scheduler.js';

const DAY_LABELS = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'];

export const installState = { prompt: null };

function availabilityCard(st, rerender) {
  return h('div', { class: 'card' },
    h('h2', {}, 'Dostępność'),
    h('p', { class: 'hint' }, 'Godziny, w których możesz się uczyć. Dzień bez okien = wolne. Plan układa bloki tylko w tych oknach.'),
    DAY_LABELS.map((label, i) => {
      const wins = st.settings.availability[i];
      return h('div', { class: 'avail-day' },
        h('div', { class: 'row between' }, h('b', {}, label),
          h('button', {
            class: 'btn small', type: 'button', 'aria-label': `Dodaj okno: ${label}`,
            onclick: () => update((s) => {
              const last = s.settings.availability[i].slice(-1)[0];
              const start = last ? last.end : '18:00';
              const sm = toMin(start);
              s.settings.availability[i].push({ start, end: `${String(Math.min(23, Math.floor(sm / 60) + 2)).padStart(2, '0')}:${String(sm % 60).padStart(2, '0')}` });
            }),
          }, '+ okno')),
        wins.length === 0 ? h('div', { class: 'muted small-text' }, 'Wolne') : null,
        wins.map((w, wi) => h('div', { class: 'win' },
          timeSelect(w.start, (v) => setWin(i, wi, 'start', v, rerender), `${label}, początek okna ${wi + 1}`),
          h('span', {}, '–'),
          timeSelect(w.end, (v) => setWin(i, wi, 'end', v, rerender), `${label}, koniec okna ${wi + 1}`),
          h('button', { class: 'icon-btn', type: 'button', 'aria-label': `Usuń okno ${wi + 1}: ${label}`, onclick: () => update((s) => { s.settings.availability[i].splice(wi, 1); }) }, '×'))));
    }),
    h('div', { class: 'mt' }, field('Przerwa między blokami (min)', h('input', {
      type: 'number', inputmode: 'numeric', min: '0', max: '60', step: '5', value: String(st.settings.breakMin),
      onchange: (e) => {
        const v = Math.round(Number(e.target.value));
        if (!(v >= 0 && v <= 60)) { toast('Przerwa: od 0 do 60 minut'); rerender(); return; }
        update((s) => { s.settings.breakMin = v; });
      },
    }), 'Używana przy automatycznym planowaniu i podpowiadaniu godziny startu.')));
}

function setWin(day, idx, key, value, rerender) {
  const cur = get().settings.availability[day][idx];
  const next = { ...cur, [key]: value };
  if (Number.isNaN(toMin(value)) || toMin(next.end) <= toMin(next.start)) {
    toast('Koniec okna musi być później niż początek.');
    rerender();
    return;
  }
  update((s) => {
    s.settings.availability[day][idx] = next;
    s.settings.availability[day].sort((a, b) => toMin(a.start) - toMin(b.start));
  });
}

function goalsCard(st) {
  return h('div', { class: 'card flat' },
    h('div', { style: { padding: '14px 14px 6px' } }, h('h2', { style: { margin: 0 } }, 'Cele')),
    st.goals.map((g) => h('button', { class: 'list-btn', type: 'button', onclick: () => openGoalForm(g.id) },
      h('span', { class: 'dot', style: { '--c': g.color } }),
      h('span', { style: { fontSize: '20px' } }, g.icon),
      h('span', { class: 'grow' }, h('div', { style: { fontWeight: 600 } }, g.name),
        h('div', { class: 'muted small-text' }, g.type === 'sessions'
          ? `${g.target} ${g.target === 1 ? 'sesja' : 'sesje'} / tydzień · blok ${g.blockMin} min`
          : `${fmtDur(targetMinutes(g))} / tydzień · blok ${g.blockMin} min`)),
      g.active ? null : h('span', { class: 'badge' }, 'wyłączony'),
      h('span', { class: 'muted' }, '›'))),
    h('div', { style: { padding: '12px 14px' } }, h('button', { class: 'btn block', type: 'button', onclick: () => openGoalForm() }, '+ Dodaj cel')));
}

async function exportBackup(share) {
  const text = makeBackupText();
  const name = `plan-kopia-${today()}.json`;
  try {
    if (share && typeof File === 'function' && navigator.canShare) {
      const file = new File([text], name, { type: 'application/json' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Kopia zapasowa – Plan' });
        update((s) => { s.meta.lastBackup = new Date().toISOString(); });
        toast('Kopia udostępniona');
        return;
      }
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return;
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
  update((s) => { s.meta.lastBackup = new Date().toISOString(); });
  toast(`Pobrano plik ${name}`);
}

async function importBackup(file) {
  let text;
  try { text = await file.text(); } catch { toast('Nie udało się odczytać pliku.'); return; }
  let next;
  try { next = parseBackupText(text); } catch (e) {
    openSheet({ title: 'Nie można wczytać kopii', build: (ctx) => h('div', { class: 'stack' },
      h('div', { class: 'notice danger' }, e.message),
      h('button', { class: 'btn block', type: 'button', onclick: () => ctx.close() }, 'Zamknij')) });
    return;
  }
  confirmSheet({
    title: 'Zastąpić dane kopią?',
    text: h('div', { class: 'stack' },
      h('p', {}, `W kopii: ${next.goals.length} celów, ${next.blocks.length} bloków.`),
      h('p', { class: 'muted' }, 'Obecne dane zostaną zastąpione. (Na wszelki wypadek zostawiam jeszcze jedną kopię ostatniego stanu w przeglądarce.)')),
    confirmLabel: 'Zastąp dane', danger: true,
    onConfirm: () => { saveBeforeImport(); replace(next); toast('Kopia wczytana'); },
  });
}

function backupCard(st) {
  const last = st.meta.lastBackup ? st.meta.lastBackup.slice(0, 10) : null;
  const ago = last ? diffDays(today(), last) : null;
  const fileInput = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importBackup(f); } });
  const canShare = typeof File === 'function' && !!navigator.canShare && (() => { try { return navigator.canShare({ files: [new File(['x'], 'x.json', { type: 'application/json' })] }); } catch { return false; } })();
  return h('div', { class: 'card stack' },
    h('h2', {}, 'Kopia zapasowa'),
    h('p', {}, 'Dane są tylko na tym telefonie. Zrób kopię (plik JSON) i zachowaj ją w bezpiecznym miejscu, np. w chmurze albo w mailu do siebie.'),
    h('p', { class: ago === null || ago >= 14 ? 'hint warn' : 'hint' }, last ? `Ostatnia kopia: ${fmtLong(last)} (${ago === 0 ? 'dziś' : `${ago} dni temu`}).` : 'Nie zrobiono jeszcze żadnej kopii.'),
    h('button', { class: 'btn primary block', type: 'button', onclick: () => exportBackup(false) }, 'Pobierz kopię (JSON)'),
    canShare ? h('button', { class: 'btn block', type: 'button', onclick: () => exportBackup(true) }, 'Udostępnij kopię…') : null,
    h('button', { class: 'btn block', type: 'button', onclick: () => fileInput.click() }, 'Wczytaj kopię z pliku…'),
    fileInput);
}

function appCard() {
  const persisted = h('span', {}, 'sprawdzam…');
  isPersisted().then((p) => { persisted.textContent = p === true ? 'tak' : p === false ? 'nie (przeglądarka może je usunąć przy braku miejsca)' : 'nie wiadomo'; });
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  return h('div', { class: 'card stack' },
    h('h2', {}, 'Aplikacja'),
    storageProblem ? h('div', { class: 'notice danger' }, storageProblem) : null,
    h('div', { class: 'muted' }, `Wersja: ${APP_VERSION}`),
    h('div', { class: 'muted' }, 'Dane chronione przed automatycznym usunięciem: ', persisted),
    installState.prompt ? h('button', { class: 'btn block', type: 'button', onclick: async () => { const p = installState.prompt; installState.prompt = null; p.prompt(); await p.userChoice; } }, 'Zainstaluj aplikację') : null,
    !standalone ? h('p', { class: 'hint' }, 'Instalacja: Android (Chrome) – menu ⋮ → „Zainstaluj aplikację”. iPhone (Safari) – Udostępnij → „Do ekranu początkowego”.') : null);
}

function resetCard() {
  return h('div', { class: 'card stack' },
    h('h2', {}, 'Dane'),
    h('p', { class: 'muted' }, 'Reset usuwa wszystkie bloki, postęp lekcji, własne cele i ustawienia, i przywraca wartości domyślne.'),
    h('button', { class: 'btn danger block', type: 'button', onclick: () => confirmSheet({
      title: 'Usunąć wszystkie dane?',
      text: h('div', { class: 'stack' },
        h('p', {}, 'Tej operacji nie da się cofnąć w aplikacji.'),
        h('p', { class: 'muted' }, 'Jeśli nie masz kopii zapasowej, najpierw ją pobierz.')),
      confirmLabel: 'Usuń wszystko', danger: true,
      onConfirm: () => { saveBeforeImport(); replace(defaultState()); view.date = null; view.week = null; toast('Dane zresetowane'); },
    }) }, 'Resetuj dane…'));
}

export function settingsScreen(rerender) {
  const st = get();
  return h('div', { class: 'stack' },
    h('h1', {}, 'Ustawienia'),
    availabilityCard(st, rerender),
    goalsCard(st),
    backupCard(st),
    appCard(),
    resetCard());
}
