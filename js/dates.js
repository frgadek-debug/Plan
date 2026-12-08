// Daty jako teksty „RRRR-MM-DD”, czas jako minuty od północy. Moduł bez DOM.
// Arytmetyka dat idzie przez UTC, więc zmiana czasu (CET/CEST) niczego nie psuje.

export const TZ = 'Europe/Warsaw';

export const DAY_NAMES = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota']; // 0 = niedziela (jak getUTCDay)
export const DAY_SHORT = ['Nd', 'Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So'];
export const MONTHS_GEN = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];

const pad = (n) => String(n).padStart(2, '0');

export function isDateStr(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toUTC(s).getTime());
}

export function toUTC(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function fromUTC(dt) {
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

export function addDays(s, n) {
  const dt = toUTC(s);
  dt.setUTCDate(dt.getUTCDate() + n);
  return fromUTC(dt);
}

export function diffDays(a, b) {
  return Math.round((toUTC(a) - toUTC(b)) / 86400000);
}

/** Indeks dnia tygodnia, poniedziałek = 0 … niedziela = 6. */
export function weekdayIndex(s) {
  return (toUTC(s).getUTCDay() + 6) % 7;
}

/** Poniedziałek tygodnia, w którym leży data. */
export function weekStart(s) {
  return addDays(s, -weekdayIndex(s));
}

export function weekDates(ws) {
  return Array.from({ length: 7 }, (_, i) => addDays(ws, i));
}

export function dayName(s) {
  return DAY_NAMES[toUTC(s).getUTCDay()];
}

export function dayShort(s) {
  return DAY_SHORT[toUTC(s).getUTCDay()];
}

/** „8 grudnia” */
export function fmtDayMonth(s) {
  const dt = toUTC(s);
  return `${dt.getUTCDate()} ${MONTHS_GEN[dt.getUTCMonth()]}`;
}

/** „wtorek, 8 grudnia” */
export function fmtLong(s) {
  return `${dayName(s)}, ${fmtDayMonth(s)}`;
}

/** „7–13 grudnia 2026” lub „28 grudnia – 3 stycznia 2027” */
export function fmtWeekRange(ws) {
  const a = toUTC(ws);
  const b = toUTC(addDays(ws, 6));
  if (a.getUTCMonth() === b.getUTCMonth()) {
    return `${a.getUTCDate()}–${b.getUTCDate()} ${MONTHS_GEN[b.getUTCMonth()]} ${b.getUTCFullYear()}`;
  }
  const left = `${a.getUTCDate()} ${MONTHS_GEN[a.getUTCMonth()]}`;
  const right = `${b.getUTCDate()} ${MONTHS_GEN[b.getUTCMonth()]} ${b.getUTCFullYear()}`;
  return `${left} – ${right}`;
}

export function fmtShort(s) {
  const dt = toUTC(s);
  return `${dt.getUTCDate()}.${pad(dt.getUTCMonth() + 1)}`;
}

// ---- czas dnia ----

export function toMin(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || '');
  if (!m) return NaN;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function fromMin(min) {
  const m = Math.max(0, Math.round(min));
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

/** „2 h 15 min”, „45 min”, „3 h” */
export function fmtDur(min) {
  const m = Math.round(min);
  if (m <= 0) return '0 min';
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r} min`;
  if (r === 0) return `${h} h`;
  return `${h} h ${r} min`;
}

/** Bieżąca data i minuty w strefie Europe/Warsaw (24 h). */
export function nowWarsaw(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(date);
  const get = (t) => Number(parts.find((p) => p.type === t).value);
  return {
    date: `${get('year')}-${pad(get('month'))}-${pad(get('day'))}`,
    minutes: (get('hour') % 24) * 60 + get('minute'),
  };
}
