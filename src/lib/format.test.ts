import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatAppDate,
  formatCalendarCompact,
  formatCurrency,
  formatFxRate,
  formatGlanceableTodaySubline,
  formatPossessiveName,
  formatShortMonthYear,
  formatTimeLabel,
  getContextualGreeting,
  getGreeting,
  getInitials,
  shiftIsoDate,
} from './format';
import {DEFAULT_ACCENT_HEX, normalizeHexColor} from './accentTheme';
import {splitMoneyCents, splitMoneyParts} from '../components/MoneyText';

test('getInitials handles accents, suffixes, emojis, CJK, RTL, and whitespace safely', () => {
  assert.equal(getInitials('Aleksandra Wiśniewska-Kowalczyk'), 'AW');
  assert.equal(getInitials('Christopher Alexander Montgomery III'), 'CM');
  assert.equal(getInitials('John Doe Jr.'), 'JD');
  assert.equal(getInitials('🦊 Fox'), 'F');
  assert.equal(getInitials('👩🏽‍💻 Priya'), 'P');
  assert.equal(getInitials('🦊'), '🦊');
  assert.equal(getInitials('👩🏽‍💻'), '👩🏽‍💻');
  assert.equal(getInitials('Đặng Thị Ngọc Hân'), 'ĐH');
  assert.equal(getInitials('王秀英'), '王');
  assert.equal(getInitials('  Sam   Lee '), 'SL');
  assert.equal(getInitials('dana'), 'D');
  assert.equal(getInitials('J'), 'J');
  assert.equal(getInitials(''), 'Y');
  assert.equal(getInitials(undefined), 'Y');

  const arabic = getInitials('نور الهدى عبد الرحمن');
  assert.equal(Array.from(arabic).length, 2);
  assert.ok(!arabic.includes('\uFFFD'));
});

test('formatCalendarCompact formats tight signed calendar labels without clipping', () => {
  assert.equal(formatCalendarCompact(-12_345_678, 'PHP', {signed: true}), '-₱12M');
  assert.equal(formatCalendarCompact(15_850_000, 'PHP', {signed: true}), '+₱16M');
  assert.equal(formatCalendarCompact(-49_200, 'PHP', {signed: true}), '-₱49K');
  assert.equal(formatCalendarCompact(-1_350, 'PHP', {signed: true}), '-₱1.4K');
  assert.equal(formatCalendarCompact(250, 'PHP', {signed: true}), '+₱250');
  assert.equal(formatCalendarCompact(1250, 'PHP', {masked: true}), '•••');
});

test('formatPossessiveName skips leading whitespace and emoji-only tokens', () => {
  assert.equal(formatPossessiveName('  Sam   Lee '), "Sam's");
  assert.equal(formatPossessiveName('🦊 Fox'), "Fox's");
  assert.equal(formatPossessiveName('👩🏽‍💻 Priya'), "Priya's");
  assert.equal(formatPossessiveName('   '), "Member's");
});

test('formatFxRate preserves significant digits on tiny exchange rates', () => {
  assert.equal(formatFxRate(62.4), '62.40');
  assert.equal(formatFxRate(0.37), '0.3700');
  assert.equal(formatFxRate(0.0000394), '0.0000394');
  assert.equal(formatFxRate(0.0000631), '0.0000631');
});

test('formatTimeLabel and shiftIsoDate format 12h clock times and shift ISO days cleanly', () => {
  assert.equal(formatTimeLabel('00:05'), '12:05 AM');
  assert.equal(formatTimeLabel('09:30'), '9:30 AM');
  assert.equal(formatTimeLabel('12:00'), '12:00 PM');
  assert.equal(formatTimeLabel('23:55'), '11:55 PM');
  assert.equal(formatTimeLabel(''), '');
  assert.equal(shiftIsoDate('2026-12-01', -1), '2026-11-30');
  assert.equal(shiftIsoDate('2026-12-31', 1), '2027-01-01');
});

test('formatCurrency supports whole pesos and masked dots cleanly', () => {
  assert.equal(formatCurrency(12540.6, 'PHP', {whole: true}), '₱12,541');
  assert.equal(formatCurrency(420, 'PHP', {masked: true}), '••••');
});

test('getGreeting rotates naturally across time of day and payday mode', () => {
  assert.equal(getGreeting(new Date(2026, 11, 6, 7, 0)), 'Fresh start');
  assert.equal(getGreeting(new Date(2026, 11, 7, 10, 0)), 'Good morning');
  assert.equal(getGreeting(new Date(2026, 11, 6, 14, 0)), 'Good afternoon');
  assert.equal(getGreeting(new Date(2026, 11, 6, 19, 0)), 'Good evening');
  assert.equal(getGreeting(new Date(2026, 11, 6, 23, 0)), 'Late night');
  assert.equal(getGreeting(new Date(2026, 11, 6, 14, 0), {isPayday: true}), 'Payday mode');
});

test('getContextualGreeting handles strict payday overrides, Friday/weekend, and deterministic slots', () => {
  // Dec 15 2026 is Tuesday
  assert.equal(
    getContextualGreeting('Sam', new Date(2026, 11, 15, 9, 0), {isExactPayday: true}),
    'Happy payday, Sam'
  );
  assert.equal(
    getContextualGreeting('Sam', new Date(2026, 11, 14, 9, 0), {isPaydayTomorrow: true}),
    'Payday tomorrow, Sam'
  );
  // Dec 18 2026 is Friday
  assert.equal(
    getContextualGreeting('Sam', new Date(2026, 11, 18, 10, 0)),
    'Happy Friday, Sam'
  );
  // Dec 19 2026 is Saturday
  assert.equal(
    getContextualGreeting('Sam', new Date(2026, 11, 19, 10, 0)),
    'Easy weekend, Sam'
  );
  // Deterministic weekday morning/late night
  const tueMorning1 = getContextualGreeting('Sam', new Date(2026, 11, 15, 9, 0));
  const tueMorning2 = getContextualGreeting('Sam', new Date(2026, 11, 15, 10, 30));
  assert.equal(tueMorning1, tueMorning2);
  assert.ok(
    ['Good morning, Sam', 'Fresh start, Sam', 'Morning check-in, Sam'].includes(tueMorning1)
  );
  const lateNight = getContextualGreeting('Sam', new Date(2026, 11, 15, 23, 15));
  assert.ok(['Late night, Sam', 'Still up, Sam?', 'Quiet night, Sam'].includes(lateNight));

  assert.equal(
    formatGlanceableTodaySubline(new Date(2026, 11, 18, 10, 0), {daysUntilPayday: 12}),
    'Fri, Dec 18 · Payday in 12d'
  );
  assert.equal(
    formatGlanceableTodaySubline(new Date(2026, 11, 15, 10, 0), {isExactPayday: true}),
    'Tue, Dec 15 · Payday today'
  );
});

test('normalizeHexColor validates 3-char, 6-char, and fallback hex strings', () => {
  assert.equal(normalizeHexColor('#c8f0e2'), '#C8F0E2');
  assert.equal(normalizeHexColor('abc'), DEFAULT_ACCENT_HEX);
  assert.equal(normalizeHexColor('#abc'), '#AABBCC');
  assert.equal(normalizeHexColor('bad'), DEFAULT_ACCENT_HEX);
});

test('formatAppDate supports words, dmy, mdy, and iso formats cleanly', () => {
  assert.equal(formatAppDate('2026-12-06', {format: 'words', style: 'full'}), 'Dec 6, 2026');
  assert.equal(formatAppDate('2026-12-06', {format: 'dmy', style: 'full'}), '06/12/2026');
  assert.equal(formatAppDate('2026-12-06', {format: 'mdy', style: 'full'}), '12/06/2026');
  assert.equal(formatAppDate('2026-12-06', {format: 'iso', style: 'full'}), '2026-12-06');
  assert.equal(formatAppDate('2026-12-06', {format: 'words', style: 'short'}), 'Dec 6');
  assert.equal(formatAppDate('2026-12-06', {format: 'dmy', style: 'short'}), '06/12/2026');
  assert.equal(formatAppDate('2026-12-06', {format: 'mdy', style: 'weekday'}), 'Sun, 12/06/2026');
  assert.equal(formatAppDate('2026-12-06', {format: 'iso', style: 'today'}), 'Sunday · 2026-12-06');
  assert.equal(formatShortMonthYear('2026-12'), 'Dec 2026');
});

test('splitMoneyCents separates trailing cents while leaving compact and masked strings intact', () => {
  assert.deepEqual(splitMoneyCents('₱245,486.00'), {whole: '₱245,486', fraction: '.00'});
  assert.deepEqual(splitMoneyCents('−₱3,920.50'), {whole: '−₱3,920', fraction: '.50'});
  assert.deepEqual(splitMoneyCents('+$5,800.25'), {whole: '+$5,800', fraction: '.25'});
  assert.deepEqual(splitMoneyCents('₱1.2M'), {whole: '₱1.2M', fraction: null});
  assert.deepEqual(splitMoneyCents('•••••'), {whole: '•••••', fraction: null});
});

test('splitMoneyParts isolates sign, currency symbol, whole digits, and decimal cents', () => {
  assert.deepEqual(splitMoneyParts('₱245,486.00'), {
    sign: '',
    symbol: '₱',
    whole: '245,486',
    fraction: '.00',
  });
  assert.deepEqual(splitMoneyParts('−₱3,920.50'), {
    sign: '−',
    symbol: '₱',
    whole: '3,920',
    fraction: '.50',
  });
  assert.deepEqual(splitMoneyParts('+US$1,200.00'), {
    sign: '+',
    symbol: 'US$',
    whole: '1,200',
    fraction: '.00',
  });
  assert.deepEqual(splitMoneyParts('••••'), {
    sign: '',
    symbol: '',
    whole: '••••',
    fraction: null,
  });
});
