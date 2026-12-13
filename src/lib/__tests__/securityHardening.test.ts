import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatAppDate,
  formatRelativeDate,
  isValidIsoDate,
  makeInviteCode,
} from '../format';
import {
  buildHistoricalFxSnapshot,
  FX_RATE_MAX,
  RECONCILE_AMOUNT_MAX,
  validateActualBalance,
  validateTransactionAmount,
} from '../ledgerEngine';
import {FALLBACK_USD_RATES} from '../fx';
import {clearLocalWorkspaceCache} from '../supabaseStore';
import {buildChartCss} from '../../components/evilcharts/ui/echarts-chart';
import {LIMITS} from '../../types/finance';

function createMockStorage(initial: Record<string, string>): Storage {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

test('validateActualBalance rejects NaN, Infinity, and out-of-range balances instead of clamping to -1T', () => {
  assert.equal(validateActualBalance(Number.NaN), null);
  assert.equal(validateActualBalance(Number.POSITIVE_INFINITY), null);
  assert.equal(validateActualBalance(Number.NEGATIVE_INFINITY), null);
  assert.equal(validateActualBalance(LIMITS.QUANTITY_MAX + 1), null);
  assert.equal(validateActualBalance(-LIMITS.QUANTITY_MAX - 1), null);
  assert.equal(validateActualBalance('100' as unknown as number), null);

  // Valid balances (including zero and negative debt/overdraft) pass cleanly
  assert.equal(validateActualBalance(0), 0);
  assert.equal(validateActualBalance(-1250.5), -1250.5);
  assert.equal(validateActualBalance(24580.125), 24580.13);
});

test('validateTransactionAmount rejects <= 0, NaN, Infinity, and overflow instead of coercing to 0.01', () => {
  assert.equal(validateTransactionAmount(0), null);
  assert.equal(validateTransactionAmount(-500), null);
  assert.equal(validateTransactionAmount(Number.NaN), null);
  assert.equal(validateTransactionAmount(Number.POSITIVE_INFINITY), null);
  assert.equal(validateTransactionAmount(Number.NEGATIVE_INFINITY), null);
  assert.equal(validateTransactionAmount(LIMITS.AMOUNT_MAX + 1), null);

  // Valid normal transactions pass cleanly
  assert.equal(validateTransactionAmount(0.01), 0.01);
  assert.equal(validateTransactionAmount(1250.45), 1250.45);
  assert.equal(validateTransactionAmount(LIMITS.AMOUNT_MAX), LIMITS.AMOUNT_MAX);

  // Balance adjustments allow larger reconciliation deltas up to RECONCILE_AMOUNT_MAX
  assert.equal(
    validateTransactionAmount(500_000_000, {isAdjustment: true}),
    500_000_000
  );
  assert.equal(
    validateTransactionAmount(RECONCILE_AMOUNT_MAX + 1, {isAdjustment: true}),
    null
  );
});

test('isValidIsoDate rejects impossible calendar dates and accepts real leap/regular dates', () => {
  assert.equal(isValidIsoDate('2026-02-31'), false);
  assert.equal(isValidIsoDate('2026-02-29'), false); // 2026 is not a leap year
  assert.equal(isValidIsoDate('2026-99-99'), false);
  assert.equal(isValidIsoDate('0000-00-00'), false);
  assert.equal(isValidIsoDate('not-a-date'), false);
  assert.equal(isValidIsoDate('2026-12-1'), false);
  assert.equal(isValidIsoDate(''), false);

  assert.equal(isValidIsoDate('2024-02-29'), true); // 2024 is a leap year
  assert.equal(isValidIsoDate('2026-12-14'), true);
});

test('formatAppDate and formatRelativeDate handle invalid dates safely without throwing RangeError', () => {
  for (const bad of ['2026-02-31', '2026-99-99', '999999-99-99', 'not-a-date', '']) {
    assert.doesNotThrow(() => formatAppDate(bad, {format: 'words', style: 'full'}));
    assert.doesNotThrow(() => formatAppDate(bad, {format: 'dmy', style: 'today'}));
    assert.doesNotThrow(() => formatRelativeDate(bad, 'words'));
    assert.equal(formatAppDate(bad, {format: 'words', style: 'full'}), bad);
  }
  assert.equal(formatAppDate('2026-12-14', {format: 'words', style: 'full'}), 'Dec 14, 2026');
});

test('buildHistoricalFxSnapshot clamps extreme manual FX rate and manual base amount cleanly', () => {
  const hugeRateSnap = buildHistoricalFxSnapshot({
    amount: 500,
    txCurrency: 'USD',
    baseCurrency: 'PHP',
    fxRates: FALLBACK_USD_RATES,
    manualFxRate: 1e305,
  });
  assert.equal(hugeRateSnap.fxRateAtTx, FX_RATE_MAX);
  assert.ok(
    typeof hugeRateSnap.baseAmountSnapshot === 'number' &&
      Number.isFinite(hugeRateSnap.baseAmountSnapshot) &&
      hugeRateSnap.baseAmountSnapshot > 0 &&
      hugeRateSnap.baseAmountSnapshot <= RECONCILE_AMOUNT_MAX
  );

  const hugeBaseSnap = buildHistoricalFxSnapshot({
    amount: 10,
    txCurrency: 'USD',
    baseCurrency: 'PHP',
    fxRates: FALLBACK_USD_RATES,
    manualBaseAmount: 1e305,
  });
  assert.equal(hugeBaseSnap.baseAmountSnapshot, RECONCILE_AMOUNT_MAX);
  assert.equal(hugeBaseSnap.fxRateAtTx, FX_RATE_MAX);
});

test('clearLocalWorkspaceCache removes all stakd_ws_cache_v1:* and sensitive keys on sign-out while preserving device theme', () => {
  const storage = createMockStorage({
    'stakd_ws_cache_v1:user-a': '{"v":1,"profile":{"uid":"user-a"}}',
    'stakd_ws_cache_v1:user-b': '{"v":1,"profile":{"uid":"user-b"}}',
    stakd_daily_reminder_pref_v1: '{"enabled":true}',
    stakd_active_space_id: 'spc_123',
    stakd_space_invite_meta_v1: '{"spc_123":{"inviteCode":"SECRET1234"}}',
    stakd_cat_group_order_v1: '{"grp_1":0}',
    stakd_cat_item_order_v1: '{"cat_1":0}',
    stakd_theme_pref: 'dark',
    stakd_date_format_v1: 'words',
  });

  clearLocalWorkspaceCache(storage);

  assert.equal(storage.getItem('stakd_ws_cache_v1:user-a'), null);
  assert.equal(storage.getItem('stakd_ws_cache_v1:user-b'), null);
  assert.equal(storage.getItem('stakd_daily_reminder_pref_v1'), null);
  assert.equal(storage.getItem('stakd_active_space_id'), null);
  assert.equal(storage.getItem('stakd_space_invite_meta_v1'), null);
  assert.equal(storage.getItem('stakd_cat_group_order_v1'), null);
  assert.equal(storage.getItem('stakd_cat_item_order_v1'), null);
  assert.equal(storage.getItem('stakd_theme_pref'), 'dark');
  assert.equal(storage.getItem('stakd_date_format_v1'), 'words');
});

test('makeInviteCode generates 10-character unambiguous uppercase codes', () => {
  const code = makeInviteCode();
  assert.equal(code.length, 10);
  assert.match(code, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{10}$/);
});

test('buildChartCss strips unsafe characters from keys and drops unsafe CSS colors', () => {
  const css = buildChartCss('chart-1', {
    'cat_0}</style><script>': {
      colors: {
        light: ['#7A73C4', 'red; }</style><img src=x>', 'url(https://evil.test/x)'],
        dark: ['#A39BF2'],
      },
    },
  });
  assert.equal(css.includes('</style>'), false);
  assert.equal(css.includes('<script>'), false);
  assert.equal(css.includes('url('), false);
  assert.ok(css.includes('--color-cat_0stylescript-0: #7A73C4;'));
});
