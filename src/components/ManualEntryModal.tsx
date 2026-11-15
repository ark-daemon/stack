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
import { db, type Account, type RecurrenceCadence } from '../db';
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
import { cn, formatCurrency } from '../lib/utils';
import { triggerHaptic } from '../lib/haptics';
import { useSheetDragDismiss } from '../hooks/useSheetDragDismiss';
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

  // Sub-sheet states
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [isCategoryPickerOpen, setIsCategoryPickerOpen] = useState(false);
  const [accountPickerTarget, setAccountPickerTarget] = useState<
    'source' | 'target' | null
  >(null);
  const [isCadencePickerOpen, setIsCadencePickerOpen] = useState(false);

  const phraseInputRef = useRef<HTMLInputElement>(null);
  const receiptFileInputRef = useRef<HTMLInputElement>(null);

  const { sheetRef, backdropRef, dragHandleProps, requestClose } =
    useSheetDragDismiss({
      isOpen,
      onClose,
    });

  // Reset form state whenever modal opens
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

    // Manual / Numpad / Expense / Income / Transfer / Scan launch mode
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
  }, [isOpen, initialMode, initialNote, initialPrefill, accounts]);

  // Live Tier-1 regex parse whenever typing in Quick Entry phrase bar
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

  if (!isOpen) return null;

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
    }

    triggerHaptic('commit');
    requestClose();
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
      <div
        ref={backdropRef}
        className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 emil-modal-backdrop"
        onClick={() => requestClose()}
      >
        <div
          ref={sheetRef}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md rounded-t-[28px] sm:rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] max-h-[92dvh] overflow-y-auto sheet-content emil-modal-sheet"
        >
          {/* Sticky Drag Handle & Header */}
          <div {...dragHandleProps} className="px-5 pt-3 pb-3">
            <div className="w-10 h-1 rounded-full bg-neutral-400/40 dark:bg-white/25 mx-auto mb-3 sm:hidden" />

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => requestClose()}
                className="size-10 rounded-full bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] touch-manipulation transition-transform duration-150 active:scale-[0.95]"
              >
                <X className="size-4.5" />
              </button>

              <h2 className="font-headline text-base font-bold text-[var(--text-primary)]">
                {headerTitle}
              </h2>

              <button
                type="button"
                aria-label={
                  surfaceMode === 'quick'
                    ? 'Switch to numpad entry'
                    : 'Switch to quick phrase entry'
                }
                onClick={() => {
                  const next = surfaceMode === 'quick' ? 'numpad' : 'quick';
                  setSurfaceMode(next);
                  if (next === 'quick') {
                    setTimeout(() => phraseInputRef.current?.focus(), 100);
                  }
                }}
                className="h-10 px-3 rounded-full bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1.5 touch-manipulation transition-transform duration-150 active:scale-[0.95]"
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
                    <Zap className="size-3.5 text-amber-400" />
                    <span>Quick</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Scan Receipt Banner (when opened via Scan Receipt) */}
          {initialMode === 'scan' && (
            <div className="mx-5 mb-3 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                  <Camera className="size-4 text-[#007AFF] dark:text-[#0A84FF]" />
                  <span>Scan a Receipt Photo</span>
                </div>
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={() => receiptFileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-full bg-[#007AFF] dark:bg-[#0A84FF] text-white text-xs font-semibold flex items-center gap-1.5 touch-manipulation active:scale-[0.96] disabled:opacity-50"
                >
                  {aiBusy ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Camera className="size-3.5" />
                  )}
                  <span>{aiBusy ? 'Reading...' : 'Choose Photo'}</span>
                </button>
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
                <div className="text-[11px] text-amber-500 dark:text-amber-400 flex items-center justify-between gap-2">
                  <span>{receiptError}</span>
                  {onOpenSettings && !geminiApiKey.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        requestClose();
                        onOpenSettings();
                      }}
                      className="underline font-semibold shrink-0"
                    >
                      Open Settings
                    </button>
                  )}
                </div>
              )}
              {!geminiApiKey.trim() && !receiptError && (
                <p className="text-[11px] text-[var(--text-muted)]">
                  Uses your free Gemini API key from Settings when you upload a photo, or enter details manually below.
                </p>
              )}
            </div>
          )}

          {/* QUICK ENTRY INPUT ROW */}
          {surfaceMode === 'quick' && (
            <div className="px-5 pb-3 border-b border-[var(--border-subtle)]/70">
              <div className="flex items-center gap-2.5 py-1.5">
                {aiBusy ? (
                  <Loader2 className="size-4.5 animate-spin text-[#007AFF] shrink-0" />
                ) : (
                  <Zap className="size-4.5 text-amber-400 fill-amber-400 shrink-0" />
                )}
                <input
                  ref={phraseInputRef}
                  type="text"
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
                  className="w-full min-w-0 bg-transparent text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none font-medium"
                />
                {phrase && (
                  <button
                    type="button"
                    aria-label="Clear quick entry"
                    onClick={() => {
                      setPhrase('');
                      setAmountStr('0');
                      setForeignHint(null);
                      phraseInputRef.current?.focus();
                    }}
                    className="size-6 rounded-full bg-[var(--bg-elevated)] text-[var(--text-muted)] flex items-center justify-center shrink-0"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>

              {phrase.trim() && !liveParsed && aiParsingEnabled && geminiApiKey.trim() && (
                <button
                  type="button"
                  onClick={handleAiPhraseParse}
                  className="mt-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#007AFF]/12 text-[#007AFF] dark:text-[#38BDF8] text-xs font-semibold"
                >
                  <Sparkles className="size-3.5" />
                  <span>Parse phrase with AI</span>
                </button>
              )}
            </div>
          )}

          {/* TRY THESE EXAMPLES (when Quick Entry phrase has not matched yet) */}
          {showQuickEmptyExamples && (
            <div className="px-5 pt-4 pb-2 space-y-3">
              <div className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                Try these examples
              </div>
              <div className="flex flex-wrap gap-2">
                {QUICK_EXAMPLE_ROWS.map((ex) => (
                  <button
                    key={ex.phrase}
                    type="button"
                    onClick={() => {
                      setPhrase(ex.phrase);
                      triggerHaptic('snap');
                    }}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-full bg-[var(--bg-elevated)]/80 hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)]/80 text-left touch-manipulation transition-transform duration-140 active:scale-[0.97]"
                  >
                    <span className="font-mono text-xs font-medium text-[var(--text-primary)]">
                      {ex.phrase}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {ex.tag}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* CONFIRMATION CARD / MANUAL ENTRY FORM */}
          {(hasParsedPreview || surfaceMode === 'numpad' || initialMode === 'scan') && (
            <div className="px-5 pt-4 space-y-3.5">
              {/* Type Segmented Control (Manual mode) OR Compact Status Pill (Quick Entry Confirmation) */}
              {surfaceMode === 'numpad' ? (
                <SegmentedControl
                  value={txType}
                  onChange={(nextType) => {
                    setTxType(nextType);
                    if (nextType === 'expense') setCategory('Food & Dining');
                    if (nextType === 'income') setCategory('Salary');
                    if (nextType === 'transfer') setCategory('Internal Transfer');
                  }}
                  itemClassName="capitalize font-subheadline"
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
                      activeClassName:
                        'text-[#007AFF] dark:text-[#0A84FF] font-bold',
                    },
                  ]}
                />
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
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
                      'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border touch-manipulation active:scale-[0.96]',
                      txType === 'expense' &&
                        'bg-rose-500/12 text-rose-500 dark:text-rose-400 border-rose-500/25',
                      txType === 'income' &&
                        'bg-emerald-500/12 text-emerald-500 dark:text-emerald-400 border-emerald-500/25',
                      txType === 'transfer' &&
                        'bg-[#007AFF]/12 text-[#007AFF] dark:text-[#0A84FF] border-[#007AFF]/25'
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
                  </button>

                  {txType !== 'transfer' && numericAmount > 0 && (
                    <button
                      type="button"
                      onClick={handleSaveAsTemplate}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] touch-manipulation active:scale-[0.96]"
                    >
                      <BookmarkPlus className="size-3.5" />
                      <span>{templateSavedMsg ? 'Saved!' : 'Template'}</span>
                    </button>
                  )}
                </div>
              )}

              {/* Hero Amount + Merchant Note */}
              <div className="space-y-1">
                <div className="flex items-baseline gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() =>
                      setSurfaceMode((m) => (m === 'quick' ? 'numpad' : 'quick'))
                    }
                    className={cn(
                      'text-3xl font-extrabold tabular-nums tracking-tight text-left touch-manipulation',
                      txType === 'expense' &&
                        'text-rose-500 dark:text-rose-400',
                      txType === 'income' &&
                        'text-emerald-500 dark:text-emerald-400',
                      txType === 'transfer' &&
                        'text-[#007AFF] dark:text-[#0A84FF]'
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
                    <span className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
                      ({foreignHint.amount.toLocaleString()}{' '}
                      {foreignHint.currency})
                    </span>
                  )}
                </div>

                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Merchant or short note (e.g. Grab, Ramen dinner)"
                  className="w-full bg-transparent text-[16px] sm:text-sm font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none py-0.5"
                />
              </div>

              {/* Stacked Interactive Field Rows (Date, Category, Account) */}
              <div className="space-y-2">
                {/* Date Row */}
                <button
                  type="button"
                  onClick={() => setIsDatePickerOpen(true)}
                  className="w-full min-h-[52px] px-3.5 py-2 rounded-2xl bg-[var(--bg-elevated)]/70 hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)]/80 flex items-center justify-between gap-3 text-left touch-manipulation transition-transform duration-140 active:scale-[0.985]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="size-8 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 text-[var(--text-secondary)]">
                      <Calendar className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-[var(--text-muted)]">
                        Date
                      </div>
                      <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                        {formatDateRowLabel(selectedDateIso)}
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="size-4 text-[var(--text-muted)] shrink-0" />
                </button>

                {/* Category Row (for Expense & Income) */}
                {txType !== 'transfer' && (
                  <button
                    type="button"
                    onClick={() => setIsCategoryPickerOpen(true)}
                    className="w-full min-h-[52px] px-3.5 py-2 rounded-2xl bg-[var(--bg-elevated)]/70 hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)]/80 flex items-center justify-between gap-3 text-left touch-manipulation transition-transform duration-140 active:scale-[0.985]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="size-8 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 text-base">
                        {getCategoryEmoji(category)}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium text-[var(--text-muted)]">
                          Category
                        </div>
                        <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                          {category}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="size-4 text-[var(--text-muted)] shrink-0" />
                  </button>
                )}

                {/* Account Row */}
                <button
                  type="button"
                  onClick={() => setAccountPickerTarget('source')}
                  className="w-full min-h-[52px] px-3.5 py-2 rounded-2xl bg-[var(--bg-elevated)]/70 hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)]/80 flex items-center justify-between gap-3 text-left touch-manipulation transition-transform duration-140 active:scale-[0.985]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="size-8 rounded-xl flex items-center justify-center shrink-0 text-white shadow-2xs"
                      style={{
                        background:
                          selectedSource?.accentColor ||
                          (selectedSource?.isShared ? '#007AFF' : '#6366F1'),
                      }}
                    >
                      {selectedSource?.isShared ? (
                        <Users className="size-4" />
                      ) : (
                        <Wallet className="size-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-[var(--text-muted)] flex items-center gap-1.5">
                        <span>
                          {txType === 'transfer' ? 'From Account' : 'Account'}
                        </span>
                        {selectedSource?.isShared && (
                          <span className="text-[10px] font-semibold text-[#007AFF] dark:text-[#38BDF8]">
                            • Shared
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                        {selectedSource?.isPocket
                          ? `↳ ${selectedSource.name}`
                          : selectedSource?.name || 'Choose account'}
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="size-4 text-[var(--text-muted)] shrink-0" />
                </button>

                {/* Transfer Target Account Row */}
                {txType === 'transfer' && (
                  <button
                    type="button"
                    onClick={() => setAccountPickerTarget('target')}
                    className="w-full min-h-[52px] px-3.5 py-2 rounded-2xl bg-[var(--bg-elevated)]/70 hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)]/80 flex items-center justify-between gap-3 text-left touch-manipulation transition-transform duration-140 active:scale-[0.985]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="size-8 rounded-xl bg-[#007AFF]/15 text-[#007AFF] dark:text-[#0A84FF] flex items-center justify-center shrink-0">
                        <ArrowRightLeft className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium text-[var(--text-muted)]">
                          To Account
                        </div>
                        <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                          {selectedTarget?.isPocket
                            ? `↳ ${selectedTarget.name}`
                            : selectedTarget?.name || 'Choose target'}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="size-4 text-[var(--text-muted)] shrink-0" />
                  </button>
                )}
              </div>

              {/* Make Recurring Switch + Cadence Pill */}
              {txType !== 'transfer' && (
                <div className="flex items-center justify-between gap-3 py-1 px-1">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="size-8 rounded-xl bg-[var(--bg-elevated)] flex items-center justify-center shrink-0 text-[var(--text-secondary)]">
                      <Repeat className="size-4" />
                    </span>
                    <span className="text-sm font-medium text-[var(--text-primary)]">
                      Make recurring
                    </span>
                    {isRecurring && (
                      <button
                        type="button"
                        onClick={() => setIsCadencePickerOpen(true)}
                        className="px-2.5 py-1 rounded-full bg-[#007AFF]/15 text-[#007AFF] dark:text-[#0A84FF] text-xs font-semibold flex items-center gap-1 touch-manipulation active:scale-[0.96]"
                      >
                        <span>{getCadenceLabel(cadence)}</span>
                        <ChevronRight className="size-3" />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={isRecurring}
                    aria-label="Make recurring"
                    onClick={() => {
                      const next = !isRecurring;
                      setIsRecurring(next);
                      triggerHaptic('snap');
                      if (next) {
                        setIsCadencePickerOpen(true);
                      }
                    }}
                    className={cn(
                      'w-12 h-7 rounded-full p-0.5 transition-colors duration-180 flex items-center shrink-0 touch-manipulation',
                      isRecurring
                        ? 'bg-[#007AFF] dark:bg-[#0A84FF] justify-end'
                        : 'bg-neutral-400/35 dark:bg-white/20 justify-start'
                    )}
                  >
                    <span className="size-6 rounded-full bg-white shadow-sm" />
                  </button>
                </div>
              )}

              {/* Tags Input Bar (#vietnam2025) */}
              <div className="rounded-2xl bg-[var(--bg-elevated)]/70 border border-[var(--border-subtle)]/80 px-3.5 py-2 flex flex-wrap items-center gap-1.5">
                <Hash className="size-4 text-[var(--text-muted)] shrink-0" />
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#007AFF]/15 text-[#007AFF] dark:text-[#38BDF8] text-xs font-semibold"
                  >
                    <span>#{tag}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${tag} tag`}
                      onClick={() =>
                        setTags((prev) => prev.filter((t) => t !== tag))
                      }
                      className="hover:opacity-75"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={handleTagKeyDown}
                  onBlur={() => commitTagToken(tagInput)}
                  placeholder="Add tags (e.g. #trip)"
                  className="flex-1 min-w-[110px] bg-transparent text-[16px] sm:text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none py-1"
                />
              </div>

              {/* Optional Tactile Numpad (when opened in Numpad / Expense / Income / Transfer mode) */}
              {surfaceMode === 'numpad' && (
                <div className="grid grid-cols-3 gap-2 pt-1">
                  {NUMPAD_KEYS.map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleKeyPress(key)}
                      className="h-11 rounded-xl bg-[var(--bg-elevated)] hover:opacity-90 border border-[var(--border-subtle)] text-base font-bold text-[var(--text-primary)] flex items-center justify-center tabular-nums touch-manipulation transition-transform duration-120 active:scale-[0.95]"
                    >
                      {key === 'DEL' ? <Delete className="size-5" /> : key}
                    </button>
                  ))}
                </div>
              )}

              {/* Primary Add / Save Action */}
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={numericAmount <= 0}
                  className={cn(
                    'w-full sm:w-auto px-5 py-3.5 rounded-full font-bold text-sm text-white flex items-center justify-center gap-2 touch-manipulation transition-transform duration-140 active:scale-[0.97]',
                    numericAmount > 0
                      ? 'bg-[#007AFF] dark:bg-[#0A84FF] hover:opacity-95 cursor-pointer shadow-md'
                      : 'bg-[#007AFF]/40 dark:bg-[#0A84FF]/40 cursor-not-allowed'
                  )}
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
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Layered Native-Style Sub-Sheets */}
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
