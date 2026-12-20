import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampHour12,
  clampMinute,
  format12hDisplay,
  format12hTo24h,
  parse24hTo12h,
} from '../timePicker';
import {advanceDateByCadenceClamped, buildRecurringSchedulePreview} from '../recurring';

test('parse24hTo12h handles midnight, noon, morning, and evening correctly', () => {
  assert.deepEqual(parse24hTo12h('00:00'), {hour12: 12, minute: 0, period: 'AM'});
  assert.deepEqual(parse24hTo12h('00:45'), {hour12: 12, minute: 45, period: 'AM'});
  assert.deepEqual(parse24hTo12h('09:05'), {hour12: 9, minute: 5, period: 'AM'});
  assert.deepEqual(parse24hTo12h('12:00'), {hour12: 12, minute: 0, period: 'PM'});
  assert.deepEqual(parse24hTo12h('12:35'), {hour12: 12, minute: 35, period: 'PM'});
  assert.deepEqual(parse24hTo12h('13:15'), {hour12: 1, minute: 15, period: 'PM'});
  assert.deepEqual(parse24hTo12h('23:59'), {hour12: 11, minute: 59, period: 'PM'});
});

test('parse24hTo12h safely falls back on empty/malformed input and clamps out-of-range digits', () => {
  assert.deepEqual(parse24hTo12h(''), {hour12: 12, minute: 0, period: 'PM'});
  assert.deepEqual(parse24hTo12h('not-a-time'), {hour12: 12, minute: 0, period: 'PM'});
  assert.deepEqual(parse24hTo12h('25:99'), {hour12: 11, minute: 59, period: 'PM'});
});

test('format12hTo24h round-trips 12-hour components to HH:MM', () => {
  assert.equal(format12hTo24h(12, 0, 'AM'), '00:00');
  assert.equal(format12hTo24h(12, 30, 'AM'), '00:30');
  assert.equal(format12hTo24h(1, 5, 'AM'), '01:05');
  assert.equal(format12hTo24h(12, 0, 'PM'), '12:00');
  assert.equal(format12hTo24h(12, 35, 'PM'), '12:35');
  assert.equal(format12hTo24h(6, 45, 'PM'), '18:45');
  assert.equal(format12hTo24h(11, 59, 'PM'), '23:59');
});

test('clampHour12, clampMinute, and format12hDisplay handle bounds cleanly', () => {
  assert.equal(clampHour12(0), 1);
  assert.equal(clampHour12(-5), 1);
  assert.equal(clampHour12(13), 12);
  assert.equal(clampHour12(Number.NaN), 12);
  assert.equal(clampMinute(-1), 0);
  assert.equal(clampMinute(60), 59);
  assert.equal(clampMinute(999), 59);
  assert.equal(clampMinute(Number.NaN), 0);
  assert.equal(format12hDisplay('07:05'), '7:05 AM');
  assert.equal(format12hDisplay('12:00'), '12:00 PM');
  assert.equal(format12hDisplay('00:00'), '12:00 AM');
});

test('advanceDateByCadenceClamped advances daily, weekly, monthly, and yearly with month-end clamping', () => {
  assert.equal(advanceDateByCadenceClamped('2026-12-20', 'daily'), '2026-12-21');
  assert.equal(advanceDateByCadenceClamped('2026-12-20', 'weekly'), '2026-12-27');
  assert.equal(advanceDateByCadenceClamped('2026-12-20', 'biweekly'), '2027-01-03');
  assert.equal(advanceDateByCadenceClamped('2026-12-20', 'monthly'), '2027-01-20');
  assert.equal(advanceDateByCadenceClamped('2026-01-31', 'monthly'), '2026-02-28');
  assert.equal(advanceDateByCadenceClamped('2028-01-31', 'monthly'), '2028-02-29');
  assert.equal(advanceDateByCadenceClamped('2026-03-31', 'monthly'), '2026-04-30');
  assert.equal(advanceDateByCadenceClamped('2026-01-31', 'quarterly'), '2026-04-30');
  assert.equal(advanceDateByCadenceClamped('2028-02-29', 'yearly'), '2029-02-28');
  assert.equal(advanceDateByCadenceClamped('2026-12-20', 'yearly'), '2027-12-20');
});

test('buildRecurringSchedulePreview produces plain-English schedule summaries', () => {
  const monthly = buildRecurringSchedulePreview({
    startDate: '2026-12-20',
    cadence: 'monthly',
    endCondition: 'forever',
  });
  assert.equal(monthly.nextDateISO, '2027-01-20');
  assert.equal(monthly.summary, 'Logged for Dec 20, 2026. Next entry appears on Jan 20, 2027.');

  const clamped = buildRecurringSchedulePreview({
    startDate: '2026-01-31',
    cadence: 'monthly',
    endCondition: 'payments',
    maxPayments: 6,
  });
  assert.equal(clamped.nextDateISO, '2026-02-28');
  assert.equal(
    clamped.summary,
    'Logged for Jan 31, 2026. Next entry appears on Feb 28, 2026. Repeats for 6 payments.'
  );

  const until = buildRecurringSchedulePreview({
    startDate: '2026-12-20',
    cadence: 'weekly',
    endCondition: 'until_date',
    endDate: '2027-03-31',
  });
  assert.equal(until.nextDateISO, '2026-12-27');
  assert.equal(
    until.summary,
    'Logged for Dec 20, 2026. Next entry appears on Dec 27, 2026. Stops after Mar 31, 2027.'
  );
});
