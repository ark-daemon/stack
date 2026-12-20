import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_REMINDER_TIMEZONE,
  REMINDER_TIME_OPTIONS,
  evaluateDailyReminderDecision,
  formatReminderTime,
  getLocalDateTimeParts,
  isRealLoggedTransactionForDate,
  isWithinReminderSlot,
  parseReminderSlotValue,
  toReminderSlotValue,
  type ReminderPreference,
} from '../reminderSchedule';

const basePref: ReminderPreference = {
  enabled: true,
  reminderHour: 20,
  reminderMinute: 0,
  timezone: 'Asia/Manila',
  lastRemindedLocalDate: null,
};

test('matches 8:00 PM Asia/Manila slot accurately and rejects non-matching hours', () => {
  // 2026-12-13 12:00 UTC === 2026-12-13 20:00 Asia/Manila (+08:00)
  const at800PmPht = new Date('2026-12-13T12:00:00Z');
  const at825PmPht = new Date('2026-12-13T12:25:00Z');
  const at759PmPht = new Date('2026-12-13T11:59:00Z');
  const at830PmPht = new Date('2026-12-13T12:30:00Z');

  assert.deepEqual(getLocalDateTimeParts(at800PmPht, 'Asia/Manila'), {
    localDate: '2026-12-13',
    hour: 20,
    minute: 0,
  });

  assert.equal(
    evaluateDailyReminderDecision({pref: basePref, now: at800PmPht, transactionsToday: []}).action,
    'send'
  );
  assert.equal(
    evaluateDailyReminderDecision({pref: basePref, now: at825PmPht, transactionsToday: []}).action,
    'send'
  );
  assert.equal(
    evaluateDailyReminderDecision({pref: basePref, now: at759PmPht, transactionsToday: []}).action,
    'skip_outside_slot'
  );
  assert.equal(
    evaluateDailyReminderDecision({pref: basePref, now: at830PmPht, transactionsToday: []}).action,
    'skip_outside_slot'
  );

  // :30 slot matches 20:30..20:59 PHT and rejects 20:00 PHT
  const halfHourPref: ReminderPreference = {...basePref, reminderMinute: 30};
  assert.equal(
    evaluateDailyReminderDecision({pref: halfHourPref, now: at830PmPht, transactionsToday: []})
      .action,
    'send'
  );
  assert.equal(
    evaluateDailyReminderDecision({pref: halfHourPref, now: at800PmPht, transactionsToday: []})
      .action,
    'skip_outside_slot'
  );
});

test('skips reminder when the user already logged at least one real transaction today', () => {
  const at805PmPht = new Date('2026-12-13T12:05:00Z');
  const decision = evaluateDailyReminderDecision({
    pref: basePref,
    now: at805PmPht,
    transactionsToday: [{date: '2026-12-13'}],
  });
  assert.equal(decision.action, 'skip_already_logged');
  assert.equal(decision.localDate, '2026-12-13');
});

test('still sends reminder when the only entry today is a Balance Adjustment or yesterday entry', () => {
  const at810PmPht = new Date('2026-12-13T12:10:00Z');

  assert.equal(
    isRealLoggedTransactionForDate(
      {date: '2026-12-13', isBalanceAdjustment: true},
      '2026-12-13'
    ),
    false
  );
  assert.equal(
    isRealLoggedTransactionForDate(
      {date: '2026-12-13', isReconciliation: true},
      '2026-12-13'
    ),
    false
  );

  const onlyAdjustment = evaluateDailyReminderDecision({
    pref: basePref,
    now: at810PmPht,
    transactionsToday: [
      {date: '2026-12-13', isBalanceAdjustment: true},
      {date: '2026-12-13', isReconciliation: true},
      {date: '2026-12-12'},
    ],
  });
  assert.equal(onlyAdjustment.action, 'send');
});

test('prevents duplicate sends when last_reminded_local_date already equals today', () => {
  const at815PmPht = new Date('2026-12-13T12:15:00Z');
  const alreadySentToday = evaluateDailyReminderDecision({
    pref: {...basePref, lastRemindedLocalDate: '2026-12-13'},
    now: at815PmPht,
    transactionsToday: [],
  });
  assert.equal(alreadySentToday.action, 'skip_already_reminded');

  // Yesterday's reminder date should allow today's reminder cleanly
  const sentYesterday = evaluateDailyReminderDecision({
    pref: {...basePref, lastRemindedLocalDate: '2026-12-12'},
    now: at815PmPht,
    transactionsToday: [],
  });
  assert.equal(sentYesterday.action, 'send');
});

test('respects disabled preference, invalid timezone fallback, and 30-min slot helpers', () => {
  const at800PmPht = new Date('2026-12-13T12:00:00Z');

  assert.equal(
    evaluateDailyReminderDecision({
      pref: {...basePref, enabled: false},
      now: at800PmPht,
      transactionsToday: [],
    }).action,
    'skip_disabled'
  );

  // Invalid timezone gracefully falls back to Asia/Manila
  const fallbackParts = getLocalDateTimeParts(at800PmPht, 'Invalid/Nowhere');
  assert.deepEqual(fallbackParts, getLocalDateTimeParts(at800PmPht, DEFAULT_REMINDER_TIMEZONE));

  assert.equal(REMINDER_TIME_OPTIONS.length, 48);
  assert.equal(formatReminderTime(20, 0), '8:00 PM');
  assert.equal(formatReminderTime(0, 30), '12:30 AM');
  assert.equal(toReminderSlotValue(20, 0), '20:00');
  assert.deepEqual(parseReminderSlotValue('20:30'), {hour: 20, minute: 30});
  assert.equal(isWithinReminderSlot(20, 29, 20, 0), true);
  assert.equal(isWithinReminderSlot(20, 30, 20, 0), false);
});

test('supports multi-time daily reminderSlots for 2x and 3x frequencies', () => {
  const pref2x: ReminderPreference = {
    ...basePref,
    reminderSlots: [
      {hour: 12, minute: 30},
      {hour: 20, minute: 0},
    ],
  };
  // 04:30 UTC === 12:30 Asia/Manila
  assert.equal(
    evaluateDailyReminderDecision({
      pref: pref2x,
      now: new Date('2026-12-13T04:30:00Z'),
      transactionsToday: [],
    }).action,
    'send'
  );
  // 10:00 UTC === 18:00 Asia/Manila (not in 2x)
  assert.equal(
    evaluateDailyReminderDecision({
      pref: pref2x,
      now: new Date('2026-12-13T10:00:00Z'),
      transactionsToday: [],
    }).action,
    'skip_outside_slot'
  );
  // 12:00 UTC === 20:00 Asia/Manila (in 2x)
  assert.equal(
    evaluateDailyReminderDecision({
      pref: pref2x,
      now: new Date('2026-12-13T12:00:00Z'),
      transactionsToday: [],
    }).action,
    'send'
  );

  const pref3x: ReminderPreference = {
    ...basePref,
    reminderSlots: [
      {hour: 12, minute: 30},
      {hour: 18, minute: 0},
      {hour: 20, minute: 0},
    ],
  };
  assert.equal(
    evaluateDailyReminderDecision({
      pref: pref3x,
      now: new Date('2026-12-13T10:05:00Z'),
      transactionsToday: [],
    }).action,
    'send'
  );
});
