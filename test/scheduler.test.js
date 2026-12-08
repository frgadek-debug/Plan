import test from 'node:test';
import assert from 'node:assert/strict';
import { planWeek, freeIntervals, findFirstFreeStart, chunkNeed, goalProgress, overlaps } from '../js/scheduler.js';
import { DEFAULT_AVAILABILITY, defaultGoals } from '../js/model.js';
import { toMin, weekdayIndex, diffDays, weekDates } from '../js/dates.js';

const WS = '2026-12-07'; // poniedziałek
const avail = () => JSON.parse(JSON.stringify(DEFAULT_AVAILABILITY));
const START_OF_WEEK = { date: WS, minutes: 8 * 60 };
const BREAK = 10;

const lessonQueues = () => ({
  python: Array.from({ length: 52 }, (_, i) => String(i + 1)),
  trading: ['t1', 't2', 't3'],
  '3d': [],
});

function plan(over = {}) {
  return planWeek({
    weekStart: WS, now: START_OF_WEEK, availability: avail(), goals: defaultGoals(),
    blocks: [], lessonQueues: lessonQueues(), breakMin: BREAK, ...over,
  });
}

function manual(id, date, start, dur, goalId = null, extra = {}) {
  return { id, date, start, dur, goalId, title: goalId ? '' : 'Spotkanie', note: '', status: 'planned', actualMin: null, lessonRef: null, source: 'manual', ...extra };
}

/** Wspólne asercje poprawności planu. */
function assertValid(result, { availability = avail(), existing = [], now = START_OF_WEEK } = {}) {
  const all = [...existing, ...result.blocks].filter((b) => b.status !== 'skipped');
  // mieszczą się w dostępności
  for (const b of result.blocks) {
    const wins = availability[weekdayIndex(b.date)];
    const s = toMin(b.start), e = s + b.dur;
    assert.ok(wins.some((w) => s >= toMin(w.start) && e <= toMin(w.end)), `blok ${b.goalId} ${b.date} ${b.start}+${b.dur} poza dostępnością`);
    if (b.date === now.date) assert.ok(s >= now.minutes, 'blok w przeszłości');
    assert.ok(b.dur >= 15 && b.dur % 5 === 0);
  }
  // nie nakładają się i zachowują przerwę
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      if (all[i].date !== all[j].date) continue;
      const a = all[i], b = all[j];
      const as = toMin(a.start), bs = toMin(b.start);
      const gap = as < bs ? bs - (as + a.dur) : as - (bs + b.dur);
      assert.ok(!overlaps(a, b), 'nakładanie');
      if (result.blocks.includes(a) || result.blocks.includes(b)) assert.ok(gap >= BREAK, `przerwa ${gap} min`);
    }
  }
  // raz dziennie na cel
  const seen = new Set();
  for (const b of all.filter((x) => x.goalId)) {
    const k = `${b.goalId}|${b.date}`;
    assert.ok(!seen.has(k), `cel ${b.goalId} dwa razy ${b.date}`);
    seen.add(k);
  }
}

test('pełny tydzień z ustawieniami domyślnymi: wszystko się mieści i jest poprawne', () => {
  const r = plan();
  assertValid(r);
  // Domyślny tydzień jest bardzo ciasny (19 bloków na 19 miejsc) – wolno zabraknąć kilku minut,
  // ale nie więcej niż 10 na cel, i nic nie może być „zgubione po cichu” powyżej tej granicy.
  assert.deepEqual(r.missing, [], 'braki: ' + JSON.stringify(r.missing));
  let planned = 0, wanted = 0;
  for (const g of defaultGoals()) {
    const total = r.blocks.filter((b) => b.goalId === g.id).reduce((s, b) => s + b.dur, 0);
    const want = g.type === 'sessions' ? g.target * g.blockMin : g.target * 60;
    assert.ok(total <= want && want - total < 10, `${g.name}: ${total} zamiast ${want}`);
    planned += total; wanted += want;
  }
  assert.ok(wanted - planned <= 10, `brakuje ${wanted - planned} min`);
});

test('każdy cel jest rozłożony na co najmniej 2 różne dni', () => {
  const r = plan();
  for (const g of defaultGoals()) {
    const days = new Set(r.blocks.filter((b) => b.goalId === g.id).map((b) => b.date));
    assert.ok(days.size >= 2, `${g.name} tylko w ${days.size} dniu`);
  }
});

test('Python: dwie sesje w dni nie po sobie', () => {
  const r = plan();
  const py = r.blocks.filter((b) => b.goalId === 'python').map((b) => b.date).sort();
  assert.equal(py.length, 2);
  assert.ok(Math.abs(diffDays(py[1], py[0])) >= 2, `Python w ${py.join(' i ')}`);
});

test('Python po sesji zrobionej w poniedziałek nie ląduje we wtorek', () => {
  const done = manual('p1', '2026-12-07', '18:00', 75, 'python', { status: 'done', actualMin: 75 });
  const r = plan({ blocks: [done] });
  assertValid(r, { existing: [done] });
  const py = r.blocks.filter((b) => b.goalId === 'python');
  assert.equal(py.length, 1);
  assert.ok(diffDays(py[0].date, '2026-12-07') >= 2);
});

test('każda sesja Pythona dostaje kolejną lekcję w kolejności dat', () => {
  const r = plan();
  const py = r.blocks.filter((b) => b.goalId === 'python');
  assert.deepEqual(py.map((b) => b.lessonRef), [{ path: 'python', id: '1' }, { path: 'python', id: '2' }]);
  const tr = r.blocks.filter((b) => b.goalId === 'trading');
  assert.deepEqual(tr.map((b) => b.lessonRef.id), ['t1', 't2']);
  const d3 = r.blocks.filter((b) => b.goalId === '3d');
  assert.ok(d3.every((b) => b.lessonRef === null), 'brak listy 3D = brak lekcji');
});

test('ręcznie dodane bloki zostają nienaruszone i nic się na nie nie nakłada', () => {
  const existing = [
    manual('m1', '2026-12-07', '18:00', 60, 'fizyka'),
    manual('m2', '2026-12-08', '19:00', 90, null),
    manual('m3', '2026-12-10', '18:30', 45, 'francuski'),
  ];
  const snapshot = JSON.parse(JSON.stringify(existing));
  const r = plan({ blocks: existing });
  assert.deepEqual(existing, snapshot, 'wejście nie może być zmieniane');
  assertValid(r, { existing });
  assert.ok(r.blocks.every((b) => b.source === 'auto'));
  // Fizyka 4 h – jedna godzina już zaplanowana ręcznie, szkic dokłada resztę
  const fiz = r.blocks.filter((b) => b.goalId === 'fizyka').reduce((s, b) => s + b.dur, 0);
  assert.ok(fiz <= 180 && fiz >= 150, `fizyka ${fiz}`); // ręczne bloki zajęły część i tak ciasnego tygodnia
  assert.ok(!r.blocks.some((b) => b.goalId === 'fizyka' && b.date === '2026-12-07'), 'Fizyka już jest w poniedziałek');
});

test('blok własny (bez celu) zajmuje czas, a pominięty blok go zwalnia', () => {
  const busy = manual('b1', '2026-12-09', '19:00', 150, null); // cała środa
  const r1 = plan({ blocks: [busy] });
  assert.ok(!r1.blocks.some((b) => b.date === '2026-12-09'), 'środa zajęta');
  assertValid(r1, { existing: [busy] });

  const skipped = { ...busy, status: 'skipped' };
  const r2 = plan({ blocks: [skipped] });
  assertValid(r2, { existing: [skipped] });
  assert.ok(r2.blocks.some((b) => b.date === '2026-12-09'), 'po pominięciu środa jest wolna');
});

test('zrobione bloki zmniejszają brakujący czas (liczy się faktyczny czas)', () => {
  const done = [
    manual('d1', '2026-12-07', '18:00', 60, 'fizyka', { status: 'done', actualMin: 90 }),
    manual('d2', '2026-12-08', '18:00', 60, 'matematyka', { status: 'done', actualMin: 60 }),
  ];
  const r = plan({ blocks: done, now: { date: '2026-12-09', minutes: 8 * 60 } });
  assertValid(r, { existing: done, now: { date: '2026-12-09', minutes: 8 * 60 } });
  const sum = (id) => r.blocks.filter((b) => b.goalId === id).reduce((s, b) => s + b.dur, 0);
  assert.ok(sum('fizyka') <= 150 && sum('fizyka') >= 140);        // 240 − 90 (±krótka końcówka)
  assert.ok(sum('matematyka') <= 120 && sum('matematyka') >= 110); // 180 − 60
});

test('w środku tygodnia: nic w przeszłości, tylko od „teraz”', () => {
  const now = { date: '2026-12-09', minutes: 20 * 60 + 3 }; // środa 20:03
  const r = plan({ now });
  assertValid(r, { now });
  assert.ok(r.blocks.every((b) => b.date >= '2026-12-09'));
  const wed = r.blocks.filter((b) => b.date === '2026-12-09');
  assert.ok(wed.every((b) => toMin(b.start) >= 20 * 60 + 5));
});

test('za mało miejsca: planuje, ile się da, i pokazuje braki', () => {
  const now = { date: '2026-12-12', minutes: 8 * 60 }; // sobota rano – zostają sob i niedz (300 min)
  const r = plan({ now });
  assertValid(r, { now });
  assert.ok(r.blocks.length > 0);
  assert.ok(r.plannedMinutes <= 300);
  assert.ok(r.missing.length > 0);
  const missingTotal = r.missing.reduce((s, m) => s + m.minutes, 0);
  assert.ok(missingTotal > 600, `brakuje ${missingTotal}`);
  assert.ok(r.blocks.every((b) => b.date >= '2026-12-12'));
});

test('zmniejszona dostępność: braki raportowane, plan nadal poprawny', () => {
  const a = avail();
  for (let i = 0; i < 5; i++) a[i] = [{ start: '19:00', end: '20:30' }];
  const r = plan({ availability: a });
  assertValid(r, { availability: a });
  assert.ok(r.missing.length > 0);
  const planned = r.blocks.reduce((s, b) => s + b.dur, 0);
  const missing = r.missing.reduce((s, m) => s + m.minutes, 0);
  assert.ok(planned + missing >= 1100 - 20, 'planowane + brakujące ≈ suma celów');
});

test('trudne rzeczy wcześniej wieczorem, języki później', () => {
  const r = plan();
  const rank = { fizyka: 0, matematyka: 0, python: 0, trading: 1, '3d': 1, francuski: 2, angielski: 2 };
  let violations = 0, pairs = 0;
  for (const d of weekDates(WS)) {
    const day = r.blocks.filter((b) => b.date === d).sort((a, b) => a.start.localeCompare(b.start));
    for (let i = 0; i < day.length; i++) for (let j = i + 1; j < day.length; j++) {
      pairs++;
      if (rank[day[i].goalId] > rank[day[j].goalId]) violations++;
    }
  }
  assert.ok(pairs > 0);
  assert.ok(violations / pairs < 0.15, `kolejność złamana w ${violations}/${pairs} parach`);
});

test('wynik jest deterministyczny', () => {
  assert.deepEqual(plan(), plan());
});

test('tydzień z przeszłości: pusty szkic', () => {
  const r = plan({ now: { date: '2026-12-21', minutes: 600 } });
  assert.deepEqual(r, { blocks: [], missing: [], plannedMinutes: 0 });
});

test('przyszły tydzień: planuje cały tydzień', () => {
  const ws = '2026-12-14';
  const r = planWeek({ weekStart: ws, now: { date: '2026-12-08', minutes: 600 }, availability: avail(), goals: defaultGoals(), blocks: [], lessonQueues: lessonQueues(), breakMin: BREAK });
  assertValid(r, { now: { date: '2026-12-08', minutes: 600 } });
  assert.deepEqual(r.missing, []);
  assert.ok(r.blocks.every((b) => weekDates(ws).includes(b.date)));
});

test('cele nieaktywne są pomijane', () => {
  const goals = defaultGoals();
  goals.find((g) => g.id === '3d').active = false;
  const r = plan({ goals });
  assert.ok(!r.blocks.some((b) => b.goalId === '3d'));
});

test('lekcje już przypisane do bloków nie trafiają do kolejki (kolejka z zewnątrz)', () => {
  const q = lessonQueues();
  q.python = q.python.slice(3); // lekcje 1–3 zajęte
  const r = plan({ lessonQueues: q });
  assert.deepEqual(r.blocks.filter((b) => b.goalId === 'python').map((b) => b.lessonRef.id), ['4', '5']);
});

test('freeIntervals / findFirstFreeStart uwzględniają przerwy i „teraz”', () => {
  const wins = [{ start: '18:00', end: '21:30' }];
  const blocks = [manual('x', '2026-12-07', '18:00', 60, null)];
  assert.deepEqual(freeIntervals(wins, blocks, 10), [[18 * 60 + 70, 21 * 60 + 30]]);
  assert.equal(findFirstFreeStart(wins, blocks, 60, 10), 19 * 60 + 10);
  assert.equal(findFirstFreeStart(wins, blocks, 60, 10, 20 * 60), 20 * 60);
  assert.equal(findFirstFreeStart(wins, blocks, 200, 10), null);
  assert.deepEqual(freeIntervals(wins, [{ ...blocks[0], status: 'skipped' }], 10), [[18 * 60, 21 * 60 + 30]]);
});

test('chunkNeed dobiera długości bloków 45–90 min', () => {
  const g = (o) => ({ type: 'hours', blockMin: 60, ...o });
  assert.deepEqual(chunkNeed(g({}), 240, 7), [60, 60, 60, 60]);
  assert.deepEqual(chunkNeed(g({ blockMin: 45 }), 120, 7), [60, 60]);
  assert.deepEqual(chunkNeed(g({ blockMin: 45 }), 180, 7), [45, 45, 45, 45]);
  assert.deepEqual(chunkNeed(g({}), 240, 3), [80, 80, 80]);          // za mało dni → dłuższe bloki
  assert.deepEqual(chunkNeed(g({}), 240, 2), [90, 90]);              // ograniczenie 90 min
  assert.deepEqual(chunkNeed(g({}), 30, 5), [30]);                   // końcówka
  assert.deepEqual(chunkNeed(g({}), 10, 5), []);                     // poniżej progu
  assert.deepEqual(chunkNeed(g({}), 120, 0), []);
  assert.deepEqual(chunkNeed({ type: 'sessions', blockMin: 75 }, 150, 7), [75, 75]);
  assert.deepEqual(chunkNeed({ type: 'sessions', blockMin: 75 }, 150, 1), [75]);
});

test('goalProgress: zrobione, zaplanowane od dziś, zaległe', () => {
  const g = defaultGoals().find((x) => x.id === 'fizyka');
  const blocks = [
    manual('a', '2026-12-07', '18:00', 60, 'fizyka', { status: 'done', actualMin: 45 }),
    manual('b', '2026-12-08', '18:00', 60, 'fizyka'),                 // zaległy (przed dziś)
    manual('c', '2026-12-10', '18:00', 60, 'fizyka'),                 // zaplanowany
    manual('d', '2026-12-11', '18:00', 60, 'fizyka', { status: 'skipped' }),
    manual('e', '2026-12-21', '18:00', 60, 'fizyka'),                 // inny tydzień
  ];
  const p = goalProgress(g, blocks, WS, '2026-12-09');
  assert.equal(p.doneMin, 45);
  assert.equal(p.plannedMin, 60);
  assert.equal(p.overdueMin, 60);
  assert.equal(p.targetMin, 240);
  assert.equal(p.needMin, 240 - 45 - 60);
});
