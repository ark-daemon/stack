import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowRightLeft,
  ArrowUpRight,
  BookmarkPlus,
  Calendar,
  Calculator,
  Camera,
  Check,
  ChevronRight,
  Delete,
  Hash,
  Loader2,
  Repeat,
  Sparkles,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { format, isToday, isYesterday, parseISO } from 'date-fns';
import { Switch, SwitchThumb } from '@ui-sdk/react/switch';
import { db, type Account, type RecurrenceCadence } from '../db';
import { recordTransaction } from '../domain/ledger';
import { scheduleBackgroundAutoSync } from '../services/sync';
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
import { cn, formatCurrency } from '../lib/utils';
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

const NUMPAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'DEL'];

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

export const ManualEntryModal: React.FC<ManualEntryModalProps> = ({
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
  const [surfaceMode, setSurfaceMode] = useState<'quick' | 'numpad'>(
    initialMode === 'quick' ? 'quick' : 'numpad'
  );
  const [phrase, setPhrase] = useState('');
  const [txType, setTxType] = useState<'expense' | 'income' | 'transfer'>('expense');
  const [amountStr, setAmountStr] = useState('0');
  const [category, setCategory] = useState<string>('Food & Dining');
  const [sourceAccountId, setSourceAccountId] = useState<string>('gcash');
  const [targetAccountId, setTargetAccountId] = useState<string>('gotyme');
  const [note, setNote] = useState('');
  const [selectedDateIso, setSelectedDateIso] = useState<string>(() =>
    new Date().toISOString()
  );
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [cadence, setCadence] = useState<RecurrenceCadence>('monthly');
  const [foreignHint, setForeignHint] = useState<{
    currency: string;
    amount: number;
  } | null>(null);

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
  const receiptFileInputRef = useRef<HTMLInputElement>(null);

  // Exclude `accounts` from deps so background Dexie updates do not wipe active typing
  useEffect(() => {
    if (!isOpen) return;

    const defaultSrc =
      accounts.find((a) => a.id === 'gotyme') ||
      accounts.find((a) => a.id === 'gcash') ||
      accounts[0];
    const defaultDst =
      accounts.find((a) => a.id !== defaultSrc?.id && !a.isPocket) ||
      accounts.find((a) => a.id !== defaultSrc?.id) ||
      defaultSrc;

    setReceiptError(null);
    setTemplateSavedMsg(false);
    setIsRecurring(false);
    setCadence('monthly');
    setTagInput('');
    setIsDatePickerOpen(false);
    setIsCategoryPickerOpen(false);
    setAccountPickerTarget(null);
    setIsCadencePickerOpen(false);

    if (initialPrefill && initialPrefill.amount) {
      setSurfaceMode('quick');
      setPhrase(initialNote || '');
      setTxType(initialPrefill.type || 'expense');
      setAmountStr(String(initialPrefill.amount));
      setCategory(initialPrefill.category || 'Food & Dining');
      setSourceAccountId(
        initialPrefill.sourceAccountId || defaultSrc?.id || 'gcash'
      );
      if (initialPrefill.targetAccountId) {
        setTargetAccountId(initialPrefill.targetAccountId);
      } else if (defaultDst) {
        setTargetAccountId(defaultDst.id);
      }
      setNote(initialPrefill.note || '');
      setSelectedDateIso(initialPrefill.dateIso || new Date().toISOString());
      setTags(initialPrefill.tags || []);
      setForeignHint(
        initialPrefill.foreignCurrency && initialPrefill.foreignAmount
          ? {
              currency: initialPrefill.foreignCurrency,
              amount: initialPrefill.foreignAmount,
            }
          : null
      );
      return;
    }

    if (initialMode === 'quick') {
      setSurfaceMode('quick');
      setPhrase(initialNote);
      if (!initialNote.trim()) {
        setTxType('expense');
        setAmountStr('0');
        setCategory('Food & Dining');
        setSourceAccountId(defaultSrc?.id || 'gcash');
        setTargetAccountId(defaultDst?.id || 'gotyme');
        setNote('');
        setSelectedDateIso(new Date().toISOString());
        setTags([]);
        setForeignHint(null);
        setTimeout(() => phraseInputRef.current?.focus(), 140);
      }
      return;
    }

    setSurfaceMode(initialMode === 'scan' ? 'quick' : 'numpad');
    setPhrase('');
    const nextType =
      initialMode === 'income' || initialMode === 'transfer'
        ? initialMode
        : 'expense';
    setTxType(nextType);
    setAmountStr('0');
    setCategory(
      nextType === 'income'
        ? 'Salary'
        : nextType === 'transfer'
        ? 'Internal Transfer'
        : 'Food & Dining'
    );
    setSourceAccountId(defaultSrc?.id || 'gcash');
    setTargetAccountId(defaultDst?.id || 'gotyme');
    setNote(initialNote);
    setSelectedDateIso(new Date().toISOString());
    setTags([]);
    setForeignHint(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialMode, initialNote, initialPrefill]);

  const liveParsed: ParsedQuickEntry | null = useMemo(() => {
    if (surfaceMode !== 'quick' || !phrase.trim()) return null;
    return previewQuickEntry(phrase, accounts, usdToPhpRate);
  }, [surfaceMode, phrase, accounts, usdToPhpRate]);

  useEffect(() => {
    if (!liveParsed) return;
    setTxType(liveParsed.type);
    setAmountStr(String(liveParsed.amount));
    setCategory(liveParsed.category);
    setSourceAccountId(liveParsed.sourceAccountId);
    if (liveParsed.targetAccountId) {
      setTargetAccountId(liveParsed.targetAccountId);
    }
    setNote(liveParsed.note);
    if (liveParsed.dateIso) {
      setSelectedDateIso(liveParsed.dateIso);
    } else {
      setSelectedDateIso(new Date().toISOString());
    }
    setTags(liveParsed.tags || []);
    if (liveParsed.foreignCurrency && liveParsed.foreignAmount) {
      setForeignHint({
        currency: liveParsed.foreignCurrency,
        amount: liveParsed.foreignAmount,
      });
    } else {
      setForeignHint(null);
    }
  }, [liveParsed]);

  const selectedSource =
    accounts.find((a) => a.id === sourceAccountId) || accounts[0];
  const selectedTarget =
    accounts.find((a) => a.id === targetAccountId) ||
    accounts.find((a) => a.id !== selectedSource?.id) ||
    accounts[0];
  const numericAmount = parseFloat(amountStr) || 0;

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
    if (e.key === 'Enter' || e.key === ',' || e.key === ' ') {
      e.preventDefault();
      commitTagToken(tagInput);
    } else if (e.key === 'Backspace' && !tagInput && tags.length > 0) {
      setTags((prev) => prev.slice(0, -1));
    }
  };

  const handleKeyPress = (key: string) => {
    if (key === 'DEL') {
      setAmountStr((prev) => (prev.length <= 1 ? '0' : prev.slice(0, -1)));
      return;
    }
    if (key === '.') {
      if (amountStr.includes('.')) return;
      setAmountStr((prev) => `${prev}.`);
      return;
    }
    setAmountStr((prev) => {
      if (prev === '0') return key;
      const parts = prev.split('.');
      if (parts[1] && parts[1].length >= 2) return prev;
      return prev + key;
    });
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
        setTxType(parsed.type);
        setAmountStr(String(parsed.amount));
        setCategory(parsed.category);
        setSourceAccountId(parsed.sourceAccountId);
        if (parsed.targetAccountId) setTargetAccountId(parsed.targetAccountId);
        setNote(parsed.note);
        if (parsed.dateIso) setSelectedDateIso(parsed.dateIso);
        if (parsed.tags) setTags(parsed.tags);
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
      setAmountStr(String(result.amount));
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

    await recordTransaction({
      amount: numericAmount,
      currency: selectedSource.currency,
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
      scheduleBackgroundAutoSync();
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

  const formatHeroCurrency = () => {
    if (!selectedSource) return `₱${amountStr}`;
    const num = parseFloat(amountStr);
    if (surfaceMode === 'quick' && Number.isFinite(num) && num > 0) {
      return formatCurrency(num, selectedSource.currency);
    }
    const sym =
      selectedSource.currency === 'USD'
        ? '$'
        : selectedSource.currency === 'USDT'
        ? '₮'
        : '₱';
    return `${sym}${amountStr}`;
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
          className="sm:max-w-md max-h-[92dvh] overflow-y-auto p-0 gap-0 rounded-t-[24px] sm:rounded-2xl bg-card border-border"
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
                  const next = surfaceMode === 'quick' ? 'numpad' : 'quick';
                  setSurfaceMode(next);
                  if (next === 'quick') {
                    setTimeout(() => phraseInputRef.current?.focus(), 100);
                  }
                }}
                className="rounded-full gap-1.5 text-xs font-semibold"
                title={
                  surfaceMode === 'quick' ? 'Open numpad' : 'Quick phrase mode'
                }
              >
                {surfaceMode === 'quick' ? (
                  <>
                    <Calculator className="size-3.5" />
                    <span>123</span>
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
                    onChange={(e) => setPhrase(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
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
                        setAmountStr('0');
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
                        setPhrase(ex.phrase);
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

            {(hasParsedPreview || surfaceMode === 'numpad' || initialMode === 'scan') && (
              <div className="px-5 pt-4 space-y-3.5">
                {surfaceMode === 'numpad' ? (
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
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() =>
                        setSurfaceMode((m) => (m === 'quick' ? 'numpad' : 'quick'))
                      }
                      className={cn(
                        'text-3xl font-extrabold tabular-nums tracking-tight text-left touch-manipulation',
                        txType === 'expense' &&
                          'text-rose-600 dark:text-rose-400',
                        txType === 'income' &&
                          'text-emerald-600 dark:text-emerald-400',
                        txType === 'transfer' && 'text-primary'
                      )}
                      title="Tap to edit amount with keypad"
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

                {surfaceMode === 'numpad' && (
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    {NUMPAD_KEYS.map((key) => (
                      <Button
                        key={key}
                        type="button"
                        variant="secondary"
                        aria-label={key === 'DEL' ? 'Delete digit' : undefined}
                        onClick={() => handleKeyPress(key)}
                        className="h-11 rounded-xl border border-border text-base font-bold tabular-nums"
                      >
                        {key === 'DEL' ? <Delete className="size-5" /> : key}
                      </Button>
                    ))}
                  </div>
                )}

                <div className="flex justify-end pt-1">
                  <Button
                    type="button"
                    onClick={handleSave}
                    disabled={numericAmount <= 0}
                    size="lg"
                    className="w-full sm:w-auto px-5 rounded-full font-bold gap-2"
                  >
                    {numericAmount > 0 && surfaceMode === 'numpad' && (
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
