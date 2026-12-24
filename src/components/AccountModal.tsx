import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Check, ChevronDown, Plus, Scale, Search, Trash2, X} from './icons';
import {useFinance} from '../context/FinanceContext';
import {toast} from 'sonner';
import {
  computeAccountReconciliation,
  inferAccountLiquidityTier,
} from '../lib/financeMetrics';
import {formatCurrency, formatNumericInput, parseNumericInput} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import {buildInstitutionSearchResults} from '../lib/institutionSearch';
import {CurrencyPicker} from './CurrencyPicker';
import {InlineFormError} from './InlineFormError';
import {
  ACCENT_TONE_PICKER_KEYS,
  ACCOUNT_PRESETS,
  CATEGORY_COLOR_META,
  INSTITUTION_DIRECTORY,
  LIMITS,
  type Account,
  type AccountType,
  type CategoryColor,
  type CurrencyCode,
  type InstitutionDirectoryItem,
  type LiquidityTier,
  type ReconcileBalanceMode,
} from '../types/finance';
import {AccountLogo, getBrandLabel, resolveAccountBrand} from './AccountLogo';
import {FloatingPopover} from './FloatingPopover';
import {SelectDropdown} from './SelectDropdown';
import {SheetModal} from './SheetModal';
import {SpaceDropdown} from './SpaceDropdown';

interface AccountModalProps {
  open: boolean;
  editing?: Account | null;
  initialMode?: 'details' | 'reconcile';
  defaultScope?: 'mine' | 'together';
  onClose: () => void;
}

const COLOR_KEYS = ACCENT_TONE_PICKER_KEYS;
const LIQUIDITY_TIERS: LiquidityTier[] = ['liquid', 'marketable', 'locked'];
const WALLET_TIER_COPY: Record<LiquidityTier, {label: string; description: string}> = {
  liquid: {
    label: 'Everyday Cash',
    description: 'Cash, debit, and e-wallets you can spend right away.',
  },
  marketable: {
    label: 'Invested',
    description: 'Stocks, funds, or crypto that can be sold when needed.',
  },
  locked: {
    label: 'Locked Savings',
    description: 'Time deposits, MP2, or locked savings not for daily spending.',
  },
};
const TOP_ACCOUNT_PRESET_IDS = ['gotyme', 'maribank', 'gcash', 'maya', 'bpi', 'bdo', 'beep'] as const;
const TOP_ACCOUNT_PRESETS = TOP_ACCOUNT_PRESET_IDS.map((id) =>
  ACCOUNT_PRESETS.find((p) => p.id === id)
).filter((p): p is (typeof ACCOUNT_PRESETS)[number] => Boolean(p));
const ACCOUNT_TYPE_OPTIONS: {value: AccountType; label: string}[] = [
  {value: 'bank', label: 'Bank Account'},
  {value: 'ewallet', label: 'E-Wallet'},
  {value: 'cash', label: 'Physical Cash'},
  {value: 'stored_value', label: 'Prepaid Card (Beep / RFID)'},
  {value: 'crypto', label: 'Crypto'},
  {value: 'stocks', label: 'Stocks & Funds'},
];

export const AccountModal: React.FC<AccountModalProps> = ({
  open,
  editing,
  initialMode = 'details',
  defaultScope = 'mine',
  onClose,
}) => {
  const {
    currency,
    pockets,
    transactions,
    togetherSpace,
    investmentsEnabled,
    saveAccount,
    reconcileAccountBalance,
    archiveAccount,
    deleteAccount,
  } = useFinance();

  const [mode, setMode] = useState<'details' | 'reconcile'>('details');
  const [preset, setPreset] = useState('gotyme');
  const [name, setName] = useState('');
  const [institution, setInstitution] = useState('');
  const [accountType, setAccountType] = useState<AccountType>('bank');
  const [liquidityTierOverride, setLiquidityTierOverride] = useState<LiquidityTier | null>(null);
  const [accCurrency, setAccCurrency] = useState<CurrencyCode>(currency);
  const [balance, setBalance] = useState('');
  const [interestRatePa, setInterestRatePa] = useState('');
  const [lowBalanceThreshold, setLowBalanceThreshold] = useState('');
  const [excludeFromSafeToSpend, setExcludeFromSafeToSpend] = useState(false);
  const [deleteGuardOpen, setDeleteGuardOpen] = useState(false);
  const [color, setColor] = useState<CategoryColor>('teal');
  const [note, setNote] = useState('');
  const [scope, setScope] = useState<'mine' | 'together'>('mine');
  const [actualBalance, setActualBalance] = useState('');
  const [reconcileNote, setReconcileNote] = useState('');
  const [reconcileMode, setReconcileMode] = useState<ReconcileBalanceMode>('adjustment');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [moreOptionsOpen, setMoreOptionsOpen] = useState(false);
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [directoryAnchorMode, setDirectoryAnchorMode] = useState<'more' | 'input'>('more');
  const [directorySearch, setDirectorySearch] = useState('');
  const institutionAnchorRef = useRef<HTMLDivElement>(null);
  const accountMoreBtnRef = useRef<HTMLButtonElement>(null);
  const directorySearchRef = useRef<HTMLInputElement>(null);

  const visibleAccountTypeOptions = useMemo(() => {
    if (investmentsEnabled || accountType === 'stocks' || accountType === 'crypto') {
      return ACCOUNT_TYPE_OPTIONS;
    }
    return ACCOUNT_TYPE_OPTIONS.filter((o) => o.value !== 'stocks' && o.value !== 'crypto');
  }, [investmentsEnabled, accountType]);

  const inferredLiquidityTier = useMemo(
    () =>
      inferAccountLiquidityTier({
        accountType,
        name,
        institution,
        preset,
      }),
    [accountType, name, institution, preset]
  );
  const activeLiquidityTier = liquidityTierOverride ?? inferredLiquidityTier;

  const institutionResults = useMemo(
    () => buildInstitutionSearchResults(INSTITUTION_DIRECTORY, directorySearch),
    [directorySearch]
  );

  useEffect(() => {
    if (!directoryOpen) return;
    setDirectorySearch('');
    const t = window.setTimeout(() => directorySearchRef.current?.focus(), 40);
    return () => window.clearTimeout(t);
  }, [directoryOpen]);

  useEffect(() => {
    if (!open) return;
    setError('');
    setDirectoryOpen(false);
    setDeleteGuardOpen(false);
    if (editing) {
      setMode(initialMode);
      setPreset(editing.preset || 'custom');
      setName(editing.name);
      setInstitution(editing.institution);
      setAccountType(editing.accountType);
      setLiquidityTierOverride(editing.liquidityTier ?? null);
      setAccCurrency(editing.currency);
      setBalance(String(editing.balance));
      setInterestRatePa(
        typeof editing.interestRatePa === 'number' && editing.interestRatePa > 0
          ? String(editing.interestRatePa)
          : ''
      );
      setLowBalanceThreshold(
        typeof editing.lowBalanceThreshold === 'number' && editing.lowBalanceThreshold > 0
          ? String(editing.lowBalanceThreshold)
          : ''
      );
      setExcludeFromSafeToSpend(
        typeof editing.excludeFromSafeToSpend === 'boolean'
          ? editing.excludeFromSafeToSpend
          : editing.accountType === 'stored_value'
      );
      setColor(editing.color);
      setNote(editing.note);
      setScope(editing.scope ?? 'mine');
      setActualBalance('');
      setReconcileNote('');
      setReconcileMode('adjustment');
      const hasCustomAdvanced =
        Boolean(editing.liquidityTier) ||
        (typeof editing.excludeFromSafeToSpend === 'boolean' &&
          editing.excludeFromSafeToSpend !== (editing.accountType === 'stored_value')) ||
        (typeof editing.lowBalanceThreshold === 'number' && editing.lowBalanceThreshold > 0) ||
        (typeof editing.interestRatePa === 'number' && editing.interestRatePa > 0) ||
        Boolean(editing.note?.trim());
      setMoreOptionsOpen(hasCustomAdvanced);
    } else {
      setMode('details');
      setPreset('gotyme');
      setName('GoTyme Bank');
      setInstitution('GoTyme Bank');
      setAccountType('bank');
      setLiquidityTierOverride(null);
      setAccCurrency(currency);
      setBalance('');
      setInterestRatePa('');
      setLowBalanceThreshold('');
      setExcludeFromSafeToSpend(false);
      setColor('teal');
      setNote('');
      setScope(defaultScope === 'together' && togetherSpace ? 'together' : 'mine');
      setActualBalance('');
      setReconcileNote('');
      setReconcileMode('adjustment');
      setMoreOptionsOpen(false);
    }
  }, [open, editing, initialMode, currency, defaultScope, togetherSpace]);

  const applyDirectoryItem = (item: InstitutionDirectoryItem) => {
    const prevPreset = ACCOUNT_PRESETS.find((p) => p.id === preset);
    const prevDir = INSTITUTION_DIRECTORY.find((d) => d.id === preset);
    setPreset(item.id);
    if (!editing && (!name.trim() || name === prevPreset?.name || name === prevDir?.name)) {
      setName(item.name);
    }
    setInstitution(item.institution);
    setAccountType(item.accountType);
    setExcludeFromSafeToSpend(item.accountType === 'stored_value');
    setColor(item.color);
    if (!editing && !lowBalanceThreshold.trim()) {
      if (item.id === 'beep' || item.id === 'filipay' || item.id === 'suica' || item.id === 'ezlink') {
        setLowBalanceThreshold('100');
      } else if (item.id === 'autosweep' || item.id === 'easytrip') {
        setLowBalanceThreshold('500');
      }
    }
    setDirectoryOpen(false);
  };

  const applyPreset = (presetId: string) => {
    const found = ACCOUNT_PRESETS.find((p) => p.id === presetId);
    setPreset(presetId);
    if (!found) return;
    setName(found.name);
    setInstitution(found.institution);
    setAccountType(found.accountType);
    setExcludeFromSafeToSpend(found.accountType === 'stored_value');
    setColor(found.color);
    if (!editing && !lowBalanceThreshold.trim()) {
      if (presetId === 'beep') setLowBalanceThreshold('100');
      else if (presetId === 'autosweep' || presetId === 'easytrip') setLowBalanceThreshold('500');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Enter an account name.');
      return;
    }
    const numBal = parseFloat(balance || '0');
    if (!Number.isFinite(numBal)) {
      setError('Enter a valid balance amount.');
      return;
    }

    setSaving(true);
    setError('');
    const rawThreshold = lowBalanceThreshold.trim();
    const parsedThreshold = rawThreshold ? parseFloat(rawThreshold) : null;
    if (rawThreshold && (!Number.isFinite(parsedThreshold) || (parsedThreshold ?? 0) <= 0)) {
      setSaving(false);
      setError('Enter a positive low-balance alert amount, or leave it blank.');
      return;
    }
    const rawRate = interestRatePa.trim();
    const parsedRate = rawRate ? parseFloat(rawRate) : null;
    if (rawRate && (!Number.isFinite(parsedRate) || (parsedRate ?? 0) < 0 || (parsedRate ?? 0) > 100)) {
      setSaving(false);
      setError('Interest rate (% p.a.) must be between 0 and 100, or leave it blank.');
      return;
    }
    try {
      await saveAccount(
        {
          name: name.trim(),
          preset,
          accountType,
          liquidityTier: liquidityTierOverride,
          currency: accCurrency,
          balance: numBal,
          interestRatePa: parsedRate !== null && parsedRate > 0 ? parsedRate : null,
          lowBalanceThreshold: parsedThreshold,
          excludeFromSafeToSpend,
          institution: institution.trim(),
          color,
          note: note.trim(),
          scope: editing ? editing.scope ?? 'mine' : scope,
        },
        editing?.id,
        editing?.scope
      );
      onClose();
    } catch {
      setError('Could not save account. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const accountPockets = useMemo(
    () =>
      editing && editing.scope !== 'together'
        ? pockets.filter((p) => p.accountId === editing.id)
        : [],
    [editing, pockets]
  );
  const accountPocketsTotal = useMemo(
    () => Math.round(accountPockets.reduce((sum, p) => sum + p.balance, 0) * 100) / 100,
    [accountPockets]
  );
  const hasPockets = accountPockets.length > 0 && accountPocketsTotal > 0;
  const recordedTotal = Math.round(((editing?.balance ?? 0) + accountPocketsTotal) * 100) / 100;

  const parsedActualBalance = parseNumericInput(actualBalance);
  const reconcilePreview =
    editing && Number.isFinite(parsedActualBalance)
      ? computeAccountReconciliation({
          spendableBalance: editing.balance,
          pocketsTotal: accountPocketsTotal,
          actualTotal: parsedActualBalance,
        })
      : null;
  const reconcileDelta = reconcilePreview?.delta ?? null;

  const handleReconcileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!Number.isFinite(parsedActualBalance)) {
      setError('Enter your actual current balance.');
      return;
    }
    if (reconcileDelta === null || Math.abs(reconcileDelta) < 0.005) {
      setError('Actual balance already matches your recorded balance. No change needed.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const effectiveMode: ReconcileBalanceMode =
        reconcileDelta > 0.005 ? reconcileMode : 'adjustment';
      const {delta, mode: savedMode} = await reconcileAccountBalance(
        editing,
        parsedActualBalance,
        reconcileNote,
        {mode: effectiveMode}
      );
      if (Math.abs(delta) >= 0.005) {
        triggerHaptic('success');
        toast.success(
          savedMode === 'interest'
            ? `Logged Interest Earned (+${formatCurrency(delta, editing.currency)}) on ${editing.name}`
            : `Updated ${editing.name} (${formatCurrency(delta, editing.currency, {signed: true})})`
        );
      }
      onClose();
    } catch {
      setError('Could not update balance. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const linkedTxCount = useMemo(
    () =>
      editing
        ? transactions.filter((t) => t.accountId === editing.id || t.toAccountId === editing.id)
            .length
        : 0,
    [editing, transactions]
  );

  const handleArchiveToggle = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      const nextArchived = !editing.archived;
      await archiveAccount(editing, nextArchived);
      triggerHaptic('success');
      toast.success(
        nextArchived
          ? `Archived ${editing.name}. Past Activity & Stats history stays intact.`
          : `Restored ${editing.name} to active wallets.`
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClick = async () => {
    if (!editing) return;
    if (linkedTxCount > 0 && !deleteGuardOpen) {
      setDeleteGuardOpen(true);
      return;
    }
    setSaving(true);
    try {
      await deleteAccount(editing);
      triggerHaptic('warning');
      toast.error(`Deleted ${editing.name}`);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <SheetModal
      open={open}
      mobileLayout={editing && mode === 'reconcile' ? 'dialog' : 'sheet'}
      mobileMaxHeightClass={editing && mode === 'reconcile' ? undefined : 'max-h-[90dvh]'}
      maxWidthClass={editing && mode === 'reconcile' ? 'sm:max-w-md' : undefined}
      onClose={onClose}
      title={
        editing
          ? mode === 'reconcile'
            ? 'Set Actual Balance'
            : 'Edit Account'
          : 'Add Account or E-Wallet'
      }
      subtitle={
        editing && mode === 'reconcile'
          ? 'Snap this wallet to what your bank, e-wallet, or card shows right now'
          : 'Pick a quick preset, search global & PH banks, or type any custom institution'
      }
      footer={
        editing && mode === 'reconcile' ? (
            <button
              type="submit"
              form="account-reconcile-form"
              disabled={saving || reconcileDelta === null || Math.abs(reconcileDelta) < 0.005}
              className="btn-primary w-full h-10 min-h-0 rounded-xl px-5 text-sm font-semibold disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {saving ? 'Saving…' : 'Set Actual Balance'}
            </button>
        ) : (
          <div className="flex items-center gap-2.5">
            {editing && (
              <button
                type="button"
                disabled={saving}
                onClick={handleDeleteClick}
                className="inline-flex h-10 min-h-0 items-center justify-center gap-1.5 rounded-xl border border-[#C84050]/25 dark:border-[#F87D8A]/25 px-3.5 text-sm font-semibold text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FCEEEF] dark:hover:bg-[#32171D] transition"
              >
                <Trash2 className="h-4 w-4" />
                Delete
              </button>
            )}
            <button
              type="submit"
              form="account-details-form"
              disabled={saving}
              className="btn-primary flex-1 h-10 min-h-0 rounded-xl px-5 text-sm font-semibold"
            >
              {saving ? 'Saving…' : editing ? 'Save Account' : 'Add Account'}
            </button>
          </div>
        )
      }
    >
      {editing && (
        <div
          role="tablist"
          aria-label="Account editor mode"
          className="mb-4 relative grid grid-cols-2 gap-1 rounded-full surface-recessed p-1 h-11 items-stretch"
        >
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-6px)] rounded-full bg-white dark:bg-[#2A2B2E] shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              mode === 'reconcile' ? 'translate-x-[calc(100%+4px)]' : 'translate-x-0'
            }`}
          />
          {(
            [
              {key: 'details', label: 'Edit Details'},
              {key: 'reconcile', label: 'Update Balance'},
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={mode === tab.key}
              onClick={() => {
                if (mode !== tab.key) {
                  triggerHaptic('selection');
                  setMode(tab.key);
                  setError('');
                }
              }}
              className={`no-press relative z-10 inline-flex h-full items-center justify-center rounded-full text-[13px] font-semibold leading-none transition-colors duration-150 ${
                mode === tab.key
                  ? 'text-[#111820] dark:text-[#F2F2F3]'
                  : 'text-[#5B586B] dark:text-[#9AA8B6]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {editing && mode === 'reconcile' ? (
        <form
          key="account-reconcile-pane"
          id="account-reconcile-form"
          onSubmit={handleReconcileSubmit}
          className="space-y-4 animate-pane-enter"
        >
          <div className="rounded-2xl bg-[#F1F0F6]/80 dark:bg-[var(--surface-input)] border border-[#111820]/[0.05] dark:border-white/[0.06] px-4 py-3 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <AccountLogo
                  name={editing.name}
                  institution={editing.institution}
                  preset={editing.preset}
                  accountType={editing.accountType}
                  color={editing.color}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                    {editing.name}
                  </p>
                  <p className="text-xs text-[#738291] dark:text-[#6E7E8F]">
                    {hasPockets ? 'Total w/ Pockets' : 'Recorded in stakd'}
                  </p>
                </div>
              </div>
              <p className="shrink-0 text-base font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                {formatCurrency(recordedTotal, editing.currency)}
              </p>
            </div>
            {hasPockets && (
              <p className="pt-2 border-t border-[#111820]/[0.06] dark:border-white/[0.06] text-[11px] tabular-nums text-[#4E5D6C] dark:text-[#9AA8B6]">
                Available {formatCurrency(editing.balance, editing.currency)} +{' '}
                {accountPockets.length} {accountPockets.length === 1 ? 'pocket' : 'pockets'}{' '}
                {formatCurrency(accountPocketsTotal, editing.currency)}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              {hasPockets
                ? `Current Balance in Bank App (incl. pockets · ${editing.currency})`
                : `Current Balance (${editing.currency})`}
            </label>
            <input
              type="text"
              inputMode="decimal"
              enterKeyHint="done"
              required
              autoFocus
              value={actualBalance}
              onChange={(e) => setActualBalance(formatNumericInput(e.target.value, {allowNegative: true}))}
              placeholder={formatNumericInput(recordedTotal)}
              className="w-full min-h-[50px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-lg font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
            />
          </div>

          <div className="rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#111820] dark:text-[#F1F5F9]">
                <Scale className="h-3.5 w-3.5 text-brand-ink" />
                {reconcileDelta !== null && reconcileDelta > 0.005 && reconcileMode === 'interest'
                  ? 'Interest Earned'
                  : 'Balance update'}
              </span>
              {reconcileDelta !== null && Math.abs(reconcileDelta) >= 0.005 ? (
                <span
                  className={`font-semibold tabular-nums ${
                    reconcileDelta >= 0 ? 'text-cf-pos' : 'text-cf-neg'
                  }`}
                >
                  {formatCurrency(reconcileDelta, editing.currency, {signed: true})}
                </span>
              ) : (
                <span className="text-[#738291] dark:text-[#6E7E8F]">
                  {actualBalance ? 'No change' : hasPockets ? 'Enter bank app total' : 'Enter real cash balance'}
                </span>
              )}
            </div>

            {reconcileDelta !== null && reconcileDelta > 0.005 && (
              <div
                role="tablist"
                aria-label="Positive balance difference handling"
                data-reconcile-mode-switch
                className="grid grid-cols-2 gap-1 rounded-xl bg-[#EAE7F5] dark:bg-[#131314] p-1"
              >
                <button
                  type="button"
                  role="tab"
                  data-reconcile-mode="adjustment"
                  aria-selected={reconcileMode === 'adjustment'}
                  onClick={() => {
                    triggerHaptic('selection');
                    setReconcileMode('adjustment');
                  }}
                  className={`no-press min-h-[34px] rounded-lg px-2 text-xs font-semibold transition-colors ${
                    reconcileMode === 'adjustment'
                      ? 'bg-white dark:bg-[var(--surface-elevated)] text-[#111820] dark:text-[#F2F2F3] shadow-xs'
                      : 'text-[#5B586B] dark:text-[#8E8F94]'
                  }`}
                >
                  Update balance
                </button>
                <button
                  type="button"
                  role="tab"
                  data-reconcile-mode="interest"
                  aria-selected={reconcileMode === 'interest'}
                  onClick={() => {
                    triggerHaptic('selection');
                    setReconcileMode('interest');
                  }}
                  className={`no-press min-h-[34px] rounded-lg px-2 text-xs font-semibold transition-colors ${
                    reconcileMode === 'interest'
                      ? 'bg-white dark:bg-[var(--surface-elevated)] text-cf-pos shadow-xs'
                      : 'text-[#5B586B] dark:text-[#8E8F94]'
                  }`}
                >
                  Log as Interest Earned
                </button>
              </div>
            )}

            {hasPockets && reconcilePreview && Math.abs(reconcilePreview.delta) >= 0.005 && (
              <div className="space-y-1 text-[11px] tabular-nums">
                <p className="text-[#111820] dark:text-[#F1F5F9]">
                  New Spendable:{' '}
                  <span className="font-semibold">
                    {formatCurrency(reconcilePreview.nextSpendableBalance, editing.currency)}
                  </span>{' '}
                  <span className="text-[#738291] dark:text-[#8E9EAE]">
                    · Pockets unchanged ({formatCurrency(accountPocketsTotal, editing.currency)})
                  </span>
                </p>
                {reconcilePreview.nextSpendableBalance < 0 && (
                  <p className="text-[#B87318] dark:text-[#F0B95B]">
                    Spendable drops below zero. Consider moving funds out of a Savings Pocket.
                  </p>
                )}
              </div>
            )}
            <p className="text-[11px] text-[#738291] dark:text-[#8E9EAE]">
              {reconcileDelta !== null && reconcileDelta > 0.005 && reconcileMode === 'interest'
                ? 'Logged as Interest Earned income.'
                : 'Won’t affect monthly budgets or spending.'}
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Note (optional)
            </label>
            <input
              type="text"
              enterKeyHint="done"
              maxLength={LIMITS.NOTE_MAX}
              value={reconcileNote}
              onChange={(e) => setReconcileNote(e.target.value)}
              placeholder="e.g. Unlogged cash, ATM drift, interest credit"
              className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
            />
          </div>

          {editing && deleteGuardOpen && (
          <div className="rounded-2xl border border-[#C84050]/30 dark:border-[#F87D8A]/30 bg-[#FCEEEF]/70 dark:bg-[#2C151B]/70 p-3.5 space-y-2.5">
            <p className="text-xs font-semibold text-[#9E2A3A] dark:text-[#FCA5B0]">
              This wallet has {linkedTxCount} recorded{' '}
              {linkedTxCount === 1 ? 'transaction' : 'transactions'}
            </p>
            <p className="text-[11px] leading-relaxed text-[#5C3A41] dark:text-[#D8BCC2]">
              Archive it instead to hide it from pickers and active totals while keeping all past Activity & Stats history intact.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                disabled={saving}
                onClick={handleArchiveToggle}
                className="btn-primary min-h-[36px] rounded-xl px-3.5 text-xs font-semibold"
              >
                Archive Wallet (Recommended)
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleDeleteClick}
                className="min-h-[36px] rounded-xl border border-[#C84050]/35 px-3 text-xs font-medium text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FCEEEF] dark:hover:bg-[#3B1821]"
              >
                Delete Permanently
              </button>
              <button
                type="button"
                onClick={() => setDeleteGuardOpen(false)}
                className="min-h-[36px] rounded-xl px-2.5 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {editing && !deleteGuardOpen && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#111820] dark:text-[#F1F5F9]">
                {editing.archived ? 'Wallet is archived' : 'Archive wallet'}
              </p>
              <p className="text-[11px] text-[#738291] dark:text-[#8E9EAE]">
                {editing.archived
                  ? 'Hidden from quick pickers and active totals.'
                  : 'Hides from pickers while preserving transaction history.'}
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={handleArchiveToggle}
              className="shrink-0 rounded-xl border border-[#E2E0EC] dark:border-white/[0.12] bg-white dark:bg-[var(--surface-card)] px-3 py-1.5 text-xs font-medium text-brand-ink hover:bg-accent/60 transition"
            >
              {editing.archived ? 'Restore' : 'Archive'}
            </button>
          </div>
        )}

        <InlineFormError message={error} />
        </form>
      ) : (
      <form
        key="account-details-pane"
        id="account-details-form"
        onSubmit={handleSubmit}
        className="space-y-4 animate-pane-enter"
      >
        {/* Live Logo Preview */}
        {(() => {
          const detectedBrand = resolveAccountBrand({name, institution, preset, accountType});
          const detectedLabel = getBrandLabel(detectedBrand);
          return (
            <div className="flex items-center gap-3.5 rounded-2xl bg-[#F1F0F6]/80 dark:bg-[var(--surface-input)] border border-[#111820]/[0.05] dark:border-white/[0.06] px-3.5 py-3">
              <AccountLogo
                name={name}
                institution={institution}
                preset={preset}
                accountType={accountType}
                color={color}
                size="lg"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  {name.trim() || 'New Account'}
                </p>
                <p className="truncate text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                  {detectedLabel
                    ? `${detectedLabel} logo matched automatically`
                    : 'Type a bank or wallet name to auto-match its logo'}
                </p>
              </div>
            </div>
          );
        })()}

        {!editing && (
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <p className="text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                Quick Presets
              </p>
              <span className="text-[11px] text-[#738291] dark:text-[#8E8E9A]">
                Top PH · {INSTITUTION_DIRECTORY.length}+ banks &amp; wallets
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5" data-account-presets-grid>
              {TOP_ACCOUNT_PRESETS.map((p, idx) => {
                const chipLabel = p.id === 'gotyme' ? 'GoTyme' : p.name;
                return (
                <button
                  key={p.id}
                  type="button"
                  data-account-preset={p.id}
                  onClick={() => applyPreset(p.id)}
                  className={`${idx >= 5 ? 'hidden sm:inline-flex' : 'inline-flex'} min-h-[36px] pointer-coarse:min-h-[40px] items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-left text-xs font-medium whitespace-nowrap transition ${
                    preset === p.id
                      ? 'border-brand-ink bg-primary text-primary-foreground'
                      : 'border-[#15102A]/[0.07] dark:border-white/[0.08] bg-[#F8F8FC] dark:bg-[var(--surface-card)] text-[#2A2838] dark:text-[#E5E5EC] hover:border-brand-ink/40'
                  }`}
                >
                  <AccountLogo
                    name={p.name}
                    institution={p.institution}
                    preset={p.id}
                    accountType={p.accountType}
                    color={p.color}
                    size="xs"
                  />
                  <span>{chipLabel}</span>
                </button>
                );
              })}
              <button
                ref={accountMoreBtnRef}
                type="button"
                data-account-presets-more
                onClick={() => {
                  setDirectoryAnchorMode('more');
                  setDirectoryOpen((v) => !v);
                }}
                className="min-h-[36px] pointer-coarse:min-h-[40px] inline-flex items-center justify-center gap-1 rounded-xl border border-dashed border-brand-ink/35 bg-[#F2F0FE]/70 dark:bg-[#9B87F5]/12 px-2.5 py-1.5 text-xs font-medium text-brand-ink hover:bg-[#E6E2FF] dark:hover:bg-[#9B87F5]/20 whitespace-nowrap transition"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" />
                <span>More</span>
              </button>
            </div>
          </div>
        )}

        {!editing && togetherSpace && (
          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Space
            </label>
            <SpaceDropdown
              mode="picker"
              value={scope}
              onChange={setScope}
              ariaLabel="Account space"
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Account Name
            </label>
            <input
              type="text"
              maxLength={LIMITS.ACCOUNT_NAME_MAX}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. GoTyme Bank or Travel Ipon"
              className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                Bank / Wallet
              </label>
              <button
                type="button"
                onClick={() => {
                  setDirectoryAnchorMode('input');
                  setDirectoryOpen((v) => !v);
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-brand-ink hover:opacity-80"
              >
                <span>Browse banks</span>
                <ChevronDown className="h-3 w-3" />
              </button>
            </div>
            <div ref={institutionAnchorRef} className="relative">
              <input
                type="text"
                maxLength={LIMITS.INSTITUTION_MAX}
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder="Type any bank, wallet, or brokerage…"
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] pl-4 pr-10 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
              <button
                type="button"
                aria-label="Search bank and company directory"
                onClick={() => {
                  setDirectoryAnchorMode('input');
                  setDirectoryOpen((v) => !v);
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-xl text-[#738291] hover:bg-[#E6E6FA]/60 dark:hover:bg-[#21203B] hover:text-brand-ink transition"
              >
                <Search className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
            Account Type
          </label>
          <SelectDropdown
            value={accountType}
            onChange={(val) => {
              const nextType = val as AccountType;
              setAccountType(nextType);
              if (nextType === 'stored_value') {
                setExcludeFromSafeToSpend(true);
              } else if (accountType === 'stored_value') {
                setExcludeFromSafeToSpend(false);
              }
            }}
            options={visibleAccountTypeOptions}
            ariaLabel="Account Type"
          />
        </div>

        <div>
          <div className="grid grid-cols-[minmax(0,1fr)_118px] gap-2.5">
            <div className="min-w-0">
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Current Balance
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                required
                value={balance}
                onChange={(e) => setBalance(e.target.value)}
                placeholder="0.00"
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-base font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>

            <div className="min-w-0">
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Currency
              </label>
              <CurrencyPicker
                value={accCurrency}
                onChange={setAccCurrency}
                compactTrigger
                align="right"
                ariaLabel="Currency"
                className="px-2.5"
              />
            </div>
          </div>
          <p className="mt-1 text-[11px] text-[#738291] dark:text-[#8E8F94]">
            What your bank or wallet shows right now.
          </p>
        </div>

        {/* Secondary / Advanced Options Accordion */}
        <div className="rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC]/60 dark:bg-[var(--surface-input)]/40 overflow-hidden">
          <button
            type="button"
            data-account-more-options-toggle
            aria-expanded={moreOptionsOpen}
            onClick={() => {
              triggerHaptic('selection');
              setMoreOptionsOpen((v) => !v);
            }}
            className="flex w-full min-h-[44px] items-center justify-between gap-2 px-3.5 py-2.5 text-left transition-colors hover:bg-[#F1F0F6]/70 dark:hover:bg-white/[0.04]"
          >
            <div className="min-w-0">
              <span className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                More options
              </span>
              <span className="ml-2 text-[11px] text-[#738291] dark:text-[#8E8F94]">
                Wallet tier, alerts, interest, color &amp; note
              </span>
            </div>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-[#738291] transition-transform duration-150 ${
                moreOptionsOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {moreOptionsOpen && (
            <div
              data-account-more-options-panel
              className="space-y-4 border-t border-[#E2E0EC]/80 dark:border-white/[0.07] px-3.5 py-3.5"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                    Wallet tier
                  </label>
                  {liquidityTierOverride !== null ? (
                    <button
                      type="button"
                      onClick={() => setLiquidityTierOverride(null)}
                      className="text-[11px] font-medium text-brand-ink hover:underline"
                    >
                      Reset to Auto ({WALLET_TIER_COPY[inferredLiquidityTier].label})
                    </button>
                  ) : (
                    <span className="text-[11px] text-[#738291] dark:text-[#6E7E8F]">
                      Auto: {WALLET_TIER_COPY[inferredLiquidityTier].label}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-1.5 rounded-2xl surface-recessed p-1">
                  {LIQUIDITY_TIERS.map((tier) => {
                    const active = activeLiquidityTier === tier;
                    return (
                      <button
                        key={tier}
                        type="button"
                        onClick={() =>
                          setLiquidityTierOverride(tier === inferredLiquidityTier ? null : tier)
                        }
                        className={`min-h-[38px] rounded-xl px-1.5 text-[11px] sm:text-xs font-medium transition ${
                          active
                            ? 'bg-white dark:bg-[#2A2B2E] text-brand-ink shadow-xs'
                            : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
                        }`}
                      >
                        {WALLET_TIER_COPY[tier].label}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1 text-[11px] text-[#738291] dark:text-[#6E7E8F]">
                  {WALLET_TIER_COPY[activeLiquidityTier].description}
                </p>
              </div>

              {activeLiquidityTier === 'liquid' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-input)] px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#111820] dark:text-[#F1F5F9]">
                        Count in daily spending
                      </p>
                      <p className="text-[11px] text-[#738291] dark:text-[#8E9EAE]">
                        {excludeFromSafeToSpend
                          ? 'Excluded from daily spending (still counted in Net Worth).'
                          : 'Included in your everyday spending balance.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={!excludeFromSafeToSpend}
                      aria-label="Count in daily spending"
                      onClick={() => setExcludeFromSafeToSpend((prev) => !prev)}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                        !excludeFromSafeToSpend
                          ? 'bg-[#6355D8] dark:bg-[#A78BFA]'
                          : 'bg-[#D6D4E4] dark:bg-[#2C2C35]'
                      }`}
                    >
                      <span
                        className={`inline-block h-4.5 w-4.5 rounded-full bg-white transition-transform duration-150 ease-[var(--ease-out)] ${
                          !excludeFromSafeToSpend ? 'translate-x-5.5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  <div>
                    <label
                      htmlFor="account-low-balance-threshold"
                      className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5"
                    >
                      Low-balance alert (optional)
                    </label>
                    <input
                      id="account-low-balance-threshold"
                      type="number"
                      inputMode="decimal"
                      enterKeyHint="done"
                      min="0"
                      step="any"
                      value={lowBalanceThreshold}
                      onChange={(e) => setLowBalanceThreshold(e.target.value)}
                      placeholder="e.g. 100 (optional)"
                      className="w-full min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-input)] px-4 text-sm font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                    />
                    <p className="mt-1 text-[11px] text-[#738291] dark:text-[#6E7E8F]">
                      Highlights this card and shows a reload reminder when its balance drops at or below this amount.
                    </p>
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="account-interest-rate-pa"
                  className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5"
                >
                  Interest rate (% p.a.) <span className="text-[#738291] font-normal">(optional)</span>
                </label>
                <input
                  id="account-interest-rate-pa"
                  data-account-interest-rate-input
                  type="number"
                  inputMode="decimal"
                  enterKeyHint="done"
                  min="0"
                  max="100"
                  step="0.01"
                  value={interestRatePa}
                  onChange={(e) => setInterestRatePa(e.target.value)}
                  placeholder="e.g., 3.25 for MariBank / GoTyme"
                  className="w-full min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-input)] px-4 text-sm font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                />
                <p className="mt-1 text-[11px] text-[#738291] dark:text-[#8E8F94]">
                  Display-only estimate after 20% PH tax. Never auto-posts entries.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                  Color Accent
                </label>
                <div className="grid grid-cols-6 gap-2 p-1.5">
                  {(COLOR_KEYS.includes(color) ? COLOR_KEYS : [color, ...COLOR_KEYS]).map((key) => {
                    const meta = CATEGORY_COLOR_META[key];
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setColor(key)}
                        title={meta.label}
                        aria-label={meta.label}
                        className={`min-h-[44px] sm:min-h-[34px] w-full rounded-xl transition ${
                          color === key
                            ? 'ring-2 ring-offset-2 ring-[#111820] dark:ring-[#F1F5F9] ring-offset-white dark:ring-offset-[#18181A]'
                            : 'opacity-85 hover:opacity-100'
                        }`}
                        style={{backgroundColor: meta.hex}}
                      />
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                  Note (optional)
                </label>
                <input
                  type="text"
                  enterKeyHint="done"
                  maxLength={LIMITS.NOTE_MAX}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Payroll account, daily spending"
                  className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-input)] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                />
              </div>
            </div>
          )}
        </div>

        {editing && deleteGuardOpen && (
          <div className="rounded-2xl border border-[#C84050]/30 dark:border-[#F87D8A]/30 bg-[#FCEEEF]/70 dark:bg-[#2C151B]/70 p-3.5 space-y-2.5">
            <p className="text-xs font-semibold text-[#9E2A3A] dark:text-[#FCA5B0]">
              This wallet has {linkedTxCount} recorded{' '}
              {linkedTxCount === 1 ? 'transaction' : 'transactions'}
            </p>
            <p className="text-[11px] leading-relaxed text-[#5C3A41] dark:text-[#D8BCC2]">
              Archive it instead to hide it from pickers and active totals while keeping all past Activity & Stats history intact.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                disabled={saving}
                onClick={handleArchiveToggle}
                className="btn-primary min-h-[36px] rounded-xl px-3.5 text-xs font-semibold"
              >
                Archive Wallet (Recommended)
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleDeleteClick}
                className="min-h-[36px] rounded-xl border border-[#C84050]/35 px-3 text-xs font-medium text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FCEEEF] dark:hover:bg-[#3B1821]"
              >
                Delete Permanently
              </button>
              <button
                type="button"
                onClick={() => setDeleteGuardOpen(false)}
                className="min-h-[36px] rounded-xl px-2.5 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {editing && !deleteGuardOpen && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#111820] dark:text-[#F1F5F9]">
                {editing.archived ? 'Wallet is archived' : 'Archive wallet'}
              </p>
              <p className="text-[11px] text-[#738291] dark:text-[#8E9EAE]">
                {editing.archived
                  ? 'Hidden from quick pickers and active totals.'
                  : 'Hides from pickers while preserving transaction history.'}
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={handleArchiveToggle}
              className="shrink-0 rounded-xl border border-[#E2E0EC] dark:border-white/[0.12] bg-white dark:bg-[var(--surface-card)] px-3 py-1.5 text-xs font-medium text-brand-ink hover:bg-accent/60 transition"
            >
              {editing.archived ? 'Restore' : 'Archive'}
            </button>
          </div>
        )}

        <InlineFormError message={error} />
      </form>
      )}

      <FloatingPopover
        open={directoryOpen}
        anchorRef={directoryAnchorMode === 'more' && !editing ? accountMoreBtnRef : institutionAnchorRef}
        onClose={() => setDirectoryOpen(false)}
        align="right"
        minWidth={280}
        maxWidth={340}
        className="p-2"
      >
        <div className="shrink-0 flex items-center gap-2 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-2.5 py-2 focus-within:border-brand-ink focus-within:ring-2 focus-within:ring-brand-ink/20 transition">
          <Search className="h-3.5 w-3.5 shrink-0 text-[#738291] dark:text-[#6E7E8F]" />
          <input
            ref={directorySearchRef}
            type="text"
            enterKeyHint="search"
            autoCorrect="off"
            value={directorySearch}
            onChange={(e) => setDirectorySearch(e.target.value)}
            placeholder="Search PH & global banks, wallets…"
            className="focus-ring-none w-full bg-transparent text-xs text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:outline-none"
          />
          {directorySearch && (
            <button
              type="button"
              onClick={() => setDirectorySearch('')}
              aria-label="Clear bank search"
              className="-mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#738291] hover:bg-black/5 hover:text-[#111820] dark:hover:bg-white/10 dark:hover:text-[#F1F5F9]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div
          className={`mt-2 flex-1 min-h-0 max-h-[min(15rem,calc(var(--popover-max-h,280px)-64px))] overflow-y-auto overscroll-contain pr-0.5 ${
            institutionResults.mode === 'flat' ? 'space-y-1.5' : 'space-y-2.5'
          }`}
        >
          {directorySearch.trim() && (
            <button
              type="button"
              onClick={() => {
                const customName = directorySearch.trim();
                setInstitution(customName);
                setPreset('custom');
                if (!editing && !name.trim()) setName(customName);
                setDirectoryOpen(false);
              }}
              className="w-full min-h-[36px] flex items-center justify-between gap-2 rounded-xl border border-dashed border-brand-ink/40 bg-[#E6E6FA]/40 dark:bg-[#21203B]/50 px-2.5 py-1.5 text-left text-xs font-medium text-brand-ink"
            >
              <span className="truncate">Use custom: &ldquo;{directorySearch.trim()}&rdquo;</span>
            </button>
          )}

          {institutionResults.mode === 'flat' ? (
            institutionResults.items.length === 0 ? (
              <p className="px-2.5 py-3 text-center text-xs text-[#738291] dark:text-[#6E7E8F]">
                No matching institutions
              </p>
            ) : (
              <div
                data-bank-search-flat-list
                className="space-y-0.5 divide-y divide-[#15102A]/[0.05] dark:divide-white/[0.06]"
              >
                {institutionResults.items.map((item) => {
                  const active =
                    preset === item.id ||
                    institution.toLowerCase() === item.institution.toLowerCase();
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => applyDirectoryItem(item)}
                      className={`w-full min-h-[38px] pointer-coarse:min-h-[42px] flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left text-xs font-medium transition ${
                        active
                          ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
                          : 'text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <AccountLogo
                          name={item.name}
                          institution={item.institution}
                          preset={item.id}
                          accountType={item.accountType}
                          color={item.color}
                          size="xs"
                        />
                        <span className="truncate">{item.name}</span>
                      </span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] font-normal text-[#738291] dark:text-[#8E8F94]">
                          {item.group}
                        </span>
                        {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )
          ) : institutionResults.sections.length === 0 ? (
            <p className="px-2.5 py-3 text-center text-xs text-[#738291] dark:text-[#6E7E8F]">
              No matching institutions
            </p>
          ) : (
            institutionResults.sections.map((section) => (
              <div key={section.label} className="space-y-0.5">
                <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#6E7E8F]">
                  {section.label}
                </p>
                {section.items.map((item) => {
                  const active =
                    preset === item.id ||
                    institution.toLowerCase() === item.institution.toLowerCase();
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => applyDirectoryItem(item)}
                      className={`w-full min-h-[38px] pointer-coarse:min-h-[42px] flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left text-xs font-medium transition ${
                        active
                          ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
                          : 'text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <AccountLogo
                          name={item.name}
                          institution={item.institution}
                          preset={item.id}
                          accountType={item.accountType}
                          color={item.color}
                          size="xs"
                        />
                        <span className="truncate">{item.name}</span>
                      </span>
                      {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>
      </FloatingPopover>
    </SheetModal>
  );
};
