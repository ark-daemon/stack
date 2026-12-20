import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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
import {
  getCashflowHex,
  getCashflowPalette,
} from './cashflowPalette';
import {
  INSTITUTION_DIRECTORY,
  OLA_LOAN_PRESETS,
  PH_INSURANCE_PRESETS,
} from '../types/finance';
import {getBrandBadgeSpec, resolveAccountBrand} from '../components/AccountLogo';
import {resolveCatalogMerchant} from './merchantCatalog';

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

describe('PH Loans/OLA, Insurance, MariBank & Cashflow Colors', () => {
  it('defaults Cashflow Colors to Blue & Coral and keeps Teal & Coral alternate', () => {
    assert.equal(getCashflowPalette(), 'blue-coral');
    assert.equal(getCashflowHex(false, 'blue-coral').pos, '#2563EB');
    assert.equal(getCashflowHex(true, 'blue-coral').pos, '#60A5FA');
    assert.equal(getCashflowHex(false, 'teal-coral').pos, '#0F766E');
    assert.equal(getCashflowHex(true, 'teal-coral').pos, '#2DD4BF');
  });

  it('includes expanded PH OLA presets with revolving lines and no truncated quick labels', () => {
    assert.ok(OLA_LOAN_PRESETS.length >= 17);
    const byName = new Map(OLA_LOAN_PRESETS.map((p) => [p.name, p]));

    assert.equal(byName.get('GCredit')?.loanKind, 'revolving');
    assert.equal(byName.get('GCredit')?.typicalFeePct, 5.0);
    assert.equal(byName.get('Maya Credit')?.loanKind, 'revolving');
    assert.equal(byName.get('Maya Easy Credit')?.loanKind, 'revolving');
    assert.equal(byName.get('Maya Easy Credit')?.typicalFeePct, 3.99);
    assert.equal(byName.get('Atome')?.typicalFeePct, 0);
    assert.equal(byName.get('Tala')?.typicalFeePct, 12.0);
    assert.equal(byName.get('GLoan')?.typicalFeePct, 2.59);
    assert.ok(byName.get('SB Finance'));
    assert.ok(byName.get('Revi Credit'));
  });

  it('rebrands SeaBank to MariBank and maps legacy PH bank/insurer search aliases', () => {
    const maribank = INSTITUTION_DIRECTORY.find((i) => i.id === 'maribank');
    assert.equal(maribank?.name, 'MariBank');
    assert.ok(maribank?.keywords.includes('seabank'));

    const unionbank = INSTITUTION_DIRECTORY.find((i) => i.id === 'unionbank');
    assert.ok(unionbank?.keywords.includes('citibank'));

    const bpi = INSTITUTION_DIRECTORY.find((i) => i.id === 'bpi');
    assert.ok(bpi?.keywords.includes('robinsons bank'));

    const landbank = INSTITUTION_DIRECTORY.find((i) => i.id === 'landbank');
    assert.ok(landbank?.keywords.includes('ucpb'));

    const oona = PH_INSURANCE_PRESETS.find((p) => p.provider === 'Oona Insurance');
    assert.ok(oona);
    assert.ok(oona.keywords?.includes('mapfre'));

    const aia = PH_INSURANCE_PRESETS.find((p) => p.provider === 'AIA Philippines');
    assert.ok(aia?.keywords?.includes('philam'));

    const inlife = PH_INSURANCE_PRESETS.find((p) => p.provider === 'InLife');
    assert.ok(inlife?.keywords?.includes('insular life'));
  });

  it('includes grouped Life/VUL, HMO, and Car/Non-Life PH insurance presets', () => {
    const groups = new Set(PH_INSURANCE_PRESETS.map((p) => p.group));
    assert.deepEqual(groups, new Set(['Life / VUL', 'HMO', 'Car / Non-Life']));
    assert.ok(PH_INSURANCE_PRESETS.length >= 28);
  });

  it('resolves brand marks for every PH and international institution, OLA, insurer, and key merchant', () => {
    const missingInstitutions = INSTITUTION_DIRECTORY.filter(
      (i) =>
        i.id !== 'stored_value_generic' &&
        !resolveAccountBrand({
          name: i.name,
          institution: i.institution,
          preset: i.id,
          accountType: i.accountType,
        })
    );
    assert.deepEqual(missingInstitutions, []);

    const missingOlas = OLA_LOAN_PRESETS.filter(
      (p) => !resolveAccountBrand({name: p.name, institution: p.provider})
    );
    assert.deepEqual(missingOlas, []);

    const missingInsurers = PH_INSURANCE_PRESETS.filter(
      (p) => !resolveAccountBrand({name: p.provider, institution: p.provider})
    );
    assert.deepEqual(missingInsurers, []);

    for (const [query, expectedBrand] of [
      ['seabank', 'maribank'],
      ['mapfre', 'oona'],
      ['wise', 'wise'],
      ['chase', 'chase'],
      ['ibkr', 'ibkr'],
      ['deel', 'deel'],
      ['stripe', 'stripe'],
      ['robinhood', 'robinhood'],
      ['kraken', 'kraken'],
      ['phantom', 'phantom'],
    ] as const) {
      assert.equal(resolveAccountBrand({name: query}), expectedBrand);
      const badge = getBrandBadgeSpec(expectedBrand);
      assert.ok(badge.text.length >= 1 && badge.text.length <= 4);
      assert.ok(badge.bg.startsWith('#') && badge.fg.startsWith('#'));
    }

    for (const merchant of [
      'MariBank',
      'SeaBank',
      'Oona Insurance',
      'ZUS Coffee',
      'Claude',
      'Steam',
      'GitHub',
      'Figma',
      'Notion',
      'Adobe',
      'Microsoft 365',
      'Canva',
      'Xbox',
      'Nintendo',
      'Riot Games',
      'Uber',
      'Booking.com',
      'IKEA',
      'Nike',
      'Amazon',
    ]) {
      const resolved = resolveCatalogMerchant(merchant);
      assert.ok(
        resolved?.categoryBucket,
        `Expected categoryBucket for merchant "${merchant}"`
      );
    }

    // Guardrail: MerchantLogo clip-art module stays removed from production code
    const srcRoot = path.resolve(process.cwd(), 'src');
    const merchantLogoUsers = walkSourceFiles(srcRoot).filter((f) =>
      fs.readFileSync(f, 'utf8').includes('MerchantLogo')
    );
    assert.deepEqual(merchantLogoUsers, []);
  });
});

function walkSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkSourceFiles(full));
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.test.ts')) {
      results.push(full);
    }
  }
  return results;
}

describe('DESIGN.md craft, single Sonner Toaster & unified button press guardrails', () => {
  const srcRoot = path.resolve(process.cwd(), 'src');
  const sourceFiles = walkSourceFiles(srcRoot);

  it('mounts exactly one root <Toaster /> in src/App.tsx with richColors disabled and no legacy ToastContext', () => {
    const toasterFiles = sourceFiles.filter((file) =>
      /<Toaster\b/.test(fs.readFileSync(file, 'utf8'))
    );
    assert.deepEqual(
      toasterFiles.map((f) => path.relative(srcRoot, f).replace(/\\/g, '/')),
      ['App.tsx']
    );

    const appSource = fs.readFileSync(path.join(srcRoot, 'App.tsx'), 'utf8');
    assert.match(appSource, /richColors=\{false\}/);
    assert.equal(fs.existsSync(path.join(srcRoot, 'context', 'ToastContext.tsx')), false);
  });

  it('enforces unified scale(0.97) button press states without conflicting active:scale overrides', () => {
    const offending: string[] = [];
    for (const file of sourceFiles) {
      const content = fs.readFileSync(file, 'utf8');
      if (/active:scale-\[0\.(94|95|98|99)\]/.test(content)) {
        offending.push(path.relative(srcRoot, file).replace(/\\/g, '/'));
      }
    }
    assert.deepEqual(offending, []);
  });

  it('bans em dashes (\\u2014) in user-facing UI strings across views, components, and tourSteps', () => {
    const targets = [
      ...walkSourceFiles(path.join(srcRoot, 'views')),
      ...walkSourceFiles(path.join(srcRoot, 'components')).filter(
        (f) => !f.replace(/\\/g, '/').includes('/evilcharts/')
      ),
      path.join(srcRoot, 'lib', 'tourSteps.ts'),
    ];
    const offending: string[] = [];
    for (const file of targets) {
      const raw = fs.readFileSync(file, 'utf8');
      const withoutComments = raw
        .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '');
      if (withoutComments.includes('\u2014')) {
        offending.push(path.relative(srcRoot, file).replace(/\\/g, '/'));
      }
    }
    assert.deepEqual(offending, []);
  });
});
