import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Check, Edit3, Plus, Search, ShieldCheck, Trash2, X} from '../components/icons';
import {AccountLogo} from '../components/AccountLogo';
import {DatePicker} from '../components/DatePicker';
import {FloatingPopover} from '../components/FloatingPopover';
import {InlineFormError} from '../components/InlineFormError';
import {MoneyText} from '../components/MoneyText';
import {SelectDropdown} from '../components/SelectDropdown';
import {SheetModal} from '../components/SheetModal';
import {SpaceDropdown} from '../components/SpaceDropdown';
import {useFinance} from '../context/FinanceContext';
import {formatCurrency, formatNumericInput, formatShortDate, getTodayISO, parseNumericInput} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import {buildCurrencyOptions} from '../lib/selectOptions';
import {
  CURRENCIES,
  LIMITS,
  PH_INSURANCE_PRESETS,
  type BillingCycle,
  type CurrencyCode,
  type InsurancePolicy,
  type InsurancePolicyType,
  type InsuranceProviderPreset,
} from '../types/finance';

const INSURANCE_PRESET_GROUPS: InsuranceProviderPreset['group'][] = [
  'Life / VUL',
  'HMO',
  'Car / Non-Life',
];

const POLICY_LABELS: Record<InsurancePolicyType, string> = {
  life: 'Life & Term',
  health: 'Health & HMO',
  auto: 'Auto & Motor',
  property: 'Home & Property',
  travel: 'Travel',
};

const CYCLE_LABELS: Record<BillingCycle, string> = {
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  semiannual: 'Semi-annual',
  yearly: 'Yearly',
};

function toMonthlyEquivalent(amount: number, cycle: BillingCycle): number {
  if (cycle === 'yearly') return amount / 12;
  if (cycle === 'semiannual') return amount / 6;
  if (cycle === 'quarterly') return amount / 3;
  return amount;
}

export const InsuranceView: React.FC = () => {
  const {
    user,
    insurancePolicies,
    accounts,
    currency,
    privacyMode,
    convertToBase,
    saveInsurancePolicy,
    deleteInsurancePolicy,
    logInsurancePremium,
  } = useFinance();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<InsurancePolicy | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [name, setName] = useState('');
  const [provider, setProvider] = useState('');
  const [policyType, setPolicyType] = useState<InsurancePolicyType>('life');
  const [coverageAmount, setCoverageAmount] = useState('');
  const [premiumAmount, setPremiumAmount] = useState('');
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [renewalDate, setRenewalDate] = useState(getTodayISO());
  const [polCurrency, setPolCurrency] = useState<CurrencyCode>(currency);
  const [polScope, setPolScope] = useState<'mine' | 'together'>('mine');
  const [presetGroupTab, setPresetGroupTab] =
    useState<InsuranceProviderPreset['group']>('Life / VUL');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [payingPolicy, setPayingPolicy] = useState<InsurancePolicy | null>(null);
  const [payAccountId, setPayAccountId] = useState('');

  const [insurerPickerOpen, setInsurerPickerOpen] = useState(false);
  const [insurerSearch, setInsurerSearch] = useState('');
  const insurerMoreBtnRef = useRef<HTMLButtonElement>(null);
  const insurerSearchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!insurerPickerOpen) {
      setInsurerSearch('');
      return;
    }
    const id = window.setTimeout(() => insurerSearchInputRef.current?.focus(), 40);
    return () => window.clearTimeout(id);
  }, [insurerPickerOpen]);

  const visibleTabInsurers = useMemo(
    () => PH_INSURANCE_PRESETS.filter((p) => p.group === presetGroupTab).slice(0, 7),
    [presetGroupTab]
  );

  const groupedSearchInsurers = useMemo(() => {
    const q = insurerSearch.trim().toLowerCase();
    return INSURANCE_PRESET_GROUPS.map((grp) => ({
      label: grp,
      items: PH_INSURANCE_PRESETS.filter((p) => {
        if (p.group !== grp) return false;
        if (!q) return true;
        return (
          p.provider.toLowerCase().includes(q) ||
          p.defaultPolicyName.toLowerCase().includes(q) ||
          (p.keywords ?? []).some((k) => k.toLowerCase().includes(q))
        );
      }),
    })).filter((section) => section.items.length > 0);
  }, [insurerSearch]);

  const applyInsurerPreset = (p: InsuranceProviderPreset) => {
    triggerHaptic('selection');
    setProvider(p.provider);
    setName(p.defaultPolicyName);
    setPolicyType(p.policyType);
    setCycle(p.defaultCycle);
    setPresetGroupTab(p.group);
    setInsurerPickerOpen(false);
  };

  const summary = useMemo(() => {
    const totalCoverage = insurancePolicies.reduce(
      (sum, p) => sum + convertToBase(p.coverageAmount, p.currency),
      0
    );
    const monthlyCost = insurancePolicies.reduce(
      (sum, p) => sum + convertToBase(toMonthlyEquivalent(p.premiumAmount, p.cycle), p.currency),
      0
    );
    return {totalCoverage, monthlyCost, annualCost: monthlyCost * 12};
  }, [insurancePolicies, convertToBase]);

  const openModal = (pol?: InsurancePolicy) => {
    setConfirmDelete(false);
    if (pol) {
      setEditing(pol);
      setName(pol.name);
      setProvider(pol.provider);
      setPolicyType(pol.policyType);
      setCoverageAmount(formatNumericInput(pol.coverageAmount));
      setPremiumAmount(formatNumericInput(pol.premiumAmount));
      setCycle(pol.cycle);
      setRenewalDate(pol.renewalDate);
      setPolCurrency(pol.currency);
      setPolScope(pol.scope ?? 'mine');
      setNote(pol.note);
    } else {
      setEditing(null);
      setName('');
      setProvider('');
      setPresetGroupTab('Life / VUL');
      setPolicyType('life');
      setCoverageAmount('1,000,000');
      setPremiumAmount('2,500');
      setCycle('monthly');
      setRenewalDate(getTodayISO());
      setPolCurrency(currency);
      setPolScope('mine');
      setNote('');
    }
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Enter a policy name.');
      return;
    }
    const parsedCoverage = parseNumericInput(coverageAmount || '0');
    const parsedPremium = parseNumericInput(premiumAmount || '0');
    if (!Number.isFinite(parsedCoverage) || parsedCoverage < 0 || !Number.isFinite(parsedPremium) || parsedPremium < 0) {
      setFormError('Enter valid non-negative coverage and premium amounts.');
      return;
    }
    setFormError('');
    setSaving(true);
    try {
      await saveInsurancePolicy(
        {
          name: name.trim(),
          provider: provider.trim(),
          policyType,
          coverageAmount: parsedCoverage,
          premiumAmount: parsedPremium,
          cycle,
          renewalDate,
          currency: polCurrency,
          note: note.trim(),
          scope: polScope,
        },
        editing?.id
      );
      setModalOpen(false);
    } catch {
      setFormError('Could not save policy. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogPremium = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingPolicy) return;
    setSaving(true);
    try {
      const src = accounts.find((a) => a.id === payAccountId);
      await logInsurancePremium(payingPolicy, src);
      setPayingPolicy(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2.5">
          <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-[#111820] dark:text-[#F2F2F3] min-w-0 truncate">
            Insurance
          </h1>

          <button
            type="button"
            onClick={() => openModal()}
            className="btn-primary inline-flex min-h-[38px] sm:min-h-[40px] shrink-0 whitespace-nowrap items-center justify-center gap-1.5 rounded-xl sm:rounded-2xl px-3 sm:px-4 text-xs sm:text-sm font-medium"
          >
            <Plus className="h-4 w-4 shrink-0" />
            Add Policy
          </button>
        </div>
        <p className="text-xs sm:text-sm text-[#4E5D6C] dark:text-[#9A9AA3]">
          Keep life, health, car, home, and travel policies organized with renewal dates
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="surface-hero rounded-[28px] p-4 sm:p-5 min-w-0">
          <p className="text-xs font-medium text-[#544A86] dark:text-[#A8A4BA]">
            Total Coverage ({currency})
          </p>
          <p
            className="mt-2 text-lg sm:text-2xl xl:text-[26px] font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]"
            title={privacyMode ? undefined : formatCurrency(summary.totalCoverage, currency)}
          >
            <span className="sm:hidden">
              <MoneyText
                value={formatCurrency(summary.totalCoverage, currency, {
                  compact: Math.abs(summary.totalCoverage) >= 1_000_000,
                  whole: Math.abs(summary.totalCoverage) < 1_000_000,
                  masked: privacyMode,
                })}
                muteCents={false}
              />
            </span>
            <span className="hidden sm:inline">
              <MoneyText value={formatCurrency(summary.totalCoverage, currency, {masked: privacyMode})} />
            </span>
          </p>
        </div>

        <div className="surface-card rounded-[28px] p-4 sm:p-5 min-w-0">
          <p className="text-xs font-medium text-[#738291] dark:text-[#8A99A8]">
            Monthly Equivalent
          </p>
          <p
            className="mt-2 text-lg sm:text-2xl font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]"
            title={privacyMode ? undefined : formatCurrency(summary.monthlyCost, currency)}
          >
            <span className="sm:hidden">
              <MoneyText
                value={formatCurrency(summary.monthlyCost, currency, {
                  compact: Math.abs(summary.monthlyCost) >= 1_000_000,
                  whole: Math.abs(summary.monthlyCost) < 1_000_000,
                  masked: privacyMode,
                })}
                muteCents={false}
              />
            </span>
            <span className="hidden sm:inline">
              <MoneyText value={formatCurrency(summary.monthlyCost, currency, {masked: privacyMode})} />
            </span>
          </p>
        </div>

        <div className="col-span-2 sm:col-span-1 surface-card rounded-[28px] p-4 sm:p-5 min-w-0">
          <p className="text-xs font-medium text-[#738291] dark:text-[#8A99A8]">
            Annual Run Rate
          </p>
          <p
            className="mt-2 text-lg sm:text-2xl font-semibold tabular-nums text-brand-ink"
            title={privacyMode ? undefined : formatCurrency(summary.annualCost, currency)}
          >
            <span className="sm:hidden">
              <MoneyText
                value={formatCurrency(summary.annualCost, currency, {
                  compact: Math.abs(summary.annualCost) >= 1_000_000,
                  whole: Math.abs(summary.annualCost) < 1_000_000,
                  masked: privacyMode,
                })}
                muteCents={false}
              />
            </span>
            <span className="hidden sm:inline">
              <MoneyText value={formatCurrency(summary.annualCost, currency, {masked: privacyMode})} />
            </span>
          </p>
        </div>
      </div>

      {insurancePolicies.length === 0 ? (
        <div className="surface-card rounded-[28px] p-10 text-center">
          <div className="icon-squircle mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
            No policies added yet
          </h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
            Add your health, life, auto, or property policies to stay ahead of premiums and renewals.
          </p>
          <button
            type="button"
            onClick={() => openModal()}
            className="btn-primary mt-5 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl px-5 text-sm font-medium"
          >
            <Plus className="h-4 w-4" />
            Add Policy
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-stretch">
          {insurancePolicies.map((pol) => {
            const isOverdue = Boolean(pol.renewalDate && pol.renewalDate < getTodayISO());
            return (
              <div
                key={pol.id}
                className="surface-card min-w-0 rounded-[28px] p-4 sm:p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <AccountLogo
                        name={pol.provider || pol.name}
                        institution={pol.provider}
                        size="md"
                        className="mt-0.5 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <h3
                          dir="auto"
                          title={pol.name}
                          className="text-base font-semibold leading-snug text-[#111820] dark:text-[#F4F4F6] line-clamp-2 break-words"
                        >
                          {pol.name}
                        </h3>
                        <div
                          title={`${POLICY_LABELS[pol.policyType]} · ${pol.provider || 'Insurer'} · ${
                            isOverdue ? 'Overdue · ' : 'Renews '
                          }${formatShortDate(pol.renewalDate)}`}
                          className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[#4E5D6C] dark:text-[#9A9AA3] min-w-0"
                        >
                          <span className="whitespace-normal break-words">
                            {POLICY_LABELS[pol.policyType]} · {pol.provider || 'Insurer'}
                          </span>
                          <span aria-hidden="true" className="shrink-0">
                            ·
                          </span>
                          {isOverdue ? (
                            <span className="shrink-0 tabular-nums font-medium text-[#C84050] dark:text-[#F87D8A] whitespace-nowrap">
                              Overdue · {formatShortDate(pol.renewalDate)}
                            </span>
                          ) : (
                            <span className="shrink-0 tabular-nums whitespace-nowrap">
                              Renews {formatShortDate(pol.renewalDate)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openModal(pol)}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition"
                      aria-label={`Edit ${pol.name}`}
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 items-end">
                    <div className="min-w-0 text-left">
                      <p className="text-[11px] font-medium text-[#738291] dark:text-[#9A9AA3]">Coverage</p>
                      <p
                        className="mt-0.5 text-lg sm:text-2xl font-semibold tabular-nums whitespace-nowrap text-[#111820] dark:text-[#F1F5F9]"
                        title={
                          privacyMode
                            ? undefined
                            : formatCurrency(pol.coverageAmount, pol.currency)
                        }
                      >
                        <span className="sm:hidden">
                          <MoneyText
                            value={formatCurrency(pol.coverageAmount, pol.currency, {
                              compact: Math.abs(pol.coverageAmount) >= 1_000_000,
                              masked: privacyMode,
                            })}
                          />
                        </span>
                        <span className="hidden sm:inline">
                          <MoneyText
                            value={formatCurrency(pol.coverageAmount, pol.currency, {
                              masked: privacyMode,
                            })}
                          />
                        </span>
                      </p>
                    </div>
                    <div className="min-w-0 text-right">
                      <p className="text-[11px] font-medium text-[#738291] dark:text-[#9A9AA3]">Premium</p>
                      <p
                        className="mt-0.5 text-xs sm:text-sm font-medium tabular-nums whitespace-nowrap text-brand-ink"
                        title={
                          privacyMode
                            ? undefined
                            : `${formatCurrency(pol.premiumAmount, pol.currency)} / ${CYCLE_LABELS[pol.cycle]}`
                        }
                      >
                        <span className="sm:hidden">
                          <MoneyText
                            value={formatCurrency(pol.premiumAmount, pol.currency, {
                              compact: Math.abs(pol.premiumAmount) >= 1_000_000,
                              masked: privacyMode,
                            })}
                          />
                        </span>
                        <span className="hidden sm:inline">
                          <MoneyText
                            value={formatCurrency(pol.premiumAmount, pol.currency, {
                              masked: privacyMode,
                            })}
                          />
                        </span>{' '}
                        / {CYCLE_LABELS[pol.cycle]}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-[#111820]/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-3">
                  <p
                    dir="auto"
                    title={pol.note || 'Active coverage'}
                    className="min-w-0 flex-1 text-xs leading-snug text-[#738291] dark:text-[#6E7E8F] line-clamp-2 break-words"
                  >
                    {pol.note || 'Active coverage'}
                  </p>
                  <button
                    type="button"
                    disabled={pol.premiumAmount <= 0}
                    onClick={() => {
                      const ownedAccounts = accounts.filter((a) => !user || a.ownerId === user.uid);
                      setPayingPolicy(pol);
                      setPayAccountId(ownedAccounts[0]?.id ?? '');
                    }}
                    className="shrink-0 whitespace-nowrap min-h-[42px] rounded-xl bg-[#F1F0F6] dark:bg-[var(--surface-elevated)] px-4 text-xs font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#E6E3F2] dark:hover:bg-[#2A2B2E] disabled:opacity-40 transition"
                  >
                    Log Premium
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add/Edit Policy */}
      <SheetModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Policy' : 'Add Insurance Policy'}
        subtitle={!editing ? 'Pick a Philippine insurer or HMO preset, or enter custom details' : undefined}
        footer={
          <div className="flex flex-wrap items-center gap-3">
            {editing && (
              confirmDelete ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={async () => {
                      setSaving(true);
                      await deleteInsurancePolicy(editing.id);
                      setSaving(false);
                      setModalOpen(false);
                    }}
                    className="inline-flex min-h-[46px] items-center gap-1.5 rounded-2xl bg-[#C84050] px-4 text-sm font-medium text-white hover:bg-[#B23645] transition whitespace-nowrap"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setConfirmDelete(false)}
                    className="inline-flex min-h-[46px] items-center rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] px-3 text-sm text-[#4E5D6C] dark:text-[#9AA8B6]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex min-h-[46px] items-center gap-1.5 rounded-2xl border border-[#C84050]/25 dark:border-[#F87D8A]/25 px-4 text-sm font-medium text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FCEEEF] dark:hover:bg-[#32171D] transition"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete
                </button>
              )
            )}
            <button
              type="submit"
              form="insurance-policy-form"
              disabled={saving}
              className="btn-primary flex-1 min-h-[46px] rounded-2xl px-5 text-sm font-medium"
            >
              {saving ? 'Saving…' : editing ? 'Save Policy' : 'Add Policy'}
            </button>
          </div>
        }
      >
        <form id="insurance-policy-form" onSubmit={handleSave} className="space-y-4">
          {!editing && (
            <div className="space-y-2.5" data-insurance-presets>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-[#4E5D6C] dark:text-[#9A9AA3]">
                  PH Insurance &amp; HMO Presets
                </p>
              </div>
              <div className="grid grid-cols-3 gap-1 rounded-2xl surface-recessed p-1">
                {INSURANCE_PRESET_GROUPS.map((grp) => (
                  <button
                    key={grp}
                    type="button"
                    data-insurance-group={grp}
                    onClick={() => {
                      triggerHaptic('selection');
                      setPresetGroupTab(grp);
                      setPolicyType(
                        grp === 'Life / VUL'
                          ? 'life'
                          : grp === 'HMO'
                            ? 'health'
                            : 'auto'
                      );
                    }}
                    className={`min-h-[34px] pointer-coarse:min-h-[40px] rounded-xl px-2 text-xs font-semibold transition ${
                      presetGroupTab === grp
                        ? 'seg-pill-active'
                        : 'text-[#4E5D6C] dark:text-[#9A9AA3]'
                    }`}
                  >
                    {grp}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5" data-insurance-presets-grid>
                {visibleTabInsurers.map((p, idx) => {
                  const selected = provider.toLowerCase() === p.provider.toLowerCase();
                  const shortProvider = p.provider
                    .replace(/\s+Philippines$/i, ' PH')
                    .replace(/\s+Insurance$/i, '');
                  return (
                    <button
                      key={p.provider}
                      type="button"
                      data-insurance-preset={p.provider}
                      onClick={() => applyInsurerPreset(p)}
                      className={`${idx >= 5 ? 'hidden sm:inline-flex' : 'inline-flex'} min-h-[36px] pointer-coarse:min-h-[40px] items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-left text-xs font-medium whitespace-nowrap transition ${
                        selected
                          ? 'border-brand-ink bg-primary text-primary-foreground'
                          : 'border-[#15102A]/[0.07] dark:border-white/[0.08] bg-[#F8F8FC] dark:bg-[var(--surface-card)] text-[#2A2838] dark:text-[#E5E5EC] hover:border-brand-ink/40'
                      }`}
                    >
                      <AccountLogo name={p.provider} institution={p.provider} size="xs" />
                      <span>{shortProvider}</span>
                    </button>
                  );
                })}
                <button
                  ref={insurerMoreBtnRef}
                  type="button"
                  data-insurance-presets-more
                  onClick={() => setInsurerPickerOpen((v) => !v)}
                  className="min-h-[36px] pointer-coarse:min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-brand-ink/35 bg-[#F2F0FE]/70 dark:bg-[#9B87F5]/12 px-2.5 py-1.5 text-xs font-medium text-brand-ink hover:bg-[#E6E2FF] dark:hover:bg-[#9B87F5]/20 whitespace-nowrap transition"
                >
                  <Plus className="h-3.5 w-3.5 shrink-0" />
                  <span>More</span>
                </button>
              </div>

              <FloatingPopover
                open={insurerPickerOpen}
                anchorRef={insurerMoreBtnRef}
                onClose={() => setInsurerPickerOpen(false)}
                align="right"
                minWidth={280}
                maxWidth={340}
                className="p-2"
              >
                <div className="shrink-0 flex items-center gap-2 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-2.5 py-2 focus-within:border-brand-ink focus-within:ring-2 focus-within:ring-brand-ink/20 transition">
                  <Search className="h-3.5 w-3.5 shrink-0 text-[#738291] dark:text-[#6E7E8F]" />
                  <input
                    ref={insurerSearchInputRef}
                    type="text"
                    enterKeyHint="search"
                    autoCorrect="off"
                    value={insurerSearch}
                    onChange={(e) => setInsurerSearch(e.target.value)}
                    placeholder="Search insurer, HMO, or alias (e.g. Mapfre)…"
                    className="focus-ring-none w-full bg-transparent text-xs text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:outline-none"
                  />
                  {insurerSearch && (
                    <button
                      type="button"
                      onClick={() => setInsurerSearch('')}
                      aria-label="Clear insurer search"
                      className="text-[#738291] hover:text-[#111820] dark:hover:text-[#F1F5F9]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="mt-2 flex-1 min-h-0 max-h-[min(15rem,calc(var(--popover-max-h,280px)-64px))] overflow-y-auto overscroll-contain space-y-2.5 pr-0.5">
                  {insurerSearch.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        const custom = insurerSearch.trim();
                        setProvider(custom);
                        if (!name.trim()) setName(`${custom} Policy`);
                        setInsurerPickerOpen(false);
                      }}
                      className="w-full min-h-[36px] flex items-center justify-between gap-2 rounded-xl border border-dashed border-brand-ink/40 bg-[#E6E6FA]/40 dark:bg-[#21203B]/50 px-2.5 py-1.5 text-left text-xs font-medium text-brand-ink"
                    >
                      <span className="truncate">Use custom: &ldquo;{insurerSearch.trim()}&rdquo;</span>
                    </button>
                  )}

                  {groupedSearchInsurers.length === 0 ? (
                    <p className="px-2.5 py-3 text-center text-xs text-[#738291] dark:text-[#6E7E8F]">
                      No matching insurers
                    </p>
                  ) : (
                    groupedSearchInsurers.map((section) => (
                      <div key={section.label} className="space-y-0.5">
                        <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#6E7E8F]">
                          {section.label}
                        </p>
                        {section.items.map((p) => {
                          const active = provider.toLowerCase() === p.provider.toLowerCase();
                          return (
                            <button
                              key={p.provider}
                              type="button"
                              onClick={() => applyInsurerPreset(p)}
                              className={`w-full min-h-[38px] pointer-coarse:min-h-[42px] flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left text-xs font-medium transition ${
                                active
                                  ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
                                  : 'text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E]'
                              }`}
                            >
                              <span className="flex items-center gap-2.5 min-w-0">
                                <AccountLogo name={p.provider} institution={p.provider} size="xs" />
                                <span className="truncate">{p.provider}</span>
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
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Space
            </label>
            <SpaceDropdown
              mode="picker"
              value={polScope}
              onChange={setPolScope}
              ariaLabel="Policy space"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Policy Name
              </label>
              <input
                type="text"
                required
                maxLength={LIMITS.ACCOUNT_NAME_MAX}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Health & Critical Illness"
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Provider
              </label>
              <input
                type="text"
                maxLength={LIMITS.INSTITUTION_MAX}
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                placeholder="e.g. AIA, Sun Life, Maxicare"
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Category
              </label>
              <SelectDropdown
                ariaLabel="Policy Category"
                value={policyType}
                onChange={(val) => setPolicyType(val as InsurancePolicyType)}
                options={(Object.keys(POLICY_LABELS) as InsurancePolicyType[]).map((k) => ({
                  value: k,
                  label: POLICY_LABELS[k],
                }))}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Billing Cycle
              </label>
              <SelectDropdown
                ariaLabel="Billing Cycle"
                value={cycle}
                onChange={(val) => setCycle(val as BillingCycle)}
                options={[
                  {value: 'monthly', label: 'Monthly'},
                  {value: 'quarterly', label: 'Quarterly'},
                  {value: 'semiannual', label: 'Semi-annual'},
                  {value: 'yearly', label: 'Yearly'},
                ]}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Coverage
              </label>
              <div className="flex min-h-[46px] items-center gap-1.5 rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3 focus-within:border-brand-ink focus-within:ring-2 focus-within:ring-brand-ink/20 transition">
                <span className="pointer-events-none shrink-0 tabular-nums text-sm text-[#738291] dark:text-[#8E8E9A]">
                  {(CURRENCIES.find((c) => c.code === polCurrency)?.symbol ?? '₱').trim()}
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  placeholder="1,000,000"
                  value={coverageAmount}
                  onChange={(e) => setCoverageAmount(formatNumericInput(e.target.value))}
                  className="w-full min-w-0 min-h-[44px] bg-transparent text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Premium
              </label>
              <div className="flex min-h-[46px] items-center gap-1.5 rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3 focus-within:border-brand-ink focus-within:ring-2 focus-within:ring-brand-ink/20 transition">
                <span className="pointer-events-none shrink-0 tabular-nums text-sm text-[#738291] dark:text-[#8E8E9A]">
                  {(CURRENCIES.find((c) => c.code === polCurrency)?.symbol ?? '₱').trim()}
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  placeholder="2,500"
                  value={premiumAmount}
                  onChange={(e) => setPremiumAmount(formatNumericInput(e.target.value))}
                  className="w-full min-w-0 min-h-[44px] bg-transparent text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:outline-none"
                />
              </div>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Currency
              </label>
              <SelectDropdown
                ariaLabel="Policy Currency"
                value={polCurrency}
                onChange={(val) => setPolCurrency(val as CurrencyCode)}
                options={buildCurrencyOptions(true)}
                align="right"
                menuMinWidth={240}
                searchPlaceholder="Search currency…"
                className="tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Space
            </label>
            <SpaceDropdown
              mode="picker"
              value={polScope}
              onChange={setPolScope}
              ariaLabel="Policy space"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Next Renewal Date
              </label>
              <DatePicker
                value={renewalDate}
                onChange={setRenewalDate}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Note (optional)
              </label>
              <input
                type="text"
                maxLength={LIMITS.SHORT_NOTE_MAX}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
          </div>

          <InlineFormError message={formError} />
        </form>
      </SheetModal>

      {/* Log Premium Sheet */}
      <SheetModal
        open={Boolean(payingPolicy)}
        onClose={() => setPayingPolicy(null)}
        title={`Log Premium: ${payingPolicy?.name ?? ''}`}
        subtitle={
          payingPolicy
            ? `${formatCurrency(payingPolicy.premiumAmount, payingPolicy.currency, {masked: privacyMode})} (${CYCLE_LABELS[payingPolicy.cycle]})`
            : undefined
        }
      >
        <form onSubmit={handleLogPremium} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Deduct From Account (optional)
            </label>
            <SelectDropdown
              ariaLabel="Deduct From Account"
              value={payAccountId}
              onChange={setPayAccountId}
              searchPlaceholder="Search accounts…"
              options={[
                {
                  value: '',
                  label: 'Log expense without deducting',
                  sublabel: 'No account balance change',
                },
                ...accounts
                  .filter((acc) => !user || acc.ownerId === user.uid)
                  .map((acc) => ({
                  value: acc.id,
                  label: acc.name,
                  meta: formatCurrency(acc.balance, acc.currency, {masked: privacyMode}),
                  keywords: `${acc.name} ${acc.institution} ${acc.currency}`,
                  icon: (
                    <AccountLogo
                      name={acc.name}
                      institution={acc.institution}
                      preset={acc.preset}
                      accountType={acc.accountType}
                      color={acc.color}
                      size="xs"
                    />
                  ),
                })),
              ]}
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="btn-primary w-full min-h-[46px] rounded-2xl text-sm font-medium disabled:opacity-60"
          >
            {saving ? 'Logging…' : 'Confirm Premium Payment'}
          </button>
        </form>
      </SheetModal>
    </div>
  );
};
