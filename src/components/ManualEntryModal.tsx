import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowRightLeft,
  ArrowUpRight,
  BookmarkPlus,
  Calendar,
  Camera,
  Check,
  ChevronRight,
  Hash,
  Loader2,
  Repeat,
  SlidersHorizontal,
  Sparkles,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { format, isToday, isYesterday, parseISO } from 'date-fns';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import {
  NumberInput,
  NumberInputControl,
  NumberInputGroup,
} from '@ui-sdk/react/number-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select';
import { Switch, SwitchThumb } from '@ui-sdk/react/switch';
import { db, type Account, type CurrencyCode, type RecurrenceCadence } from '../db';
import { convertCurrency, getCachedFxRateSync } from '../services/fx';
import { recordTransaction } from '../domain/ledger';
import {
  advanceRecurringDueDate,
  getCadenceLabel,
  getCategoryEmoji,
  saveQuickTemplate,
} from '../domain/entryConfig';
import { previewQuickEntry, ingestQuickEntry } from '../domain/quickEntry';
import {
  scanReceiptWithGemini,
  type ParsedQuickEntry,
} from '../services/parser';
import { Button } from './ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { Input } from './ui/input';
import {
  cn,
  formatCurrency,
  getCurrencyMeta,
  SUPPORTED_CURRENCIES,
} from '../lib/utils';
import { triggerHaptic } from '../lib/haptics';
import { SegmentedControl } from './SegmentedControl';
import { DatePickerSubSheet } from './entry/DatePickerSubSheet';
import { CategoryPickerSubSheet } from './entry/CategoryPickerSubSheet';
import { AccountPickerSubSheet } from './entry/AccountPickerSubSheet';
import { CadencePickerSubSheet } from './entry/CadencePickerSubSheet';

export type EntryModalLaunchMode =
  | 'quick'
  | 'expense'
  | 'income'
  | 'transfer'
  | 'scan';

interface ManualEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: Account[];
  initialNote?: string;
  initialMode?: EntryModalLaunchMode;
  initialPrefill?: Partial<ParsedQuickEntry> | null;
  aiParsingEnabled?: boolean;
  geminiApiKey?: string;
  usdToPhpRate?: number;
  onOpenSettings?: () => void;
}

const QUICK_EXAMPLE_ROWS: { phrase: string; tag: string }[] = [
  { phrase: '378 grab', tag: 'Expense' },
  { phrase: '+45,000 salary', tag: 'Income' },
  { phrase: '1.5k sm groceries', tag: '×1,000' },
  { phrase: '$12.99 spotify', tag: '$ symbol' },
  { phrase: 'S$8.50 bubble tea', tag: 'Prefixed symbol' },
  { phrase: '85,000 VND pho', tag: 'ISO currency' },
  { phrase: '249.75 mcdo last friday', tag: 'Relative date' },
  { phrase: '850 dentist apr 1', tag: 'Specific date' },
  { phrase: '5k transfer', tag: 'Transfer' },
];

function formatDateRowLabel(iso: string): string {
  const parsed = parseISO(iso);
  if (Number.isNaN(parsed.getTime())) return 'Today';
  if (isToday(parsed)) return 'Today';
  if (isYesterday(parsed)) return 'Yesterday';
  return format(parsed, 'MMM d, yyyy');
}

interface InitialDraftState {
  surfaceMode: 'quick' | 'manual';
  phrase: string;
  txType: 'expense' | 'income' | 'transfer';
  amountValue: number | null;
  category: string;
  sourceAccountId: string;
  targetAccountId: string;
  note: string;
  selectedDateIso: string;
  tags: string[];
  foreignHint: { currency: string; amount: number } | null;
}

function buildInitialDraftState(
  accounts: Account[],
  initialMode: EntryModalLaunchMode,
  initialNote: string,
  initialPrefill: Partial<ParsedQuickEntry> | null,
  usdToPhpRate?: number
): InitialDraftState {
  const defaultSrc =
    accounts.find((a) => a.id === 'gotyme') ||
    accounts.find((a) => a.id === 'gcash') ||
    accounts[0];
  const defaultDst =
    accounts.find((a) => a.id !== defaultSrc?.id && !a.isPocket) ||
    accounts.find((a) => a.id !== defaultSrc?.id) ||
    defaultSrc;

  if (initialPrefill && initialPrefill.amount) {
    return {
      surfaceMode: 'quick',
      phrase: initialNote || '',
      txType: initialPrefill.type || 'expense',
      amountValue: initialPrefill.amount,
      category: initialPrefill.category || 'Food & Dining',
      sourceAccountId: initialPrefill.sourceAccountId || defaultSrc?.id || 'gcash',
      targetAccountId:
        initialPrefill.targetAccountId || defaultDst?.id || 'gotyme',
      note: initialPrefill.note || '',
      selectedDateIso: initialPrefill.dateIso || new Date().toISOString(),
      tags: initialPrefill.tags || [],
      foreignHint:
        initialPrefill.foreignCurrency && initialPrefill.foreignAmount
          ? {
              currency: initialPrefill.foreignCurrency,
              amount: initialPrefill.foreignAmount,
            }
          : null,
    };
  }

  if (initialMode === 'quick') {
    const preParsed = initialNote.trim()
      ? previewQuickEntry(initialNote, accounts, usdToPhpRate)
      : null;
    if (preParsed) {
      return {
        surfaceMode: 'quick',
        phrase: initialNote,
        txType: preParsed.type,
        amountValue: preParsed.amount,
        category: preParsed.category,
        sourceAccountId: preParsed.sourceAccountId,
        targetAccountId:
          preParsed.targetAccountId || defaultDst?.id || 'gotyme',
        note: preParsed.note,
        selectedDateIso: preParsed.dateIso || new Date().toISOString(),
        tags: preParsed.tags || [],
        foreignHint:
          preParsed.foreignCurrency && preParsed.foreignAmount
            ? {
                currency: preParsed.foreignCurrency,
                amount: preParsed.foreignAmount,
              }
            : null,
      };
    }

    return {
      surfaceMode: 'quick',
      phrase: initialNote,
      txType: 'expense',
      amountValue: null,
      category: 'Food & Dining',
      sourceAccountId: defaultSrc?.id || 'gcash',
      targetAccountId: defaultDst?.id || 'gotyme',
      note: '',
      selectedDateIso: new Date().toISOString(),
      tags: [],
      foreignHint: null,
    };
  }

  const nextType =
    initialMode === 'income' || initialMode === 'transfer'
      ? initialMode
      : 'expense';

  return {
    surfaceMode: initialMode === 'scan' ? 'quick' : 'manual',
    phrase: '',
    txType: nextType,
    amountValue: null,
    category:
      nextType === 'income'
        ? 'Salary'
        : nextType === 'transfer'
        ? 'Internal Transfer'
        : 'Food & Dining',
    sourceAccountId: defaultSrc?.id || 'gcash',
    targetAccountId: defaultDst?.id || 'gotyme',
    note: initialNote,
    selectedDateIso: new Date().toISOString(),
    tags: [],
    foreignHint: null,
  };
}

export const ManualEntryModal: React.FC<ManualEntryModalProps> = (props) => {
  if (!props.isOpen) return null;
  return <ManualEntryModalInner {...props} />;
};

const ManualEntryModalInner: React.FC<ManualEntryModalProps> = ({
  isOpen,
  onClose,
  accounts,
  initialNote = '',
  initialMode = 'quick',
  initialPrefill = null,
  aiParsingEnabled = false,
  geminiApiKey = '',
  usdToPhpRate,
  onOpenSettings,
}) => {
  const [initialDraft] = useState<InitialDraftState>(() =>
    buildInitialDraftState(
      accounts,
      initialMode,
      initialNote,
      initialPrefill,
      usdToPhpRate
    )
  );
  const [surfaceMode, setSurfaceMode] = useState<'quick' | 'manual'>(
    initialDraft.surfaceMode
  );
  const [phrase, setPhrase] = useState(initialDraft.phrase);
  const [txType, setTxType] = useState<'expense' | 'income' | 'transfer'>(
    initialDraft.txType
  );
  const [amountValue, setAmountValue] = useState<number | null>(
    initialDraft.amountValue
  );
  const [category, setCategory] = useState<string>(initialDraft.category);
  const [sourceAccountId, setSourceAccountId] = useState<string>(
    initialDraft.sourceAccountId
  );
  const [targetAccountId, setTargetAccountId] = useState<string>(
    initialDraft.targetAccountId
  );
  const initialSourceCurr =
    accounts.find((a) => a.id === initialDraft.sourceAccountId)?.currency ||
    'PHP';
  const [entryCurrency, setEntryCurrency] = useState<CurrencyCode>(
    initialSourceCurr
  );
  const [currencyCustomized, setCurrencyCustomized] = useState(false);
  const [note, setNote] = useState(initialDraft.note);
  const [selectedDateIso, setSelectedDateIso] = useState<string>(
    initialDraft.selectedDateIso
  );
  const [tags, setTags] = useState<string[]>(initialDraft.tags);
  const [tagInput, setTagInput] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [cadence, setCadence] = useState<RecurrenceCadence>('monthly');
  const [foreignHint, setForeignHint] = useState<{
    currency: string;
    amount: number;
  } | null>(initialDraft.foreignHint);

  const [aiBusy, setAiBusy] = useState(false);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [templateSavedMsg, setTemplateSavedMsg] = useState(false);

  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [isCategoryPickerOpen, setIsCategoryPickerOpen] = useState(false);
  const [accountPickerTarget, setAccountPickerTarget] = useState<
    'source' | 'target' | null
  >(null);
  const [isCadencePickerOpen, setIsCadencePickerOpen] = useState(false);

  const phraseInputRef = useRef<HTMLInputElement>(null);
  const amountInputRef = useRef<HTMLInputElement>(null);
  const receiptFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialMode === 'quick' && !initialNote.trim()) {
      const timer = window.setTimeout(
        () => phraseInputRef.current?.focus(),
        140
      );
      return () => window.clearTimeout(timer);
    }
    if (initialDraft.surfaceMode === 'manual') {
      const timer = window.setTimeout(
        () => amountInputRef.current?.focus(),
        140
      );
      return () => window.clearTimeout(timer);
    }
  }, [initialMode, initialNote, initialDraft.surfaceMode]);

  const liveParsed: ParsedQuickEntry | null = useMemo(() => {
    if (surfaceMode !== 'quick' || !phrase.trim()) return null;
    return previewQuickEntry(phrase, accounts, usdToPhpRate);
  }, [surfaceMode, phrase, accounts, usdToPhpRate]);

  const applyParsedFields = (parsed: ParsedQuickEntry) => {
    setTxType(parsed.type);
    setAmountValue(parsed.amount);
    setCategory(parsed.category);
    setSourceAccountId(parsed.sourceAccountId);
    if (parsed.targetAccountId) {
      setTargetAccountId(parsed.targetAccountId);
    }
    setNote(parsed.note);
    setSelectedDateIso(parsed.dateIso || new Date().toISOString());
    setTags(parsed.tags || []);
    setForeignHint(
      parsed.foreignCurrency && parsed.foreignAmount
        ? {
            currency: parsed.foreignCurrency,
            amount: parsed.foreignAmount,
          }
        : null
    );
  };

  const applyPhraseInput = (nextPhrase: string) => {
    setPhrase(nextPhrase);
    const parsed = nextPhrase.trim()
      ? previewQuickEntry(nextPhrase, accounts, usdToPhpRate)
      : null;
    if (parsed) {
      applyParsedFields(parsed);
    } else if (!nextPhrase.trim()) {
      setForeignHint(null);
    }
  };

  const selectedSource =
    accounts.find((a) => a.id === sourceAccountId) || accounts[0];
  const selectedTarget =
    accounts.find((a) => a.id === targetAccountId) ||
    accounts.find((a) => a.id !== selectedSource?.id) ||
    accounts[0];
  const numericAmount =
    amountValue !== null && Number.isFinite(amountValue) ? amountValue : 0;

  const hasParsedPreview =
    surfaceMode === 'quick' && (Boolean(liveParsed) || numericAmount > 0);
  const showQuickEmptyExamples =
    surfaceMode === 'quick' && !hasParsedPreview && initialMode !== 'scan';

  const commitTagToken = (raw: string) => {
    const clean = raw.trim().replace(/^#+/, '').toLowerCase();
    if (!clean) {
      setTagInput('');
      return;
    }
    setTags((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    setTagInput('');
  };

  const handleTagKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) {
      return;
    }
    if (e.key === 'Enter' || e.key === ',' || e.key === ' ') {
      e.preventDefault();
      commitTagToken(tagInput);
    } else if (e.key === 'Backspace' && !tagInput && tags.length > 0) {
      setTags((prev) => prev.slice(0, -1));
    }
  };

  const handleAiPhraseParse = async () => {
    if (!phrase.trim() || !geminiApiKey.trim()) return;
    setAiBusy(true);
    try {
      const parsed = await ingestQuickEntry(phrase, accounts, {
        aiParsingEnabled: true,
        geminiApiKey,
        usdToPhpRate,
      });
      if (parsed) {
        applyParsedFields(parsed);
      }
    } finally {
      setAiBusy(false);
    }
  };

  const handleReceiptFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!geminiApiKey.trim()) {
      setReceiptError('Add your Gemini API key in Settings to read receipt photos.');
      return;
    }

    setAiBusy(true);
    setReceiptError(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const base64 = dataUrl.split(',')[1] || '';
      const result = await scanReceiptWithGemini(
        base64,
        file.type || 'image/jpeg',
        accounts,
        geminiApiKey
      );
      if (!result) {
        setReceiptError('Could not read the receipt clearly. You can type or enter it below.');
        return;
      }
      setSurfaceMode('quick');
      setPhrase(`${result.amount} ${result.note}`);
      setTxType(result.type);
      setAmountValue(result.amount);
      setCategory(result.category);
      setSourceAccountId(result.sourceAccountId);
      setNote(result.note);
      if (result.dateIso) setSelectedDateIso(result.dateIso);
      triggerHaptic('snap');
    } catch {
      setReceiptError('Failed to scan receipt. Please try again.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleSave = async () => {
    if (numericAmount <= 0 || !selectedSource) return;

    const finalTags = tagInput.trim()
      ? [
          ...new Set([
            ...tags,
            tagInput.trim().replace(/^#+/, '').toLowerCase(),
          ]),
        ]
      : tags;

    const finalCategory =
      txType === 'transfer' ? 'Internal Transfer' : category;
    const finalNote =
      note.trim() ||
      (txType === 'transfer'
        ? `Transfer to ${selectedTarget?.name || 'Account'}`
        : finalCategory);

    const effectiveCurrency =
      surfaceMode === 'manual' ? entryCurrency : selectedSource.currency;

    await recordTransaction({
      amount: numericAmount,
      usdToPhpRate,
      currency: effectiveCurrency,
      type: txType,
      category: finalCategory,
      sourceAccountId: selectedSource.id,
      targetAccountId: txType === 'transfer' ? selectedTarget?.id : undefined,
      date: selectedDateIso,
      note: finalNote,
      tags: finalTags.length ? finalTags : undefined,
    });

    if (isRecurring && txType !== 'transfer') {
      await db.recurring.put({
        id: `rec-${Date.now()}`,
        name: finalNote,
        amount: numericAmount,
        accountId: selectedSource.id,
        category: finalCategory,
        recurrence: cadence,
        nextDueDate: advanceRecurringDueDate(selectedDateIso, cadence),
      });
    }

    triggerHaptic('commit');
    onClose();
  };

  const handleSaveAsTemplate = () => {
    if (numericAmount <= 0 || txType === 'transfer') return;
    saveQuickTemplate({
      label: note.trim() || category,
      type: txType,
      amount: numericAmount,
      category,
      sourceAccountId: selectedSource?.id,
      note: note.trim() || category,
      tags: tags.length ? tags : undefined,
    });
    triggerHaptic('snap');
    setTemplateSavedMsg(true);
    setTimeout(() => setTemplateSavedMsg(false), 1800);
  };

  const headerTitle =
    surfaceMode === 'quick'
      ? 'Quick Entry'
      : txType === 'income'
      ? 'New Income'
      : txType === 'transfer'
      ? 'New Transfer'
      : 'New Expense';

  const activeEntryCurrency =
    surfaceMode === 'manual'
      ? entryCurrency
      : selectedSource?.currency || 'PHP';
  const currencySymbol = getCurrencyMeta(activeEntryCurrency).symbol.trim();
  const entryCurrencyItems = useMemo(
    () =>
      SUPPORTED_CURRENCIES.map((c) => ({
        value: c.code,
        label: c.code,
      })),
    []
  );
  const effectiveFxRate =
    usdToPhpRate && usdToPhpRate > 0
      ? usdToPhpRate
      : getCachedFxRateSync().usdToPhp;

  const formatHeroCurrency = () => {
    const curr = selectedSource?.currency || 'PHP';
    return formatCurrency(numericAmount, curr);
  };

  return (
    <>
      <Dialog
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
      >
        <DialogContent
          showCloseButton={true}
          className="sm:max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto p-0 gap-0 rounded-2xl bg-card border-border"
        >
          <DialogHeader className="px-5 pt-4 pb-3 border-b border-border/70">
            <div className="flex items-center justify-between gap-2 pr-8">
              <DialogTitle className="font-headline text-base font-bold">
                {headerTitle}
              </DialogTitle>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  const next = surfaceMode === 'quick' ? 'manual' : 'quick';
                  setSurfaceMode(next);
                  window.setTimeout(() => {
                    if (next === 'quick') {
                      phraseInputRef.current?.focus();
                    } else {
                      amountInputRef.current?.focus();
                    }
                  }, 100);
                }}
                className="rounded-full gap-1.5 text-xs font-semibold"
                title={
                  surfaceMode === 'quick'
                    ? 'Switch to manual form'
                    : 'Switch to quick phrase'
                }
              >
                {surfaceMode === 'quick' ? (
                  <>
                    <SlidersHorizontal className="size-3.5" />
                    <span>Manual</span>
                  </>
                ) : (
                  <>
                    <Zap className="size-3.5 text-amber-500" />
                    <span>Quick</span>
                  </>
                )}
              </Button>
            </div>
            <DialogDescription className="sr-only">
              Add an expense, income, or transfer transaction
            </DialogDescription>
          </DialogHeader>

          <div className="pb-5">
            {initialMode === 'scan' && (
              <div className="mx-5 mt-3 mb-2 rounded-2xl bg-muted border border-border p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <Camera className="size-4 text-primary" />
                    <span>Scan a Receipt Photo</span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={aiBusy}
                    onClick={() => receiptFileInputRef.current?.click()}
                    className="rounded-full text-xs font-semibold gap-1.5"
                  >
                    {aiBusy ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Camera className="size-3.5" />
                    )}
                    <span>{aiBusy ? 'Reading...' : 'Choose Photo'}</span>
                  </Button>
                </div>
                <input
                  ref={receiptFileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleReceiptFileChange}
                  className="hidden"
                />
                {receiptError && (
                  <div className="text-[11px] text-amber-600 dark:text-amber-400 flex items-center justify-between gap-2">
                    <span>{receiptError}</span>
                    {onOpenSettings && !geminiApiKey.trim() && (
                      <Button
                        type="button"
                        variant="link"
                        size="xs"
                        onClick={() => {
                          onClose();
                          onOpenSettings();
                        }}
                        className="shrink-0"
                      >
                        Open Settings
                      </Button>
                    )}
                  </div>
                )}
                {!geminiApiKey.trim() && !receiptError && (
                  <p className="text-[11px] text-muted-foreground">
                    Uses your free Gemini API key from Settings when you upload a photo, or enter details manually below.
                  </p>
                )}
              </div>
            )}

            {surfaceMode === 'quick' && (
              <div className="px-5 py-3 border-b border-border/70">
                <div className="flex items-center gap-2">
                  {aiBusy ? (
                    <Loader2 className="size-4.5 animate-spin text-primary shrink-0" />
                  ) : (
                    <Zap className="size-4.5 text-amber-500 fill-amber-500 shrink-0" />
                  )}
                  <Input
                    ref={phraseInputRef}
                    type="text"
                    aria-label="Modal quick transaction phrase"
                    enterKeyHint="done"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={phrase}
                    onChange={(e) => applyPhraseInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        if (e.nativeEvent.isComposing || e.keyCode === 229) {
                          return;
                        }
                        e.preventDefault();
                        if (hasParsedPreview) {
                          void handleSave();
                        } else if (aiParsingEnabled && geminiApiKey.trim()) {
                          void handleAiPhraseParse();
                        }
                      }
                    }}
                    placeholder="378 grab yesterday or +5k salary last friday"
                    className="border-0 bg-transparent shadow-none focus-visible:ring-0 px-0 text-[16px] sm:text-sm font-medium"
                  />
                  {phrase && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon-xs"
                      aria-label="Clear quick entry"
                      onClick={() => {
                        setPhrase('');
                        setAmountValue(null);
                        setForeignHint(null);
                        phraseInputRef.current?.focus();
                      }}
                      className="rounded-full shrink-0"
                    >
                      <X className="size-3.5" />
                    </Button>
                  )}
                </div>

                {phrase.trim() && !liveParsed && aiParsingEnabled && geminiApiKey.trim() && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    onClick={handleAiPhraseParse}
                    className="mt-1.5 rounded-full gap-1.5"
                  >
                    <Sparkles className="size-3.5" />
                    <span>Parse phrase with AI</span>
                  </Button>
                )}
              </div>
            )}

            {showQuickEmptyExamples && (
              <div className="px-5 pt-4 pb-2 space-y-3">
                <div className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  Try these examples
                </div>
                <div className="flex flex-wrap gap-2">
                  {QUICK_EXAMPLE_ROWS.map((ex) => (
                    <Button
                      key={ex.phrase}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        applyPhraseInput(ex.phrase);
                        triggerHaptic('snap');
                      }}
                      className="h-auto rounded-full px-3 py-1.5 gap-2 text-left"
                    >
                      <span className="font-mono text-xs font-medium">
                        {ex.phrase}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {ex.tag}
                      </span>
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {(hasParsedPreview || surfaceMode === 'manual' || initialMode === 'scan') && (
              <div className="px-5 pt-4 space-y-3.5">
                {surfaceMode === 'manual' ? (
                  <SegmentedControl
                    value={txType}
                    onChange={(nextType) => {
                      setTxType(nextType);
                      if (nextType === 'expense') setCategory('Food & Dining');
                      if (nextType === 'income') setCategory('Salary');
                      if (nextType === 'transfer') setCategory('Internal Transfer');
                    }}
                    ariaLabel="Transaction type"
                    itemClassName="capitalize font-subhead"
                    options={[
                      {
                        value: 'expense',
                        label: 'expense',
                        activeClassName: 'text-rose-500 font-bold',
                      },
                      {
                        value: 'income',
                        label: 'income',
                        activeClassName: 'text-emerald-500 font-bold',
                      },
                      {
                        value: 'transfer',
                        label: 'transfer',
                        activeClassName: 'font-bold',
                      },
                    ]}
                  />
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const order: ('expense' | 'income' | 'transfer')[] = [
                          'expense',
                          'income',
                          'transfer',
                        ];
                        const next =
                          order[(order.indexOf(txType) + 1) % order.length];
                        setTxType(next);
                        if (next === 'expense') setCategory('Food & Dining');
                        if (next === 'income') setCategory('Salary');
                        if (next === 'transfer') setCategory('Internal Transfer');
                      }}
                      className={cn(
                        'rounded-full text-xs font-semibold gap-1.5',
                        txType === 'expense' &&
                          'bg-rose-500/12 text-rose-600 dark:text-rose-400 border-rose-500/25',
                        txType === 'income' &&
                          'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/25',
                        txType === 'transfer' &&
                          'bg-accent text-accent-foreground border-primary/25'
                      )}
                      title="Tap to switch Expense / Income / Transfer"
                    >
                      {txType === 'expense' ? (
                        <ArrowUpRight className="size-3.5" />
                      ) : txType === 'income' ? (
                        <ArrowDownLeft className="size-3.5" />
                      ) : (
                        <ArrowRightLeft className="size-3.5" />
                      )}
                      <span className="capitalize">{txType}</span>
                    </Button>

                    {txType !== 'transfer' && numericAmount > 0 && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={handleSaveAsTemplate}
                        className="rounded-full text-[11px] font-medium gap-1"
                      >
                        <BookmarkPlus className="size-3.5" />
                        <span>{templateSavedMsg ? 'Saved!' : 'Template'}</span>
                      </Button>
                    )}
                  </div>
                )}

                <div className="space-y-1.5">
                  {surfaceMode === 'manual' ? (
                    <div className="space-y-2">
                      <div className="flex items-stretch gap-2">
                        <Field className="flex-1 min-w-0">
                          <FieldLabel className="sr-only">
                            Transaction amount
                          </FieldLabel>
                          <NumberInput
                            value={amountValue}
                            onValueChange={(v) => setAmountValue(v)}
                            min={0}
                            step={0.01}
                          >
                            <NumberInputGroup className="h-14 px-3.5 rounded-2xl bg-muted/40 border border-border items-center gap-2 focus-within:ring-2 focus-within:ring-ring">
                              <span
                                aria-hidden="true"
                                className={cn(
                                  'text-2xl font-extrabold tabular-nums select-none',
                                  txType === 'expense' &&
                                    'text-rose-600 dark:text-rose-400',
                                  txType === 'income' &&
                                    'text-emerald-600 dark:text-emerald-400',
                                  txType === 'transfer' && 'text-primary'
                                )}
                              >
                                {txType === 'expense'
                                  ? `-${currencySymbol}`
                                  : txType === 'income'
                                  ? `+${currencySymbol}`
                                  : currencySymbol}
                              </span>
                              <NumberInputControl
                                ref={amountInputRef}
                                inputMode="decimal"
                                placeholder="0.00"
                                className={cn(
                                  'w-full bg-transparent border-0 shadow-none px-0 text-3xl font-extrabold tabular-nums tracking-tight focus:outline-none',
                                  txType === 'expense' &&
                                    'text-rose-600 dark:text-rose-400',
                                  txType === 'income' &&
                                    'text-emerald-600 dark:text-emerald-400',
                                  txType === 'transfer' && 'text-primary'
                                )}
                              />
                            </NumberInputGroup>
                          </NumberInput>
                        </Field>

                        <Field className="w-28 shrink-0">
                          <FieldLabel className="sr-only">
                            Transaction currency
                          </FieldLabel>
                          <Select
                            value={entryCurrency}
                            onValueChange={(v) => {
                              if (v) {
                                setEntryCurrency(v);
                                setCurrencyCustomized(true);
                              }
                            }}
                            items={entryCurrencyItems}
                          >
                            <SelectTrigger className="w-full h-14 px-3 rounded-2xl bg-muted/40 border border-border text-sm font-bold text-foreground">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {entryCurrencyItems.map((c) => (
                                <SelectItem key={c.value} value={c.value}>
                                  <SelectItemIndicator />
                                  {c.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </Field>
                      </div>

                      {selectedSource &&
                        entryCurrency.toUpperCase() !==
                          selectedSource.currency.toUpperCase() &&
                        numericAmount > 0 && (
                          <div className="px-3 py-1.5 rounded-xl bg-accent/60 border border-border text-xs text-muted-foreground flex items-center justify-between gap-2 tabular-nums">
                            <span>
                              {txType === 'income' ? 'Credits' : 'Debits'}{' '}
                              {selectedSource.name} ({selectedSource.currency})
                            </span>
                            <span className="font-semibold text-foreground">
                              ≈{' '}
                              {formatCurrency(
                                convertCurrency(
                                  numericAmount,
                                  entryCurrency,
                                  selectedSource.currency,
                                  effectiveFxRate
                                ),
                                selectedSource.currency
                              )}
                            </span>
                          </div>
                        )}
                    </div>
                  ) : (
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          setSurfaceMode('manual');
                          window.setTimeout(
                            () => amountInputRef.current?.focus(),
                            80
                          );
                        }}
                        className={cn(
                          'text-3xl font-extrabold tabular-nums tracking-tight text-left touch-manipulation',
                          txType === 'expense' &&
                            'text-rose-600 dark:text-rose-400',
                          txType === 'income' &&
                            'text-emerald-600 dark:text-emerald-400',
                          txType === 'transfer' && 'text-primary'
                        )}
                        title="Edit amount with keyboard"
                      >
                        {txType === 'expense'
                          ? '-'
                          : txType === 'income'
                          ? '+'
                          : ''}
                        {formatHeroCurrency()}
                      </button>

                      {foreignHint && (
                        <span className="text-xs font-medium text-muted-foreground tabular-nums">
                          ({foreignHint.amount.toLocaleString()}{' '}
                          {foreignHint.currency})
                        </span>
                      )}
                    </div>
                  )}

                  <Input
                    type="text"
                    aria-label="Transaction note"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Merchant or short note (e.g. Grab, Ramen dinner)"
                    className="border-border bg-muted/40"
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setIsDatePickerOpen(true)}
                    className="w-full h-auto min-h-[52px] px-3.5 py-2 rounded-2xl bg-muted/60 hover:bg-muted border border-border/80 justify-between gap-3 text-left font-normal"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="size-8 rounded-xl bg-card border border-border flex items-center justify-center shrink-0 text-muted-foreground">
                        <Calendar className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium text-muted-foreground">
                          Date
                        </div>
                        <div className="text-sm font-semibold text-foreground truncate">
                          {formatDateRowLabel(selectedDateIso)}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="size-4 text-muted-foreground shrink-0" />
                  </Button>

                  {txType !== 'transfer' && (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setIsCategoryPickerOpen(true)}
                      className="w-full h-auto min-h-[52px] px-3.5 py-2 rounded-2xl bg-muted/60 hover:bg-muted border border-border/80 justify-between gap-3 text-left font-normal"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="size-8 rounded-xl bg-card border border-border flex items-center justify-center shrink-0 text-base">
                          {getCategoryEmoji(category)}
                        </span>
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-muted-foreground">
                            Category
                          </div>
                          <div className="text-sm font-semibold text-foreground truncate">
                            {category}
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="size-4 text-muted-foreground shrink-0" />
                    </Button>
                  )}

                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setAccountPickerTarget('source')}
                    className="w-full h-auto min-h-[52px] px-3.5 py-2 rounded-2xl bg-muted/60 hover:bg-muted border border-border/80 justify-between gap-3 text-left font-normal"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="size-8 rounded-xl flex items-center justify-center shrink-0 text-white shadow-2xs"
                        style={{
                          background:
                            selectedSource?.accentColor ||
                            (selectedSource?.isShared ? '#0284C7' : '#234E68'),
                        }}
                      >
                        {selectedSource?.isShared ? (
                          <Users className="size-4" />
                        ) : (
                          <Wallet className="size-4" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
                          <span>
                            {txType === 'transfer' ? 'From Account' : 'Account'}
                          </span>
                          {selectedSource?.isShared && (
                            <span className="text-[10px] font-semibold text-primary">
                              • Shared
                            </span>
                          )}
                        </div>
                        <div className="text-sm font-semibold text-foreground truncate">
                          {selectedSource?.isPocket
                            ? `↳ ${selectedSource.name}`
                            : selectedSource?.name || 'Choose account'}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="size-4 text-muted-foreground shrink-0" />
                  </Button>

                  {txType === 'transfer' && (
                    <>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => setAccountPickerTarget('target')}
                        className="w-full h-auto min-h-[52px] px-3.5 py-2 rounded-2xl bg-muted/60 hover:bg-muted border border-border/80 justify-between gap-3 text-left font-normal"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="size-8 rounded-xl bg-accent text-accent-foreground flex items-center justify-center shrink-0">
                            <ArrowRightLeft className="size-4" />
                          </span>
                          <div className="min-w-0">
                            <div className="text-[11px] font-medium text-muted-foreground">
                              To Account
                            </div>
                            <div className="text-sm font-semibold text-foreground truncate">
                              {selectedTarget?.isPocket
                                ? `↳ ${selectedTarget.name}`
                                : selectedTarget?.name || 'Choose target'}
                            </div>
                          </div>
                        </div>
                        <ChevronRight className="size-4 text-muted-foreground shrink-0" />
                      </Button>

                      {selectedSource &&
                        selectedTarget &&
                        selectedSource.id !== selectedTarget.id &&
                        selectedSource.currency !== selectedTarget.currency &&
                        numericAmount > 0 && (
                          <div className="px-3 py-1.5 rounded-xl bg-accent/60 border border-border text-xs text-muted-foreground flex items-center justify-between gap-2 tabular-nums">
                            <span>FX transfer credit</span>
                            <span className="font-semibold text-foreground">
                              ≈{' '}
                              {formatCurrency(
                                convertCurrency(
                                  numericAmount,
                                  selectedSource.currency,
                                  selectedTarget.currency,
                                  usdToPhpRate && usdToPhpRate > 0
                                    ? usdToPhpRate
                                    : getCachedFxRateSync().usdToPhp
                                ),
                                selectedTarget.currency
                              )}
                            </span>
                          </div>
                        )}
                    </>
                  )}
                </div>

                {txType !== 'transfer' && (
                  <div className="flex items-center justify-between gap-3 py-1 px-1">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="size-8 rounded-xl bg-muted flex items-center justify-center shrink-0 text-muted-foreground">
                        <Repeat className="size-4" />
                      </span>
                      <span className="text-sm font-medium">
                        Make recurring
                      </span>
                      {isRecurring && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="xs"
                          onClick={() => setIsCadencePickerOpen(true)}
                          className="rounded-full bg-accent text-accent-foreground gap-1"
                        >
                          <span>{getCadenceLabel(cadence)}</span>
                          <ChevronRight className="size-3" />
                        </Button>
                      )}
                    </div>

                    <Switch
                      checked={isRecurring}
                      aria-label="Make recurring"
                      onCheckedChange={(checked) => {
                        setIsRecurring(checked);
                        triggerHaptic('snap');
                        if (checked) {
                          setIsCadencePickerOpen(true);
                        }
                      }}
                      className={cn(
                        'w-11 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0',
                        isRecurring
                          ? 'bg-primary justify-end'
                          : 'bg-muted-foreground/30 justify-start'
                      )}
                    >
                      <SwitchThumb className="size-5 rounded-full bg-background shadow-sm" />
                    </Switch>
                  </div>
                )}

                <div className="rounded-2xl bg-muted/60 border border-border/80 px-3 py-2 flex flex-wrap items-center gap-1.5">
                  <Hash className="size-4 text-muted-foreground shrink-0" />
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-accent text-accent-foreground text-xs font-semibold"
                    >
                      <span>#{tag}</span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`Remove ${tag} tag`}
                        onClick={() =>
                          setTags((prev) => prev.filter((t) => t !== tag))
                        }
                        className="size-4 hover:opacity-75"
                      >
                        <X className="size-3" />
                      </Button>
                    </span>
                  ))}
                  <Input
                    type="text"
                    aria-label="Add transaction tag"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={handleTagKeyDown}
                    onBlur={() => commitTagToken(tagInput)}
                    placeholder="Add tags (e.g. #trip)"
                    className="flex-1 min-w-[110px] h-7 border-0 bg-transparent shadow-none focus-visible:ring-0 px-1 text-xs"
                  />
                </div>

                <div className="flex justify-end pt-1">
                  <Button
                    type="button"
                    onClick={handleSave}
                    disabled={
                      numericAmount <= 0 ||
                      (txType === 'transfer' &&
                        (!selectedTarget ||
                          selectedSource?.id === selectedTarget.id))
                    }
                    size="lg"
                    className="w-full sm:w-auto px-5 rounded-full font-bold gap-2"
                  >
                    {numericAmount > 0 && surfaceMode === 'manual' && (
                      <Check className="size-4 stroke-[2.5]" />
                    )}
                    <span>
                      {surfaceMode === 'quick'
                        ? 'Add Transaction'
                        : `Save ${txType}`}
                    </span>
                    <ArrowRight className="size-4" />
                  </Button>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <DatePickerSubSheet
        isOpen={isDatePickerOpen}
        selectedDateIso={selectedDateIso}
        onSelect={setSelectedDateIso}
        onClose={() => setIsDatePickerOpen(false)}
      />

      <CategoryPickerSubSheet
        isOpen={isCategoryPickerOpen}
        txType={txType}
        selectedCategory={category}
        onSelect={setCategory}
        onClose={() => setIsCategoryPickerOpen(false)}
      />

      <AccountPickerSubSheet
        isOpen={accountPickerTarget !== null}
        title={
          accountPickerTarget === 'target' ? 'To Account' : 'Accounts'
        }
        accounts={accounts}
        selectedAccountId={
          accountPickerTarget === 'target' ? targetAccountId : sourceAccountId
        }
        excludeAccountId={
          accountPickerTarget === 'target' ? sourceAccountId : undefined
        }
        onSelect={(id) => {
          if (accountPickerTarget === 'target') {
            setTargetAccountId(id);
          } else {
            setSourceAccountId(id);
            if (!currencyCustomized) {
              const nextSrc = accounts.find((a) => a.id === id);
              if (nextSrc) setEntryCurrency(nextSrc.currency);
            }
          }
        }}
        onClose={() => setAccountPickerTarget(null)}
      />

      <CadencePickerSubSheet
        isOpen={isCadencePickerOpen}
        selectedCadence={cadence}
        onSelect={(nextCadence) => {
          setCadence(nextCadence);
          setIsRecurring(true);
        }}
        onClose={() => setIsCadencePickerOpen(false)}
      />
    </>
  );
};
