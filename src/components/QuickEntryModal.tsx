import React, {useDeferredValue, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowLeftRight,
  ArrowRight,
  Calendar as CalendarIcon,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  FileText,
  Gift,
  Image as ImageIcon,
  Loader2,
  Mic,
  Play,
  Plus,
  Repeat,
  Search,
  SlidersHorizontal,
  Sparkles,
  Square,
  Tag,
  Trash2,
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
import {ReceiptLightbox, type ReceiptLightboxTarget} from './ReceiptLightbox';
import {readBreakUiModeFromUrl} from '../lib/breakUiFixtures';
import {
  buildReceiptStoragePath,
  compressReceiptImage,
  formatReceiptBytes,
  ReceiptCompressionError,
  type ReceiptMimeType,
} from '../lib/receiptImage';
import {
  deleteReceiptObjects,
  resolveReceiptUrl,
  uploadReceiptBlob,
} from '../lib/receiptStorage';
import {isSupabaseConfigured} from '../lib/supabase';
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
  formatTimeLabel,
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
import {hapticDismiss, hapticError, hapticSuccess, hapticTap, triggerHaptic} from '../lib/haptics';
import {rankFrequentHabits} from '../lib/frequentHabits';
import {useVoiceLog} from '../lib/voiceLog';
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
  type Transaction,
  type TransactionType,
} from '../types/finance';

interface QuickEntryModalProps {
  open: boolean;
  instant?: boolean;
  editing?: Transaction | null;
  defaultScope?: 'mine' | 'together';
  defaultType?: TransactionType;
  defaultAccountId?: string;
  defaultTransferToAccountId?: string;
  defaultAmount?: number;
  defaultCurrency?: CurrencyCode;
  autoStartVoice?: boolean;
  onClose: () => void;
  onOpenManageRoutines?: () => void;
}

interface QuickChip {
  id?: string;
  text: string;
  label: string;
  toLabel?: string;
  categoryId?: string;
  accountId?: string;
  toAccountId?: string;
  currency?: CurrencyCode;
  isLearned?: boolean;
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

type ActivePopover = 'space' | 'tags' | 'currency' | 'category' | 'account' | 'toAccount' | 'cadence' | null;

const PAYMENT_METHOD_CHIPS: {id: 'qr' | 'card' | 'transfer'; label: string}[] = [
  {id: 'qr', label: 'QR'},
  {id: 'card', label: 'Card'},
  {id: 'transfer', label: 'Transfer'},
];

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
    onClose: () => {
      hapticDismiss();
      props.onClose();
    },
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
  editing = null,
  defaultScope = 'mine',
  defaultType,
  defaultAccountId,
  defaultTransferToAccountId,
  defaultAmount,
  defaultCurrency,
  autoStartVoice = false,
  onClose,
  onOpenManageRoutines,
  sheet,
}) => {
  const {user, profile, spaces, isPublicDemo} = useFinanceAuth();
  const {currency, fxRates, togetherSpace} = useFinanceUI();
  const {accounts, creditCards, categories, categoryGroups, transactions} = useFinanceLedger();
  const {privacyMode} = usePrivacyMode();
  const {
    setActiveSpace,
    saveTransaction,
    deleteTransaction,
    restoreTransaction,
    saveCategory,
    updatePreferences,
    logRoutinePreset,
  } = useFinanceActions();
  const prefersReduced = useReducedMotion();

  const initialDraft = useMemo(() => (editing ? null : readQuickEntryDraft()), [editing]);
  const isReadOnlyMemberTx = Boolean(editing && user && editing.ownerId !== user.uid);

  const [rawInput, setRawInput] = useState(() => initialDraft?.rawInput ?? '');
  const [amountFocused, setAmountFocused] = useState(false);
  const [typeOverride, setTypeOverride] = useState<TransactionType | null>(
    () => initialDraft?.typeOverride ?? defaultType ?? null
  );
  const [currencyOverride, setCurrencyOverride] = useState<CurrencyCode | null>(
    () => initialDraft?.currencyOverride ?? defaultCurrency ?? null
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
  const [paymentMethod, setPaymentMethod] = useState<'qr' | 'card' | 'transfer' | null>(null);
  const [cashbackMode, setCashbackMode] = useState<'percent' | 'fixed'>('percent');
  const [cashbackRaw, setCashbackRaw] = useState<string>('');
  const [cashbackAccountId, setCashbackAccountId] = useState<string>('');
  const [extraTagsRaw, setExtraTagsRaw] = useState('');
  const [newTagInput, setNewTagInput] = useState('');
  const [noteInput, setNoteInput] = useState(() => initialDraft?.noteInput ?? '');
  const [moreOptionsOpen, setMoreOptionsOpen] = useState(false);
  const [stagedReceipt, setStagedReceipt] = useState<{
    blob: Blob;
    previewUrl: string;
    bytes: number;
    mime: ReceiptMimeType;
    ext: 'webp' | 'jpg';
  } | null>(null);
  const [existingReceipt, setExistingReceipt] = useState<{
    path: string;
    bytes?: number;
    mime?: string;
  } | null>(() =>
    editing?.receiptPath
      ? {
          path: editing.receiptPath,
          bytes: editing.receiptBytes,
          mime: editing.receiptMime,
        }
      : null
  );
  const [existingReceiptUrl, setExistingReceiptUrl] = useState<string | null>(null);
  const [receiptRemoved, setReceiptRemoved] = useState(false);
  const [receiptCompressing, setReceiptCompressing] = useState(false);
  const [receiptError, setReceiptError] = useState('');
  const [receiptPreviewTarget, setReceiptPreviewTarget] = useState<ReceiptLightboxTarget | null>(
    null
  );
  const galleryFileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraFileInputRef = useRef<HTMLInputElement | null>(null);
  const stagedReceiptUrlRef = useRef<string | null>(null);
  const useSupabaseReceipts = Boolean(
    isSupabaseConfigured && user && !isPublicDemo && !readBreakUiModeFromUrl()
  );

  useEffect(() => {
    const prevUrl = stagedReceiptUrlRef.current;
    const nextUrl = stagedReceipt?.previewUrl ?? null;
    if (prevUrl && prevUrl !== nextUrl) {
      try {
        URL.revokeObjectURL(prevUrl);
      } catch {
        // ignore revoke errors
      }
    }
    stagedReceiptUrlRef.current = nextUrl;
  }, [stagedReceipt]);

  useEffect(() => {
    return () => {
      if (stagedReceiptUrlRef.current) {
        try {
          URL.revokeObjectURL(stagedReceiptUrlRef.current);
        } catch {
          // ignore
        }
        stagedReceiptUrlRef.current = null;
      }
    };
  }, []);

  // Lazily resolve existing receipt thumbnail URL ONLY when More options is expanded
  useEffect(() => {
    if (!open || !moreOptionsOpen || stagedReceipt || receiptRemoved || !existingReceipt?.path) {
      return;
    }
    let cancelled = false;
    void resolveReceiptUrl({
      path: existingReceipt.path,
      useSupabase: useSupabaseReceipts,
    }).then((url) => {
      if (!cancelled) setExistingReceiptUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [open, moreOptionsOpen, stagedReceipt, receiptRemoved, existingReceipt?.path, useSupabaseReceipts]);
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
  const amountBlurTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (amountBlurTimerRef.current !== null) {
        window.clearTimeout(amountBlurTimerRef.current);
      }
    };
  }, []);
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
    vv.addEventListener('scroll', scheduleSync, {passive: true});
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
  const tagsBtnRef = useRef<HTMLButtonElement>(null);
  const currencyBtnRef = useRef<HTMLButtonElement>(null);
  const categoryBtnRef = useRef<HTMLButtonElement>(null);
  const accountBtnRef = useRef<HTMLButtonElement>(null);
  const toAccountBtnRef = useRef<HTMLButtonElement>(null);
  const cadenceBtnRef = useRef<HTMLButtonElement>(null);
  const categorySearchRef = useRef<HTMLInputElement>(null);
  const accountSearchRef = useRef<HTMLInputElement>(null);
  const tagInputRef = useRef<HTMLInputElement>(null);
  const lastParsedCurrencyRef = useRef<CurrencyCode | null>(null);

  const {isDragging, panelRef, scrollBodyRef, panelStyle, backdropStyle, dragHandlers} = sheet;

  const voice = useVoiceLog({
    onTranscript: (transcript) => {
      setRawInput(transcript);
    },
  });

  // Stop voice capture cleanly when composer closes
  useEffect(() => {
    if (!open && voice.isListening) {
      voice.stop();
    }
  }, [open, voice]);

  // Android ?action=voice shortcut: attempt immediate speech capture or surface mic control cleanly
  const autoVoiceAttemptedRef = useRef(false);
  useEffect(() => {
    if (!open) {
      autoVoiceAttemptedRef.current = false;
      return;
    }
    if (!autoStartVoice || autoVoiceAttemptedRef.current) return;
    autoVoiceAttemptedRef.current = true;
    if (voice.supported) {
      const started = voice.start();
      if (!started) {
        inputRef.current?.focus();
      }
    }
  }, [open, autoStartVoice, voice]);

  // Hydrate form cleanly whenever opening in Edit mode or with preset type/amount
  useEffect(() => {
    if (!open) return;
    if (editing) {
      const amtStr = Number.isInteger(editing.amount)
        ? String(editing.amount)
        : editing.amount.toFixed(2);
      setRawInput(
        editing.type === 'transfer'
          ? amtStr
          : `${amtStr}${editing.merchant ? ` ${editing.merchant}` : ''}`
      );
      setTypeOverride(editing.type);
      setCurrencyOverride(editing.currency ?? currency);
      setDateOverride(editing.date);
      setTimeInput(editing.time || getCurrentTimeHHMM());
      setCategoryIdOverride(editing.categoryId || null);
      setAccountIdOverride(editing.accountId ?? null);
      setToAccountIdOverride(editing.toAccountId ?? null);
      setReceivedAmountOverride(editing.toAmount ? String(editing.toAmount) : '');
      setTransferFeeRaw(editing.transferFee && editing.transferFee > 0 ? String(editing.transferFee) : '');
      setExpenseFeeRaw(editing.fee && editing.fee > 0 ? String(editing.fee) : '');
      setPaymentMethod(editing.paymentMethod ?? null);
      setCashbackMode('fixed');
      setCashbackRaw(editing.cashback && editing.cashback > 0 ? String(editing.cashback) : '');
      setCashbackAccountId(editing.cashbackAccountId ?? '');
      setExtraTagsRaw((editing.tags ?? []).map((t) => `#${t}`).join(' '));
      setNoteInput(editing.note || '');
      setScope(editing.scope === 'together' && togetherSpace ? 'together' : 'mine');
      setIsRecurring(false);
      setStagedReceipt(null);
      setReceiptRemoved(false);
      setReceiptError('');
      setExistingReceiptUrl(null);
      setExistingReceipt(
        editing.receiptPath
          ? {
              path: editing.receiptPath,
              bytes: editing.receiptBytes,
              mime: editing.receiptMime,
            }
          : null
      );
      setMoreOptionsOpen(
        Boolean(
          editing.note?.trim() ||
            (editing.fee && editing.fee > 0) ||
            (editing.cashback && editing.cashback > 0) ||
            editing.paymentMethod ||
            editing.receiptPath
        )
      );
      setError('');
      return;
    }
    setStagedReceipt(null);
    setExistingReceipt(null);
    setExistingReceiptUrl(null);
    setReceiptRemoved(false);
    setReceiptError('');
    if (defaultType) {
      setTypeOverride(defaultType);
    }
    if (typeof defaultAmount === 'number' && defaultAmount > 0) {
      setRawInput(String(defaultAmount));
    }
    if (defaultCurrency) {
      setCurrencyOverride(defaultCurrency);
    }
    if (defaultAccountId) {
      setAccountIdOverride(defaultAccountId);
    }
  }, [open, editing, defaultType, defaultAccountId, defaultAmount, defaultCurrency, currency, togetherSpace]);

  // Persist lightweight in-progress draft so accidental dismissal never loses typed input (New Entry only)
  useEffect(() => {
    if (!open || editing) return;
    writeQuickEntryDraft({rawInput, noteInput, typeOverride, currencyOverride});
  }, [open, editing, rawInput, noteInput, typeOverride, currencyOverride]);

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
    if (activePopover === 'tags') {
      setNewTagInput('');
      const t = window.setTimeout(() => tagInputRef.current?.focus(), 35);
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
    const learned = rankFrequentHabits({
      transactions,
      routines: savedRoutines,
      type: effectiveType,
      baseCurrency: currency,
      limit: 5,
    });

    if (learned.length > 0) {
      return learned.map((item) => ({
        id: item.id,
        text: item.text,
        label: item.label,
        toLabel: item.toLabel,
        categoryId: item.categoryId,
        accountId: item.accountId,
        toAccountId: item.toAccountId,
        currency: item.currency,
        isLearned: true,
      }));
    }

    return STARTER_CHIPS[effectiveType];
  }, [transactions, savedRoutines, effectiveType, currency]);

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

  const hasActiveReceipt = Boolean(stagedReceipt || (existingReceipt && !receiptRemoved));

  const moreOptionsCount = useMemo(() => {
    let count = 0;
    if (paymentMethod) count += 1;
    if (parsedExpenseFee > 0 || parsedTransferFee > 0) count += 1;
    if (computedCashback > 0) count += 1;
    if (hasActiveReceipt) count += 1;
    if (isRecurring) count += 1;
    if (keepOpenAfterSave) count += 1;
    return count;
  }, [
    paymentMethod,
    parsedExpenseFee,
    parsedTransferFee,
    computedCashback,
    hasActiveReceipt,
    isRecurring,
    keepOpenAfterSave,
  ]);

  const handleReceiptFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input value so picking the same file again triggers onChange
    e.target.value = '';
    if (!file) return;

    setReceiptError('');
    setReceiptCompressing(true);
    try {
      const compressed = await compressReceiptImage(file);
      const previewUrl = URL.createObjectURL(compressed.blob);
      setStagedReceipt({
        blob: compressed.blob,
        previewUrl,
        bytes: compressed.bytes,
        mime: compressed.mime,
        ext: compressed.ext,
      });
      setReceiptRemoved(false);
      hapticTap();
    } catch (err) {
      hapticError();
      if (err instanceof ReceiptCompressionError) {
        setReceiptError(err.message);
      } else {
        setReceiptError('Could not process that photo. Try a JPG or PNG image.');
      }
    } finally {
      setReceiptCompressing(false);
    }
  };

  const handleRemoveReceipt = () => {
    hapticTap();
    setReceiptError('');
    if (stagedReceipt) {
      setStagedReceipt(null);
      if (existingReceipt) {
        setReceiptRemoved(true);
      }
      return;
    }
    if (existingReceipt) {
      setReceiptRemoved(true);
    }
  };

  const applyFrequentChip = (chip: QuickChip) => {
    hapticTap();
    setRawInput(chip.text);
    if (chip.currency) setCurrencyOverride(chip.currency);
    if (chip.categoryId) setCategoryIdOverride(chip.categoryId);
    if (chip.accountId) setAccountIdOverride(chip.accountId);
    if (chip.toAccountId) setToAccountIdOverride(chip.toAccountId);
  };

  const handleAddCustomTag = () => {
    const clean = newTagInput.replace(/^#/, '').trim().toLowerCase().replace(/\s+/g, '-');
    if (!clean) return;
    if (!effectiveTags.includes(clean)) {
      toggleTagChip(clean);
    }
    setNewTagInput('');
  };

  const handleDuplicateEditing = async () => {
    if (!editing || saving) return;
    triggerHaptic('selection');
    setSaving(true);
    try {
      const duplicated = await saveTransaction({
        type: editing.type,
        amount: editing.amount,
        currency: editing.currency ?? currency,
        categoryId: editing.categoryId,
        categoryName: editing.categoryName,
        merchant: editing.merchant,
        note: editing.note,
        date: getTodayISO(),
        time: getCurrentTimeHHMM(),
        accountId: editing.accountId,
        accountName: editing.accountName,
        toAccountId: editing.toAccountId,
        toAccountName: editing.toAccountName,
        toAmount: editing.toAmount,
        toCurrency: editing.toCurrency,
        transferFee: editing.transferFee,
        fee: editing.fee,
        cashback: editing.cashback,
        cashbackAccountId: editing.cashbackAccountId,
        cashbackAccountName: editing.cashbackAccountName,
        paymentMethod: editing.paymentMethod,
        tags: editing.tags,
        scope: editing.scope ?? 'mine',
      });
      onClose();
      triggerHaptic('success');
      toast.success(`Duplicated "${editing.merchant}" for today`, {
        duration: 5000,
        ...(duplicated
          ? {
              action: {
                label: 'Undo',
                onClick: () => {
                  void deleteTransaction(duplicated).then(() => {
                    toast('Removed duplicate');
                  });
                },
              },
            }
          : {}),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEditing = async () => {
    if (!editing || isReadOnlyMemberTx || saving) return;
    const deleted = {...editing};
    setSaving(true);
    try {
      await deleteTransaction(editing);
      onClose();
      triggerHaptic('warning');
      toast(`Deleted "${deleted.merchant}"`, {
        duration: 7000,
        action: {
          label: 'Undo',
          onClick: () => {
            void restoreTransaction(deleted).then(() => {
              triggerHaptic('success');
              toast.success('Transaction restored');
            });
          },
        },
      });
    } finally {
      setSaving(false);
    }
  };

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
    if (amountBlurTimerRef.current !== null) {
      window.clearTimeout(amountBlurTimerRef.current);
      amountBlurTimerRef.current = null;
    }
    setAmountFocused(false);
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsed.valid || saving || receiptCompressing) return;

    if (effectiveType === 'transfer') {
      if (!effectiveFromAccount || !effectiveToAccount) {
        hapticError();
        setError('Add at least two accounts before logging a transfer.');
        return;
      }
      if (effectiveFromAccount.id === effectiveToAccount.id) {
        hapticError();
        setError('Source and destination accounts must be different.');
        return;
      }
    }

    setError('');
    setReceiptError('');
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

    const effectiveScope: 'mine' | 'together' = togetherSpace ? scope : 'mine';
    let finalReceiptPath: string | null | undefined = undefined;
    let finalReceiptBytes: number | null | undefined = undefined;
    let finalReceiptMime: string | null | undefined = undefined;
    let replacedOldReceiptPath: string | null = null;

    if (stagedReceipt) {
      setSaving(true);
      const receiptIdToken = editing?.id
        ? `${editing.id}_${Date.now().toString(36)}`
        : `rx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      const targetPath = buildReceiptStoragePath({
        scope: effectiveScope,
        userId: user?.uid || 'local',
        spaceId: togetherSpace?.id,
        txId: receiptIdToken,
        ext: stagedReceipt.ext,
      });
      const uploadRes = await uploadReceiptBlob({
        path: targetPath,
        blob: stagedReceipt.blob,
        mime: stagedReceipt.mime,
        useSupabase: useSupabaseReceipts,
      });
      if (!uploadRes.ok) {
        setSaving(false);
        hapticError();
        setReceiptError(uploadRes.error);
        setMoreOptionsOpen(true);
        return;
      }
      finalReceiptPath = targetPath;
      finalReceiptBytes = stagedReceipt.bytes;
      finalReceiptMime = stagedReceipt.mime;
      if (editing?.receiptPath && editing.receiptPath !== targetPath) {
        replacedOldReceiptPath = editing.receiptPath;
      }
    } else if (editing && receiptRemoved && editing.receiptPath) {
      finalReceiptPath = null;
      finalReceiptBytes = null;
      finalReceiptMime = null;
      replacedOldReceiptPath = editing.receiptPath;
    } else if (editing && existingReceipt && !receiptRemoved) {
      finalReceiptPath = existingReceipt.path;
      finalReceiptBytes = existingReceipt.bytes;
      finalReceiptMime = existingReceipt.mime;
    }

    const amountSnapshot = parsed.amount;
    const currencySnapshot = effectiveCurrency;
    const cashbackSnapshot = computedCashback;
    const typeSnapshot = effectiveType;
    const fromAccSnapshot = effectiveFromAccount;
    const toAccSnapshot = effectiveToAccount;

    writeQuickEntryDraft(null);
    hapticSuccess();

    const savePromise = saveTransaction(
      {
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
        paymentMethod: effectiveType === 'expense' && paymentMethod ? paymentMethod : undefined,
        tags: effectiveTags,
        scope: effectiveScope,
        ...(finalReceiptPath !== undefined
          ? {
              receiptPath: finalReceiptPath,
              receiptBytes: finalReceiptBytes,
              receiptMime: finalReceiptMime,
            }
          : {}),
        recurringCadence: !editing && effectiveType !== 'transfer' && isRecurring ? cadence : undefined,
        recurringPaymentHandling:
          !editing && effectiveType !== 'transfer' && isRecurring ? recurringHandling : undefined,
        recurringEndCondition:
          !editing && effectiveType !== 'transfer' && isRecurring ? recurringEndCond : undefined,
        recurringEndDate:
          !editing && effectiveType !== 'transfer' && isRecurring && recurringEndCond === 'until_date'
            ? recurringEndDate
            : undefined,
        recurringMaxPayments:
          !editing && effectiveType !== 'transfer' && isRecurring && recurringEndCond === 'payments'
            ? parseInt(recurringMaxPayments, 10) || 12
            : undefined,
        recurringMaxTotalAmount:
          !editing && effectiveType !== 'transfer' && isRecurring && recurringEndCond === 'total'
            ? parseFloat(recurringMaxTotal) || undefined
            : undefined,
      },
      editing?.id,
      editing?.scope
    );

    const cbSuffix =
      cashbackSnapshot > 0
        ? ` (+${formatCurrency(cashbackSnapshot, currencySnapshot)} cashback)`
        : '';
    const entryToastId = toast.success(
      editing
        ? `Updated ${resolvedMerchant} (${formatCurrency(amountSnapshot, currencySnapshot)})`
        : typeSnapshot === 'transfer' && fromAccSnapshot && toAccSnapshot
          ? `Transferred ${formatCurrency(amountSnapshot, currencySnapshot)} (${fromAccSnapshot.name} to ${toAccSnapshot.name})`
          : `Logged ${formatCurrency(amountSnapshot, currencySnapshot)} · ${resolvedMerchant}${cbSuffix}`,
      {
        duration: 4800,
        ...(!editing
          ? {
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
          : {}),
      }
    );

    if (replacedOldReceiptPath) {
      const pathToDelete = replacedOldReceiptPath;
      void savePromise.then(() =>
        deleteReceiptObjects({paths: [pathToDelete], useSupabase: useSupabaseReceipts})
      );
    }

    void savePromise.catch(() => {
      triggerHaptic('warning');
      toast.error('Could not save entry. Please try again.', {id: entryToastId});
    });

    if (!editing && keepOpenAfterSave) {
      setRawInput('');
      setNoteInput('');
      setExtraTagsRaw('');
      setTransferFeeRaw('');
      setFxRateInput('');
      setFxBaseBilledInput('');
      setFxOverrideSource('live');
      setExpenseFeeRaw('');
      setPaymentMethod(null);
      setCashbackRaw('');
      setCashbackAccountId('');
      setReceivedAmountOverride('');
      setCategoryIdOverride(null);
      setStagedReceipt(null);
      setExistingReceipt(null);
      setExistingReceiptUrl(null);
      setReceiptRemoved(false);
      setReceiptError('');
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

  const baseActionVerb = editing
    ? 'Save Changes'
    : effectiveType === 'income'
      ? 'Save Income'
      : effectiveType === 'transfer'
        ? 'Save Transfer'
        : 'Save Expense';

  const showSavedState = justSaved && !hasContent;

  const submitLabel = !parsed.valid
    ? baseActionVerb
    : saving
      ? 'Saving…'
      : editing
        ? baseActionVerb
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
            : 'hover:bg-[#F7F6FC] dark:hover:bg-[#2A2B2E] text-[#111820] dark:text-[#F1F5F9]'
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
      aria-label={editing ? 'Edit Entry' : 'New Entry'}
    >
      <motion.div
        ref={panelRef}
        data-sheet-panel
        data-unified-composer
        style={panelStyle}
        className={`w-full max-w-full m-0 ${
          isMobileKeyboardOpen ? 'max-h-[calc(100%-6px)]' : 'max-h-[90dvh]'
        } sm:max-h-[86dvh] sm:h-auto sm:w-full sm:max-w-[540px] md:max-w-[540px] md:mx-auto flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[var(--surface-card)] border-t sm:border border-[#15102A]/[0.08] dark:border-[var(--border-subtle)] glass-sheet overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* COMPACT HEADER: Drag Handle + Mascot + Title + Space + Top-Right # Tags Icon + Close + Type Switcher */}
        <div
          {...dragHandlers}
          data-sheet-handle
          className={`shrink-0 select-none touch-none sm:touch-auto px-4 sm:px-5 pt-2 sm:pt-3.5 pb-2.5 border-b border-[#111820]/[0.06] dark:border-[var(--border-subtle)] space-y-2 bg-white dark:bg-[var(--surface-card)] ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab sm:cursor-default'
          }`}
        >
          <div className="sm:hidden pb-0.5 flex justify-center">
            <div
              className={`h-1.5 w-10 origin-center rounded-full transition-[transform,background-color] duration-150 ease-[var(--ease-out)] ${
                isDragging
                  ? 'scale-x-[1.2] bg-primary'
                  : 'scale-x-100 bg-[#D5D1E4] dark:bg-[#3A3B3F]'
              }`}
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <StakdMark className="h-6 w-6 sm:h-7 sm:w-7 shrink-0" />
              <div className="flex items-center gap-1.5 min-w-0">
                <h2 className="font-display text-sm sm:text-base font-semibold tracking-[-0.02em] text-[#1E1D26] dark:text-[#F2F2F3] truncate">
                  {editing ? 'Edit Entry' : 'New Entry'}
                </h2>
                {!editing && (
                  <kbd className="desktop-kbd-only items-center justify-center rounded-md border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F7F7FA] dark:bg-[var(--surface-input)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#4E5D6C] dark:text-[#9A9AA3]">
                    N
                  </kbd>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {spaces.length > 0 && (
                <button
                  ref={spaceBtnRef}
                  type="button"
                  onClick={() => togglePopover('space')}
                  aria-expanded={activePopover === 'space'}
                  aria-label="Entry visibility space"
                  className={`inline-flex h-8 max-w-[122px] items-center gap-1 rounded-full border px-2.5 text-xs font-semibold transition ${
                    scope === 'together'
                      ? 'border-brand-ink/40 bg-accent text-brand-ink'
                      : 'border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] text-[#4E5D6C] dark:text-[#B3B3B8]'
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

              {editing && !isReadOnlyMemberTx && (
                <>
                  <button
                    type="button"
                    data-qe-duplicate-btn
                    disabled={saving}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => void handleDuplicateEditing()}
                    aria-label="Duplicate entry"
                    title="Duplicate entry"
                    className="flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#B3B3B8] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] hover:text-brand-ink transition disabled:opacity-45"
                  >
                    <Copy className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    data-qe-delete-btn
                    disabled={saving}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => void handleDeleteEditing()}
                    aria-label="Delete entry"
                    title="Delete entry"
                    className="flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#B3B3B8] hover:bg-cf-neg-soft hover:text-cf-neg focus-visible:bg-cf-neg-soft focus-visible:text-cf-neg transition disabled:opacity-45"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </>
              )}

              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={onClose}
                aria-label={editing ? 'Close Edit Entry' : 'Close New Entry'}
                className="flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-xl text-[#4E5D6C] hover:bg-[#F1F0F6] dark:text-[#B3B3B8] dark:hover:bg-[#2A2B2E] transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Entry type"
            className="surface-recessed grid grid-cols-3 gap-1 rounded-2xl p-0.5 sm:p-1"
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
                  disabled={isReadOnlyMemberTx}
                  onClick={() => {
                    triggerHaptic('selection');
                    setActivePopover(null);
                    setTypeOverride(opt.key);
                    setCategoryIdOverride(null);
                  }}
                  className={`h-8 rounded-xl text-xs font-semibold transition-colors duration-150 ${
                    active
                      ? 'bg-white dark:bg-[#2A2B2E] shadow-xs text-[#111820] dark:text-[#F2F2F3]'
                      : 'text-[#4E5D6C] dark:text-[#9A9AA3] hover:text-[#111820] dark:hover:text-[#F2F2F3]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
          {/* ZERO-SCROLL COMPOSER BODY */}
          <div
            ref={scrollBodyRef}
            data-sheet-body
            className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain touch-pan-y px-4 sm:px-5 py-3 space-y-2.5"
          >
            {/* TIER 1: HERO SMART INPUT + COMPACT CURRENCY PILL + SLIM QUICK STRIP */}
            <div className="space-y-2">
              <div className="rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3 py-2.5 focus-within:border-brand-ink focus-within:ring-2 focus-within:ring-brand-ink/20 transition space-y-1.5">
                <div className="flex items-center gap-2">
                  <input
                    ref={inputRef}
                    type="text"
                    inputMode="text"
                    enterKeyHint="done"
                    readOnly={isReadOnlyMemberTx}
                    value={rawInput}
                    onFocus={() => {
                      if (amountBlurTimerRef.current !== null) {
                        window.clearTimeout(amountBlurTimerRef.current);
                        amountBlurTimerRef.current = null;
                      }
                      setAmountFocused(true);
                    }}
                    onBlur={() => {
                      if (amountBlurTimerRef.current !== null) {
                        window.clearTimeout(amountBlurTimerRef.current);
                      }
                      amountBlurTimerRef.current = window.setTimeout(() => {
                        amountBlurTimerRef.current = null;
                        setAmountFocused(false);
                      }, 150);
                    }}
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
                    className="focus-ring-none flex-1 min-w-0 bg-transparent text-base font-medium text-[#111820] dark:text-[#F2F2F3] placeholder:text-[#8E96A8] dark:placeholder:text-[#767780] focus:outline-none"
                  />

                  {hasContent && !isReadOnlyMemberTx && (
                    <button
                      type="button"
                      onClick={() => {
                        setRawInput('');
                        if (!editing) writeQuickEntryDraft(null);
                        inputRef.current?.focus();
                      }}
                      aria-label="Clear entry input"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#738291] hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}

                  {/* Browser-Native Voice-to-Log Mic Icon (hidden cleanly when Web Speech API is unsupported) */}
                  {voice.supported && !isReadOnlyMemberTx && (
                    <button
                      type="button"
                      data-qe-voice-btn
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        hapticTap();
                        if (voice.isListening) {
                          voice.stop();
                        } else {
                          voice.start();
                        }
                      }}
                      aria-pressed={voice.isListening}
                      aria-label={voice.isListening ? 'Stop voice capture' : 'Speak entry with Voice Log'}
                      className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition ${
                        voice.isListening
                          ? 'border-brand-ink bg-accent text-brand-ink'
                          : 'border-[#E2E0EC] dark:border-[var(--border-subtle)] bg-white dark:bg-[var(--surface-card)] text-[#4E5D6C] dark:text-[#B3B3B8] hover:border-brand-ink/45 hover:text-brand-ink'
                      }`}
                    >
                      {voice.isListening ? (
                        <>
                          <span
                            aria-hidden="true"
                            className="absolute inset-0 rounded-lg bg-brand-track/25 animate-ping motion-reduce:animate-none pointer-events-none"
                          />
                          <Square className="relative h-3.5 w-3.5" weight="fill" />
                        </>
                      ) : (
                        <Mic className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}

                  <button
                    ref={currencyBtnRef}
                    type="button"
                    disabled={isReadOnlyMemberTx}
                    onClick={() => togglePopover('currency')}
                    aria-expanded={activePopover === 'currency'}
                    aria-label="Select currency"
                    className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border px-2 text-xs tabular-nums font-semibold transition ${
                      activePopover === 'currency'
                        ? 'border-brand-ink bg-accent text-brand-ink'
                        : parsed.currencyMatched && !currencyOverride
                          ? 'border-brand-ink/40 bg-accent/70 text-brand-ink'
                          : 'border-[#E2E0EC] dark:border-[var(--border-subtle)] bg-white dark:bg-[var(--surface-card)] text-[#34364A] dark:text-[#E5E5EA]'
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

                {/* Voice-to-Log Listening Banner or Calm Inline Error Hint (never auto-saves) */}
                {voice.isListening && (
                  <div
                    data-qe-voice-listening
                    className="flex items-center justify-between gap-2 rounded-xl bg-accent/70 dark:bg-[#9687E2]/15 border border-brand-ink/30 px-2.5 py-1.5 text-[11px] font-medium text-brand-ink"
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <span className="h-2 w-2 rounded-full bg-brand-track animate-pulse shrink-0" />
                      <span className="truncate">Listening… speak amount &amp; item, then review before saving</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        hapticTap();
                        voice.stop();
                      }}
                      className="shrink-0 rounded-lg bg-white/85 dark:bg-[#232426] px-2 py-0.5 text-[10px] font-semibold text-[#1E1D26] dark:text-[#F2F2F3]"
                    >
                      Stop
                    </button>
                  </div>
                )}

                {!voice.isListening && voice.errorHint && (
                  <div
                    data-qe-voice-error
                    role="status"
                    className="flex items-center justify-between gap-2 rounded-xl bg-[#F2F0FE] dark:bg-[var(--surface-elevated)] border border-[#E2E0EC] dark:border-white/[0.08] px-2.5 py-1.5 text-[11px] text-[#514E66] dark:text-[#B3B3B8]"
                  >
                    <span className="leading-snug">{voice.errorHint}</span>
                    <button
                      type="button"
                      onClick={voice.clearError}
                      aria-label="Dismiss voice message"
                      className="shrink-0 text-[#738291] hover:text-[#1E1D26] dark:hover:text-white"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                )}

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
                              : 'text-[#1E1D26] dark:text-[#F2F2F3]'
                        }`}
                      >
                        {effectiveType === 'expense' ? '−' : effectiveType === 'income' ? '+' : ''}
                        {formatCurrency(parsed.amount, effectiveCurrency)}
                      </span>
                    )}
                    {parsed.valid && parsed.merchant && effectiveType !== 'transfer' && (
                      <span className="inline-flex items-center gap-1.5 text-[#514E66] dark:text-[#B3B3B8] min-w-0 max-w-[190px]">
                        {effectiveCategory && (
                          <span
                            className={`inline-flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md ring-1 ring-inset ring-black/[0.04] dark:ring-white/[0.06] ${effectiveCatMeta.bg} ${effectiveCatMeta.text}`}
                          >
                            <CategoryIcon icon={effectiveCategory.icon} className="h-3 w-3" />
                          </span>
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
                      <span className="text-[11px] text-[#738291] dark:text-[#8E8F94]">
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
                {merchantSuggestions.length > 0 && !editing && (
                  <div
                    data-qe-autocomplete-bar
                    className="mobile-h-scroll scroll-fade-x flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5 pr-5"
                  >
                    {merchantSuggestions.map((s) => {
                      const sTone =
                        CATEGORY_COLOR_META[s.categoryColor ?? 'indigo'] ??
                        CATEGORY_COLOR_META.indigo;
                      return (
                        <button
                          key={`${s.source}_${s.merchant.toLowerCase()}`}
                          type="button"
                          data-qe-autocomplete-pill
                          onClick={() => applyMerchantSuggestion(s)}
                          className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border border-[#DCD8F6] dark:border-white/[0.12] bg-white dark:bg-[var(--surface-elevated)] pl-1.5 pr-2.5 text-[11px] font-medium text-[#1E1D26] dark:text-[#F2F2F3] hover:border-brand-ink transition"
                        >
                          <span
                            className={`inline-flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full ring-1 ring-inset ring-black/[0.04] dark:ring-white/[0.06] ${sTone.bg} ${sTone.text}`}
                          >
                            <CategoryIcon icon={s.categoryIcon ?? 'layers'} className="h-3 w-3" />
                          </span>
                          <span className="font-semibold">{s.merchant}</span>
                          {s.categoryName && (
                            <span className="text-[10px] text-[#6E6C7A] dark:text-[#9A9AA3]">
                              · {s.categoryName}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Single Tight Horizontal Strip: 1-Tap Routines + Auto-Learned Frequent Chips */}
              {!hasContent && !editing && (
                <div
                  data-qe-habits-strip
                  className="mobile-h-scroll scroll-fade-x snap-x snap-proximity flex items-center gap-1.5 overflow-x-auto no-scrollbar pr-5 -mx-0.5 px-0.5"
                >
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
                          className="inline-flex h-7.5 shrink-0 items-center gap-1.5 rounded-full border border-[#DCD8F6] dark:border-brand-ink/30 bg-[#F2F0FE] dark:bg-[var(--surface-elevated)] px-2.5 text-[11px] font-medium text-brand-ink hover:border-brand-ink/45 disabled:opacity-60 transition whitespace-nowrap"
                        >
                          <Play className="h-2.5 w-2.5 shrink-0" weight="fill" />
                          <span>{isRunning ? 'Logging…' : routine.name}</span>
                          <span className="tabular-nums opacity-75">
                            {formatCurrency(total, currency, {whole: true})}
                          </span>
                        </button>
                      );
                    })}

                  {frequentChips.map((chip) => (
                    <button
                      key={chip.id ?? chip.text}
                      type="button"
                      data-qe-habit-chip={chip.isLearned ? 'learned' : 'starter'}
                      onClick={() => applyFrequentChip(chip)}
                      className="inline-flex h-7.5 max-w-[210px] shrink-0 items-center gap-1 rounded-full border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-2.5 text-[11px] font-medium text-[#34364A] dark:text-[#D1D1D6] hover:border-brand-ink/45 transition whitespace-nowrap"
                    >
                      <span className="truncate tabular-nums">{chip.label}</span>
                      {chip.toLabel && (
                        <>
                          <ArrowRight className="h-3 w-3 shrink-0 text-[#738291]" />
                          <span className="truncate">{chip.toLabel}</span>
                        </>
                      )}
                    </button>
                  ))}

                  {effectiveType === 'expense' && onOpenManageRoutines && savedRoutines.length === 0 && (
                    <button
                      type="button"
                      onClick={onOpenManageRoutines}
                      className="inline-flex h-7.5 shrink-0 items-center gap-1 rounded-full border border-dashed border-[#C7C2DE] dark:border-white/[0.16] px-2.5 text-[11px] font-medium text-brand-ink whitespace-nowrap"
                    >
                      <Plus className="h-3 w-3" />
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
                        : 'border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] hover:border-brand-ink/40'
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
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] text-[#4E5D6C] dark:text-[#9AA8B6] hover:border-brand-ink/50 hover:text-brand-ink transition"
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
                        : 'border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] hover:border-brand-ink/40'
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
                  <div className="rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3.5 py-2.5">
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
                <div className="rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3 py-2.5 space-y-2">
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
                                : 'bg-white dark:bg-[var(--surface-card)] text-[#4E5D6C] dark:text-[#9AA8B6] border border-[#E2E0EC] dark:border-white/[0.08]'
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
                      className="w-full min-h-[38px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] px-3 text-xs font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#8E96A8] focus:border-brand-ink focus:outline-none"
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
                <div className="min-h-[48px] flex items-center justify-between gap-2 rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3 py-1.5">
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
              /* SINGLE SLEEK CATEGORY DROPDOWN ROW (zero-scroll, never truncates labels across 7 chips) */
              <button
                ref={categoryBtnRef}
                type="button"
                data-qe-category-row
                data-qe-category-btn
                disabled={isReadOnlyMemberTx}
                onClick={() => togglePopover('category')}
                aria-expanded={activePopover === 'category'}
                aria-label="Select category"
                className={`w-full min-h-[44px] flex items-center justify-between gap-2.5 rounded-2xl border px-3 py-2 text-left transition ${
                  activePopover === 'category'
                    ? 'border-brand-ink bg-accent/50 ring-2 ring-brand-ink/15'
                    : 'border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] hover:border-brand-ink/40'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0 flex-1">
                  {effectiveCategory ? (
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${
                        (CATEGORY_COLOR_META[effectiveCategory.color] ?? CATEGORY_COLOR_META.sage).bg
                      } ${
                        (CATEGORY_COLOR_META[effectiveCategory.color] ?? CATEGORY_COLOR_META.sage).text
                      }`}
                    >
                      <CategoryIcon icon={effectiveCategory.icon} className="h-3.5 w-3.5" />
                    </span>
                  ) : (
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-accent text-brand-ink">
                      <Tag className="h-3.5 w-3.5" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-[10px] font-medium text-[#6E6C7A] dark:text-[#9A9AA3] leading-none">
                      <span>Category</span>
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
                    <span className="mt-0.5 block truncate text-xs font-semibold text-[#111820] dark:text-[#F2F2F3]">
                      {effectiveCategory?.name ?? parsed.inferredCategoryLabel}
                    </span>
                  </span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-[#738291] transition-transform duration-150 ${
                    activePopover === 'category' ? 'rotate-180' : ''
                  }`}
                />
              </button>
            )}

            {/* PROMOTED ZERO-SCROLL EVERYDAY FIELDS: Date + Time Side-by-Side (for Expense & Income) */}
            {effectiveType !== 'transfer' && (
              <div
                className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2 items-stretch"
                data-qe-datetime-row
              >
                <div className="min-w-0">
                  <DatePicker
                    value={effectiveDate}
                    onChange={(iso) => setDateOverride(iso)}
                    disabled={isReadOnlyMemberTx}
                    className="w-full"
                  />
                </div>
                <div
                  data-qe-time-pill
                  className={`relative min-w-0 w-full min-h-[46px] flex items-center justify-between gap-2 rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3.5 text-left text-sm overflow-hidden transition focus-within:border-brand-ink focus-within:ring-2 focus-within:ring-brand-ink/20 ${
                    isReadOnlyMemberTx
                      ? 'opacity-60'
                      : 'hover:border-[#C5C0DA] dark:hover:border-[#383354]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0 truncate">
                    <Clock className="h-4 w-4 shrink-0 text-brand-ink" />
                    <span
                      data-qe-time-display
                      className="truncate font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9]"
                    >
                      {formatTimeLabel(timeInput) || timeInput || '12:00 PM'}
                    </span>
                  </span>
                  <input
                    id="qe-native-time"
                    type="time"
                    aria-label="Time"
                    disabled={isReadOnlyMemberTx}
                    value={timeInput}
                    onChange={(e) => setTimeInput(e.target.value)}
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
                  />
                </div>
              </div>
            )}

            {/* PROMOTED ZERO-SCROLL EVERYDAY ROW: Note + Labeled Tags Pill (opens Calendar-style floating popover) */}
            <div className="flex items-center gap-2" data-qe-note-tags-row>
              <div className="relative flex-1 min-w-0">
                <FileText className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#738291]" />
                <input
                  id="qe-note-input"
                  type="text"
                  enterKeyHint="done"
                  maxLength={LIMITS.NOTE_MAX}
                  disabled={isReadOnlyMemberTx}
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Add a note…"
                  aria-label="Note"
                  className="w-full min-h-[40px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] pl-8 pr-3 text-xs text-[#111820] dark:text-[#F2F2F3] placeholder:text-[#8E96A8] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                />
              </div>

              <button
                ref={tagsBtnRef}
                type="button"
                data-qe-tags-btn
                disabled={isReadOnlyMemberTx}
                onClick={() => togglePopover('tags')}
                aria-expanded={activePopover === 'tags'}
                aria-label={
                  effectiveTags.length > 0
                    ? `Tags (${effectiveTags.length} selected)`
                    : 'Select tags'
                }
                className={`inline-flex min-h-[40px] shrink-0 max-w-[148px] items-center gap-1.5 rounded-2xl border px-3 text-xs font-semibold transition whitespace-nowrap ${
                  activePopover === 'tags' || effectiveTags.length > 0
                    ? 'border-brand-ink bg-accent text-brand-ink'
                    : 'border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] text-[#4E5D6C] dark:text-[#B3B3B8] hover:border-brand-ink/40 hover:text-[#111820] dark:hover:text-[#F2F2F3]'
                }`}
              >
                <Tag className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {effectiveTags.length === 0
                    ? 'Tags'
                    : effectiveTags.length === 1
                      ? `#${effectiveTags[0]}`
                      : `#${effectiveTags[0]} +${effectiveTags.length - 1}`}
                </span>
              </button>
            </div>

            {editing && isReadOnlyMemberTx && (
              <div className="rounded-2xl surface-recessed px-3 py-2">
                <span className="text-xs text-[#6E6C7A] dark:text-[#9A9AA3]">
                  Logged by {editing.loggedByName || 'Member'} · View only
                </span>
              </div>
            )}

            {/* LOCKED HISTORICAL FX PREVIEW & OVERRIDE (Shown automatically for foreign currencies) */}
            {isForeignCurrency && parsed.valid && resolvedHistoricalFx && (
              <div
                data-qe-fx-card
                className="rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3.5 py-2.5 space-y-2"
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
                      className="w-full min-h-[36px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] px-2.5 text-xs font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none"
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
                      className="w-full min-h-[36px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] px-2.5 text-xs font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none"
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
                className={`w-full min-h-[38px] flex items-center justify-between gap-2 rounded-2xl border px-3.5 text-xs font-semibold transition ${
                  moreOptionsOpen || moreOptionsCount > 0
                    ? 'border-brand-ink/35 bg-[#F6F5FD] dark:bg-[var(--surface-elevated)] text-brand-ink'
                    : 'border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] text-[#4E5D6C] dark:text-[#B3B3B8] hover:border-brand-ink/40'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>
                    {moreOptionsCount > 0 ? `More options (${moreOptionsCount})` : 'More options'}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-normal text-[#738291] dark:text-[#8E8F94]">
                  {!moreOptionsOpen && (
                    <span className="truncate max-w-[170px]">
                      Receipt, fee &amp; repeat
                    </span>
                  )}
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-150 ${
                      moreOptionsOpen ? 'rotate-180' : ''
                    }`}
                  />
                </span>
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
                    <div className="rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC]/75 dark:bg-[var(--surface-input)]/80 p-3 space-y-2.5 overflow-x-hidden">
                      {/* Compact Receipt / Photo attachment row (max 1 photo, compressed client-side) */}
                      <div data-qe-receipt-section className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-[#4E5D6C] dark:text-[#9A9AA3]">
                            Receipt / Photo <span className="opacity-65">(optional · max 1)</span>
                          </span>
                          {!hasActiveReceipt && !receiptCompressing && (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                data-qe-receipt-choose-btn
                                onClick={() => galleryFileInputRef.current?.click()}
                                className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] px-2.5 text-[11px] font-semibold text-[#111820] dark:text-[#F2F2F3] hover:border-brand-ink/40 transition-colors"
                              >
                                <ImageIcon className="h-3.5 w-3.5 text-brand-ink" />
                                <span>Choose photo</span>
                              </button>
                              <button
                                type="button"
                                data-qe-receipt-camera-btn
                                onClick={() => cameraFileInputRef.current?.click()}
                                className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] px-2.5 text-[11px] font-semibold text-[#111820] dark:text-[#F2F2F3] hover:border-brand-ink/40 transition-colors"
                              >
                                <Camera className="h-3.5 w-3.5 text-brand-ink" />
                                <span>Camera</span>
                              </button>
                            </div>
                          )}
                        </div>

                        <input
                          ref={galleryFileInputRef}
                          type="file"
                          accept="image/*"
                          data-qe-receipt-file-input
                          onChange={(ev) => void handleReceiptFileSelected(ev)}
                          className="sr-only"
                          aria-label="Choose receipt photo"
                        />
                        <input
                          ref={cameraFileInputRef}
                          type="file"
                          accept="image/*"
                          capture="environment"
                          data-qe-receipt-camera-input
                          onChange={(ev) => void handleReceiptFileSelected(ev)}
                          className="sr-only"
                          aria-label="Take receipt photo"
                        />

                        {receiptCompressing && (
                          <div className="flex items-center gap-2 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] px-3 py-2 text-xs text-[#6E6C7A] dark:text-[#9A9AA3]">
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-ink" />
                            <span>Compressing photo…</span>
                          </div>
                        )}

                        {hasActiveReceipt && !receiptCompressing && (
                          <div
                            data-qe-receipt-preview
                            className="flex items-center justify-between gap-2.5 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] p-2"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <button
                                type="button"
                                data-qe-receipt-thumb
                                onClick={() => {
                                  const previewUrl =
                                    stagedReceipt?.previewUrl ?? existingReceiptUrl ?? undefined;
                                  setReceiptPreviewTarget({
                                    title: parsed.merchant || editing?.merchant || 'Receipt preview',
                                    previewUrl,
                                    receiptPath: stagedReceipt ? undefined : existingReceipt?.path,
                                    receiptBytes: stagedReceipt?.bytes ?? existingReceipt?.bytes,
                                    receiptMime: stagedReceipt?.mime ?? existingReceipt?.mime,
                                    date: effectiveDate,
                                  });
                                }}
                                aria-label="Preview attached receipt photo"
                                className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-[#E2E0EC] dark:border-white/[0.10] bg-[#F1F0F6] dark:bg-[var(--surface-elevated)] flex items-center justify-center"
                              >
                                {stagedReceipt?.previewUrl || existingReceiptUrl ? (
                                  <img
                                    src={stagedReceipt?.previewUrl || existingReceiptUrl || ''}
                                    alt="Receipt thumbnail"
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <ImageIcon className="h-4 w-4 text-brand-ink" />
                                )}
                              </button>
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[#111820] dark:text-[#F2F2F3] truncate">
                                  Receipt attached
                                </p>
                                <span
                                  data-qe-receipt-size
                                  className="mt-0.5 inline-flex items-center rounded-md bg-accent dark:bg-white/[0.07] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-brand-ink"
                                >
                                  {formatReceiptBytes(
                                    stagedReceipt?.bytes ?? existingReceipt?.bytes ?? 0
                                  )}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                data-qe-receipt-change-btn
                                onClick={() => galleryFileInputRef.current?.click()}
                                className="min-h-[30px] rounded-lg border border-[#E2E0EC] dark:border-white/[0.08] px-2.5 text-[11px] font-semibold text-[#4E5D6C] dark:text-[#D1D1D6] hover:border-brand-ink/40 transition-colors"
                              >
                                Change
                              </button>
                              <button
                                type="button"
                                data-qe-receipt-remove-btn
                                onClick={handleRemoveReceipt}
                                className="min-h-[30px] rounded-lg border border-[#C84050]/25 bg-[#FCEEEF] dark:bg-[#3A1E24]/70 px-2.5 text-[11px] font-semibold text-[#C84050] dark:text-[#F87D8A] transition-colors"
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        )}

                        {receiptError && (
                          <p
                            role="alert"
                            data-qe-receipt-error
                            className="text-[11px] font-medium text-[#C84050] dark:text-[#F87D8A]"
                          >
                            {receiptError}
                          </p>
                        )}
                      </div>

                      {/* Optional Payment Method micro-chips (QR · Card · Transfer) tucked right above Cashback */}
                      {effectiveType === 'expense' && (
                        <div className="flex items-center justify-between gap-2" data-qe-payment-method>
                          <span className="text-[11px] font-medium text-[#4E5D6C] dark:text-[#9A9AA3]">
                            Payment Method <span className="opacity-65">(optional)</span>
                          </span>
                          <div className="inline-flex items-center gap-1">
                            {PAYMENT_METHOD_CHIPS.map((pm) => {
                              const active = paymentMethod === pm.id;
                              return (
                                <button
                                  key={pm.id}
                                  type="button"
                                  aria-pressed={active}
                                  onClick={() => {
                                    triggerHaptic('selection');
                                    setPaymentMethod((prev) => (prev === pm.id ? null : pm.id));
                                  }}
                                  className={`h-6.5 rounded-lg border px-2 text-[11px] font-semibold transition ${
                                    active
                                      ? 'border-brand-ink bg-accent text-brand-ink'
                                      : 'border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] text-[#514E66] dark:text-[#B3B3B8]'
                                  }`}
                                >
                                  {pm.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Fee & Cashback numeric inputs */}
                      {effectiveType !== 'income' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label
                              htmlFor="qe-fee-input"
                              className="block text-[11px] font-medium text-[#4E5D6C] dark:text-[#9A9AA3] mb-1"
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
                              className="w-full min-h-[38px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] px-3 text-xs tabular-nums text-[#111820] dark:text-[#F2F2F3] placeholder:text-[#8E96A8] focus:border-brand-ink focus:outline-none"
                            />
                          </div>

                          {effectiveType === 'expense' && (
                            <div>
                              <div className="flex items-center justify-between gap-1 mb-1">
                                <label
                                  htmlFor="qe-cashback-input"
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#4E5D6C] dark:text-[#9A9AA3]"
                                >
                                  <Gift className="h-3 w-3 text-cf-pos" />
                                  <span>Cashback</span>
                                </label>
                                <div className="inline-flex rounded-lg bg-[#EFEFF6] dark:bg-[var(--surface-recessed)] p-0.5 text-[10px] font-semibold">
                                  <button
                                    type="button"
                                    onClick={() => setCashbackMode('percent')}
                                    className={`rounded-md px-1.5 py-0.5 ${
                                      cashbackMode === 'percent'
                                        ? 'bg-white dark:bg-[#2A2B2E] text-brand-ink'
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
                                        ? 'bg-white dark:bg-[#2A2B2E] text-brand-ink'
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
                                className="w-full min-h-[38px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] px-3 text-xs tabular-nums text-[#111820] dark:text-[#F2F2F3] placeholder:text-[#8E96A8] focus:border-brand-ink focus:outline-none"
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

                      {/* Repeat Schedule + Add Another + Work Hours */}
                      {!editing && (
                        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 border-t border-[#15102A]/[0.06] dark:border-white/[0.06]">
                          <div className="flex flex-wrap items-center gap-3">
                            {effectiveType !== 'transfer' && (
                              <button
                                type="button"
                                role="switch"
                                aria-checked={isRecurring}
                                onClick={() => {
                                  triggerHaptic('selection');
                                  setIsRecurring((v) => !v);
                                }}
                                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#34364A] dark:text-[#D1D1D6]"
                              >
                                <Repeat className="h-3.5 w-3.5 text-brand-ink" />
                                <span>Repeat</span>
                                <span
                                  aria-hidden="true"
                                  className={`relative inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${
                                    isRecurring ? 'bg-brand-track' : 'bg-[#D2CFE0] dark:bg-[#2A2B2E]'
                                  }`}
                                >
                                  <span
                                    className={`inline-block h-3 w-3 rounded-full bg-white transition-transform duration-150 ease-[var(--ease-out)] ${
                                      isRecurring ? 'translate-x-3' : 'translate-x-0'
                                    }`}
                                  />
                                </span>
                              </button>
                            )}

                            <button
                              type="button"
                              role="switch"
                              aria-checked={keepOpenAfterSave}
                              onClick={() => {
                                triggerHaptic('selection');
                                setKeepOpenAfterSave((v) => !v);
                              }}
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#34364A] dark:text-[#D1D1D6]"
                            >
                              <span>Add another</span>
                              <span
                                aria-hidden="true"
                                className={`relative inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${
                                  keepOpenAfterSave ? 'bg-brand-track' : 'bg-[#D2CFE0] dark:bg-[#2A2B2E]'
                                }`}
                              >
                                <span
                                  className={`inline-block h-3 w-3 rounded-full bg-white transition-transform duration-150 ease-[var(--ease-out)] ${
                                    keepOpenAfterSave ? 'translate-x-3' : 'translate-x-0'
                                  }`}
                                />
                              </span>
                            </button>
                          </div>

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
                        <div className="space-y-2 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] p-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                              ref={cadenceBtnRef}
                              type="button"
                              onClick={() => togglePopover('cadence')}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2E0EC] dark:border-white/[0.08] px-2.5 text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]"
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
                                      ? 'bg-white dark:bg-[#2A2B2E] text-brand-ink font-semibold'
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
                                    : 'border-[#E2E0EC] dark:border-white/[0.08] text-[#738291]'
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
                              className="w-full min-h-[34px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3 text-xs tabular-nums"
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
                              className="w-full min-h-[34px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3 text-xs tabular-nums"
                            />
                          )}

                          <p className="text-[11px] text-[#738291]">
                            Next due {formatLongDate(nextRecurringDate)}
                          </p>
                        </div>
                      )}

                      {showHoursSetup && effectiveType === 'expense' && (
                        <div className="rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] p-2.5 space-y-2">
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
                              className="min-h-[34px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-2.5 text-xs tabular-nums"
                            />
                            <input
                              type="number"
                              inputMode="numeric"
                              min="1"
                              max="744"
                              value={hoursInput}
                              onChange={(e) => setHoursInput(e.target.value)}
                              placeholder="160 hrs/mo"
                              className="min-h-[34px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-2.5 text-xs tabular-nums"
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

          {/* FOCUS-GATED CALCULATOR MATH BAR (Strictly only while amount field is focused) */}
          {amountFocused && !isReadOnlyMemberTx && (
            <div
              data-qe-mobile-math-strip
              className="shrink-0 border-t border-[#15102A]/[0.06] dark:border-white/[0.06] bg-[#F7F6FC] dark:bg-[var(--surface-recessed)] px-3 py-1.5"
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
                    className="h-8 sm:h-9 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-elevated)] text-sm font-semibold tabular-nums text-[#141224] dark:text-[#F2F2F3]"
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
                  className="h-8 sm:h-9 rounded-xl border border-brand-ink/25 bg-[#E6E0FF] text-sm font-bold text-[#2B2166] dark:border-[#C4B5FD]/35 dark:bg-[#9B87F5]/25 dark:text-[#E5DEFF] disabled:border-black/[0.06] disabled:bg-[#EBEAF3] disabled:text-[#8E8C9B] dark:disabled:border-white/[0.08] dark:disabled:bg-[#1B1B1D] dark:disabled:text-[#7E7E8C]"
                >
                  =
                </button>
              </div>
            </div>
          )}

          {/* PINNED SIDE-BY-SIDE STICKY BOTTOM RAIL: [Account ▾] + [Save Expense] */}
          <div
            data-qe-sticky-footer
            className={`shrink-0 border-t border-[#111820]/[0.06] dark:border-[var(--border-subtle)] bg-white dark:bg-[var(--surface-card)] px-4 sm:px-5 ${
              isMobileKeyboardOpen
                ? 'py-2'
                : 'pt-2.5 pb-[max(14px,env(safe-area-inset-bottom,0px))]'
            }`}
          >
            <div className="flex items-center gap-2">
              {effectiveType !== 'transfer' && (
                <button
                  ref={accountBtnRef}
                  type="button"
                  data-qe-account-btn
                  disabled={isReadOnlyMemberTx}
                  onClick={() => togglePopover('account')}
                  aria-expanded={activePopover === 'account'}
                  aria-label={
                    effectiveFromAccount
                      ? `Account: ${effectiveFromAccount.name}`
                      : 'Select account'
                  }
                  className={`min-h-[46px] max-w-[44%] sm:max-w-[42%] shrink-0 flex items-center gap-2 rounded-2xl border px-2.5 sm:px-3 text-left transition ${
                    activePopover === 'account'
                      ? 'border-brand-ink bg-accent/60 ring-2 ring-brand-ink/15'
                      : 'border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] hover:border-brand-ink/40'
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
                      className="h-6 w-6 rounded-lg shrink-0"
                    />
                  ) : (
                    <Wallet className="h-4 w-4 text-brand-ink shrink-0" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold text-[#111820] dark:text-[#F2F2F3] leading-tight">
                      {effectiveFromAccount ? effectiveFromAccount.name : 'Wallet'}
                    </span>
                    {fromBalInfo && (
                      <span className="block truncate text-[10px] tabular-nums text-[#738291] dark:text-[#8E8F94] leading-tight">
                        {formatCurrency(fromBalInfo.balance, fromBalInfo.currency, {
                          masked: privacyMode,
                          whole: true,
                        })}
                      </span>
                    )}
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
                data-qe-submit-btn
                disabled={isReadOnlyMemberTx || !parsed.valid || saving || showSavedState}
                className={`flex-1 min-w-0 inline-flex min-h-[46px] items-center justify-center rounded-2xl px-4 text-sm font-semibold tabular-nums transition-colors duration-150 ${
                  showSavedState
                    ? 'bg-[var(--cf-pos)] text-white dark:text-[#0B1220]'
                    : 'btn-primary'
                }`}
              >
                <span className="btn-label-stack">
                  <span data-hidden={showSavedState ? 'true' : undefined}>
                    <span className="truncate">{submitLabel}</span>
                    {parsed.valid && !saving && !editing && <ChevronRight className="h-4 w-4 shrink-0" />}
                  </span>
                  <span data-hidden={showSavedState ? undefined : 'true'}>
                    <Check className="h-4 w-4 shrink-0" weight="bold" />
                    <span>Saved</span>
                  </span>
                </span>
              </button>
            </div>
          </div>
        </form>
      </motion.div>

      {/* Calendar-Style Floating Select Tags Popover (zero vertical shift on the form behind it) */}
      <FloatingPopover
        open={activePopover === 'tags'}
        anchorRef={tagsBtnRef}
        onClose={() => setActivePopover(null)}
        align="right"
        minWidth={276}
        maxWidth={308}
        className="p-3.5 space-y-2.5"
      >
        <div data-qe-tags-popover className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#111820] dark:text-[#F2F2F3]">
              Select tags
            </span>
            <div className="flex items-center gap-2.5">
              {effectiveTags.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    hapticTap();
                    setExtraTagsRaw('');
                  }}
                  className="text-[11px] font-medium text-[#738291] hover:text-brand-ink"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  hapticTap();
                  setActivePopover(null);
                }}
                className="text-[11px] font-semibold text-brand-ink hover:underline"
              >
                Done
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <input
              ref={tagInputRef}
              type="text"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="done"
              value={newTagInput}
              onChange={(e) => setNewTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCustomTag();
                }
              }}
              placeholder="Create tag (e.g. coffee)"
              className="flex-1 min-w-0 min-h-[34px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.10] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-2.5 text-xs text-[#111820] dark:text-[#F2F2F3] placeholder:text-[#8E96A8] focus:border-brand-ink focus:outline-none"
            />
            <button
              type="button"
              disabled={!newTagInput.trim()}
              onClick={handleAddCustomTag}
              className="btn-primary h-[34px] rounded-xl px-2.5 text-xs font-semibold shrink-0 disabled:opacity-45"
            >
              + Add
            </button>
          </div>

          {Array.from(new Set([...effectiveTags, ...recentTags])).length > 0 ? (
            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto overscroll-contain">
              {Array.from(new Set([...effectiveTags, ...recentTags])).map((tag) => {
                const active = effectiveTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      hapticTap();
                      toggleTagChip(tag);
                    }}
                    className={`inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-[11px] font-medium transition ${
                      active
                        ? 'border-brand-ink bg-accent text-brand-ink font-semibold'
                        : 'border-[#E2E0EC] dark:border-white/[0.10] bg-[#F8F7FC] dark:bg-[var(--surface-input)] text-[#4E5D6C] dark:text-[#B3B3B8]'
                    }`}
                  >
                    <span>#{tag}</span>
                    {active && <Check className="h-3 w-3 shrink-0" />}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-[11px] text-[#738291] dark:text-[#8E8F94]">
              Type a tag name above to group related entries.
            </p>
          )}
        </div>
      </FloatingPopover>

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
              : 'text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F7F6FC] dark:hover:bg-[#2A2B2E]'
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
                  : 'text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F7F6FC] dark:hover:bg-[#2A2B2E]'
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
                          : 'border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] text-[#111820] dark:text-[#F1F5F9] hover:border-brand-ink/40'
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
                className="flex-1 min-h-[32px] rounded-lg border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-2.5 text-xs focus:border-brand-ink focus:outline-none"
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
                : 'text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F7F6FC] dark:hover:bg-[#2A2B2E]'
            }`}
          >
            <span>{RECURRING_CADENCE_META[key].label}</span>
            {cadence === key && <Check className="h-3.5 w-3.5" />}
          </button>
        ))}
      </FloatingPopover>

      <ReceiptLightbox
        target={receiptPreviewTarget}
        useSupabase={useSupabaseReceipts}
        onClose={() => setReceiptPreviewTarget(null)}
      />
    </motion.div>,
    document.body
  );
};
