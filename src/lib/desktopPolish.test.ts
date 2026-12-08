import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAccentPalette,
  contrastRatio,
  hexToHsv,
  hsvToHex,
} from './accentTheme';
import {isRecurringPaidForCycle, rewindDateByCadence} from './recurring';
import {OLA_LOAN_PRESETS, PH_INSURANCE_PRESETS} from '../types/finance';

describe('accentTheme spectrum math & WCAG contrast', () => {
  it('round-trips HSV and Hex cleanly across the spectrum', () => {
    for (const hex of ['#FF0000', '#00B894', '#3B82F6', '#D5CFFF', '#F59E0B', '#EC4899']) {
      const hsv = hexToHsv(hex);
      const back = hsvToHex(hsv.h, hsv.s, hsv.v);
      assert.equal(back, hex);
    }
  });

  it('produces WCAG-readable contrast in both light and dark modes for arbitrary spectrum colors', () => {
    const samples = ['#111827', '#FDE047', '#00C896', '#2563EB', '#E11D48', '#A855F7', '#F97316'];
    for (const hex of samples) {
      const light = computeAccentPalette(hex, false);
      assert.ok(
        contrastRatio(light.primary, light.primaryForeground) >= 4.5,
        `Light primary contrast failed for ${hex}`
      );
      assert.ok(
        contrastRatio(light.brandInk, '#FFFFFF') >= 4.5,
        `Light brandInk contrast failed for ${hex}`
      );

      const dark = computeAccentPalette(hex, true);
      assert.ok(
        contrastRatio(dark.primary, dark.primaryForeground) >= 4.5,
        `Dark primary contrast failed for ${hex}`
      );
      assert.ok(
        contrastRatio(dark.brandInk, '#141417') >= 4.5,
        `Dark brandInk contrast failed for ${hex}`
      );
    }
  });
});

describe('recurring paid-cycle guard & rewind', () => {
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
