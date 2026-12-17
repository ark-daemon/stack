import React, {useDeferredValue, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowLeftRight,
  ArrowRight,
  Calendar as CalendarIcon,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  Gift,
  Hash,
  Play,
  Plus,
  Repeat,
  Search,
  SlidersHorizontal,
  Sparkles,
  User,
  Users,
  Wallet,
  X,
} from './icons';
import {AnimatePresence, motion, useReducedMotion} from 'motion/react';
import {AccountLogo} from './AccountLogo';
import {CategoryIcon} from './CategoryIcon';
import {StakdMark} from './StakdMark';
import {CurrencyFlag} from './CurrencyFlag';
import {CurrencyPickerPopover} from './CurrencyPicker';
import {DatePicker} from './DatePicker';
import {FloatingPopover} from './FloatingPopover';
import {InlineFormError} from './InlineFormError';
import {MerchantLogo, hasMerchantLogo} from './MerchantLogo';
import {
  useFinanceActions,
  useFinanceAuth,
  useFinanceLedger,
  useFinanceUI,
  usePrivacyMode,
} from '../context/FinanceContext';
import {toast} from 'sonner';
import {
  applyMerchantAutocomplete,
  getMergedMerchantAutocomplete,
  type AutocompleteSuggestion,
} from '../lib/merchantCatalog';
import {resolveCategoryForBucket} from '../lib/autoCategorize';
import {MOTION_EASINGS} from '../lib/fluidPhysics';
import {
  advanceDateByCadence,
  formatCurrency,
  formatLongDate,
  formatShortDate,
  getCurrentTimeHHMM,
  getTodayISO,
  shiftIsoDate,
} from '../lib/format';
import {convertAmount, getPairRate} from '../lib/fx';
import {buildHistoricalFxSnapshot, type FxRateSource} from '../lib/ledgerEngine';
import {addMoney, roundMoney} from '../lib/moneyMath';
import {
  DEFAULT_WORK_HOURS_PER_MONTH,
  formatHoursOfWork,
  resolveEffectiveHourlyRate,
} from '../lib/financeMetrics';
import {triggerHaptic} from '../lib/haptics';
import {lockPageScroll} from '../lib/scrollLock';
import {getRoutineTotal} from '../lib/routines';
import {prioritizeExpenseCategories} from '../lib/seedData';
import {
  buildAccountOptions,
  evaluateAmountExpression,
  parseQuickEntry,
  type QuickEntryAccountOption,
} from '../lib/quickEntry';
import {useFluidSheet} from '../lib/triggerOrigin';
import {
  ACCOUNT_PRESETS,
  CATEGORY_COLOR_META,
  CURRENCIES,
  LIMITS,
  RECURRING_CADENCE_META,
  type BudgetCategory,
  type CurrencyCode,
  type RecurringCadence,
  type RecurringEndCondition,
  type RecurringPaymentHandling,
  type RoutinePreset,
  type TransactionType,
} from '../types/finance';

interface QuickEntryModalProps {
  open: boolean;
  instant?: boolean;
  defaultScope?: 'mine' | 'together';
  defaultTransferToAccountId?: string;
  defaultCurrency?: CurrencyCode;
  onClose: () => void;
  onOpenManualForm?: () => void;
  onOpenManageRoutines?: () => void;
}

interface QuickChip {
  text: string;
  label: string;
  toLabel?: string;
}

const STARTER_CHIPS: Record<TransactionType, QuickChip[]> = {
  expense: [
    {text: '245 pickup coffee gotyme', label: '245 pickup coffee'},
    {text: '145+85 jollibee', label: '145+85 jollibee'},
    {text: 'baht 105 snacks', label: 'baht 105 snacks'},
    {text: '1.2k groceries', label: '1.2k groceries'},
  ],
  income: [
    {text: '+58k payroll bpi', label: '+58k payroll'},
    {text: '+12k freelance wise', label: '+12k freelance'},
    {text: '+1.5k cashback', label: '+1.5k cashback'},
  ],
  transfer: [
    {text: '3k transfer bpi to gotyme', label: '3k BPI', toLabel: 'GoTyme'},
    {text: '5k transfer gotyme to cash', label: '5k GoTyme', toLabel: 'Cash'},
    {text: '2k transfer bpi to gcash', label: '2k BPI', toLabel: 'GCash'},
  ],
};

const MATH_STRIP_TOKENS: {label: string; token: string; ariaLabel: string}[] = [
  {label: '+', token: '+', ariaLabel: 'Plus'},
  {label: '−', token: '-', ariaLabel: 'Minus'},
  {label: '×', token: '*', ariaLabel: 'Multiply'},
  {label: '÷', token: '/', ariaLabel: 'Divide'},
  {label: 'k', token: 'k', ariaLabel: 'Multiply by thousand'},
  {label: '00', token: '00', ariaLabel: 'Double zero'},
];

const CADENCE_KEYS = Object.keys(RECURRING_CADENCE_META) as RecurringCadence[];

type ActivePopover = 'space' | 'currency' | 'category' | 'account' | 'toAccount' | 'cadence' | null;

const QUICK_ENTRY_DRAFT_KEY = 'stakd_quick_entry_draft_v1';

interface QuickEntryDraft {
  rawInput?: string;
  noteInput?: string;
  typeOverride?: TransactionType | null;
  currencyOverride?: CurrencyCode | null;
}

function readQuickEntryDraft(): QuickEntryDraft | null {
  try {
    const raw = window.sessionStorage.getItem(QUICK_ENTRY_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as QuickEntryDraft;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function writeQuickEntryDraft(draft: QuickEntryDraft | null) {
  try {
    if (!draft || (!draft.rawInput?.trim() && !draft.noteInput?.trim())) {
      window.sessionStorage.removeItem(QUICK_ENTRY_DRAFT_KEY);
    } else {
      window.sessionStorage.setItem(QUICK_ENTRY_DRAFT_KEY, JSON.stringify(draft));
    }
  } catch {
    // ignore storage errors
  }
}

export const QuickEntryModal: React.FC<QuickEntryModalProps> = (props) => {
  const sheet = useFluidSheet({
    open: props.open,
    onClose: props.onClose,
    fallbackSelector: '[data-trigger="quick-entry"]',
    enableDrag: true,
    pushBackCanvas: false,
    instant: props.instant ?? false,
  });

  if (!sheet.rendered) return null;

  return <QuickEntryModalInner {...props} sheet={sheet} />;
};

interface QuickEntryModalInnerProps extends QuickEntryModalProps {
  sheet: ReturnType<typeof useFluidSheet>;
}

const QuickEntryModalInner: React.FC<QuickEntryModalInnerProps> = ({
  open,
  instant = false,
  defaultScope = 'mine',
  defaultTransferToAccountId,
  defaultCurrency,
  onClose,
  onOpenManualForm,
  onOpenManageRoutines,
  sheet,
}) => {
  const {profile, spaces} = useFinanceAuth();
  const {currency, fxRates, togetherSpace} = useFinanceUI();
  const {accounts, creditCards, categories, categoryGroups, transactions} = useFinanceLedger();
  const {privacyMode} = usePrivacyMode();
  const {
    setActiveSpace,
    saveTransaction,
    deleteTransaction,
    saveCategory,
    updatePreferences,
    logRoutinePreset,
  } = useFinanceActions();
  const prefersReduced = useReducedMotion();

  const initialDraft = useMemo(() => readQuickEntryDraft(), []);

  const [rawInput, setRawInput] = useState(() => initialDraft?.rawInput ?? '');
  const [amountFocused, setAmountFocused] = useState(false);
  const [typeOverride, setTypeOverride] = useState<TransactionType | null>(
    () => initialDraft?.typeOverride ?? null
  );
  const [currencyOverride, setCurrencyOverride] = useState<CurrencyCode | null>(
    () => initialDraft?.currencyOverride ?? null
  );
  const [dateOverride, setDateOverride] = useState<string | null>(null);
  const [timeInput, setTimeInput] = useState<string>(() => getCurrentTimeHHMM());
  const [categoryIdOverride, setCategoryIdOverride] = useState<string | null>(null);
  const [accountIdOverride, setAccountIdOverride] = useState<string | null>(null);
  const [toAccountIdOverride, setToAccountIdOverride] = useState<string | null>(null);
  const [receivedAmountOverride, setReceivedAmountOverride] = useState<string>('');
  const [transferFeeRaw, setTransferFeeRaw] = useState<string>('');
  const [fxRateInput, setFxRateInput] = useState<string>('');
  const [fxBaseBilledInput, setFxBaseBilledInput] = useState<string>('');
  const [fxOverrideSource, setFxOverrideSource] = useState<FxRateSource>('live');
  const [expenseFeeRaw, setExpenseFeeRaw] = useState<string>('');
  const [cashbackMode, setCashbackMode] = useState<'percent' | 'fixed'>('percent');
  const [cashbackRaw, setCashbackRaw] = useState<string>('');
  const [cashbackAccountId, setCashbackAccountId] = useState<string>('');
  const [extraTagsRaw, setExtraTagsRaw] = useState('');
  const [noteInput, setNoteInput] = useState(() => initialDraft?.noteInput ?? '');
  const [moreOptionsOpen, setMoreOptionsOpen] = useState(false);
  const [showHoursSetup, setShowHoursSetup] = useState(false);
  const [incomeInput, setIncomeInput] = useState(() =>
    typeof profile?.monthlyNetIncome === 'number' && profile.monthlyNetIncome > 0
      ? String(profile.monthlyNetIncome)
      : ''
  );
  const [hoursInput, setHoursInput] = useState(() =>
    typeof profile?.workHoursPerMonth === 'number' && profile.workHoursPerMonth > 0
      ? String(profile.workHoursPerMonth)
      : String(DEFAULT_WORK_HOURS_PER_MONTH)
  );
  const [runningRoutineId, setRunningRoutineId] = useState<string | null>(null);
  const [isRecurring, setIsRecurring] = useState(false);
  const [cadence, setCadence] = useState<RecurringCadence>('monthly');
  const [recurringHandling, setRecurringHandling] = useState<RecurringPaymentHandling>('manual');
  const [recurringEndCond, setRecurringEndCond] = useState<RecurringEndCondition>('forever');
  const [recurringEndDate, setRecurringEndDate] = useState('');
  const [recurringMaxPayments, setRecurringMaxPayments] = useState('12');
  const [recurringMaxTotal, setRecurringMaxTotal] = useState('');
  const [showInlineNewCat, setShowInlineNewCat] = useState(false);
  const [inlineCatName, setInlineCatName] = useState('');
  const [inlineCatGroupId, setInlineCatGroupId] = useState('');
  const [creatingInlineCat, setCreatingInlineCat] = useState(false);
  const [keepOpenAfterSave, setKeepOpenAfterSave] = useState(false);
  const [scope, setScope] = useState<'mine' | 'together'>(() =>
    defaultScope === 'together' && togetherSpace ? 'together' : 'mine'
  );
  const [activePopover, setActivePopover] = useState<ActivePopover>(null);
  const [mobileViewport, setMobileViewport] = useState<{
    top: number;
    height: number;
    keyboardOpen: boolean;
  } | null>(null);

  // Track iOS/Android visualViewport so the mobile bottom sheet + math strip
  // stay pinned directly above the software keyboard while typing.
  useEffect(() => {
    if (!open || typeof window === 'undefined') {
      setMobileViewport(null);
      return;
    }
    const vv = window.visualViewport;
    if (!vv) return;

    let rafId: number | null = null;
    const syncViewport = () => {
      rafId = null;
      const isCoarse =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches;
      const height = Math.round(vv.height);
      const top = Math.max(0, Math.round(vv.offsetTop));
      const keyboardOpen = window.innerHeight - height > 120;
      if (window.innerWidth >= 640 && !(isCoarse && keyboardOpen)) {
        setMobileViewport(null);
        return;
      }
      setMobileViewport((prev) =>
        prev &&
        prev.top === top &&
        prev.height === height &&
        prev.keyboardOpen === keyboardOpen
          ? prev
          : {top, height, keyboardOpen}
      );
    };

    const scheduleSync = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(syncViewport);
    };

    syncViewport();
    vv.addEventListener('resize', scheduleSync);
    vv.addEventListener('scroll', scheduleSync);
    window.addEventListener('resize', scheduleSync);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      vv.removeEventListener('resize', scheduleSync);
      vv.removeEventListener('scroll', scheduleSync);
      window.removeEventListener('resize', scheduleSync);
    };
  }, [open]);
  const [categorySearch, setCategorySearch] = useState('');
  const [accountSearch, setAccountSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [justSaved, setJustSaved] = useState(false);
  const justSavedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (justSavedTimerRef.current !== null) {
        window.clearTimeout(justSavedTimerRef.current);
      }
    };
  }, []);

  const inputRef = useRef<HTMLInputElement>(null);
  const spaceBtnRef = useRef<HTMLButtonElement>(null);
  const currencyBtnRef = useRef<HTMLButtonElement>(null);
  const categoryBtnRef = useRef<HTMLButtonElement>(null);
  const accountBtnRef = useRef<HTMLButtonElement>(null);
  const toAccountBtnRef = useRef<HTMLButtonElement>(null);
  const cadenceBtnRef = useRef<HTMLButtonElement>(null);
  const categorySearchRef = useRef<HTMLInputElement>(null);
  const accountSearchRef = useRef<HTMLInputElement>(null);
  const lastParsedCurrencyRef = useRef<CurrencyCode | null>(null);

  const {isDragging, panelRef, scrollBodyRef, panelStyle, backdropStyle, dragHandlers} = sheet;

  // Persist lightweight in-progress draft so accidental dismissal never loses typed input
  useEffect(() => {
    if (!open) return;
    writeQuickEntryDraft({rawInput, noteInput, typeOverride, currencyOverride});
  }, [open, rawInput, noteInput, typeOverride, currencyOverride]);

  // Focus smart input once on open only on fine-pointer hover devices (avoids popping mobile/tablet keyboards)
  useEffect(() => {
    if (!open) return;
    const isFinePointer =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (isFinePointer) {
      if (instant) {
        inputRef.current?.focus();
      } else {
        const t = window.setTimeout(() => inputRef.current?.focus(), 40);
        return () => window.clearTimeout(t);
      }
    }
  }, [open, instant]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activePopover !== null) {
          e.stopPropagation();
          setActivePopover(null);
        } else {
          onClose();
        }
      }
    };
    const unlock = lockPageScroll();
    window.addEventListener('keydown', handleKey);
    return () => {
      unlock();
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose, activePopover]);

  useEffect(() => {
    if (activePopover === 'category') {
      setCategorySearch('');
      const t = window.setTimeout(() => categorySearchRef.current?.focus(), 35);
      return () => window.clearTimeout(t);
    }
    if (activePopover === 'account' || activePopover === 'toAccount') {
      setAccountSearch('');
      const t = window.setTimeout(() => accountSearchRef.current?.focus(), 35);
      return () => window.clearTimeout(t);
    }
  }, [activePopover]);

  const activeAccounts = useMemo(() => accounts.filter((a) => !a.archived), [accounts]);

  const allAccountOptions = useMemo(
    () => buildAccountOptions(activeAccounts, creditCards),
    [activeAccounts, creditCards]
  );

  // Apply 1-tap Reload / Transfer prefill when opened from a stored-value wallet card
  useEffect(() => {
    if (!open || !defaultTransferToAccountId) return;
    setTypeOverride('transfer');
    setToAccountIdOverride(defaultTransferToAccountId);
    if (defaultCurrency) {
      setCurrencyOverride(defaultCurrency);
    }
    const candidateSource = activeAccounts.find(
      (a) => a.id !== defaultTransferToAccountId && a.accountType !== 'stored_value'
    ) ?? activeAccounts.find((a) => a.id !== defaultTransferToAccountId);
    if (candidateSource) {
      setAccountIdOverride(candidateSource.id);
    }
  }, [open, defaultTransferToAccountId, defaultCurrency, activeAccounts]);

  const accountBalanceById = useMemo(() => {
    const map = new Map<string, {balance: number; currency: CurrencyCode; isCreditCard: boolean}>();
    for (const acc of activeAccounts) {
      map.set(acc.id, {balance: acc.balance, currency: acc.currency, isCreditCard: false});
    }
    for (const card of creditCards) {
      map.set(card.id, {
        balance: card.statementBalance,
        currency: card.currency,
        isCreditCard: true,
      });
    }
    return map;
  }, [activeAccounts, creditCards]);

  const parsed = useMemo(
    () => parseQuickEntry(rawInput, activeAccounts, categories, currency, creditCards, transactions),
    [rawInput, activeAccounts, categories, currency, creditCards, transactions]
  );

  // Sync live typed currency tokens automatically while still honoring manual dropdown overrides
  useEffect(() => {
    if (!rawInput.trim()) {
      setCurrencyOverride(null);
      setCategoryIdOverride(null);
      setReceivedAmountOverride('');
      lastParsedCurrencyRef.current = null;
      setError('');
      return;
    }
    const detected = parsed.currencyMatched ? parsed.currency : null;
    if (detected !== lastParsedCurrencyRef.current) {
      lastParsedCurrencyRef.current = detected;
      if (detected) {
        setCurrencyOverride(null);
      }
    }
  }, [rawInput, parsed.currency, parsed.currencyMatched]);

  const effectiveType: TransactionType = typeOverride ?? parsed.type;
  const effectiveCurrency: CurrencyCode = currencyOverride ?? parsed.currency;
  const effectiveDate = dateOverride ?? parsed.date;
  const savedRoutines = profile?.routines ?? [];
  const effectiveHourlyRate = useMemo(() => resolveEffectiveHourlyRate(profile), [profile]);
  const hoursOfWorkLabel = useMemo(() => {
    if (
      effectiveType !== 'expense' ||
      !parsed.valid ||
      !profile?.showHoursOfWork ||
      !effectiveHourlyRate
    ) {
      return null;
    }
    const baseAmt = convertAmount(parsed.amount, effectiveCurrency, currency, fxRates);
    return formatHoursOfWork(baseAmt, effectiveHourlyRate);
  }, [
    effectiveType,
    parsed.valid,
    parsed.amount,
    profile?.showHoursOfWork,
    effectiveHourlyRate,
    effectiveCurrency,
    currency,
    fxRates,
  ]);

  const expenseCategories = useMemo(
    () => prioritizeExpenseCategories(categories, profile?.pinnedCategoryIds),
    [categories, profile?.pinnedCategoryIds]
  );
  const incomeCategories = useMemo(
    () => categories.filter((c) => c.categoryType === 'income'),
    [categories]
  );

  const effectiveCategory = useMemo(() => {
    if (categoryIdOverride) {
      return categories.find((c) => c.id === categoryIdOverride);
    }
    if (effectiveType === 'income') {
      if (parsed.matchedCategory?.categoryType === 'income') return parsed.matchedCategory;
      return incomeCategories[0] ?? parsed.matchedCategory;
    }
    if (parsed.matchedCategory && parsed.matchedCategory.categoryType !== 'income') {
      return parsed.matchedCategory;
    }
    return expenseCategories[0] ?? categories[0];
  }, [
    categoryIdOverride,
    categories,
    effectiveType,
    incomeCategories,
    parsed.matchedCategory,
    expenseCategories,
  ]);

  const isCategoryAutoSuggested = Boolean(
    effectiveType !== 'transfer' &&
      !categoryIdOverride &&
      parsed.categoryAutoMatched &&
      effectiveCategory &&
      parsed.matchedCategory?.id === effectiveCategory.id
  );

  const effectiveFromAccount = useMemo(() => {
    if (accountIdOverride !== null) {
      return allAccountOptions.find((a) => a.id === accountIdOverride);
    }
    return parsed.matchedAccount ?? allAccountOptions[0];
  }, [accountIdOverride, allAccountOptions, parsed.matchedAccount]);

  const effectiveToAccount = useMemo(() => {
    if (toAccountIdOverride !== null) {
      return allAccountOptions.find((a) => a.id === toAccountIdOverride);
    }
    if (parsed.matchedToAccount && parsed.matchedToAccount.id !== effectiveFromAccount?.id) {
      return parsed.matchedToAccount;
    }
    return allAccountOptions.find((a) => a.id !== effectiveFromAccount?.id);
  }, [toAccountIdOverride, allAccountOptions, parsed.matchedToAccount, effectiveFromAccount]);

  const isForeignCurrency = effectiveCurrency !== currency;
  const liveFxRateToBase = useMemo(() => {
    if (!isForeignCurrency) return 1;
    const r = getPairRate(effectiveCurrency, currency, fxRates);
    return Number.isFinite(r) && r > 0 ? Math.round(r * 1_000_000) / 1_000_000 : 1;
  }, [isForeignCurrency, effectiveCurrency, currency, fxRates]);

  // Reset custom FX overrides when switching currencies
  useEffect(() => {
    setFxRateInput('');
    setFxBaseBilledInput('');
    setFxOverrideSource('live');
  }, [effectiveCurrency]);

  const resolvedHistoricalFx = useMemo(() => {
    if (!isForeignCurrency || parsed.amount <= 0) return null;
    const manualBase = parseFloat(fxBaseBilledInput);
    const manualRate = parseFloat(fxRateInput);
    if (fxOverrideSource === 'implied' && Number.isFinite(manualBase) && manualBase > 0) {
      return buildHistoricalFxSnapshot({
        amount: parsed.amount,
        txCurrency: effectiveCurrency,
        baseCurrency: currency,
        fxRates,
        manualBaseAmount: manualBase,
        fxRateSource: 'implied',
      });
    }
    if (fxOverrideSource === 'manual' && Number.isFinite(manualRate) && manualRate > 0) {
      return buildHistoricalFxSnapshot({
        amount: parsed.amount,
        txCurrency: effectiveCurrency,
        baseCurrency: currency,
        fxRates,
        manualFxRate: manualRate,
        fxRateSource: 'manual',
      });
    }
    return buildHistoricalFxSnapshot({
      amount: parsed.amount,
      txCurrency: effectiveCurrency,
      baseCurrency: currency,
      fxRates,
      fxRateSource: 'live',
    });
  }, [
    isForeignCurrency,
    parsed.amount,
    effectiveCurrency,
    currency,
    fxRates,
    fxRateInput,
    fxBaseBilledInput,
    fxOverrideSource,
  ]);

  const parsedTransferFee = useMemo(() => {
    if (effectiveType !== 'transfer') return 0;
    const n = evaluateAmountExpression(transferFeeRaw) ?? parseFloat(transferFeeRaw);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.min(LIMITS.AMOUNT_MAX, Math.round(n * 100) / 100);
  }, [effectiveType, transferFeeRaw]);

  const parsedExpenseFee = useMemo(() => {
    if (effectiveType !== 'expense') return 0;
    const n = evaluateAmountExpression(expenseFeeRaw) ?? parseFloat(expenseFeeRaw);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.min(LIMITS.AMOUNT_MAX, Math.round(n * 100) / 100);
  }, [effectiveType, expenseFeeRaw]);

  const isCrossCurrencyTransfer =
    effectiveType === 'transfer' &&
    Boolean(effectiveToAccount) &&
    effectiveCurrency !== effectiveToAccount!.currency;

  const computedConvertedToAmount = useMemo(() => {
    if (!effectiveToAccount || parsed.amount <= 0) return 0;
    if (effectiveCurrency === effectiveToAccount.currency) return parsed.amount;
    return (
      Math.round(
        convertAmount(parsed.amount, effectiveCurrency, effectiveToAccount.currency, fxRates) * 100
      ) / 100
    );
  }, [effectiveToAccount, parsed.amount, effectiveCurrency, fxRates]);

  const finalTransferCreditAmount = useMemo(() => {
    if (effectiveType !== 'transfer') return 0;
    const parsedReceived = parseFloat(receivedAmountOverride);
    if (Number.isFinite(parsedReceived) && parsedReceived > 0) return parsedReceived;
    return computedConvertedToAmount || parsed.amount;
  }, [effectiveType, receivedAmountOverride, computedConvertedToAmount, parsed.amount]);

  const effectiveTags = useMemo(() => {
    const manual = extraTagsRaw
      .split(/[\s,]+/)
      .map((t) => t.replace(/^#/, '').trim().toLowerCase())
      .filter(Boolean);
    return Array.from(new Set([...parsed.tags, ...manual])).slice(0, LIMITS.MAX_TAGS);
  }, [parsed.tags, extraTagsRaw]);

  const recentTags = useMemo(() => {
    const counts = new Map<string, {count: number; latestDate: string}>();
    for (const tx of transactions) {
      for (const rawTag of tx.tags ?? []) {
        const tag = rawTag.replace(/^#/, '').trim().toLowerCase();
        if (!tag) continue;
        const prev = counts.get(tag);
        if (!prev || tx.date > prev.latestDate) {
          counts.set(tag, {count: (prev?.count ?? 0) + 1, latestDate: tx.date});
        } else {
          prev.count += 1;
        }
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1].count - a[1].count || b[1].latestDate.localeCompare(a[1].latestDate))
      .slice(0, 8)
      .map(([tag]) => tag);
  }, [transactions]);

  const accountTokens = useMemo(() => {
    const tokens: string[] = [];
    for (const acc of allAccountOptions) {
      const lowerName = acc.name.trim().toLowerCase();
      if (lowerName.length >= 2) tokens.push(lowerName);
      const firstWord = lowerName.split(/\s+/)[0];
      if (firstWord && firstWord.length >= 3) tokens.push(firstWord);
      const presetObj = ACCOUNT_PRESETS.find((p) => p.id === acc.preset);
      if (presetObj) tokens.push(...presetObj.keywords);
    }
    return tokens;
  }, [allAccountOptions]);

  const deferredRawInput = useDeferredValue(rawInput);

  const merchantSuggestions = useMemo(
    () =>
      getMergedMerchantAutocomplete({
        rawInput: deferredRawInput,
        type: effectiveType,
        transactions,
        categories,
        accountTokens,
        resolveCategoryForBucket,
        limit: 4,
      }),
    [deferredRawInput, effectiveType, transactions, categories, accountTokens]
  );

  const frequentChips = useMemo<QuickChip[]>(() => {
    const stats = new Map<
      string,
      {count: number; latestDate: string; text: string; label: string; toLabel?: string}
    >();
    for (const tx of transactions) {
      if (tx.type !== effectiveType || tx.isReconciliation) continue;
      if (!tx.merchant?.trim() || tx.amount <= 0) continue;
      if (effectiveType === 'transfer') {
        if (!tx.accountName || !tx.toAccountName) continue;
        const key = `${tx.accountId ?? tx.accountName}->${tx.toAccountId ?? tx.toAccountName}`;
        const prev = stats.get(key);
        const amtToken = Number.isInteger(tx.amount) ? String(tx.amount) : tx.amount.toFixed(2);
        const text = `${amtToken} transfer from ${tx.accountName} to ${tx.toAccountName}`;
        const label = `${formatCurrency(tx.amount, tx.currency ?? currency, {compact: true})} ${tx.accountName}`;
        if (!prev || tx.date > prev.latestDate) {
          stats.set(key, {
            count: (prev?.count ?? 0) + 1,
            latestDate: tx.date,
            text,
            label,
            toLabel: tx.toAccountName,
          });
        } else {
          prev.count += 1;
        }
        continue;
      }

      const key = tx.merchant.trim().toLowerCase();
      const prev = stats.get(key);
      const amtToken = Number.isInteger(tx.amount) ? String(tx.amount) : tx.amount.toFixed(2);
      const prefix = effectiveType === 'income' ? '+' : '';
      const txCurr = tx.currency && tx.currency !== currency ? ` ${tx.currency.toLowerCase()}` : '';
      const accHint = tx.accountName ? ` ${tx.accountName.toLowerCase()}` : '';
      const text = `${prefix}${amtToken}${txCurr} ${tx.merchant.toLowerCase()}${accHint}`;
      const label = `${prefix}${formatCurrency(tx.amount, tx.currency ?? currency, {compact: true})} ${tx.merchant}`;
      if (!prev || tx.date > prev.latestDate) {
        stats.set(key, {
          count: (prev?.count ?? 0) + 1,
          latestDate: tx.date,
          text,
          label,
        });
      } else {
        prev.count += 1;
      }
    }

    const sorted = Array.from(stats.values())
      .sort((a, b) => b.count - a.count || b.latestDate.localeCompare(a.latestDate))
      .slice(0, 5)
      .map((item) => ({text: item.text, label: item.label, toLabel: item.toLabel}));

    return sorted.length > 0 ? sorted : STARTER_CHIPS[effectiveType];
  }, [transactions, effectiveType, currency]);

  const computedCashback = useMemo(() => {
    if (effectiveType !== 'expense' || parsed.amount <= 0) return 0;
    const rawNum = evaluateAmountExpression(cashbackRaw) ?? parseFloat(cashbackRaw);
    if (!Number.isFinite(rawNum) || rawNum <= 0) return 0;
    const val =
      cashbackMode === 'percent' ? (parsed.amount * Math.min(100, rawNum)) / 100 : rawNum;
    return Math.min(LIMITS.AMOUNT_MAX, Math.round(val * 100) / 100);
  }, [effectiveType, parsed.amount, cashbackRaw, cashbackMode]);

  const effectiveCashbackAccount = useMemo(() => {
    if (computedCashback <= 0) return null;
    if (cashbackAccountId) {
      return accounts.find((a) => a.id === cashbackAccountId) ?? null;
    }
    if (effectiveFromAccount && !effectiveFromAccount.isCreditCard) {
      return accounts.find((a) => a.id === effectiveFromAccount.id) ?? null;
    }
    return accounts[0] ?? null;
  }, [computedCashback, cashbackAccountId, effectiveFromAccount, accounts]);

  const groupedCategories = useMemo(() => {
    const q = categorySearch.trim().toLowerCase();
    const sortCats = (cats: BudgetCategory[]) =>
      [...cats].sort(
        (a, b) => (a.sortOrder ?? 9999) - (b.sortOrder ?? 9999) || a.name.localeCompare(b.name)
      );
    const orderedGroups = [...categoryGroups].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)
    );
    const prioritizedGroups =
      effectiveType === 'income'
        ? [
            ...orderedGroups.filter((g) => g.groupType === 'income'),
            ...orderedGroups.filter((g) => g.groupType !== 'income'),
          ]
        : [
            ...orderedGroups.filter((g) => g.groupType !== 'income'),
            ...orderedGroups.filter((g) => g.groupType === 'income'),
          ];

    const pool = (
      effectiveType === 'income'
        ? [...incomeCategories, ...expenseCategories]
        : [...expenseCategories, ...incomeCategories]
    ).filter((c) => !q || c.name.toLowerCase().includes(q));

    const result: {label: string; items: BudgetCategory[]}[] = [];
    const placedIds = new Set<string>();

    for (const grp of prioritizedGroups) {
      const items = sortCats(pool.filter((c) => c.groupId === grp.id));
      if (items.length === 0) continue;
      items.forEach((c) => placedIds.add(c.id));
      result.push({label: grp.name, items});
    }

    const ungrouped = sortCats(pool.filter((c) => !placedIds.has(c.id)));
    if (ungrouped.length > 0) {
      result.push({
        label: effectiveType === 'income' ? 'Income' : 'Other Categories',
        items: ungrouped,
      });
    }
    return result;
  }, [categorySearch, effectiveType, expenseCategories, incomeCategories, categoryGroups]);

  const groupedAccounts = useMemo(() => {
    const q = accountSearch.trim().toLowerCase();
    const base =
      activePopover === 'toAccount'
        ? allAccountOptions.filter((a) => a.id !== effectiveFromAccount?.id)
        : allAccountOptions;
    const filtered = base.filter(
      (a) =>
        !q ||
        a.name.toLowerCase().includes(q) ||
        a.institution.toLowerCase().includes(q) ||
        a.currency.toLowerCase().includes(q) ||
        (a.isCreditCard && 'credit card'.includes(q))
    );
    return {
      personal: filtered.filter((a) => !a.isCreditCard && a.scope !== 'together'),
      shared: filtered.filter((a) => !a.isCreditCard && a.scope === 'together'),
      cards: filtered.filter((a) => a.isCreditCard),
    };
  }, [allAccountOptions, accountSearch, activePopover, effectiveFromAccount]);

  const moreOptionsCount = useMemo(() => {
    let count = 0;
    if (noteInput.trim()) count += 1;
    if (effectiveTags.length > 0) count += 1;
    if (parsedExpenseFee > 0 || parsedTransferFee > 0) count += 1;
    if (computedCashback > 0) count += 1;
    if (isRecurring) count += 1;
    return count;
  }, [noteInput, effectiveTags.length, parsedExpenseFee, parsedTransferFee, computedCashback, isRecurring]);

  const currencyMeta = CURRENCIES.find((c) => c.code === effectiveCurrency);
  const toCurrencyMeta = effectiveToAccount
    ? CURRENCIES.find((c) => c.code === effectiveToAccount.currency)
    : undefined;
  const nextRecurringDate = useMemo(
    () => advanceDateByCadence(effectiveDate, cadence),
    [effectiveDate, cadence]
  );

  const togglePopover = (target: Exclude<ActivePopover, null>) => {
    triggerHaptic('selection');
    setActivePopover((prev) => (prev === target ? null : target));
  };

  const appendMathToken = (token: string) => {
    triggerHaptic('selection');
    const el = inputRef.current;
    if (el && document.activeElement === el && typeof el.selectionStart === 'number' && typeof el.selectionEnd === 'number') {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = `${rawInput.slice(0, start)}${token}${rawInput.slice(end)}`;
      setRawInput(next);
      window.requestAnimationFrame(() => {
        el.focus();
        const pos = start + token.length;
        el.setSelectionRange(pos, pos);
      });
      return;
    }
    setRawInput((prev) => {
      const trimmed = prev.trimStart();
      if (!trimmed) return token === '00' ? '0' : token;
      const firstSpace = prev.indexOf(' ');
      if (firstSpace > 0) {
        return `${prev.slice(0, firstSpace)}${token}${prev.slice(firstSpace)}`;
      }
      return `${prev}${token}`;
    });
    inputRef.current?.focus();
  };

  const simplifyMathInInput = () => {
    if (!parsed.amountExpression) return;
    triggerHaptic('selection');
    const evaluated = evaluateAmountExpression(parsed.amountExpression);
    if (evaluated === null) return;
    const formattedNum = Number.isInteger(evaluated) ? String(evaluated) : evaluated.toFixed(2);
    setRawInput((prev) => prev.replace(parsed.amountExpression!, formattedNum));
    inputRef.current?.focus();
  };

  const applyMerchantSuggestion = (suggestion: AutocompleteSuggestion) => {
    triggerHaptic('selection');
    setRawInput((prev) => applyMerchantAutocomplete(prev, suggestion.merchant, accountTokens));
    if (!categoryIdOverride && suggestion.categoryId && suggestion.source === 'history') {
      setCategoryIdOverride(suggestion.categoryId);
    }
    if (!accountIdOverride && !parsed.matchedAccount && suggestion.accountId) {
      setAccountIdOverride(suggestion.accountId);
    }
    inputRef.current?.focus();
  };

  const toggleTagChip = (tag: string) => {
    triggerHaptic('selection');
    const clean = tag.replace(/^#/, '').trim().toLowerCase();
    const currentManual = extraTagsRaw
      .split(/[\s,]+/)
      .map((t) => t.replace(/^#/, '').trim().toLowerCase())
      .filter(Boolean);
    const next = currentManual.includes(clean)
      ? currentManual.filter((t) => t !== clean)
      : [...currentManual, clean].slice(0, LIMITS.MAX_TAGS);
    setExtraTagsRaw(next.map((t) => `#${t}`).join(' '));
  };

  const handleRunRoutine = async (routine: RoutinePreset) => {
    if (runningRoutineId) return;
    setRunningRoutineId(routine.id);
    try {
      const res = await logRoutinePreset(routine, {date: effectiveDate, scope});
      if (res.count <= 0) {
        triggerHaptic('warning');
        toast.error(`Could not log ${routine.name}. Add an active wallet first.`);
        return;
      }
      const createdTxs = res.createdTransactions ?? [];
      triggerHaptic('success');
      const spaceLabel = res.spaceName ? ` to ${res.spaceName}` : '';
      toast.success(
        `Logged ${routine.name}${spaceLabel} (${formatCurrency(res.total, currency)})`,
        {
          duration: 4800,
          ...(createdTxs.length > 0
            ? {
                action: {
                  label: 'Undo',
                  onClick: () => {
                    void (async () => {
                      for (const tx of createdTxs) {
                        await deleteTransaction(tx);
                      }
                      toast(`Undid ${routine.name}`);
                    })();
                  },
                },
              }
            : {}),
        }
      );
      if (!keepOpenAfterSave) onClose();
    } finally {
      setRunningRoutineId(null);
    }
  };

  const handleSaveHoursSetup = async () => {
    const net = parseFloat(incomeInput);
    const hrs = parseFloat(hoursInput);
    const cleanHrs =
      Number.isFinite(hrs) && hrs > 0 ? Math.min(744, Math.round(hrs)) : DEFAULT_WORK_HOURS_PER_MONTH;
    if (!Number.isFinite(net) || net <= 0) {
      await updatePreferences({showHoursOfWork: false, monthlyNetIncome: null, workHoursPerMonth: cleanHrs});
      toast('Work hours view turned off.');
      setShowHoursSetup(false);
      return;
    }
    await updatePreferences({
      monthlyNetIncome: Math.round(net * 100) / 100,
      workHoursPerMonth: cleanHrs,
      showHoursOfWork: true,
    });
    triggerHaptic('success');
    toast.success('Work hours view enabled.');
    setShowHoursSetup(false);
  };

  const handleSwapTransferAccounts = () => {
    if (!effectiveFromAccount || !effectiveToAccount) return;
    triggerHaptic('selection');
    setAccountIdOverride(effectiveToAccount.id);
    setToAccountIdOverride(effectiveFromAccount.id);
  };

  const handleCreateInlineCategory = async () => {
    const clean = inlineCatName.trim();
    if (!clean || creatingInlineCat) return;
    setCreatingInlineCat(true);
    try {
      const targetType = effectiveType === 'income' ? 'income' : 'expense';
      const created = await saveCategory({
        name: clean,
        monthlyLimit: 0,
        icon: targetType === 'income' ? 'briefcase' : 'sparkles',
        color: targetType === 'income' ? 'sage' : 'indigo',
        categoryType: targetType,
        groupId: inlineCatGroupId || undefined,
      });
      if (created?.id) {
        setCategoryIdOverride(created.id);
      }
      setInlineCatName('');
      setShowInlineNewCat(false);
      setActivePopover(null);
      toast.success(`Added category "${clean}"`);
    } finally {
      setCreatingInlineCat(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsed.valid || saving) return;

    if (effectiveType === 'transfer') {
      if (!effectiveFromAccount || !effectiveToAccount) {
        setError('Add at least two accounts before logging a transfer.');
        return;
      }
      if (effectiveFromAccount.id === effectiveToAccount.id) {
        setError('Source and destination accounts must be different.');
        return;
      }
    }

    setError('');
    const resolvedCategoryName =
      effectiveType === 'transfer'
        ? 'Transfer'
        : effectiveCategory?.name ?? parsed.inferredCategoryLabel;
    const isGenericFallbackMerchant =
      !parsed.merchant ||
      parsed.merchant === 'Quick Expense' ||
      (effectiveType === 'income' &&
        parsed.merchant === 'Salary' &&
        resolvedCategoryName !== 'Salary');
    const resolvedMerchant =
      effectiveType === 'transfer' && effectiveFromAccount && effectiveToAccount
        ? effectiveToAccount.isCreditCard
          ? `Card Payment · ${effectiveFromAccount.name} to ${effectiveToAccount.name}`
          : `Transfer ${effectiveFromAccount.name} to ${effectiveToAccount.name}`
        : isGenericFallbackMerchant
          ? resolvedCategoryName
          : parsed.merchant;

    const amountSnapshot = parsed.amount;
    const currencySnapshot = effectiveCurrency;
    const cashbackSnapshot = computedCashback;
    const typeSnapshot = effectiveType;
    const fromAccSnapshot = effectiveFromAccount;
    const toAccSnapshot = effectiveToAccount;

    writeQuickEntryDraft(null);
    triggerHaptic('success');

    const savePromise = saveTransaction({
      type: effectiveType,
      amount: parsed.amount,
      currency: effectiveCurrency,
      ...(resolvedHistoricalFx
        ? {
            fxRateAtTx: resolvedHistoricalFx.fxRateAtTx,
            baseCurrencyAtTx: resolvedHistoricalFx.baseCurrencyAtTx,
            baseAmountSnapshot: resolvedHistoricalFx.baseAmountSnapshot,
            fxRateSource: resolvedHistoricalFx.fxRateSource,
          }
        : {}),
      categoryId:
        effectiveType === 'transfer'
          ? 'transfer'
          : effectiveCategory?.id ?? (effectiveType === 'income' ? 'income' : 'general'),
      categoryName: resolvedCategoryName,
      merchant: resolvedMerchant,
      note: noteInput.trim(),
      date: effectiveDate,
      time: timeInput || getCurrentTimeHHMM(),
      accountId: effectiveFromAccount?.id,
      accountName: effectiveFromAccount?.name,
      toAccountId: effectiveType === 'transfer' ? effectiveToAccount?.id : undefined,
      toAccountName: effectiveType === 'transfer' ? effectiveToAccount?.name : undefined,
      toAmount: effectiveType === 'transfer' ? finalTransferCreditAmount : undefined,
      toCurrency: effectiveType === 'transfer' ? effectiveToAccount?.currency : undefined,
      transferFee:
        effectiveType === 'transfer' && parsedTransferFee > 0 ? parsedTransferFee : undefined,
      fee: effectiveType === 'expense' && parsedExpenseFee > 0 ? parsedExpenseFee : undefined,
      cashback:
        effectiveType === 'expense' && computedCashback > 0 ? computedCashback : undefined,
      cashbackAccountId:
        effectiveType === 'expense' && computedCashback > 0
          ? effectiveCashbackAccount?.id
          : undefined,
      cashbackAccountName:
        effectiveType === 'expense' && computedCashback > 0
          ? effectiveCashbackAccount?.name
          : undefined,
      tags: effectiveTags,
      scope: togetherSpace ? scope : 'mine',
      recurringCadence: effectiveType !== 'transfer' && isRecurring ? cadence : undefined,
      recurringPaymentHandling:
        effectiveType !== 'transfer' && isRecurring ? recurringHandling : undefined,
      recurringEndCondition:
        effectiveType !== 'transfer' && isRecurring ? recurringEndCond : undefined,
      recurringEndDate:
        effectiveType !== 'transfer' && isRecurring && recurringEndCond === 'until_date'
          ? recurringEndDate
          : undefined,
      recurringMaxPayments:
        effectiveType !== 'transfer' && isRecurring && recurringEndCond === 'payments'
          ? parseInt(recurringMaxPayments, 10) || 12
          : undefined,
      recurringMaxTotalAmount:
        effectiveType !== 'transfer' && isRecurring && recurringEndCond === 'total'
          ? parseFloat(recurringMaxTotal) || undefined
          : undefined,
    });

    const cbSuffix =
      cashbackSnapshot > 0
        ? ` (+${formatCurrency(cashbackSnapshot, currencySnapshot)} cashback)`
        : '';
    const entryToastId = toast.success(
      typeSnapshot === 'transfer' && fromAccSnapshot && toAccSnapshot
        ? `Transferred ${formatCurrency(amountSnapshot, currencySnapshot)} (${fromAccSnapshot.name} to ${toAccSnapshot.name})`
        : `Logged ${formatCurrency(amountSnapshot, currencySnapshot)} · ${resolvedMerchant}${cbSuffix}`,
      {
        duration: 4800,
        action: {
          label: 'Undo',
          onClick: () => {
            void savePromise.then(async (createdTx) => {
              if (!createdTx) return;
              await deleteTransaction(createdTx);
              toast(`Undid ${createdTx.merchant}`);
            });
          },
        },
      }
    );

    void savePromise.catch(() => {
      triggerHaptic('warning');
      toast.error('Could not save entry. Please try again.', {id: entryToastId});
    });

    if (keepOpenAfterSave) {
      setRawInput('');
      setNoteInput('');
      setExtraTagsRaw('');
      setTransferFeeRaw('');
      setFxRateInput('');
      setFxBaseBilledInput('');
      setFxOverrideSource('live');
      setExpenseFeeRaw('');
      setCashbackRaw('');
      setCashbackAccountId('');
      setReceivedAmountOverride('');
      setCategoryIdOverride(null);
      setTimeInput(getCurrentTimeHHMM());
      setError('');
      setSaving(false);
      setJustSaved(true);
      if (justSavedTimerRef.current !== null) {
        window.clearTimeout(justSavedTimerRef.current);
      }
      justSavedTimerRef.current = window.setTimeout(() => {
        setJustSaved(false);
        justSavedTimerRef.current = null;
      }, 650);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setJustSaved(true);
      setSaving(false);
      onClose();
    }
  };

  const hasContent = rawInput.trim().length > 0;
  const effectiveCatMeta = effectiveCategory
    ? CATEGORY_COLOR_META[effectiveCategory.color] ?? CATEGORY_COLOR_META.sage
    : CATEGORY_COLOR_META.sage;

  const todayISO = getTodayISO();
  const yesterdayISO = shiftIsoDate(todayISO, -1);
  const dateDisplayLabel = formatShortDate(effectiveDate);

  const placeholderText =
    effectiveType === 'income'
      ? '+58k payroll bpi · +12k freelance'
      : effectiveType === 'transfer'
        ? '3k transfer bpi to gotyme'
        : '245 coffee · 145+85 lunch';

  const baseActionVerb =
    effectiveType === 'income'
      ? 'Save Income'
      : effectiveType === 'transfer'
        ? 'Save Transfer'
        : 'Save Expense';

  const showSavedState = justSaved && !hasContent;

  const submitLabel = !parsed.valid
    ? baseActionVerb
    : saving
      ? 'Saving…'
      : `${baseActionVerb} · ${formatCurrency(parsed.amount, effectiveCurrency)}`;

  const fromBalInfo = effectiveFromAccount ? accountBalanceById.get(effectiveFromAccount.id) : undefined;
  const toBalInfo = effectiveToAccount ? accountBalanceById.get(effectiveToAccount.id) : undefined;

  const activeSpaceLabel =
    scope === 'together' && togetherSpace ? togetherSpace.name : 'Private';

  const renderAccountRow = (
    opt: QuickEntryAccountOption,
    selected: boolean,
    onPick: () => void
  ) => {
    const info = accountBalanceById.get(opt.id);
    return (
      <button
        key={opt.id}
        type="button"
        onClick={onPick}
        className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition ${
          selected
            ? 'bg-accent text-brand-ink'
            : 'hover:bg-[#F7F6FC] dark:hover:bg-[#1C1C21] text-[#111820] dark:text-[#F1F5F9]'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <AccountLogo
            name={opt.name}
            institution={opt.institution}
            preset={opt.preset}
            accountType={opt.accountType}
            isCreditCard={opt.isCreditCard}
            color={opt.color}
            size="sm"
            className="h-8 w-8 rounded-xl"
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold truncate">{opt.name}</p>
            <p className="text-[10px] text-[#738291] dark:text-[#8A99A8] truncate">
              {opt.institution || opt.currency}
              {opt.isCreditCard ? ' · Credit Card' : ''}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {info && (
            <span className="text-xs font-semibold tabular-nums text-[#4E5D6C] dark:text-[#B8B3D2]">
              {formatCurrency(info.balance, info.currency, {masked: privacyMode})}
            </span>
          )}
          {selected && <Check className="h-3.5 w-3.5 text-brand-ink shrink-0" />}
        </div>
      </button>
    );
  };

  const mobileBackdropViewportStyle =
    mobileViewport && mobileViewport.height > 0
      ? {
          top: `${mobileViewport.top}px`,
          height: `${mobileViewport.height}px`,
          bottom: 'auto' as const,
        }
      : undefined;
  const isMobileKeyboardOpen = Boolean(mobileViewport?.keyboardOpen);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <motion.div
      style={
        mobileBackdropViewportStyle
          ? {...backdropStyle, ...mobileBackdropViewportStyle}
          : backdropStyle
      }
      className={`fixed inset-0 w-screen z-50 flex items-end justify-center sm:items-center sm:justify-center glass-backdrop p-0 sm:p-4 ${
        open ? '' : 'pointer-events-none'
      }`}
      onClick={() => {
        if (open) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="New Entry"
    >
      <motion.div
        ref={panelRef}
        data-sheet-panel
        style={panelStyle}
        className={`w-full max-w-full m-0 ${
          isMobileKeyboardOpen ? 'max-h-[calc(100%-6px)]' : 'max-h-[88dvh]'
        } sm:max-h-[85dvh] sm:h-auto sm:w-full sm:max-w-[540px] md:max-w-[540px] md:mx-auto flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[#16161F] border-t sm:border border-[#15102A]/[0.08] dark:border-[var(--border-subtle)] glass-sheet overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* HEADER: Drag Handle + Mascot + Title + Scalable Space Dropdown + Type Switcher */}
        <div
          {...dragHandlers}
          data-sheet-handle
          className={`shrink-0 select-none touch-none sm:touch-auto px-4 sm:px-5 pt-2 sm:pt-4 pb-3 border-b border-[#111820]/[0.06] dark:border-[var(--border-subtle)] space-y-2.5 bg-white dark:bg-[#16161F] ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab sm:cursor-default'
          }`}
        >
          <div className="sm:hidden pb-0.5 flex justify-center">
            <div
              className={`h-1.5 w-10 origin-center rounded-full transition-[transform,background-color] duration-150 ease-[var(--ease-out)] ${
                isDragging
                  ? 'scale-x-[1.2] bg-primary'
                  : 'scale-x-100 bg-[#D5D1E4] dark:bg-[#383350]'
              }`}
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <StakdMark className="h-7 w-7 shrink-0" />
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="font-display text-sm sm:text-base font-semibold tracking-[-0.02em] text-[#1E1D26] dark:text-[#F2F1FA] truncate">
                  New Entry
                </h2>
                <kbd className="desktop-kbd-only items-center justify-center rounded-md border border-[#E2E0EC] dark:border-[#26262C] bg-[#F7F7FA] dark:bg-[#0E0E11] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                  N
                </kbd>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {spaces.length > 0 && (
                <button
                  ref={spaceBtnRef}
                  type="button"
                  onClick={() => togglePopover('space')}
                  aria-expanded={activePopover === 'space'}
                  aria-label="Entry visibility space"
                  className={`inline-flex h-8 max-w-[138px] items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold transition ${
                    scope === 'together'
                      ? 'border-brand-ink/40 bg-accent text-brand-ink'
                      : 'border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] text-[#4E5D6C] dark:text-[#A39EB8]'
                  }`}
                >
                  {scope === 'together' ? (
                    <Users className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <User className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span className="truncate">{activeSpaceLabel}</span>
                  <ChevronDown className="h-3 w-3 shrink-0 opacity-70" />
                </button>
              )}

              {onOpenManualForm && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenManualForm();
                  }}
                  className="hidden sm:inline-flex h-8 items-center rounded-xl px-2.5 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#1C1C21] transition whitespace-nowrap"
                >
                  Full form
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label="Close New Entry"
                className="flex h-10 w-10 sm:h-8 sm:w-8 pointer-coarse:h-10 pointer-coarse:w-10 items-center justify-center rounded-xl text-[#4E5D6C] hover:bg-[#F1F0F6] dark:text-[#9AA8B6] dark:hover:bg-[#1C1C21] transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Entry type"
            className="surface-recessed grid grid-cols-3 gap-1 rounded-2xl p-1"
          >
            {(
              [
                {key: 'expense', label: 'Expense'},
                {key: 'income', label: 'Income'},
                {key: 'transfer', label: 'Transfer'},
              ] as const
            ).map((opt) => {
              const active = effectiveType === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    triggerHaptic('selection');
                    setActivePopover(null);
                    setTypeOverride(opt.key);
                    setCategoryIdOverride(null);
                  }}
                  className={`h-8 pointer-coarse:min-h-[40px] rounded-xl text-xs font-semibold transition-colors duration-150 ${
                    active
                      ? 'bg-white dark:bg-[#242429] shadow-xs text-[#111820] dark:text-[#F1F5F9]'
                      : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
          {/* SCROLLABLE COMPOSER BODY (scroll-safe pull down at scrollTop === 0) */}
          <div
            ref={scrollBodyRef}
            data-sheet-body
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 py-3.5 space-y-3.5"
          >
            {/* TIER 1: SMART INPUT + INLINE CURRENCY PILL + SLIM QUICK STRIP */}
            <div className="space-y-2.5">
              <div className="rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] p-3 focus-within:border-brand-ink focus-within:ring-2 focus-within:ring-brand-ink/20 transition space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    ref={inputRef}
                    type="text"
                    inputMode="text"
                    enterKeyHint="done"
                    value={rawInput}
                    onFocus={() => setAmountFocused(true)}
                    onBlur={() => setAmountFocused(false)}
                    onChange={(e) => setRawInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (
                        e.key === 'Tab' &&
                        !e.shiftKey &&
                        merchantSuggestions.length > 0 &&
                        activePopover === null
                      ) {
                        e.preventDefault();
                        applyMerchantSuggestion(merchantSuggestions[0]);
                      }
                    }}
                    placeholder={placeholderText}
                    aria-label="Transaction smart line"
                    autoComplete="off"
                    className="focus-ring-none flex-1 min-w-0 bg-transparent text-base font-medium text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#8E96A8] dark:placeholder:text-[#5B6478] focus:outline-none"
                  />

                  {hasContent && (
                    <button
                      type="button"
                      onClick={() => {
                        setRawInput('');
                        writeQuickEntryDraft(null);
                        inputRef.current?.focus();
                      }}
                      aria-label="Clear entry input"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#738291] hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}

                  <button
                    ref={currencyBtnRef}
                    type="button"
                    onClick={() => togglePopover('currency')}
                    aria-expanded={activePopover === 'currency'}
                    aria-label="Select currency"
                    className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border px-2.5 text-xs tabular-nums font-semibold transition ${
                      activePopover === 'currency'
                        ? 'border-brand-ink bg-accent text-brand-ink'
                        : parsed.currencyMatched && !currencyOverride
                          ? 'border-brand-ink/40 bg-accent/70 text-brand-ink'
                          : 'border-[#E2E0EC] dark:border-[var(--border-subtle)] bg-white dark:bg-[var(--surface-card)] text-[#34364A] dark:text-[#E5E3F5]'
                    }`}
                  >
                    <CurrencyFlag code={effectiveCurrency} size="sm" />
                    <span>{effectiveCurrency}</span>
                    <ChevronDown
                      className={`h-3 w-3 transition-transform duration-150 ${
                        activePopover === 'currency' ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                </div>

                {/* Live Parsed Preview Row (Amount, Math Result, FX Estimate, Work Hours) */}
                {(parsed.valid || parsed.amountExpression || hoursOfWorkLabel) && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#15102A]/[0.06] dark:border-white/[0.06] text-xs tabular-nums">
                    {parsed.valid && (
                      <span
                        className={`font-semibold ${
                          effectiveType === 'income'
                            ? 'text-cf-pos'
                            : effectiveType === 'transfer'
                              ? 'text-[#6355D8] dark:text-[#C7BFFE]'
                              : 'text-[#1E1D26] dark:text-[#F2F1FA]'
                        }`}
                      >
                        {effectiveType === 'expense' ? '−' : effectiveType === 'income' ? '+' : ''}
                        {formatCurrency(parsed.amount, effectiveCurrency)}
                      </span>
                    )}
                    {parsed.valid && parsed.merchant && effectiveType !== 'transfer' && (
                      <span className="inline-flex items-center gap-1.5 text-[#514E66] dark:text-[#A39EB8] min-w-0 max-w-[190px]">
                        {hasMerchantLogo(parsed.merchant) && (
                          <MerchantLogo
                            name={parsed.merchant}
                            color={effectiveCategory?.color ?? 'indigo'}
                            size="xs"
                            className="h-4.5 w-4.5 rounded-md shrink-0"
                          />
                        )}
                        <span className="truncate">· {parsed.merchant}</span>
                      </span>
                    )}
                    {parsed.amountExpression && (
                      <span className="inline-flex items-center rounded-md bg-accent px-1.5 py-0.5 text-[11px] font-semibold text-brand-ink">
                        {parsed.amountExpression} = {formatCurrency(parsed.amount, effectiveCurrency)}
                      </span>
                    )}
                    {parsed.valid && effectiveCurrency !== currency && (
                      <span className="text-[11px] text-[#738291] dark:text-[#8E9EAE]">
                        ≈ {formatCurrency(convertAmount(parsed.amount, effectiveCurrency, currency, fxRates), currency)}
                      </span>
                    )}
                    {hoursOfWorkLabel && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#FAF2E5] dark:bg-[#332615] px-1.5 py-0.5 text-[11px] font-medium text-[#B87318] dark:text-[#F0B95B]">
                        <Clock className="h-3 w-3 shrink-0" />
                        <span>≈ {hoursOfWorkLabel}</span>
                      </span>
                    )}
                  </div>
                )}

                {/* Live Non-Blocking Merchant Autocomplete Bar */}
                {merchantSuggestions.length > 0 && (
                  <div
                    data-qe-autocomplete-bar
                    className="mobile-h-scroll scroll-fade-x flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5 pr-5"
                  >
                    {merchantSuggestions.map((s) => (
                      <button
                        key={`${s.source}_${s.merchant.toLowerCase()}`}
                        type="button"
                        data-qe-autocomplete-pill
                        onClick={() => applyMerchantSuggestion(s)}
                        className="inline-flex h-7.5 shrink-0 items-center gap-1.5 rounded-full border border-[#DCD8F6] dark:border-[#34315A] bg-white dark:bg-[#1B1830] pl-1.5 pr-2.5 text-[11px] font-medium text-[#1E1D26] dark:text-[#F2F1FA] hover:border-brand-ink transition"
                      >
                        <MerchantLogo
                          name={s.merchant}
                          size="xs"
                          color={s.categoryColor ?? 'indigo'}
                          fallbackIcon={s.categoryIcon ?? 'layers'}
                          className="h-4.5 w-4.5 rounded-full"
                        />
                        <span className="font-semibold">{s.merchant}</span>
                        {s.categoryName && (
                          <span className="text-[10px] text-[#6E6C7A] dark:text-[#9B97B0]">
                            · {s.categoryName}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}

                {/* Desktop-only subtle inline math bar (Mobile uses bottom thumb-zone bar) */}
                <div className="hidden sm:flex items-center gap-1 pt-1 border-t border-[#15102A]/[0.05] dark:border-white/[0.06]">
                  {MATH_STRIP_TOKENS.map((btn) => (
                    <button
                      key={btn.token}
                      type="button"
                      aria-label={btn.ariaLabel}
                      onClick={() => appendMathToken(btn.token)}
                      className="h-7 min-w-[30px] rounded-lg border border-[#E2E0EC] dark:border-[#26262C] bg-white dark:bg-[#141417] px-2 text-xs font-semibold tabular-nums text-[#34364A] dark:text-[#DDDCEB] hover:border-brand-ink/50 transition"
                    >
                      {btn.label}
                    </button>
                  ))}
                  {parsed.amountExpression && (
                    <button
                      type="button"
                      aria-label="Evaluate math expression"
                      onClick={simplifyMathInInput}
                      className="h-7 min-w-[32px] rounded-lg bg-accent px-2 text-xs font-bold text-brand-ink hover:opacity-90 transition"
                    >
                      =
                    </button>
                  )}
                </div>
              </div>

              {/* Slim Uniform Horizontal Strip: 1-Tap Routines + Frequent/Starter Chips */}
              {!hasContent && (
                <div className="mobile-h-scroll scroll-fade-x snap-x snap-proximity flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 pr-5 -mx-0.5 px-0.5">
                  {effectiveType === 'expense' &&
                    savedRoutines.map((routine) => {
                      const total = getRoutineTotal(routine);
                      const isRunning = runningRoutineId === routine.id;
                      return (
                        <button
                          key={routine.id}
                          type="button"
                          disabled={runningRoutineId !== null}
                          onClick={() => void handleRunRoutine(routine)}
                          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-[#DCD8F6] dark:border-[#34315A] bg-[#F2F0FE] dark:bg-[#1E1A36] px-3 text-xs font-medium text-brand-ink hover:border-brand-ink/45 disabled:opacity-60 transition whitespace-nowrap"
                        >
                          <Play className="h-3 w-3 shrink-0" weight="fill" />
                          <span>{isRunning ? 'Logging…' : routine.name}</span>
                          <span className="text-[11px] tabular-nums opacity-75">
                            {formatCurrency(total, currency, {whole: true})}
                          </span>
                        </button>
                      );
                    })}

                  {frequentChips.map((chip) => (
                    <button
                      key={chip.text}
                      type="button"
                      onClick={() => {
                        triggerHaptic('selection');
                        setRawInput(chip.text);
                        inputRef.current?.focus();
                      }}
                      className="inline-flex h-8 max-w-[210px] shrink-0 items-center gap-1 rounded-full border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] px-3 text-xs font-medium text-[#34364A] dark:text-[#DDDCEB] hover:border-brand-ink/45 transition whitespace-nowrap"
                    >
                      <span className="truncate tabular-nums">{chip.label}</span>
                      {chip.toLabel && (
                        <>
                          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#738291]" />
                          <span className="truncate">{chip.toLabel}</span>
                        </>
                      )}
                    </button>
                  ))}

                  {effectiveType === 'expense' && onOpenManageRoutines && savedRoutines.length === 0 && (
                    <button
                      type="button"
                      onClick={onOpenManageRoutines}
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-dashed border-[#C7C2DE] dark:border-[#342F4E] px-3 text-xs font-medium text-brand-ink whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Routine</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* TIER 2: UNIFORM CORE SELECTORS (Category, Account with Logos, Date) */}
            {effectiveType === 'transfer' ? (
              <div className="space-y-2.5">
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                  <button
                    ref={accountBtnRef}
                    type="button"
                    onClick={() => togglePopover('account')}
                    aria-expanded={activePopover === 'account'}
                    className={`min-h-[52px] flex items-center gap-2 min-w-0 text-left rounded-2xl border px-3 py-2 transition ${
                      activePopover === 'account'
                        ? 'border-brand-ink bg-accent/60 ring-2 ring-brand-ink/15'
                        : 'border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] hover:border-brand-ink/40'
                    }`}
                  >
                    {effectiveFromAccount ? (
                      <AccountLogo
                        name={effectiveFromAccount.name}
                        institution={effectiveFromAccount.institution}
                        preset={effectiveFromAccount.preset}
                        accountType={effectiveFromAccount.accountType}
                        isCreditCard={effectiveFromAccount.isCreditCard}
                        color={effectiveFromAccount.color}
                        size="xs"
                      />
                    ) : (
                      <Wallet className="h-4 w-4 text-[#738291] shrink-0" />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block text-[10px] font-medium text-[#738291] dark:text-[#8A99A8] leading-tight">
                        From
                      </span>
                      <span className="block truncate text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                        {effectiveFromAccount ? effectiveFromAccount.name : 'Select'}
                      </span>
                      {fromBalInfo && (
                        <span className="block truncate text-[10px] tabular-nums text-[#738291] dark:text-[#8A99A8]">
                          {formatCurrency(fromBalInfo.balance, fromBalInfo.currency, {masked: privacyMode, whole: true})}
                        </span>
                      )}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#738291]" />
                  </button>

                  <button
                    type="button"
                    onClick={handleSwapTransferAccounts}
                    aria-label="Swap accounts"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] text-[#4E5D6C] dark:text-[#9AA8B6] hover:border-brand-ink/50 hover:text-brand-ink transition"
                  >
                    <ArrowLeftRight className="h-4 w-4" />
                  </button>

                  <button
                    ref={toAccountBtnRef}
                    type="button"
                    onClick={() => togglePopover('toAccount')}
                    aria-expanded={activePopover === 'toAccount'}
                    className={`min-h-[52px] flex items-center gap-2 min-w-0 text-left rounded-2xl border px-3 py-2 transition ${
                      activePopover === 'toAccount'
                        ? 'border-brand-ink bg-accent/60 ring-2 ring-brand-ink/15'
                        : 'border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] hover:border-brand-ink/40'
                    }`}
                  >
                    {effectiveToAccount ? (
                      <AccountLogo
                        name={effectiveToAccount.name}
                        institution={effectiveToAccount.institution}
                        preset={effectiveToAccount.preset}
                        accountType={effectiveToAccount.accountType}
                        isCreditCard={effectiveToAccount.isCreditCard}
                        color={effectiveToAccount.color}
                        size="xs"
                      />
                    ) : (
                      <Wallet className="h-4 w-4 text-[#738291] shrink-0" />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block text-[10px] font-medium text-[#738291] dark:text-[#8A99A8] leading-tight">
                        To
                      </span>
                      <span className="block truncate text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                        {effectiveToAccount ? effectiveToAccount.name : 'Select'}
                      </span>
                      {toBalInfo && (
                        <span className="block truncate text-[10px] tabular-nums text-[#738291] dark:text-[#8A99A8]">
                          {formatCurrency(toBalInfo.balance, toBalInfo.currency, {masked: privacyMode, whole: true})}
                        </span>
                      )}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#738291]" />
                  </button>
                </div>

                {isCrossCurrencyTransfer && effectiveToAccount && (
                  <div className="rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] px-3.5 py-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                        Received in {effectiveToAccount.currency}
                      </span>
                      <span className="tabular-nums text-[11px] text-[#738291]">
                        Auto FX: {formatCurrency(computedConvertedToAmount, effectiveToAccount.currency)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-1.5">
                      <span className="text-sm tabular-nums text-[#738291]">
                        {toCurrencyMeta?.symbol ?? effectiveToAccount.currency}
                      </span>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min="0"
                        value={receivedAmountOverride}
                        onChange={(e) => setReceivedAmountOverride(e.target.value)}
                        placeholder={String(computedConvertedToAmount)}
                        className="focus-ring-none w-full bg-transparent text-sm font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {/* Transfer / Reload Fee (First-class PH InstaPay / RFID reload flow) */}
                <div className="rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] px-3 py-2.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="qe-transfer-fee-inline"
                      className="text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6]"
                    >
                      Transfer / Reload Fee ({currencyMeta?.symbol ?? effectiveCurrency})
                    </label>
                    <div className="flex items-center gap-1">
                      {(['0', '10', '15', '25'] as const).map((presetFee) => {
                        const isActive =
                          (presetFee === '0' && !transferFeeRaw) || transferFeeRaw === presetFee;
                        return (
                          <button
                            key={presetFee}
                            type="button"
                            onClick={() => {
                              triggerHaptic('selection');
                              setTransferFeeRaw(presetFee === '0' ? '' : presetFee);
                            }}
                            className={`h-6 rounded-lg px-2 text-[11px] font-semibold tabular-nums transition ${
                              isActive
                                ? 'bg-accent text-brand-ink'
                                : 'bg-white dark:bg-[#141417] text-[#4E5D6C] dark:text-[#9AA8B6] border border-[#E2E0EC] dark:border-[#26262C]'
                            }`}
                          >
                            {presetFee === '0' ? 'Free' : `+${currencyMeta?.symbol ?? ''}${presetFee}`}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      id="qe-transfer-fee-inline"
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      value={transferFeeRaw}
                      onChange={(e) => setTransferFeeRaw(e.target.value)}
                      placeholder="0 (optional InstaPay / load fee)"
                      className="w-full min-h-[38px] rounded-xl border border-[#E2E0EC] dark:border-[#26262C] bg-white dark:bg-[#141417] px-3 text-xs font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#8E96A8] focus:border-brand-ink focus:outline-none"
                    />
                  </div>
                  {parsed.valid && parsedTransferFee > 0 && effectiveFromAccount && (
                    <p className="text-[11px] tabular-nums text-[#4E5D6C] dark:text-[#9AA8B6]">
                      Deducts{' '}
                      <strong className="font-semibold text-[#111820] dark:text-[#F1F5F9]">
                        {formatCurrency(addMoney(parsed.amount, parsedTransferFee), effectiveCurrency)}
                      </strong>{' '}
                      from {effectiveFromAccount.name} · Credits{' '}
                      <strong className="font-semibold text-[#111820] dark:text-[#F1F5F9]">
                        {formatCurrency(finalTransferCreditAmount, effectiveToAccount?.currency ?? effectiveCurrency)}
                      </strong>
                    </p>
                  )}
                </div>

                {/* Date selector for Transfer */}
                <div className="min-h-[48px] flex items-center justify-between gap-2 rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] px-3 py-1.5">
                  <span className="inline-flex items-center gap-2 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                    <CalendarIcon className="h-4 w-4 text-brand-ink" />
                    <span>Date</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('selection');
                        setDateOverride(todayISO);
                      }}
                      className={`h-7 rounded-lg px-2 text-[11px] font-semibold transition ${
                        effectiveDate === todayISO
                          ? 'bg-accent text-brand-ink'
                          : 'text-[#738291] hover:text-[#111820] dark:hover:text-white'
                      }`}
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('selection');
                        setDateOverride(yesterdayISO);
                      }}
                      className={`h-7 rounded-lg px-2 text-[11px] font-semibold transition ${
                        effectiveDate === yesterdayISO
                          ? 'bg-accent text-brand-ink'
                          : 'text-[#738291] hover:text-[#111820] dark:hover:text-white'
                      }`}
                    >
                      Yesterday
                    </button>
                    <DatePicker
                      variant="icon"
                      align="right"
                      value={effectiveDate}
                      onChange={(iso) => setDateOverride(iso)}
                    />
                  </div>
                </div>
              </div>
            ) : (
              /* Expense / Income: 3 Uniform Core Selectors */
              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {/* 1. Category Selector */}
                  <button
                    ref={categoryBtnRef}
                    type="button"
                    data-qe-category-btn
                    onClick={() => togglePopover('category')}
                    aria-expanded={activePopover === 'category'}
                    className={`min-h-[52px] flex items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-left transition ${
                      activePopover === 'category'
                        ? 'border-brand-ink bg-accent/60 ring-2 ring-brand-ink/15'
                        : isCategoryAutoSuggested
                          ? 'border-brand-ink/35 bg-[#F5F4FD] dark:bg-[#19162D] hover:border-brand-ink/60'
                          : 'border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] hover:border-brand-ink/40'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`icon-squircle flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${effectiveCatMeta.bg} ${effectiveCatMeta.text}`}
                      >
                        <CategoryIcon icon={effectiveCategory?.icon ?? 'layers'} className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5">
                          <span className="text-[10px] font-medium text-[#738291] dark:text-[#8A99A8] leading-tight">
                            Category
                          </span>
                          {isCategoryAutoSuggested && (
                            <span
                              data-qe-auto-badge
                              className="inline-flex items-center gap-0.5 rounded-full bg-accent px-1.5 py-px text-[9px] font-bold uppercase tracking-wide text-brand-ink"
                            >
                              <Sparkles className="h-2.5 w-2.5" />
                              Auto
                            </span>
                          )}
                        </span>
                        <span className="block truncate text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                          {effectiveCategory?.name ?? parsed.inferredCategoryLabel}
                        </span>
                      </span>
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 shrink-0 text-[#738291] transition-transform duration-150 ${
                        activePopover === 'category' ? 'rotate-180 text-brand-ink' : ''
                      }`}
                    />
                  </button>

                  {/* 2. Account Selector (with Bank/Wallet Logo + Balance Preview) */}
                  <button
                    ref={accountBtnRef}
                    type="button"
                    data-qe-account-btn
                    onClick={() => togglePopover('account')}
                    aria-expanded={activePopover === 'account'}
                    className={`min-h-[52px] flex items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-left transition ${
                      activePopover === 'account'
                        ? 'border-brand-ink bg-accent/60 ring-2 ring-brand-ink/15'
                        : 'border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] hover:border-brand-ink/40'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      {effectiveFromAccount ? (
                        <AccountLogo
                          name={effectiveFromAccount.name}
                          institution={effectiveFromAccount.institution}
                          preset={effectiveFromAccount.preset}
                          accountType={effectiveFromAccount.accountType}
                          isCreditCard={effectiveFromAccount.isCreditCard}
                          color={effectiveFromAccount.color}
                          size="sm"
                          className="h-8 w-8 rounded-xl"
                        />
                      ) : (
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EFEBFD] dark:bg-[#231B42] text-brand-ink">
                          <Wallet className="h-4 w-4" />
                        </span>
                      )}
                      <span className="min-w-0">
                        <span className="block text-[10px] font-medium text-[#738291] dark:text-[#8A99A8] leading-tight">
                          {effectiveFromAccount?.isCreditCard ? 'Card' : 'Account'}
                          {fromBalInfo
                            ? ` · ${formatCurrency(fromBalInfo.balance, fromBalInfo.currency, {
                                masked: privacyMode,
                                whole: true,
                              })}`
                            : ''}
                        </span>
                        <span className="block truncate text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                          {effectiveFromAccount ? effectiveFromAccount.name : 'Select account'}
                        </span>
                      </span>
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 shrink-0 text-[#738291] transition-transform duration-150 ${
                        activePopover === 'account' ? 'rotate-180 text-brand-ink' : ''
                      }`}
                    />
                  </button>
                </div>

                {/* 3. Date Selector (Uniform Compact Row — single calendar trigger on right) */}
                <div className="min-h-[46px] flex items-center justify-between gap-2 rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] px-3.5 py-1.5">
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <span className="text-[11px] font-medium text-[#738291] dark:text-[#8E8E9A] shrink-0">
                      Date
                    </span>
                    <span className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9] truncate tabular-nums">
                      {dateDisplayLabel}
                    </span>
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('selection');
                        setDateOverride(todayISO);
                      }}
                      className={`h-7 rounded-lg px-2 text-[11px] font-semibold transition ${
                        effectiveDate === todayISO
                          ? 'bg-accent text-brand-ink'
                          : 'text-[#738291] hover:text-[#111820] dark:hover:text-white'
                      }`}
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('selection');
                        setDateOverride(yesterdayISO);
                      }}
                      className={`h-7 rounded-lg px-2 text-[11px] font-semibold transition ${
                        effectiveDate === yesterdayISO
                          ? 'bg-accent text-brand-ink'
                          : 'text-[#738291] hover:text-[#111820] dark:hover:text-white'
                      }`}
                    >
                      Yesterday
                    </button>
                    <DatePicker
                      variant="icon"
                      align="right"
                      value={effectiveDate}
                      onChange={(iso) => setDateOverride(iso)}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* LOCKED HISTORICAL FX PREVIEW & OVERRIDE (Shown automatically for foreign currencies) */}
            {isForeignCurrency && parsed.valid && resolvedHistoricalFx && (
              <div
                data-qe-fx-card
                className="rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] px-3.5 py-2.5 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                    Locked FX ({effectiveCurrency} → {currency})
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                      ≈ {formatCurrency(resolvedHistoricalFx.baseAmountSnapshot ?? 0, currency)}
                    </span>
                    {fxOverrideSource !== 'live' && (
                      <button
                        type="button"
                        onClick={() => {
                          setFxRateInput('');
                          setFxBaseBilledInput('');
                          setFxOverrideSource('live');
                        }}
                        className="text-[11px] font-medium text-brand-ink hover:underline"
                      >
                        Reset live
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="qe-fx-rate"
                      className="block text-[10px] font-medium text-[#738291] dark:text-[#8A99A8] mb-1"
                    >
                      Rate (1 {effectiveCurrency} = {currency})
                    </label>
                    <input
                      id="qe-fx-rate"
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      value={
                        fxOverrideSource === 'manual'
                          ? fxRateInput
                          : String(resolvedHistoricalFx.fxRateAtTx ?? liveFxRateToBase)
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        setFxRateInput(val);
                        const num = parseFloat(val);
                        if (Number.isFinite(num) && num > 0) {
                          setFxOverrideSource('manual');
                          setFxBaseBilledInput(String(roundMoney(parsed.amount * num)));
                        } else {
                          setFxOverrideSource('live');
                          setFxBaseBilledInput('');
                        }
                      }}
                      className="w-full min-h-[36px] rounded-xl border border-[#E2E0EC] dark:border-[#26262C] bg-white dark:bg-[#141417] px-2.5 text-xs font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="qe-fx-base-billed"
                      className="block text-[10px] font-medium text-[#738291] dark:text-[#8A99A8] mb-1"
                    >
                      Exact {currency} billed
                    </label>
                    <input
                      id="qe-fx-base-billed"
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      value={
                        fxOverrideSource === 'implied'
                          ? fxBaseBilledInput
                          : String(resolvedHistoricalFx.baseAmountSnapshot ?? '')
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        setFxBaseBilledInput(val);
                        const num = parseFloat(val);
                        if (Number.isFinite(num) && num > 0 && parsed.amount > 0) {
                          setFxOverrideSource('implied');
                          setFxRateInput(String(Math.round((num / parsed.amount) * 1_000_000) / 1_000_000));
                        } else {
                          setFxOverrideSource('live');
                          setFxRateInput('');
                        }
                      }}
                      className="w-full min-h-[36px] rounded-xl border border-[#E2E0EC] dark:border-[#26262C] bg-white dark:bg-[#141417] px-2.5 text-xs font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none"
                    />
                  </div>
                </div>
                <p className="text-[10px] text-[#738291] dark:text-[#8A99A8]">
                  Saved on this entry so future FX moves never shift past months.
                </p>
              </div>
            )}

            {/* TIER 3: COLLAPSIBLE "+ MORE OPTIONS" DRAWER (Collapsed by Default) */}
            <div className="space-y-2">
              <button
                type="button"
                data-qe-more-options
                aria-expanded={moreOptionsOpen}
                onClick={() => {
                  triggerHaptic('selection');
                  setMoreOptionsOpen((v) => !v);
                }}
                className={`w-full min-h-[42px] flex items-center justify-between gap-2 rounded-2xl border px-3.5 text-xs font-semibold transition ${
                  moreOptionsOpen || moreOptionsCount > 0
                    ? 'border-brand-ink/35 bg-[#F6F5FD] dark:bg-[#19162D] text-brand-ink'
                    : 'border-[#E2E0EC] dark:border-[#26262C] bg-white dark:bg-[#141417] text-[#4E5D6C] dark:text-[#A39EB8] hover:border-brand-ink/40'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>
                    {moreOptionsCount > 0 ? `More options (${moreOptionsCount})` : 'More options'}
                  </span>
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-150 ${
                    moreOptionsOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <AnimatePresence initial={false}>
                {moreOptionsOpen && (
                  <motion.div
                    key="qe-more-options"
                    initial={prefersReduced ? {opacity: 0} : {opacity: 0, y: -4}}
                    animate={prefersReduced ? {opacity: 1} : {opacity: 1, y: 0}}
                    exit={prefersReduced ? {opacity: 0} : {opacity: 0, y: -4}}
                    transition={{duration: 0.14, ease: MOTION_EASINGS.easeOut}}
                  >
                    <div className="rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC]/75 dark:bg-[#0E0E11]/80 p-3.5 space-y-3">
                      {/* Time (Native input type="time") + Note */}
                      <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-2.5">
                        <div>
                          <label
                            htmlFor="qe-native-time"
                            className="flex items-center gap-1 text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1"
                          >
                            <Clock className="h-3 w-3 text-brand-ink" />
                            <span>Time</span>
                          </label>
                          <input
                            id="qe-native-time"
                            type="time"
                            value={timeInput}
                            onChange={(e) => setTimeInput(e.target.value)}
                            className="w-full min-h-[40px] rounded-xl border border-[#E2E0EC] dark:border-[#26262C] bg-white dark:bg-[#141417] px-2.5 text-xs font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="qe-note-input"
                            className="flex items-center gap-1 text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1"
                          >
                            <FileText className="h-3 w-3 text-brand-ink" />
                            <span>Note</span>
                          </label>
                          <input
                            id="qe-note-input"
                            type="text"
                            maxLength={LIMITS.NOTE_MAX}
                            value={noteInput}
                            onChange={(e) => setNoteInput(e.target.value)}
                            placeholder="Optional receipt memo or detail"
                            className="w-full min-h-[40px] rounded-xl border border-[#E2E0EC] dark:border-[#26262C] bg-white dark:bg-[#141417] px-3 text-xs text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#8E96A8] focus:border-brand-ink focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* #Tags multi-select + inline quick-add */}
                      <div className="space-y-1.5">
                        <label
                          htmlFor="qe-tags-input"
                          className="flex items-center gap-1 text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6]"
                        >
                          <Hash className="h-3 w-3 text-brand-ink" />
                          <span>Tags</span>
                        </label>
                        {recentTags.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {recentTags.map((tag) => {
                              const active = effectiveTags.includes(tag);
                              return (
                                <button
                                  key={tag}
                                  type="button"
                                  onClick={() => toggleTagChip(tag)}
                                  className={`h-7 rounded-full border px-2.5 text-[11px] font-medium transition ${
                                    active
                                      ? 'border-brand-ink bg-accent text-brand-ink'
                                      : 'border-[#E2E0EC] dark:border-[#26262C] bg-white dark:bg-[#141417] text-[#4E5D6C] dark:text-[#9AA8B6]'
                                  }`}
                                >
                                  #{tag}
                                </button>
                              );
                            })}
                          </div>
                        )}
                        <input
                          id="qe-tags-input"
                          type="text"
                          value={extraTagsRaw}
                          onChange={(e) => setExtraTagsRaw(e.target.value)}
                          placeholder="Add tags (e.g. #coffee #work #trip)"
                          className="w-full min-h-[38px] rounded-xl border border-[#E2E0EC] dark:border-[#26262C] bg-white dark:bg-[#141417] px-3 text-xs text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#8E96A8] focus:border-brand-ink focus:outline-none"
                        />
                      </div>

                      {/* Fee & Cashback numeric inputs */}
                      {effectiveType !== 'income' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label
                              htmlFor="qe-fee-input"
                              className="block text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1"
                            >
                              {effectiveType === 'transfer' ? 'Transfer Fee' : 'Service / Delivery Fee'} (
                              {currencyMeta?.symbol ?? effectiveCurrency})
                            </label>
                            <input
                              id="qe-fee-input"
                              type="number"
                              inputMode="decimal"
                              step="any"
                              min="0"
                              value={effectiveType === 'transfer' ? transferFeeRaw : expenseFeeRaw}
                              onChange={(e) =>
                                effectiveType === 'transfer'
                                  ? setTransferFeeRaw(e.target.value)
                                  : setExpenseFeeRaw(e.target.value)
                              }
                              placeholder="0"
                              className="w-full min-h-[38px] rounded-xl border border-[#E2E0EC] dark:border-[#26262C] bg-white dark:bg-[#141417] px-3 text-xs tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#8E96A8] focus:border-brand-ink focus:outline-none"
                            />
                          </div>

                          {effectiveType === 'expense' && (
                            <div>
                              <div className="flex items-center justify-between gap-1 mb-1">
                                <label
                                  htmlFor="qe-cashback-input"
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6]"
                                >
                                  <Gift className="h-3 w-3 text-cf-pos" />
                                  <span>Cashback</span>
                                </label>
                                <div className="inline-flex rounded-lg bg-[#EFEFF6] dark:bg-[#1E1B30] p-0.5 text-[10px] font-semibold">
                                  <button
                                    type="button"
                                    onClick={() => setCashbackMode('percent')}
                                    className={`rounded-md px-1.5 py-0.5 ${
                                      cashbackMode === 'percent'
                                        ? 'bg-white dark:bg-[#2B2644] text-brand-ink'
                                        : 'text-[#738291]'
                                    }`}
                                  >
                                    %
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setCashbackMode('fixed')}
                                    className={`rounded-md px-1.5 py-0.5 ${
                                      cashbackMode === 'fixed'
                                        ? 'bg-white dark:bg-[#2B2644] text-brand-ink'
                                        : 'text-[#738291]'
                                    }`}
                                  >
                                    {currencyMeta?.symbol ?? effectiveCurrency}
                                  </button>
                                </div>
                              </div>
                              <input
                                id="qe-cashback-input"
                                type="number"
                                inputMode="decimal"
                                step="any"
                                min="0"
                                value={cashbackRaw}
                                onChange={(e) => setCashbackRaw(e.target.value)}
                                placeholder={cashbackMode === 'percent' ? 'e.g. 2' : '0'}
                                className="w-full min-h-[38px] rounded-xl border border-[#E2E0EC] dark:border-[#26262C] bg-white dark:bg-[#141417] px-3 text-xs tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#8E96A8] focus:border-brand-ink focus:outline-none"
                              />
                              {computedCashback > 0 && (
                                <p className="mt-1 text-[10px] font-semibold tabular-nums text-cf-pos">
                                  +{formatCurrency(computedCashback, effectiveCurrency)} to{' '}
                                  {effectiveCashbackAccount?.name ?? 'wallet'}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Repeat Schedule + Optional Work Hours Row */}
                      {effectiveType !== 'transfer' && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#15102A]/[0.06] dark:border-white/[0.06]">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={isRecurring}
                            onClick={() => {
                              triggerHaptic('selection');
                              setIsRecurring((v) => !v);
                            }}
                            className="inline-flex items-center gap-2 text-xs font-medium text-[#34364A] dark:text-[#DDDCEB]"
                          >
                            <Repeat className="h-3.5 w-3.5 text-brand-ink" />
                            <span>Repeat schedule</span>
                            <span
                              aria-hidden="true"
                              className={`relative inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${
                                isRecurring ? 'bg-brand-track' : 'bg-[#D2CFE0] dark:bg-[#2A2A30]'
                              }`}
                            >
                              <span
                                className={`inline-block h-3 w-3 rounded-full bg-white transition-transform duration-150 ease-[var(--ease-out)] ${
                                  isRecurring ? 'translate-x-3' : 'translate-x-0'
                                }`}
                              />
                            </span>
                          </button>

                          {effectiveType === 'expense' && (
                            <button
                              type="button"
                              onClick={() => setShowHoursSetup((v) => !v)}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-brand-ink hover:underline"
                            >
                              <Clock className="h-3 w-3" />
                              <span>{profile?.showHoursOfWork ? 'Work hrs: On' : 'Work hrs'}</span>
                            </button>
                          )}
                        </div>
                      )}

                      {isRecurring && effectiveType !== 'transfer' && (
                        <div className="space-y-2 rounded-xl border border-[#E2E0EC] dark:border-[#26262C] bg-white dark:bg-[#141417] p-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                              ref={cadenceBtnRef}
                              type="button"
                              onClick={() => togglePopover('cadence')}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2E0EC] dark:border-[#26262C] px-2.5 text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]"
                            >
                              <span>{RECURRING_CADENCE_META[cadence].label}</span>
                              <ChevronDown className="h-3 w-3 opacity-70" />
                            </button>

                            <div className="inline-flex rounded-lg surface-recessed p-0.5 text-[11px] font-medium">
                              {(['manual', 'auto'] as const).map((h) => (
                                <button
                                  key={h}
                                  type="button"
                                  onClick={() => setRecurringHandling(h)}
                                  className={`rounded-md px-2 py-1 ${
                                    recurringHandling === h
                                      ? 'bg-white dark:bg-[#242429] text-brand-ink font-semibold'
                                      : 'text-[#738291]'
                                  }`}
                                >
                                  {h === 'manual' ? 'Manual' : 'Auto'}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="grid grid-cols-4 gap-1">
                            {(
                              [
                                {id: 'forever', label: 'Forever'},
                                {id: 'until_date', label: 'Until'},
                                {id: 'payments', label: 'Count'},
                                {id: 'total', label: 'Total'},
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setRecurringEndCond(opt.id)}
                                className={`h-7 rounded-lg text-[11px] font-medium border transition ${
                                  recurringEndCond === opt.id
                                    ? 'border-brand-ink bg-accent text-brand-ink font-semibold'
                                    : 'border-[#E2E0EC] dark:border-[#26262C] text-[#738291]'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>

                          {recurringEndCond === 'until_date' && (
                            <DatePicker
                              value={recurringEndDate || nextRecurringDate}
                              onChange={setRecurringEndDate}
                            />
                          )}
                          {recurringEndCond === 'payments' && (
                            <input
                              type="number"
                              inputMode="numeric"
                              min="1"
                              max="999"
                              value={recurringMaxPayments}
                              onChange={(e) => setRecurringMaxPayments(e.target.value)}
                              placeholder="Number of payments (e.g. 12)"
                              className="w-full min-h-[34px] rounded-xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] px-3 text-xs tabular-nums"
                            />
                          )}
                          {recurringEndCond === 'total' && (
                            <input
                              type="number"
                              inputMode="decimal"
                              min="1"
                              step="any"
                              value={recurringMaxTotal}
                              onChange={(e) => setRecurringMaxTotal(e.target.value)}
                              placeholder={`Stop after total (${effectiveCurrency})`}
                              className="w-full min-h-[34px] rounded-xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] px-3 text-xs tabular-nums"
                            />
                          )}

                          <p className="text-[11px] text-[#738291]">
                            Next due {formatLongDate(nextRecurringDate)}
                          </p>
                        </div>
                      )}

                      {showHoursSetup && effectiveType === 'expense' && (
                        <div className="rounded-xl border border-[#E2E0EC] dark:border-[#26262C] bg-white dark:bg-[#141417] p-2.5 space-y-2">
                          <p className="text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                            See spending as hours of work (monthly take-home / work hours)
                          </p>
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="number"
                              inputMode="decimal"
                              min="0"
                              value={incomeInput}
                              onChange={(e) => setIncomeInput(e.target.value)}
                              placeholder={`Monthly net (${currency})`}
                              className="min-h-[34px] rounded-xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] px-2.5 text-xs tabular-nums"
                            />
                            <input
                              type="number"
                              inputMode="numeric"
                              min="1"
                              max="744"
                              value={hoursInput}
                              onChange={(e) => setHoursInput(e.target.value)}
                              placeholder="160 hrs/mo"
                              className="min-h-[34px] rounded-xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] px-2.5 text-xs tabular-nums"
                            />
                          </div>
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setShowHoursSetup(false)}
                              className="text-xs text-[#738291] px-2 py-1"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleSaveHoursSetup()}
                              className="rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <InlineFormError message={error} />
          </div>

          {/* THUMB-FRIENDLY BOTTOM MOBILE MATH ACCESSORY STRIP (Mobile < 640px ONLY when amount input is focused) */}
          {amountFocused && (
            <div
              data-qe-mobile-math-strip
              className="sm:hidden shrink-0 border-t border-[#15102A]/[0.06] dark:border-white/[0.06] bg-[#F7F6FC] dark:bg-[#111114] px-3 py-1.5"
            >
              <div className="grid grid-cols-7 gap-1.5">
                {MATH_STRIP_TOKENS.map((btn) => (
                  <button
                    key={btn.token}
                    type="button"
                    aria-label={btn.ariaLabel}
                    onPointerDown={(e) => e.preventDefault()}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => appendMathToken(btn.token)}
                    className="h-9 rounded-xl border border-[#E2E0EC] dark:border-[#26262C] bg-white dark:bg-[#1C1C21] text-sm font-semibold tabular-nums text-[#141224] dark:text-[#F1F5F9]"
                  >
                    {btn.label}
                  </button>
                ))}
                <button
                  type="button"
                  aria-label="Evaluate math expression"
                  disabled={!parsed.amountExpression}
                  onPointerDown={(e) => e.preventDefault()}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={simplifyMathInInput}
                  className="h-9 rounded-xl border border-brand-ink/25 bg-[#E6E0FF] text-sm font-bold text-[#2B2166] dark:border-[#C4B5FD]/35 dark:bg-[#9B87F5]/25 dark:text-[#E5DEFF] disabled:border-black/[0.06] disabled:bg-[#EBEAF3] disabled:text-[#8E8C9B] dark:disabled:border-white/[0.08] dark:disabled:bg-[#1B1B20] dark:disabled:text-[#7E7E8C]"
                >
                  =
                </button>
              </div>
            </div>
          )}

          {/* STICKY FOOTER: Add another + Full-width Submit CTA */}
          <div
            className={`shrink-0 border-t border-[#111820]/[0.06] dark:border-[var(--border-subtle)] bg-white dark:bg-[#16161F] px-4 sm:px-5 ${
              isMobileKeyboardOpen
                ? 'py-2 space-y-0'
                : 'pt-2.5 pb-[max(16px,env(safe-area-inset-bottom,0px))] space-y-2'
            }`}
          >
            <div className={`${isMobileKeyboardOpen ? 'hidden sm:flex' : 'flex'} items-center justify-between gap-2`}>
              <button
                type="button"
                role="switch"
                aria-checked={keepOpenAfterSave}
                onClick={() => {
                  triggerHaptic('selection');
                  setKeepOpenAfterSave((v) => !v);
                }}
                className="inline-flex items-center gap-2 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9] transition"
              >
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors duration-150 ${
                    keepOpenAfterSave ? 'bg-brand-track' : 'bg-[#D2CFE0] dark:bg-[#3A3A44]'
                  }`}
                >
                  <span
                    className={`inline-block h-3 w-3 rounded-full bg-white transition-transform duration-150 ease-[var(--ease-out)] ${
                      keepOpenAfterSave ? 'translate-x-3' : 'translate-x-0'
                    }`}
                  />
                </span>
                <span>Add another</span>
              </button>

              {onOpenManualForm && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenManualForm();
                  }}
                  className="sm:hidden inline-flex items-center gap-1 text-xs font-medium text-brand-ink whitespace-nowrap"
                >
                  <span>Full form</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}

              <span className="desktop-inline-only text-[11px] text-[#738291] dark:text-[#6E7E8F]">
                Press <kbd className="font-mono">Enter</kbd> to save
              </span>
            </div>

            <button
              type="submit"
              disabled={!parsed.valid || saving || showSavedState}
              className={`w-full inline-flex min-h-[46px] items-center justify-center rounded-2xl px-4 text-sm font-semibold tabular-nums transition-colors duration-150 ${
                showSavedState
                  ? 'bg-[var(--cf-pos)] text-white dark:text-[#0B1220]'
                  : 'btn-primary'
              }`}
            >
              <span className="btn-label-stack">
                <span data-hidden={showSavedState ? 'true' : undefined}>
                  <span className="truncate">{submitLabel}</span>
                  {parsed.valid && !saving && <ChevronRight className="h-4 w-4 shrink-0" />}
                </span>
                <span data-hidden={showSavedState ? undefined : 'true'}>
                  <Check className="h-4 w-4 shrink-0" weight="bold" />
                  <span>Saved</span>
                </span>
              </span>
            </button>
          </div>
        </form>
      </motion.div>

      {/* Scalable Private / Space Dropdown Popover */}
      <FloatingPopover
        open={activePopover === 'space'}
        anchorRef={spaceBtnRef}
        onClose={() => setActivePopover(null)}
        align="right"
        minWidth={220}
        maxWidth={280}
        className="p-1.5 space-y-1"
      >
        <button
          type="button"
          onClick={() => {
            triggerHaptic('selection');
            setScope('mine');
            setActivePopover(null);
          }}
          className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
            scope === 'mine'
              ? 'bg-accent text-brand-ink'
              : 'text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F7F6FC] dark:hover:bg-[#1C1C21]'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <User className="h-3.5 w-3.5 shrink-0" />
            <span>Private (Just Me)</span>
          </span>
          {scope === 'mine' && <Check className="h-3.5 w-3.5 shrink-0" />}
        </button>

        {spaces.map((sp) => {
          const isSelected = scope === 'together' && togetherSpace?.id === sp.id;
          return (
            <button
              key={sp.id}
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                if (togetherSpace?.id !== sp.id) {
                  void setActiveSpace(sp.id);
                }
                setScope('together');
                setActivePopover(null);
              }}
              className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
                isSelected
                  ? 'bg-accent text-brand-ink'
                  : 'text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F7F6FC] dark:hover:bg-[#1C1C21]'
              }`}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <Users className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{sp.name}</span>
              </span>
              {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
            </button>
          );
        })}
      </FloatingPopover>

      {/* Full-Name Searchable Currency Dropdown Popover */}
      <CurrencyPickerPopover
        open={activePopover === 'currency'}
        anchorRef={currencyBtnRef}
        value={effectiveCurrency}
        onChange={(code) => setCurrencyOverride(code)}
        onClose={() => setActivePopover(null)}
        align="right"
        showDollarDisambiguation={parsed.currencyAmbiguous}
      />

      {/* 2-Level Grouped Category Popover */}
      <FloatingPopover
        open={activePopover === 'category'}
        anchorRef={categoryBtnRef}
        onClose={() => setActivePopover(null)}
        align="left"
        minWidth={280}
        maxWidth={340}
        className="p-2.5 space-y-2.5"
      >
        <div className="shrink-0 flex items-center gap-2 rounded-[12px] border border-[#E2E0EC] dark:border-[var(--border-subtle)] bg-[#F8F7FC] dark:bg-[var(--surface-recessed)] px-2.5 py-1.5">
          <Search className="h-3.5 w-3.5 shrink-0 text-[#738291]" />
          <input
            ref={categorySearchRef}
            type="text"
            enterKeyHint="search"
            autoCorrect="off"
            value={categorySearch}
            onChange={(e) => setCategorySearch(e.target.value)}
            placeholder="Search categories…"
            className="focus-ring-none w-full bg-transparent text-xs text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:outline-none"
          />
        </div>

        <div className="flex-1 min-h-0 max-h-[min(15rem,calc(var(--popover-max-h,280px)-100px))] overflow-y-auto overscroll-contain space-y-2.5 pr-0.5">
          {groupedCategories.map((section) => (
            <div key={section.label} className="space-y-1.5">
              <p className="px-1 text-[10px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#8A99A8]">
                {section.label}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {section.items.map((cat) => {
                  const active = effectiveCategory?.id === cat.id;
                  const tone = CATEGORY_COLOR_META[cat.color] ?? CATEGORY_COLOR_META.sage;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic('selection');
                        setCategoryIdOverride(cat.id);
                        setActivePopover(null);
                      }}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition ${
                        active
                          ? 'border-brand-ink bg-accent text-brand-ink font-semibold'
                          : 'border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] text-[#111820] dark:text-[#F1F5F9] hover:border-brand-ink/40'
                      }`}
                    >
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-md ${tone.bg} ${tone.text}`}
                      >
                        <CategoryIcon icon={cat.icon} className="h-3.5 w-3.5" />
                      </span>
                      <span className="truncate max-w-[130px]">{cat.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Inline quick-create category */}
        <div className="pt-2 border-t border-[#15102A]/[0.06] dark:border-white/[0.06]">
          {showInlineNewCat ? (
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                maxLength={LIMITS.CATEGORY_NAME_MAX}
                value={inlineCatName}
                onChange={(e) => setInlineCatName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleCreateInlineCategory();
                  }
                }}
                placeholder="New category name"
                className="flex-1 min-h-[32px] rounded-lg border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] px-2.5 text-xs focus:border-brand-ink focus:outline-none"
              />
              <button
                type="button"
                disabled={!inlineCatName.trim() || creatingInlineCat}
                onClick={() => void handleCreateInlineCategory()}
                className="h-8 rounded-lg bg-primary px-2.5 text-xs font-semibold text-primary-foreground disabled:opacity-45"
              >
                Add
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowInlineNewCat(true)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-ink hover:underline px-1"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New category</span>
            </button>
          )}
        </div>
      </FloatingPopover>

      {/* Account / From / To Selector Popover with Bank/Wallet Logos & Balances */}
      <FloatingPopover
        open={activePopover === 'account' || activePopover === 'toAccount'}
        anchorRef={activePopover === 'toAccount' ? toAccountBtnRef : accountBtnRef}
        onClose={() => setActivePopover(null)}
        align="right"
        minWidth={280}
        maxWidth={340}
        className="p-2.5 space-y-2"
      >
        <div className="shrink-0 flex items-center gap-2 rounded-[12px] border border-[#E2E0EC] dark:border-[var(--border-subtle)] bg-[#F8F7FC] dark:bg-[var(--surface-recessed)] px-2.5 py-1.5">
          <Search className="h-3.5 w-3.5 shrink-0 text-[#738291]" />
          <input
            ref={accountSearchRef}
            type="text"
            enterKeyHint="search"
            autoCorrect="off"
            value={accountSearch}
            onChange={(e) => setAccountSearch(e.target.value)}
            placeholder="Search bank, e-wallet, or card…"
            className="focus-ring-none w-full bg-transparent text-xs text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:outline-none"
          />
        </div>

        <div className="flex-1 min-h-0 max-h-[min(15rem,calc(var(--popover-max-h,280px)-64px))] overflow-y-auto overscroll-contain space-y-2 pr-0.5">
          {groupedAccounts.personal.length > 0 && (
            <div className="space-y-0.5">
              <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-[#738291]">
                Personal Wallets
              </p>
              {groupedAccounts.personal.map((opt) =>
                renderAccountRow(
                  opt,
                  (activePopover === 'toAccount' ? effectiveToAccount?.id : effectiveFromAccount?.id) === opt.id,
                  () => {
                    triggerHaptic('selection');
                    if (activePopover === 'toAccount') setToAccountIdOverride(opt.id);
                    else setAccountIdOverride(opt.id);
                    setActivePopover(null);
                  }
                )
              )}
            </div>
          )}

          {groupedAccounts.shared.length > 0 && (
            <div className="space-y-0.5">
              <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-[#738291]">
                Shared Accounts
              </p>
              {groupedAccounts.shared.map((opt) =>
                renderAccountRow(
                  opt,
                  (activePopover === 'toAccount' ? effectiveToAccount?.id : effectiveFromAccount?.id) === opt.id,
                  () => {
                    triggerHaptic('selection');
                    if (activePopover === 'toAccount') setToAccountIdOverride(opt.id);
                    else setAccountIdOverride(opt.id);
                    setActivePopover(null);
                  }
                )
              )}
            </div>
          )}

          {groupedAccounts.cards.length > 0 && (
            <div className="space-y-0.5">
              <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-[#738291]">
                Credit Cards
              </p>
              {groupedAccounts.cards.map((opt) =>
                renderAccountRow(
                  opt,
                  (activePopover === 'toAccount' ? effectiveToAccount?.id : effectiveFromAccount?.id) === opt.id,
                  () => {
                    triggerHaptic('selection');
                    if (activePopover === 'toAccount') setToAccountIdOverride(opt.id);
                    else setAccountIdOverride(opt.id);
                    setActivePopover(null);
                  }
                )
              )}
            </div>
          )}
        </div>
      </FloatingPopover>

      {/* Cadence Popover */}
      <FloatingPopover
        open={activePopover === 'cadence'}
        anchorRef={cadenceBtnRef}
        onClose={() => setActivePopover(null)}
        align="left"
        minWidth={180}
        maxWidth={220}
        className="p-1.5 space-y-0.5"
      >
        {CADENCE_KEYS.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              triggerHaptic('selection');
              setCadence(key);
              setActivePopover(null);
            }}
            className={`w-full flex items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium transition ${
              cadence === key
                ? 'bg-accent text-brand-ink font-semibold'
                : 'text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F7F6FC] dark:hover:bg-[#1C1C21]'
            }`}
          >
            <span>{RECURRING_CADENCE_META[key].label}</span>
            {cadence === key && <Check className="h-3.5 w-3.5" />}
          </button>
        ))}
      </FloatingPopover>
    </motion.div>,
    document.body
  );
};
