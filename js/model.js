// Model danych: ustawienia domyślne, normalizacja, eksport/import kopii, statystyki.
// Czysty moduł (bez DOM i bez localStorage) – testowany w node.

import { addDays, diffDays, fromMin, isDateStr, toMin, weekDates, weekStart, weekdayIndex } from './dates.js';
import { blockMinutes, freeIntervals, goalProgress, isActiveBlock, targetMinutes, windowsMinutes } from './scheduler.js';
import { PYTHON_LESSONS, PYTHON_STAGES } from '../data/python-path.js';

export const SCHEMA_VERSION = 1;
export const APP_ID = 'plan';

/** Pon … niedz. */
export const DEFAULT_AVAILABILITY = [
  [{ start: '18:00', end: '21:30' }],
  [{ start: '18:00', end: '21:30' }],
  [{ start: '19:00', end: '21:30' }],
  [{ start: '18:00', end: '21:30' }],
  [{ start: '18:00', end: '21:30' }],
  [{ start: '10:00', end: '13:00' }],
  [{ start: '10:00', end: '12:00' }],
];

export const COLORS = [
  '#3b78d8', '#7a5bd0', '#c9488a', '#d9822b', '#2f9e6a',
  '#1f9aa6', '#cf4b45', '#a8901c', '#6b7a8c', '#8a5a3c',
];

export const ICONS = ['⚛️', '📐', '🥐', '🗣️', '🐍', '📈', '🧊', '📚', '✏️', '🧪', '💻', '🎧', '🧠', '🎨', '🏃', '🎹'];

export const EFFORTS = [
  { id: 'hard', label: 'Trudny – wcześniej wieczorem' },
  { id: 'medium', label: 'Średni' },
  { id: 'easy', label: 'Lekki – później wieczorem' },
];

export const PATHS = {
  python: { id: 'python', name: 'Python', builtin: true },
  trading: { id: 'trading', name: 'Trading (kurs)', builtin: false },
  '3d': { id: '3d', name: 'Projektowanie 3D', builtin: false },
};

export const DURATIONS = [30, 45, 60, 75, 90];

export function uid() {
  return Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
}

export function defaultGoals() {
  return [
    { id: 'fizyka', name: 'Fizyka', color: COLORS[0], icon: '⚛️', type: 'hours', target: 4, blockMin: 60, effort: 'hard', path: null, active: true },
    { id: 'matematyka', name: 'Matematyka', color: COLORS[1], icon: '📐', type: 'hours', target: 3, blockMin: 60, effort: 'hard', path: null, active: true },
    { id: 'francuski', name: 'Francuski', color: COLORS[2], icon: '🥐', type: 'hours', target: 3, blockMin: 45, effort: 'easy', path: null, active: true },
    { id: 'angielski', name: 'Angielski', color: COLORS[3], icon: '🗣️', type: 'hours', target: 2, blockMin: 45, effort: 'easy', path: null, active: true },
    { id: 'python', name: 'Python', color: COLORS[4], icon: '🐍', type: 'sessions', target: 2, blockMin: 75, effort: 'hard', path: 'python', active: true },
    { id: 'trading', name: 'Trading (kurs)', color: COLORS[5], icon: '📈', type: 'hours', target: 2, blockMin: 60, effort: 'medium', path: 'trading', active: true },
    { id: '3d', name: 'Projektowanie 3D', color: COLORS[7], icon: '🧊', type: 'hours', target: 2, blockMin: 60, effort: 'medium', path: '3d', active: true },
  ];
}

export function defaultState(nowIso = new Date().toISOString()) {
  return {
    schema: SCHEMA_VERSION,
    settings: { availability: JSON.parse(JSON.stringify(DEFAULT_AVAILABILITY)), breakMin: 10 },
    goals: defaultGoals(),
    blocks: [],
    paths: {
      python: { progress: {}, checks: {} },
      trading: { lessons: [], progress: {} },
      '3d': { lessons: [], progress: {} },
    },
    draft: null,
    meta: { createdAt: nowIso, lastBackup: null },
  };
}

// ---------- normalizacja (też przy imporcie) ----------

const isStr = (v) => typeof v === 'string';
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

function normWindow(w) {
  if (!w || Number.isNaN(toMin(w.start)) || Number.isNaN(toMin(w.end))) return null;
  if (toMin(w.end) <= toMin(w.start)) return null;
  return { start: fromMin(toMin(w.start)), end: fromMin(toMin(w.end)) };
}

export function normalizeBlock(b) {
  if (!b || !isDateStr(b.date) || Number.isNaN(toMin(b.start))) return null;
  const dur = Math.round(num(b.dur, 0));
  if (dur < 5 || dur > 600) return null;
  const status = ['planned', 'done', 'skipped'].includes(b.status) ? b.status : 'planned';
  const ref = b.lessonRef && isStr(b.lessonRef.path) && b.lessonRef.id != null
    ? { path: b.lessonRef.path, id: String(b.lessonRef.id) } : null;
  return {
    id: isStr(b.id) && b.id ? b.id : uid(),
    date: b.date,
    start: fromMin(toMin(b.start)),
    dur,
    goalId: isStr(b.goalId) && b.goalId ? b.goalId : null,
    title: isStr(b.title) ? b.title : '',
    note: isStr(b.note) ? b.note : '',
    status,
    actualMin: status === 'done' ? Math.round(num(b.actualMin, dur)) : null,
    lessonRef: ref,
    source: b.source === 'auto' ? 'auto' : 'manual',
  };
}

function normGoal(g, i) {
  if (!g || !isStr(g.name) || !g.name.trim()) return null;
  const type = g.type === 'sessions' ? 'sessions' : 'hours';
  return {
    id: isStr(g.id) && g.id ? g.id : `cel-${i}-${uid()}`,
    name: g.name.trim(),
    color: isStr(g.color) && /^#[0-9a-fA-F]{6}$/.test(g.color) ? g.color : COLORS[i % COLORS.length],
    icon: isStr(g.icon) && g.icon ? g.icon : '📚',
    type,
    target: Math.max(0, num(g.target, type === 'sessions' ? 2 : 2)),
    blockMin: Math.min(240, Math.max(15, Math.round(num(g.blockMin, 60)))),
    effort: ['hard', 'medium', 'easy'].includes(g.effort) ? g.effort : 'medium',
    path: Object.keys(PATHS).includes(g.path) ? g.path : null,
    active: g.active !== false,
  };
}

function normProgress(p) {
  const out = {};
  for (const [k, v] of Object.entries(p || {})) {
    if (v && (v.status === 'done' || v.status === 'skipped')) {
      out[String(k)] = { status: v.status, date: isDateStr(v.date) ? v.date : null };
    }
  }
  return out;
}

function normList(list) {
  const seen = new Set();
  const out = [];
  for (const l of Array.isArray(list) ? list : []) {
    if (!l || !isStr(l.title) || !l.title.trim()) continue;
    let id = isStr(l.id) && l.id ? l.id : uid();
    while (seen.has(id)) id = uid();
    seen.add(id);
    out.push({ id, title: l.title.trim() });
  }
  return out;
}

/** Doprowadza dowolny (też starszy lub uszkodzony) obiekt do poprawnego stanu. Idempotentna. */
export function normalizeState(raw, nowIso = new Date().toISOString()) {
  const base = defaultState(nowIso);
  if (!raw || typeof raw !== 'object') return base;
  const s = {};
  s.schema = SCHEMA_VERSION;

  const av = raw.settings && Array.isArray(raw.settings.availability) ? raw.settings.availability : base.settings.availability;
  s.settings = {
    availability: Array.from({ length: 7 }, (_, i) =>
      (Array.isArray(av[i]) ? av[i] : []).map(normWindow).filter(Boolean)
        .sort((a, b) => toMin(a.start) - toMin(b.start))),
    breakMin: Math.min(60, Math.max(0, Math.round(num(raw.settings && raw.settings.breakMin, 10)))),
  };

  const goals = Array.isArray(raw.goals) ? raw.goals.map(normGoal).filter(Boolean) : base.goals;
  const ids = new Set();
  s.goals = goals.map((g) => { while (ids.has(g.id)) g.id = `${g.id}-${uid()}`; ids.add(g.id); return g; });

  s.blocks = (Array.isArray(raw.blocks) ? raw.blocks : []).map(normalizeBlock).filter(Boolean);
  const bids = new Set();
  for (const b of s.blocks) { while (bids.has(b.id)) b.id = uid(); bids.add(b.id); }

  const rp = raw.paths || {};
  const checks = {};
  for (const [k, v] of Object.entries((rp.python && rp.python.checks) || {})) {
    if (Array.isArray(v)) checks[String(k)] = v.map(Boolean);
  }
  s.paths = {
    python: { progress: normProgress(rp.python && rp.python.progress), checks },
    trading: { lessons: normList(rp.trading && rp.trading.lessons), progress: normProgress(rp.trading && rp.trading.progress) },
    '3d': { lessons: normList(rp['3d'] && rp['3d'].lessons), progress: normProgress(rp['3d'] && rp['3d'].progress) },
  };

  const d = raw.draft;
  s.draft = d && isDateStr(d.weekStart) && Array.isArray(d.blocks)
    ? {
      weekStart: d.weekStart,
      createdAt: isStr(d.createdAt) ? d.createdAt : nowIso,
      blocks: d.blocks.map(normalizeBlock).filter(Boolean),
      missing: (Array.isArray(d.missing) ? d.missing : [])
        .filter((m) => m && isStr(m.goalId)).map((m) => ({ goalId: m.goalId, minutes: Math.round(num(m.minutes, 0)) })),
    }
    : null;

  s.meta = {
    createdAt: isStr(raw.meta && raw.meta.createdAt) ? raw.meta.createdAt : nowIso,
    lastBackup: isStr(raw.meta && raw.meta.lastBackup) ? raw.meta.lastBackup : null,
  };
  return s;
}

// ---------- kopia zapasowa ----------

export function exportState(state, nowIso = new Date().toISOString()) {
  return JSON.stringify({ app: APP_ID, version: SCHEMA_VERSION, exportedAt: nowIso, data: state }, null, 2);
}

/** Zwraca stan albo rzuca Error z polskim komunikatem. */
export function importState(text, nowIso = new Date().toISOString()) {
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new Error('To nie jest poprawny plik JSON.'); }
  if (!parsed || parsed.app !== APP_ID || typeof parsed.data !== 'object' || parsed.data === null) {
    throw new Error('To nie wygląda na kopię zapasową aplikacji Plan.');
  }
  if (typeof parsed.version === 'number' && parsed.version > SCHEMA_VERSION) {
    throw new Error('Kopia pochodzi z nowszej wersji aplikacji. Zaktualizuj aplikację i spróbuj ponownie.');
  }
  if (!Array.isArray(parsed.data.blocks) || !Array.isArray(parsed.data.goals)) {
    throw new Error('W kopii brakuje celów lub bloków.');
  }
  return normalizeState(parsed.data, nowIso);
}

// ---------- ścieżki i lekcje ----------

const PY_BY_ID = new Map(PYTHON_LESSONS.map((l) => [String(l.n), l]));

export { PYTHON_LESSONS, PYTHON_STAGES };

export function pythonLesson(id) {
  return PY_BY_ID.get(String(id)) || null;
}

/** Lekcje ścieżki jako [{id, title}] w kolejności. */
export function getLessons(state, path) {
  if (path === 'python') return PYTHON_LESSONS.map((l) => ({ id: String(l.n), title: l.title, n: l.n, stage: l.stage }));
  return state.paths[path] ? state.paths[path].lessons : [];
}

export function lessonProgress(state, path) {
  return state.paths[path] ? state.paths[path].progress : {};
}

export function lessonTitle(state, ref) {
  if (!ref) return '';
  if (ref.path === 'python') {
    const l = pythonLesson(ref.id);
    return l ? `Lekcja ${l.n}: ${l.title}` : '';
  }
  const l = getLessons(state, ref.path).find((x) => x.id === ref.id);
  return l ? l.title : '';
}

/** Id lekcji ścieżki przypisanych do aktywnych (zaplanowanych) bloków. */
export function assignedLessonIds(state, path, exceptBlockId = null) {
  const set = new Set();
  for (const b of state.blocks) {
    if (b.id === exceptBlockId) continue;
    if (b.status === 'planned' && b.lessonRef && b.lessonRef.path === path) set.add(b.lessonRef.id);
  }
  return set;
}

/** Nieukończone i nieprzypisane lekcje ścieżki, w kolejności. */
export function pendingLessons(state, path, exceptBlockId = null) {
  const prog = lessonProgress(state, path);
  const used = assignedLessonIds(state, path, exceptBlockId);
  return getLessons(state, path).filter((l) => !prog[l.id] && !used.has(l.id));
}

export function lessonQueues(state) {
  const q = {};
  for (const p of Object.keys(PATHS)) q[p] = pendingLessons(state, p).map((l) => l.id);
  return q;
}

export function setLessonStatus(state, path, id, status, date) {
  const prog = state.paths[path].progress;
  if (!status) delete prog[id];
  else prog[id] = { status, date };
}

/** Postęp etapów Pythona: [{stage, title, done, total, skipped}] */
export function pythonStageProgress(state) {
  const prog = lessonProgress(state, 'python');
  return PYTHON_STAGES.map((st) => {
    const lessons = PYTHON_LESSONS.filter((l) => l.stage === st.id);
    return {
      ...st,
      total: lessons.length,
      done: lessons.filter((l) => prog[String(l.n)] && prog[String(l.n)].status === 'done').length,
      skipped: lessons.filter((l) => prog[String(l.n)] && prog[String(l.n)].status === 'skipped').length,
    };
  });
}

/**
 * Zapisuje listę lekcji wklejoną przez użytkownika (jedna linia = jedna lekcja).
 * Lekcje o tym samym tytule zachowują id, więc i postęp.
 */
export function saveCustomList(state, path, text) {
  const titles = text.split(/\r?\n/).map((l) => l.trim().replace(/^(?:[-*•]\s+|\d+[.)]\s+)/, '').trim()).filter(Boolean);
  const old = state.paths[path].lessons;
  const pool = new Map();
  for (const l of old) { if (!pool.has(l.title)) pool.set(l.title, []); pool.get(l.title).push(l.id); }
  const next = titles.map((title) => {
    const ids = pool.get(title);
    return { id: ids && ids.length ? ids.shift() : uid(), title };
  });
  const keep = new Set(next.map((l) => l.id));
  state.paths[path].lessons = next;
  for (const id of Object.keys(state.paths[path].progress)) if (!keep.has(id)) delete state.paths[path].progress[id];
  for (const b of state.blocks) {
    if (b.lessonRef && b.lessonRef.path === path && !keep.has(b.lessonRef.id)) b.lessonRef = null;
  }
  return next.length;
}

// ---------- statystyki ----------

export function activeGoals(state) {
  return state.goals.filter((g) => g.active);
}

/** Cele w godzinach (suma tygodniowa aktywnych celów). */
export function neededMinutes(state) {
  return activeGoals(state).reduce((s, g) => s + targetMinutes(g), 0);
}

/** Dostępne minuty w tygodniu po odjęciu własnych bloków (bez celu), które wpadają w okna. */
export function availableMinutes(state, ws) {
  let total = 0;
  for (const d of weekDates(ws)) {
    const windows = state.settings.availability[weekdayIndex(d)];
    const own = state.blocks.filter((b) => b.date === d && !b.goalId && isActiveBlock(b));
    const free = freeIntervals(windows, own.map((b) => ({ ...b })), 0, 0);
    total += free.reduce((s, [a, b]) => s + (b - a), 0);
  }
  return total;
}

export function totalWindowMinutes(state, ws) {
  return weekDates(ws).reduce((s, d) => s + windowsMinutes(state.settings.availability[weekdayIndex(d)]), 0);
}

export function weekSummary(state, ws, today) {
  const rows = activeGoals(state).map((g) => ({ goal: g, ...goalProgress(g, state.blocks, ws, today) }));
  return {
    rows,
    needed: neededMinutes(state),
    available: availableMinutes(state, ws),
    done: rows.reduce((s, r) => s + r.doneMin, 0),
    planned: rows.reduce((s, r) => s + r.plannedMin, 0),
  };
}

/** Dni z nauką = dni z co najmniej jednym zrobionym blokiem celu (nie własnym). */
export function studyDays(state) {
  return new Set(state.blocks.filter((b) => b.status === 'done' && b.goalId).map((b) => b.date));
}

export function streak(state, today) {
  const days = studyDays(state);
  let cur = 0;
  let d = days.has(today) ? today : addDays(today, -1);
  while (days.has(d)) { cur += 1; d = addDays(d, -1); }
  const sorted = [...days].sort();
  let best = 0, run = 0, prev = null;
  for (const x of sorted) {
    run = prev && diffDays(x, prev) === 1 ? run + 1 : 1;
    if (run > best) best = run;
    prev = x;
  }
  return { current: cur, best };
}

/** Poprzednie tygodnie z jakąkolwiek zrobioną nauką (od najnowszego). */
export function history(state, today, limit = 12) {
  const cur = weekStart(today);
  const byWeek = new Map();
  for (const b of state.blocks) {
    if (b.status !== 'done') continue;
    const ws = weekStart(b.date);
    if (ws >= cur) continue;
    if (!byWeek.has(ws)) byWeek.set(ws, []);
    byWeek.get(ws).push(b);
  }
  return [...byWeek.keys()].sort().reverse().slice(0, limit).map((ws) => {
    const blocks = byWeek.get(ws);
    const per = new Map();
    for (const b of blocks) {
      const key = b.goalId || '';
      per.set(key, (per.get(key) || 0) + blockMinutes(b));
    }
    return {
      weekStart: ws,
      doneMin: blocks.reduce((s, b) => s + blockMinutes(b), 0),
      targetMin: neededMinutes(state),
      perGoal: [...per.entries()].map(([goalId, minutes]) => ({ goalId: goalId || null, minutes })),
    };
  });
}

// ---------- pomocnicze dla widoków ----------

export const NEUTRAL_COLOR = '#6b7a8c';

/** Nazwa, kolor i ikona bloku (cel albo blok własny). */
export function blockInfo(state, b) {
  const g = b.goalId ? state.goals.find((x) => x.id === b.goalId) : null;
  return g
    ? { name: g.name, color: g.color, icon: g.icon, goal: g }
    : { name: b.title || 'Własny blok', color: NEUTRAL_COLOR, icon: '📌', goal: null };
}

export const blockEndMin = (b) => toMin(b.start) + b.dur;

export function timeRange(b) {
  return `${b.start}–${fromMin(blockEndMin(b))}`;
}

/** Zbiera aktywne bloki dnia posortowane po godzinie. */
export function blocksOn(state, date) {
  return state.blocks.filter((b) => b.date === date).sort((a, b) => toMin(a.start) - toMin(b.start));
}

/** Przypisuje kolejne wolne lekcje blokom (w kolejności dat) – dla celów powiązanych ze ścieżką. */
export function reassignLessons(state, blocks) {
  for (const path of Object.keys(PATHS)) {
    const mine = blocks.filter((b) => {
      const g = state.goals.find((x) => x.id === b.goalId);
      return g && g.path === path;
    }).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
    if (!mine.length) continue;
    for (const b of mine) b.lessonRef = null;
    const queue = pendingLessons(state, path);
    mine.forEach((b, i) => { if (queue[i]) b.lessonRef = { path, id: queue[i].id }; });
  }
}

/** Etykieta lekcji do list wyboru. */
export function lessonOptionLabel(l) {
  return l.n ? `${l.n}. ${l.title}` : l.title;
}
