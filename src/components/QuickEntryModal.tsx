import React, {useEffect, useMemo, useRef, useState} from 'react';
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
import {AnimatePresence, motion} from 'motion/react';
import {AccountLogo} from './AccountLogo';
import {CategoryIcon, StakdMark} from './CategoryIcon';
import {DatePicker} from './DatePicker';
import {FloatingPopover} from './FloatingPopover';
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
    spaces,
    togetherSpace,
    setActiveSpace,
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
  const [accountIdOverride, setAccountIdOverride] = useState<string | null>(null);
  const [toAccountIdOverride, setToAccountIdOverride] = useState<string | null>(null);
  const [receivedAmountOverride, setReceivedAmountOverride] = useState<string>('');
  const [transferFeeRaw, setTransferFeeRaw] = useState<string>('');
  const [expenseFeeRaw, setExpenseFeeRaw] = useState<string>('');
  const [cashbackMode, setCashbackMode] = useState<'percent' | 'fixed'>('percent');
  const [cashbackRaw, setCashbackRaw] = useState<string>('');
  const [cashbackAccountId, setCashbackAccountId] = useState<string>('');
  const [extraTagsRaw, setExtraTagsRaw] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [moreOptionsOpen, setMoreOptionsOpen] = useState(false);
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

  const inputRef = useRef<HTMLInputElement>(null);
  const spaceBtnRef = useRef<HTMLButtonElement>(null);
  const currencyBtnRef = useRef<HTMLButtonElement>(null);
  const categoryBtnRef = useRef<HTMLButtonElement>(null);
  const accountBtnRef = useRef<HTMLButtonElement>(null);
  const toAccountBtnRef = useRef<HTMLButtonElement>(null);
  const cadenceBtnRef = useRef<HTMLButtonElement>(null);
  const currencySearchRef = useRef<HTMLInputElement>(null);
  const categorySearchRef = useRef<HTMLInputElement>(null);
  const accountSearchRef = useRef<HTMLInputElement>(null);
  const lastParsedCurrencyRef = useRef<CurrencyCode | null>(null);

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
    lastParsedCurrencyRef.current = null;
    setDateOverride(null);
    setTimeInput(getCurrentTimeHHMM());
    setCategoryIdOverride(null);
    setAccountIdOverride(null);
    setToAccountIdOverride(null);
    setReceivedAmountOverride('');
    setTransferFeeRaw('');
    setExpenseFeeRaw('');
    setCashbackMode('percent');
    setCashbackRaw('');
    setCashbackAccountId('');
    setExtraTagsRaw('');
    setNoteInput('');
    setMoreOptionsOpen(false);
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

    if (typeof window !== 'undefined' && window.innerWidth >= 640) {
      if (instant) {
        inputRef.current?.focus();
      } else {
        const t = window.setTimeout(() => inputRef.current?.focus(), 40);
        return () => window.clearTimeout(t);
      }
    }
  }, [open, instant, defaultScope, togetherSpace, profile?.monthlyNetIncome, profile?.workHoursPerMonth]);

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
      const t = window.setTimeout(() => currencySearchRef.current?.focus(), 35);
      return () => window.clearTimeout(t);
    }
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
    () => parseQuickEntry(rawInput, accounts, categories, currency, creditCards, transactions),
    [rawInput, accounts, categories, currency, creditCards, transactions]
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

  const applyMerchantSuggestion = (suggestion: MerchantSuggestion) => {
    triggerHaptic('selection');
    const amountToken = parsed.amountExpression || (parsed.amount > 0 ? String(parsed.amount) : '');
    const prefix = amountToken ? `${effectiveType === 'income' ? '+' : ''}${amountToken} ` : '';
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
      const createdTxs = res.createdTransactions ?? [];
      triggerHaptic('success');
      showToast(
        `Logged ${routine.name} (${formatCurrency(res.total, currency)})`,
        createdTxs.length > 0
          ? {
              tone: 'success',
              actionLabel: 'Undo',
              onAction: async () => {
                for (const tx of createdTxs) {
                  await deleteTransaction(tx);
                }
                showToast(`Undid ${routine.name}`);
              },
            }
          : {tone: 'success'}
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
      showToast('Work hours view turned off.', {tone: 'default'});
      setShowHoursSetup(false);
      return;
    }
    await updatePreferences({
      monthlyNetIncome: Math.round(net * 100) / 100,
      workHoursPerMonth: cleanHrs,
      showHoursOfWork: true,
    });
    triggerHaptic('success');
    showToast('Work hours view enabled.', {tone: 'success'});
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
      showToast(`Added category "${clean}"`, {tone: 'success'});
    } finally {
      setCreatingInlineCat(false);
    }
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
          ? `Transferred ${formatCurrency(parsed.amount, effectiveCurrency)} (${effectiveFromAccount.name} to ${effectiveToAccount.name})`
          : `Logged ${formatCurrency(parsed.amount, effectiveCurrency)} · ${resolvedMerchant}${cbSuffix}`,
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
        setReceivedAmountOverride('');
        setCategoryIdOverride(null);
        setTimeInput(getCurrentTimeHHMM());
        setError('');
        window.setTimeout(() => inputRef.current?.focus(), 20);
      } else {
        setJustSaved(true);
        window.setTimeout(() => {
          onClose();
        }, 140);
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

  const todayISO = getTodayISO();
  const yesterdayISO = shiftIsoDate(todayISO, -1);
  const dateDisplayLabel =
    effectiveDate === todayISO
      ? 'Today'
      : effectiveDate === yesterdayISO
        ? 'Yesterday'
        : formatLongDate(effectiveDate);

  const placeholderText =
    effectiveType === 'income'
      ? '+58k payroll bpi · +12k freelance'
      : effectiveType === 'transfer'
        ? '3k transfer bpi to gotyme'
        : '245 coffee gotyme · 145+85 lunch · baht 105 snacks';

  const baseActionVerb =
    effectiveType === 'income'
      ? 'Save Income'
      : effectiveType === 'transfer'
        ? 'Save Transfer'
        : 'Save Expense';

  const submitLabel = !parsed.valid
    ? baseActionVerb
    : justSaved
      ? 'Saved'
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
            : 'hover:bg-[#F7F6FC] dark:hover:bg-[#1E1A30] text-[#111820] dark:text-[#F1F5F9]'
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
        data-sheet-panel
        style={panelStyle}
        className="w-full max-h-[90dvh] sm:max-h-none sm:h-full sm:w-full sm:max-w-[468px] flex flex-col rounded-t-[28px] sm:rounded-t-none sm:rounded-l-[28px] sm:rounded-r-none bg-white dark:bg-[#14121F] border-t sm:border-t-0 sm:border-l border-[#15102A]/[0.08] dark:border-white/[0.08] glass-sheet overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* HEADER: Drag Handle + Mascot + Title + Scalable Space Dropdown + Type Switcher */}
        <div
          {...dragHandlers}
          data-sheet-handle
          className={`shrink-0 select-none touch-none sm:touch-auto px-4 sm:px-5 pt-2 sm:pt-4 pb-3 border-b border-[#111820]/[0.06] dark:border-white/[0.06] space-y-2.5 bg-white/95 dark:bg-[#14121F]/95 ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab sm:cursor-default'
          }`}
        >
          <div className="sm:hidden pb-0.5 flex justify-center">
            <div
              className={`h-1.5 w-10 origin-center rounded-full transition-[transform,background-color] duration-150 ${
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
                <kbd className="desktop-kbd-only items-center justify-center rounded-md border border-[#E2E0EC] dark:border-[#262338] bg-[#F7F7FA] dark:bg-[#0F0D18] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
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
                      : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] text-[#4E5D6C] dark:text-[#A39EB8]'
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
                  className="hidden sm:inline-flex h-8 items-center rounded-xl px-2.5 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] transition whitespace-nowrap"
                >
                  Full form
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label="Close New Entry"
                className="flex h-8 w-8 items-center justify-center rounded-xl text-[#4E5D6C] hover:bg-[#F1F0F6] dark:text-[#9AA8B6] dark:hover:bg-[#1C192B] transition"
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
                  className={`h-8 rounded-xl text-xs font-semibold transition-colors duration-150 ${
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
          {/* SCROLLABLE COMPOSER BODY (scroll-safe pull down at scrollTop === 0) */}
          <div
            ref={scrollBodyRef}
            data-sheet-body
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 py-3.5 space-y-3.5"
          >
            {/* TIER 1: SMART INPUT + INLINE CURRENCY PILL + SLIM QUICK STRIP */}
            <div className="space-y-2.5">
              <div className="rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] p-3 focus-within:border-brand-ink focus-within:ring-2 focus-within:ring-brand-ink/20 transition space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    ref={inputRef}
                    type="text"
                    inputMode="text"
                    enterKeyHint="done"
                    value={rawInput}
                    onChange={(e) => setRawInput(e.target.value)}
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
                    className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-xl border px-2.5 text-xs tabular-nums font-semibold transition ${
                      activePopover === 'currency'
                        ? 'border-brand-ink bg-accent text-brand-ink'
                        : parsed.currencyMatched && !currencyOverride
                          ? 'border-brand-ink/40 bg-accent/70 text-brand-ink'
                          : 'border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#161326] text-[#34364A] dark:text-[#E5E3F5]'
                    }`}
                  >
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
                            ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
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
                      <span className="text-[#514E66] dark:text-[#A39EB8] truncate max-w-[160px]">
                        · {parsed.merchant}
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

                {/* Live Merchant History Suggestions */}
                {merchantSuggestions.length > 0 && (
                  <div className="mobile-h-scroll flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                    {merchantSuggestions.map((s) => (
                      <button
                        key={s.merchant.toLowerCase()}
                        type="button"
                        onClick={() => applyMerchantSuggestion(s)}
                        className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full border border-[#D4D2F0] dark:border-[#34315A] bg-white dark:bg-[#1B1830] px-2.5 text-[11px] font-medium text-[#111820] dark:text-[#F1F5F9] hover:border-brand-ink transition"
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

                {/* Desktop-only subtle inline math bar (Mobile uses bottom thumb-zone bar) */}
                <div className="hidden sm:flex items-center gap-1 pt-1 border-t border-[#15102A]/[0.05] dark:border-white/[0.06]">
                  {MATH_STRIP_TOKENS.map((btn) => (
                    <button
                      key={btn.token}
                      type="button"
                      aria-label={btn.ariaLabel}
                      onClick={() => appendMathToken(btn.token)}
                      className="h-7 min-w-[30px] rounded-lg border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#161326] px-2 text-xs font-semibold tabular-nums text-[#34364A] dark:text-[#DDDCEB] hover:border-brand-ink/50 transition"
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
                <div className="mobile-h-scroll snap-x snap-proximity flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 -mx-0.5 px-0.5">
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
                          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-brand-ink/25 bg-accent/80 px-3 text-xs font-semibold text-brand-ink hover:bg-accent disabled:opacity-60 transition whitespace-nowrap"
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
                      className="inline-flex h-8 max-w-[210px] shrink-0 items-center gap-1 rounded-full border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-3 text-xs font-medium text-[#34364A] dark:text-[#DDDCEB] hover:border-brand-ink/45 transition whitespace-nowrap"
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
                        : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] hover:border-brand-ink/40'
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
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] text-[#4E5D6C] dark:text-[#9AA8B6] hover:border-brand-ink/50 hover:text-brand-ink transition"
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
                        : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] hover:border-brand-ink/40'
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
                  <div className="rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-3.5 py-2.5">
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

                {/* Date selector for Transfer */}
                <div className="min-h-[48px] flex items-center justify-between gap-2 rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-3 py-1.5">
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
                          : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] hover:border-brand-ink/40'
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
                        : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] hover:border-brand-ink/40'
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

                {/* 3. Date Selector (Uniform Compact Row) */}
                <div className="min-h-[46px] flex items-center justify-between gap-2 rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-3 py-1.5">
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <CalendarIcon className="h-4 w-4 shrink-0 text-brand-ink" />
                    <span className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9] truncate">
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
                    : 'border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] text-[#4E5D6C] dark:text-[#A39EB8] hover:border-brand-ink/40'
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
                    initial={{opacity: 0, height: 0}}
                    animate={{opacity: 1, height: 'auto'}}
                    exit={{opacity: 0, height: 0}}
                    transition={{duration: 0.14, ease: MOTION_EASINGS.easeOut}}
                    className="overflow-hidden"
                  >
                    <div className="rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC]/75 dark:bg-[#0F0D18]/80 p-3.5 space-y-3">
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
                            className="w-full min-h-[40px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#161326] px-2.5 text-xs font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none"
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
                            className="w-full min-h-[40px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#161326] px-3 text-xs text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#8E96A8] focus:border-brand-ink focus:outline-none"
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
                                      : 'border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#161326] text-[#4E5D6C] dark:text-[#9AA8B6]'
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
                          className="w-full min-h-[38px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#161326] px-3 text-xs text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#8E96A8] focus:border-brand-ink focus:outline-none"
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
                              className="w-full min-h-[38px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#161326] px-3 text-xs tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#8E96A8] focus:border-brand-ink focus:outline-none"
                            />
                          </div>

                          {effectiveType === 'expense' && (
                            <div>
                              <div className="flex items-center justify-between gap-1 mb-1">
                                <label
                                  htmlFor="qe-cashback-input"
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6]"
                                >
                                  <Gift className="h-3 w-3 text-[#1F7A5A] dark:text-[#4ADEA8]" />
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
                                className="w-full min-h-[38px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#161326] px-3 text-xs tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#8E96A8] focus:border-brand-ink focus:outline-none"
                              />
                              {computedCashback > 0 && (
                                <p className="mt-1 text-[10px] font-semibold tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8]">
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
                                isRecurring ? 'bg-brand-track' : 'bg-[#D2CFE0] dark:bg-[#312D46]'
                              }`}
                            >
                              <span
                                className={`inline-block h-3 w-3 rounded-full bg-white transition-transform ${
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
                        <div className="space-y-2 rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] p-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                              ref={cadenceBtnRef}
                              type="button"
                              onClick={() => togglePopover('cadence')}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2E0EC] dark:border-[#262338] px-2.5 text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]"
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
                                      ? 'bg-white dark:bg-[#262338] text-brand-ink font-semibold'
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
                                    : 'border-[#E2E0EC] dark:border-[#262338] text-[#738291]'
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
                              className="w-full min-h-[34px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-3 text-xs tabular-nums"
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
                              className="w-full min-h-[34px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-3 text-xs tabular-nums"
                            />
                          )}

                          <p className="text-[11px] text-[#738291]">
                            Next due {formatLongDate(nextRecurringDate)}
                          </p>
                        </div>
                      )}

                      {showHoursSetup && effectiveType === 'expense' && (
                        <div className="rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] p-2.5 space-y-2">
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
                              className="min-h-[34px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-2.5 text-xs tabular-nums"
                            />
                            <input
                              type="number"
                              inputMode="numeric"
                              min="1"
                              max="744"
                              value={hoursInput}
                              onChange={(e) => setHoursInput(e.target.value)}
                              placeholder="160 hrs/mo"
                              className="min-h-[34px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-2.5 text-xs tabular-nums"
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

            {error && (
              <p className="rounded-xl bg-[#FDECEF] dark:bg-[#351820] px-3 py-2 text-xs font-medium text-[#C84050] dark:text-[#F87D8A]">
                {error}
              </p>
            )}
          </div>

          {/* THUMB-FRIENDLY BOTTOM MOBILE MATH ACCESSORY STRIP (Mobile < 640px ONLY) */}
          <div
            data-qe-mobile-math-strip
            className="sm:hidden shrink-0 border-t border-[#15102A]/[0.06] dark:border-white/[0.06] bg-[#F7F6FC] dark:bg-[#100E1B] px-3 py-2"
          >
            <div className="grid grid-cols-7 gap-1.5">
              {MATH_STRIP_TOKENS.map((btn) => (
                <button
                  key={btn.token}
                  type="button"
                  aria-label={btn.ariaLabel}
                  onClick={() => appendMathToken(btn.token)}
                  className="h-9 rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#19162B] text-sm font-semibold tabular-nums text-[#141224] dark:text-[#F1F5F9] active:scale-[0.95] transition"
                >
                  {btn.label}
                </button>
              ))}
              <button
                type="button"
                aria-label="Evaluate math expression"
                disabled={!parsed.amountExpression}
                onClick={simplifyMathInInput}
                className="h-9 rounded-xl bg-primary text-sm font-bold text-primary-foreground disabled:opacity-40 active:scale-[0.95] transition"
              >
                =
              </button>
            </div>
          </div>

          {/* STICKY FOOTER: Add another + Full-width Submit CTA */}
          <div className="shrink-0 border-t border-[#111820]/[0.06] dark:border-white/[0.06] bg-white/95 dark:bg-[#14121F]/95 backdrop-blur-md px-4 sm:px-5 pt-2.5 pb-[max(0.875rem,env(safe-area-inset-bottom,0px))] space-y-2">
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
              disabled={!parsed.valid || saving || justSaved}
              className={`w-full inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl px-4 text-sm font-semibold tabular-nums active:scale-[0.98] transition-colors ${
                justSaved
                  ? 'bg-[#1F7A5A] dark:bg-[#22956C] text-white'
                  : 'btn-primary disabled:opacity-45'
              }`}
            >
              {justSaved ? (
                <>
                  <Check className="h-4 w-4" weight="bold" />
                  <span>Saved</span>
                </>
              ) : (
                <>
                  <span className="truncate">{submitLabel}</span>
                  {parsed.valid && !saving && <ChevronRight className="h-4 w-4 shrink-0" />}
                </>
              )}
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
              : 'text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F7F6FC] dark:hover:bg-[#1E1A30]'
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
                  : 'text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F7F6FC] dark:hover:bg-[#1E1A30]'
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

      {/* Searchable Currency Popover */}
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
          <div className="space-y-1">
            <p className="px-1 text-[10px] font-semibold uppercase tracking-wider text-[#738291]">
              Dollar Currencies
            </p>
            <div className="grid grid-cols-4 gap-1.5">
              {DOLLAR_CURRENCIES.map((code) => (
                <button
                  key={`amb_${code}`}
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    setCurrencyOverride(code);
                    setActivePopover(null);
                  }}
                  className={`h-8 rounded-xl text-xs tabular-nums font-semibold transition ${
                    effectiveCurrency === code
                      ? 'bg-primary text-primary-foreground'
                      : 'border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] text-[#111820] dark:text-[#F1F5F9]'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center gap-2 rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-2.5 py-1.5">
          <Search className="h-3.5 w-3.5 shrink-0 text-[#738291]" />
          <input
            ref={currencySearchRef}
            type="text"
            value={currencySearch}
            onChange={(e) => setCurrencySearch(e.target.value)}
            placeholder="Search PHP, THB, JPY, USD…"
            className="focus-ring-none w-full bg-transparent text-xs text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-4 gap-1.5 max-h-48 overflow-y-auto pr-0.5">
          {CURRENCIES.filter((c) => {
            const q = currencySearch.trim().toLowerCase();
            if (!q) return true;
            return (
              c.code.toLowerCase().includes(q) ||
              c.label.toLowerCase().includes(q) ||
              c.symbol.toLowerCase().includes(q)
            );
          }).map((c) => {
            const active = effectiveCurrency === c.code;
            return (
              <button
                key={c.code}
                type="button"
                title={`${c.code} (${c.label})`}
                onClick={() => {
                  triggerHaptic('selection');
                  setCurrencyOverride(c.code);
                  setActivePopover(null);
                }}
                className={`h-8 rounded-xl text-xs tabular-nums font-semibold transition ${
                  active
                    ? 'bg-primary text-primary-foreground'
                    : 'border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] text-[#111820] dark:text-[#F1F5F9] hover:border-brand-ink/45'
                }`}
              >
                {c.code}
              </button>
            );
          })}
        </div>
      </FloatingPopover>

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
        <div className="flex items-center gap-2 rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-2.5 py-1.5">
          <Search className="h-3.5 w-3.5 shrink-0 text-[#738291]" />
          <input
            ref={categorySearchRef}
            type="text"
            value={categorySearch}
            onChange={(e) => setCategorySearch(e.target.value)}
            placeholder="Search categories…"
            className="focus-ring-none w-full bg-transparent text-xs text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:outline-none"
          />
        </div>

        <div className="max-h-60 overflow-y-auto space-y-2.5 pr-0.5">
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
                          : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] text-[#111820] dark:text-[#F1F5F9] hover:border-brand-ink/40'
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
                value={inlineCatName}
                onChange={(e) => setInlineCatName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleCreateInlineCategory();
                  }
                }}
                placeholder="New category name"
                className="flex-1 min-h-[32px] rounded-lg border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-2.5 text-xs focus:border-brand-ink focus:outline-none"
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
        <div className="flex items-center gap-2 rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-2.5 py-1.5">
          <Search className="h-3.5 w-3.5 shrink-0 text-[#738291]" />
          <input
            ref={accountSearchRef}
            type="text"
            value={accountSearch}
            onChange={(e) => setAccountSearch(e.target.value)}
            placeholder="Search bank, e-wallet, or card…"
            className="focus-ring-none w-full bg-transparent text-xs text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:outline-none"
          />
        </div>

        <div className="max-h-60 overflow-y-auto space-y-2 pr-0.5">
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
                : 'text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F7F6FC] dark:hover:bg-[#1E1A30]'
            }`}
          >
            <span>{RECURRING_CADENCE_META[key].label}</span>
            {cadence === key && <Check className="h-3.5 w-3.5" />}
          </button>
        ))}
      </FloatingPopover>
    </motion.div>
  );
};
