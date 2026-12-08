import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, weekStart, weekdayIndex, nowWarsaw, toMin, fromMin, fmtDur, fmtWeekRange, diffDays } from '../js/dates.js';

test('tydzień zaczyna się w poniedziałek', () => {
  assert.equal(weekStart('2026-12-08'), '2026-12-07'); // wtorek
  assert.equal(weekStart('2026-12-07'), '2026-12-07'); // poniedziałek
  assert.equal(weekStart('2026-12-13'), '2026-12-07'); // niedziela
  assert.equal(weekdayIndex('2026-12-13'), 6);
  assert.equal(weekdayIndex('2026-12-07'), 0);
});

test('addDays i diffDays przechodzą przez zmianę czasu', () => {
  assert.equal(addDays('2026-03-28', 2), '2026-03-30'); // zmiana na czas letni 29.03.2026
  assert.equal(addDays('2026-10-24', 2), '2026-10-26'); // zmiana na czas zimowy 25.10.2026
  assert.equal(diffDays('2026-03-30', '2026-03-28'), 2);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

test('nowWarsaw: zima (CET) i lato (CEST), przejście przez północ', () => {
  assert.deepEqual(nowWarsaw(new Date('2026-12-08T19:40:00Z')), { date: '2026-12-08', minutes: 20 * 60 + 40 });
  assert.deepEqual(nowWarsaw(new Date('2026-07-01T22:30:00Z')), { date: '2026-07-02', minutes: 30 });
  assert.deepEqual(nowWarsaw(new Date('2026-12-08T23:30:00Z')), { date: '2026-12-09', minutes: 30 });
});

test('godziny i długości', () => {
  assert.equal(toMin('18:30'), 1110);
  assert.equal(fromMin(1110), '18:30');
  assert.equal(fromMin(65), '01:05');
  assert.ok(Number.isNaN(toMin('abc')));
  assert.equal(fmtDur(135), '2 h 15 min');
  assert.equal(fmtDur(240), '4 h');
  assert.equal(fmtDur(45), '45 min');
  assert.equal(fmtWeekRange('2026-12-07'), '7–13 grudnia 2026');
  assert.equal(fmtWeekRange('2026-12-28'), '28 grudnia – 3 stycznia 2027');
});
