import {
  getHoldingMarketValue,
  type Account,
  type CurrencyCode,
  type Holding,
  type LiquidityTier,
  type PaydaySchedule,
  type RecurringItem,
  type Transaction,
  type UserProfile,
} from '../types/finance';
import {
  isAccountExcludedFromSafeToSpend,
  isBalanceAdjustmentTransaction,
} from './ledgerEngine';
import {addMoney, roundMoney, subMoney, sumMoney} from './moneyMath';

export const DEFAULT_PAYDAY_SCHEDULE: PaydaySchedule = {preset: '15_30'};
export const DEFAULT_WORK_HOURS_PER_MONTH = 160;

export function isAccountLowBalance(
  acc: Pick<Account, 'balance' | 'lowBalanceThreshold'>
): boolean {
  const threshold = acc.lowBalanceThreshold;
  if (typeof threshold !== 'number' || !Number.isFinite(threshold) || threshold <= 0) {
    return false;
  }
  return acc.balance <= threshold;
}

export function resolveEffectiveHourlyRate(
  profile?: Pick<UserProfile, 'hourlyRate' | 'monthlyNetIncome' | 'workHoursPerMonth'> | null
): number | null {
  if (!profile) return null;
  if (
    typeof profile.hourlyRate === 'number' &&
    Number.isFinite(profile.hourlyRate) &&
    profile.hourlyRate > 0
  ) {
    return profile.hourlyRate;
  }
  if (
    typeof profile.monthlyNetIncome === 'number' &&
    Number.isFinite(profile.monthlyNetIncome) &&
    profile.monthlyNetIncome > 0
  ) {
    const hours =
      typeof profile.workHoursPerMonth === 'number' &&
      Number.isFinite(profile.workHoursPerMonth) &&
      profile.workHoursPerMonth > 0
        ? profile.workHoursPerMonth
        : DEFAULT_WORK_HOURS_PER_MONTH;
    return profile.monthlyNetIncome / hours;
  }
  return null;
}

export function formatHoursOfWork(amountBase: number, hourlyRate: number | null): string | null {
  if (
    !Number.isFinite(amountBase) ||
    amountBase <= 0 ||
    hourlyRate === null ||
    !Number.isFinite(hourlyRate) ||
    hourlyRate <= 0
  ) {
    return null;
  }
  const hours = amountBase / hourlyRate;
  if (!Number.isFinite(hours) || hours <= 0) return null;
  if (hours < 1) {
    return `~${Math.max(1, Math.round(hours * 60))}m of work`;
  }
  if (hours < 10) {
    const label = hours.toFixed(1).replace(/\.0$/, '');
    return `${label} ${label === '1' ? 'hr' : 'hrs'} of work`;
  }
  if (hours < 40) {
    return `${Math.round(hours)} hrs of work`;
  }
  return `${(hours / 8).toFixed(1).replace(/\.0$/, '')} workdays`;
}

export const LIQUIDITY_TIER_META: Record<
  LiquidityTier,
  {label: string; shortLabel: string; description: string}
> = {
  liquid: {
    label: 'Cash & Banks',
    shortLabel: 'Cash',
    description: 'Banks, e-wallets, cash, and multi-currency wallets you can spend right now',
  },
  marketable: {
    label: 'Stocks & Crypto',
    shortLabel: 'Invested',
    description: 'Stocks, ETFs, and crypto you can sell within a few days',
  },
  locked: {
    label: 'Long-Term & Property',
    shortLabel: 'Locked',
    description: 'MP2, time deposits, property, and policy cash value',
  },
};

const LOCKED_INSTRUMENT_REGEX =
  /\bmp2\b|pag-?ibig|time\s*deposit|fixed\s*deposit|\btd\b|\brtb\b|treasury|bond|retirement|pension|\bsss\b|\bgsis\b|insurance|cash\s*value|locked|trust\s*fund/i;

export function isExcludedFromCashflow(
  tx: Pick<Transaction, 'type' | 'isReconciliation' | 'isBalanceAdjustment'>
): boolean {
  return tx.type === 'transfer' || isBalanceAdjustmentTransaction(tx);
}

export function getTransactionSourceDeduction(
  tx: Pick<Transaction, 'type' | 'amount' | 'fee' | 'transferFee'>
): number {
  const base = Number.isFinite(tx.amount) && tx.amount > 0 ? roundMoney(tx.amount) : 0;
  if (tx.type === 'transfer') {
    const fee =
      tx.transferFee && Number.isFinite(tx.transferFee) && tx.transferFee > 0
        ? roundMoney(tx.transferFee)
        : 0;
    return addMoney(base, fee);
  }
  if (tx.type === 'expense') {
    const fee = tx.fee && Number.isFinite(tx.fee) && tx.fee > 0 ? roundMoney(tx.fee) : 0;
    return addMoney(base, fee);
  }
  return base;
}

export function getTransactionCashback(tx: Pick<Transaction, 'type' | 'cashback'>): number {
  if (tx.type !== 'expense') return 0;
  return typeof tx.cashback === 'number' && Number.isFinite(tx.cashback) && tx.cashback > 0
    ? tx.cashback
    : 0;
}

export interface CashbackSummary {
  total: number;
  count: number;
}

export function computeCashbackSummary(
  transactions: Pick<
    Transaction,
    'type' | 'cashback' | 'currency' | 'monthKey' | 'isReconciliation' | 'isBalanceAdjustment'
  >[],
  convertToBase: (amount: number, from: CurrencyCode) => number,
  baseCurrency: CurrencyCode,
  monthKey?: string
): CashbackSummary {
  const totals: number[] = [];
  let count = 0;
  for (const tx of transactions) {
    if (isExcludedFromCashflow(tx)) continue;
    if (monthKey && tx.monthKey !== monthKey) continue;
    const cb = getTransactionCashback(tx);
    if (cb <= 0) continue;
    totals.push(convertToBase(cb, tx.currency ?? baseCurrency));
    count += 1;
  }
  return {
    total: sumMoney(totals),
    count,
  };
}

export interface MerchantHistorySummary {
  merchant: string;
  count: number;
  totalBase: number;
  ytdCount: number;
  ytdBase: number;
  averageBase: number;
  lastDate: string | null;
}

export function computeMerchantHistory(
  transactions: Pick<
    Transaction,
    | 'type'
    | 'amount'
    | 'currency'
    | 'merchant'
    | 'date'
    | 'isReconciliation'
    | 'isBalanceAdjustment'
    | 'baseAmountSnapshot'
    | 'baseCurrencyAtTx'
    | 'fxRateAtTx'
  >[],
  merchant: string,
  convertToBase: (amount: number, from: CurrencyCode) => number,
  baseCurrency: CurrencyCode,
  yearPrefix?: string
): MerchantHistorySummary {
  const cleanMerchant = merchant.trim();
  const normalized = cleanMerchant.toLowerCase();
  if (!normalized) {
    return {
      merchant: cleanMerchant,
      count: 0,
      totalBase: 0,
      ytdCount: 0,
      ytdBase: 0,
      averageBase: 0,
      lastDate: null,
    };
  }

  let count = 0;
  const allBaseAmounts: number[] = [];
  let ytdCount = 0;
  const ytdBaseAmounts: number[] = [];
  let lastDate: string | null = null;

  for (const tx of transactions) {
    if (isExcludedFromCashflow(tx)) continue;
    if ((tx.merchant || '').trim().toLowerCase() !== normalized) continue;
    const txCurr = tx.currency ?? baseCurrency;
    const baseAmt =
      txCurr !== baseCurrency &&
      typeof tx.baseAmountSnapshot === 'number' &&
      Number.isFinite(tx.baseAmountSnapshot) &&
      (!tx.baseCurrencyAtTx || tx.baseCurrencyAtTx === baseCurrency)
        ? roundMoney(tx.baseAmountSnapshot)
        : convertToBase(tx.amount, txCurr);
    count += 1;
    allBaseAmounts.push(baseAmt);
    if (yearPrefix && tx.date.startsWith(yearPrefix)) {
      ytdCount += 1;
      ytdBaseAmounts.push(baseAmt);
    }
    if (!lastDate || tx.date > lastDate) {
      lastDate = tx.date;
    }
  }

  const totalBase = sumMoney(allBaseAmounts);
  const ytdBase = sumMoney(ytdBaseAmounts);

  return {
    merchant: cleanMerchant,
    count,
    totalBase,
    ytdCount,
    ytdBase,
    averageBase: count > 0 ? roundMoney(totalBase / count) : 0,
    lastDate,
  };
}

export function getLoanMonthlyInstallment(
  loan: Pick<{monthlyInstallment: number; paymentFrequency?: 'monthly' | 'twice_monthly'}, 'monthlyInstallment' | 'paymentFrequency'>
): number {
  const base = Number.isFinite(loan.monthlyInstallment) && loan.monthlyInstallment > 0 ? loan.monthlyInstallment : 0;
  return loan.paymentFrequency === 'twice_monthly' ? Math.round(base * 2 * 100) / 100 : base;
}

export function getNextLoanDueDate(
  loan: Pick<{dueDay: number; paymentFrequency?: 'monthly' | 'twice_monthly'; secondDueDay?: number}, 'dueDay' | 'paymentFrequency' | 'secondDueDay'>,
  todayISO: string
): string {
  const [y, m, d] = todayISO.split('-').map(Number);
  const year = y || new Date().getFullYear();
  const monthIdx = (m || 1) - 1;
  const todayDay = d || 1;
  const dueDays =
    loan.paymentFrequency === 'twice_monthly'
      ? Array.from(
          new Set([
            Math.max(1, Math.min(31, loan.dueDay || 15)),
            Math.max(1, Math.min(31, loan.secondDueDay || (loan.dueDay <= 15 ? 30 : 15))),
          ])
        ).sort((a, b) => a - b)
      : [Math.max(1, Math.min(31, loan.dueDay || 15))];

  const clampDay = (yr: number, mIdx: number, rawDay: number) => {
    const dim = new Date(yr, mIdx + 1, 0).getDate();
    return Math.min(dim, rawDay);
  };

  for (const rawDay of dueDays) {
    const clamped = clampDay(year, monthIdx, rawDay);
    if (clamped >= todayDay) {
      return `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(clamped).padStart(2, '0')}`;
    }
  }
  const nextMonthDate = new Date(year, monthIdx + 1, 1);
  const ny = nextMonthDate.getFullYear();
  const nmIdx = nextMonthDate.getMonth();
  const firstClamped = clampDay(ny, nmIdx, dueDays[0]);
  return `${ny}-${String(nmIdx + 1).padStart(2, '0')}-${String(firstClamped).padStart(2, '0')}`;
}

export function inferAccountLiquidityTier(
  acc: Pick<Account, 'accountType' | 'name' | 'institution' | 'preset'>
): LiquidityTier {
  if (acc.accountType === 'stocks' || acc.accountType === 'crypto') {
    return 'marketable';
  }
  const haystack = `${acc.name ?? ''} ${acc.institution ?? ''} ${acc.preset ?? ''}`;
  if (LOCKED_INSTRUMENT_REGEX.test(haystack)) {
    return 'locked';
  }
  return 'liquid';
}

export function resolveAccountLiquidityTier(
  acc: Pick<Account, 'liquidityTier' | 'accountType' | 'name' | 'institution' | 'preset'>
): LiquidityTier {
  return acc.liquidityTier ?? inferAccountLiquidityTier(acc);
}

export function inferHoldingLiquidityTier(
  h: Pick<Holding, 'assetClass' | 'name' | 'symbol' | 'institution'>
): LiquidityTier {
  if (
    h.assetClass === 'stocks' ||
    h.assetClass === 'etfs' ||
    h.assetClass === 'crypto' ||
    h.assetClass === 'gold'
  ) {
    return 'marketable';
  }
  if (
    h.assetClass === 'fixed_income' ||
    h.assetClass === 'govt_savings' ||
    h.assetClass === 'real_estate' ||
    h.assetClass === 'vehicles' ||
    h.assetClass === 'business' ||
    h.assetClass === 'other' ||
    h.assetClass === 'debt'
  ) {
    return 'locked';
  }
  const haystack = `${h.name ?? ''} ${h.symbol ?? ''} ${h.institution ?? ''}`;
  if (LOCKED_INSTRUMENT_REGEX.test(haystack)) {
    return 'locked';
  }
  return 'liquid';
}

export function resolveHoldingLiquidityTier(
  h: Pick<Holding, 'liquidityTier' | 'assetClass' | 'name' | 'symbol' | 'institution'>
): LiquidityTier {
  return h.liquidityTier ?? inferHoldingLiquidityTier(h);
}

export function formatPaydayScheduleLabel(schedule?: PaydaySchedule): string {
  const resolved = schedule ?? DEFAULT_PAYDAY_SCHEDULE;
  if (resolved.preset === '1_15') return '1st & 15th';
  if (resolved.preset === 'biweekly') return 'Every 2 weeks';
  if (resolved.preset === 'irregular') return 'Irregular (30d buffer)';
  if (resolved.preset === 'monthly') {
    const day = Math.min(31, Math.max(1, Math.round(resolved.dayOfMonth ?? 30)));
    return `Monthly (${ordinalDay(day)})`;
  }
  return '15th & 30th';
}

function ordinalDay(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
  switch (day % 10) {
    case 1:
      return `${day}st`;
    case 2:
      return `${day}nd`;
    case 3:
      return `${day}rd`;
    default:
      return `${day}th`;
  }
}

function daysInMonth(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

function toIsoDate(year: number, month1To12: number, day: number): string {
  return `${year}-${String(month1To12).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseIsoDate(iso: string): {year: number; month: number; day: number} | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (!Number.isFinite(year) || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return {year, month, day};
}

function getCandidateDaysForMonth(
  year: number,
  month: number,
  schedule: PaydaySchedule
): number[] {
  const maxDay = daysInMonth(year, month);
  if (schedule.preset === '1_15') {
    return [1, Math.min(15, maxDay)];
  }
  if (schedule.preset === 'monthly') {
    const rawDay = Math.min(31, Math.max(1, Math.round(schedule.dayOfMonth ?? 30)));
    return [Math.min(rawDay, maxDay)];
  }
  return [Math.min(15, maxDay), Math.min(30, maxDay)];
}

export function computeNextPaydayDate(
  todayISO: string,
  schedule?: PaydaySchedule
): {nextPaydayISO: string; daysUntil: number} {
  const resolved = schedule ?? DEFAULT_PAYDAY_SCHEDULE;
  const parsed = parseIsoDate(todayISO);
  if (!parsed) {
    return {nextPaydayISO: todayISO, daysUntil: 0};
  }

  if (resolved.preset === 'biweekly' || resolved.preset === 'irregular') {
    const offsetDays = resolved.preset === 'biweekly' ? 14 : 30;
    const baseMs = Date.UTC(parsed.year, parsed.month - 1, parsed.day);
    const nextDate = new Date(baseMs + offsetDays * 86_400_000);
    return {
      nextPaydayISO: toIsoDate(
        nextDate.getUTCFullYear(),
        nextDate.getUTCMonth() + 1,
        nextDate.getUTCDate()
      ),
      daysUntil: offsetDays,
    };
  }

  const curCandidates = getCandidateDaysForMonth(parsed.year, parsed.month, resolved).map((d) =>
    toIsoDate(parsed.year, parsed.month, d)
  );
  const nextInCurrent = curCandidates.find((iso) => iso > todayISO);

  let nextPaydayISO = nextInCurrent;
  if (!nextPaydayISO) {
    const nextMonth = parsed.month === 12 ? 1 : parsed.month + 1;
    const nextYear = parsed.month === 12 ? parsed.year + 1 : parsed.year;
    const nextCandidates = getCandidateDaysForMonth(nextYear, nextMonth, resolved);
    nextPaydayISO = toIsoDate(nextYear, nextMonth, nextCandidates[0]);
  }

  const parsedNext = parseIsoDate(nextPaydayISO)!;
  const msToday = Date.UTC(parsed.year, parsed.month - 1, parsed.day);
  const msNext = Date.UTC(parsedNext.year, parsedNext.month - 1, parsedNext.day);
  const daysUntil = Math.max(0, Math.round((msNext - msToday) / 86_400_000));
  return {nextPaydayISO, daysUntil};
}

export interface SafeToSpendSourceRow {
  id: string;
  name: string;
  subtitle: string;
  amountBase: number;
}

export interface SafeToSpendBillRow {
  id: string;
  title: string;
  dueDate: string;
  amountBase: number;
  isOverdue: boolean;
}

export interface SafeToSpendResult {
  safeToSpend: number;
  liquidTotal: number;
  billsTotal: number;
  nextPaydayISO: string;
  daysUntilPayday: number;
  liquidSources: SafeToSpendSourceRow[];
  upcomingBills: SafeToSpendBillRow[];
}

export function computeSafeToSpend(params: {
  accounts: Account[];
  holdings: Holding[];
  recurringItems: RecurringItem[];
  todayISO: string;
  schedule?: PaydaySchedule;
  convertToBase: (amount: number, from: CurrencyCode) => number;
  baseCurrency: CurrencyCode;
}): SafeToSpendResult {
  const {accounts, holdings, recurringItems, todayISO, schedule, convertToBase, baseCurrency} =
    params;
  const {nextPaydayISO, daysUntil} = computeNextPaydayDate(todayISO, schedule);

  const liquidSources: SafeToSpendSourceRow[] = [];

  for (const acc of accounts) {
    if (resolveAccountLiquidityTier(acc) !== 'liquid') continue;
    if (isAccountExcludedFromSafeToSpend(acc)) continue;
    const amountBase = convertToBase(acc.balance, acc.currency);
    liquidSources.push({
      id: `acc_${acc.id}`,
      name: acc.name,
      subtitle: acc.institution || acc.currency,
      amountBase,
    });
  }

  for (const h of holdings) {
    if (h.assetClass !== 'cash') continue;
    if (resolveHoldingLiquidityTier(h) !== 'liquid') continue;
    const amountBase = convertToBase(getHoldingMarketValue(h), h.currency ?? baseCurrency);
    if (amountBase <= 0) continue;
    liquidSources.push({
      id: `hold_${h.id}`,
      name: h.name,
      subtitle: h.institution || h.currency || baseCurrency,
      amountBase,
    });
  }

  liquidSources.sort((a, b) => b.amountBase - a.amountBase);

  const upcomingBills: SafeToSpendBillRow[] = recurringItems
    .filter(
      (item) =>
        item.status === 'active' &&
        item.type === 'expense' &&
        item.nextDueDate <= nextPaydayISO
    )
    .map((item) => ({
      id: item.id,
      title: item.title,
      dueDate: item.nextDueDate,
      amountBase: convertToBase(item.amount, item.currency),
      isOverdue: item.nextDueDate < todayISO,
    }))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const liquidTotal = sumMoney(liquidSources.map((r) => r.amountBase));
  const billsTotal = sumMoney(upcomingBills.map((r) => r.amountBase));
  const safeToSpend = subMoney(liquidTotal, billsTotal);

  return {
    safeToSpend,
    liquidTotal,
    billsTotal,
    nextPaydayISO,
    daysUntilPayday: daysUntil,
    liquidSources,
    upcomingBills,
  };
}

export interface BalanceReconciliationPreview {
  spendableBalance: number;
  pocketsTotal: number;
  recordedTotal: number;
  actualTotal: number;
  delta: number;
  nextSpendableBalance: number;
}

export function computeAccountReconciliation(params: {
  spendableBalance: number;
  pocketsTotal: number;
  actualTotal: number;
}): BalanceReconciliationPreview {
  const spendableBalance = roundMoney(params.spendableBalance);
  const pocketsTotal = Math.max(0, roundMoney(params.pocketsTotal));
  const recordedTotal = addMoney(spendableBalance, pocketsTotal);
  const actualTotal = roundMoney(params.actualTotal);
  const delta = subMoney(actualTotal, recordedTotal);
  const nextSpendableBalance = addMoney(spendableBalance, delta);
  return {
    spendableBalance,
    pocketsTotal,
    recordedTotal,
    actualTotal,
    delta,
    nextSpendableBalance,
  };
}
