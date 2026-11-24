import React, { useMemo, useState } from 'react';
import {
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
  ExternalLink,
  Copy,
  Code2,
} from 'lucide-react';
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@ui-sdk/react/alert-dialog';
import { Button } from '@ui-sdk/react/button';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import { FileInput, FileInputTrigger } from '@ui-sdk/react/file-input';
import { Input } from '@ui-sdk/react/input';
import {
  PasswordInput,
  PasswordInputControl,
  PasswordInputToggle,
} from '@ui-sdk/react/password-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select';
import { Switch, SwitchThumb } from '@ui-sdk/react/switch';
import { type CurrencyCode } from '../db';
import { restoreSampleData, resetToZero } from '../db/seed';
import { SUPABASE_SETUP_SQL } from '../services/supabaseSchema';
import {
  exportTransactionsToCsv,
  exportFullBackupJson,
  importFullBackupJson,
} from '../services/backup';
import { syncWithSupabase } from '../services/sync';
import { type FxRateSnapshot } from '../services/fx';
import { cn, SUPPORTED_CURRENCIES } from '../lib/utils';
import { SegmentedControl } from './SegmentedControl';

export interface SettingsPanelProps {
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
  onActionDone?: () => void;
  activeModuleLabels?: string[];
  onOpenTrackMore?: () => void;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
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
  onActionDone,
  activeModuleLabels,
  onOpenTrackMore,
}) => {
  const [apiKeyInput, setApiKeyInput] = useState(geminiApiKey);
  const [urlInput, setUrlInput] = useState(supabaseUrl);
  const [anonKeyInput, setAnonKeyInput] = useState(supabaseAnonKey);
  const [syncLoading, setSyncLoading] = useState(false);
  const [syncMessage, setSyncMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [showSqlSchema, setShowSqlSchema] = useState(false);
  const [sqlCopied, setSqlCopied] = useState(false);
  const [redirectCopied, setRedirectCopied] = useState(false);

  const redirectOrigin =
    typeof window !== 'undefined' ? window.location.origin : '';

  const currencyItems = useMemo(
    () =>
      SUPPORTED_CURRENCIES.map((c) => ({
        value: c.code,
        label: `${c.code} — ${c.name} (${c.symbol.trim()})`,
      })),
    []
  );

  const handleThemeSelect = (mode: 'light' | 'dark') => {
    const wantsDark = mode === 'dark';
    if (wantsDark !== isDarkMode) {
      onToggleTheme();
    }
  };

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
        text: 'Copied 8-table RLS Setup SQL. Paste it into your Supabase SQL Editor.',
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

  const handleCopyRedirectUrl = async () => {
    if (!redirectOrigin) return;
    try {
      await navigator.clipboard.writeText(redirectOrigin);
      setRedirectCopied(true);
      setSyncMessage({
        type: 'success',
        text: `Copied Redirect URL (${redirectOrigin}) for Supabase Auth URL Configuration.`,
      });
      setTimeout(() => setRedirectCopied(false), 2500);
      setTimeout(() => setSyncMessage(null), 4000);
    } catch {
      setSyncMessage({
        type: 'error',
        text: `Clipboard blocked. Copy ${redirectOrigin} manually.`,
      });
    }
  };

  const handleImportFile = async (file: File) => {
    try {
      const text = await file.text();
      const res = await importFullBackupJson(text, 'merge');
      setImportStatus(
        `Successfully restored ${res.accountsCount} accounts & ${res.transactionsCount} transactions.`
      );
      setTimeout(() => setImportStatus(null), 4000);
    } catch (err: unknown) {
      setImportStatus(
        `Import failed: ${err instanceof Error ? err.message : 'Unknown error'}`
      );
    }
  };

  const handleConfirmResetToZero = async () => {
    await resetToZero();
    onActionDone?.();
  };

  const handleRestoreDemoData = async () => {
    await restoreSampleData();
    onActionDone?.();
  };

  return (
    <div className="space-y-5">
      {/* Appearance & Primary Currency Card */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-start gap-3">
            <span className="size-9 rounded-xl bg-[var(--brand-tint)] flex items-center justify-center shrink-0">
              {isDarkMode ? (
                <Moon
                  className="size-4 text-[var(--brand-primary)]"
                  aria-hidden="true"
                />
              ) : (
                <Sun
                  className="size-4 text-[var(--brand-primary)]"
                  aria-hidden="true"
                />
              )}
            </span>
            <div>
              <div className="text-sm font-semibold text-[var(--text-primary)]">
                Theme Mode
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                {isDarkMode
                  ? 'Night Gallery dark canvas active'
                  : 'Limestone & Brass light canvas active'}
              </div>
            </div>
          </div>

          <SegmentedControl
            value={isDarkMode ? 'dark' : 'light'}
            onChange={handleThemeSelect}
            ariaLabel="Theme mode selector"
            itemClassName="text-xs py-1! px-3! font-semibold"
            options={[
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
          />
        </div>

        <div className="space-y-2.5">
          <div className="flex items-start gap-3">
            <span className="size-9 rounded-xl bg-[var(--brand-tint)] flex items-center justify-center shrink-0">
              <Globe
                className="size-4 text-[var(--brand-primary)]"
                aria-hidden="true"
              />
            </span>
            <div className="flex-1 min-w-0 space-y-2">
              <div>
                <div className="text-sm font-semibold text-[var(--text-primary)]">
                  Primary Currency
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  Your dashboard totals convert to this currency. You can still
                  record expenses in any travel currency like SGD, JPY, or USD.
                </p>
              </div>

              <Field>
                <FieldLabel className="sr-only">
                  Primary display currency
                </FieldLabel>
                <Select
                  value={displayCurrency}
                  onValueChange={(v) => v && onCurrencyChange(v)}
                  items={currencyItems}
                >
                  <SelectTrigger className="w-full sm:max-w-sm h-10 px-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {currencyItems.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        <SelectItemIndicator />
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>
          </div>
        </div>
      </div>

      {onOpenTrackMore && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-[var(--text-primary)]">
              Optional Modules
            </div>
            <div className="text-xs text-[var(--text-muted)] mt-0.5">
              {activeModuleLabels && activeModuleLabels.length > 0
                ? `Active in directory: ${activeModuleLabels.join(', ')}`
                : 'Simple budget mode active — no optional wings enabled yet.'}
            </div>
          </div>
          <Button
            type="button"
            onClick={onOpenTrackMore}
            className="btn-auto h-8 px-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] shrink-0"
          >
            Manage Modules
          </Button>
        </div>
      )}

      {/* Live FX Rate Card */}
      <div className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5 flex-wrap">
            <span className="tabular-nums">
              Live Forex: 1 USD = ₱{fxSnapshot.usdToPhp.toFixed(2)} PHP
            </span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-medium">
              {fxSnapshot.source}
            </span>
          </div>
          <Button
            type="button"
            onClick={onRefreshFx}
            className="btn-auto h-auto px-2 py-1 rounded-md bg-transparent border-0 text-xs font-medium text-[var(--brand-primary-hover)] flex items-center gap-1 hover:underline shrink-0"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            <span>Refresh FX</span>
          </Button>
        </div>
        <p className="text-xs text-[var(--text-muted)]">
          Multi-currency FX rates cache automatically for 6 hours via Open
          Exchange Rates and fall back seamlessly when offline.
        </p>
      </div>

      {/* Gemini AI Parser */}
      <div className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3">
        <Field className="flex-row! items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles
              className="size-4 text-[var(--brand-primary)] shrink-0"
              aria-hidden="true"
            />
            <div>
              <FieldLabel className="text-xs font-semibold text-[var(--text-primary)] block">
                Gemini AI parser
              </FieldLabel>
              <div className="text-xs text-[var(--text-muted)]">
                Fallback when local regex doesn&apos;t recognize complex phrasing
              </div>
            </div>
          </div>
          <Switch
            checked={aiParsingEnabled}
            onCheckedChange={(checked) => onToggleAiParsing(checked)}
          >
            <SwitchThumb />
          </Switch>
        </Field>

        {aiParsingEnabled && (
          <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">
                Google AI Studio Key:
              </span>
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noreferrer"
                className="text-[var(--brand-primary-hover)] hover:underline flex items-center gap-1"
              >
                <span>Get free key</span>
                <ExternalLink className="size-3" aria-hidden="true" />
              </a>
            </div>
            <div className="flex items-end gap-2">
              <Field className="flex-1">
                <FieldLabel className="sr-only">
                  Google AI Studio API Key
                </FieldLabel>
                <PasswordInput
                  value={apiKeyInput}
                  onValueChange={setApiKeyInput}
                >
                  <PasswordInputControl
                    placeholder="Paste your AI Studio API key (AIza...)"
                    className="w-full text-xs bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                  />
                  <PasswordInputToggle aria-label="Show Google AI Studio API Key" />
                </PasswordInput>
              </Field>
              <Button
                type="button"
                onClick={handleSaveGeminiKey}
                className="btn-auto h-9 px-3.5 rounded-lg bg-[var(--brand-primary)] text-xs font-semibold text-white border-0 shrink-0"
              >
                Save Gemini Key
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Cloud Sync */}
      <div className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3">
        <div className="flex items-center gap-2">
          <Cloud
            className="size-4 text-[var(--brand-primary)]"
            aria-hidden="true"
          />
          <div>
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              Cloud Sync (Supabase Free Tier)
            </div>
            <div className="text-xs text-[var(--text-muted)]">
              Disabled by default. Zero login required for local use.
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          <Field>
            <FieldLabel className="text-xs font-medium text-[var(--text-muted)]">
              Supabase Project URL
            </FieldLabel>
            <Input
              type="text"
              value={urlInput}
              onValueChange={setUrlInput}
              placeholder="https://xyzproject.supabase.co"
              className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
            />
          </Field>
          <Field>
            <FieldLabel className="text-xs font-medium text-[var(--text-muted)]">
              Supabase Anon Key
            </FieldLabel>
            <PasswordInput value={anonKeyInput} onValueChange={setAnonKeyInput}>
              <PasswordInputControl
                placeholder="Supabase Anon Public Key (eyJ...)"
                className="w-full text-xs bg-[var(--bg-elevated)] text-[var(--text-primary)]"
              />
              <PasswordInputToggle aria-label="Show Supabase Anon Key" />
            </PasswordInput>
          </Field>

          <div className="flex items-center justify-between pt-1">
            <Button
              type="button"
              onClick={handleSaveSupabase}
              className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Save Credentials
            </Button>
            <Button
              type="button"
              disabled={syncLoading || !urlInput.trim() || !anonKeyInput.trim()}
              onClick={handleTriggerSync}
              className="btn-auto h-auto px-3.5 py-1.5 rounded-lg bg-[var(--brand-primary)] text-white font-semibold text-xs flex items-center gap-1.5 border-0 disabled:opacity-40"
            >
              <RefreshCw
                className={cn('size-3.5', syncLoading && 'animate-spin')}
                aria-hidden="true"
              />
              <span>Sync Now</span>
            </Button>
          </div>

          <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 flex-wrap">
            <Button
              type="button"
              onClick={handleCopySetupSql}
              className="btn-auto h-auto px-2.5 py-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)] flex items-center gap-1.5"
            >
              <Copy
                className="size-3.5 text-[var(--brand-primary)]"
                aria-hidden="true"
              />
              <span>
                {sqlCopied ? 'Copied SQL!' : 'Copy 7-Table Setup SQL (+ RLS)'}
              </span>
            </Button>
            <Button
              type="button"
              onClick={() => setShowSqlSchema((v) => !v)}
              className="btn-auto h-auto px-2 py-1 bg-transparent border-0 text-xs text-[var(--brand-primary-hover)] hover:underline flex items-center gap-1 font-medium"
            >
              <Code2 className="size-3.5" aria-hidden="true" />
              <span>{showSqlSchema ? 'Hide SQL Schema' : 'Show SQL Schema'}</span>
            </Button>
          </div>

          {redirectOrigin && (
            <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-medium text-[var(--text-muted)]">
                  Google Sign-In Redirect URL
                </div>
                <div className="text-xs font-mono text-[var(--text-secondary)] truncate">
                  {redirectOrigin}
                </div>
              </div>
              <Button
                type="button"
                onClick={handleCopyRedirectUrl}
                className="btn-auto h-auto px-2.5 py-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)] flex items-center gap-1 shrink-0"
              >
                <Copy
                  className="size-3.5 text-[var(--brand-primary)]"
                  aria-hidden="true"
                />
                <span>{redirectCopied ? 'Copied URL!' : 'Copy URL'}</span>
              </Button>
            </div>
          )}

          {showSqlSchema && (
            <pre className="p-2.5 rounded-lg bg-[var(--bg-base)] border border-[var(--border-subtle)] text-xs leading-relaxed text-[var(--text-secondary)] overflow-x-auto max-h-44 select-all font-mono">
              {SUPABASE_SETUP_SQL}
            </pre>
          )}
        </div>
      </div>

      {syncMessage && (
        <div
          className={cn(
            'p-2.5 rounded-xl border text-xs flex items-center gap-2',
            syncMessage.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/25 text-emerald-700 dark:text-emerald-400'
              : 'bg-rose-500/15 border-rose-500/25 text-rose-700 dark:text-rose-400'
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
        <div className="p-2.5 rounded-xl bg-[var(--brand-tint)] border border-[var(--brand-primary)]/25 text-[var(--brand-primary-hover)] text-xs">
          {importStatus}
        </div>
      )}

      {/* Backup & Data Portability */}
      <div className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-2.5">
        <div className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
          <Database
            className="size-3.5 text-[var(--brand-primary)]"
            aria-hidden="true"
          />
          <span>Backup &amp; Data Portability</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            onClick={exportTransactionsToCsv}
            className="btn-auto h-auto p-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] flex items-center justify-center gap-1.5 hover:border-[var(--brand-primary)]"
          >
            <FileSpreadsheet
              className="size-3.5 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            <span>Export CSV</span>
          </Button>
          <Button
            type="button"
            onClick={exportFullBackupJson}
            className="btn-auto h-auto p-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] flex items-center justify-center gap-1.5 hover:border-[var(--brand-primary)]"
          >
            <Download
              className="size-3.5 text-[var(--brand-primary)]"
              aria-hidden="true"
            />
            <span>Backup JSON</span>
          </Button>
        </div>

        <Field>
          <FieldLabel className="sr-only">Import JSON Backup</FieldLabel>
          <FileInput
            accept=".json"
            onValueChange={(files) => {
              const first = files[0];
              if (first && first instanceof File) {
                void handleImportFile(first);
              }
            }}
          >
            <FileInputTrigger className="btn-auto h-auto w-full p-2.5 rounded-xl bg-[var(--bg-elevated)] border border-dashed border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center gap-1.5 hover:border-[var(--brand-primary)]">
              <Upload
                className="size-3.5 text-[var(--brand-primary)]"
                aria-hidden="true"
              />
              <span>Import / Restore JSON Backup</span>
            </FileInputTrigger>
          </FileInput>
        </Field>
      </div>

      {/* Demo & Data Reset */}
      <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 flex-wrap">
        <Button
          type="button"
          onClick={handleRestoreDemoData}
          className="btn-auto h-auto px-2 py-1 bg-transparent border-0 text-xs text-[var(--brand-primary-hover)] hover:underline font-medium"
        >
          Restore Philippine Demo Data
        </Button>

        <AlertDialog>
          <AlertDialogTrigger className="btn-auto h-auto px-2 py-1 bg-transparent border-0 text-xs text-rose-600 dark:text-rose-400 hover:underline font-medium">
            Reset All Balances to ₱0.00
          </AlertDialogTrigger>
          <AlertDialogBackdrop />
          <AlertDialogContent className="p-5 max-w-sm">
            <AlertDialogTitle>
              Are you sure you want to reset all balances to ₱0.00?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will clear all transactions and reset your cards to zero.
            </AlertDialogDescription>
            <div className="mt-4 flex justify-end gap-2">
              <AlertDialogClose className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)]">
                Cancel
              </AlertDialogClose>
              <AlertDialogClose
                value="confirm"
                data-agent-confirm="Resets all wallet balances to zero and deletes all transactions"
                action={handleConfirmResetToZero}
                className="btn-auto h-auto px-3.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold border-0"
              >
                Confirm zero reset
              </AlertDialogClose>
            </div>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
};
