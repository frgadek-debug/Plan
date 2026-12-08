// Algorytm „Zaplanuj resztę tygodnia”. Czysty moduł – bez DOM, bez dostępu do pamięci
// przeglądarki, bez Date.now(); wszystko, czego potrzebuje, dostaje w argumentach,
// więc daje się go testować w node (node --test).
//
// Bloki to obiekty: { id, date:'RRRR-MM-DD', start:'GG:MM', dur:minuty, goalId|null,
//   status:'planned'|'done'|'skipped', actualMin?, lessonRef?:{path,id}, … }
// Dostępność: tablica 7 elementów (pon = 0 … niedz = 6), każdy to lista okien
//   { start:'GG:MM', end:'GG:MM' }.

import { diffDays, toMin, fromMin, weekDates, weekdayIndex } from './dates.js';

export const STEP = 5;               // wszystkie godziny i długości w krokach co 5 min
export const MIN_BLOCK = 45;         // zwykłe bloki: 45–90 min
export const MAX_BLOCK = 90;
export const SHRINK_FLOOR = 30;      // do tylu minut wolno skrócić blok, gdy się nie mieści
export const IGNORE_BELOW = 15;      // krótszych końcówek nie dzielimy na osobne bloki
export const REPORT_MIN = 10;        // braki od 10 min pokazujemy użytkownikowi

const EFFORT_RANK = { hard: 0, medium: 1, easy: 2 };

// ---------- pomocnicze ----------

export const isActiveBlock = (b) => b.status !== 'skipped';

/** Ile minut „liczy się” blok: zrobiony – faktyczny czas, reszta – długość planowana. */
export const blockMinutes = (b) => (b.status === 'done' ? (b.actualMin ?? b.dur) : b.dur);

export function targetMinutes(goal) {
  return goal.type === 'sessions'
    ? Math.round(goal.target) * goal.blockMin
    : Math.round(goal.target * 60);
}

const roundUp = (n, step = STEP) => Math.ceil(n / step) * step;
const roundDown = (n, step = STEP) => Math.floor(n / step) * step;
const roundNear = (n, step = STEP) => Math.round(n / step) * step;

function mergeIntervals(list) {
  const sorted = list.map(([a, b]) => [a, b]).sort((x, y) => x[0] - y[0]);
  const out = [];
  for (const iv of sorted) {
    const last = out[out.length - 1];
    if (last && iv[0] <= last[1]) last[1] = Math.max(last[1], iv[1]);
    else out.push(iv);
  }
  return out;
}

function cutInterval(free, a, b) {
  const out = [];
  for (const [x, y] of free) {
    if (b <= x || a >= y) { out.push([x, y]); continue; }
    if (a > x) out.push([x, a]);
    if (b < y) out.push([b, y]);
  }
  return out;
}

/**
 * Wolne przedziały [od, do) w minutach: okna dostępności minus istniejące bloki
 * (każdy z zapasem na przerwę po obu stronach), przycięte do `from`.
 */
export function freeIntervals(windows, blocks, breakMin, from = 0) {
  let free = mergeIntervals(
    (windows || []).map((w) => [toMin(w.start), toMin(w.end)]).filter(([a, b]) => b > a),
  );
  for (const b of blocks || []) {
    if (!isActiveBlock(b)) continue;
    const s = toMin(b.start);
    if (Number.isNaN(s)) continue;
    free = cutInterval(free, s - breakMin, s + b.dur + breakMin);
  }
  if (from > 0) free = free.map(([a, b]) => [Math.max(a, from), b]).filter(([a, b]) => b > a);
  return free;
}

/** Początek pierwszego wolnego miejsca na blok o długości `dur` (minuty) albo null. */
export function findFirstFreeStart(windows, blocks, dur, breakMin, from = 0) {
  for (const [a, b] of freeIntervals(windows, blocks, breakMin, from)) {
    if (b - a >= dur) return a;
  }
  return null;
}

/** Suma minut dostępności w dniu (po odjęciu bloków własnych, jeśli podano). */
export function windowsMinutes(windows) {
  return mergeIntervals(
    (windows || []).map((w) => [toMin(w.start), toMin(w.end)]).filter(([a, b]) => b > a),
  ).reduce((s, [a, b]) => s + (b - a), 0);
}

/** Czy dwa bloki w tym samym dniu nakładają się (bez przerw). */
export function overlaps(a, b) {
  if (a.date !== b.date) return false;
  const as = toMin(a.start), bs = toMin(b.start);
  return as < bs + b.dur && bs < as + a.dur;
}

// ---------- postęp celu w tygodniu ----------

/**
 * Zrobione / zaplanowane dla celu w tygodniu `ws`.
 * `today` – bieżąca data; zaplanowane = bloki „planned” od dziś wzwyż,
 * zaległe = „planned” z przeszłości, których nie rozliczono.
 */
export function goalProgress(goal, blocks, ws, today) {
  const dates = new Set(weekDates(ws));
  const mine = blocks.filter((b) => b.goalId === goal.id && dates.has(b.date));
  let doneMin = 0, plannedMin = 0, overdueMin = 0, doneCount = 0, plannedCount = 0;
  for (const b of mine) {
    if (b.status === 'done') { doneMin += blockMinutes(b); doneCount += 1; }
    else if (b.status === 'planned') {
      if (b.date >= today) { plannedMin += b.dur; plannedCount += 1; }
      else overdueMin += b.dur;
    }
  }
  const targetMin = targetMinutes(goal);
  const needMin = goal.type === 'sessions'
    ? Math.max(0, Math.round(goal.target) - doneCount - plannedCount) * goal.blockMin
    : Math.max(0, targetMin - doneMin - plannedMin);
  return { doneMin, plannedMin, overdueMin, doneCount, plannedCount, targetMin, needMin };
}

// ---------- dzielenie braków na bloki ----------

/** Rozbija brakujący czas celu na listę długości bloków (max `maxDays`, bo raz dziennie). */
export function chunkNeed(goal, needMin, maxDays) {
  if (maxDays <= 0 || needMin < IGNORE_BELOW) return [];
  const L = goal.blockMin;

  if (goal.type === 'sessions') {
    const n = Math.min(maxDays, Math.round(needMin / L));
    return Array.from({ length: n }, () => L);
  }

  const need = roundNear(needMin);
  const lo = Math.min(MIN_BLOCK, L);
  const hi = Math.max(MAX_BLOCK, L);
  let bestN = 0, bestScore = Infinity;
  for (let n = 1; n <= maxDays; n++) {
    const len = need / n;
    if (len < lo || len > hi) continue;
    const score = Math.abs(len - L);
    if (score < bestScore) { bestScore = score; bestN = n; }
  }
  if (bestN === 0) {
    if (need < lo) bestN = 1;                       // końcówka: jeden krótki blok
    else bestN = maxDays;                           // za mało dni: bloki maksymalnie długie
  }
  const cap = bestN * hi;
  const total = Math.min(need, cap);
  const base = roundDown(total / bestN);
  let extra = Math.round((total - base * bestN) / STEP);
  const lens = [];
  for (let i = 0; i < bestN; i++) {
    let len = base;
    if (extra > 0) { len += STEP; extra -= 1; }
    lens.push(len);
  }
  return lens.filter((l) => l >= IGNORE_BELOW);
}

// ---------- układanie dnia ----------

/** Ułóż zadania w lukach: trudniejsze wcześniej; jeśli się nie da – według długości. */
function packDay(gaps, tasks, breakMin) {
  const sorters = [
    (a, b) => a.rank - b.rank || a.goalIdx - b.goalIdx || b.dur - a.dur,
    (a, b) => b.dur - a.dur || a.rank - b.rank || a.goalIdx - b.goalIdx,
  ];
  for (const sorter of sorters) {
    const g = gaps.map(([a, b]) => [a, b]);
    const out = [];
    let ok = true;
    for (const t of [...tasks].sort(sorter)) {
      const i = g.findIndex(([a, b]) => b - a >= t.dur);
      if (i < 0) { ok = false; break; }
      out.push({ task: t, start: g[i][0] });
      g[i][0] += t.dur + breakMin;
    }
    if (ok) return out;
  }
  return null;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, rng) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Główna funkcja. Zwraca propozycję (szkic) – nigdy nie zmienia istniejących bloków.
 *
 * @param {object} p
 * @param {string} p.weekStart       poniedziałek planowanego tygodnia
 * @param {{date:string,minutes:number}} p.now  „teraz” (Europe/Warsaw)
 * @param {Array}  p.availability    7 list okien (pon…niedz)
 * @param {Array}  p.goals           cele (nieaktywne są pomijane)
 * @param {Array}  p.blocks          wszystkie istniejące bloki
 * @param {object} [p.lessonQueues]  { [path]: [lessonId, …] } – następne nieukończone, wolne lekcje
 * @param {number} [p.breakMin=10]
 * @param {number} [p.seed=1]
 * @param {number} [p.iterations=160]
 * @returns {{blocks:Array, missing:Array<{goalId:string,minutes:number}>, plannedMinutes:number}}
 */
export function planWeek(p) {
  const {
    weekStart: ws, now, availability, goals, blocks,
    lessonQueues = {}, breakMin = 10, seed = 1, iterations = 160,
  } = p;

  const allDates = weekDates(ws);
  const days = allDates.filter((d) => d >= now.date);
  const empty = { blocks: [], missing: [], plannedMinutes: 0 };
  if (days.length === 0) return empty;

  const activeGoals = goals.filter((g) => g.active !== false);
  const goalIdx = new Map(activeGoals.map((g, i) => [g.id, i]));
  const weekBlocks = blocks.filter((b) => allDates.includes(b.date));

  // wolne luki w każdym dniu (po odjęciu istniejących bloków i przerw)
  const dayGaps = {};
  const dayCap = {};
  for (const d of days) {
    const dayBlocks = blocks.filter((b) => b.date === d);
    const from = d === now.date ? roundUp(now.minutes) : 0;
    dayGaps[d] = freeIntervals(availability[weekdayIndex(d)], dayBlocks, breakMin, from);
    dayCap[d] = dayGaps[d].reduce((s, [a, b]) => s + (b - a), 0);
  }
  const usableDays = days.filter((d) => dayCap[d] > 0);

  // istniejące dni każdego celu (planowane i zrobione) – raz dziennie
  const existingDays = new Map();
  for (const g of activeGoals) {
    existingDays.set(g.id, new Set(weekBlocks.filter((b) => b.goalId === g.id && isActiveBlock(b)).map((b) => b.date)));
  }

  // zapotrzebowanie i podział na bloki
  const plans = activeGoals.map((g) => {
    const prog = goalProgress(g, blocks, ws, now.date);
    const freeDays = usableDays.filter((d) => !existingDays.get(g.id).has(d)).length;
    const lens = chunkNeed(g, prog.needMin, freeDays);
    return { goal: g, idx: goalIdx.get(g.id), needMin: prog.needMin, lens, rank: EFFORT_RANK[g.effort] ?? 1 };
  });

  const baseOrder = [...plans].sort((a, b) =>
    (b.goal.type === 'sessions') - (a.goal.type === 'sessions')
    || b.lens.length - a.lens.length
    || a.rank - b.rank
    || a.idx - b.idx);

  function attempt(rng, jitter, order) {
    const dayTasks = Object.fromEntries(days.map((d) => [d, []]));
    const goalDays = new Map(activeGoals.map((g) => [g.id, new Set(existingDays.get(g.id))]));
    // dni z istniejącymi blokami celu liczą się też do odstępów (np. Python zrobiony w poniedziałek)
    let lost = 0;
    let quality = 0;
    const placedBy = new Map(activeGoals.map((g) => [g.id, 0]));

    for (const plan of order) {
      const g = plan.goal;
      for (const want of plan.lens) {
        let chosen = null;
        const floor = Math.min(SHRINK_FLOOR, want);
        for (let len = want; len >= floor && !chosen; len -= STEP) {
          let bestCost = Infinity;
          for (const d of usableDays) {
            if (goalDays.get(g.id).has(d)) continue;
            const task = { goalId: g.id, goalIdx: plan.idx, rank: plan.rank, dur: len };
            if (!packDay(dayGaps[d], [...dayTasks[d], task], breakMin)) continue;
            const used = dayTasks[d].reduce((s, t) => s + t.dur, 0);
            let cost = ((used + len) / dayCap[d]) * 40 + days.indexOf(d) * 3 + rng() * jitter;
            for (const other of goalDays.get(g.id)) {
              if (Math.abs(diffDays(other, d)) === 1) cost += g.type === 'sessions' ? 400 : 25;
            }
            if (cost < bestCost) { bestCost = cost; chosen = { d, task, cost }; }
          }
        }
        if (chosen) {
          dayTasks[chosen.d].push(chosen.task);
          goalDays.get(g.id).add(chosen.d);
          placedBy.set(g.id, placedBy.get(g.id) + chosen.task.dur);
          quality += chosen.cost;
        }
      }
    }
    // Niedobór karzemy tym mocniej, im większą część celu obejmuje – lepiej, żeby każdemu
    // celowi trochę zabrakło, niż żeby jeden cel wypadł z tygodnia w całości.
    for (const plan of plans) {
      const short = Math.max(0, plan.needMin - placedBy.get(plan.goal.id));
      if (short > 0) lost += short * (1 + 3 * short / plan.needMin);
    }
    return { dayTasks, lost, quality, placedBy };
  }

  const rng = mulberry32(seed);
  const baseIdx = new Map(baseOrder.map((pl, i) => [pl.goal.id, i]));
  // „Squeaky wheel”: cel, któremu w poprzedniej próbie zabrakło miejsca, dostaje wyższy priorytet.
  const boost = new Map(plans.map((pl) => [pl.goal.id, 0]));
  const orderByBoost = () => [...baseOrder].sort((a, b) =>
    (b.goal.type === 'sessions') - (a.goal.type === 'sessions')
    || boost.get(b.goal.id) - boost.get(a.goal.id)
    || baseIdx.get(a.goal.id) - baseIdx.get(b.goal.id));

  let best = attempt(mulberry32(seed), 0, baseOrder);
  for (let i = 0; i < iterations; i++) {
    const order = i % 5 === 4 ? shuffle(baseOrder, rng) : orderByBoost();
    const cand = attempt(rng, i % 5 === 4 ? 25 : 10, order);
    for (const pl of plans) {
      const short = Math.max(0, pl.needMin - cand.placedBy.get(pl.goal.id));
      if (pl.needMin > 0) boost.set(pl.goal.id, boost.get(pl.goal.id) + (short / pl.needMin) * (0.5 + rng()));
    }
    if (cand.lost < best.lost - 1e-9 || (Math.abs(cand.lost - best.lost) < 1e-9 && cand.quality < best.quality)) best = cand;
  }

  // zamiana zadań na konkretne bloki
  const out = [];
  for (const d of days) {
    if (best.dayTasks[d].length === 0) continue;
    const placed = packDay(dayGaps[d], best.dayTasks[d], breakMin);
    for (const { task, start } of placed) {
      out.push({ date: d, start: fromMin(start), dur: task.dur, goalId: task.goalId, lessonRef: null, source: 'auto' });
    }
  }
  out.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));

  // lekcje: kolejne nieukończone, w kolejności dat
  for (const g of activeGoals) {
    const queue = lessonQueues[g.path];
    if (!g.path || !queue || queue.length === 0) continue;
    let i = 0;
    for (const b of out) {
      if (b.goalId === g.id && i < queue.length) b.lessonRef = { path: g.path, id: queue[i++] };
    }
  }

  const missing = [];
  for (const plan of plans) {
    const minutes = plan.needMin - best.placedBy.get(plan.goal.id);
    if (minutes >= REPORT_MIN) missing.push({ goalId: plan.goal.id, minutes });
  }
  return { blocks: out, missing, plannedMinutes: out.reduce((s, b) => s + b.dur, 0) };
}
