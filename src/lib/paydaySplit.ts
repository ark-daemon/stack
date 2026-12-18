import type {
  Account,
  Goal,
  PaydaySchedule,
  PaydaySplitItem,
  PaydaySplitPlan,
  Pocket,
} from '../types/finance';

export const MAX_PAYDAY_SPLIT_ITEMS = 10;

export interface PaydaySplitBreakdownRow {
  item: PaydaySplitItem;
  computedAmount: number;
  sharePct: number;
}

export interface PaydaySplitBreakdown {
  rows: PaydaySplitBreakdownRow[];
  allocatedTotal: number;
  unallocatedRemainder: number;
  isOverAllocated: boolean;
  allocatedPct: number;
}

function roundMoney2(n: number): number {
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

export function computePaydaySplitBreakdown(
  netPay: number,
  items: PaydaySplitItem[]
): PaydaySplitBreakdown {
  const safeNet = Number.isFinite(netPay) && netPay > 0 ? roundMoney2(netPay) : 0;

  let allocatedTotal = 0;
  const rows: PaydaySplitBreakdownRow[] = items.map((item) => {
    const enabled = item.enabled !== false;
    const rawValue = Number.isFinite(item.value) && item.value > 0 ? item.value : 0;
    const rawAmount = !enabled
      ? 0
      : item.mode === 'percent'
        ? (safeNet * Math.min(rawValue, 1000)) / 100
        : rawValue;
    const computedAmount = roundMoney2(Math.max(0, rawAmount));
    allocatedTotal = roundMoney2(allocatedTotal + computedAmount);
    const sharePct =
      safeNet > 0 ? Math.round((computedAmount / safeNet) * 1000) / 10 : 0;

    return {item, computedAmount, sharePct};
  });

  const unallocatedRemainder = roundMoney2(safeNet - allocatedTotal);
  const isOverAllocated = safeNet > 0 ? unallocatedRemainder < -0.005 : allocatedTotal > 0;
  const allocatedPct =
    safeNet > 0 ? Math.round((allocatedTotal / safeNet) * 1000) / 10 : 0;

  return {
    rows,
    allocatedTotal,
    unallocatedRemainder,
    isOverAllocated,
    allocatedPct,
  };
}

export function buildStarterPaydaySplitPlan(params: {
  accounts: Account[];
  pockets: Pocket[];
  goals: Goal[];
  variant?: 'regular' | 'bonus';
}): PaydaySplitPlan {
  const {accounts, pockets, goals, variant = 'regular'} = params;
  const ownedAccounts = accounts.filter((a) => a.scope !== 'together');
  const poolAccounts = ownedAccounts.length > 0 ? ownedAccounts : accounts;

  const payrollAccount =
    poolAccounts.find((a) =>
      /payroll|bpi|bdo|unionbank|metrobank|rcbc|landbank|security/i.test(
        `${a.name} ${a.institution} ${a.preset}`
      )
    ) ?? poolAccounts[0];

  const highYieldAcc = poolAccounts.find(
    (a) =>
      a.id !== payrollAccount?.id &&
      /gotyme|seabank|maribank|tonik|cimb|ownbank|netbank|komo/i.test(
        `${a.name} ${a.institution} ${a.preset}`
      )
  );
  const secondaryBankOrDigital =
    highYieldAcc ??
    poolAccounts.find((a) => a.id !== payrollAccount?.id && a.accountType === 'bank');

  const ewalletOrCash =
    poolAccounts.find(
      (a) =>
        a.id !== payrollAccount?.id &&
        a.id !== secondaryBankOrDigital?.id &&
        (a.accountType === 'ewallet' || a.accountType === 'cash')
    ) ?? poolAccounts.find((a) => a.id !== payrollAccount?.id);

  const firstPocket =
    pockets.find((p) => p.accountId === payrollAccount?.id) ?? pockets[0];
  const firstActiveGoal = goals.find((g) => g.status === 'active') ?? goals[0];

  if (variant === 'bonus') {
    const items: PaydaySplitItem[] = [
      {
        id: 'split_bonus_savings',
        label: 'Savings & Emergency',
        kind: secondaryBankOrDigital ? 'transfer' : 'keep',
        mode: 'percent',
        value: 50,
        ...(secondaryBankOrDigital ? {targetAccountId: secondaryBankOrDigital.id} : {}),
        enabled: true,
      },
      {
        id: 'split_bonus_goals',
        label: firstActiveGoal ? firstActiveGoal.name : 'Goals & Investments',
        kind: firstActiveGoal ? 'goal' : firstPocket ? 'pocket' : 'keep',
        mode: 'percent',
        value: 30,
        ...(firstActiveGoal
          ? {targetGoalId: firstActiveGoal.id}
          : firstPocket
            ? {targetPocketId: firstPocket.id}
            : {}),
        enabled: true,
      },
      {
        id: 'split_bonus_mefund',
        label: '#MeFund Treat',
        kind: ewalletOrCash ? 'transfer' : 'keep',
        mode: 'percent',
        value: 20,
        ...(ewalletOrCash ? {targetAccountId: ewalletOrCash.id} : {}),
        enabled: true,
      },
    ];
    return {
      sourceAccountId: payrollAccount?.id,
      items,
    };
  }

  const pocketOrGoalItem: PaydaySplitItem = firstPocket
    ? {
        id: 'split_reg_pocket',
        label: firstPocket.name,
        kind: 'pocket',
        mode: 'percent',
        value: 20,
        targetPocketId: firstPocket.id,
        enabled: true,
      }
    : firstActiveGoal
      ? {
          id: 'split_reg_goal',
          label: firstActiveGoal.name,
          kind: 'goal',
          mode: 'percent',
          value: 20,
          targetGoalId: firstActiveGoal.id,
          enabled: true,
        }
      : {
          id: 'split_reg_reserve',
          label: 'Savings Pocket',
          kind: 'keep',
          mode: 'percent',
          value: 20,
          enabled: true,
        };

  const items: PaydaySplitItem[] = [
    {
      id: 'split_reg_bills',
      label: 'Bills & Essentials',
      kind: 'keep',
      mode: 'percent',
      value: 40,
      enabled: true,
    },
    {
      id: 'split_reg_savings',
      label: secondaryBankOrDigital
        ? `${secondaryBankOrDigital.name} Savings`
        : 'High-Yield Savings',
      kind: secondaryBankOrDigital ? 'transfer' : 'keep',
      mode: 'percent',
      value: 25,
      ...(secondaryBankOrDigital ? {targetAccountId: secondaryBankOrDigital.id} : {}),
      enabled: true,
    },
    pocketOrGoalItem,
    {
      id: 'split_reg_mefund',
      label: '#MeFund (Guilt-Free)',
      kind: ewalletOrCash ? 'transfer' : 'keep',
      mode: 'percent',
      value: 15,
      ...(ewalletOrCash ? {targetAccountId: ewalletOrCash.id} : {}),
      enabled: true,
    },
  ];

  return {
    sourceAccountId: payrollAccount?.id,
    items,
  };
}

function parseIsoParts(iso: string): {year: number; month: number; day: number} | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (!Number.isFinite(year) || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return {year, month, day};
}

function isoToUtcMs(iso: string): number | null {
  const p = parseIsoParts(iso);
  if (!p) return null;
  return Date.UTC(p.year, p.month - 1, p.day);
}

function daysInUtcMonth(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

function toIsoDate(year: number, month1To12: number, day: number): string {
  return `${year}-${String(month1To12).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Returns true if today falls near a payday cutoff (from 1 day before through
 * 2 days after) and the user hasn't already split within the last 5 days.
 */
export function isPaydayWindow(
  todayISO: string,
  schedule?: PaydaySchedule,
  lastSplitDate?: string
): boolean {
  const todayMs = isoToUtcMs(todayISO);
  if (todayMs === null) return false;

  if (lastSplitDate) {
    const lastMs = isoToUtcMs(lastSplitDate);
    if (lastMs !== null && Math.abs(todayMs - lastMs) < 5 * 86_400_000) {
      return false;
    }
  }

  const preset = schedule?.preset ?? '15_30';
  if (preset === 'biweekly' || preset === 'irregular') {
    return false;
  }

  const parsed = parseIsoParts(todayISO)!;
  const candidateIsos: string[] = [];

  for (const offset of [-1, 0, 1]) {
    let m = parsed.month + offset;
    let y = parsed.year;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    const maxDay = daysInUtcMonth(y, m);
    if (preset === '1_15') {
      candidateIsos.push(toIsoDate(y, m, 1), toIsoDate(y, m, Math.min(15, maxDay)));
    } else if (preset === 'monthly') {
      const targetDay = Math.min(maxDay, Math.max(1, Math.round(schedule?.dayOfMonth ?? 30)));
      candidateIsos.push(toIsoDate(y, m, targetDay));
    } else {
      candidateIsos.push(
        toIsoDate(y, m, Math.min(15, maxDay)),
        toIsoDate(y, m, Math.min(30, maxDay))
      );
    }
  }

  return candidateIsos.some((iso) => {
    const candMs = isoToUtcMs(iso);
    if (candMs === null) return false;
    const diffDays = Math.round((todayMs - candMs) / 86_400_000);
    return diffDays >= -1 && diffDays <= 2;
  });
}

/**
 * Strict single-day payday check used by Home greetings & payday mode so
 * payday greetings never linger across multiple days.
 */
export function getExactPaydayStatus(
  todayISO: string,
  schedule?: PaydaySchedule
): {isExactPayday: boolean; isPaydayTomorrow: boolean} {
  const todayMs = isoToUtcMs(todayISO);
  if (todayMs === null) return {isExactPayday: false, isPaydayTomorrow: false};

  const preset = schedule?.preset ?? '15_30';
  if (preset === 'irregular' || preset === 'biweekly') {
    return {isExactPayday: false, isPaydayTomorrow: false};
  }

  const parsed = parseIsoParts(todayISO)!;
  const candidateIsos: string[] = [];

  for (const offset of [0, 1]) {
    let m = parsed.month + offset;
    let y = parsed.year;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    const maxDay = daysInUtcMonth(y, m);
    if (preset === '1_15') {
      candidateIsos.push(toIsoDate(y, m, 1), toIsoDate(y, m, Math.min(15, maxDay)));
    } else if (preset === 'monthly') {
      const targetDay = Math.min(maxDay, Math.max(1, Math.round(schedule?.dayOfMonth ?? 30)));
      candidateIsos.push(toIsoDate(y, m, targetDay));
    } else {
      candidateIsos.push(
        toIsoDate(y, m, Math.min(15, maxDay)),
        toIsoDate(y, m, Math.min(30, maxDay))
      );
    }
  }

  let isExactPayday = false;
  let isPaydayTomorrow = false;
  for (const iso of candidateIsos) {
    const candMs = isoToUtcMs(iso);
    if (candMs === null) continue;
    const diffDays = Math.round((candMs - todayMs) / 86_400_000);
    if (diffDays === 0) isExactPayday = true;
    if (diffDays === 1) isPaydayTomorrow = true;
  }

  return {isExactPayday, isPaydayTomorrow};
}
