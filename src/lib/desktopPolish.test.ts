import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ACCENT_HEX,
  getInitialAccentColor,
  normalizeHexColor,
} from './accentTheme';
import {formatCurrency, formatMonthLabel} from './format';
import {
  getRecurringMonthDays,
  isRecurringPaidForCycle,
  rewindDateByCadence,
} from './recurring';
import {OLA_LOAN_PRESETS, PH_INSURANCE_PRESETS} from '../types/finance';

describe('locked Soft Lilac brand & unambiguous date formatting', () => {
  it('locks the global accent color permanently to Soft Lilac', () => {
    assert.equal(DEFAULT_ACCENT_HEX, '#D5CFFF');
    assert.equal(getInitialAccentColor(), '#D5CFFF');
    assert.equal(normalizeHexColor('invalid'), '#D5CFFF');
    assert.equal(normalizeHexColor('#d5cfff'), '#D5CFFF');
  });

  it('formats short month labels with full 4-digit years instead of ambiguous Mon 26', () => {
    assert.equal(formatMonthLabel('2026-12', true), 'Dec 2026');
    assert.equal(formatMonthLabel('2026-07', true), 'Jul 2026');
    assert.equal(formatMonthLabel('2026-12', false), 'December 2026');
  });

  it('supports configurable compact precision for Net Worth millions', () => {
    assert.equal(
      formatCurrency(1_150_000, 'PHP', {compact: true, compactDecimals: 2}),
      '₱1.15M'
    );
  });
});

describe('recurring paid-cycle guard, calendar sync & rewind', () => {
  it('does not project future-scheduled bills backward into earlier calendar months', () => {
    assert.deepEqual(
      getRecurringMonthDays(
        {status: 'active', cadence: 'monthly', nextDueDate: '2027-03-20'},
        '2026-12'
      ),
      []
    );
    assert.deepEqual(
      getRecurringMonthDays(
        {status: 'active', cadence: 'monthly', nextDueDate: '2027-03-20'},
        '2027-03'
      ),
      [20]
    );
    assert.deepEqual(
      getRecurringMonthDays(
        {
          status: 'active',
          cadence: 'monthly',
          nextDueDate: '2027-01-20',
          lastPaidDate: '2026-12-20',
        },
        '2026-12'
      ),
      [20]
    );
  });
  it('identifies bills already paid in the current month cycle', () => {
    assert.equal(
      isRecurringPaidForCycle(
        {
          status: 'active',
          cadence: 'monthly',
          lastPaidDate: '2026-12-09',
          nextDueDate: '2027-01-15',
        },
        '2026-12-09'
      ),
      true
    );

    assert.equal(
      isRecurringPaidForCycle(
        {
          status: 'active',
          cadence: 'monthly',
          lastPaidDate: '2026-11-15',
          nextDueDate: '2026-12-15',
        },
        '2026-12-09'
      ),
      false
    );
  });

  it('rewinds monthly and yearly due dates accurately for Undo', () => {
    assert.equal(rewindDateByCadence('2027-01-20', 'monthly'), '2026-12-20');
    assert.equal(rewindDateByCadence('2027-12-05', 'yearly'), '2026-12-05');
  });
});

describe('2026 PH Loans/OLA & Insurance presets', () => {
  it('includes all 12 accurate 2026 PH OLA presets with revolving lines', () => {
    assert.equal(OLA_LOAN_PRESETS.length, 12);
    const byName = new Map(OLA_LOAN_PRESETS.map((p) => [p.name, p]));

    assert.equal(byName.get('GCredit')?.loanKind, 'revolving');
    assert.equal(byName.get('GCredit')?.typicalFeePct, 5.0);
    assert.equal(byName.get('Maya Easy Credit')?.loanKind, 'revolving');
    assert.equal(byName.get('Maya Easy Credit')?.typicalFeePct, 3.99);
    assert.equal(byName.get('Atome')?.typicalFeePct, 0);
    assert.equal(byName.get('Tala')?.typicalFeePct, 12.0);
    assert.equal(byName.get('GLoan')?.typicalFeePct, 2.59);
  });

  it('includes grouped Life/VUL, HMO, and Car/Non-Life PH insurance presets', () => {
    const groups = new Set(PH_INSURANCE_PRESETS.map((p) => p.group));
    assert.deepEqual(groups, new Set(['Life / VUL', 'HMO', 'Car / Non-Life']));
    assert.ok(PH_INSURANCE_PRESETS.length >= 24);
  });
});
