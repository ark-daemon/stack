import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeftRight,
  Check,
  ChevronDown,
  ChevronRight,
  Hash,
  Repeat,
  Search,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import {AccountLogo} from './AccountLogo';
import {CategoryIcon} from './CategoryIcon';
import {DatePicker} from './DatePicker';
import {FloatingPopover} from './FloatingPopover';
import {useFinance} from '../context/FinanceContext';
import {useToast} from '../context/ToastContext';
import {formatCurrency, formatShortDate} from '../lib/format';
import {convertAmount} from '../lib/fx';
import {triggerHaptic} from '../lib/haptics';
import {buildAccountOptions, parseQuickEntry} from '../lib/quickEntry';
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
  type TransactionType,
} from '../types/finance';

interface QuickEntryModalProps {
  open: boolean;
  defaultScope?: 'mine' | 'together';
  onClose: () => void;
  onOpenManualForm?: () => void;
}

const EXAMPLE_CHIPS: {text: string; hint: string}[] = [
  {text: '378 grab', hint: 'Expense'},
  {text: '+45,000 salary', hint: 'Income'},
  {text: '1.5k sm groceries', hint: '×1,000'},
  {text: '$12.99 spotify', hint: '$ symbol'},
  {text: 'S$8.50 bubble tea', hint: 'Prefixed symbol'},
  {text: '85,000 VND pho', hint: 'ISO currency'},
  {text: '249.75 mcdo last friday', hint: 'Relative date'},
  {text: '850 dentist apr 1', hint: 'Specific date'},
  {text: '5k transfer from GoTyme to GCash', hint: 'Transfer'},
];

const CADENCE_KEYS = Object.keys(RECURRING_CADENCE_META) as RecurringCadence[];

type ActivePopover = 'currency' | 'category' | 'account' | 'toAccount' | 'cadence' | null;

export const QuickEntryModal: React.FC<QuickEntryModalProps> = ({
  open,
  defaultScope = 'mine',
  onClose,
  onOpenManualForm,
}) => {
  const {
    accounts,
    creditCards,
    categories,
    categoryGroups,
    currency,
    fxRates,
    togetherSpace,
    saveTransaction,
  } = useFinance();
  const {showToast} = useToast();

  const [rawInput, setRawInput] = useState('');
  const [typeOverride, setTypeOverride] = useState<TransactionType | null>(null);
  const [currencyOverride, setCurrencyOverride] = useState<CurrencyCode | null>(null);
  const [dateOverride, setDateOverride] = useState<string | null>(null);
  const [categoryIdOverride, setCategoryIdOverride] = useState<string | null>(null);
  const [accountIdOverride, setAccountIdOverride] = useState<string | null>(null);
  const [toAccountIdOverride, setToAccountIdOverride] = useState<string | null>(null);
  const [receivedAmountOverride, setReceivedAmountOverride] = useState<string>('');
  const [extraTagsRaw, setExtraTagsRaw] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [cadence, setCadence] = useState<RecurringCadence>('monthly');
  const [scope, setScope] = useState<'mine' | 'together'>('mine');
  const [activePopover, setActivePopover] = useState<ActivePopover>(null);
  const [categorySearch, setCategorySearch] = useState('');
  const [accountSearch, setAccountSearch] = useState('');
  const [currencySearch, setCurrencySearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [justSaved, setJustSaved] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const categoryBtnRef = useRef<HTMLButtonElement>(null);
  const accountBtnRef = useRef<HTMLButtonElement>(null);
  const toAccountBtnRef = useRef<HTMLButtonElement>(null);
  const cadenceBtnRef = useRef<HTMLButtonElement>(null);
  const categorySearchRef = useRef<HTMLInputElement>(null);
  const accountSearchRef = useRef<HTMLInputElement>(null);

  const {rendered, isDragging, panelRef, panelStyle, backdropStyle, dragHandlers} = useFluidSheet({
    open,
    onClose,
    fallbackSelector: '[data-trigger="quick-entry"]',
    enableDrag: true,
    pushBackCanvas: true,
  });

  useEffect(() => {
    if (!open) return;
    setRawInput('');
    setTypeOverride(null);
    setCurrencyOverride(null);
    setDateOverride(null);
    setCategoryIdOverride(null);
    setAccountIdOverride(null);
    setToAccountIdOverride(null);
    setReceivedAmountOverride('');
    setExtraTagsRaw('');
    setIsRecurring(false);
    setCadence('monthly');
    setScope(defaultScope === 'together' && togetherSpace ? 'together' : 'mine');
    setActivePopover(null);
    setCategorySearch('');
    setAccountSearch('');
    setCurrencySearch('');
    setError('');
    setJustSaved(false);
    const t = setTimeout(() => inputRef.current?.focus(), 30);
    return () => clearTimeout(t);
  }, [open, defaultScope, togetherSpace]);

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
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose, activePopover]);

  useEffect(() => {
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

  const parsed = useMemo(
    () => parseQuickEntry(rawInput, accounts, categories, currency, creditCards),
    [rawInput, accounts, categories, currency, creditCards]
  );

  // Reset per-parse overrides when input is cleared
  useEffect(() => {
    if (!rawInput.trim()) {
      setTypeOverride(null);
      setCurrencyOverride(null);
      setDateOverride(null);
      setCategoryIdOverride(null);
      setAccountIdOverride(null);
      setToAccountIdOverride(null);
      setReceivedAmountOverride('');
      setActivePopover(null);
    }
  }, [rawInput]);

  const effectiveType: TransactionType = typeOverride ?? parsed.type;
  const effectiveCurrency: CurrencyCode = currencyOverride ?? parsed.currency;
  const effectiveDate = dateOverride ?? parsed.date;

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.categoryType !== 'income'),
    [categories]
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

  const effectiveTags = useMemo(() => {
    const manual = extraTagsRaw
      .split(/[\s,]+/)
      .map((t) => t.replace(/^#/, '').trim().toLowerCase())
      .filter(Boolean);
    return Array.from(new Set([...parsed.tags, ...manual])).slice(0, LIMITS.MAX_TAGS);
  }, [parsed.tags, extraTagsRaw]);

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
      const parsedReceived = parseFloat(receivedAmountOverride);
      const finalToAmount =
        effectiveType === 'transfer'
          ? Number.isFinite(parsedReceived) && parsedReceived > 0
            ? parsedReceived
            : computedConvertedToAmount || parsed.amount
          : undefined;

      await saveTransaction({
        type: effectiveType,
        amount: parsed.amount,
        currency: effectiveCurrency,
        categoryId:
          effectiveType === 'transfer'
            ? 'transfer'
            : effectiveCategory?.id ?? (effectiveType === 'income' ? 'income' : 'general'),
        categoryName:
          effectiveType === 'transfer'
            ? 'Transfer'
            : effectiveCategory?.name ??
              (effectiveType === 'income' ? 'Salary & Income' : parsed.inferredCategoryLabel),
        merchant:
          effectiveType === 'transfer' && effectiveFromAccount && effectiveToAccount
            ? effectiveToAccount.isCreditCard
              ? `Card Payment · ${effectiveFromAccount.name} → ${effectiveToAccount.name}`
              : `Transfer ${effectiveFromAccount.name} → ${effectiveToAccount.name}`
            : parsed.merchant,
        note: '',
        date: effectiveDate,
        accountId: effectiveFromAccount?.id,
        accountName: effectiveFromAccount?.name,
        toAccountId: effectiveType === 'transfer' ? effectiveToAccount?.id : undefined,
        toAccountName: effectiveType === 'transfer' ? effectiveToAccount?.name : undefined,
        toAmount: finalToAmount,
        toCurrency: effectiveType === 'transfer' ? effectiveToAccount?.currency : undefined,
        tags: effectiveTags,
        scope: togetherSpace ? scope : 'mine',
        recurringCadence: effectiveType !== 'transfer' && isRecurring ? cadence : undefined,
      });

      setJustSaved(true);
      showToast(
        effectiveType === 'transfer' && effectiveFromAccount && effectiveToAccount
          ? effectiveToAccount.isCreditCard
            ? `Paid ${formatCurrency(parsed.amount, effectiveCurrency)} to ${effectiveToAccount.name}`
            : `Transferred ${formatCurrency(parsed.amount, effectiveCurrency)} · ${effectiveFromAccount.name} → ${effectiveToAccount.name}`
          : `Logged ${formatCurrency(parsed.amount, effectiveCurrency)} · ${parsed.merchant}`,
        {tone: 'success'}
      );
      setTimeout(() => {
        onClose();
      }, 240);
    } catch {
      setError('Could not save transaction. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (!rendered) return null;

  const hasContent = rawInput.trim().length > 0;
  const showPreview = parsed.valid;
  const effectiveCatMeta = effectiveCategory
    ? CATEGORY_COLOR_META[effectiveCategory.color] ?? CATEGORY_COLOR_META.sage
    : CATEGORY_COLOR_META.sage;

  return (
    <motion.div
      style={backdropStyle}
      className={`fixed inset-0 z-50 flex items-end sm:items-start justify-center glass-backdrop sm:pt-20 px-0 sm:px-4 ${
        open ? '' : 'pointer-events-none'
      }`}
      onClick={() => {
        if (open) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Quick Entry"
    >
      <motion.div
        ref={panelRef}
        style={panelStyle}
        className="w-full sm:max-w-[540px] max-h-[92dvh] flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[#14121F] border border-[#111820]/[0.07] dark:border-white/[0.08] glass-sheet overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 1:1 Pointer-captured drag-to-dismiss header zone */}
        <div
          {...dragHandlers}
          className={`shrink-0 select-none touch-none bg-white/88 dark:bg-[#14121F]/88 backdrop-blur-md ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab sm:cursor-default'
          }`}
        >
          <div className="pt-2.5 pb-1 sm:hidden flex justify-center">
            <div
              className={`h-1.5 w-10 origin-center rounded-full transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                isDragging
                  ? 'scale-x-[1.2] bg-[#A78BFA] dark:bg-[#6D56B8]'
                  : 'scale-x-100 bg-[#D5D1E4] dark:bg-[#383350]'
              }`}
            />
          </div>

          <div className="flex items-center justify-between px-4 sm:px-5 pt-2 sm:pt-4 pb-3 border-b border-[#111820]/[0.06] dark:border-white/[0.06]">
            <div className="flex items-center gap-2.5">
              <span className="icon-squircle flex h-7 w-7 items-center justify-center rounded-xl bg-[#FDF4E5] dark:bg-[#2F2312] text-[#B87318] dark:text-[#F0B95B]">
                <Zap className="h-3.5 w-3.5" />
              </span>
              <span className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                Quick Entry
              </span>
              <kbd className="hidden sm:inline-flex items-center justify-center rounded-md border border-[#E2E0EC] dark:border-[#262338] bg-[#F7F7FA] dark:bg-[#0F0D18] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                N
              </kbd>
            </div>
            <div className="flex items-center gap-1">
              {onOpenManualForm && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenManualForm();
                  }}
                  className="min-h-[40px] rounded-xl px-3 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] active:scale-[0.97] transition whitespace-nowrap"
                >
                  Full form
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close quick entry"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-[#4E5D6C] hover:bg-[#F1F0F6] dark:text-[#9AA8B6] dark:hover:bg-[#1C192B] active:scale-[0.95] transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Natural language form: pinned input + scrollable middle + sticky CTA */}
        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
          <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[#111820]/[0.06] dark:border-white/[0.06] bg-[#F8F7FC]/60 dark:bg-[#0F0D18]/60 shrink-0">
            <input
              ref={inputRef}
              type="text"
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              placeholder="378 grab yesterday or +5k salary"
              autoComplete="off"
              className="focus-ring-none w-full bg-transparent text-base sm:text-lg font-medium text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#94A3B3] dark:placeholder:text-[#526273] focus:outline-none"
            />
          </div>

          {/* Empty state: Try these examples */}
          {!showPreview ? (
            <div className="overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3">
              <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F]">
                {hasContent ? 'Keep typing an amount & merchant…' : 'Tap an example to try'}
              </p>
              <div className="flex sm:flex-wrap gap-2 overflow-x-auto sm:overflow-visible no-scrollbar scroll-fade-right sm:scroll-fade-none -mx-4 px-4 pr-8 sm:mx-0 sm:px-0 pb-1">
                {EXAMPLE_CHIPS.map((chip) => (
                  <button
                    key={chip.text}
                    type="button"
                    onClick={() => {
                      setRawInput(chip.text);
                      inputRef.current?.focus();
                    }}
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-3.5 py-2 text-xs hover:border-[#5B3FD1]/50 hover:bg-[#F3F0FF]/70 dark:hover:bg-[#221B3D]/70 active:scale-[0.98] transition text-left whitespace-nowrap"
                  >
                    <span className="font-mono font-medium text-[#111820] dark:text-[#F1F5F9]">
                      {chip.text}
                    </span>
                    <span className="text-[11px] text-[#738291] dark:text-[#6E7E8F]">
                      {chip.hint}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              <div className="overflow-y-auto overscroll-contain flex-1 min-h-0 px-4 sm:px-5 py-4 space-y-4">
                {/* Type indicator & currency disambiguator row */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('selection');
                          setActivePopover(null);
                          setTypeOverride(
                            effectiveType === 'expense'
                              ? 'income'
                              : effectiveType === 'income'
                                ? 'transfer'
                                : 'expense'
                          );
                        }}
                        title="Tap to switch transaction type"
                        className={`inline-flex min-h-[38px] sm:min-h-[32px] items-center gap-1.5 rounded-full px-3.5 text-xs font-medium ${
                          effectiveType === 'income'
                            ? 'bg-[#EAF5F0] dark:bg-[#132C23] text-[#1F7A5A] dark:text-[#4ADEA8]'
                            : effectiveType === 'transfer'
                              ? 'bg-[#EBF3FB] dark:bg-[#16293B] text-[#2563A8] dark:text-[#75B4F8]'
                              : 'bg-[#FDECEF] dark:bg-[#351820] text-[#C84050] dark:text-[#F87D8A]'
                        }`}
                      >
                        {effectiveType === 'income' ? (
                          <TrendingUp className="h-3.5 w-3.5" />
                        ) : effectiveType === 'transfer' ? (
                          <ArrowLeftRight className="h-3.5 w-3.5" />
                        ) : (
                          <TrendingDown className="h-3.5 w-3.5" />
                        )}
                        {effectiveType === 'income'
                          ? 'Income'
                          : effectiveType === 'transfer'
                            ? 'Transfer'
                            : 'Expense'}
                      </button>

                      {/* Currency switcher */}
                      <button
                        type="button"
                        onClick={() => togglePopover('currency')}
                        aria-expanded={activePopover === 'currency'}
                        className={`inline-flex min-h-[38px] sm:min-h-[32px] items-center gap-1 rounded-full border px-3 text-xs font-mono font-medium ${
                          activePopover === 'currency'
                            ? 'border-[#5B3FD1] bg-[#F3F0FF] dark:bg-[#221B3D] text-[#5B3FD1] dark:text-[#A78BFA]'
                            : parsed.currencyAmbiguous && !currencyOverride
                              ? 'border-[#B87318]/50 bg-[#FDF4E5] dark:bg-[#2F2312] text-[#B87318] dark:text-[#F0B95B]'
                              : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] text-[#4E5D6C] dark:text-[#9AA8B6]'
                        }`}
                      >
                        {effectiveCurrency}
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform duration-200 ${
                            activePopover === 'currency' ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    </div>

                    {/* Space scope switch when user belongs to a space */}
                    {togetherSpace && (
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('selection');
                          setScope((s) => (s === 'mine' ? 'together' : 'mine'));
                        }}
                        className={`inline-flex min-h-[38px] sm:min-h-[32px] items-center gap-1.5 rounded-full border px-3 text-xs font-medium ${
                          scope === 'together'
                            ? 'border-[#5B3FD1]/40 bg-[#F3F0FF] dark:bg-[#221B3D] text-[#5B3FD1] dark:text-[#A78BFA]'
                            : 'border-[#E2E0EC] dark:border-[#262338] text-[#4E5D6C] dark:text-[#9AA8B6]'
                        }`}
                      >
                        <Users className="h-3.5 w-3.5" />
                        {scope === 'together' ? togetherSpace.name : 'Private'}
                      </button>
                    )}
                  </div>

                  {/* Inline currency picker tray */}
                  <AnimatePresence initial={false}>
                    {activePopover === 'currency' && (
                      <motion.div
                        key="currency-tray"
                        initial={{opacity: 0, height: 0, scale: 0.97}}
                        animate={{opacity: 1, height: 'auto', scale: 1}}
                        exit={{opacity: 0, height: 0, scale: 0.97}}
                        transition={{duration: 0.16, ease: [0.16, 1, 0.3, 1]}}
                        style={{transformOrigin: 'top left'}}
                        className="overflow-hidden"
                      >
                        <div className="surface-recessed rounded-2xl p-2.5 space-y-2">
                          {parsed.currencyAmbiguous && (
                            <div>
                              <p className="px-1 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#6E7E8F]">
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
                                      className={`min-h-[38px] rounded-xl px-2 text-xs font-mono font-medium transition ${
                                        active
                                          ? 'bg-[#5B3FD1] text-white'
                                          : 'bg-white dark:bg-[#14121F] text-[#111820] dark:text-[#F1F5F9] border border-[#E2E0EC] dark:border-[#262338]'
                                      }`}
                                    >
                                      {c.code}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                          <div>
                            <div className="flex items-center justify-between gap-2 px-1 pb-1.5">
                              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#57536E] dark:text-[#8E9EAE]">
                                All World Currencies ({CURRENCIES.length})
                              </p>
                            </div>
                            <input
                              type="search"
                              aria-label="Search currency"
                              value={currencySearch}
                              onChange={(e) => setCurrencySearch(e.target.value)}
                              placeholder="Search code or country (e.g. CHF, INR, Peso)…"
                              className="mb-2 w-full min-h-[36px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] px-3 text-xs text-[#111820] dark:text-[#F1F5F9] placeholder-[#6B6682] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20"
                            />
                            <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5 max-h-44 overflow-y-auto">
                              {CURRENCIES.filter((c) => {
                                const q = currencySearch.trim().toLowerCase();
                                if (!q) return true;
                                return (
                                  c.code.toLowerCase().includes(q) ||
                                  c.label.toLowerCase().includes(q)
                                );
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
                                    className={`min-h-[38px] rounded-xl px-2 text-xs font-mono font-medium transition ${
                                      active
                                        ? 'bg-[#5B3FD1] text-white'
                                        : 'bg-white dark:bg-[#14121F] text-[#111820] dark:text-[#F1F5F9] border border-[#E2E0EC] dark:border-[#262338] hover:border-[#5B3FD1]/50'
                                    }`}
                                  >
                                    {c.code}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Large live parsed amount & merchant */}
                <div>
                  <p
                    className={`font-mono text-2xl sm:text-3xl font-semibold tabular-nums tracking-[-0.03em] ${
                      effectiveType === 'income'
                        ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                        : effectiveType === 'transfer'
                          ? 'text-[#111820] dark:text-[#F1F5F9]'
                          : 'text-[#C84050] dark:text-[#F87D8A]'
                    }`}
                  >
                    {effectiveType === 'expense' ? '−' : effectiveType === 'income' ? '+' : ''}
                    {formatCurrency(parsed.amount, effectiveCurrency)}
                  </p>
                  <p className="mt-0.5 text-sm font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                    {effectiveType === 'transfer' && effectiveFromAccount && effectiveToAccount
                      ? effectiveToAccount.isCreditCard
                        ? `Card Payment · ${effectiveFromAccount.name} → ${effectiveToAccount.name}`
                        : `${effectiveFromAccount.name} → ${effectiveToAccount.name}`
                      : parsed.merchant}
                  </p>
                  {effectiveCurrency !== currency && (
                    <p className="mt-0.5 font-mono text-xs tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                      ≈{' '}
                      {formatCurrency(
                        convertAmount(parsed.amount, effectiveCurrency, currency, fxRates),
                        currency
                      )}
                    </p>
                  )}
                </div>

                {/* Picker Cards Row (Floating Popovers, zero layout jump, zero OS chrome) */}
                <div className="space-y-2.5">
                  {effectiveType === 'transfer' ? (
                    <div className="grid grid-cols-2 sm:grid-cols-[0.95fr_1.15fr_1.15fr] gap-2">
                      <DatePicker
                        variant="card"
                        value={effectiveDate}
                        onChange={(nextIso) => setDateOverride(nextIso)}
                        onOpenChange={(isOpen) => {
                          if (isOpen) setActivePopover(null);
                        }}
                        className="col-span-2 sm:col-span-1"
                      />

                      <button
                        ref={accountBtnRef}
                        type="button"
                        onClick={() => togglePopover('account')}
                        aria-expanded={activePopover === 'account'}
                        className={`flex items-center gap-2 min-w-0 text-left rounded-2xl border px-3 py-2 transition ${
                          activePopover === 'account'
                            ? 'border-[#5B3FD1] bg-[#F3F0FF]/65 dark:bg-[#221B3D]/60 ring-2 ring-[#5B3FD1]/20'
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
                          <span className="mt-0.5 block truncate text-xs font-medium text-[#111820] dark:text-[#F1F5F9]">
                            {effectiveFromAccount ? effectiveFromAccount.name : 'Select'}
                          </span>
                        </span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 shrink-0 text-[#738291] transition-transform duration-150 ${
                            activePopover === 'account' ? 'rotate-180 text-[#5B3FD1] dark:text-[#A78BFA]' : ''
                          }`}
                        />
                      </button>

                      <button
                        ref={toAccountBtnRef}
                        type="button"
                        onClick={() => togglePopover('toAccount')}
                        aria-expanded={activePopover === 'toAccount'}
                        className={`flex items-center gap-2 min-w-0 text-left rounded-2xl border px-3 py-2 transition ${
                          activePopover === 'toAccount'
                            ? 'border-[#5B3FD1] bg-[#F3F0FF]/65 dark:bg-[#221B3D]/60 ring-2 ring-[#5B3FD1]/20'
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
                          <span className="mt-0.5 block truncate text-xs font-medium text-[#111820] dark:text-[#F1F5F9]">
                            {effectiveToAccount ? effectiveToAccount.name : 'Select'}
                          </span>
                        </span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 shrink-0 text-[#738291] transition-transform duration-150 ${
                            activePopover === 'toAccount' ? 'rotate-180 text-[#5B3FD1] dark:text-[#A78BFA]' : ''
                          }`}
                        />
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-[0.88fr_1.34fr_1.12fr] gap-2">
                      <DatePicker
                        variant="card"
                        value={effectiveDate}
                        onChange={(nextIso) => setDateOverride(nextIso)}
                        onOpenChange={(isOpen) => {
                          if (isOpen) setActivePopover(null);
                        }}
                        className="col-span-2 sm:col-span-1"
                      />

                      <button
                        ref={categoryBtnRef}
                        type="button"
                        onClick={() => togglePopover('category')}
                        aria-expanded={activePopover === 'category'}
                        className={`flex items-center gap-2 min-w-0 text-left rounded-2xl border px-3 py-2 transition ${
                          activePopover === 'category'
                            ? 'border-[#5B3FD1] bg-[#F3F0FF]/65 dark:bg-[#221B3D]/60 ring-2 ring-[#5B3FD1]/20'
                            : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] hover:border-[#C5C0DA] dark:hover:border-[#3A3554]'
                        }`}
                      >
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${effectiveCatMeta.bg} ${effectiveCatMeta.text}`}
                        >
                          <CategoryIcon
                            icon={effectiveCategory?.icon ?? 'layers'}
                            className="h-3.5 w-3.5"
                          />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[10px] font-medium leading-tight text-[#738291] dark:text-[#6E7E8F]">
                            Category
                          </span>
                          <span className="mt-0.5 block truncate text-xs font-medium text-[#111820] dark:text-[#F1F5F9]">
                            {effectiveCategory?.name ??
                              (effectiveType === 'income' ? 'Salary & Income' : 'General')}
                          </span>
                        </span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 shrink-0 text-[#738291] transition-transform duration-150 ${
                            activePopover === 'category' ? 'rotate-180 text-[#5B3FD1] dark:text-[#A78BFA]' : ''
                          }`}
                        />
                      </button>

                      <button
                        ref={accountBtnRef}
                        type="button"
                        onClick={() => togglePopover('account')}
                        aria-expanded={activePopover === 'account'}
                        className={`flex items-center gap-2 min-w-0 text-left rounded-2xl border px-3 py-2 transition ${
                          activePopover === 'account'
                            ? 'border-[#5B3FD1] bg-[#F3F0FF]/65 dark:bg-[#221B3D]/60 ring-2 ring-[#5B3FD1]/20'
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
                          <span className="block text-[10px] font-medium leading-tight text-[#738291] dark:text-[#6E7E8F]">
                            {effectiveFromAccount?.isCreditCard ? 'Credit Card' : 'Account'}
                          </span>
                          <span className="mt-0.5 block truncate text-xs font-medium text-[#111820] dark:text-[#F1F5F9]">
                            {effectiveFromAccount ? effectiveFromAccount.name : 'No account'}
                          </span>
                        </span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 shrink-0 text-[#738291] transition-transform duration-150 ${
                            activePopover === 'account' ? 'rotate-180 text-[#5B3FD1] dark:text-[#A78BFA]' : ''
                          }`}
                        />
                      </button>
                    </div>
                  )}

                  {effectiveType === 'transfer' && isCrossCurrencyTransfer && effectiveToAccount && (
                    <div className="rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-3.5 py-2.5 focus-within:border-[#5B3FD1] focus-within:ring-2 focus-within:ring-[#5B3FD1]/20 transition">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                          Received in {effectiveToAccount.currency}
                        </span>
                        <span className="font-mono text-[11px] text-[#738291] dark:text-[#6E7E8F]">
                          Auto FX:{' '}
                          {formatCurrency(computedConvertedToAmount, effectiveToAccount.currency)}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <span className="font-mono text-sm text-[#738291] dark:text-[#6E7E8F]">
                          {toCurrencyMeta?.symbol ?? effectiveToAccount.currency}
                        </span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={receivedAmountOverride}
                          onChange={(e) => setReceivedAmountOverride(e.target.value)}
                          placeholder={String(computedConvertedToAmount)}
                          className="focus-ring-none w-full bg-transparent font-mono text-sm font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:outline-none"
                        />
                      </div>
                      <p className="mt-1 text-[11px] text-[#738291] dark:text-[#6E7E8F]">
                        Edit if your bank applied a different exchange rate or fee ({currencyMeta?.code}{' '}
                        → {effectiveToAccount.currency}).
                      </p>
                    </div>
                  )}
                </div>

                {/* Tags input */}
                <div className="flex items-center gap-2 rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-3.5 py-2.5 focus-within:border-[#5B3FD1] focus-within:ring-2 focus-within:ring-[#5B3FD1]/20 transition">
                  <Hash className="h-3.5 w-3.5 shrink-0 text-[#738291] dark:text-[#6E7E8F]" />
                  <input
                    type="text"
                    value={extraTagsRaw}
                    onChange={(e) => setExtraTagsRaw(e.target.value)}
                    placeholder="Add tags (e.g. #vietnam2026 #date)"
                    className="focus-ring-none flex-1 bg-transparent text-xs font-mono text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:outline-none"
                  />
                  {parsed.tags.length > 0 && (
                    <span className="text-[11px] font-mono text-[#5B3FD1] dark:text-[#A78BFA]">
                      {parsed.tags.map((t) => `#${t}`).join(' ')}
                    </span>
                  )}
                </div>

                {/* Recurring toggle + full-width Cadence trigger */}
                {effectiveType !== 'transfer' && (
                  <div className="space-y-2.5">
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
                      className={`no-press w-full min-h-[46px] rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition ${
                        isRecurring
                          ? 'border-[#5B3FD1]/60 bg-[#F3F0FF]/60 dark:bg-[#221B3D]/50'
                          : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] hover:border-[#C5C0DA] dark:hover:border-[#3A3554]'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs font-medium text-[#111820] dark:text-[#F1F5F9] min-w-0">
                        <Repeat
                          className={`h-3.5 w-3.5 shrink-0 ${
                            isRecurring
                              ? 'text-[#5B3FD1] dark:text-[#A78BFA]'
                              : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                          }`}
                        />
                        <span>Recurring</span>
                        {isRecurring && (
                          <span className="text-[11px] text-[#738291] dark:text-[#6E7E8F] truncate">
                            · Next after {formatShortDate(effectiveDate)}
                          </span>
                        )}
                      </div>
                      <span
                        aria-hidden="true"
                        className={`relative inline-flex h-6 w-10 shrink-0 items-center justify-start rounded-full p-1 transition-colors duration-200 ${
                          isRecurring
                            ? 'bg-[#5B3FD1]'
                            : 'bg-[#D2CFE0] dark:bg-[#312D46]'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] ${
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
                          transition={{duration: 0.16, ease: 'easeOut'}}
                          style={{transformOrigin: 'top center'}}
                          className="overflow-hidden"
                        >
                          <div className="space-y-1.5 pt-0.5">
                            <span className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                              Cadence
                            </span>
                            <button
                              ref={cadenceBtnRef}
                              type="button"
                              onClick={() => togglePopover('cadence')}
                              aria-expanded={activePopover === 'cadence'}
                              className={`w-full min-h-[44px] flex items-center justify-between gap-2 rounded-2xl border px-3.5 text-xs font-medium transition ${
                                activePopover === 'cadence'
                                  ? 'border-[#5B3FD1] ring-2 ring-[#5B3FD1]/20 bg-white dark:bg-[#0F0D18] text-[#111820] dark:text-[#F1F5F9]'
                                  : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] text-[#111820] dark:text-[#F1F5F9] hover:border-[#C5C0DA] dark:hover:border-[#3A3554]'
                              }`}
                            >
                              <span>{RECURRING_CADENCE_META[cadence].label}</span>
                              <ChevronDown
                                className={`h-4 w-4 text-[#738291] transition-transform duration-150 ${
                                  activePopover === 'cadence'
                                    ? 'rotate-180 text-[#5B3FD1] dark:text-[#A78BFA]'
                                    : ''
                                }`}
                              />
                            </button>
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

              {/* Sticky Bottom CTA Footer */}
              <div className="shrink-0 border-t border-[#111820]/[0.06] dark:border-white/[0.06] bg-white/92 dark:bg-[#14121F]/92 backdrop-blur-md px-4 sm:px-5 py-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-3">
                <span className="hidden sm:inline text-[11px] text-[#738291] dark:text-[#6E7E8F]">
                  Press <kbd className="font-mono">Enter</kbd> to save
                </span>
                <button
                  type="submit"
                  disabled={saving || justSaved}
                  className={`w-full sm:w-auto inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl px-5 text-sm font-medium text-white active:scale-[0.98] transition-colors ${
                    justSaved
                      ? 'bg-[#1F7A5A] dark:bg-[#22956C] shadow-sm'
                      : 'btn-primary disabled:opacity-60'
                  }`}
                >
                  {justSaved ? (
                    <motion.span
                      initial={{scale: 0.72, opacity: 0}}
                      animate={{scale: 1, opacity: 1}}
                      transition={{type: 'spring', stiffness: 520, damping: 24}}
                      className="inline-flex items-center gap-1.5"
                    >
                      <Check className="h-4 w-4 stroke-[2.5]" />
                      <span>Saved</span>
                    </motion.span>
                  ) : saving ? (
                    'Saving…'
                  ) : (
                    <>
                      Add Transaction
                      <ChevronRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </form>
      </motion.div>

      {/* Floating Searchable Category Popover */}
      <FloatingPopover
        open={activePopover === 'category'}
        anchorRef={categoryBtnRef}
        onClose={() => setActivePopover(null)}
        align="left"
        minWidth={248}
        maxWidth={290}
        className="p-2"
      >
        <div className="flex items-center gap-2 rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-2.5 py-2 focus-within:border-[#5B3FD1] focus-within:ring-2 focus-within:ring-[#5B3FD1]/20 transition">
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
          {groupedCategories.length === 0 ? (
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
                          ? 'bg-[#F3F0FF] dark:bg-[#221B3D] text-[#5B3FD1] dark:text-[#A78BFA]'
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
      </FloatingPopover>

      {/* Floating Searchable Account / Transfer Popover */}
      <FloatingPopover
        open={activePopover === 'account' || activePopover === 'toAccount'}
        anchorRef={activePopover === 'toAccount' ? toAccountBtnRef : accountBtnRef}
        onClose={() => setActivePopover(null)}
        align="right"
        minWidth={248}
        maxWidth={290}
        className="p-2"
      >
        <div className="flex items-center gap-2 rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-2.5 py-2 focus-within:border-[#5B3FD1] focus-within:ring-2 focus-within:ring-[#5B3FD1]/20 transition">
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
                  ? 'bg-[#F3F0FF] dark:bg-[#221B3D] text-[#5B3FD1] dark:text-[#A78BFA]'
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
                        ? 'bg-[#F3F0FF] dark:bg-[#221B3D] text-[#5B3FD1] dark:text-[#A78BFA]'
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
                      <span className="font-mono text-[10px] text-[#738291] dark:text-[#6E7E8F]">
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
                        ? 'bg-[#F3F0FF] dark:bg-[#221B3D] text-[#5B3FD1] dark:text-[#A78BFA]'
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
                      <span className="font-mono text-[10px] text-[#738291] dark:text-[#6E7E8F]">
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
                        ? 'bg-[#F3F0FF] dark:bg-[#221B3D] text-[#5B3FD1] dark:text-[#A78BFA]'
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
                      <span className="font-mono text-[10px] text-[#738291] dark:text-[#6E7E8F]">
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
        align="match"
        minWidth={220}
        maxWidth={500}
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
                    ? 'bg-[#F3F0FF] dark:bg-[#221B3D] text-[#5B3FD1] dark:text-[#A78BFA]'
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
