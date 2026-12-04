import React, {useEffect, useMemo, useState} from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  Check,
  Coins,
  PiggyBank,
  Plus,
  RotateCcw,
  Sparkles,
  Target,
  Trash2,
  Wallet,
} from './icons';
import {DatePicker} from './DatePicker';
import {SelectDropdown, type SelectOption} from './SelectDropdown';
import {SheetModal} from './SheetModal';
import {useFinance} from '../context/FinanceContext';
import {useToast} from '../context/ToastContext';
import {formatCurrency, getTodayISO, makeSafeDocId} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import {
  MAX_PAYDAY_SPLIT_ITEMS,
  buildStarterPaydaySplitPlan,
  computePaydaySplitBreakdown,
} from '../lib/paydaySplit';
import {
  CURRENCIES,
  LIMITS,
  type PaydaySplitItem,
  type PaydaySplitMode,
  type PaydaySplitTargetKind,
} from '../types/finance';

interface PaydaySplitModalProps {
  open: boolean;
  onClose: () => void;
  onCompleted?: () => void;
}

const SEGMENT_COLORS = [
  'bg-[#6E63D6]',
  'bg-[#1F7A5A]',
  'bg-[#2563EB]',
  'bg-[#D97706]',
  'bg-[#DB2777]',
  'bg-[#0D9488]',
];

export const PaydaySplitModal: React.FC<PaydaySplitModalProps> = ({
  open,
  onClose,
  onCompleted,
}) => {
  const {
    profile,
    personalAccounts,
    pockets,
    personalGoals,
    currency,
    privacyMode,
    savePaydaySplitPlan,
    executePaydaySplit,
  } = useFinance();
  const {showToast} = useToast();

  const [variant, setVariant] = useState<'regular' | 'bonus'>('regular');
  const [netPayText, setNetPayText] = useState('');
  const [sourceAccountId, setSourceAccountId] = useState('');
  const [date, setDate] = useState(getTodayISO);
  const [logIncome, setLogIncome] = useState(true);
  const [incomeTitle, setIncomeTitle] = useState('Payday Salary');
  const [items, setItems] = useState<PaydaySplitItem[]>([]);
  const [savingPlan, setSavingPlan] = useState(false);
  const [running, setRunning] = useState(false);

  const starterRegular = useMemo(
    () =>
      buildStarterPaydaySplitPlan({
        accounts: personalAccounts,
        pockets,
        goals: personalGoals,
        variant: 'regular',
      }),
    [personalAccounts, pockets, personalGoals]
  );

  // Hydrate draft state whenever modal opens
  useEffect(() => {
    if (!open) return;
    const saved = profile?.paydaySplitPlan;
    const initialPlan = saved && saved.items.length > 0 ? saved : starterRegular;
    const validSource =
      initialPlan.sourceAccountId &&
      personalAccounts.some((a) => a.id === initialPlan.sourceAccountId)
        ? initialPlan.sourceAccountId
        : (starterRegular.sourceAccountId ?? personalAccounts[0]?.id ?? '');

    const suggestedAmount =
      initialPlan.lastPayAmount && initialPlan.lastPayAmount > 0
        ? String(initialPlan.lastPayAmount)
        : profile?.monthlyNetIncome && profile.monthlyNetIncome > 0
          ? String(Math.round((profile.monthlyNetIncome / 2) * 100) / 100)
          : '';

    setVariant('regular');
    setSourceAccountId(validSource);
    setNetPayText(suggestedAmount);
    setDate(getTodayISO());
    setLogIncome(true);
    setIncomeTitle('Payday Salary');
    setItems(initialPlan.items.map((it) => ({...it, enabled: it.enabled !== false})));
  }, [open, profile?.paydaySplitPlan, profile?.monthlyNetIncome, personalAccounts, starterRegular]);

  const sourceAccount = useMemo(
    () => personalAccounts.find((a) => a.id === sourceAccountId) ?? personalAccounts[0],
    [personalAccounts, sourceAccountId]
  );
  const activeCurrency = sourceAccount?.currency ?? currency;
  const currencySymbol = useMemo(
    () => CURRENCIES.find((c) => c.code === activeCurrency)?.symbol?.trim() || activeCurrency,
    [activeCurrency]
  );

  const parsedNetPay = useMemo(() => {
    const num = Number(netPayText);
    return Number.isFinite(num) && num > 0 ? Math.round(num * 100) / 100 : 0;
  }, [netPayText]);

  const breakdown = useMemo(
    () => computePaydaySplitBreakdown(parsedNetPay, items),
    [parsedNetPay, items]
  );

  const otherAccounts = useMemo(
    () => personalAccounts.filter((a) => a.id !== sourceAccount?.id),
    [personalAccounts, sourceAccount?.id]
  );

  const sourceAccountOptions: SelectOption[] = useMemo(
    () =>
      personalAccounts.map((acc) => ({
        value: acc.id,
        label: acc.name,
        meta: formatCurrency(acc.balance, acc.currency, {masked: privacyMode}),
        icon: <Wallet className="h-3.5 w-3.5 text-brand-ink" />,
      })),
    [personalAccounts, privacyMode]
  );

  const transferAccountOptions: SelectOption[] = useMemo(
    () =>
      otherAccounts.map((acc) => ({
        value: acc.id,
        label: acc.name,
        meta: formatCurrency(acc.balance, acc.currency, {masked: privacyMode}),
        icon: <ArrowLeftRight className="h-3.5 w-3.5 text-brand-ink" />,
      })),
    [otherAccounts, privacyMode]
  );

  const pocketOptions: SelectOption[] = useMemo(
    () =>
      pockets.map((p) => {
        const parent = personalAccounts.find((a) => a.id === p.accountId);
        return {
          value: p.id,
          label: p.name,
          sublabel: parent?.name,
          meta: formatCurrency(p.balance, parent?.currency ?? activeCurrency, {masked: privacyMode}),
          icon: <PiggyBank className="h-3.5 w-3.5 text-[#1F7A5A] dark:text-[#4ADEA8]" />,
        };
      }),
    [pockets, personalAccounts, activeCurrency, privacyMode]
  );

  const goalOptions: SelectOption[] = useMemo(
    () =>
      personalGoals
        .filter((g) => g.status !== 'archived')
        .map((g) => {
          const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100)) : 0;
          return {
            value: g.id,
            label: g.name,
            meta: privacyMode ? '•••••' : `${pct}%`,
            icon: <Target className="h-3.5 w-3.5 text-brand-ink" />,
          };
        }),
    [personalGoals, privacyMode]
  );

  const missingTargetRow = useMemo(
    () =>
      breakdown.rows.find(({item, computedAmount}) => {
        if (item.enabled === false || computedAmount <= 0) return false;
        if (item.kind === 'transfer') {
          return !item.targetAccountId || !otherAccounts.some((a) => a.id === item.targetAccountId);
        }
        if (item.kind === 'pocket') {
          return !item.targetPocketId || !pockets.some((p) => p.id === item.targetPocketId);
        }
        if (item.kind === 'goal') {
          return !item.targetGoalId || !personalGoals.some((g) => g.id === item.targetGoalId);
        }
        return false;
      }),
    [breakdown.rows, otherAccounts, pockets, personalGoals]
  );

  const applyStarterVariant = (nextVariant: 'regular' | 'bonus') => {
    triggerHaptic('selection');
    setVariant(nextVariant);
    const starter = buildStarterPaydaySplitPlan({
      accounts: personalAccounts,
      pockets,
      goals: personalGoals,
      variant: nextVariant,
    });
    setItems(starter.items);
    if (starter.sourceAccountId) setSourceAccountId(starter.sourceAccountId);
    setIncomeTitle(nextVariant === 'bonus' ? '13th Month / Bonus' : 'Payday Salary');
  };

  const updateItem = (id: string, patch: Partial<PaydaySplitItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? {...it, ...patch} : it)));
  };

  const handleKindChange = (item: PaydaySplitItem, nextKind: PaydaySplitTargetKind) => {
    const patch: Partial<PaydaySplitItem> = {
      kind: nextKind,
      targetAccountId: undefined,
      targetPocketId: undefined,
      targetGoalId: undefined,
    };
    if (nextKind === 'transfer') {
      patch.targetAccountId = otherAccounts[0]?.id;
    } else if (nextKind === 'pocket') {
      patch.targetPocketId = pockets[0]?.id;
    } else if (nextKind === 'goal') {
      patch.targetGoalId = personalGoals.find((g) => g.status !== 'archived')?.id;
    }
    updateItem(item.id, patch);
  };

  const toggleItemMode = (item: PaydaySplitItem) => {
    triggerHaptic('selection');
    const nextMode: PaydaySplitMode = item.mode === 'percent' ? 'fixed' : 'percent';
    let nextValue = item.value;
    if (parsedNetPay > 0) {
      if (nextMode === 'fixed') {
        nextValue = Math.round(((parsedNetPay * item.value) / 100) * 100) / 100;
      } else {
        nextValue = Math.min(100, Math.round(((item.value / parsedNetPay) * 100) * 10) / 10);
      }
    }
    updateItem(item.id, {mode: nextMode, value: nextValue});
  };

  const handleAddBucket = () => {
    if (items.length >= MAX_PAYDAY_SPLIT_ITEMS) return;
    triggerHaptic('selection');
    const suggestedKind: PaydaySplitTargetKind =
      otherAccounts.length > 0 ? 'transfer' : pockets.length > 0 ? 'pocket' : 'keep';
    setItems((prev) => [
      ...prev,
      {
        id: makeSafeDocId('ps'),
        label: `Bucket ${prev.length + 1}`,
        kind: suggestedKind,
        mode: 'percent',
        value: Math.max(0, Math.min(10, Math.round((100 - breakdown.allocatedPct) * 10) / 10)),
        ...(suggestedKind === 'transfer' && otherAccounts[0]
          ? {targetAccountId: otherAccounts[0].id}
          : {}),
        ...(suggestedKind === 'pocket' && pockets[0] ? {targetPocketId: pockets[0].id} : {}),
        enabled: true,
      },
    ]);
  };

  const handleRemoveBucket = (id: string) => {
    triggerHaptic('selection');
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleSavePlan = async () => {
    setSavingPlan(true);
    try {
      await savePaydaySplitPlan({
        sourceAccountId: sourceAccount?.id,
        lastPayAmount: parsedNetPay > 0 ? parsedNetPay : profile?.paydaySplitPlan?.lastPayAmount,
        lastSplitDate: profile?.paydaySplitPlan?.lastSplitDate,
        items,
      });
      triggerHaptic('success');
      showToast('Payday split plan saved', {tone: 'success'});
    } catch {
      showToast('Could not save payday split plan', {tone: 'danger'});
    } finally {
      setSavingPlan(false);
    }
  };

  const handleRunSplit = async () => {
    if (!sourceAccount || parsedNetPay <= 0 || breakdown.isOverAllocated || missingTargetRow) {
      return;
    }
    setRunning(true);
    try {
      const res = await executePaydaySplit({
        netPay: parsedNetPay,
        sourceAccountId: sourceAccount.id,
        date,
        logIncome,
        incomeTitle,
        items,
      });
      triggerHaptic('success');
      const parts: string[] = [];
      if (res.loggedIncome) parts.push('income logged');
      if (res.transfersCount > 0) {
        parts.push(`${res.transfersCount} ${res.transfersCount === 1 ? 'transfer' : 'transfers'}`);
      }
      if (res.pocketsCount > 0) {
        parts.push(`${res.pocketsCount} ${res.pocketsCount === 1 ? 'pocket' : 'pockets'}`);
      }
      if (res.goalsCount > 0) {
        parts.push(`${res.goalsCount} ${res.goalsCount === 1 ? 'goal' : 'goals'}`);
      }
      showToast(
        parts.length > 0 ? `Payday split done: ${parts.join(', ')}` : 'Payday split plan updated',
        {tone: 'success'}
      );
      onCompleted?.();
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to run payday split', {
        tone: 'danger',
      });
    } finally {
      setRunning(false);
    }
  };

  const enabledCount = items.filter((it) => it.enabled !== false).length;
  const kindOptions: SelectOption[] = [
    {value: 'keep', label: 'Keep in source'},
    {value: 'transfer', label: 'Transfer account'},
    {value: 'pocket', label: 'Fund pocket'},
    {value: 'goal', label: 'Fund goal'},
  ];

  const canRun =
    !running &&
    Boolean(sourceAccount) &&
    parsedNetPay > 0 &&
    !breakdown.isOverAllocated &&
    !missingTargetRow;

  const footer = (
    <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5">
      <button
        type="button"
        disabled={savingPlan || running}
        onClick={() => void handleSavePlan()}
        className="min-h-[42px] inline-flex items-center justify-center rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#141222] px-4 text-xs sm:text-sm font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#EFEFF8] dark:hover:bg-[#1D1A30] disabled:opacity-50 transition"
      >
        <span className="btn-label-stack">
          <span data-hidden={savingPlan ? 'true' : undefined}>
            <Check className="h-4 w-4 text-brand-ink" />
            <span>Save Plan</span>
          </span>
          <span data-hidden={!savingPlan ? 'true' : undefined}>
            <Check className="h-4 w-4 text-brand-ink" />
            <span>Saving…</span>
          </span>
        </span>
      </button>

      <button
        type="button"
        disabled={!canRun}
        onClick={() => void handleRunSplit()}
        className="btn-primary min-h-[42px] inline-flex items-center justify-center rounded-2xl px-5 text-xs sm:text-sm font-semibold disabled:opacity-50"
      >
        <span className="btn-label-stack">
          <span data-hidden={running ? 'true' : undefined}>
            <Coins className="h-4 w-4" />
            <span>Run Payday Split</span>
          </span>
          <span data-hidden={!running ? 'true' : undefined}>
            <Coins className="h-4 w-4" />
            <span>Splitting Payday…</span>
          </span>
        </span>
      </button>
    </div>
  );

  return (
    <SheetModal
      open={open}
      onClose={onClose}
      title="Split My Sweldo"
      subtitle="Allocate net pay across accounts, pockets, and goals in one shot."
      maxWidthClass="sm:max-w-2xl"
      footer={footer}
    >
      <div className="space-y-4">
        {/* Preset Toggle + Reset */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-2xl surface-recessed p-1 gap-1">
            <button
              type="button"
              onClick={() => applyStarterVariant('regular')}
              className={`min-h-[34px] rounded-xl px-3 text-xs font-semibold transition ${
                variant === 'regular'
                  ? 'bg-[#FFFFFF] dark:bg-[#1C192E] text-brand-ink shadow-sm'
                  : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
              }`}
            >
              Regular Cutoff
            </button>
            <button
              type="button"
              onClick={() => applyStarterVariant('bonus')}
              className={`min-h-[34px] inline-flex items-center gap-1 rounded-xl px-3 text-xs font-semibold transition ${
                variant === 'bonus'
                  ? 'bg-[#FFFFFF] dark:bg-[#1C192E] text-brand-ink shadow-sm'
                  : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>13th Month / Bonus</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => applyStarterVariant(variant)}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-brand-ink transition"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset starter</span>
          </button>
        </div>

        {/* Empty Accounts Guard */}
        {personalAccounts.length === 0 ? (
          <div className="rounded-2xl border border-[#E2E0EC] dark:border-[#262338] surface-recessed p-4 flex items-start gap-3">
            <AlertCircle className="h-5 w-5 shrink-0 text-[#D97706] mt-0.5" />
            <div className="min-w-0 text-xs text-[#4E5D6C] dark:text-[#9AA8B6] space-y-1">
              <p className="font-semibold text-[#111820] dark:text-[#F1F5F9]">
                Add a personal account first
              </p>
              <p>
                Create your payroll bank or main e-wallet in Accounts before running a payday
                split.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Payday Header Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="payday-net-amount"
                  className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5"
                >
                  Net Pay ({activeCurrency})
                </label>
                <div className="relative flex items-center">
                  <span className="pointer-events-none absolute left-3.5 text-sm font-semibold text-[#4E5D6C] dark:text-[#9AA8B6]">
                    {currencySymbol}
                  </span>
                  <input
                    id="payday-net-amount"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    max={LIMITS.AMOUNT_MAX}
                    placeholder="25000"
                    value={netPayText}
                    onChange={(e) => setNetPayText(e.target.value)}
                    className="w-full min-h-[42px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#FFFFFF] dark:bg-[#0F0D18] pl-9 pr-3.5 text-sm font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:outline-none focus:ring-2 focus:ring-brand-ink/30"
                  />
                </div>
              </div>

              <div>
                <span className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                  Receiving Account
                </span>
                <SelectDropdown
                  value={sourceAccount?.id ?? ''}
                  onChange={setSourceAccountId}
                  options={sourceAccountOptions}
                  placeholder="Select payroll account"
                />
              </div>

              <div>
                <span className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                  Payday Date
                </span>
                <DatePicker value={date} onChange={setDate} variant="field" ariaLabel="Payday Date" />
              </div>

              <div>
                <label
                  htmlFor="payday-income-title"
                  className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5"
                >
                  Income Label
                </label>
                <input
                  id="payday-income-title"
                  type="text"
                  maxLength={LIMITS.MERCHANT_MAX}
                  value={incomeTitle}
                  disabled={!logIncome}
                  onChange={(e) => setIncomeTitle(e.target.value)}
                  placeholder="Payday Salary"
                  className="w-full min-h-[42px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#FFFFFF] dark:bg-[#0F0D18] px-3.5 text-sm text-[#111820] dark:text-[#F1F5F9] disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-brand-ink/30"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none text-xs font-medium text-[#111820] dark:text-[#F1F5F9]">
              <input
                type="checkbox"
                checked={logIncome}
                onChange={(e) => setLogIncome(e.target.checked)}
                className="h-4 w-4 rounded border-[#CFCDE0] dark:border-[#34304B] accent-[#6E63D6]"
              />
              <span>
                Also log {parsedNetPay > 0 ? formatCurrency(parsedNetPay, activeCurrency) : 'net pay'}{' '}
                as an Income transaction in {sourceAccount?.name ?? 'source account'}
              </span>
            </label>

            {/* Proportional Allocation Meter */}
            <div className="surface-recessed rounded-2xl p-3.5 space-y-2.5">
              <div className="min-h-[24px] flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9] truncate">
                  Allocated: {formatCurrency(breakdown.allocatedTotal, activeCurrency)} (
                  {breakdown.allocatedPct}%)
                </span>

                {breakdown.isOverAllocated ? (
                  <span className="inline-flex min-h-[24px] shrink-0 items-center gap-1 rounded-full bg-[#FCEEEF] dark:bg-[#32171D] px-2.5 font-semibold tabular-nums text-[#C84050] dark:text-[#F87D8A] whitespace-nowrap">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    Over by{' '}
                    {formatCurrency(
                      Math.max(0, breakdown.allocatedTotal - parsedNetPay),
                      activeCurrency
                    )}
                  </span>
                ) : (
                  <span className="inline-flex min-h-[24px] shrink-0 items-center gap-1 font-medium tabular-nums text-[#4E5D6C] dark:text-[#9AA8B6] whitespace-nowrap">
                    Left:{' '}
                    <strong className="text-[#111820] dark:text-[#F1F5F9]">
                      {formatCurrency(breakdown.unallocatedRemainder, activeCurrency)}
                    </strong>
                  </span>
                )}
              </div>

              <div
                aria-label="Payday allocation bar"
                className="h-2.5 w-full rounded-full bg-[#111820]/[0.07] dark:bg-white/[0.08] overflow-hidden flex"
              >
                {breakdown.isOverAllocated ? (
                  <div className="h-full w-full bg-[#E55364]" />
                ) : (
                  breakdown.rows.map((row, idx) =>
                    row.sharePct > 0 ? (
                      <div
                        key={row.item.id}
                        style={{width: `${Math.min(100, row.sharePct)}%`}}
                        className={`h-full ${SEGMENT_COLORS[idx % SEGMENT_COLORS.length]} transition-[width] duration-150`}
                        title={`${row.item.label}: ${formatCurrency(row.computedAmount, activeCurrency)}`}
                      />
                    ) : null
                  )
                )}
              </div>

              <p
                aria-live="polite"
                className={`min-h-[2.25rem] sm:min-h-[1.25rem] flex items-center gap-1.5 text-xs leading-snug ${
                  breakdown.isOverAllocated || missingTargetRow
                    ? 'font-medium text-[#C84050] dark:text-[#F87D8A]'
                    : 'text-[#738291] dark:text-[#6E7E8F]'
                }`}
              >
                {breakdown.isOverAllocated ? (
                  <>
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>Total splits exceed net pay. Reduce or uncheck a bucket before running.</span>
                  </>
                ) : missingTargetRow ? (
                  <>
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      Pick a destination for “{missingTargetRow.item.label}” or switch to Keep.
                    </span>
                  </>
                ) : (
                  <span>Check or adjust buckets below — changes stay within net pay.</span>
                )}
              </p>
            </div>

            {/* Bucket Checklist */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#4E5D6C] dark:text-[#9AA8B6]">
                  Split Checklist ({enabledCount} active)
                </p>
                <button
                  type="button"
                  disabled={items.length >= MAX_PAYDAY_SPLIT_ITEMS}
                  onClick={handleAddBucket}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#141222] px-3 text-xs font-semibold text-brand-ink hover:bg-[#EFEFF8] dark:hover:bg-[#1D1A30] disabled:opacity-45 transition"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Bucket</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {breakdown.rows.map(({item, computedAmount}, idx) => {
                  const isEnabled = item.enabled !== false;
                  return (
                    <div
                      key={item.id}
                      className={`rounded-2xl border p-3 space-y-2.5 transition ${
                        isEnabled
                          ? 'border-[#E2E0EC] dark:border-[#262338] bg-[#FFFFFF] dark:bg-[#0F0D18]'
                          : 'border-[#E2E0EC]/60 dark:border-[#262338]/60 bg-[#F8F7FC]/60 dark:bg-[#0F0D18]/50 opacity-70'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={isEnabled}
                          aria-label={`Include ${item.label}`}
                          onChange={(e) => updateItem(item.id, {enabled: e.target.checked})}
                          className="h-4 w-4 shrink-0 rounded border-[#CFCDE0] dark:border-[#34304B] accent-[#6E63D6]"
                        />
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                            SEGMENT_COLORS[idx % SEGMENT_COLORS.length]
                          }`}
                        />
                        <input
                          type="text"
                          value={item.label}
                          maxLength={48}
                          aria-label="Bucket label"
                          onChange={(e) => updateItem(item.id, {label: e.target.value})}
                          className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-[#111820] dark:text-[#F1F5F9] focus:outline-none focus:underline"
                        />
                        <span className="shrink-0 text-xs sm:text-sm font-semibold tabular-nums text-brand-ink">
                          {formatCurrency(computedAmount, activeCurrency)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveBucket(item.id)}
                          aria-label={`Remove ${item.label}`}
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[#738291] hover:text-[#C84050] hover:bg-[#FCEEEF] dark:hover:bg-[#32171D] transition"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <div className="sm:col-span-4">
                          <SelectDropdown
                            variant="compact"
                            value={item.kind}
                            onChange={(val) =>
                              handleKindChange(item, val as PaydaySplitTargetKind)
                            }
                            options={kindOptions}
                          />
                        </div>

                        <div className="sm:col-span-5">
                          {item.kind === 'keep' && (
                            <div className="min-h-[38px] rounded-xl surface-recessed px-3 flex items-center text-xs text-[#4E5D6C] dark:text-[#9AA8B6] truncate">
                              Stays in {sourceAccount?.name || 'source'}
                            </div>
                          )}

                          {item.kind === 'transfer' &&
                            (transferAccountOptions.length > 0 ? (
                              <SelectDropdown
                                variant="compact"
                                value={item.targetAccountId ?? ''}
                                onChange={(val) => updateItem(item.id, {targetAccountId: val})}
                                options={transferAccountOptions}
                                placeholder="Pick destination account"
                              />
                            ) : (
                              <div className="min-h-[38px] rounded-xl bg-[#FCEEEF] dark:bg-[#32171D] px-3 flex items-center text-xs text-[#C84050] dark:text-[#F87D8A]">
                                Add another account first
                              </div>
                            ))}

                          {item.kind === 'pocket' &&
                            (pocketOptions.length > 0 ? (
                              <SelectDropdown
                                variant="compact"
                                value={item.targetPocketId ?? ''}
                                onChange={(val) => updateItem(item.id, {targetPocketId: val})}
                                options={pocketOptions}
                                placeholder="Pick pocket"
                              />
                            ) : (
                              <div className="min-h-[38px] rounded-xl bg-[#FCEEEF] dark:bg-[#32171D] px-3 flex items-center text-xs text-[#C84050] dark:text-[#F87D8A]">
                                Create a pocket first
                              </div>
                            ))}

                          {item.kind === 'goal' &&
                            (goalOptions.length > 0 ? (
                              <SelectDropdown
                                variant="compact"
                                value={item.targetGoalId ?? ''}
                                onChange={(val) => updateItem(item.id, {targetGoalId: val})}
                                options={goalOptions}
                                placeholder="Pick goal"
                              />
                            ) : (
                              <div className="min-h-[38px] rounded-xl bg-[#FCEEEF] dark:bg-[#32171D] px-3 flex items-center text-xs text-[#C84050] dark:text-[#F87D8A]">
                                Create a goal first
                              </div>
                            ))}
                        </div>

                        <div className="sm:col-span-3 flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => toggleItemMode(item)}
                            title={
                              item.mode === 'percent'
                                ? 'Switch to fixed amount'
                                : 'Switch to percentage'
                            }
                            className="min-h-[38px] min-w-[38px] shrink-0 rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#141222] px-2 text-xs font-semibold text-brand-ink hover:bg-[#EFEFF8] dark:hover:bg-[#1D1A30] transition"
                          >
                            {item.mode === 'percent' ? '%' : currencySymbol}
                          </button>
                          <input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="any"
                            max={item.mode === 'percent' ? 100 : LIMITS.AMOUNT_MAX}
                            aria-label={`${item.label} value`}
                            value={item.value}
                            onChange={(e) => {
                              const raw = Number(e.target.value);
                              updateItem(item.id, {
                                value: Number.isFinite(raw) && raw >= 0 ? raw : 0,
                              });
                            }}
                            className="min-w-0 w-full min-h-[38px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-[#FFFFFF] dark:bg-[#0F0D18] px-2.5 text-right text-xs sm:text-sm font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:outline-none focus:ring-2 focus:ring-brand-ink/30"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </SheetModal>
  );
};
