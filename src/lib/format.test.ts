import assert from 'node:assert/strict';
import test from 'node:test';
import {formatCalendarCompact, getInitials} from './format';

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
