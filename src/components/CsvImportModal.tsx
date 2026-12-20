import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FolderPlus,
  Loader2,
  Scale,
  Sparkles,
  Upload,
} from './icons';
import {useFinance} from '../context/FinanceContext';
import {toast} from 'sonner';
import {
  CSV_APP_PRESETS,
  MAX_CSV_FILE_BYTES,
  MAX_IMPORT_ROWS,
  buildAutoCategoryInput,
  buildColumnMappingForPreset,
  buildCsvImportPreview,
  buildSampleCsvTemplate,
  detectCsvPreset,
  parseCsvText,
  type AmountSignMode,
  type CsvColumnMapping,
  type CsvPreviewRow,
  type DateFormatPreference,
  type ParsedCsvTable,
  type ResolvedCsvPresetId,
} from '../lib/csvImport';
import {formatCurrency, formatShortDate, getTodayISO} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import {buildAccountSelectGroups} from '../lib/selectOptions';
import {CATEGORY_COLOR_META, type CurrencyCode} from '../types/finance';
import {SelectDropdown, type SelectOption} from './SelectDropdown';
import {SheetModal} from './SheetModal';

interface CsvImportModalProps {
  open: boolean;
  onClose: () => void;
  onViewTransactions?: () => void;
}

type WizardStep = 'upload' | 'map' | 'preview' | 'importing' | 'done';
type PreviewFilter = 'all' | 'ready' | 'duplicate' | 'error';

const MAX_DISPLAY_PREVIEW_ROWS = 50;

const DATE_FORMAT_OPTIONS: SelectOption[] = [
  {value: 'auto', label: 'Auto-detect (Recommended)'},
  {value: 'mdy', label: 'MM/DD/YYYY (US)'},
  {value: 'dmy', label: 'DD/MM/YYYY (PH / UK / EU)'},
  {value: 'ymd', label: 'YYYY-MM-DD (ISO)'},
];

const SIGN_MODE_OPTIONS: SelectOption[] = [
  {value: 'negative_expense', label: 'Negative (-) = Expense, Positive = Income'},
  {value: 'positive_expense', label: 'Positive (+) = Expense, Negative = Income'},
];

const EMPTY_OPTION: SelectOption = {value: '', label: '(Skip this column)'};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  open,
  onClose,
  onViewTransactions,
}) => {
  const {
    accounts,
    creditCards,
    categories,
    transactions,
    currency,
    togetherSpace,
    importTransactionsBatch,
  } = useFinance();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<WizardStep>('upload');
  const [dragActive, setDragActive] = useState(false);
  const [fileError, setFileError] = useState('');
  const [fileMeta, setFileMeta] = useState<{name: string; size: number} | null>(null);
  const [table, setTable] = useState<ParsedCsvTable | null>(null);

  const [detectedPreset, setDetectedPreset] = useState<ResolvedCsvPresetId>('generic');
  const [preset, setPreset] = useState<ResolvedCsvPresetId>('generic');
  const [amountMode, setAmountMode] = useState<'single' | 'split'>('single');
  const [mapping, setMapping] = useState<CsvColumnMapping>(() =>
    buildColumnMappingForPreset([], 'generic')
  );
  const [dateFormat, setDateFormat] = useState<DateFormatPreference>('auto');
  const [signMode, setSignMode] = useState<AmountSignMode>('negative_expense');
  const [defaultAccountId, setDefaultAccountId] = useState<string>('');
  const [defaultScope, setDefaultScope] = useState<'mine' | 'together'>('mine');

  // Step 3 preview options
  const [previewFilter, setPreviewFilter] = useState<PreviewFilter>('all');
  const [rowSelections, setRowSelections] = useState<Record<number, boolean>>({});
  const [includeDuplicates, setIncludeDuplicates] = useState(false);
  const [updateBalances, setUpdateBalances] = useState(false);
  const [createMissingCategories, setCreateMissingCategories] = useState(false);

  // Import progress & final result
  const [importProgress, setImportProgress] = useState({
    completed: 0,
    total: 0,
    stage: 'Preparing import…',
  });
  const [importResult, setImportResult] = useState<{
    importedCount: number;
    createdCategoriesCount: number;
    updatedAccountsCount: number;
  } | null>(null);

  // Reset wizard cleanly each time modal opens
  useEffect(() => {
    if (!open) return;
    setStep('upload');
    setDragActive(false);
    setFileError('');
    setFileMeta(null);
    setTable(null);
    setDetectedPreset('generic');
    setPreset('generic');
    setAmountMode('single');
    setMapping(buildColumnMappingForPreset([], 'generic'));
    setDateFormat('auto');
    setSignMode('negative_expense');
    setDefaultAccountId(accounts[0]?.id ?? creditCards[0]?.id ?? '');
    setDefaultScope('mine');
    setPreviewFilter('all');
    setRowSelections({});
    setIncludeDuplicates(false);
    setUpdateBalances(false);
    setCreateMissingCategories(false);
    setImportProgress({completed: 0, total: 0, stage: 'Preparing import…'});
    setImportResult(null);
  }, [open, accounts, creditCards]);

  const handleFileLoad = async (file: File) => {
    setFileError('');
    if (file.size > MAX_CSV_FILE_BYTES) {
      setFileError('This file is larger than 5 MB. Split it into smaller CSV batches and try again.');
      return;
    }

    try {
      const text = await file.text();
      const parsed = parseCsvText(text);
      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        setFileError('No data rows were found in this file. Make sure row 1 has column headers.');
        return;
      }

      const guessedPreset = detectCsvPreset(parsed.headers);
      const presetMeta = CSV_APP_PRESETS.find((p) => p.id === guessedPreset);
      const guessedMapping = buildColumnMappingForPreset(parsed.headers, guessedPreset);
      const usesSplit =
        Boolean(guessedMapping.outflow || guessedMapping.inflow) &&
        (!guessedMapping.amount || presetMeta?.usesSplitAmount);

      setFileMeta({name: file.name, size: file.size});
      setTable(parsed);
      setDetectedPreset(guessedPreset);
      setPreset(guessedPreset);
      setMapping(guessedMapping);
      setAmountMode(usesSplit ? 'split' : 'single');
      setDateFormat(presetMeta?.defaultDateFormat ?? 'auto');
      setSignMode(presetMeta?.defaultSignMode ?? 'negative_expense');
      setPreviewFilter('all');
      setRowSelections({});
      setIncludeDuplicates(false);
      setUpdateBalances(false);
      setCreateMissingCategories(false);
      setStep('map');
      triggerHaptic('selection');
    } catch {
      setFileError('Could not read that file. Export as standard UTF-8 CSV and try again.');
    }
  };

  const handlePresetChange = (nextPresetId: ResolvedCsvPresetId) => {
    setPreset(nextPresetId);
    if (!table) return;
    const presetMeta = CSV_APP_PRESETS.find((p) => p.id === nextPresetId);
    const nextMap = buildColumnMappingForPreset(table.headers, nextPresetId);
    const usesSplit =
      Boolean(nextMap.outflow || nextMap.inflow) &&
      (!nextMap.amount || presetMeta?.usesSplitAmount);
    setMapping(nextMap);
    setAmountMode(usesSplit ? 'split' : 'single');
    setDateFormat(presetMeta?.defaultDateFormat ?? 'auto');
    setSignMode(presetMeta?.defaultSignMode ?? 'negative_expense');
  };

  const headerOptions = useMemo<SelectOption[]>(() => {
    if (!table) return [EMPTY_OPTION];
    const sampleRow = table.rows[0] ?? [];
    const cols: SelectOption[] = table.headers.map((header, idx) => {
      const sample = (sampleRow[idx] ?? '').trim();
      return {
        value: header,
        label: header,
        sublabel: sample ? `Sample: ${sample.slice(0, 42)}` : 'Sample: (empty)',
        keywords: `${header} ${sample}`,
      };
    });
    return [EMPTY_OPTION, ...cols];
  }, [table]);

  const presetOptions = useMemo<SelectOption[]>(
    () =>
      CSV_APP_PRESETS.map((p) => ({
        value: p.id,
        label: p.label,
        sublabel: p.description,
      })),
    []
  );

  const accountSelectGroups = useMemo(
    () =>
      buildAccountSelectGroups({
        accounts,
        creditCards,
        togetherSpaceName: togetherSpace?.name,
        emptyOptionLabel: 'No default account (leave unlinked)',
        emptyOptionValue: '',
      }),
    [accounts, creditCards, togetherSpace?.name]
  );

  const effectiveMapping = useMemo<CsvColumnMapping>(() => {
    if (amountMode === 'split') {
      return {...mapping, amount: ''};
    }
    return {...mapping, outflow: '', inflow: ''};
  }, [mapping, amountMode]);

  const preview = useMemo(() => {
    if (!table) return null;
    return buildCsvImportPreview({
      table,
      mapping: effectiveMapping,
      preset,
      dateFormat,
      signMode,
      defaultAccountId,
      defaultScope: togetherSpace ? defaultScope : 'mine',
      defaultCurrency: currency,
      accounts,
      creditCards,
      categories,
      existingTransactions: transactions,
    });
  }, [
    table,
    effectiveMapping,
    preset,
    dateFormat,
    signMode,
    defaultAccountId,
    togetherSpace,
    defaultScope,
    currency,
    accounts,
    creditCards,
    categories,
    transactions,
  ]);

  const isRowIncluded = (row: CsvPreviewRow): boolean => {
    if (row.status === 'error' || !row.input) return false;
    const override = rowSelections[row.rowIndex];
    if (override !== undefined) return override;
    if (row.status === 'duplicate') return includeDuplicates;
    return true;
  };

  const selectedInputs = useMemo(() => {
    if (!preview) return [];
    const list: NonNullable<CsvPreviewRow['input']>[] = [];
    for (const row of preview.rows) {
      if (isRowIncluded(row) && row.input) {
        list.push(row.input);
      }
    }
    return list;
  }, [preview, rowSelections, includeDuplicates]);

  const filteredPreviewRows = useMemo(() => {
    if (!preview) return [];
    if (previewFilter === 'all') return preview.rows;
    return preview.rows.filter((r) => r.status === previewFilter);
  }, [preview, previewFilter]);

  const visiblePreviewRows = filteredPreviewRows.slice(0, MAX_DISPLAY_PREVIEW_ROWS);

  const handleToggleIncludeDuplicates = (checked: boolean) => {
    setIncludeDuplicates(checked);
    // Clear manual overrides on duplicate rows so the batch switch applies consistently
    if (!preview) return;
    setRowSelections((prev) => {
      const next = {...prev};
      for (const r of preview.rows) {
        if (r.status === 'duplicate') delete next[r.rowIndex];
      }
      return next;
    });
  };

  const handleDownloadSample = () => {
    const csv = buildSampleCsvTemplate(currency);
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stakd-import-template-${getTodayISO()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    triggerHaptic('success');
    toast.success('Sample CSV template downloaded.');
  };

  const handleStartImport = async () => {
    if (!preview || selectedInputs.length === 0) return;

    setStep('importing');
    setImportProgress({
      completed: 0,
      total: selectedInputs.length,
      stage: `Preparing ${selectedInputs.length} ${selectedInputs.length === 1 ? 'transaction' : 'transactions'}…`,
    });

    const finalNewCategories = createMissingCategories
      ? (() => {
          const seen = new Map<string, {name: string; type: 'expense' | 'income'}>();
          for (const r of preview.rows) {
            if (!isRowIncluded(r) || !r.input || r.matchedExistingCategory || !r.rawCategoryName) {
              continue;
            }
            if (r.input.type === 'transfer') continue;
            const key = r.rawCategoryName.trim().toLowerCase();
            if (!seen.has(key)) {
              seen.set(key, {
                name: r.rawCategoryName.trim(),
                type: r.input.type === 'income' ? 'income' : 'expense',
              });
            }
          }
          return Array.from(seen.values()).map((entry, idx) =>
            buildAutoCategoryInput(entry.name, entry.type, idx)
          );
        })()
      : [];

    const importToastId = toast.loading(
      `Importing ${selectedInputs.length} ${selectedInputs.length === 1 ? 'transaction' : 'transactions'}…`
    );
    try {
      const result = await importTransactionsBatch(selectedInputs, {
        updateBalances,
        newCategories: finalNewCategories,
        onProgress: (p) => setImportProgress(p),
      });
      setImportResult(result);
      setStep('done');
      triggerHaptic('success');
      toast.success(
        `Imported ${result.importedCount} ${result.importedCount === 1 ? 'transaction' : 'transactions'}.`,
        {id: importToastId}
      );
    } catch {
      setStep('preview');
      triggerHaptic('warning');
      toast.error('Import failed. No changes were lost. Please try again.', {id: importToastId});
    }
  };

  const hasRequiredColumns =
    Boolean(effectiveMapping.date) &&
    (amountMode === 'split'
      ? Boolean(effectiveMapping.outflow || effectiveMapping.inflow)
      : Boolean(effectiveMapping.amount));

  const categoryColorMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.id, CATEGORY_COLOR_META[c.color]?.bar ?? '');
    }
    return map;
  }, [categories]);

  const progressPct =
    importProgress.total > 0
      ? Math.round((importProgress.completed / importProgress.total) * 100)
      : 10;

  const modalTitle =
    step === 'done'
      ? 'Import Complete'
      : step === 'importing'
        ? 'Importing Data…'
        : 'Import Transactions (CSV)';

  const modalSubtitle =
    step === 'upload'
      ? 'Upload an export from Spendee, Wallet, Money Manager, Cashew, Monarch, YNAB, or any bank CSV.'
      : step === 'map'
        ? 'Verify how your spreadsheet columns match stakd fields before previewing.'
        : step === 'preview'
          ? 'Review cleaned rows, catch duplicates, and choose whether to update account balances.'
          : step === 'importing'
            ? 'Saving transactions in safe batches…'
            : undefined;

  const footer = (() => {
    if (step === 'upload') {
      return (
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleDownloadSample}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-brand-ink hover:bg-[#E6E6FA]/60 dark:hover:bg-[#21203B] transition"
          >
            <Download className="h-3.5 w-3.5" />
            Download sample CSV
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] px-4 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition"
          >
            Cancel
          </button>
        </div>
      );
    }

    if (step === 'map') {
      return (
        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => setStep('upload')}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] px-4 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Choose another file
          </button>
          <button
            type="button"
            disabled={!hasRequiredColumns || !preview}
            onClick={() => {
              setStep('preview');
              triggerHaptic('selection');
            }}
            className="btn-primary min-h-[44px] inline-flex items-center justify-center gap-2 rounded-2xl px-5 text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span>Preview Import ({preview?.readyCount ?? 0} ready)</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      );
    }

    if (step === 'preview') {
      return (
        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => setStep('map')}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] px-4 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Matching
          </button>
          <button
            type="button"
            disabled={selectedInputs.length === 0}
            onClick={handleStartImport}
            className="btn-primary min-h-[44px] inline-flex items-center justify-center gap-2 rounded-2xl px-5 text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed tabular-nums"
          >
            <Upload className="h-4 w-4" />
            <span>
              Import {selectedInputs.length}{' '}
              {selectedInputs.length === 1 ? 'Transaction' : 'Transactions'}
            </span>
          </button>
        </div>
      );
    }

    if (step === 'done') {
      return (
        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] px-4 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition"
          >
            Close
          </button>
          {onViewTransactions && (
            <button
              type="button"
              onClick={onViewTransactions}
              className="btn-primary min-h-[44px] inline-flex items-center justify-center gap-2 rounded-2xl px-5 text-sm font-semibold"
            >
              <span>View Transactions</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      );
    }

    return undefined;
  })();

  return (
    <SheetModal
      open={open}
      onClose={() => {
        if (step !== 'importing') onClose();
      }}
      title={modalTitle}
      subtitle={modalSubtitle}
      maxWidthClass="sm:max-w-3xl"
      footer={footer}
    >
      <div className="space-y-5">
        {/* Compact 3-Step Indicator */}
        {(step === 'upload' || step === 'map' || step === 'preview') && (
          <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[#F4F3F9] dark:bg-[var(--surface-input)] p-1 border border-[#15102A]/[0.05] dark:border-white/[0.06]">
            {[
              {id: 'upload', num: 1, label: 'Upload'},
              {id: 'map', num: 2, label: 'Match'},
              {id: 'preview', num: 3, label: 'Preview'},
            ].map((item) => {
              const currentIdx = step === 'upload' ? 0 : step === 'map' ? 1 : 2;
              const itemIdx = item.num - 1;
              const isActive = item.id === step;
              const isPast = itemIdx < currentIdx;
              return (
                <div
                  key={item.id}
                  className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[11px] sm:text-xs font-medium transition ${
                    isActive
                      ? 'bg-white dark:bg-[var(--surface-elevated)] text-[#111820] dark:text-[#F1F5F9] shadow-xs'
                      : isPast
                        ? 'text-brand-ink'
                        : 'text-[#738291] dark:text-[#6E7E8F]'
                  }`}
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold tabular-nums ${
                      isPast
                        ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
                        : isActive
                          ? 'bg-[#D6D6FF] dark:bg-[#34325D] text-[#34364A] dark:text-[#ECEBFF]'
                          : 'bg-[#E2E0EC]/70 dark:bg-[#2A2B2E] text-[#738291] dark:text-[#8A99A8]'
                    }`}
                  >
                    {isPast ? <Check className="h-2.5 w-2.5" /> : item.num}
                  </span>
                  <span className="truncate">{item.label}</span>
                </div>
              );
            })}
          </div>
        )}

        {/* STEP 1: UPLOAD */}
        {step === 'upload' && (
          <div className="space-y-4">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFileLoad(f);
                e.target.value = '';
              }}
            />
            <div
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                const f = e.dataTransfer.files?.[0];
                if (f) void handleFileLoad(f);
              }}
              className={`rounded-3xl border-2 border-dashed p-6 sm:p-10 text-center cursor-pointer transition ${
                dragActive
                  ? 'border-brand-ink bg-[#E6E6FA]/50 dark:bg-[#21203B]/50'
                  : 'border-[#D4D0E5] dark:border-[#332E4A] bg-[#F8F7FC] dark:bg-[var(--surface-input)] hover:border-brand-ink/60 hover:bg-[#F3F1FC] dark:hover:bg-[#171426]'
              }`}
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink">
                <Upload className="h-6 w-6" />
              </div>
              <p className="mt-3 text-sm sm:text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
                Drop your CSV file here, or tap to browse
              </p>
              <p className="mt-1 text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                Supports .csv or .tsv files up to 5 MB ({MAX_IMPORT_ROWS.toLocaleString()} rows per import)
              </p>
            </div>

            {fileError && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-[#C84050]/25 bg-[#FCEEEF] dark:bg-[#32171D] px-3.5 py-3 text-xs text-[#C84050] dark:text-[#F87D8A]">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{fileError}</span>
              </div>
            )}

            <div className="surface-recessed rounded-2xl p-4 space-y-2.5">
              <p className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                Auto-detected app exports &amp; bank sheets
              </p>
              <div className="flex flex-wrap gap-1.5">
                {CSV_APP_PRESETS.map((p) => (
                  <span
                    key={p.id}
                    className="inline-flex items-center rounded-xl border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] px-2.5 py-1 text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6]"
                  >
                    {p.shortLabel}
                  </span>
                ))}
              </div>
              <p className="text-[11px] text-[#738291] dark:text-[#8A99A8] leading-relaxed">
                Nothing is saved until you review the preview in Step 3. Duplicates matching existing entries are skipped automatically.
              </p>
            </div>
          </div>
        )}

        {/* STEP 2: MATCH COLUMNS */}
        {step === 'map' && table && (
          <div className="space-y-4">
            {/* File Summary + Auto-detected Preset */}
            <div className="surface-recessed rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                    {fileMeta?.name ?? 'Uploaded CSV'}
                  </p>
                  <p className="text-[11px] text-[#4E5D6C] dark:text-[#9AA8B6] tabular-nums">
                    {table.rows.length.toLocaleString()} {table.rows.length === 1 ? 'row' : 'rows'} ·{' '}
                    {table.headers.length} columns
                    {fileMeta ? ` · ${formatFileSize(fileMeta.size)}` : ''}
                  </p>
                </div>
              </div>

              <div className="w-full sm:w-56 shrink-0">
                <SelectDropdown
                  ariaLabel="Source app preset"
                  value={preset}
                  onChange={(v) => handlePresetChange(v as ResolvedCsvPresetId)}
                  options={presetOptions}
                  searchable={false}
                />
              </div>
            </div>

            {detectedPreset !== 'generic' && (
              <div className="flex items-center gap-2 rounded-xl bg-[#EAF5F0] dark:bg-[#132C23] px-3 py-2 text-xs text-[#1F7A5A] dark:text-[#4ADEA8]">
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Detected <strong>{CSV_APP_PRESETS.find((p) => p.id === detectedPreset)?.label}</strong>{' '}
                  columns and matched them automatically.
                  {table.detectedStakdCombined
                    ? ' Skipped Portfolio section cleanly.'
                    : ''}
                </span>
              </div>
            )}

            {table.truncated && (
              <div className="flex items-start gap-2 rounded-xl bg-[#FAF2E5] dark:bg-[#332615] px-3 py-2 text-xs text-[#B87318] dark:text-[#F0B95B]">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Showing the first {MAX_IMPORT_ROWS.toLocaleString()} rows to keep imports fast. Upload the rest in a second batch if needed.
                </span>
              </div>
            )}

            {/* Amount Column Style Toggle */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  How are amounts arranged in your sheet?
                </p>
                <p className="text-[11px] text-[#738291] dark:text-[#8A99A8]">
                  Most apps use one Amount column; YNAB and bank exports often split Outflow &amp; Inflow.
                </p>
              </div>
              <div className="inline-flex rounded-xl bg-[#F4F3F9] dark:bg-[var(--surface-input)] p-1 border border-[#15102A]/[0.06] dark:border-white/[0.06] shrink-0">
                {[
                  {id: 'single' as const, label: 'Single Amount'},
                  {id: 'split' as const, label: 'Outflow / Inflow'},
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAmountMode(opt.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                      amountMode === opt.id
                        ? 'bg-white dark:bg-[var(--surface-elevated)] text-[#111820] dark:text-[#F1F5F9] shadow-xs'
                        : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Required Mappings */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#111820] dark:text-[#F1F5F9]">
                  Date Column <span className="text-[#C84050]">*</span>
                </label>
                <SelectDropdown
                  ariaLabel="Date column"
                  value={mapping.date}
                  onChange={(v) => setMapping((prev) => ({...prev, date: v}))}
                  options={headerOptions}
                  searchable
                />
              </div>

              {amountMode === 'single' ? (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#111820] dark:text-[#F1F5F9]">
                    Amount Column <span className="text-[#C84050]">*</span>
                  </label>
                  <SelectDropdown
                    ariaLabel="Amount column"
                    value={mapping.amount}
                    onChange={(v) => setMapping((prev) => ({...prev, amount: v}))}
                    options={headerOptions}
                    searchable
                  />
                </div>
              ) : (
                <>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#111820] dark:text-[#F1F5F9]">
                      Outflow / Debit Column
                    </label>
                    <SelectDropdown
                      ariaLabel="Outflow column"
                      value={mapping.outflow}
                      onChange={(v) => setMapping((prev) => ({...prev, outflow: v}))}
                      options={headerOptions}
                      searchable
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#111820] dark:text-[#F1F5F9]">
                      Inflow / Credit Column
                    </label>
                    <SelectDropdown
                      ariaLabel="Inflow column"
                      value={mapping.inflow}
                      onChange={(v) => setMapping((prev) => ({...prev, inflow: v}))}
                      options={headerOptions}
                      searchable
                    />
                  </div>
                </>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                  Merchant / Payee / Title
                </label>
                <SelectDropdown
                  ariaLabel="Merchant column"
                  value={mapping.merchant}
                  onChange={(v) => setMapping((prev) => ({...prev, merchant: v}))}
                  options={headerOptions}
                  searchable
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                  Category
                </label>
                <SelectDropdown
                  ariaLabel="Category column"
                  value={mapping.category}
                  onChange={(v) => setMapping((prev) => ({...prev, category: v}))}
                  options={headerOptions}
                  searchable
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                  Account / Wallet
                </label>
                <SelectDropdown
                  ariaLabel="Account column"
                  value={mapping.account}
                  onChange={(v) => setMapping((prev) => ({...prev, account: v}))}
                  options={headerOptions}
                  searchable
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                  Type (Expense / Income / Transfer)
                </label>
                <SelectDropdown
                  ariaLabel="Transaction type column"
                  value={mapping.type}
                  onChange={(v) => setMapping((prev) => ({...prev, type: v}))}
                  options={headerOptions}
                  searchable
                />
              </div>
            </div>

            {/* Extra Optional Fields */}
            <details className="surface-recessed rounded-2xl p-3.5">
              <summary className="cursor-pointer select-none text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                More optional columns (Currency, To Account, Fee, Tags, Note)
              </summary>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {key: 'currency' as const, label: 'Currency Code'},
                  {key: 'toAccount' as const, label: 'To Account (Transfers)'},
                  {key: 'fee' as const, label: 'Fee'},
                  {key: 'tags' as const, label: 'Tags / Labels'},
                  {key: 'note' as const, label: 'Note / Memo'},
                  {key: 'scope' as const, label: 'Scope (Mine / Shared)'},
                ].map((field) => (
                  <div key={field.key}>
                    <label className="mb-1 block text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                      {field.label}
                    </label>
                    <SelectDropdown
                      ariaLabel={field.label}
                      value={mapping[field.key]}
                      onChange={(v) => setMapping((prev) => ({...prev, [field.key]: v}))}
                      options={headerOptions}
                      searchable
                    />
                  </div>
                ))}
              </div>
            </details>

            {/* Parsing & Fallback Defaults */}
            <div className="surface-recessed rounded-2xl p-3.5 space-y-3">
              <p className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                Parsing &amp; Fallback Defaults
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                    Date Order
                  </label>
                  <SelectDropdown
                    ariaLabel="Date format"
                    value={dateFormat}
                    onChange={(v) => setDateFormat(v as DateFormatPreference)}
                    options={DATE_FORMAT_OPTIONS}
                    searchable={false}
                  />
                </div>
                {amountMode === 'single' && (
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                      When Type Is Blank
                    </label>
                    <SelectDropdown
                      ariaLabel="Sign rule"
                      value={signMode}
                      onChange={(v) => setSignMode(v as AmountSignMode)}
                      options={SIGN_MODE_OPTIONS}
                      searchable={false}
                    />
                  </div>
                )}
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                    Default Account (when CSV doesn&apos;t match)
                  </label>
                  <SelectDropdown
                    ariaLabel="Default account"
                    value={defaultAccountId}
                    onChange={setDefaultAccountId}
                    groups={accountSelectGroups}
                    searchable
                  />
                </div>
                {togetherSpace && (
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                      Default Space Visibility
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-white dark:bg-[var(--surface-card)] p-1 border border-[#E2E0EC] dark:border-white/[0.08]">
                      {[
                        {id: 'mine' as const, label: 'Mine (Private)'},
                        {id: 'together' as const, label: togetherSpace.name},
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setDefaultScope(opt.id)}
                          className={`rounded-lg px-2 py-2 text-xs font-medium truncate transition ${
                            defaultScope === opt.id
                              ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
                              : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: PREVIEW & CONFIRM */}
        {step === 'preview' && preview && (
          <div className="space-y-4">
            {/* Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="surface-recessed rounded-2xl p-3">
                <p className="text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">Ready</p>
                <p className="mt-0.5 text-lg font-semibold tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8]">
                  {preview.readyCount.toLocaleString()}
                </p>
              </div>
              <div className="surface-recessed rounded-2xl p-3">
                <p className="text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                  Duplicates Skipped
                </p>
                <p className="mt-0.5 text-lg font-semibold tabular-nums text-[#B87318] dark:text-[#F0B95B]">
                  {preview.duplicateCount.toLocaleString()}
                </p>
              </div>
              <div className="surface-recessed rounded-2xl p-3">
                <p className="text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">Invalid</p>
                <p className="mt-0.5 text-lg font-semibold tabular-nums text-[#C84050] dark:text-[#F87D8A]">
                  {preview.errorCount.toLocaleString()}
                </p>
              </div>
              <div className="surface-recessed rounded-2xl p-3">
                <p className="text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">Date Span</p>
                <p className="mt-1 text-xs font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9] truncate">
                  {preview.dateRange
                    ? `${formatShortDate(preview.dateRange.min)} – ${formatShortDate(preview.dateRange.max)}`
                    : '-'}
                </p>
              </div>
            </div>

            {Object.keys(preview.totalsByCurrency).length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
                {Object.entries(preview.totalsByCurrency).map(([ccy, totals]) => (
                  <div
                    key={ccy}
                    className="inline-flex flex-wrap items-center gap-2 rounded-xl border border-[#15102A]/[0.06] dark:border-white/[0.06] bg-white dark:bg-[var(--surface-card)] px-3 py-1.5"
                  >
                    <span className="font-semibold text-[#111820] dark:text-[#F1F5F9]">{ccy}</span>
                    {totals.expense > 0 && (
                      <span className="text-[#C84050] dark:text-[#F87D8A]">
                        -{formatCurrency(totals.expense, ccy as CurrencyCode)} out
                      </span>
                    )}
                    {totals.income > 0 && (
                      <span className="text-[#1F7A5A] dark:text-[#4ADEA8]">
                        +{formatCurrency(totals.income, ccy as CurrencyCode)} in
                      </span>
                    )}
                    {totals.transfer > 0 && (
                      <span className="text-[#4E5D6C] dark:text-[#9AA8B6]">
                        {formatCurrency(totals.transfer, ccy as CurrencyCode)} transfer
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Safety Toggles */}
            <div className="surface-recessed rounded-2xl p-3.5 space-y-3">
              {/* Balance adjustment toggle (OFF by default) */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Scale className="h-4 w-4 text-brand-ink shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                      Also adjust current account balances
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#4E5D6C] dark:text-[#9AA8B6]">
                      {updateBalances
                        ? 'On: linked accounts and cards will add/deduct the imported amounts.'
                        : 'Off (recommended): adds historical entries without changing your current balances.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={updateBalances}
                  aria-label="Also adjust current account balances"
                  onClick={() => setUpdateBalances((v) => !v)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    updateBalances ? 'bg-brand-track' : 'bg-[#D6D3E6] dark:bg-[#2F2A47]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform duration-150 ease-[var(--ease-out)] ${
                      updateBalances ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              {preview.duplicateCount > 0 && (
                <div className="pt-2.5 border-t border-[#15102A]/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#111820] dark:text-[#F1F5F9]">
                      Import {preview.duplicateCount} possible{' '}
                      {preview.duplicateCount === 1 ? 'duplicate' : 'duplicates'} anyway
                    </p>
                    <p className="text-[11px] text-[#738291] dark:text-[#8A99A8]">
                      Matched by date, type, amount, and merchant against your existing activity.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={includeDuplicates}
                    aria-label="Include possible duplicates"
                    onClick={() => handleToggleIncludeDuplicates(!includeDuplicates)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      includeDuplicates ? 'bg-brand-track' : 'bg-[#D6D3E6] dark:bg-[#2F2A47]'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform duration-150 ease-[var(--ease-out)] ${
                        includeDuplicates ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>
              )}

              {preview.unmatchedCategories.length > 0 && (
                <div className="pt-2.5 border-t border-[#15102A]/[0.06] dark:border-white/[0.06] flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <FolderPlus className="h-4 w-4 text-brand-ink shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#111820] dark:text-[#F1F5F9]">
                        Create {preview.unmatchedCategories.length} new{' '}
                        {preview.unmatchedCategories.length === 1 ? 'category' : 'categories'} in Budget
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#4E5D6C] dark:text-[#9AA8B6] truncate">
                        Unmatched: {preview.unmatchedCategories.slice(0, 4).join(', ')}
                        {preview.unmatchedCategories.length > 4
                          ? ` +${preview.unmatchedCategories.length - 4} more`
                          : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={createMissingCategories}
                    aria-label="Create missing categories automatically"
                    onClick={() => setCreateMissingCategories((v) => !v)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      createMissingCategories ? 'bg-brand-track' : 'bg-[#D6D3E6] dark:bg-[#2F2A47]'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform duration-150 ease-[var(--ease-out)] ${
                        createMissingCategories ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>
              )}
            </div>

            {/* Filter Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex flex-wrap gap-1 rounded-xl bg-[#F4F3F9] dark:bg-[var(--surface-input)] p-1 border border-[#15102A]/[0.05] dark:border-white/[0.06]">
                {[
                  {id: 'all' as const, label: `All (${preview.rows.length})`},
                  {id: 'ready' as const, label: `Ready (${preview.readyCount})`},
                  {id: 'duplicate' as const, label: `Duplicates (${preview.duplicateCount})`},
                  {id: 'error' as const, label: `Errors (${preview.errorCount})`},
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPreviewFilter(tab.id)}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium tabular-nums transition ${
                      previewFilter === tab.id
                        ? 'bg-white dark:bg-[var(--surface-elevated)] text-[#111820] dark:text-[#F1F5F9] shadow-xs'
                        : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              {filteredPreviewRows.length > MAX_DISPLAY_PREVIEW_ROWS && (
                <span className="text-[11px] text-[#738291] dark:text-[#8A99A8] tabular-nums">
                  Showing first {MAX_DISPLAY_PREVIEW_ROWS} of {filteredPreviewRows.length} rows
                </span>
              )}
            </div>

            {/* Desktop Table */}
            <div className="hidden sm:block rounded-2xl border border-[#15102A]/[0.08] dark:border-white/[0.08] overflow-hidden">
              <div className="max-h-72 overflow-y-auto overscroll-contain">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-[#F4F3F9] dark:bg-[var(--surface-input)] text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6] border-b border-[#15102A]/[0.06] dark:border-white/[0.06]">
                    <tr>
                      <th className="py-2.5 px-3 w-8">Use</th>
                      <th className="py-2.5 px-2.5">Date</th>
                      <th className="py-2.5 px-2.5">Merchant</th>
                      <th className="py-2.5 px-2.5">Category</th>
                      <th className="py-2.5 px-2.5">Account</th>
                      <th className="py-2.5 px-2.5 text-right">Amount</th>
                      <th className="py-2.5 px-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#15102A]/[0.05] dark:divide-white/[0.06]">
                    {visiblePreviewRows.map((row) => {
                      const included = isRowIncluded(row);
                      const inp = row.input;
                      return (
                        <tr
                          key={row.rowIndex}
                          className={`${
                            row.status === 'error'
                              ? 'bg-[#FCEEEF]/50 dark:bg-[#32171D]/40'
                              : included
                                ? 'bg-white dark:bg-[var(--surface-card)]'
                                : 'bg-[#F9F8FC] dark:bg-[#110F1B] opacity-70'
                          }`}
                        >
                          <td className="py-2 px-3">
                            <input
                              type="checkbox"
                              disabled={row.status === 'error'}
                              checked={included}
                              aria-label={`Include row ${row.sourceLine}`}
                              onChange={(e) =>
                                setRowSelections((prev) => ({
                                  ...prev,
                                  [row.rowIndex]: e.target.checked,
                                }))
                              }
                              className="h-4 w-4 rounded accent-[#5B6CE2]"
                            />
                          </td>
                          <td className="py-2 px-2.5 whitespace-nowrap tabular-nums text-[#4E5D6C] dark:text-[#9AA8B6]">
                            {inp ? formatShortDate(inp.date) : `Line ${row.sourceLine}`}
                          </td>
                          <td className="py-2 px-2.5 max-w-[170px]">
                            <p className="truncate font-medium text-[#111820] dark:text-[#F1F5F9]">
                              {inp ? inp.merchant : row.errorReason || 'Invalid row'}
                            </p>
                          </td>
                          <td className="py-2 px-2.5 max-w-[130px]">
                            {inp ? (
                              <span className="inline-flex items-center gap-1.5 truncate text-[#4E5D6C] dark:text-[#9AA8B6]">
                                {categoryColorMap.get(inp.categoryId) && (
                                  <span
                                    className={`h-2 w-2 rounded-full shrink-0 ${categoryColorMap.get(inp.categoryId)}`}
                                  />
                                )}
                                <span className="truncate">{inp.categoryName}</span>
                              </span>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="py-2 px-2.5 max-w-[120px] truncate text-[#4E5D6C] dark:text-[#9AA8B6]">
                            {inp?.accountName || 'Unlinked'}
                          </td>
                          <td
                            className={`py-2 px-2.5 text-right whitespace-nowrap font-semibold tabular-nums ${
                              !inp
                                ? 'text-[#738291]'
                                : inp.type === 'income'
                                  ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                                  : inp.type === 'transfer'
                                    ? 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                                    : 'text-[#C84050] dark:text-[#F87D8A]'
                            }`}
                          >
                            {inp
                              ? formatCurrency(
                                  inp.type === 'expense' ? -inp.amount : inp.amount,
                                  (inp.currency ?? currency) as CurrencyCode,
                                  {signed: inp.type !== 'transfer'}
                                )
                              : '-'}
                          </td>
                          <td className="py-2 px-3 text-right whitespace-nowrap">
                            {row.status === 'ready' ? (
                              <span className="inline-flex rounded-lg bg-[#EAF5F0] dark:bg-[#132C23] px-2 py-0.5 text-[10px] font-semibold text-[#1F7A5A] dark:text-[#4ADEA8]">
                                Ready
                              </span>
                            ) : row.status === 'duplicate' ? (
                              <span className="inline-flex rounded-lg bg-[#FAF2E5] dark:bg-[#332615] px-2 py-0.5 text-[10px] font-semibold text-[#B87318] dark:text-[#F0B95B]">
                                Duplicate
                              </span>
                            ) : (
                              <span className="inline-flex rounded-lg bg-[#FCEEEF] dark:bg-[#32171D] px-2 py-0.5 text-[10px] font-semibold text-[#C84050] dark:text-[#F87D8A]">
                                Invalid
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile Stacked Preview Cards (< 640px) */}
            <div className="sm:hidden space-y-2 max-h-72 overflow-y-auto overscroll-contain">
              {visiblePreviewRows.map((row) => {
                const included = isRowIncluded(row);
                const inp = row.input;
                return (
                  <div
                    key={row.rowIndex}
                    className={`rounded-2xl border p-3 ${
                      row.status === 'error'
                        ? 'border-[#C84050]/25 bg-[#FCEEEF]/60 dark:bg-[#32171D]/40'
                        : 'border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <label className="flex items-start gap-2.5 min-w-0 flex-1">
                        <input
                          type="checkbox"
                          disabled={row.status === 'error'}
                          checked={included}
                          onChange={(e) =>
                            setRowSelections((prev) => ({
                              ...prev,
                              [row.rowIndex]: e.target.checked,
                            }))
                          }
                          className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#5B6CE2]"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                            {inp ? inp.merchant : row.errorReason || 'Invalid row'}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#4E5D6C] dark:text-[#9AA8B6] truncate tabular-nums">
                            {inp
                              ? `${formatShortDate(inp.date)} · ${inp.categoryName}${
                                  inp.accountName ? ` · ${inp.accountName}` : ''
                                }`
                              : `Line ${row.sourceLine}`}
                          </p>
                        </div>
                      </label>
                      <div className="text-right shrink-0">
                        {inp && (
                          <p
                            className={`text-xs font-semibold tabular-nums ${
                              inp.type === 'income'
                                ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                                : inp.type === 'transfer'
                                  ? 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                                  : 'text-[#C84050] dark:text-[#F87D8A]'
                            }`}
                          >
                            {formatCurrency(
                              inp.type === 'expense' ? -inp.amount : inp.amount,
                              (inp.currency ?? currency) as CurrencyCode,
                              {signed: inp.type !== 'transfer'}
                            )}
                          </p>
                        )}
                        <span
                          className={`mt-1 inline-flex rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                            row.status === 'ready'
                              ? 'bg-[#EAF5F0] dark:bg-[#132C23] text-[#1F7A5A] dark:text-[#4ADEA8]'
                              : row.status === 'duplicate'
                                ? 'bg-[#FAF2E5] dark:bg-[#332615] text-[#B87318] dark:text-[#F0B95B]'
                                : 'bg-[#FCEEEF] dark:bg-[#32171D] text-[#C84050] dark:text-[#F87D8A]'
                          }`}
                        >
                          {row.status === 'ready'
                            ? 'Ready'
                            : row.status === 'duplicate'
                              ? 'Duplicate'
                              : 'Invalid'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 4: IMPORTING PROGRESS */}
        {step === 'importing' && (
          <div className="py-8 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                {importProgress.stage}
              </p>
              <p className="mt-1 text-xs text-[#4E5D6C] dark:text-[#9AA8B6] tabular-nums">
                {progressPct}% complete
              </p>
            </div>
            <div
              role="progressbar"
              aria-label="CSV import progress"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
              className="mx-auto h-2 max-w-md rounded-full bg-[#E2E0EC]/80 dark:bg-[#2A2B2E] overflow-hidden"
            >
              <div
                className="h-full w-full origin-left rounded-full bg-brand-track transition-transform duration-200"
                style={{transform: `scaleX(${Math.max(0.08, Math.min(1, progressPct / 100))})`}}
              />
            </div>
          </div>
        )}

        {/* STEP 5: DONE SUMMARY */}
        {step === 'done' && importResult && (
          <div className="py-6 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EAF5F0] dark:bg-[#132C23] text-[#1F7A5A] dark:text-[#4ADEA8]">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-[#111820] dark:text-[#F1F5F9] tabular-nums">
                {importResult.importedCount.toLocaleString()}{' '}
                {importResult.importedCount === 1 ? 'transaction' : 'transactions'} imported
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
                Your spreadsheet entries are now synced to your activity.
              </p>
            </div>
            {(importResult.createdCategoriesCount > 0 || importResult.updatedAccountsCount > 0) && (
              <div className="mx-auto flex flex-wrap items-center justify-center gap-2 text-xs">
                {importResult.createdCategoriesCount > 0 && (
                  <span className="rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] px-3 py-1.5 font-medium text-brand-ink tabular-nums">
                    +{importResult.createdCategoriesCount}{' '}
                    {importResult.createdCategoriesCount === 1 ? 'category' : 'categories'} added
                  </span>
                )}
                {importResult.updatedAccountsCount > 0 && (
                  <span className="rounded-xl bg-[#EAF5F0] dark:bg-[#132C23] px-3 py-1.5 font-medium text-[#1F7A5A] dark:text-[#4ADEA8] tabular-nums">
                    {importResult.updatedAccountsCount}{' '}
                    {importResult.updatedAccountsCount === 1 ? 'account balance' : 'account balances'} updated
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </SheetModal>
  );
};
