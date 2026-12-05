import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Check, ChevronDown, Scale, Search, Trash2, X} from './icons';
import {useFinance} from '../context/FinanceContext';
import {useToast} from '../context/ToastContext';
import {
  LIQUIDITY_TIER_META,
  computeAccountReconciliation,
  inferAccountLiquidityTier,
} from '../lib/financeMetrics';
import {formatCurrency} from '../lib/format';
import {buildCurrencyOptions} from '../lib/selectOptions';
import {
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
} from '../types/finance';
import {AccountLogo, getBrandLabel, resolveAccountBrand} from './AccountLogo';
import {FloatingPopover} from './FloatingPopover';
import {SelectDropdown} from './SelectDropdown';
import {SheetModal} from './SheetModal';

interface AccountModalProps {
  open: boolean;
  editing?: Account | null;
  initialMode?: 'details' | 'reconcile';
  defaultScope?: 'mine' | 'together';
  onClose: () => void;
}

const COLOR_KEYS = Object.keys(CATEGORY_COLOR_META) as CategoryColor[];
const LIQUIDITY_TIERS: LiquidityTier[] = ['liquid', 'marketable', 'locked'];
const ACCOUNT_TYPE_OPTIONS: {value: AccountType; label: string}[] = [
  {value: 'bank', label: 'Bank Account'},
  {value: 'ewallet', label: 'E-Wallet'},
  {value: 'cash', label: 'Physical Cash'},
  {value: 'stored_value', label: 'Stored-Value Card (Beep / RFID)'},
  {value: 'crypto', label: 'Crypto Vault'},
  {value: 'stocks', label: 'Brokerage / Equities'},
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
    togetherSpace,
    investmentsEnabled,
    saveAccount,
    reconcileAccountBalance,
    deleteAccount,
  } = useFinance();
  const {showToast} = useToast();

  const [mode, setMode] = useState<'details' | 'reconcile'>('details');
  const [preset, setPreset] = useState('gotyme');
  const [name, setName] = useState('');
  const [institution, setInstitution] = useState('');
  const [accountType, setAccountType] = useState<AccountType>('bank');
  const [liquidityTierOverride, setLiquidityTierOverride] = useState<LiquidityTier | null>(null);
  const [accCurrency, setAccCurrency] = useState<CurrencyCode>(currency);
  const [balance, setBalance] = useState('');
  const [lowBalanceThreshold, setLowBalanceThreshold] = useState('');
  const [color, setColor] = useState<CategoryColor>('teal');
  const [note, setNote] = useState('');
  const [scope, setScope] = useState<'mine' | 'together'>('mine');
  const [actualBalance, setActualBalance] = useState('');
  const [reconcileNote, setReconcileNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [directorySearch, setDirectorySearch] = useState('');
  const institutionAnchorRef = useRef<HTMLDivElement>(null);
  const directorySearchRef = useRef<HTMLInputElement>(null);
  const currencyOptions = useMemo(() => buildCurrencyOptions(true), []);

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

  const groupedInstitutions = useMemo(() => {
    const q = directorySearch.trim().toLowerCase();
    const filtered = INSTITUTION_DIRECTORY.filter(
      (item) =>
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.institution.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        item.keywords.some((kw) => kw.includes(q))
    );
    const groups = new Map<string, InstitutionDirectoryItem[]>();
    for (const item of filtered) {
      const list = groups.get(item.group);
      if (list) list.push(item);
      else groups.set(item.group, [item]);
    }
    return Array.from(groups.entries()).map(([label, items]) => ({label, items}));
  }, [directorySearch]);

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
    if (editing) {
      setMode(initialMode);
      setPreset(editing.preset || 'custom');
      setName(editing.name);
      setInstitution(editing.institution);
      setAccountType(editing.accountType);
      setLiquidityTierOverride(editing.liquidityTier ?? null);
      setAccCurrency(editing.currency);
      setBalance(String(editing.balance));
      setLowBalanceThreshold(
        typeof editing.lowBalanceThreshold === 'number' && editing.lowBalanceThreshold > 0
          ? String(editing.lowBalanceThreshold)
          : ''
      );
      setColor(editing.color);
      setNote(editing.note);
      setScope(editing.scope ?? 'mine');
      setActualBalance('');
      setReconcileNote('');
    } else {
      setMode('details');
      setPreset('gotyme');
      setName('GoTyme Bank');
      setInstitution('GoTyme Bank');
      setAccountType('bank');
      setLiquidityTierOverride(null);
      setAccCurrency(currency);
      setBalance('');
      setLowBalanceThreshold('');
      setColor('teal');
      setNote('');
      setScope(defaultScope === 'together' && togetherSpace ? 'together' : 'mine');
      setActualBalance('');
      setReconcileNote('');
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
    setColor(found.color);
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
    try {
      await saveAccount(
        {
          name: name.trim(),
          preset,
          accountType,
          liquidityTier: liquidityTierOverride,
          currency: accCurrency,
          balance: numBal,
          lowBalanceThreshold: parsedThreshold,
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

  const parsedActualBalance = parseFloat(actualBalance);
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
      const {delta} = await reconcileAccountBalance(
        editing,
        parsedActualBalance,
        reconcileNote
      );
      if (Math.abs(delta) >= 0.005) {
        showToast(
          `Updated ${editing.name} (${formatCurrency(delta, editing.currency, {signed: true})})`,
          {tone: 'success'}
        );
      }
      onClose();
    } catch {
      setError('Could not update balance. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      await deleteAccount(editing);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <SheetModal
      open={open}
      onClose={onClose}
      title={
        editing
          ? mode === 'reconcile'
            ? 'Update Balance'
            : 'Edit Account'
          : 'Add Account or E-Wallet'
      }
      subtitle={
        editing && mode === 'reconcile'
          ? 'Update your balance without skewing income or spending charts'
          : 'Pick a quick preset, search global & PH banks, or type any custom institution'
      }
    >
      {editing && (
        <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-2xl surface-recessed p-1">
          {(
            [
              {key: 'details', label: 'Edit Details'},
              {key: 'reconcile', label: 'Update Balance'},
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setMode(tab.key);
                setError('');
              }}
              className={`min-h-[38px] rounded-xl text-xs font-medium transition ${
                mode === tab.key
                  ? 'bg-white dark:bg-[#262338] text-brand-ink shadow-xs'
                  : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {editing && mode === 'reconcile' ? (
        <form onSubmit={handleReconcileSubmit} className="space-y-4">
          <div className="rounded-2xl bg-[#F1F0F6]/80 dark:bg-[#0F0D18] border border-[#111820]/[0.05] dark:border-white/[0.06] px-4 py-3 space-y-2">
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
                Spendable {formatCurrency(editing.balance, editing.currency)} +{' '}
                {accountPockets.length} {accountPockets.length === 1 ? 'pocket' : 'pockets'}{' '}
                {formatCurrency(accountPocketsTotal, editing.currency)}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              {hasPockets
                ? `Actual Bank App Balance (Total w/ Pockets · ${editing.currency})`
                : `Actual Balance (${editing.currency})`}
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              required
              autoFocus
              value={actualBalance}
              onChange={(e) => setActualBalance(e.target.value)}
              placeholder={String(recordedTotal)}
              className="w-full min-h-[50px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-lg font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
            />
          </div>

          <div className="rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[#0F0D18] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#111820] dark:text-[#F1F5F9]">
                <Scale className="h-3.5 w-3.5 text-brand-ink" />
                Quiet adjustment
              </span>
              {reconcileDelta !== null && Math.abs(reconcileDelta) >= 0.005 ? (
                <span
                  className={`font-semibold tabular-nums ${
                    reconcileDelta >= 0
                      ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                      : 'text-[#C84050] dark:text-[#F87D8A]'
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
              Saves a quiet adjustment entry that will not change your monthly income, spending, or budgets.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Note (optional)
            </label>
            <input
              type="text"
              maxLength={LIMITS.NOTE_MAX}
              value={reconcileNote}
              onChange={(e) => setReconcileNote(e.target.value)}
              placeholder="e.g. Unlogged cash, ATM drift, interest credit"
              className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
            />
          </div>

          {error && (
            <p className="rounded-xl bg-[#FCEEEF] dark:bg-[#32171D] px-3.5 py-2.5 text-xs font-medium text-[#C84050] dark:text-[#F87D8A]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving || reconcileDelta === null || Math.abs(reconcileDelta) < 0.005}
            className="btn-primary w-full min-h-[46px] rounded-2xl px-5 text-sm font-medium disabled:opacity-50"
          >
            {saving ? 'Updating…' : 'Update Balance'}
          </button>
        </form>
      ) : (
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Live Logo Preview */}
        {(() => {
          const detectedBrand = resolveAccountBrand({name, institution, preset, accountType});
          const detectedLabel = getBrandLabel(detectedBrand);
          return (
            <div className="flex items-center gap-3.5 rounded-2xl bg-[#F1F0F6]/80 dark:bg-[#0F0D18] border border-[#111820]/[0.05] dark:border-white/[0.06] px-3.5 py-3">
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
            <p className="text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-2">
              Quick Presets
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ACCOUNT_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl pl-2 pr-3 py-1.5 text-xs font-medium transition ${
                    preset === p.id
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-[#F1F0F6] dark:bg-[#1C192B] text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#E6E3F2] dark:hover:bg-[#262338]'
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
                  <span>{p.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {togetherSpace && !editing && (
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl surface-recessed p-1">
            {(['mine', 'together'] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setScope(opt)}
                className={`min-h-[38px] rounded-xl text-xs font-medium transition ${
                  scope === opt
                    ? 'bg-white dark:bg-[#262338] text-brand-ink shadow-xs'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                }`}
              >
                {opt === 'mine' ? 'Mine (Private)' : `${togetherSpace.name} (Shared)`}
              </button>
            ))}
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
              className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                Bank / Company
              </label>
              <button
                type="button"
                onClick={() => setDirectoryOpen((v) => !v)}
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
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] pl-4 pr-10 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
              <button
                type="button"
                aria-label="Search bank and company directory"
                onClick={() => setDirectoryOpen((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-xl text-[#738291] hover:bg-[#E6E6FA]/60 dark:hover:bg-[#21203B] hover:text-brand-ink transition"
              >
                <Search className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
            Type
          </label>
          <SelectDropdown
            value={accountType}
            onChange={(val) => setAccountType(val as AccountType)}
            options={visibleAccountTypeOptions}
            ariaLabel="Account Type"
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
              Liquidity Tier
            </label>
            {liquidityTierOverride !== null ? (
              <button
                type="button"
                onClick={() => setLiquidityTierOverride(null)}
                className="text-[11px] font-medium text-brand-ink hover:underline"
              >
                Reset to Auto ({LIQUIDITY_TIER_META[inferredLiquidityTier].shortLabel})
              </button>
            ) : (
              <span className="text-[11px] text-[#738291] dark:text-[#6E7E8F]">
                Auto: {LIQUIDITY_TIER_META[inferredLiquidityTier].shortLabel}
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
                  className={`min-h-[38px] rounded-xl text-xs font-medium transition ${
                    active
                      ? 'bg-white dark:bg-[#262338] text-brand-ink shadow-xs'
                      : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
                  }`}
                >
                  {LIQUIDITY_TIER_META[tier].shortLabel}
                </button>
              );
            })}
          </div>
          <p className="mt-1 text-[11px] text-[#738291] dark:text-[#6E7E8F]">
            {LIQUIDITY_TIER_META[activeLiquidityTier].description}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Spendable Balance
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              required
              value={balance}
              onChange={(e) => setBalance(e.target.value)}
              placeholder="0.00"
              className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-base font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Currency
            </label>
            <SelectDropdown
              value={accCurrency}
              onChange={(val) => setAccCurrency(val as CurrencyCode)}
              options={currencyOptions}
              align="right"
              menuMinWidth={240}
              ariaLabel="Currency"
              searchPlaceholder="Search currency…"
              className="tabular-nums"
            />
          </div>
        </div>

        {activeLiquidityTier === 'liquid' && (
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
              min="0"
              step="any"
              value={lowBalanceThreshold}
              onChange={(e) => setLowBalanceThreshold(e.target.value)}
              placeholder="e.g. 100 (optional)"
              className="w-full min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
            />
            <p className="mt-1 text-[11px] text-[#738291] dark:text-[#6E7E8F]">
              Highlights this card and shows a reload reminder when its balance drops at or below this amount.
            </p>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
            Color Accent
          </label>
          <div className="flex flex-wrap gap-2">
            {COLOR_KEYS.map((key) => {
              const meta = CATEGORY_COLOR_META[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setColor(key)}
                  title={meta.label}
                  aria-label={meta.label}
                  className={`h-8 w-8 rounded-xl transition ${
                    color === key
                      ? 'ring-2 ring-offset-2 ring-brand-ink dark:ring-offset-[#14121F]'
                      : 'opacity-80 hover:opacity-100'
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
            maxLength={LIMITS.NOTE_MAX}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Payroll account, daily spending"
            className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
          />
        </div>

        {error && (
          <p className="rounded-xl bg-[#FCEEEF] dark:bg-[#32171D] px-3.5 py-2.5 text-xs font-medium text-[#C84050] dark:text-[#F87D8A]">
            {error}
          </p>
        )}

        <div className="flex items-center gap-3 pt-2">
          {editing && (
            <button
              type="button"
              disabled={saving}
              onClick={handleDelete}
              className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-[#C84050]/25 dark:border-[#F87D8A]/25 px-4 text-sm font-medium text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FCEEEF] dark:hover:bg-[#32171D] transition"
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="btn-primary flex-1 min-h-[46px] rounded-2xl px-5 text-sm font-medium disabled:opacity-60"
          >
            {saving ? 'Saving…' : editing ? 'Save Account' : 'Add Account'}
          </button>
        </div>
      </form>
      )}

      <FloatingPopover
        open={directoryOpen}
        anchorRef={institutionAnchorRef}
        onClose={() => setDirectoryOpen(false)}
        align="right"
        minWidth={280}
        maxWidth={340}
        className="p-2"
      >
        <div className="flex items-center gap-2 rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-2.5 py-2 focus-within:border-brand-ink focus-within:ring-2 focus-within:ring-brand-ink/20 transition">
          <Search className="h-3.5 w-3.5 shrink-0 text-[#738291] dark:text-[#6E7E8F]" />
          <input
            ref={directorySearchRef}
            type="text"
            value={directorySearch}
            onChange={(e) => setDirectorySearch(e.target.value)}
            placeholder="Search PH & global banks, wallets…"
            className="focus-ring-none w-full bg-transparent text-xs text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:outline-none"
          />
          {directorySearch && (
            <button
              type="button"
              onClick={() => setDirectorySearch('')}
              className="text-[#738291] hover:text-[#111820] dark:hover:text-[#F1F5F9]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="mt-2 max-h-60 overflow-y-auto space-y-2.5 pr-0.5">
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

          {groupedInstitutions.length === 0 ? (
            <p className="px-2.5 py-3 text-center text-xs text-[#738291] dark:text-[#6E7E8F]">
              No matching institutions
            </p>
          ) : (
            groupedInstitutions.map((section) => (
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
                      className={`w-full min-h-[38px] flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left text-xs font-medium transition ${
                        active
                          ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
                          : 'text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B]'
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
