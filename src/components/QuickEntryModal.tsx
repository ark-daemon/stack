import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Calculator,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  Gift,
  Hash,
  Layers,
  Percent,
  Play,
  Plus,
  Repeat,
  Search,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from './icons';
import {AnimatePresence, motion} from 'motion/react';
import {AccountLogo} from './AccountLogo';
import {CategoryIcon, StakdMark} from './CategoryIcon';
import {DatePicker} from './DatePicker';
import {FloatingPopover} from './FloatingPopover';
import {MobileCalcKeypad} from './MobileCalcKeypad';
import {TimePicker} from './TimePicker';
import {useFinance} from '../context/FinanceContext';
import {useToast} from '../context/ToastContext';
import {MOTION_EASINGS} from '../lib/fluidPhysics';
import {
  advanceDateByCadence,
  formatCurrency,
  formatLongDate,
  getCurrentTimeHHMM,
  getTodayISO,
  shiftIsoDate,
} from '../lib/format';
import {convertAmount} from '../lib/fx';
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
  getMerchantSuggestions,
  parseQuickEntry,
  type MerchantSuggestion,
  type QuickEntryAccountOption,
} from '../lib/quickEntry';
import {useFluidSheet} from '../lib/triggerOrigin';
import {
  CATEGORY_COLOR_META,
  CURRENCIES,
  DOLLAR_CURRENCIES,
  LIMITS,
  RECURRING_CADENCE_META,
  type BudgetCategory,
  type CategoryColor,
  type CategoryIconKey,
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
  onClose: () => void;
  onOpenManualForm?: () => void;
  onOpenManageRoutines?: () => void;
}

interface QuickChip {
  text: string;
  label: string;
  toLabel?: string;
  hint: string;
}

const STARTER_CHIPS: Record<TransactionType, QuickChip[]> = {
  expense: [
    {text: '245 coffee gotyme', label: '245 coffee', hint: 'GoTyme'},
    {text: '145+85 lunch split', label: '145+85 lunch', hint: 'Split math'},
    {text: '1800 jpy ramen', label: '1800 jpy ramen', hint: 'Live FX'},
    {text: '1.2k groceries', label: '1.2k groceries', hint: 'Shorthand'},
  ],
  income: [
    {text: '+58k payroll bpi', label: '+58k payroll', hint: 'BPI'},
    {text: '+12k freelance wise', label: '+12k freelance', hint: 'Client'},
    {text: '+1.5k cashback', label: '+1.5k cashback', hint: 'Reward'},
    {text: '+3.5k side hustle', label: '+3.5k side hustle', hint: 'Income'},
  ],
  transfer: [
    {text: '3k transfer bpi to gotyme', label: '3k BPI', toLabel: 'GoTyme', hint: 'Transfer'},
    {text: '5k transfer gotyme to cash', label: '5k GoTyme', toLabel: 'Cash', hint: 'ATM'},
    {text: '2k transfer bpi to gcash', label: '2k BPI', toLabel: 'GCash', hint: 'Top up'},
  ],
};

const INCOME_PRESET_TILES: {label: string; icon: CategoryIconKey; color: CategoryColor}[] = [
  {label: 'Salary', icon: 'briefcase', color: 'sage'},
  {label: 'Freelance', icon: 'sparkles', color: 'sky'},
  {label: 'Bonus', icon: 'gift', color: 'plum'},
  {label: 'Business', icon: 'layers', color: 'teal'},
  {label: 'Allowance', icon: 'coffee', color: 'amber'},
  {label: 'Refund', icon: 'home', color: 'indigo'},
  {label: 'Interest', icon: 'car', color: 'slate'},
  {label: 'Other', icon: 'layers', color: 'rose'},
];

const MATH_BUTTONS: {label: string; token: string; ariaLabel: string}[] = [
  {label: '+', token: '+', ariaLabel: 'Plus'},
  {label: '−', token: '-', ariaLabel: 'Minus'},
  {label: '×', token: '*', ariaLabel: 'Multiply'},
  {label: '÷', token: '/', ariaLabel: 'Divide'},
  {label: 'k', token: 'k', ariaLabel: 'Thousand shorthand'},
  {label: '00', token: '00', ariaLabel: 'Double zero'},
];

const CADENCE_KEYS = Object.keys(RECURRING_CADENCE_META) as RecurringCadence[];

type ActivePopover = 'currency' | 'category' | 'account' | 'toAccount' | 'cadence' | null;

export const QuickEntryModal: React.FC<QuickEntryModalProps> = ({
  open,
  instant = false,
  defaultScope = 'mine',
  onClose,
  onOpenManualForm,
  onOpenManageRoutines,
}) => {
  const {
    profile,
    accounts,
    creditCards,
    categories,
    categoryGroups,
    transactions,
    currency,
    fxRates,
    privacyMode,
    togetherSpace,
    saveTransaction,
    deleteTransaction,
    saveCategory,
    updatePreferences,
    logRoutinePreset,
  } = useFinance();
  const {showToast} = useToast();

  const [rawInput, setRawInput] = useState('');
  const [typeOverride, setTypeOverride] = useState<TransactionType | null>(null);
  const [currencyOverride, setCurrencyOverride] = useState<CurrencyCode | null>(null);
  const [dateOverride, setDateOverride] = useState<string | null>(null);
  const [timeInput, setTimeInput] = useState<string>(() => getCurrentTimeHHMM());
  const [categoryIdOverride, setCategoryIdOverride] = useState<string | null>(null);
  const [incomeLabelOverride, setIncomeLabelOverride] = useState<string | null>(null);
  const [accountIdOverride, setAccountIdOverride] = useState<string | null>(null);
  const [toAccountIdOverride, setToAccountIdOverride] = useState<string | null>(null);
  const [receivedAmountOverride, setReceivedAmountOverride] = useState<string>('');
  const [transferFeeRaw, setTransferFeeRaw] = useState<string>('');
  const [expenseFeeRaw, setExpenseFeeRaw] = useState<string>('');
  const [cashbackMode, setCashbackMode] = useState<'percent' | 'fixed'>('percent');
  const [cashbackRaw, setCashbackRaw] = useState<string>('');
  const [cashbackAccountId, setCashbackAccountId] = useState<string>('');
  const [showCashbackRow, setShowCashbackRow] = useState(false);
  const [extraTagsRaw, setExtraTagsRaw] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [showFeeRow, setShowFeeRow] = useState(false);
  const [showTagsRow, setShowTagsRow] = useState(false);
  const [showNoteRow, setShowNoteRow] = useState(false);
  const [showHoursSetup, setShowHoursSetup] = useState(false);
  const [incomeInput, setIncomeInput] = useState('');
  const [hoursInput, setHoursInput] = useState(String(DEFAULT_WORK_HOURS_PER_MONTH));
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
  const [scope, setScope] = useState<'mine' | 'together'>('mine');
  const [activePopover, setActivePopover] = useState<ActivePopover>(null);
  const [categorySearch, setCategorySearch] = useState('');
  const [accountSearch, setAccountSearch] = useState('');
  const [currencySearch, setCurrencySearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [justSaved, setJustSaved] = useState(false);
  const [mobileInputMode, setMobileInputMode] = useState<'calc' | 'text'>('calc');

  const inputRef = useRef<HTMLInputElement>(null);
  const currencyBtnRef = useRef<HTMLButtonElement>(null);
  const categoryBtnRef = useRef<HTMLButtonElement>(null);
  const accountBtnRef = useRef<HTMLButtonElement>(null);
  const toAccountBtnRef = useRef<HTMLButtonElement>(null);
  const cadenceBtnRef = useRef<HTMLButtonElement>(null);
  const currencySearchRef = useRef<HTMLInputElement>(null);
  const categorySearchRef = useRef<HTMLInputElement>(null);
  const accountSearchRef = useRef<HTMLInputElement>(null);

  const {rendered, isDragging, panelRef, scrollBodyRef, panelStyle, backdropStyle, dragHandlers} =
    useFluidSheet({
      open,
      onClose,
      fallbackSelector: '[data-trigger="quick-entry"]',
      enableDrag: true,
      pushBackCanvas: false,
      instant,
    });

  useEffect(() => {
    if (!open) return;
    setRawInput('');
    setTypeOverride(null);
    setCurrencyOverride(null);
    setDateOverride(null);
    setTimeInput(getCurrentTimeHHMM());
    setCategoryIdOverride(null);
    setIncomeLabelOverride(null);
    setAccountIdOverride(null);
    setToAccountIdOverride(null);
    setReceivedAmountOverride('');
    setTransferFeeRaw('');
    setExpenseFeeRaw('');
    setCashbackMode('percent');
    setCashbackRaw('');
    setCashbackAccountId('');
    setShowCashbackRow(false);
    setExtraTagsRaw('');
    setNoteInput('');
    setShowFeeRow(false);
    setShowTagsRow(false);
    setShowNoteRow(false);
    setShowHoursSetup(false);
    setShowInlineNewCat(false);
    setInlineCatName('');
    setInlineCatGroupId('');
    setRecurringHandling('manual');
    setRecurringEndCond('forever');
    setRecurringEndDate('');
    setRecurringMaxPayments('12');
    setRecurringMaxTotal('');
    setIncomeInput(
      typeof profile?.monthlyNetIncome === 'number' && profile.monthlyNetIncome > 0
        ? String(profile.monthlyNetIncome)
        : ''
    );
    setHoursInput(
      typeof profile?.workHoursPerMonth === 'number' && profile.workHoursPerMonth > 0
        ? String(profile.workHoursPerMonth)
        : String(DEFAULT_WORK_HOURS_PER_MONTH)
    );
    setRunningRoutineId(null);
    setIsRecurring(false);
    setCadence('monthly');
    setKeepOpenAfterSave(false);
    setScope(defaultScope === 'together' && togetherSpace ? 'together' : 'mine');
    setActivePopover(null);
    setCategorySearch('');
    setAccountSearch('');
    setCurrencySearch('');
    setError('');
    setJustSaved(false);
    setMobileInputMode('calc');
    const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 640;
    if (isMobileViewport) {
      return;
    }
    if (instant) {
      inputRef.current?.focus();
      return;
    }
    const t = setTimeout(() => inputRef.current?.focus(), 40);
    return () => clearTimeout(t);
  }, [open, instant, defaultScope, togetherSpace]);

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
    if (activePopover === 'currency') {
      setCurrencySearch('');
      const t = window.setTimeout(() => currencySearchRef.current?.focus(), 40);
      return () => window.clearTimeout(t);
    }
    if (activePopover === 'category') {
      setCategorySearch('');
      const t = window.setTimeout(() => categorySearchRef.current?.focus(), 40);
      return () => window.clearTimeout(t);
    }
    if (activePopover === 'account' || activePopover === 'toAccount') {
      setAccountSearch('');
      const t = window.setTimeout(() => accountSearchRef.current?.focus(), 40);
      return () => window.clearTimeout(t);
    }
  }, [activePopover]);

  const allAccountOptions = useMemo(
    () => buildAccountOptions(accounts, creditCards),
    [accounts, creditCards]
  );

  const accountBalanceById = useMemo(() => {
    const map = new Map<string, {balance: number; currency: CurrencyCode; isCreditCard: boolean}>();
    for (const acc of accounts) {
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
  }, [accounts, creditCards]);

  const parsed = useMemo(
    () => parseQuickEntry(rawInput, accounts, categories, currency, creditCards),
    [rawInput, accounts, categories, currency, creditCards]
  );

  // Only clear per-parse account/currency/received overrides when text clears; keep selected type tab
  useEffect(() => {
    if (!rawInput.trim()) {
      setCurrencyOverride(null);
      setCategoryIdOverride(null);
      setReceivedAmountOverride('');
      setError('');
    }
  }, [rawInput]);

  const effectiveType: TransactionType = typeOverride ?? parsed.type;
  const effectiveCurrency: CurrencyCode = currencyOverride ?? parsed.currency;
  const effectiveDate = dateOverride ?? parsed.date;
  const savedRoutines = profile?.routines ?? [];
  const effectiveHourlyRate = useMemo(() => resolveEffectiveHourlyRate(profile), [profile]);
  const hoursOfWorkLabel = useMemo(() => {
    if (effectiveType !== 'expense' || !parsed.valid || !profile?.showHoursOfWork || !effectiveHourlyRate) {
      return null;
    }
    const baseAmt = convertAmount(parsed.amount, effectiveCurrency, currency, fxRates);
    return formatHoursOfWork(baseAmt, effectiveHourlyRate);
  }, [effectiveType, parsed.valid, parsed.amount, profile?.showHoursOfWork, effectiveHourlyRate, effectiveCurrency, currency, fxRates]);

  const handleRunRoutine = async (routine: RoutinePreset) => {
    if (runningRoutineId) return;
    setRunningRoutineId(routine.id);
    try {
      const res = await logRoutinePreset(routine, {date: effectiveDate, scope});
      triggerHaptic('success');
      showToast(
        `Logged ${routine.name} (${res.count} ${res.count === 1 ? 'item' : 'items'} · ${formatCurrency(
          res.total,
          currency
        )})`,
        {tone: 'success'}
      );
      if (!keepOpenAfterSave) {
        onClose();
      }
    } finally {
      setRunningRoutineId(null);
    }
  };

  const handleSaveHoursSetup = async () => {
    const net = parseFloat(incomeInput);
    const hrs = parseFloat(hoursInput);
    const cleanHrs = Number.isFinite(hrs) && hrs > 0 ? Math.min(744, Math.round(hrs)) : DEFAULT_WORK_HOURS_PER_MONTH;
    if (!Number.isFinite(net) || net <= 0) {
      await updatePreferences({showHoursOfWork: false, monthlyNetIncome: null, workHoursPerMonth: cleanHrs});
      showToast('Hours-of-Work perspective turned off.', {tone: 'default'});
      setShowHoursSetup(false);
      return;
    }
    await updatePreferences({
      monthlyNetIncome: Math.round(net * 100) / 100,
      workHoursPerMonth: cleanHrs,
      showHoursOfWork: true,
    });
    triggerHaptic('success');
    showToast('Hours-of-Work converter enabled.', {tone: 'success'});
    setShowHoursSetup(false);
  };
  const nextRecurringDate = useMemo(
    () => advanceDateByCadence(effectiveDate, cadence),
    [effectiveDate, cadence]
  );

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
      return incomeCategories[0] ?? parsed.matchedCategory;
    }
    return parsed.matchedCategory ?? expenseCategories[0] ?? categories[0];
  }, [
    categoryIdOverride,
    categories,
    effectiveType,
    incomeCategories,
    parsed.matchedCategory,
    expenseCategories,
  ]);

  // Keep selected category visible inside the top 9 Expense pills even if it sits further down
  const visibleExpenseTileCategories = useMemo(() => {
    const base = expenseCategories.slice(0, 9);
    if (
      effectiveCategory &&
      effectiveCategory.categoryType !== 'income' &&
      !base.some((c) => c.id === effectiveCategory.id)
    ) {
      return [...base.slice(0, 8), effectiveCategory];
    }
    return base;
  }, [expenseCategories, effectiveCategory]);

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

  // Auto-saved recent tags ranked by usage frequency then recency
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
      .slice(0, 10)
      .map(([tag]) => tag);
  }, [transactions]);

  const merchantQuery = useMemo(() => {
    if (effectiveType === 'transfer') return '';
    const lowerRaw = rawInput.toLowerCase();
    if (
      (parsed.merchant === 'Quick Expense' && !lowerRaw.includes('quick')) ||
      (parsed.merchant === 'Salary' && !lowerRaw.includes('salary'))
    ) {
      return '';
    }
    return parsed.merchant;
  }, [effectiveType, parsed.merchant, rawInput]);

  const merchantSuggestions = useMemo(
    () => getMerchantSuggestions(transactions, effectiveType, merchantQuery, 4),
    [transactions, effectiveType, merchantQuery]
  );

  const applyMerchantSuggestion = (suggestion: MerchantSuggestion) => {
    triggerHaptic('selection');
    const amountToken =
      parsed.amountExpression ||
      (parsed.amount > 0 ? String(parsed.amount) : '');
    const prefix = amountToken
      ? `${effectiveType === 'income' ? '+' : ''}${amountToken} `
      : '';
    setRawInput(`${prefix}${suggestion.merchant}`);
    if (suggestion.categoryId) setCategoryIdOverride(suggestion.categoryId);
    if (suggestion.accountId) setAccountIdOverride(suggestion.accountId);
  };

  const toggleTagChip = (tag: string) => {
    triggerHaptic('selection');
    const clean = tag.replace(/^#/, '').trim().toLowerCase();
    const currentManual = extraTagsRaw
      .split(/[\s,]+/)
      .map((t) => t.replace(/^#/, '').trim().toLowerCase())
      .filter(Boolean);
    if (currentManual.includes(clean)) {
      const next = currentManual.filter((t) => t !== clean);
      setExtraTagsRaw(next.map((t) => `#${t}`).join(' '));
    } else {
      const next = [...currentManual, clean].slice(0, LIMITS.MAX_TAGS);
      setExtraTagsRaw(next.map((t) => `#${t}`).join(' '));
    }
  };

  // Dynamic frequent / recent entries from user history (zero static copied competitor chips)
  const frequentChips = useMemo<QuickChip[]>(() => {
    const stats = new Map<
      string,
      {
        count: number;
        latestDate: string;
        text: string;
        label: string;
        toLabel?: string;
        hint: string;
      }
    >();
    for (const tx of transactions) {
      if (tx.type !== effectiveType) continue;
      if (!tx.merchant?.trim() || tx.amount <= 0) continue;
      if (effectiveType === 'transfer') {
        if (!tx.accountName || !tx.toAccountName) continue;
        const key = `${tx.accountId ?? tx.accountName}->${tx.toAccountId ?? tx.toAccountName}`;
        const prev = stats.get(key);
        const amtToken = Number.isInteger(tx.amount) ? String(tx.amount) : tx.amount.toFixed(2);
        const text = `${amtToken} transfer from ${tx.accountName} to ${tx.toAccountName}`;
        const label = `${formatCurrency(tx.amount, tx.currency ?? currency, {compact: true})} ${tx.accountName}`;
        const toLabel = tx.toAccountName;
        if (!prev || tx.date > prev.latestDate) {
          stats.set(key, {
            count: (prev?.count ?? 0) + 1,
            latestDate: tx.date,
            text,
            label,
            toLabel,
            hint: 'Recent',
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
          hint: tx.accountName || tx.categoryName,
        });
      } else {
        prev.count += 1;
      }
    }

    const sorted = Array.from(stats.values())
      .sort((a, b) => b.count - a.count || b.latestDate.localeCompare(a.latestDate))
      .slice(0, 5)
      .map((item) => ({text: item.text, label: item.label, toLabel: item.toLabel, hint: item.hint}));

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

  // Live Account Before -> After previews (includes cashback rebate!)
  const accountPreviews = useMemo(() => {
    if (parsed.amount <= 0) return [];
    const items: {
      option: QuickEntryAccountOption;
      before: number;
      after: number;
      currency: CurrencyCode;
      roleLabel: string;
    }[] = [];

    const sameAccountCashback = Boolean(
      computedCashback > 0 &&
        effectiveFromAccount &&
        effectiveCashbackAccount &&
        effectiveFromAccount.id === effectiveCashbackAccount.id
    );

    if (effectiveFromAccount) {
      const info = accountBalanceById.get(effectiveFromAccount.id);
      if (info) {
        const sourceAmount =
          effectiveType === 'transfer'
            ? parsed.amount + parsedTransferFee
            : effectiveType === 'expense'
              ? parsed.amount + parsedExpenseFee
              : parsed.amount;
        const converted = convertAmount(sourceAmount, effectiveCurrency, info.currency, fxRates);
        const cbCredit =
          sameAccountCashback && computedCashback > 0
            ? convertAmount(computedCashback, effectiveCurrency, info.currency, fxRates)
            : 0;
        const signed =
          info.isCreditCard
            ? effectiveType === 'income'
              ? -converted
              : converted
            : effectiveType === 'income'
              ? converted
              : -converted + cbCredit;
        items.push({
          option: effectiveFromAccount,
          before: info.balance,
          after: Math.round((info.balance + signed) * 100) / 100,
          currency: info.currency,
          roleLabel: info.isCreditCard ? 'Statement' : effectiveType === 'transfer' ? 'From' : 'Balance',
        });
      }
    }

    if (
      computedCashback > 0 &&
      effectiveCashbackAccount &&
      !sameAccountCashback
    ) {
      const cbOpt = allAccountOptions.find((a) => a.id === effectiveCashbackAccount.id);
      const info = accountBalanceById.get(effectiveCashbackAccount.id);
      if (cbOpt && info) {
        const cbCredit = convertAmount(computedCashback, effectiveCurrency, info.currency, fxRates);
        items.push({
          option: cbOpt,
          before: info.balance,
          after: Math.round((info.balance + cbCredit) * 100) / 100,
          currency: info.currency,
          roleLabel: 'Cashback',
        });
      }
    }

    if (
      effectiveType === 'transfer' &&
      effectiveToAccount &&
      effectiveToAccount.id !== effectiveFromAccount?.id
    ) {
      const info = accountBalanceById.get(effectiveToAccount.id);
      if (info) {
        const creditConverted = convertAmount(
          finalTransferCreditAmount,
          effectiveToAccount.currency,
          info.currency,
          fxRates
        );
        const signed = info.isCreditCard ? -creditConverted : creditConverted;
        items.push({
          option: effectiveToAccount,
          before: info.balance,
          after: Math.round((info.balance + signed) * 100) / 100,
          currency: info.currency,
          roleLabel: info.isCreditCard ? 'Card Balance' : 'To',
        });
      }
    }

    return items;
  }, [
    parsed.amount,
    parsedTransferFee,
    parsedExpenseFee,
    computedCashback,
    effectiveCashbackAccount,
    effectiveType,
    effectiveCurrency,
    effectiveFromAccount,
    effectiveToAccount,
    allAccountOptions,
    finalTransferCreditAmount,
    accountBalanceById,
    fxRates,
  ]);

  const groupedCategories = useMemo(() => {
    const q = categorySearch.trim().toLowerCase();
    const list = (
      effectiveType === 'income'
        ? [...incomeCategories, ...expenseCategories]
        : [...expenseCategories, ...incomeCategories]
    ).filter((c) => !q || c.name.toLowerCase().includes(q));

    const groupNameById = new Map(categoryGroups.map((g) => [g.id, g.name]));
    const sections = new Map<string, BudgetCategory[]>();

    for (const cat of list) {
      const groupLabel =
        (cat.groupId && groupNameById.get(cat.groupId)) ||
        (cat.categoryType === 'income' ? 'Income' : 'Categories');
      const existing = sections.get(groupLabel);
      if (existing) {
        existing.push(cat);
      } else {
        sections.set(groupLabel, [cat]);
      }
    }

    return Array.from(sections.entries()).map(([label, items]) => ({label, items}));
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
    const shared = filtered.filter((a) => !a.isCreditCard && a.scope === 'together');
    const personal = filtered.filter((a) => !a.isCreditCard && a.scope !== 'together');
    const cards = filtered.filter((a) => a.isCreditCard);
    return {shared, personal, cards};
  }, [allAccountOptions, accountSearch, activePopover, effectiveFromAccount]);

  const currencyMeta = CURRENCIES.find((c) => c.code === effectiveCurrency);
  const toCurrencyMeta = effectiveToAccount
    ? CURRENCIES.find((c) => c.code === effectiveToAccount.currency)
    : undefined;

  const togglePopover = (target: Exclude<ActivePopover, null>) => {
    triggerHaptic('selection');
    setActivePopover((prev) => (prev === target ? null : target));
  };

  // Inserts a math token or shorthand onto the leading amount token or cursor
  const appendMathToken = (token: string) => {
    triggerHaptic('selection');
    const el = inputRef.current;
    const trimmedStart = rawInput.length - rawInput.trimStart().length;
    if (el && typeof el.selectionStart === 'number' && typeof el.selectionEnd === 'number') {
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
    const base = rawInput.slice(trimmedStart);
    const next = base ? `${rawInput}${token}` : token;
    setRawInput(next);
    inputRef.current?.focus();
  };

  // Resolves an active arithmetic expression in-place inside rawInput when user taps `=`
  const simplifyMathInInput = (refocusInput = true) => {
    if (!parsed.amountExpression) return;
    triggerHaptic('selection');
    const evaluated = evaluateAmountExpression(parsed.amountExpression);
    if (evaluated === null) return;
    const formattedNum = Number.isInteger(evaluated) ? String(evaluated) : evaluated.toFixed(2);
    const next = rawInput.replace(parsed.amountExpression, formattedNum);
    setRawInput(next);
    if (refocusInput) {
      inputRef.current?.focus();
    }
  };

  // Appends a digit or operator from the built-in mobile calculator keypad without summoning the OS keyboard
  const appendKeypadToken = (token: string) => {
    setRawInput((prev) => {
      const trimmed = prev.trimStart();
      if (!trimmed) {
        if (token === '.') return '0.';
        if (token === '00') return '0';
        return token;
      }
      // Keep math attached to the leading amount token if user already typed trailing words
      const firstSpace = prev.indexOf(' ');
      if (firstSpace > 0) {
        const head = prev.slice(0, firstSpace);
        const tail = prev.slice(firstSpace);
        return `${head}${token}${tail}`;
      }
      return `${prev}${token}`;
    });
  };

  const backspaceKeypadToken = () => {
    setRawInput((prev) => {
      if (!prev) return '';
      const firstSpace = prev.indexOf(' ');
      if (firstSpace > 0) {
        const head = prev.slice(0, firstSpace);
        const tail = prev.slice(firstSpace);
        const nextHead = head.slice(0, -1);
        return nextHead ? `${nextHead}${tail}` : tail.trimStart();
      }
      return prev.slice(0, -1);
    });
  };

  const handleSwapTransferAccounts = () => {
    if (!effectiveFromAccount || !effectiveToAccount) return;
    triggerHaptic('selection');
    const nextFrom = effectiveToAccount.id;
    const nextTo = effectiveFromAccount.id;
    setAccountIdOverride(nextFrom);
    setToAccountIdOverride(nextTo);
  };

  const handleSubmit = async (e: React.FormEvent) => {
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

    setSaving(true);
    setError('');
    try {
      const resolvedIncomeCategoryName =
        incomeLabelOverride ?? effectiveCategory?.name ?? 'Salary & Income';
      const resolvedCategoryName =
        effectiveType === 'transfer'
          ? 'Transfer'
          : effectiveType === 'income'
            ? resolvedIncomeCategoryName
            : effectiveCategory?.name ?? parsed.inferredCategoryLabel;
      const isGenericFallbackMerchant =
        !parsed.merchant ||
        parsed.merchant === 'Quick Expense' ||
        (effectiveType === 'income' &&
          parsed.merchant === 'Salary' &&
          resolvedIncomeCategoryName !== 'Salary');
      const resolvedMerchant =
        effectiveType === 'transfer' && effectiveFromAccount && effectiveToAccount
          ? effectiveToAccount.isCreditCard
            ? `Card Payment · ${effectiveFromAccount.name} → ${effectiveToAccount.name}`
            : `Transfer ${effectiveFromAccount.name} → ${effectiveToAccount.name}`
          : isGenericFallbackMerchant
            ? resolvedCategoryName
            : parsed.merchant;

      const createdTx = await saveTransaction({
        type: effectiveType,
        amount: parsed.amount,
        currency: effectiveCurrency,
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
        computedCashback > 0
          ? ` (+${formatCurrency(computedCashback, effectiveCurrency)} cashback)`
          : '';
      showToast(
        effectiveType === 'transfer' && effectiveFromAccount && effectiveToAccount
          ? effectiveToAccount.isCreditCard
            ? `Paid ${formatCurrency(parsed.amount, effectiveCurrency)} to ${effectiveToAccount.name}`
            : `Transferred ${formatCurrency(parsed.amount, effectiveCurrency)} · ${effectiveFromAccount.name} → ${effectiveToAccount.name}`
          : `Logged ${formatCurrency(parsed.amount, effectiveCurrency)} · ${parsed.merchant}${cbSuffix}`,
        createdTx
          ? {
              tone: 'success',
              actionLabel: 'Undo',
              onAction: async () => {
                await deleteTransaction(createdTx);
                showToast(`Undid ${createdTx.merchant}`);
              },
            }
          : {tone: 'success'}
      );

      if (keepOpenAfterSave) {
        setRawInput('');
        setNoteInput('');
        setExtraTagsRaw('');
        setTransferFeeRaw('');
        setExpenseFeeRaw('');
        setCashbackRaw('');
        setCashbackAccountId('');
        setShowCashbackRow(false);
        setShowFeeRow(false);
        setReceivedAmountOverride('');
        setCategoryIdOverride(null);
        setIncomeLabelOverride(null);
        setTimeInput(getCurrentTimeHHMM());
        setError('');
        window.setTimeout(() => inputRef.current?.focus(), 20);
      } else {
        setJustSaved(true);
        setTimeout(() => {
          onClose();
        }, 200);
      }
    } catch {
      setError('Could not save entry. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (!rendered) return null;

  const hasContent = rawInput.trim().length > 0;
  const effectiveCatMeta = effectiveCategory
    ? CATEGORY_COLOR_META[effectiveCategory.color] ?? CATEGORY_COLOR_META.sage
    : CATEGORY_COLOR_META.sage;

  const placeholderText =
    effectiveType === 'income'
      ? '+58k payroll bpi · +12k freelance'
      : effectiveType === 'transfer'
        ? '3k transfer bpi to gotyme'
        : '245 coffee gotyme · 145+85 lunch';

  const submitLabel = !parsed.valid
    ? 'Enter Amount'
    : justSaved
      ? 'Saved'
      : saving
        ? 'Saving…'
        : effectiveType === 'income'
          ? 'Save Income'
          : effectiveType === 'transfer'
            ? 'Record Transfer'
            : 'Save Expense';

  const showCategoryGridAsIncome = effectiveType === 'income';
  const showCustomIncomeCategories = showCategoryGridAsIncome && incomeCategories.length > 0;

  return (
    <motion.div
      style={backdropStyle}
      className={`fixed inset-0 z-50 flex items-end justify-center sm:items-stretch sm:justify-end bg-[#15102A]/24 dark:bg-black/48 backdrop-blur-[3px] sm:backdrop-blur-none p-0 ${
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
        style={panelStyle}
        className="w-full max-h-[92dvh] sm:max-h-none sm:h-full sm:w-full sm:max-w-[468px] flex flex-col rounded-t-[28px] sm:rounded-t-none sm:rounded-l-[28px] sm:rounded-r-none bg-white dark:bg-[#14121F] border-t sm:border-t-0 sm:border-l border-[#15102A]/[0.08] dark:border-white/[0.08] glass-sheet overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Full top header drag-to-dismiss zone (1:1 finger tracking across entire header on mobile) */}
        <div
          {...dragHandlers}
          className={`shrink-0 select-none touch-none sm:touch-auto px-4 sm:px-5 pt-2 sm:pt-4 pb-2.5 sm:pb-3 border-b border-[#111820]/[0.06] dark:border-white/[0.06] space-y-2.5 bg-white/95 dark:bg-[#14121F]/95 ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab sm:cursor-default'
          }`}
        >
          <div className="sm:hidden pb-0.5 flex justify-center">
            <div
              className={`h-1.5 w-10 origin-center rounded-full transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                isDragging
                  ? 'scale-x-[1.2] bg-primary dark:bg-[#6D56B8]'
                  : 'scale-x-100 bg-[#D5D1E4] dark:bg-[#383350]'
              }`}
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <StakdMark className="h-7 w-7 shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9] truncate">
                    New Entry
                  </h2>
                  <kbd className="desktop-kbd-only items-center justify-center rounded-md border border-[#E2E0EC] dark:border-[#262338] bg-[#F7F7FA] dark:bg-[#0F0D18] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                    N
                  </kbd>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {togetherSpace && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    setScope((s) => (s === 'mine' ? 'together' : 'mine'));
                  }}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition ${
                    scope === 'together'
                      ? 'border-brand-ink/40 bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
                      : 'border-[#E2E0EC] dark:border-[#262338] text-[#4E5D6C] dark:text-[#9AA8B6]'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  <span className="max-w-[92px] truncate">
                    {scope === 'together' ? togetherSpace.name : 'Private'}
                  </span>
                </button>
              )}

              {onOpenManualForm && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenManualForm();
                  }}
                  className="hidden sm:inline-flex min-h-[34px] items-center rounded-xl px-2.5 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] active:scale-[0.97] transition whitespace-nowrap"
                >
                  Full form
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label="Close transaction drawer"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[#4E5D6C] hover:bg-[#F1F0F6] dark:text-[#9AA8B6] dark:hover:bg-[#1C192B] active:scale-[0.95] transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Connected Type Switcher: always visible from frame 1 */}
          <div
            role="tablist"
            aria-label="Transaction type"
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
                    setIncomeLabelOverride(null);
                  }}
                  className={`min-h-[36px] rounded-xl text-xs font-semibold transition-all duration-150 ${
                    active
                      ? 'bg-white dark:bg-[#262338] shadow-xs text-[#111820] dark:text-[#F1F5F9]'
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
          {/* Scrollable Composer Body (pull down from top to dismiss on mobile) */}
          <div
            ref={scrollBodyRef}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 py-3 sm:py-4 space-y-3 sm:space-y-4"
          >
            {/* 1. Smart Entry Line + Currency + Inline Math */}
            <div className="rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] p-3.5 focus-within:border-brand-ink focus-within:ring-2 focus-within:ring-brand-ink/20 transition space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                {parsed.valid ? (
                  <div className="flex items-baseline gap-2 min-w-0">
                    <span
                      className={`text-lg font-semibold tabular-nums tracking-[-0.02em] shrink-0 ${
                        effectiveType === 'income'
                          ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                          : effectiveType === 'transfer'
                            ? 'text-[#2563A8] dark:text-[#75B4F8]'
                            : 'text-[#C84050] dark:text-[#F87D8A]'
                      }`}
                    >
                      {effectiveType === 'expense' ? '−' : effectiveType === 'income' ? '+' : ''}
                      {formatCurrency(parsed.amount, effectiveCurrency)}
                    </span>
                    <span className="inline-flex items-center gap-1 truncate text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                      {effectiveType === 'transfer' && effectiveFromAccount && effectiveToAccount ? (
                        <>
                          <span className="truncate">{effectiveFromAccount.name}</span>
                          <ArrowRight className="h-3 w-3 shrink-0 opacity-70" />
                          <span className="truncate">{effectiveToAccount.name}</span>
                        </>
                      ) : (
                        parsed.merchant
                      )}
                    </span>
                  </div>
                ) : (
                  <span className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F]">
                    {hasContent ? 'Add an amount & item…' : 'Type amount, math, or note'}
                  </span>
                )}

                <button
                  ref={currencyBtnRef}
                  type="button"
                  onClick={() => togglePopover('currency')}
                  aria-expanded={activePopover === 'currency'}
                  className={`inline-flex min-h-[28px] shrink-0 items-center gap-1 rounded-full border px-2.5 text-[11px] tabular-nums font-semibold transition ${
                    activePopover === 'currency'
                      ? 'border-brand-ink bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
                      : parsed.currencyAmbiguous && !currencyOverride
                        ? 'border-[#B87318]/50 bg-[#FDF4E5] dark:bg-[#2F2312] text-[#B87318] dark:text-[#F0B95B]'
                        : 'border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] text-[#4E5D6C] dark:text-[#9AA8B6]'
                  }`}
                >
                  {effectiveCurrency}
                  <ChevronDown
                    className={`h-3 w-3 transition-transform duration-150 ${
                      activePopover === 'currency' ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>

              <input
                ref={inputRef}
                type="text"
                inputMode={mobileInputMode === 'calc' ? 'none' : 'text'}
                value={rawInput}
                onChange={(e) => setRawInput(e.target.value)}
                onFocus={() => {
                  // Clicking/tapping input on mobile while in calc mode doesn't force keyboard;
                  // user taps "Aa" or double-taps to type text cleanly.
                }}
                onClick={() => {
                  if (typeof window !== 'undefined' && window.innerWidth < 640 && mobileInputMode === 'calc') {
                    setMobileInputMode('text');
                    window.requestAnimationFrame(() => inputRef.current?.focus());
                  }
                }}
                placeholder={placeholderText}
                aria-label="Transaction smart line"
                autoComplete="off"
                className="focus-ring-none w-full bg-transparent text-base sm:text-[17px] font-medium text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#94A3B3] dark:placeholder:text-[#526273] focus:outline-none"
              />

              {merchantSuggestions.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                  <span className="shrink-0 text-[10px] font-medium text-[#738291] dark:text-[#6E7E8F]">
                    Recent:
                  </span>
                  {merchantSuggestions.map((s) => (
                    <button
                      key={s.merchant.toLowerCase()}
                      type="button"
                      onClick={() => applyMerchantSuggestion(s)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#D4D2F0] dark:border-[#34315A] bg-[#F4F3FC] dark:bg-[#1E1B33] px-2.5 py-1 text-[11px] font-medium text-[#111820] dark:text-[#F1F5F9] hover:border-brand-ink transition"
                    >
                      <span>{s.merchant}</span>
                      {s.categoryName && (
                        <span className="text-[10px] text-[#738291] dark:text-[#8A99A8]">
                          · {s.categoryName}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}

              {/* Inline Math Badge + FX conversion note + Hours-of-Work */}
              {(parsed.amountExpression ||
                (parsed.valid && effectiveCurrency !== currency) ||
                Boolean(hoursOfWorkLabel)) && (
                <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
                  {parsed.amountExpression && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#E6E6FA]/75 dark:bg-[#21203B] px-2 py-0.5 font-medium text-brand-ink">
                      {parsed.amountExpression} = {formatCurrency(parsed.amount, effectiveCurrency)}
                    </span>
                  )}
                  {parsed.valid && effectiveCurrency !== currency && (
                    <span className="text-[#738291] dark:text-[#6E7E8F]">
                      ≈{' '}
                      {formatCurrency(
                        convertAmount(parsed.amount, effectiveCurrency, currency, fxRates),
                        currency
                      )}
                    </span>
                  )}
                  {hoursOfWorkLabel && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#FAF2E5] dark:bg-[#332615] px-2 py-0.5 font-medium text-[#B87318] dark:text-[#F0B95B]">
                      <Clock className="h-3 w-3 shrink-0" />
                      <span>≈ {hoursOfWorkLabel}</span>
                    </span>
                  )}
                </div>
              )}

              {/* Desktop Quick Math Strip (mobile uses the thumb-zone calculator keypad at bottom) */}
              <div className="hidden sm:flex items-center justify-between gap-1.5 pt-1 border-t border-[#15102A]/[0.06] dark:border-white/[0.06]">
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                  {MATH_BUTTONS.map((btn) => (
                    <button
                      key={btn.token}
                      type="button"
                      aria-label={btn.ariaLabel}
                      onClick={() => appendMathToken(btn.token)}
                      className="min-h-[30px] min-w-[32px] rounded-lg border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] px-2 text-xs font-semibold tabular-nums text-[#34364A] dark:text-[#DDDCEB] hover:border-brand-ink/50 active:scale-[0.95] transition"
                    >
                      {btn.label}
                    </button>
                  ))}
                  {parsed.amountExpression && (
                    <button
                      type="button"
                      aria-label="Compute expression"
                      onClick={() => simplifyMathInInput(true)}
                      className="min-h-[30px] min-w-[34px] rounded-lg bg-[#E6E6FA] dark:bg-[#21203B] px-2.5 text-xs font-bold text-brand-ink hover:opacity-90 active:scale-[0.95] transition"
                    >
                      =
                    </button>
                  )}
                </div>
                {hasContent && (
                  <button
                    type="button"
                    onClick={() => {
                      setRawInput('');
                      inputRef.current?.focus();
                    }}
                    className="shrink-0 text-[11px] font-medium text-[#738291] hover:text-[#111820] dark:hover:text-[#F1F5F9] px-1.5 py-1"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {/* 1B. One-Tap Multi-Leg Routines (Expenses) */}
            {!hasContent && effectiveType === 'expense' && (savedRoutines.length > 0 || onOpenManageRoutines) && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#6E7E8F]">
                    <Layers className="h-3 w-3 text-brand-ink" />
                    <span>Routines</span>
                  </p>
                  {onOpenManageRoutines && (
                    <button
                      type="button"
                      onClick={onOpenManageRoutines}
                      className="text-[11px] font-medium text-brand-ink hover:underline"
                    >
                      Manage
                    </button>
                  )}
                </div>
                {savedRoutines.length > 0 ? (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 -mx-1 px-1">
                    {savedRoutines.map((routine) => {
                      const total = getRoutineTotal(routine);
                      const isRunning = runningRoutineId === routine.id;
                      return (
                        <button
                          key={routine.id}
                          type="button"
                          disabled={runningRoutineId !== null}
                          onClick={() => void handleRunRoutine(routine)}
                          className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-xl border border-brand-ink/25 bg-[#E6E6FA]/65 dark:bg-[#21203B]/75 px-2.5 py-1 text-xs hover:bg-[#DCDCF7] dark:hover:bg-[#2B2A4D] active:scale-[0.98] disabled:opacity-60 transition whitespace-nowrap"
                        >
                          <Play className="h-3 w-3 text-brand-ink shrink-0" weight="fill" />
                          <span className="font-semibold text-[#111820] dark:text-[#F1F5F9]">
                            {isRunning ? 'Logging…' : routine.name}
                          </span>
                          <span className="text-[11px] tabular-nums text-[#4E5D6C] dark:text-[#9AA8B6]">
                            · {routine.legs.length} legs · {formatCurrency(total, currency)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  onOpenManageRoutines && (
                    <button
                      type="button"
                      onClick={onOpenManageRoutines}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-dashed border-[#C7C2DE] dark:border-[#342F4E] bg-[#F8F7FC] dark:bg-[#0F0D18] px-3 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:border-brand-ink/50 hover:text-brand-ink transition"
                    >
                      <Plus className="h-3.5 w-3.5 text-brand-ink" />
                      <span>Set up 1-tap multi-leg routines (e.g. Commute)</span>
                    </button>
                  )
                )}
              </div>
            )}

            {/* 2. Frequent / Recent Entries (single compact horizontal strip so Category stays visible) */}
            {!hasContent && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#6E7E8F]">
                  {transactions.some((t) => t.type === effectiveType)
                    ? 'Frequent & Recent'
                    : 'Quick Starters'}
                </p>
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 -mx-1 px-1">
                  {frequentChips.map((chip) => (
                    <button
                      key={chip.text}
                      type="button"
                      onClick={() => {
                        triggerHaptic('selection');
                        setRawInput(chip.text);
                        inputRef.current?.focus();
                      }}
                      className="inline-flex min-h-[34px] max-w-[200px] sm:max-w-[240px] shrink-0 items-center gap-1.5 rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-2.5 py-1 text-xs hover:border-brand-ink/50 hover:bg-[#E6E6FA]/60 dark:hover:bg-[#21203B]/60 active:scale-[0.98] transition text-left whitespace-nowrap"
                    >
                      <span className="inline-flex items-center gap-1 tabular-nums font-medium truncate text-[#111820] dark:text-[#F1F5F9]">
                        <span className="truncate">{chip.label}</span>
                        {chip.toLabel && (
                          <>
                            <ArrowRight className="h-3 w-3 shrink-0 text-[#738291] dark:text-[#8A99A8]" />
                            <span className="truncate">{chip.toLabel}</span>
                          </>
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 3A. Transfer Flow: From <-> To, Cross-FX, Optional Fee & "Not an expense" Card */}
            {effectiveType === 'transfer' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                  <button
                    ref={accountBtnRef}
                    type="button"
                    onClick={() => togglePopover('account')}
                    aria-expanded={activePopover === 'account'}
                    className={`flex items-center gap-2 min-w-0 text-left rounded-2xl border px-3 py-2.5 transition ${
                      activePopover === 'account'
                        ? 'border-brand-ink bg-[#E6E6FA]/65 dark:bg-[#21203B]/60 ring-2 ring-brand-ink/20'
                        : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] hover:border-[#C5C0DA] dark:hover:border-[#3A3554]'
                    }`}
                  >
                    {effectiveFromAccount && (
                      <AccountLogo
                        name={effectiveFromAccount.name}
                        institution={effectiveFromAccount.institution}
                        preset={effectiveFromAccount.preset}
                        accountType={effectiveFromAccount.accountType}
                        isCreditCard={effectiveFromAccount.isCreditCard}
                        color={effectiveFromAccount.color}
                        size="xs"
                      />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block text-[10px] font-medium leading-tight text-[#738291] dark:text-[#6E7E8F]">
                        From
                      </span>
                      <span className="mt-0.5 block truncate text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                        {effectiveFromAccount ? effectiveFromAccount.name : 'Select'}
                      </span>
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#738291]" />
                  </button>

                  <button
                    type="button"
                    onClick={handleSwapTransferAccounts}
                    aria-label="Swap source and destination accounts"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] text-[#4E5D6C] dark:text-[#9AA8B6] hover:border-brand-ink/50 hover:text-brand-ink active:scale-[0.95] transition"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                  </button>

                  <button
                    ref={toAccountBtnRef}
                    type="button"
                    onClick={() => togglePopover('toAccount')}
                    aria-expanded={activePopover === 'toAccount'}
                    className={`flex items-center gap-2 min-w-0 text-left rounded-2xl border px-3 py-2.5 transition ${
                      activePopover === 'toAccount'
                        ? 'border-brand-ink bg-[#E6E6FA]/65 dark:bg-[#21203B]/60 ring-2 ring-brand-ink/20'
                        : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] hover:border-[#C5C0DA] dark:hover:border-[#3A3554]'
                    }`}
                  >
                    {effectiveToAccount && (
                      <AccountLogo
                        name={effectiveToAccount.name}
                        institution={effectiveToAccount.institution}
                        preset={effectiveToAccount.preset}
                        accountType={effectiveToAccount.accountType}
                        isCreditCard={effectiveToAccount.isCreditCard}
                        color={effectiveToAccount.color}
                        size="xs"
                      />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block text-[10px] font-medium leading-tight text-[#738291] dark:text-[#6E7E8F]">
                        To
                      </span>
                      <span className="mt-0.5 block truncate text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                        {effectiveToAccount ? effectiveToAccount.name : 'Select'}
                      </span>
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#738291]" />
                  </button>
                </div>

                {isCrossCurrencyTransfer && effectiveToAccount && (
                  <div className="rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-3.5 py-2.5 focus-within:border-brand-ink focus-within:ring-2 focus-within:ring-brand-ink/20 transition">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                        Received in {effectiveToAccount.currency}
                      </span>
                      <span className="tabular-nums text-[11px] text-[#738291] dark:text-[#6E7E8F]">
                        Auto FX:{' '}
                        {formatCurrency(computedConvertedToAmount, effectiveToAccount.currency)}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <span className="tabular-nums text-sm text-[#738291] dark:text-[#6E7E8F]">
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

                {/* Optional PH Transfer Fee */}
                <div className="rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-3.5 py-2.5 focus-within:border-brand-ink focus-within:ring-2 focus-within:ring-brand-ink/20 transition">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="qe-transfer-fee"
                      className="text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]"
                    >
                      Transfer fee (optional)
                    </label>
                    <div className="flex items-center gap-1">
                      {(['0', '15', '25'] as const).map((presetFee) => {
                        const active =
                          (presetFee === '0' && !transferFeeRaw) || transferFeeRaw === presetFee;
                        return (
                          <button
                            key={presetFee}
                            type="button"
                            onClick={() => {
                              triggerHaptic('selection');
                              setTransferFeeRaw(presetFee === '0' ? '' : presetFee);
                            }}
                            className={`min-h-[24px] rounded-lg px-2 text-[11px] tabular-nums font-medium transition ${
                              active
                                ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
                                : 'bg-white dark:bg-[#14121F] text-[#738291] dark:text-[#8E9EAE] border border-[#E2E0EC] dark:border-[#262338]'
                            }`}
                          >
                            {currencyMeta?.symbol ?? effectiveCurrency}
                            {presetFee}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <span className="tabular-nums text-sm text-[#738291] dark:text-[#6E7E8F]">
                      {currencyMeta?.symbol ?? effectiveCurrency}
                    </span>
                    <input
                      id="qe-transfer-fee"
                      type="text"
                      inputMode="decimal"
                      value={transferFeeRaw}
                      onChange={(e) => setTransferFeeRaw(e.target.value)}
                      placeholder="0.00 (InstaPay / PESONet / ATM fee)"
                      className="focus-ring-none w-full bg-transparent text-sm font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#94A3B3] dark:placeholder:text-[#526273] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Not an Expense Reassurance & Impact Card */}
                <div className="rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[#0F0D18] p-3.5 space-y-2">
                  <div className="flex items-start gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#EAF5F0] dark:bg-[#132C23] text-[#1F7A5A] dark:text-[#4ADEA8]">
                      <ShieldCheck className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                        Not an expense
                      </p>
                      <p className="text-[11px] text-[#738291] dark:text-[#8E9EAE]">
                        Excluded from monthly spending and budget reports.
                      </p>
                    </div>
                  </div>

                  {parsed.amount > 0 && (
                    <div className="pt-2 border-t border-[#15102A]/[0.06] dark:border-white/[0.06] space-y-1 text-xs tabular-nums">
                      <div className="flex items-center justify-between text-[#4E5D6C] dark:text-[#9AA8B6]">
                        <span>Amount sent</span>
                        <span>{formatCurrency(parsed.amount, effectiveCurrency)}</span>
                      </div>
                      {parsedTransferFee > 0 && (
                        <div className="flex items-center justify-between text-[#4E5D6C] dark:text-[#9AA8B6]">
                          <span>Transfer fee</span>
                          <span>{formatCurrency(parsedTransferFee, effectiveCurrency)}</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between font-semibold text-[#111820] dark:text-[#F1F5F9]">
                        <span className="truncate pr-2">
                          Total deducted{effectiveFromAccount ? ` (${effectiveFromAccount.name})` : ''}
                        </span>
                        <span>
                          {formatCurrency(parsed.amount + parsedTransferFee, effectiveCurrency)}
                        </span>
                      </div>
                      {effectiveToAccount && (
                        <div className="flex items-center justify-between text-[#1F7A5A] dark:text-[#4ADEA8]">
                          <span className="truncate pr-2">
                            Added to {effectiveToAccount.name}
                          </span>
                          <span>
                            +{formatCurrency(finalTransferCreditAmount, effectiveToAccount.currency)}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* 3B. Compact Category Dropdown Selector (eliminates tall tile wall scrolling) */
              (() => {
                const activeIncomePreset =
                  showCategoryGridAsIncome && !showCustomIncomeCategories
                    ? INCOME_PRESET_TILES.find(
                        (t) =>
                          t.label.toLowerCase() ===
                          (incomeLabelOverride ?? effectiveCategory?.name ?? 'Salary').toLowerCase()
                      ) ?? INCOME_PRESET_TILES[0]
                    : null;
                const displayIcon = activeIncomePreset
                  ? activeIncomePreset.icon
                  : effectiveCategory?.icon ?? 'layers';
                const displayColor = activeIncomePreset
                  ? activeIncomePreset.color
                  : effectiveCategory?.color ?? 'sage';
                const displayLabel = activeIncomePreset
                  ? incomeLabelOverride ?? activeIncomePreset.label
                  : effectiveCategory?.name ?? 'Select category';
                const displayMeta = CATEGORY_COLOR_META[displayColor] ?? CATEGORY_COLOR_META.sage;

                return (
                  <button
                    ref={categoryBtnRef}
                    type="button"
                    onClick={() => togglePopover('category')}
                    aria-expanded={activePopover === 'category'}
                    className={`w-full flex items-center justify-between gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition ${
                      activePopover === 'category'
                        ? 'border-brand-ink bg-[#E6E6FA]/65 dark:bg-[#21203B]/60 ring-2 ring-brand-ink/20'
                        : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] hover:border-[#C5C0DA] dark:hover:border-[#3A3554]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${displayMeta.bg} ${displayMeta.text}`}
                      >
                        <CategoryIcon icon={displayIcon} className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[10px] font-semibold uppercase tracking-wider leading-tight text-[#738291] dark:text-[#6E7E8F]">
                          {showCategoryGridAsIncome ? 'Income Source' : 'Category'}
                        </span>
                        <span className="mt-0.5 block truncate text-xs sm:text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                          {displayLabel}
                        </span>
                      </span>
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#738291] transition-transform duration-150 ${
                        activePopover === 'category' ? 'rotate-180 text-brand-ink' : ''
                      }`}
                    />
                  </button>
                );
              })()
            )}

            {/* 4. Live Before -> After Balance Preview */}
            {accountPreviews.length > 0 && (
              <div className="rounded-2xl border border-[#15102A]/[0.06] dark:border-white/[0.07] bg-[#F8F7FC]/80 dark:bg-[#0F0D18]/80 px-3.5 py-2.5 space-y-1.5">
                {accountPreviews.map((item) => (
                  <div
                    key={`${item.roleLabel}_${item.option.id}`}
                    className="flex items-center justify-between gap-2 text-xs tabular-nums"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <AccountLogo
                        name={item.option.name}
                        institution={item.option.institution}
                        preset={item.option.preset}
                        accountType={item.option.accountType}
                        isCreditCard={item.option.isCreditCard}
                        color={item.option.color}
                        size="xs"
                      />
                      <span className="truncate font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                        {item.option.name}
                      </span>
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0 font-medium text-[#111820] dark:text-[#F1F5F9]">
                      <span className="text-[#738291] dark:text-[#6E7E8F]">
                        {formatCurrency(item.before, item.currency, {masked: privacyMode})}
                      </span>
                      <ArrowRight className="h-3 w-3 text-[#738291]" />
                      <span>
                        {formatCurrency(item.after, item.currency, {masked: privacyMode})}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* 5. Metadata Pills (Today/Yesterday, Date, Time, Cashback, #Tags, Note, Fee) */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(() => {
                const todayIso = getTodayISO();
                const yesterdayIso = shiftIsoDate(todayIso, -1);
                return (
                  <div className="inline-flex items-center rounded-xl surface-recessed p-0.5">
                    {[
                      {iso: todayIso, label: 'Today'},
                      {iso: yesterdayIso, label: 'Yest'},
                    ].map((opt) => {
                      const active = effectiveDate === opt.iso;
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => {
                            triggerHaptic('selection');
                            setDateOverride(opt.iso);
                          }}
                          className={`min-h-[34px] rounded-lg px-2.5 text-[11px] font-semibold transition ${
                            active
                              ? 'bg-white dark:bg-[#262338] text-brand-ink shadow-xs'
                              : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                );
              })()}

              <DatePicker
                variant="card"
                value={effectiveDate}
                onChange={(nextIso) => setDateOverride(nextIso)}
                onOpenChange={(isOpen) => {
                  if (isOpen) setActivePopover(null);
                }}
              />

              <TimePicker
                variant="pill"
                value={timeInput}
                onChange={setTimeInput}
                onOpenChange={(isOpen) => {
                  if (isOpen) setActivePopover(null);
                }}
              />

              {effectiveType === 'expense' && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    setShowCashbackRow((v) => !v);
                  }}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium tabular-nums transition ${
                    showCashbackRow || computedCashback > 0
                      ? 'border-[#1F7A5A]/45 bg-[#EAF5F0] dark:bg-[#132C23] text-[#1F7A5A] dark:text-[#4ADEA8]'
                      : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] text-[#4E5D6C] dark:text-[#9AA8B6]'
                  }`}
                >
                  <Gift className="h-3.5 w-3.5" />
                  <span>
                    {computedCashback > 0
                      ? `+${formatCurrency(computedCashback, effectiveCurrency)} CB`
                      : 'Cashback'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setShowTagsRow((v) => !v);
                }}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition ${
                  showTagsRow || effectiveTags.length > 0
                    ? 'border-brand-ink/60 bg-[#E6E6FA]/60 dark:bg-[#21203B]/60 text-brand-ink'
                    : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] text-[#4E5D6C] dark:text-[#9AA8B6]'
                }`}
              >
                <Hash className="h-3.5 w-3.5" />
                <span>{effectiveTags.length > 0 ? `${effectiveTags.length} tag${effectiveTags.length > 1 ? 's' : ''}` : 'Tags'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setShowNoteRow((v) => !v);
                }}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition ${
                  showNoteRow || noteInput.trim().length > 0
                    ? 'border-brand-ink/60 bg-[#E6E6FA]/60 dark:bg-[#21203B]/60 text-brand-ink'
                    : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] text-[#4E5D6C] dark:text-[#9AA8B6]'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Note</span>
              </button>

              {effectiveType === 'expense' && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    setShowFeeRow((v) => !v);
                  }}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium tabular-nums transition ${
                    showFeeRow || parsedExpenseFee > 0
                      ? 'border-brand-ink/60 bg-[#E6E6FA]/60 dark:bg-[#21203B]/60 text-brand-ink'
                      : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] text-[#4E5D6C] dark:text-[#9AA8B6]'
                  }`}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>
                    {parsedExpenseFee > 0
                      ? `Fee ${formatCurrency(parsedExpenseFee, effectiveCurrency)}`
                      : 'Fee'}
                  </span>
                </button>
              )}

              {effectiveType === 'expense' && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    setShowHoursSetup((v) => !v);
                  }}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition ${
                    showHoursSetup || profile?.showHoursOfWork
                      ? 'border-brand-ink/60 bg-[#E6E6FA]/60 dark:bg-[#21203B]/60 text-brand-ink'
                      : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] text-[#4E5D6C] dark:text-[#9AA8B6]'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" />
                  <span>Work hrs</span>
                </button>
              )}
            </div>

            {!showTagsRow && recentTags.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                <span className="shrink-0 text-[10px] font-medium text-[#738291] dark:text-[#6E7E8F]">
                  Tags:
                </span>
                {recentTags.slice(0, 5).map((tag) => {
                  const isActive = effectiveTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTagChip(tag)}
                      className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                          isActive
                            ? 'border-[#5F5296] bg-[#5F5296] text-white dark:border-[#8E7CC8] dark:bg-[#8E7CC8] dark:text-[#0F0D18]'
                            : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] text-[#4E5D6C] dark:text-[#9AA8B6] hover:border-[#7A73C4]'
                      }`}
                    >
                      #{tag}
                    </button>
                  );
                })}
              </div>
            )}

            {effectiveType === 'expense' && showCashbackRow && (
              <div className="rounded-2xl border border-[#1F7A5A]/30 bg-[#EAF5F0]/55 dark:bg-[#132C23]/45 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1F7A5A] dark:text-[#4ADEA8]">
                    <Gift className="h-3.5 w-3.5" />
                    Cashback Rebate (e.g. MariBank QR)
                  </span>
                  <div className="inline-flex rounded-lg bg-white/80 dark:bg-[#14121F] p-0.5 border border-[#1F7A5A]/20">
                    {(['percent', 'fixed'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          triggerHaptic('selection');
                          setCashbackMode(m);
                          setCashbackRaw('');
                        }}
                        className={`min-h-[24px] rounded-md px-2 text-[11px] font-semibold transition ${
                          cashbackMode === m
                            ? 'bg-[#1F7A5A] text-white'
                            : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                        }`}
                      >
                        {m === 'percent' ? '%' : currencyMeta?.symbol ?? effectiveCurrency}
                      </button>
                    ))}
                  </div>
                </div>

                {cashbackMode === 'percent' && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['0.5', '1', '2', '3', '5'] as const).map((pct) => {
                      const active = cashbackRaw === pct;
                      return (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => {
                            triggerHaptic('selection');
                            setCashbackRaw((prev) => (prev === pct ? '' : pct));
                          }}
                          className={`min-h-[28px] rounded-lg px-2.5 text-[11px] font-semibold tabular-nums transition ${
                            active
                              ? 'bg-[#1F7A5A] text-white'
                              : 'bg-white dark:bg-[#14121F] border border-[#1F7A5A]/20 text-[#1F7A5A] dark:text-[#4ADEA8]'
                          }`}
                        >
                          {pct}%
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="flex items-center gap-1.5 rounded-xl border border-[#1F7A5A]/25 bg-white dark:bg-[#14121F] px-3 min-h-[36px]">
                    {cashbackMode === 'percent' ? (
                      <Percent className="h-3.5 w-3.5 text-[#1F7A5A] dark:text-[#4ADEA8] shrink-0" />
                    ) : (
                      <span className="text-xs font-semibold text-[#1F7A5A] dark:text-[#4ADEA8]">
                        {currencyMeta?.symbol ?? effectiveCurrency}
                      </span>
                    )}
                    <input
                      type="text"
                      inputMode="decimal"
                      value={cashbackRaw}
                      onChange={(e) => setCashbackRaw(e.target.value)}
                      placeholder={cashbackMode === 'percent' ? 'Rate (e.g. 1)' : 'Amount (e.g. 15)'}
                      className="focus-ring-none w-full bg-transparent text-xs font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:outline-none"
                    />
                    {cashbackRaw && (
                      <button
                        type="button"
                        onClick={() => setCashbackRaw('')}
                        className="text-[11px] text-[#738291]"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  {accounts.length > 0 && (
                    <select
                      aria-label="Account receiving cashback"
                      value={cashbackAccountId || effectiveCashbackAccount?.id || ''}
                      onChange={(e) => setCashbackAccountId(e.target.value)}
                      className="compact-select min-h-[36px] rounded-xl border border-[#1F7A5A]/25 bg-white dark:bg-[#14121F] px-2.5 text-xs font-medium text-[#111820] dark:text-[#F1F5F9]"
                    >
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          Credit to: {a.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {computedCashback > 0 && (
                  <p className="text-[11px] font-medium tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8]">
                    You earn +{formatCurrency(computedCashback, effectiveCurrency)} back
                    {effectiveCashbackAccount ? ` into ${effectiveCashbackAccount.name}` : ''} · Net cost{' '}
                    {formatCurrency(Math.max(0, parsed.amount - computedCashback), effectiveCurrency)}
                  </p>
                )}
              </div>
            )}

            {effectiveType === 'expense' && showFeeRow && (
              <div className="rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] p-3 space-y-2 focus-within:border-brand-ink focus-within:ring-2 focus-within:ring-brand-ink/20 transition">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="qe-expense-fee"
                    className="text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]"
                  >
                    Extra Fee (ATM / platform / FX markup)
                  </label>
                  <div className="flex items-center gap-1">
                    {(['15', '18', '25'] as const).map((presetFee) => {
                      const active = expenseFeeRaw === presetFee;
                      return (
                        <button
                          key={presetFee}
                          type="button"
                          onClick={() => {
                            triggerHaptic('selection');
                            setExpenseFeeRaw((prev) => (prev === presetFee ? '' : presetFee));
                          }}
                          className={`min-h-[24px] rounded-lg px-2 text-[11px] tabular-nums font-medium transition ${
                            active
                              ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
                              : 'bg-white dark:bg-[#14121F] text-[#738291] dark:text-[#8E9EAE] border border-[#E2E0EC] dark:border-[#262338]'
                          }`}
                        >
                          +{currencyMeta?.symbol ?? effectiveCurrency}
                          {presetFee}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="tabular-nums text-xs text-[#738291] dark:text-[#6E7E8F]">
                    {currencyMeta?.symbol ?? effectiveCurrency}
                  </span>
                  <input
                    id="qe-expense-fee"
                    type="text"
                    inputMode="decimal"
                    value={expenseFeeRaw}
                    onChange={(e) => setExpenseFeeRaw(e.target.value)}
                    placeholder="0.00 (tracked separately from amount)"
                    className="focus-ring-none flex-1 bg-transparent text-xs font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:outline-none"
                  />
                  {expenseFeeRaw && (
                    <button
                      type="button"
                      onClick={() => setExpenseFeeRaw('')}
                      aria-label="Clear expense fee"
                      className="text-[11px] text-[#738291] hover:text-[#111820] dark:hover:text-[#F1F5F9]"
                    >
                      Clear
                    </button>
                  )}
                </div>
                {parsed.amount > 0 && parsedExpenseFee > 0 && (
                  <p className="text-[11px] tabular-nums text-[#738291] dark:text-[#8E9EAE]">
                    Total deducted from account:{' '}
                    <span className="font-semibold text-[#111820] dark:text-[#F1F5F9]">
                      {formatCurrency(parsed.amount + parsedExpenseFee, effectiveCurrency)}
                    </span>
                  </p>
                )}
              </div>
            )}

            {showTagsRow && (
              <div className="rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] p-3 space-y-2.5 focus-within:border-brand-ink focus-within:ring-2 focus-within:ring-brand-ink/20 transition">
                <div className="flex items-center gap-2">
                  <Hash className="h-3.5 w-3.5 shrink-0 text-[#738291] dark:text-[#6E7E8F]" />
                  <input
                    type="text"
                    value={extraTagsRaw}
                    onChange={(e) => setExtraTagsRaw(e.target.value)}
                    placeholder="Add or pick tags (e.g. #baguio #work)"
                    className="focus-ring-none flex-1 bg-transparent text-xs tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:outline-none"
                  />
                  {parsed.tags.length > 0 && (
                    <span className="text-[11px] tabular-nums text-brand-ink">
                      {parsed.tags.map((t) => `#${t}`).join(' ')}
                    </span>
                  )}
                </div>
                {recentTags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#15102A]/[0.06] dark:border-white/[0.06]">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#6E7E8F] mr-0.5">
                      Recent:
                    </span>
                    {recentTags.map((tag) => {
                      const active = effectiveTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleTagChip(tag)}
                          className={`min-h-[26px] rounded-lg px-2 text-[11px] font-medium transition ${
                            active
                              ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink ring-1 ring-brand-ink/30'
                              : 'bg-white dark:bg-[#14121F] border border-[#E2E0EC] dark:border-[#262338] text-[#4E5D6C] dark:text-[#9AA8B6] hover:border-brand-ink/50'
                          }`}
                        >
                          #{tag}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {showNoteRow && (
              <div className="flex items-center gap-2 rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-3.5 py-2.5 focus-within:border-brand-ink focus-within:ring-2 focus-within:ring-brand-ink/20 transition">
                <FileText className="h-3.5 w-3.5 shrink-0 text-[#738291] dark:text-[#6E7E8F]" />
                <input
                  type="text"
                  maxLength={LIMITS.NOTE_MAX}
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Add a quick memo or reference…"
                  className="focus-ring-none flex-1 bg-transparent text-xs text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:outline-none"
                />
              </div>
            )}

            {effectiveType === 'expense' && showHoursSetup && (
              <div className="rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                    Hours-of-Work Perspective
                  </span>
                  <span className="text-[11px] tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                    {effectiveHourlyRate
                      ? `≈ ${formatCurrency(effectiveHourlyRate, currency)}/hr`
                      : 'Set monthly take-home'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    value={incomeInput}
                    onChange={(e) => setIncomeInput(e.target.value)}
                    placeholder="Monthly net pay"
                    aria-label="Monthly net income"
                    className="min-h-[36px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] px-3 text-xs tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none"
                  />
                  <input
                    type="number"
                    inputMode="numeric"
                    min="1"
                    max="744"
                    value={hoursInput}
                    onChange={(e) => setHoursInput(e.target.value)}
                    placeholder="Hours / mo (160)"
                    aria-label="Work hours per month"
                    className="min-h-[36px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] px-3 text-xs tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none"
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  {profile?.showHoursOfWork && (
                    <button
                      type="button"
                      onClick={() => {
                        void updatePreferences({showHoursOfWork: false});
                        setShowHoursSetup(false);
                      }}
                      className="min-h-[32px] rounded-xl px-2.5 text-xs font-medium text-[#738291] hover:text-[#111820] dark:hover:text-[#F1F5F9]"
                    >
                      Hide badge
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleSaveHoursSetup()}
                    className="btn-primary min-h-[32px] rounded-xl px-3 text-xs font-semibold"
                  >
                    Save
                  </button>
                </div>
              </div>
            )}

            {/* 6. Recurring Toggle + Plain-English Schedule Preview */}
            {effectiveType !== 'transfer' && (
              <div className="space-y-2">
                <button
                  type="button"
                  role="switch"
                  aria-checked={isRecurring}
                  onClick={() => {
                    triggerHaptic('selection');
                    setIsRecurring((v) => {
                      if (v && activePopover === 'cadence') setActivePopover(null);
                      return !v;
                    });
                  }}
                  className={`no-press w-full min-h-[44px] rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition ${
                    isRecurring
                      ? 'border-brand-ink/60 bg-[#E6E6FA]/60 dark:bg-[#21203B]/50'
                      : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] hover:border-[#C5C0DA] dark:hover:border-[#3A3554]'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-medium text-[#111820] dark:text-[#F1F5F9] min-w-0">
                    <Repeat
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isRecurring ? 'text-brand-ink' : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                      }`}
                    />
                    <span>Repeat schedule</span>
                  </div>
                  <span
                    aria-hidden="true"
                    className={`relative inline-flex h-6 w-10 shrink-0 items-center justify-start rounded-full p-1 transition-colors duration-200 ${
                      isRecurring ? 'bg-brand-track' : 'bg-[#D2CFE0] dark:bg-[#312D46]'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-white dark:bg-[#141224] shadow-xs transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                        isRecurring ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </span>
                </button>

                <AnimatePresence initial={false}>
                  {isRecurring && (
                    <motion.div
                      key="cadence-row"
                      initial={{opacity: 0, height: 0}}
                      animate={{opacity: 1, height: 'auto'}}
                      exit={{opacity: 0, height: 0}}
                      transition={{duration: 0.16, ease: MOTION_EASINGS.easeOut}}
                      style={{transformOrigin: 'top center'}}
                      className="overflow-hidden"
                    >
                      <div className="rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] p-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                            Cadence
                          </span>
                          <button
                            ref={cadenceBtnRef}
                            type="button"
                            onClick={() => togglePopover('cadence')}
                            aria-expanded={activePopover === 'cadence'}
                            className="min-h-[34px] inline-flex items-center gap-2 rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] px-3 text-xs font-medium text-[#111820] dark:text-[#F1F5F9]"
                          >
                            <span>{RECURRING_CADENCE_META[cadence].label}</span>
                            <ChevronDown className="h-3.5 w-3.5 text-[#738291]" />
                          </button>
                        </div>

                        <div className="space-y-1">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#6E7E8F]">
                            Payment Handling
                          </span>
                          <div className="grid grid-cols-2 gap-1.5">
                            {(
                              [
                                {id: 'auto', label: 'Auto-deduct'},
                                {id: 'manual', label: 'Manual mark'},
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  triggerHaptic('selection');
                                  setRecurringHandling(opt.id);
                                }}
                                className={`min-h-[32px] rounded-xl border text-xs font-semibold transition ${
                                  recurringHandling === opt.id
                                    ? 'border-brand-ink bg-[#EFEBFD] dark:bg-[#231B42] text-brand-ink'
                                    : 'border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] text-[#4E5D6C] dark:text-[#9AA8B6]'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#6E7E8F]">
                            End Condition
                          </span>
                          <div className="grid grid-cols-4 gap-1">
                            {(
                              [
                                {id: 'forever', label: 'Forever'},
                                {id: 'until_date', label: 'Date'},
                                {id: 'payments', label: 'Count'},
                                {id: 'total', label: 'Total'},
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  triggerHaptic('selection');
                                  setRecurringEndCond(opt.id);
                                }}
                                className={`min-h-[30px] rounded-lg border text-[11px] font-semibold transition ${
                                  recurringEndCond === opt.id
                                    ? 'border-brand-ink bg-[#EFEBFD] dark:bg-[#231B42] text-brand-ink'
                                    : 'border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] text-[#4E5D6C] dark:text-[#9AA8B6]'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                          {recurringEndCond === 'until_date' && (
                            <DatePicker value={recurringEndDate || nextRecurringDate} onChange={setRecurringEndDate} />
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
                              className="w-full min-h-[34px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] px-3 text-xs tabular-nums text-[#111820] dark:text-[#F1F5F9]"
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
                              className="w-full min-h-[34px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] px-3 text-xs tabular-nums text-[#111820] dark:text-[#F1F5F9]"
                            />
                          )}
                        </div>

                        <p className="text-[11px] leading-relaxed text-[#738291] dark:text-[#8E9EAE]">
                          Logged for{' '}
                          <span className="font-medium text-[#111820] dark:text-[#F1F5F9]">
                            {formatLongDate(effectiveDate)}
                          </span>
                          . Next entry{' '}
                          {recurringHandling === 'auto' ? 'auto-deducts' : 'appears'}{' '}
                          <span className="font-medium text-[#111820] dark:text-[#F1F5F9]">
                            {formatLongDate(nextRecurringDate)}
                          </span>
                          .
                        </p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {error && (
              <p className="rounded-xl bg-[#FDECEF] dark:bg-[#351820] px-3 py-2 text-xs font-medium text-[#C84050] dark:text-[#F87D8A]">
                {error}
              </p>
            )}
          </div>

          {/* Mobile Built-in Calculator Keypad (thumb-zone) or 1-tap return bar when typing notes */}
          {mobileInputMode === 'calc' ? (
            <MobileCalcKeypad
              canEvaluate={Boolean(parsed.amountExpression)}
              onToken={appendKeypadToken}
              onBackspace={backspaceKeypadToken}
              onClear={() => setRawInput('')}
              onEvaluate={() => simplifyMathInInput(false)}
              onSwitchToKeyboard={() => {
                setMobileInputMode('text');
                window.requestAnimationFrame(() => inputRef.current?.focus());
              }}
            />
          ) : (
            <div className="sm:hidden shrink-0 flex items-center justify-between gap-2 border-t border-[#15102A]/[0.06] dark:border-white/[0.06] bg-[#F8F7FC] dark:bg-[#100E1B] px-3.5 py-1.5">
              <span className="text-[11px] font-medium text-[#738291] dark:text-[#8E9EAE] truncate">
                Typing note / merchant
              </span>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  inputRef.current?.blur();
                  setMobileInputMode('calc');
                }}
                className="inline-flex min-h-[30px] items-center gap-1.5 rounded-xl bg-[#ECE8FA] dark:bg-[#241F3D] px-2.5 text-xs font-semibold text-brand-ink"
              >
                <Calculator className="h-3.5 w-3.5" />
                <span>Calculator</span>
              </button>
            </div>
          )}

          {/* Sticky Footer: Batch Toggle + Account Selector + Save CTA */}
          <div className="shrink-0 border-t border-[#111820]/[0.06] dark:border-white/[0.06] bg-white/95 dark:bg-[#14121F]/95 backdrop-blur-md px-3.5 sm:px-5 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-2">
            <div className="flex items-center justify-between gap-2">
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
                    keepOpenAfterSave ? 'bg-brand-track' : 'bg-[#D2CFE0] dark:bg-[#312D46]'
                  }`}
                >
                  <span
                    className={`inline-block h-3 w-3 rounded-full bg-white dark:bg-[#141224] transition-transform duration-150 ${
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
                  className="sm:hidden inline-flex items-center gap-1 text-xs font-medium text-brand-ink hover:opacity-80 transition whitespace-nowrap"
                >
                  <span>Full form</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              )}

              <span className="desktop-inline-only text-[11px] text-[#738291] dark:text-[#6E7E8F]">
                Press <kbd className="font-mono">Enter</kbd> to save
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              {effectiveType !== 'transfer' && (
                <button
                  ref={accountBtnRef}
                  type="button"
                  onClick={() => togglePopover('account')}
                  aria-expanded={activePopover === 'account'}
                  className={`flex items-center gap-2 min-w-[132px] max-w-[172px] min-h-[46px] text-left rounded-2xl border px-3 py-1.5 transition ${
                    activePopover === 'account'
                      ? 'border-brand-ink bg-[#E6E6FA]/65 dark:bg-[#21203B]/60 ring-2 ring-brand-ink/20'
                      : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] hover:border-[#C5C0DA] dark:hover:border-[#3A3554]'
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
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#F1F0F6] dark:bg-[#1C192B] text-[#738291]">
                      <Wallet className="h-3 w-3" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block text-[9px] font-semibold uppercase tracking-wider leading-none text-[#738291] dark:text-[#6E7E8F]">
                      {effectiveFromAccount?.isCreditCard ? 'Card' : 'Account'}
                    </span>
                    <span className="mt-1 block truncate text-xs font-semibold leading-none text-[#111820] dark:text-[#F1F5F9]">
                      {effectiveFromAccount ? effectiveFromAccount.name : 'No account'}
                    </span>
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 text-[#738291] transition-transform duration-150 ${
                      activePopover === 'account' ? 'rotate-180 text-brand-ink' : ''
                    }`}
                  />
                </button>
              )}

              <button
                type="submit"
                disabled={!parsed.valid || saving || justSaved}
                className={`flex-1 inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl px-4 text-sm font-semibold active:scale-[0.98] transition-colors ${
                  justSaved
                    ? 'bg-[#1F7A5A] dark:bg-[#22956C] text-white'
                    : 'btn-primary disabled:opacity-45'
                }`}
              >
                {justSaved ? (
                  <motion.span
                    initial={{scale: 0.72, opacity: 0}}
                    animate={{scale: 1, opacity: 1}}
                    transition={{type: 'spring', stiffness: 520, damping: 24}}
                    className="inline-flex items-center gap-1.5"
                  >
                    <Check className="h-4 w-4" weight="bold" />
                    <span>Saved</span>
                  </motion.span>
                ) : (
                  <>
                    <span className="truncate">{submitLabel}</span>
                    {parsed.valid && !saving && <ChevronRight className="h-4 w-4 shrink-0" />}
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </motion.div>

      {/* Floating Searchable Currency Popover */}
      <FloatingPopover
        open={activePopover === 'currency'}
        anchorRef={currencyBtnRef}
        onClose={() => setActivePopover(null)}
        align="right"
        minWidth={268}
        maxWidth={316}
        className="p-2.5 space-y-2"
      >
        {parsed.currencyAmbiguous && (
          <div>
            <p className="px-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#6E7E8F]">
              $ Currencies
            </p>
            <div className="grid grid-cols-4 gap-1.5">
              {DOLLAR_CURRENCIES.map((code) => {
                const c = CURRENCIES.find((x) => x.code === code)!;
                const active = effectiveCurrency === c.code;
                return (
                  <button
                    key={`amb_${code}`}
                    type="button"
                    onClick={() => {
                      triggerHaptic('selection');
                      setCurrencyOverride(code);
                      setActivePopover(null);
                    }}
                    className={`min-h-[34px] rounded-xl px-2 text-xs tabular-nums font-medium transition ${
                      active
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-[#F8F7FC] dark:bg-[#0F0D18] text-[#111820] dark:text-[#F1F5F9] border border-[#E2E0EC] dark:border-[#262338]'
                    }`}
                  >
                    {c.code}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <div className="flex items-center gap-2 rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-2.5 py-2 focus-within:border-brand-ink focus-within:ring-2 focus-within:ring-brand-ink/20 transition">
          <Search className="h-3.5 w-3.5 shrink-0 text-[#738291] dark:text-[#6E7E8F]" />
          <input
            ref={currencySearchRef}
            type="text"
            value={currencySearch}
            onChange={(e) => setCurrencySearch(e.target.value)}
            placeholder="Search JPY, SGD, Peso…"
            className="focus-ring-none w-full bg-transparent text-xs text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:outline-none"
          />
          {currencySearch && (
            <button
              type="button"
              onClick={() => setCurrencySearch('')}
              className="text-[#738291] hover:text-[#111820] dark:hover:text-[#F1F5F9]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <div className="grid grid-cols-4 gap-1.5 max-h-48 overflow-y-auto pr-0.5">
          {CURRENCIES.filter((c) => {
            const q = currencySearch.trim().toLowerCase();
            if (!q) return true;
            return c.code.toLowerCase().includes(q) || c.label.toLowerCase().includes(q);
          }).map((c) => {
            const active = effectiveCurrency === c.code;
            return (
              <button
                key={c.code}
                type="button"
                title={`${c.code} · ${c.label}`}
                aria-label={`${c.code}, ${c.label}`}
                onClick={() => {
                  triggerHaptic('selection');
                  setCurrencyOverride(c.code);
                  setCurrencySearch('');
                  setActivePopover(null);
                }}
                className={`min-h-[34px] rounded-xl px-2 text-xs tabular-nums font-medium transition ${
                  active
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-[#F8F7FC] dark:bg-[#0F0D18] text-[#111820] dark:text-[#F1F5F9] border border-[#E2E0EC] dark:border-[#262338] hover:border-brand-ink/50'
                }`}
              >
                {c.code}
              </button>
            );
          })}
        </div>
      </FloatingPopover>

      {/* Floating Searchable Category Popover */}
      <FloatingPopover
        open={activePopover === 'category'}
        anchorRef={categoryBtnRef}
        onClose={() => setActivePopover(null)}
        align="right"
        minWidth={248}
        maxWidth={290}
        className="p-2"
      >
        <div className="flex items-center gap-2 rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-2.5 py-2 focus-within:border-brand-ink focus-within:ring-2 focus-within:ring-brand-ink/20 transition">
          <Search className="h-3.5 w-3.5 shrink-0 text-[#738291] dark:text-[#6E7E8F]" />
          <input
            ref={categorySearchRef}
            type="text"
            value={categorySearch}
            onChange={(e) => setCategorySearch(e.target.value)}
            placeholder="Search categories"
            className="focus-ring-none w-full bg-transparent text-xs text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:outline-none"
          />
          {categorySearch && (
            <button
              type="button"
              onClick={() => setCategorySearch('')}
              className="text-[#738291] hover:text-[#111820] dark:hover:text-[#F1F5F9]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="mt-2 max-h-60 overflow-y-auto space-y-2.5 pr-0.5">
          {showCategoryGridAsIncome && !showCustomIncomeCategories ? (
            <div className="space-y-0.5">
              {INCOME_PRESET_TILES.filter(
                (t) =>
                  !categorySearch.trim() ||
                  t.label.toLowerCase().includes(categorySearch.trim().toLowerCase())
              ).map((tile) => {
                const activeLabel = incomeLabelOverride ?? effectiveCategory?.name ?? 'Salary';
                const active = activeLabel.toLowerCase() === tile.label.toLowerCase();
                const meta = CATEGORY_COLOR_META[tile.color] ?? CATEGORY_COLOR_META.sage;
                return (
                  <button
                    key={tile.label}
                    type="button"
                    onClick={() => {
                      triggerHaptic('selection');
                      setIncomeLabelOverride(tile.label);
                      setActivePopover(null);
                    }}
                    className={`w-full min-h-[38px] flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left text-xs font-medium transition ${
                      active
                        ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
                        : 'text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${meta.bg} ${meta.text}`}
                      >
                        <CategoryIcon icon={tile.icon} className="h-3.5 w-3.5" />
                      </span>
                      <span className="truncate">{tile.label}</span>
                    </span>
                    {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          ) : groupedCategories.length === 0 ? (
            <p className="px-2.5 py-4 text-center text-xs text-[#738291] dark:text-[#6E7E8F]">
              No matching categories
            </p>
          ) : (
            groupedCategories.map((section) => (
              <div key={section.label} className="space-y-0.5">
                <p className="px-2 py-1 text-[11px] font-semibold text-[#738291] dark:text-[#6E7E8F]">
                  {section.label}
                </p>
                {section.items.map((cat) => {
                  const active = effectiveCategory?.id === cat.id;
                  const meta = CATEGORY_COLOR_META[cat.color] ?? CATEGORY_COLOR_META.sage;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic('selection');
                        setCategoryIdOverride(cat.id);
                        setActivePopover(null);
                      }}
                      className={`w-full min-h-[38px] flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left text-xs font-medium transition ${
                        active
                          ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
                          : 'text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${meta.bg} ${meta.text}`}
                        >
                          <CategoryIcon icon={cat.icon} className="h-3.5 w-3.5" />
                        </span>
                        <span className="truncate">{cat.name}</span>
                      </span>
                      {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* Inline + New Category creation right inside picker */}
        <div className="mt-2 pt-2 border-t border-[#15102A]/[0.07] dark:border-white/[0.08]">
          {!showInlineNewCat ? (
            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setInlineCatName(categorySearch.trim());
                setInlineCatGroupId(
                  categoryGroups.find(
                    (g) => g.groupType === (effectiveType === 'income' ? 'income' : 'expense')
                  )?.id ?? ''
                );
                setShowInlineNewCat(true);
              }}
              className="w-full min-h-[34px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#EFEBFD] dark:bg-[#231B42] px-2.5 text-xs font-semibold text-brand-ink hover:opacity-90 transition"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>
                {categorySearch.trim()
                  ? `Create "${categorySearch.trim()}"`
                  : 'New Category'}
              </span>
            </button>
          ) : (
            <div className="space-y-2 rounded-xl bg-[#F8F7FC] dark:bg-[#0F0D18] p-2 border border-[#E2E0EC] dark:border-[#262338]">
              <input
                type="text"
                maxLength={LIMITS.CATEGORY_NAME_MAX}
                value={inlineCatName}
                onChange={(e) => setInlineCatName(e.target.value)}
                placeholder="Category name (e.g. GrabFood)"
                className="w-full min-h-[34px] rounded-lg border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] px-2.5 text-xs text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none"
              />
              {categoryGroups.length > 0 && (
                <select
                  aria-label="Parent group"
                  value={inlineCatGroupId}
                  onChange={(e) => setInlineCatGroupId(e.target.value)}
                  className="compact-select w-full min-h-[32px] rounded-lg border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] px-2 text-xs text-[#111820] dark:text-[#F1F5F9]"
                >
                  <option value="">No parent group</option>
                  {categoryGroups
                    .filter(
                      (g) => g.groupType === (effectiveType === 'income' ? 'income' : 'expense')
                    )
                    .map((g) => (
                      <option key={g.id} value={g.id}>
                        Group: {g.name}
                      </option>
                    ))}
                </select>
              )}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowInlineNewCat(false)}
                  className="flex-1 min-h-[30px] rounded-lg border border-[#E2E0EC] dark:border-[#262338] text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!inlineCatName.trim() || creatingInlineCat}
                  onClick={async () => {
                    if (!inlineCatName.trim() || creatingInlineCat) return;
                    setCreatingInlineCat(true);
                    try {
                      const created = await saveCategory({
                        name: inlineCatName.trim(),
                        monthlyLimit: 0,
                        color: effectiveType === 'income' ? 'emerald' : 'violet',
                        icon: effectiveType === 'income' ? 'sparkles' : 'layers',
                        groupId: inlineCatGroupId || undefined,
                        categoryType: effectiveType === 'income' ? 'income' : 'expense',
                      });
                      if (created) {
                        setCategoryIdOverride(created.id);
                        setIncomeLabelOverride(null);
                        setCategorySearch('');
                        setShowInlineNewCat(false);
                        setActivePopover(null);
                        showToast(`Created category "${created.name}"`, {tone: 'success'});
                      }
                    } finally {
                      setCreatingInlineCat(false);
                    }
                  }}
                  className="btn-primary flex-1 min-h-[30px] rounded-lg text-[11px] font-semibold disabled:opacity-50"
                >
                  {creatingInlineCat ? 'Adding…' : 'Create & Select'}
                </button>
              </div>
            </div>
          )}
        </div>
      </FloatingPopover>

      {/* Floating Searchable Account / Transfer Popover */}
      <FloatingPopover
        open={activePopover === 'account' || activePopover === 'toAccount'}
        anchorRef={activePopover === 'toAccount' ? toAccountBtnRef : accountBtnRef}
        onClose={() => setActivePopover(null)}
        align={effectiveType === 'transfer' ? 'right' : 'left'}
        minWidth={248}
        maxWidth={290}
        className="p-2"
      >
        <div className="flex items-center gap-2 rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-2.5 py-2 focus-within:border-brand-ink focus-within:ring-2 focus-within:ring-brand-ink/20 transition">
          <Search className="h-3.5 w-3.5 shrink-0 text-[#738291] dark:text-[#6E7E8F]" />
          <input
            ref={accountSearchRef}
            type="text"
            value={accountSearch}
            onChange={(e) => setAccountSearch(e.target.value)}
            placeholder="Search accounts or cards…"
            className="focus-ring-none w-full bg-transparent text-xs text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:outline-none"
          />
          {accountSearch && (
            <button
              type="button"
              onClick={() => setAccountSearch('')}
              className="text-[#738291] hover:text-[#111820] dark:hover:text-[#F1F5F9]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="mt-2 max-h-60 overflow-y-auto space-y-2.5 pr-0.5">
          {activePopover === 'account' && effectiveType !== 'transfer' && !accountSearch.trim() && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setAccountIdOverride('');
                setActivePopover(null);
              }}
              className={`w-full min-h-[38px] flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left text-xs font-medium transition ${
                !effectiveFromAccount
                  ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
                  : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B]'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#F1F0F6] dark:bg-[#1C192B]">
                  <Wallet className="h-3 w-3" />
                </span>
                <span className="truncate">No account</span>
              </span>
              {!effectiveFromAccount && <Check className="h-3.5 w-3.5 shrink-0" />}
            </button>
          )}

          {groupedAccounts.shared.length > 0 && (
            <div className="space-y-0.5">
              <p className="px-2 py-1 text-[11px] font-semibold text-[#738291] dark:text-[#6E7E8F]">
                Shared
              </p>
              {groupedAccounts.shared.map((acc) => {
                const active =
                  activePopover === 'toAccount'
                    ? effectiveToAccount?.id === acc.id
                    : effectiveFromAccount?.id === acc.id;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic('selection');
                      if (activePopover === 'toAccount') {
                        setToAccountIdOverride(acc.id);
                      } else {
                        setAccountIdOverride(acc.id);
                      }
                      setActivePopover(null);
                    }}
                    className={`w-full min-h-[38px] flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left text-xs font-medium transition ${
                      active
                        ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
                        : 'text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <AccountLogo
                        name={acc.name}
                        institution={acc.institution}
                        preset={acc.preset}
                        accountType={acc.accountType}
                        color={acc.color}
                        size="xs"
                      />
                      <span className="truncate">{acc.name}</span>
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      <span className="tabular-nums text-[10px] text-[#738291] dark:text-[#6E7E8F]">
                        {acc.currency}
                      </span>
                      {active && <Check className="h-3.5 w-3.5" />}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {groupedAccounts.personal.length > 0 && (
            <div className="space-y-0.5">
              <p className="px-2 py-1 text-[11px] font-semibold text-[#738291] dark:text-[#6E7E8F]">
                My Accounts
              </p>
              {groupedAccounts.personal.map((acc) => {
                const active =
                  activePopover === 'toAccount'
                    ? effectiveToAccount?.id === acc.id
                    : effectiveFromAccount?.id === acc.id;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic('selection');
                      if (activePopover === 'toAccount') {
                        setToAccountIdOverride(acc.id);
                      } else {
                        setAccountIdOverride(acc.id);
                      }
                      setActivePopover(null);
                    }}
                    className={`w-full min-h-[38px] flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left text-xs font-medium transition ${
                      active
                        ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
                        : 'text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <AccountLogo
                        name={acc.name}
                        institution={acc.institution}
                        preset={acc.preset}
                        accountType={acc.accountType}
                        color={acc.color}
                        size="xs"
                      />
                      <span className="truncate">{acc.name}</span>
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      <span className="tabular-nums text-[10px] text-[#738291] dark:text-[#6E7E8F]">
                        {acc.currency}
                      </span>
                      {active && <Check className="h-3.5 w-3.5" />}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {groupedAccounts.cards.length > 0 && (
            <div className="space-y-0.5">
              <p className="px-2 py-1 text-[11px] font-semibold text-[#738291] dark:text-[#6E7E8F]">
                Credit Cards
              </p>
              {groupedAccounts.cards.map((card) => {
                const active =
                  activePopover === 'toAccount'
                    ? effectiveToAccount?.id === card.id
                    : effectiveFromAccount?.id === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic('selection');
                      if (activePopover === 'toAccount') {
                        setToAccountIdOverride(card.id);
                      } else {
                        setAccountIdOverride(card.id);
                      }
                      setActivePopover(null);
                    }}
                    className={`w-full min-h-[38px] flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left text-xs font-medium transition ${
                      active
                        ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
                        : 'text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <AccountLogo
                        name={card.name}
                        institution={card.institution}
                        isCreditCard
                        color={card.color}
                        size="xs"
                      />
                      <span className="truncate">{card.name}</span>
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      <span className="tabular-nums text-[10px] text-[#738291] dark:text-[#6E7E8F]">
                        {card.currency}
                      </span>
                      {active && <Check className="h-3.5 w-3.5" />}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {groupedAccounts.shared.length === 0 &&
            groupedAccounts.personal.length === 0 &&
            groupedAccounts.cards.length === 0 && (
              <p className="px-2.5 py-4 text-center text-xs text-[#738291] dark:text-[#6E7E8F]">
                No matching accounts or cards
              </p>
            )}
        </div>
      </FloatingPopover>

      {/* Floating Cadence Popover */}
      <FloatingPopover
        open={activePopover === 'cadence'}
        anchorRef={cadenceBtnRef}
        onClose={() => setActivePopover(null)}
        align="right"
        minWidth={220}
        maxWidth={340}
        className="p-1.5"
      >
        <div className="space-y-0.5">
          {CADENCE_KEYS.map((key) => {
            const active = cadence === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setCadence(key);
                  setActivePopover(null);
                }}
                className={`w-full min-h-[38px] flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium transition ${
                  active
                    ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
                    : 'text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B]'
                }`}
              >
                <span>{RECURRING_CADENCE_META[key].label}</span>
                {active && <Check className="h-3.5 w-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      </FloatingPopover>
    </motion.div>
  );
};
