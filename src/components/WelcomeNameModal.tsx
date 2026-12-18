import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Bus,
  Car,
  Check,
  CreditCard,
  Landmark,
  Monitor,
  Shield,
  Smartphone,
  Sparkles,
  TrendingUp,
  Wallet,
  Zap,
} from './icons';
import {AnimatePresence, motion, useIsPresent, useReducedMotion} from 'motion/react';
import type {OnboardingSetupInput} from '../context/FinanceContext';
import {useCashflowPalette, type CashflowPalette} from '../lib/cashflowPalette';
import {FLUID_SPRINGS, MOTION_EASINGS} from '../lib/fluidPhysics';
import {triggerHaptic} from '../lib/haptics';
import {lockPageScroll} from '../lib/scrollLock';
import {
  STARTER_ACCOUNT_TEMPLATES,
  STARTER_CATEGORIES,
  getPinnedStarterCategoryIds,
} from '../lib/seedData';
import {buildCurrencyOptions} from '../lib/selectOptions';
import {
  APP_STAGE_LABEL,
  LIMITS,
  TRACK_MODULES,
  type CommuteStyle,
  type CurrencyCode,
  type PaydaySchedule,
  type PaydaySchedulePreset,
  type TrackModuleKey,
} from '../types/finance';
import {StakdMark} from './CategoryIcon';
import {SelectDropdown} from './SelectDropdown';

export interface WelcomeWizardSubmitResult extends OnboardingSetupInput {
  openQuickEntryAfter: boolean;
}

interface WelcomeNameModalProps {
  open: boolean;
  canDismiss?: boolean;
  suggestedGoogleName?: string | null;
  initialName?: string;
  initialCurrency: CurrencyCode;
  initialPaydaySchedule?: PaydaySchedule;
  initialEnabledModules?: TrackModuleKey[];
  initialCommuteStyle?: CommuteStyle;
  onClose?: () => void;
  onSubmit: (result: WelcomeWizardSubmitResult) => Promise<void>;
}

const QUICK_CURRENCIES: CurrencyCode[] = ['PHP', 'USD', 'EUR', 'SGD', 'JPY'];

const PAYDAY_PRESET_CHOICES: {
  preset: PaydaySchedulePreset;
  label: string;
  hint: string;
}[] = [
  {preset: '15_30', label: '15th & 30th', hint: 'Standard semi-monthly'},
  {preset: '1_15', label: '1st & 15th', hint: 'Start & mid-month'},
  {preset: 'monthly', label: 'Monthly', hint: 'Once a month'},
  {preset: 'biweekly', label: 'Bi-weekly', hint: 'Every 14 days'},
  {preset: 'irregular', label: 'Irregular / Freelance', hint: '30-day rolling buffer'},
];

const COMMUTE_CHOICES: {
  id: CommuteStyle;
  label: string;
  subtitle: string;
  icon: React.ReactNode;
}[] = [
  {
    id: 'commute',
    label: 'Commute',
    subtitle: 'MRT, jeep, bus, Angkas & Grab',
    icon: <Bus className="h-4.5 w-4.5 text-brand-ink" />,
  },
  {
    id: 'drive',
    label: 'Drive',
    subtitle: 'Own car/moto, fuel, RFID & parking',
    icon: <Car className="h-4.5 w-4.5 text-brand-ink" />,
  },
  {
    id: 'both',
    label: 'Both (Hybrid)',
    subtitle: 'Drive some days, transit or Grab others',
    icon: <ArrowLeftRight className="h-4.5 w-4.5 text-brand-ink" />,
  },
  {
    id: 'wfh',
    label: 'Work From Home',
    subtitle: 'Home bills, delivery, coffee & digital subs',
    icon: <Monitor className="h-4.5 w-4.5 text-brand-ink" />,
  },
];

const MODULE_ICONS: Record<TrackModuleKey, React.ReactNode> = {
  investments: <TrendingUp className="h-4 w-4 text-brand-ink" />,
  credit_cards: <CreditCard className="h-4 w-4 text-brand-ink" />,
  loans: <Landmark className="h-4 w-4 text-brand-ink" />,
  insurance: <Shield className="h-4 w-4 text-brand-ink" />,
};

const ACCOUNT_ICONS: Record<string, React.ReactNode> = {
  cash: <Wallet className="h-4 w-4 text-brand-ink" />,
  bank: <Landmark className="h-4 w-4 text-brand-ink" />,
  digital_bank: <TrendingUp className="h-4 w-4 text-brand-ink" />,
  ewallet: <Smartphone className="h-4 w-4 text-brand-ink" />,
  stored_value: <Zap className="h-4 w-4 text-brand-ink" />,
};

const TOTAL_STEPS = 4;
const DEFAULT_PAYDAY_SCHEDULE: PaydaySchedule = {preset: '15_30'};
const DEFAULT_ENABLED_MODULES: TrackModuleKey[] = [];

const WelcomeBackdropShell: React.FC<{children: React.ReactNode}> = ({children}) => {
  const isPresent = useIsPresent();
  return (
    <motion.div
      key="welcome-name-backdrop"
      initial={{opacity: 0}}
      animate={{opacity: 1}}
      exit={{opacity: 0}}
      transition={{duration: 0.13, ease: MOTION_EASINGS.easeOut}}
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-wizard-heading"
      style={{pointerEvents: isPresent ? 'auto' : 'none'}}
      className="fixed inset-0 w-screen z-[65] flex items-end sm:items-center justify-center bg-[#0C0A18]/68 dark:bg-[#05040B]/82 p-0 sm:p-4"
    >
      {children}
    </motion.div>
  );
};

export const WelcomeNameModal: React.FC<WelcomeNameModalProps> = ({
  open,
  canDismiss = false,
  suggestedGoogleName,
  initialName = '',
  initialCurrency,
  initialPaydaySchedule = DEFAULT_PAYDAY_SCHEDULE,
  initialEnabledModules = DEFAULT_ENABLED_MODULES,
  initialCommuteStyle = 'commute',
  onClose,
  onSubmit,
}) => {
  const prefersReduced = useReducedMotion();
  const stepBodyRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(false);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [name, setName] = useState(initialName);
  const [currency, setCurrency] = useState<CurrencyCode>(initialCurrency);
  const [paydaySchedule, setPaydaySchedule] = useState<PaydaySchedule>(initialPaydaySchedule);
  const [enabledModules, setEnabledModules] = useState<TrackModuleKey[]>(initialEnabledModules);
  const [selectedWalletKeys, setSelectedWalletKeys] = useState<string[]>(() =>
    STARTER_ACCOUNT_TEMPLATES.filter((t) => t.defaultSelected).map((t) => t.key)
  );
  const [walletBalances, setWalletBalances] = useState<Record<string, string>>({});
  const [commuteStyle, setCommuteStyle] = useState<CommuteStyle>(initialCommuteStyle);
  const [cashflowPalette, setCashflowPalette] = useCashflowPalette();
  const [savingMode, setSavingMode] = useState<'quick' | 'overview' | 'skip' | null>(null);

  const currencyOptions = useMemo(() => buildCurrencyOptions(true), []);
  const paydayDayOptions = useMemo(
    () =>
      Array.from({length: 31}, (_, i) => ({
        value: String(i + 1),
        label: `Day ${i + 1} of month`,
      })),
    []
  );

  const suggestedFirstName = useMemo(() => {
    const clean = (suggestedGoogleName ?? '').trim();
    if (!clean) return '';
    return clean.split(/\s+/)[0] || clean;
  }, [suggestedGoogleName]);

  useEffect(() => {
    if (open && stepBodyRef.current) {
      stepBodyRef.current.scrollTop = 0;
    }
  }, [open, step]);

  // Initialize wizard state ONLY when transitioning closed -> open so background
  // context updates (FX rates, realtime profile hydration, theme sync) never wipe
  // user input or snap the user back to Step 1 mid-setup.
  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;
    setStep(1);
    setName(initialName || suggestedFirstName);
    setCurrency(initialCurrency);
    setPaydaySchedule(initialPaydaySchedule);
    setEnabledModules(initialEnabledModules);
    setSelectedWalletKeys(
      STARTER_ACCOUNT_TEMPLATES.filter((t) => t.defaultSelected).map((t) => t.key)
    );
    setWalletBalances({});
    setCommuteStyle(initialCommuteStyle);
    setSavingMode(null);
  }, [
    open,
    initialName,
    suggestedFirstName,
    initialCurrency,
    initialPaydaySchedule,
    initialEnabledModules,
    initialCommuteStyle,
  ]);

  useEffect(() => {
    if (!open) return;
    return lockPageScroll();
  }, [open]);

  useEffect(() => {
    if (!open || !canDismiss || savingMode !== null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, canDismiss, savingMode, onClose]);

  const resolvedDisplayName =
    name.trim().slice(0, LIMITS.DISPLAY_NAME_MAX) || suggestedFirstName || 'stakd Member';

  const pinnedPreviewNames = useMemo(() => {
    const ids = getPinnedStarterCategoryIds(commuteStyle);
    const byId = new Map(STARTER_CATEGORIES.map((c) => [c.id, c.name]));
    return ids.map((id) => byId.get(id)).filter((n): n is string => Boolean(n));
  }, [commuteStyle]);

  const toggleModuleKey = (key: TrackModuleKey) => {
    triggerHaptic('selection');
    setEnabledModules((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const toggleWalletKey = (key: string) => {
    triggerHaptic('selection');
    setSelectedWalletKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const finishWizard = async (mode: 'quick' | 'overview' | 'skip') => {
    if (savingMode !== null) return;
    triggerHaptic('selection');
    setSavingMode(mode);

    const isSkip = mode === 'skip';
    const walletKeysToUse = isSkip
      ? ['cash', 'bank']
      : selectedWalletKeys;

    const starterAccounts = STARTER_ACCOUNT_TEMPLATES.filter((tpl) =>
      walletKeysToUse.includes(tpl.key)
    ).map((tpl) => {
      const parsedBal = Number(walletBalances[tpl.key]);
      return {
        name: tpl.name,
        preset: tpl.preset,
        accountType: tpl.accountType,
        balance: !isSkip && Number.isFinite(parsedBal) ? parsedBal : 0,
        ...(tpl.defaultLowBalanceThreshold !== undefined
          ? {lowBalanceThreshold: tpl.defaultLowBalanceThreshold}
          : {}),
        institution: tpl.institution,
        color: tpl.color,
        note: tpl.note,
      };
    });

    try {
      void onSubmit({
        displayName: resolvedDisplayName,
        currency,
        paydaySchedule,
        enabledModules: isSkip ? [] : enabledModules,
        starterAccounts,
        commuteStyle: isSkip ? 'commute' : commuteStyle,
        seedCategories: true,
        onboardingComplete: true,
        openQuickEntryAfter: mode === 'quick',
      });
    } finally {
      setSavingMode(null);
    }
  };

  const stepHeading =
    step === 1
      ? 'Name, currency & payday'
      : step === 2
        ? 'What do you want to track?'
        : step === 3
          ? 'Where does your money live?'
          : 'How do you usually get around?';

  const stepSubheading =
    step === 1
      ? 'Sets up Safe-to-Spend around your real payday cutoff.'
      : step === 2
        ? 'Spending, budgets & pockets are always ready. Add extras anytime.'
        : step === 3
          ? 'Pick your starting wallets so Quick Entry works right away.'
          : 'Pins your everyday shortcuts first in Quick Entry (1–2 word pills).';

  return (
    <AnimatePresence>
      {open && (
        <WelcomeBackdropShell>
          <motion.div
            key="welcome-name-card"
            initial={prefersReduced ? {opacity: 0} : {opacity: 0, y: 24, scale: 0.96}}
            animate={prefersReduced ? {opacity: 1} : {opacity: 1, y: 0, scale: 1}}
            exit={prefersReduced ? {opacity: 0} : {opacity: 0, y: 16, scale: 0.96}}
            transition={
              prefersReduced
                ? {duration: 0.14, ease: MOTION_EASINGS.easeOut}
                : FLUID_SPRINGS.disclosure
            }
            style={{
              transformOrigin:
                typeof window !== 'undefined' && window.innerWidth < 640
                  ? '50% 100%'
                  : '50% 18%',
            }}
            className="w-full sm:max-w-[520px] max-h-[92dvh] flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[var(--surface-card)] border border-[#15102A]/[0.08] dark:border-white/[0.09] shadow-[0_32px_90px_-16px_rgba(18,12,46,0.48)] dark:shadow-[0_36px_96px_-16px_rgba(0,0,0,0.85)] overflow-hidden"
          >
            {/* Thin Top Progress Bar */}
            <div className="h-1 w-full bg-[#ECEAF5] dark:bg-[#221E36] overflow-hidden">
              <motion.div
                className="h-full w-full bg-brand-track origin-left"
                initial={false}
                animate={{scaleX: step / TOTAL_STEPS}}
                transition={{duration: 0.22, ease: MOTION_EASINGS.easeOut}}
              />
            </div>

            {/* Header */}
            <div className="shrink-0 flex items-center justify-between gap-3 px-5 sm:px-6 pt-4 pb-3 border-b border-[#15102A]/[0.06] dark:border-white/[0.06]">
              <div className="flex items-center gap-2.5 min-w-0">
                <StakdMark className="h-8 w-8 shrink-0" />
                <div className="min-w-0 leading-tight">
                  <div className="flex items-center gap-2">
                    <span className="font-display text-sm font-bold tracking-tight text-[#141224] dark:text-[#F3F2FA]">
                      stakd
                    </span>
                    <span className="text-[10px] font-medium tabular-nums text-[#738291] dark:text-[#8A99A8]">
                      Step {step} of {TOTAL_STEPS}
                    </span>
                  </div>
                  <p className="text-[10px] font-medium text-[#738291] dark:text-[#8A99A8]">
                    {APP_STAGE_LABEL}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={savingMode !== null}
                onClick={() => {
                  if (canDismiss && onClose) {
                    onClose();
                  } else {
                    void finishWizard('skip');
                  }
                }}
                className="min-h-[36px] rounded-xl px-3 text-xs font-medium text-[#514E66] dark:text-[#A39EB8] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] disabled:opacity-50 transition whitespace-nowrap shrink-0"
              >
                {canDismiss ? 'Close' : savingMode === 'skip' ? 'Skipping…' : 'Skip setup'}
              </button>
            </div>

            {/* Step Body */}
            <div
              ref={stepBodyRef}
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4 sm:py-5 space-y-4"
            >
              <div>
                <h2
                  id="welcome-wizard-heading"
                  className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#141224] dark:text-[#F3F2FA]"
                >
                  {stepHeading}
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-[#514E66] dark:text-[#A39EB8]">
                  {stepSubheading}
                </p>
              </div>

              {step === 1 && (
                <div className="space-y-4">
                  {/* Display Name */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="welcome-display-name"
                      className="block text-xs font-semibold text-[#141224] dark:text-[#F3F2FA]"
                    >
                      What should we call you?
                    </label>
                    <input
                      id="welcome-display-name"
                      type="text"
                      maxLength={LIMITS.DISPLAY_NAME_MAX}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="First name or nickname"
                      className="w-full min-h-[44px] rounded-2xl border border-[#DDD7F2] dark:border-[#2C2744] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-base sm:text-sm font-medium text-[#141224] dark:text-[#F3F2FA] placeholder-[#76728C] dark:placeholder-[#75708C] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                    />
                    {suggestedFirstName &&
                      name.trim().toLowerCase() !== suggestedFirstName.toLowerCase() && (
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic('selection');
                            setName(suggestedFirstName);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] px-3 py-1.5 text-xs font-medium text-brand-ink hover:opacity-90 transition"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>Use &ldquo;{suggestedFirstName}&rdquo; from Google</span>
                        </button>
                      )}
                  </div>

                  {/* Base Currency */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#141224] dark:text-[#F3F2FA]">
                        Currency
                      </span>
                      <div className="w-[126px]">
                        <SelectDropdown
                          ariaLabel="Choose base display currency"
                          variant="compact"
                          value={currency}
                          onChange={(val) => setCurrency(val as CurrencyCode)}
                          options={currencyOptions}
                          align="right"
                          menuMinWidth={260}
                          searchPlaceholder="Search 160+ currencies…"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_CURRENCIES.map((code) => {
                        const active = currency === code;
                        return (
                          <button
                            key={code}
                            type="button"
                            onClick={() => {
                              triggerHaptic('selection');
                              setCurrency(code);
                            }}
                            className={`min-h-[34px] rounded-xl px-3 text-xs font-semibold transition ${
                              active
                                ? 'bg-primary text-primary-foreground'
                                : 'border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] text-[#514E66] dark:text-[#A39EB8] hover:border-brand-ink/45'
                            }`}
                          >
                            {code}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Payday Schedule */}
                  <div className="space-y-2">
                    <span className="block text-xs font-semibold text-[#141224] dark:text-[#F3F2FA]">
                      Payday Schedule
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {PAYDAY_PRESET_CHOICES.map((opt) => {
                        const active = paydaySchedule.preset === opt.preset;
                        return (
                          <button
                            key={opt.preset}
                            type="button"
                            onClick={() => {
                              triggerHaptic('selection');
                              setPaydaySchedule(
                                opt.preset === 'monthly'
                                  ? {preset: 'monthly', dayOfMonth: paydaySchedule.dayOfMonth ?? 30}
                                  : {preset: opt.preset}
                              );
                            }}
                            className={`rounded-2xl border p-2.5 text-left transition ${
                              active
                                ? 'border-brand-ink bg-[#E6E6FA]/60 dark:bg-[#21203B] text-[#141224] dark:text-[#F3F2FA]'
                                : 'border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] text-[#4E5D6C] dark:text-[#9AA8B6]'
                            }`}
                          >
                            <p className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                              {opt.label}
                            </p>
                            <p className="mt-0.5 text-[10px] text-[#738291] dark:text-[#8A99A8] leading-snug">
                              {opt.hint}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    {paydaySchedule.preset === 'monthly' && (
                      <div className="pt-1 flex items-center justify-between gap-2">
                        <span className="text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                          Monthly payday date
                        </span>
                        <SelectDropdown
                          ariaLabel="Monthly payday date"
                          value={String(paydaySchedule.dayOfMonth ?? 30)}
                          onChange={(val) =>
                            setPaydaySchedule({preset: 'monthly', dayOfMonth: Number(val) || 30})
                          }
                          options={paydayDayOptions}
                          align="right"
                          menuMinWidth={190}
                          className="w-44 tabular-nums"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-3">
                  <div className="surface-recessed rounded-2xl p-3.5 flex items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAF5F0] dark:bg-[#132C23] text-[#1F7A5A] dark:text-[#4ADEA8]">
                      <Check className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                        Daily Spend, Budgets &amp; Savings Pockets
                      </p>
                      <p className="text-[11px] text-[#4E5D6C] dark:text-[#9AA8B6]">
                        Included automatically so you can start logging in seconds.
                      </p>
                    </div>
                  </div>

                  <p className="text-xs font-semibold text-[#141224] dark:text-[#F3F2FA]">
                    Optional trackers (pick any you use)
                  </p>
                  <div className="space-y-2">
                    {TRACK_MODULES.map((mod) => {
                      const active = enabledModules.includes(mod.key);
                      return (
                        <button
                          key={mod.key}
                          type="button"
                          onClick={() => toggleModuleKey(mod.key)}
                          className={`w-full rounded-2xl border p-3 text-left flex items-start justify-between gap-3 transition ${
                            active
                              ? 'border-brand-ink bg-[#E6E6FA]/55 dark:bg-[#21203B]/90'
                              : 'border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] hover:border-brand-ink/40'
                          }`}
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white dark:bg-[var(--surface-card)] border border-[#15102A]/[0.06] dark:border-white/[0.06]">
                              {MODULE_ICONS[mod.key]}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                                {mod.label}
                              </p>
                              <p className="mt-0.5 text-[11px] text-[#4E5D6C] dark:text-[#9AA8B6] leading-snug">
                                {mod.description}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                              active
                                ? 'border-brand-ink bg-brand-ink text-white'
                                : 'border-[#C6C2D9] dark:border-[#3A3554] bg-white dark:bg-[var(--surface-card)]'
                            }`}
                          >
                            {active && <Check className="h-3 w-3" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-2.5">
                  {STARTER_ACCOUNT_TEMPLATES.map((tpl) => {
                    const selected = selectedWalletKeys.includes(tpl.key);
                    return (
                      <div
                        key={tpl.key}
                        className={`rounded-2xl border p-3 transition ${
                          selected
                            ? 'border-brand-ink bg-[#E6E6FA]/50 dark:bg-[#21203B]/85'
                            : 'border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleWalletKey(tpl.key)}
                          className="w-full flex items-center justify-between gap-3 text-left"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white dark:bg-[var(--surface-card)] border border-[#15102A]/[0.06] dark:border-white/[0.06]">
                              {ACCOUNT_ICONS[tpl.key] ?? <Wallet className="h-4 w-4 text-brand-ink" />}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                                {tpl.name}
                              </p>
                              <p className="text-[11px] text-[#4E5D6C] dark:text-[#9AA8B6] truncate">
                                {tpl.subtitle}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                              selected
                                ? 'border-brand-ink bg-brand-ink text-white'
                                : 'border-[#C6C2D9] dark:border-[#3A3554] bg-white dark:bg-[var(--surface-card)]'
                            }`}
                          >
                            {selected && <Check className="h-3 w-3" />}
                          </span>
                        </button>

                        {selected && (
                          <div className="mt-2.5 pt-2.5 border-t border-[#15102A]/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-3">
                            <label
                              htmlFor={`starter-bal-${tpl.key}`}
                              className="text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6]"
                            >
                              Starting balance (optional)
                            </label>
                            <div className="relative w-28 min-[360px]:w-36 shrink-0">
                              <input
                                id={`starter-bal-${tpl.key}`}
                                type="number"
                                inputMode="decimal"
                                min="0"
                                step="any"
                                placeholder="0.00"
                                value={walletBalances[tpl.key] ?? ''}
                                onChange={(e) =>
                                  setWalletBalances((prev) => ({
                                    ...prev,
                                    [tpl.key]: e.target.value,
                                  }))
                                }
                                className="w-full min-h-[36px] rounded-xl border border-[#DDD7F2] dark:border-[#2C2744] bg-white dark:bg-[var(--surface-card)] px-3 text-right text-xs font-semibold tabular-nums text-[#141224] dark:text-[#F3F2FA] placeholder-[#9A95B2] focus:border-brand-ink focus:outline-none"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {step === 4 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {COMMUTE_CHOICES.map((opt) => {
                      const active = commuteStyle === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            triggerHaptic('selection');
                            setCommuteStyle(opt.id);
                          }}
                          className={`rounded-2xl border p-3 text-left flex items-start gap-2.5 transition ${
                            active
                              ? 'border-brand-ink bg-[#E6E6FA]/60 dark:bg-[#21203B]'
                              : 'border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] hover:border-brand-ink/40'
                          }`}
                        >
                          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white dark:bg-[var(--surface-card)]">
                            {opt.icon}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                              {opt.label}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#4E5D6C] dark:text-[#9AA8B6] leading-snug">
                              {opt.subtitle}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* 1-Tap Cashflow Colors Picker */}
                  <div className="space-y-2" data-onboarding-cashflow-colors>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#141224] dark:text-[#F3F2FA]">
                        Cashflow Colors
                      </span>
                      <span className="text-[11px] text-[#5B586B] dark:text-[#9895A8]">
                        Change anytime in Settings
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          {
                            key: 'blue-coral' as CashflowPalette,
                            label: 'Blue & Coral',
                            badge: 'Default',
                            posCls:
                              'bg-[#EFF6FF] dark:bg-[#13223A] text-[#2563EB] dark:text-[#60A5FA]',
                            negCls:
                              'bg-[#FEF2F2] dark:bg-[#351822] text-[#DC4C4C] dark:text-[#FB7185]',
                          },
                          {
                            key: 'teal-coral' as CashflowPalette,
                            label: 'Red & Green',
                            badge: null,
                            posCls:
                              'bg-[#E6F7F5] dark:bg-[#102A29] text-[#0F766E] dark:text-[#2DD4BF]',
                            negCls:
                              'bg-[#FEF2F2] dark:bg-[#351822] text-[#DC4C4C] dark:text-[#FB7185]',
                          },
                        ] as const
                      ).map((opt) => {
                        const active = cashflowPalette === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            data-onboarding-palette={opt.key}
                            aria-pressed={active}
                            onClick={() => {
                              triggerHaptic('selection');
                              setCashflowPalette(opt.key);
                            }}
                            className={`rounded-2xl border p-3 text-left space-y-2 transition-colors duration-150 ${
                              active
                                ? 'border-brand-ink bg-[#EAE6FF]/65 dark:bg-[#21203B]'
                                : 'border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] hover:border-brand-ink/40'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-xs font-semibold text-[#1E1D26] dark:text-[#F4F3FA]">
                                {opt.label}
                              </span>
                              {opt.badge && (
                                <span className="rounded-full bg-[#D5CFFF] dark:bg-[#D1CBFA]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#2B2166] dark:text-[#D5CFFF]">
                                  {opt.badge}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 tabular-nums text-[11px] font-semibold">
                              <span className={`rounded-full px-2 py-0.5 ${opt.posCls}`}>
                                +₱1,500
                              </span>
                              <span className={`rounded-full px-2 py-0.5 ${opt.negCls}`}>
                                -₱250
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="surface-recessed rounded-2xl p-3.5 space-y-2">
                    <p className="text-[11px] font-semibold text-[#111820] dark:text-[#F1F5F9]">
                      Quick Entry categories pinned first for you
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {pinnedPreviewNames.map((catName) => (
                        <span
                          key={catName}
                          className="inline-flex items-center rounded-xl border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] px-2.5 py-1 text-[11px] font-medium text-[#111820] dark:text-[#F1F5F9]"
                        >
                          {catName}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Sticky Footer */}
            <div className="shrink-0 border-t border-[#15102A]/[0.06] dark:border-white/[0.06] bg-white/95 dark:bg-[var(--surface-card)]/95 px-5 sm:px-6 py-3.5 pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
              {step < 4 ? (
                <div className="flex items-center justify-between gap-2.5">
                  {step > 1 ? (
                    <button
                      type="button"
                      onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : 1))}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] px-4 text-xs font-semibold text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Back
                    </button>
                  ) : (
                    <div />
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('selection');
                      setStep((s) => (s < 4 ? ((s + 1) as 1 | 2 | 3 | 4) : 4));
                    }}
                    className="btn-primary min-h-[44px] inline-flex items-center justify-center gap-2 rounded-2xl px-5 text-sm font-semibold"
                  >
                    <span>Next</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={savingMode !== null}
                      onClick={() => setStep(3)}
                      className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] px-3.5 text-xs font-semibold text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition shrink-0"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Back
                    </button>
                    <button
                      type="button"
                      disabled={savingMode !== null}
                      onClick={() => void finishWizard('quick')}
                      className="btn-primary flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-2xl px-4 text-xs sm:text-sm font-semibold disabled:opacity-50"
                    >
                      <Zap className="h-4 w-4" />
                      <span>
                        {savingMode === 'quick' ? 'Saving setup…' : 'Log my first expense'}
                      </span>
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={savingMode !== null}
                    onClick={() => void finishWizard('overview')}
                    className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-input)] px-4 text-xs font-semibold text-[#141224] dark:text-[#F3F2FA] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] disabled:opacity-50 transition"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>
                      {savingMode === 'overview' ? 'Opening workspace…' : 'Go to Overview'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </WelcomeBackdropShell>
      )}
    </AnimatePresence>
  );
};
