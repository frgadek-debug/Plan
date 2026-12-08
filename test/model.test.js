import test from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultState, normalizeState, exportState, importState, saveCustomList, streak, history,
  pendingLessons, lessonQueues, availableMinutes, neededMinutes, pythonStageProgress, setLessonStatus,
  PYTHON_LESSONS, PYTHON_STAGES, lessonTitle,
} from '../js/model.js';

const NOW = '2026-12-08T10:00:00.000Z';

function richState() {
  const s = defaultState(NOW);
  s.blocks.push(
    { id: 'b1', date: '2026-12-07', start: '18:00', dur: 60, goalId: 'fizyka', title: '', note: 'dział: kinematyka', status: 'done', actualMin: 55, lessonRef: null, source: 'manual' },
    { id: 'b2', date: '2026-12-08', start: '18:00', dur: 75, goalId: 'python', title: '', note: '', status: 'planned', actualMin: null, lessonRef: { path: 'python', id: '3' }, source: 'auto' },
    { id: 'b3', date: '2026-12-09', start: '19:00', dur: 45, goalId: null, title: 'Spotkanie – żółć', note: '', status: 'skipped', actualMin: null, lessonRef: null, source: 'manual' },
  );
  setLessonStatus(s, 'python', '1', 'done', '2026-12-01');
  setLessonStatus(s, 'python', '2', 'skipped', '2026-12-03');
  s.paths.python.checks['1'] = [true, false, true];
  saveCustomList(s, 'trading', 'Lekcja 1: Wprowadzenie\nLekcja 2: Wykresy\nLekcja 3: Zlecenia');
  setLessonStatus(s, 'trading', s.paths.trading.lessons[0].id, 'done', '2026-12-02');
  s.goals.push({ id: 'g-x', name: 'Rysunek', color: '#112233', icon: '🎨', type: 'hours', target: 1.5, blockMin: 45, effort: 'easy', path: null, active: false });
  s.settings.availability[2].unshift({ start: '12:00', end: '13:00' });
  s.settings.breakMin = 15;
  s.draft = { weekStart: '2026-12-07', createdAt: NOW, missing: [{ goalId: 'fizyka', minutes: 30 }], blocks: [
    { id: 'd1', date: '2026-12-10', start: '18:00', dur: 60, goalId: 'fizyka', title: '', note: '', status: 'planned', actualMin: null, lessonRef: null, source: 'auto' }] };
  s.meta.lastBackup = '2026-12-01T08:00:00.000Z';
  return s;
}

test('eksport, a potem import kopii daje identyczne dane', () => {
  const s = richState();
  const text = exportState(s, NOW);
  const back = importState(text, NOW);
  assert.deepEqual(back, s);
  // i drugi obieg też jest identyczny (idempotencja)
  assert.deepEqual(importState(exportState(back, NOW), NOW), s);
  assert.equal(JSON.parse(text).app, 'plan');
});

test('normalizeState jest idempotentny dla stanu domyślnego', () => {
  const s = defaultState(NOW);
  assert.deepEqual(normalizeState(s, NOW), s);
});

test('import odrzuca złe pliki z czytelnym komunikatem', () => {
  assert.throws(() => importState('to nie json'), /JSON/);
  assert.throws(() => importState('{"app":"inna","data":{}}'), /kopię zapasową/);
  assert.throws(() => importState(JSON.stringify({ app: 'plan', version: 99, data: { blocks: [], goals: [] } })), /nowszej/);
  assert.throws(() => importState(JSON.stringify({ app: 'plan', version: 1, data: { goals: [] } })), /brakuje/);
});

test('import czyści uszkodzone fragmenty zamiast się wywracać', () => {
  const dirty = { app: 'plan', version: 1, data: {
    goals: [{ name: ' Tylko nazwa ' }, { nope: 1 }],
    blocks: [{ date: 'zła', start: '18:00', dur: 60 }, { date: '2026-12-07', start: '25:99x', dur: 60 },
      { id: 'ok', date: '2026-12-07', start: '18:00', dur: 60, status: 'weird' }],
    settings: { availability: [[{ start: '20:00', end: '19:00' }]], breakMin: 9999 },
  } };
  const s = importState(JSON.stringify(dirty), NOW);
  assert.equal(s.goals.length, 1);
  assert.equal(s.goals[0].name, 'Tylko nazwa');
  assert.equal(s.blocks.length, 1);
  assert.equal(s.blocks[0].status, 'planned');
  assert.equal(s.settings.availability.length, 7);
  assert.deepEqual(s.settings.availability[0], []);
  assert.equal(s.settings.breakMin, 60);
});

test('ścieżka Pythona: 52 lekcje, 6 etapów, komplet pól', () => {
  assert.equal(PYTHON_LESSONS.length, 52);
  assert.deepEqual(PYTHON_LESSONS.map((l) => l.n), Array.from({ length: 52 }, (_, i) => i + 1));
  assert.deepEqual(PYTHON_STAGES.map((s) => [s.from, s.to]), [[1, 8], [9, 18], [19, 28], [29, 40], [41, 46], [47, 52]]);
  for (const l of PYTHON_LESSONS) {
    assert.ok(l.title && l.goal && l.task, `lekcja ${l.n}: brak pól`);
    assert.ok(l.materials.length >= 1 && l.materials.length <= 3, `lekcja ${l.n}: materiały`);
    for (const m of l.materials) assert.match(m.url, /^https:\/\//);
    assert.ok(l.checklist.length >= 2 && l.checklist.length <= 3, `lekcja ${l.n}: checklista`);
    const st = PYTHON_STAGES.find((x) => l.n >= x.from && l.n <= x.to);
    assert.equal(l.stage, st.id);
  }
});

test('postęp etapów: „Etap 2: 3/10”', () => {
  const s = defaultState(NOW);
  for (const id of ['9', '10', '11']) setLessonStatus(s, 'python', id, 'done', '2026-12-01');
  setLessonStatus(s, 'python', '12', 'skipped', '2026-12-01');
  const st = pythonStageProgress(s);
  assert.equal(st.length, 6);
  assert.deepEqual([st[1].done, st[1].total, st[1].skipped], [3, 10, 1]);
  assert.equal(st.reduce((a, x) => a + x.total, 0), 52);
});

test('kolejne lekcje: pomijają ukończone, pominięte i przypisane do bloków', () => {
  const s = richState(); // 1 zrobiona, 2 pominięta, 3 przypisana do planowanego bloku
  assert.equal(pendingLessons(s, 'python')[0].id, '4');
  assert.equal(pendingLessons(s, 'python', 'b2')[0].id, '3'); // edytowany blok może zachować swoją lekcję
  assert.equal(lessonQueues(s).python[0], '4');
  assert.equal(lessonTitle(s, { path: 'python', id: '3' }), 'Lekcja 3: Operatory, f-stringi, metody stringów');
});

test('lista lekcji z wklejonego tekstu: jedna linia = jedna lekcja, postęp przeżywa edycję', () => {
  const s = defaultState(NOW);
  assert.equal(saveCustomList(s, '3d', '1. Interfejs\n\n- Modelowanie bryły\n  \nRzeźbienie'), 3);
  assert.deepEqual(s.paths['3d'].lessons.map((l) => l.title), ['Interfejs', 'Modelowanie bryły', 'Rzeźbienie']);
  const ids = s.paths['3d'].lessons.map((l) => l.id);
  setLessonStatus(s, '3d', ids[1], 'done', '2026-12-08');
  s.blocks.push({ id: 'x', date: '2026-12-09', start: '18:00', dur: 60, goalId: '3d', title: '', note: '', status: 'planned', actualMin: null, lessonRef: { path: '3d', id: ids[2] }, source: 'manual' });
  saveCustomList(s, '3d', 'Nowa pierwsza\nInterfejs\nModelowanie bryły');
  const after = s.paths['3d'].lessons;
  assert.equal(after[2].id, ids[1], 'ta sama lekcja zachowuje id');
  assert.equal(s.paths['3d'].progress[ids[1]].status, 'done');
  assert.equal(s.blocks[0].lessonRef, null, 'usunięta lekcja odpina się od bloku');
});

test('seria dni z nauką i historia tygodni', () => {
  const s = defaultState(NOW);
  const add = (date, goalId = 'fizyka', status = 'done') => s.blocks.push({ id: date + goalId + status, date, start: '18:00', dur: 60, goalId, title: '', note: '', status, actualMin: 60, lessonRef: null, source: 'manual' });
  ['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-07', '2026-12-08'].forEach((d) => add(d));
  add('2026-12-06', 'fizyka', 'planned'); // niezrobiony nie liczy się
  add('2026-12-09', null);                // własny blok nie liczy się
  assert.deepEqual(streak(s, '2026-12-08'), { current: 2, best: 3 });
  assert.equal(streak(s, '2026-12-09').current, 2, 'dzisiaj jeszcze bez nauki nie zeruje serii');
  assert.equal(streak(s, '2026-12-11').current, 0);
  const h = history(s, '2026-12-08');
  assert.equal(h.length, 1);
  assert.equal(h[0].weekStart, '2026-11-30');
  assert.equal(h[0].doneMin, 180);
});

test('bilans „Cele: X h / Dostępne: Y h”', () => {
  const s = defaultState(NOW);
  assert.equal(neededMinutes(s), 240 + 180 + 180 + 120 + 150 + 120 + 120);
  assert.equal(availableMinutes(s, '2026-12-07'), 4 * 210 + 150 + 180 + 120);
  s.blocks.push({ id: 'own', date: '2026-12-07', start: '19:00', dur: 60, goalId: null, title: 'Spotkanie', note: '', status: 'planned', actualMin: null, lessonRef: null, source: 'manual' });
  assert.equal(availableMinutes(s, '2026-12-07'), 4 * 210 + 150 + 180 + 120 - 60);
  s.goals.find((g) => g.id === '3d').active = false;
  assert.equal(neededMinutes(s), 990);
});
