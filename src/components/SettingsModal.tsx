import React, { useState } from 'react';
import {
  X,
  Globe,
  Sun,
  Moon,
  Sparkles,
  Cloud,
  FileSpreadsheet,
  Download,
  Upload,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Database,
  KeyRound,
  ExternalLink,
  Copy,
  Code2,
} from 'lucide-react';
import { db, type CurrencyCode } from '../db';
import { restoreSampleData, resetToZero } from '../db/seed';
import {
  SUPABASE_SETUP_SQL,
  exportTransactionsToCsv,
  exportFullBackupJson,
  importFullBackupJson,
  syncWithSupabase,
} from '../services/sync';
import { fetchUsdPhpRate, type FxRateSnapshot } from '../services/fx';
import { cn } from '../lib/utils';
import { useSheetDragDismiss } from '../hooks/useSheetDragDismiss';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  displayCurrency: CurrencyCode;
  onCurrencyChange: (c: CurrencyCode) => void;
  isDarkMode: boolean;
  onToggleTheme: () => void;
  fxSnapshot: FxRateSnapshot;
  onRefreshFx: () => void;
  aiParsingEnabled: boolean;
  onToggleAiParsing: (enabled: boolean) => void;
  geminiApiKey: string;
  onSaveGeminiApiKey: (key: string) => void;
  supabaseUrl: string;
  supabaseAnonKey: string;
  onSaveSupabaseCreds: (url: string, key: string) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  displayCurrency,
  onCurrencyChange,
  isDarkMode,
  onToggleTheme,
  fxSnapshot,
  onRefreshFx,
  aiParsingEnabled,
  onToggleAiParsing,
  geminiApiKey,
  onSaveGeminiApiKey,
  supabaseUrl,
  supabaseAnonKey,
  onSaveSupabaseCreds,
}) => {
  const [apiKeyInput, setApiKeyInput] = useState(geminiApiKey);
  const { sheetRef, dragHandleProps } = useSheetDragDismiss({ isOpen, onClose });
  const [urlInput, setUrlInput] = useState(supabaseUrl);
  const [anonKeyInput, setAnonKeyInput] = useState(supabaseAnonKey);
  const [syncLoading, setSyncLoading] = useState(false);
  const [syncMessage, setSyncMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [showSqlSchema, setShowSqlSchema] = useState(false);
  const [sqlCopied, setSqlCopied] = useState(false);

  if (!isOpen) return null;

  const handleSaveGeminiKey = () => {
    onSaveGeminiApiKey(apiKeyInput.trim());
    setSyncMessage({
      type: 'success',
      text: 'Gemini API key saved to local storage.',
    });
    setTimeout(() => setSyncMessage(null), 3000);
  };

  const handleSaveSupabase = () => {
    onSaveSupabaseCreds(urlInput.trim(), anonKeyInput.trim());
    setSyncMessage({
      type: 'success',
      text: 'Supabase credentials saved locally.',
    });
    setTimeout(() => setSyncMessage(null), 3000);
  };

  const handleTriggerSync = async () => {
    setSyncLoading(true);
    setSyncMessage(null);
    const result = await syncWithSupabase(urlInput, anonKeyInput);
    setSyncLoading(false);
    setSyncMessage({
      type: result.status,
      text: result.message,
    });
  };

  const handleCopySetupSql = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_SETUP_SQL);
      setSqlCopied(true);
      setSyncMessage({
        type: 'success',
        text: 'Copied 7-table Setup SQL. Paste it into your Supabase SQL Editor.',
      });
      setTimeout(() => setSqlCopied(false), 2500);
      setTimeout(() => setSyncMessage(null), 4000);
    } catch {
      setShowSqlSchema(true);
      setSyncMessage({
        type: 'error',
        text: 'Clipboard blocked. Copy the SQL snippet shown below manually.',
      });
    }
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const res = await importFullBackupJson(text, 'merge');
      setImportStatus(
        `Successfully restored ${res.accountsCount} accounts & ${res.transactionsCount} transactions.`
      );
      setTimeout(() => setImportStatus(null), 4000);
    } catch (err: any) {
      setImportStatus(`Import failed: ${err.message}`);
    }
  };

  const handleConfirmResetToZero = async () => {
    await resetToZero();
    setConfirmReset(false);
    onClose();
  };

  const handleRestoreDemoData = async () => {
    await restoreSampleData();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 emil-modal-backdrop"
      onClick={onClose}
    >
      <div
        ref={sheetRef}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-t-[28px] sm:rounded-[22px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 sm:p-6 shadow-2xl max-h-[92dvh] overflow-y-auto space-y-5 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] sheet-content emil-modal-sheet"
      >
        <div {...dragHandleProps}>
          {/* iOS Drag Handle */}
          <div className="w-10 h-1 rounded-full bg-neutral-400/40 dark:bg-white/25 mx-auto mb-2 sm:hidden" />

          {/* Header */}
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
            <div>
              <h2 className="font-headline text-base font-bold text-[var(--text-primary)]">
                Settings & Preferences
              </h2>
              <p className="font-caption-2 text-[var(--text-muted)]">
                Stack • 100% Local-First & Private
              </p>
            </div>
            <button
              type="button"
              aria-label="Close settings"
              onClick={onClose}
              className="touch-target size-8 rounded-full bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-transform duration-160 active:scale-[0.97]"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* 1. Global Display Currency Switcher (Apple Segmented Control) */}
        <div className="space-y-2">
          <label className="font-subheadline font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
            <Globe className="size-3.5 text-[#007AFF] dark:text-[#0A84FF]" />
            Base Display Currency
          </label>
          <div className="apple-segmented-control" role="tablist">
            {(['PHP', 'USD', 'USDT'] as CurrencyCode[]).map((cur) => (
              <button
                key={cur}
                type="button"
                role="tab"
                aria-selected={displayCurrency === cur}
                data-active={displayCurrency === cur}
                onClick={() => onCurrencyChange(cur)}
                className="apple-segmented-item tabular-nums active:scale-[0.98]"
              >
                <span>{cur === 'PHP' ? '₱ PHP' : cur === 'USD' ? '$ USD' : '₮ USDT'}</span>
              </button>
            ))}
          </div>
        </div>

        {/* 2. Theme Appearance */}
        <div className="flex items-center justify-between p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
          <div className="flex items-center gap-2">
            {isDarkMode ? (
              <Moon className="size-4 text-[#38BDF8]" />
            ) : (
              <Sun className="size-4 text-amber-500" />
            )}
            <div>
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                Appearance Mode
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {isDarkMode ? 'Deep Midnight Slate' : 'Clean Ceramic Gray'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className="px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] transition-transform duration-160 active:scale-[0.97]"
          >
            {isDarkMode ? 'Switch to Light' : 'Switch to Dark'}
          </button>
        </div>

        {/* 3. Live Forex USD/PHP Engine */}
        <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2">
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
              <span>Live Forex: 1 USD = ₱{fxSnapshot.usdToPhp.toFixed(2)} PHP</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-emerald-500/15 text-emerald-400 font-medium">
                {fxSnapshot.source}
              </span>
            </div>
            <button
              type="button"
              onClick={onRefreshFx}
              className="text-xs text-[#38BDF8] flex items-center gap-1 hover:underline"
            >
              <RefreshCw className="size-3" />
              Refresh
            </button>
          </div>
          <p className="text-[11px] text-[var(--text-muted)]">
            Auto-cached for 6 hours via public Open Exchange Rates endpoint.
            Works completely offline.
          </p>
        </div>

        {/* 4. Tier 2: Free Gemini AI Parser */}
        <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-purple-400" />
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Gemini 1.5 Flash AI Parser (Tier 2)
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Fallback when local regex doesn't recognize complex phrasing
                </div>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={aiParsingEnabled}
                onChange={(e) => onToggleAiParsing(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-9 h-5 bg-black/20 dark:bg-white/20 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-transform after:duration-160 peer-checked:bg-[#6366F1]" />
            </label>
          </div>

          {aiParsingEnabled && (
            <div className="space-y-2 pt-1 border-t border-[var(--border-subtle)]">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[var(--text-secondary)]">
                  Google AI Studio API Key:
                </span>
                <a
                  href="https://aistudio.google.com/app/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#38BDF8] hover:underline flex items-center gap-0.5"
                >
                  Get free key <ExternalLink className="size-2.5" />
                </a>
              </div>
              <div className="flex gap-1.5">
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="Paste your AI Studio API key (AIza...)"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#6366F1]"
                />
                <button
                  type="button"
                  onClick={handleSaveGeminiKey}
                  className="px-3 py-1.5 rounded-lg bg-[#6366F1] text-xs font-semibold text-white transition-transform duration-160 active:scale-[0.97] shrink-0"
                >
                  Save
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 5. Cloud Sync (Supabase Free Tier) */}
        <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-3">
          <div className="flex items-center gap-2">
            <Cloud className="size-4 text-[#38BDF8]" />
            <div>
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                Cloud Sync (Supabase Free Tier)
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Disabled by default. Zero login required for local use.
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <input
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://xyzproject.supabase.co"
              className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none"
            />
            <input
              type="password"
              value={anonKeyInput}
              onChange={(e) => setAnonKeyInput(e.target.value)}
              placeholder="Supabase Anon Public Key (eyJ...)"
              className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none"
            />

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={handleSaveSupabase}
                className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-transform duration-160 active:scale-[0.97]"
              >
                Save Credentials
              </button>
              <button
                type="button"
                disabled={syncLoading || !urlInput.trim() || !anonKeyInput.trim()}
                onClick={handleTriggerSync}
                className="px-3 py-1.5 rounded-lg bg-[#38BDF8] text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-transform duration-160 active:scale-[0.97] disabled:opacity-40"
              >
                <RefreshCw
                  className={cn('size-3', syncLoading && 'animate-spin')}
                />
                Sync Now
              </button>
            </div>

            <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleCopySetupSql}
                className="px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-primary)] hover:border-[#38BDF8] flex items-center gap-1.5 transition-transform duration-160 active:scale-[0.97]"
              >
                <Copy className="size-3 text-[#38BDF8]" />
                {sqlCopied ? 'Copied SQL!' : 'Copy 7-Table Setup SQL'}
              </button>
              <button
                type="button"
                onClick={() => setShowSqlSchema((v) => !v)}
                className="text-[11px] text-[#38BDF8] hover:underline flex items-center gap-1 font-medium"
              >
                <Code2 className="size-3" />
                {showSqlSchema ? 'Hide SQL Schema' : 'Show SQL Schema'}
              </button>
            </div>

            {showSqlSchema && (
              <pre className="p-2.5 rounded-lg bg-[var(--bg-base)] border border-[var(--border-subtle)] text-[10px] leading-relaxed text-[var(--text-secondary)] overflow-x-auto max-h-44 select-all font-mono">
                {SUPABASE_SETUP_SQL}
              </pre>
            )}
          </div>
        </div>

        {/* Status toast for API/Sync actions */}
        {syncMessage && (
          <div
            className={cn(
              'p-2.5 rounded-xl border text-xs flex items-center gap-2',
              syncMessage.type === 'success'
                ? 'bg-emerald-500/15 border-emerald-500/25 text-emerald-400'
                : 'bg-rose-500/15 border-rose-500/25 text-rose-400'
            )}
          >
            {syncMessage.type === 'success' ? (
              <CheckCircle2 className="size-4 shrink-0" />
            ) : (
              <AlertTriangle className="size-4 shrink-0" />
            )}
            <span>{syncMessage.text}</span>
          </div>
        )}

        {importStatus && (
          <div className="p-2 rounded-xl bg-sky-500/15 border border-sky-500/25 text-sky-400 text-xs">
            {importStatus}
          </div>
        )}

        {/* 6. Data Portability: CSV & JSON Backup */}
        <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2.5">
          <div className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
            <Database className="size-3.5 text-[#6366F1]" />
            Backup & Data Portability
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={exportTransactionsToCsv}
              className="p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] flex items-center justify-center gap-1.5 hover:border-[#6366F1] transition-transform duration-160 active:scale-[0.97]"
            >
              <FileSpreadsheet className="size-3.5 text-emerald-400" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={exportFullBackupJson}
              className="p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] flex items-center justify-center gap-1.5 hover:border-[#6366F1] transition-transform duration-160 active:scale-[0.97]"
            >
              <Download className="size-3.5 text-sky-400" />
              Backup JSON
            </button>
          </div>

          <label className="w-full p-2.5 rounded-xl bg-[var(--bg-surface)] border border-dashed border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center gap-1.5 cursor-pointer hover:border-[#38BDF8] transition-colors">
            <Upload className="size-3.5 text-amber-400" />
            Import / Restore JSON Backup
            <input
              type="file"
              accept=".json"
              onChange={handleFileImport}
              className="hidden"
            />
          </label>
        </div>

        {/* 7. Reset / Demo Data Controls */}
        <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
          {confirmReset ? (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs space-y-2">
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="size-4 text-rose-400" />
                Are you sure you want to reset all balances to ₱0.00?
              </div>
              <p className="text-[11px] opacity-80">
                This will clear all transactions and reset your cards to zero.
              </p>
              <div className="flex gap-2 justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2.5 py-1 rounded bg-black/30 text-white text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmResetToZero}
                  className="px-3 py-1 rounded bg-rose-600 text-white font-bold text-xs transition-transform duration-160 active:scale-[0.97]"
                >
                  Yes, Reset to Zero
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleRestoreDemoData}
                className="text-xs text-[#38BDF8] hover:underline font-medium"
              >
                Restore Philippine Demo Data
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="text-xs text-rose-400 hover:underline font-medium"
              >
                Reset All Balances to ₱0.00
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
