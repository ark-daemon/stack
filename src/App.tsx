import React, { useState, useEffect, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Wallet,
  BookOpen,
  PieChart,
  Settings as SettingsIcon,
  Plus,
  Moon,
  Sun,
  Globe,
  TrendingUp,
  Layers,
  ArrowUpRight,
  ArrowDownLeft,
  ShieldCheck,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  db,
  type Account,
  type Transaction,
  type Budget,
  type RecurringBill,
  type CryptoHolding,
  type StockHolding,
  type CurrencyCode,
} from './db';
import { ensureSeedData } from './db/seed';
import {
  fetchUsdPhpRate,
  convertCurrency,
  getCachedFxRateSync,
  type FxRateSnapshot,
} from './services/fx';
import { refreshCryptoPortfolioPrices } from './services/crypto';
import { AccountCard } from './components/AccountCard';
import { QuickEntryBar } from './components/QuickEntryBar';
import { ManualEntryModal } from './components/ManualEntryModal';
import { LedgerFeed } from './components/LedgerFeed';
import { BudgetPanel } from './components/BudgetPanel';
import { SettingsModal } from './components/SettingsModal';
import { cn, formatCurrency } from './lib/utils';

export function App() {
  const [activeMobileTab, setActiveMobileTab] = useState<
    'dashboard' | 'ledger' | 'budgets' | 'settings'
  >('dashboard');
  const [displayCurrency, setDisplayCurrency] = useState<CurrencyCode>('PHP');
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [manualInitialText, setManualInitialText] = useState('');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);

  // FX Snapshot state
  const [fxSnapshot, setFxSnapshot] = useState<FxRateSnapshot>(
    getCachedFxRateSync()
  );

  // Settings from DB
  const [aiParsingEnabled, setAiParsingEnabled] = useState(false);
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [supabaseUrl, setSupabaseUrl] = useState('');
  const [supabaseAnonKey, setSupabaseAnonKey] = useState('');

  // Initialize DB and live data on boot
  useEffect(() => {
    ensureSeedData();
    fetchUsdPhpRate().then(setFxSnapshot);
    refreshCryptoPortfolioPrices(false);

    // Load persisted settings
    db.settings.get('display_currency').then((s) => {
      if (s?.value) setDisplayCurrency(s.value);
    });
    db.settings.get('theme').then((s) => {
      if (s?.value) {
        setIsDarkMode(s.value === 'dark');
      } else {
        setIsDarkMode(true);
      }
    });
    db.settings.get('ai_parsing_enabled').then((s) => {
      if (typeof s?.value === 'boolean') setAiParsingEnabled(s.value);
    });
    db.settings.get('gemini_api_key').then((s) => {
      if (s?.value) setGeminiApiKey(s.value);
    });
    db.settings.get('supabase_url').then((s) => {
      if (s?.value) setSupabaseUrl(s.value);
    });
    db.settings.get('supabase_anon_key').then((s) => {
      if (s?.value) setSupabaseAnonKey(s.value);
    });
  }, []);

  // Sync theme class on HTML element
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  // Live IndexedDB queries using Dexie hooks (0 latency, auto-updating)
  const accounts = useLiveQuery(() => db.accounts.toArray()) ?? [];
  const transactions =
    useLiveQuery(() => db.transactions.orderBy('date').reverse().toArray()) ??
    [];
  const budgets = useLiveQuery(() => db.budgets.toArray()) ?? [];
  const recurringBills =
    useLiveQuery(() => db.recurring.orderBy('nextDueDate').toArray()) ?? [];
  const cryptoHoldings = useLiveQuery(() => db.cryptoHoldings.toArray()) ?? [];
  const stockHoldings = useLiveQuery(() => db.stockHoldings.toArray()) ?? [];
  const isDemoData =
    useLiveQuery(() => db.settings.get('is_demo_data'))?.value ?? false;

  // Split top-level accounts and nested pockets
  const topAccounts = useMemo(() => {
    const presetOrder = [
      'gotyme',
      'maya',
      'gcash',
      'seabank',
      'bpi',
      'unionbank',
      'cash',
      'crypto',
      'stocks',
    ];
    return accounts
      .filter((a) => !a.isPocket)
      .sort((a, b) => {
        const idxA = presetOrder.indexOf(a.id);
        const idxB = presetOrder.indexOf(b.id);
        const orderA = idxA === -1 ? 99 : idxA;
        const orderB = idxB === -1 ? 99 : idxB;
        return orderA - orderB;
      });
  }, [accounts]);
  const pockets = useMemo(
    () => accounts.filter((a) => a.isPocket),
    [accounts]
  );

  // Group pockets by parent account
  const pocketsByParent = useMemo(() => {
    const map = new Map<string, Account[]>();
    pockets.forEach((p) => {
      if (p.parentAccountId) {
        const list = map.get(p.parentAccountId) || [];
        list.push(p);
        map.set(p.parentAccountId, list);
      }
    });
    return map;
  }, [pockets]);

  // Aggregate Master Net Worth converted to active Base Display Currency
  const totalNetWorth = useMemo(() => {
    return accounts.reduce((sum, acc) => {
      const converted = convertCurrency(
        acc.balance,
        acc.currency,
        displayCurrency,
        fxSnapshot.usdToPhp
      );
      return sum + converted;
    }, 0);
  }, [accounts, displayCurrency, fxSnapshot.usdToPhp]);

  // Total monthly income vs expense calculation
  const monthlyMetrics = useMemo(() => {
    const now = new Date();
    const currentMonthPrefix = now.toISOString().slice(0, 7); // YYYY-MM
    let income = 0;
    let expense = 0;

    transactions.forEach((tx) => {
      if (tx.date.startsWith(currentMonthPrefix)) {
        const amtDisp = convertCurrency(
          tx.amount,
          tx.currency,
          displayCurrency,
          fxSnapshot.usdToPhp
        );
        if (tx.type === 'income') income += amtDisp;
        if (tx.type === 'expense') expense += amtDisp;
      }
    });

    return { income, expense, netSavings: income - expense };
  }, [transactions, displayCurrency, fxSnapshot.usdToPhp]);

  const handleCurrencyChange = async (c: CurrencyCode) => {
    setDisplayCurrency(c);
    await db.settings.put({ key: 'display_currency', value: c });
  };

  const handleToggleTheme = async () => {
    const nextTheme = !isDarkMode;
    setIsDarkMode(nextTheme);
    await db.settings.put({ key: 'theme', value: nextTheme ? 'dark' : 'light' });
  };

  const handleRefreshFx = async () => {
    const fresh = await fetchUsdPhpRate(true);
    setFxSnapshot(fresh);
  };

  const handleToggleAiParsing = async (enabled: boolean) => {
    setAiParsingEnabled(enabled);
    await db.settings.put({ key: 'ai_parsing_enabled', value: enabled });
  };

  const handleSaveGeminiApiKey = async (key: string) => {
    setGeminiApiKey(key);
    await db.settings.put({ key: 'gemini_api_key', value: key });
  };

  const handleSaveSupabaseCreds = async (url: string, key: string) => {
    setSupabaseUrl(url);
    setSupabaseAnonKey(key);
    await db.settings.put({ key: 'supabase_url', value: url });
    await db.settings.put({ key: 'supabase_anon_key', value: key });
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg-base)] text-[var(--text-primary)] transition-colors duration-200">
      {/* 1. Global Navigation Bar */}
      <header className="sticky top-0 z-40 bg-[var(--bg-surface)]/90 backdrop-blur-md border-b border-[var(--border-subtle)] px-4 sm:px-6 py-2.5 pt-[calc(0.625rem+env(safe-area-inset-top))]">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          {/* Logo + Tagline */}
          <div className="flex items-center gap-2.5">
            <div className="size-8 rounded-xl bg-gradient-to-tr from-[#6366F1] to-[#38BDF8] flex items-center justify-center p-0.5 shadow-xs">
              <div className="size-full bg-[#0B0F17] rounded-[9px] flex items-center justify-center text-white font-black text-sm tracking-tighter">
                S
              </div>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-sm tracking-tight text-[var(--text-primary)]">
                  Stack
                </span>
                <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
                  Offline Ready
                </span>
              </div>
              <span className="hidden sm:inline text-[11px] text-[var(--text-muted)]">
                Local-First Wealth Engine
              </span>
            </div>
          </div>

          {/* Center / Right: Currency Switcher + Theme Toggle + Settings */}
          <div className="flex items-center gap-2">
            {/* Global Base Currency Dropdown / Switcher */}
            <div className="flex items-center p-0.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
              {(['PHP', 'USD', 'USDT'] as CurrencyCode[]).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => handleCurrencyChange(cur)}
                  className={cn(
                    'px-2 py-1 rounded-lg text-xs font-semibold tabular-nums transition-transform duration-150 active:scale-95',
                    displayCurrency === cur
                      ? 'bg-[#6366F1] text-white shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  )}
                  title={`Switch Base Currency to ${cur}`}
                >
                  <span className="hidden sm:inline">
                    {cur === 'PHP' ? '₱ PHP' : cur === 'USD' ? '$ USD' : '₮ USDT'}
                  </span>
                  <span className="sm:hidden font-bold">
                    {cur === 'PHP' ? '₱' : cur === 'USD' ? '$' : '₮'}
                  </span>
                </button>
              ))}
            </div>

            {/* Dark/Light mode toggle */}
            <button
              type="button"
              aria-label="Toggle theme appearance"
              onClick={handleToggleTheme}
              className="size-8 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-transform duration-150 active:scale-95"
            >
              {isDarkMode ? (
                <Sun className="size-4 text-amber-400" />
              ) : (
                <Moon className="size-4 text-[#4F46E5]" />
              )}
            </button>

            {/* Settings gear */}
            <button
              type="button"
              aria-label="Open settings"
              onClick={() => setIsSettingsOpen(true)}
              className="size-8 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-transform duration-150 active:scale-95"
            >
              <SettingsIcon className="size-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Demo Data Banner with 1-Tap Reset */}
      {isDemoData && (
        <div className="bg-gradient-to-r from-[#003EA8]/80 to-[#6366F1]/80 text-white text-xs px-4 py-1.5 flex items-center justify-between gap-2 shadow-xs">
          <div className="flex items-center gap-1.5 min-w-0 truncate">
            <Sparkles className="size-3.5 shrink-0 text-amber-300" />
            <span className="truncate">
              Exploring sample Philippine bank accounts & data.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setIsSettingsOpen(true)}
            className="text-[11px] underline font-bold shrink-0 hover:text-amber-200"
          >
            Reset to ₱0.00
          </button>
        </div>
      )}

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-8">
        {/* =========================================================================
            DESKTOP EXPERIENCE: 3-COLUMN WIDESCREEN DASHBOARD (lg & xl viewport)
           ========================================================================= */}
        <div className="hidden lg:grid lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: 320px (~3.5/12 cols) - Net Worth Card & Stacked Bank Cards */}
          <div className="lg:col-span-4 space-y-4">
            {/* Master Net Worth Summary Card */}
            <div className="rounded-2xl bg-gradient-to-br from-[#111827] to-[#1E293B] border border-[#1E293B] p-5 text-white shadow-sm relative overflow-hidden">
              <div className="flex items-center justify-between text-xs text-white/60">
                <span className="font-semibold uppercase tracking-wider">
                  Total Net Worth
                </span>
                <span className="text-[11px] text-emerald-400 font-semibold bg-emerald-500/15 px-2 py-0.5 rounded-full border border-emerald-500/25">
                  Live Portfolio
                </span>
              </div>

              <div className="mt-2 text-3xl font-extrabold tracking-tight tabular-nums text-white">
                {formatCurrency(totalNetWorth, displayCurrency)}
              </div>

              {/* Monthly Cashflow Stats */}
              <div className="mt-4 pt-3 border-t border-white/10 grid grid-cols-2 gap-2 text-xs tabular-nums">
                <div>
                  <div className="text-[10px] text-white/50 flex items-center gap-1">
                    <ArrowDownLeft className="size-3 text-emerald-400" /> Income
                  </div>
                  <div className="font-bold text-emerald-400 mt-0.5">
                    +{formatCurrency(monthlyMetrics.income, displayCurrency)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-white/50 flex items-center gap-1">
                    <ArrowUpRight className="size-3 text-rose-400" /> Expenses
                  </div>
                  <div className="font-bold text-rose-400 mt-0.5">
                    -{formatCurrency(monthlyMetrics.expense, displayCurrency)}
                  </div>
                </div>
              </div>
            </div>

            {/* Bank & Asset Cards Stack */}
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">
                  Accounts & Pockets ({topAccounts.length})
                </h2>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Live Balances
                </span>
              </div>

              <div className="space-y-3">
                {topAccounts.map((acc) => (
                  <AccountCard
                    key={acc.id}
                    account={acc}
                    pockets={pocketsByParent.get(acc.id) || []}
                    cryptoHoldings={cryptoHoldings}
                    stockHoldings={stockHoldings}
                    displayCurrency={displayCurrency}
                    usdToPhp={fxSnapshot.usdToPhp}
                    isSelected={selectedAccountId === acc.id}
                    onSelectAccount={setSelectedAccountId}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* CENTER COLUMN: Flex-1 (~5/12 cols) - Sticky Quick Entry & Chronological Ledger */}
          <div className="lg:col-span-5 space-y-4">
            <div className="sticky top-[4.25rem] z-20">
              <QuickEntryBar
                accounts={accounts}
                aiParsingEnabled={aiParsingEnabled}
                geminiApiKey={geminiApiKey}
                onOpenManualModal={(initialText) => {
                  setManualInitialText(initialText || '');
                  setIsManualModalOpen(true);
                }}
              />
            </div>

            <LedgerFeed
              transactions={transactions}
              accounts={accounts}
              displayCurrency={displayCurrency}
              usdToPhp={fxSnapshot.usdToPhp}
              onOpenManualModal={() => {
                setManualInitialText('');
                setIsManualModalOpen(true);
              }}
            />
          </div>

          {/* RIGHT COLUMN: 360px (~3.5/12 cols) - Budgets, Donut Chart, Recurring Bills */}
          <div className="lg:col-span-3 space-y-4">
            <BudgetPanel
              budgets={budgets}
              recurringBills={recurringBills}
              transactions={transactions}
              accounts={accounts}
              displayCurrency={displayCurrency}
              usdToPhp={fxSnapshot.usdToPhp}
            />
          </div>
        </div>

        {/* =========================================================================
            MOBILE EXPERIENCE: PWA HORIZONTAL CAROUSEL & TABS (viewport < lg)
           ========================================================================= */}
        <div className="lg:hidden space-y-4">
          {activeMobileTab === 'dashboard' && (
            <>
              {/* Mobile Net Worth Banner */}
              <div className="rounded-2xl bg-gradient-to-br from-[#111827] to-[#1E293B] border border-[#1E293B] p-4 text-white shadow-sm">
                <div className="text-[11px] font-semibold text-white/60 uppercase tracking-wider">
                  Total Net Worth
                </div>
                <div className="mt-1 text-2xl font-black tabular-nums tracking-tight text-white">
                  {formatCurrency(totalNetWorth, displayCurrency)}
                </div>
                <div className="mt-2.5 pt-2.5 border-t border-white/10 flex items-center justify-between text-xs tabular-nums text-white/80">
                  <span className="text-emerald-400">
                    +{formatCurrency(monthlyMetrics.income, displayCurrency)} in
                  </span>
                  <span className="text-rose-400">
                    -{formatCurrency(monthlyMetrics.expense, displayCurrency)} out
                  </span>
                </div>
              </div>

              {/* Horizontal Bank & Asset Cards Carousel */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-wider px-1">
                  Accounts & Pockets
                </div>
                <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2 -mx-4 px-4">
                  {topAccounts.map((acc) => (
                    <AccountCard
                      key={acc.id}
                      account={acc}
                      pockets={pocketsByParent.get(acc.id) || []}
                      cryptoHoldings={cryptoHoldings}
                      stockHoldings={stockHoldings}
                      displayCurrency={displayCurrency}
                      usdToPhp={fxSnapshot.usdToPhp}
                      compact
                      isSelected={selectedAccountId === acc.id}
                      onSelectAccount={setSelectedAccountId}
                    />
                  ))}
                </div>
              </div>

              {/* Quick-Entry Bar */}
              <QuickEntryBar
                accounts={accounts}
                aiParsingEnabled={aiParsingEnabled}
                geminiApiKey={geminiApiKey}
                onOpenManualModal={(initialText) => {
                  setManualInitialText(initialText || '');
                  setIsManualModalOpen(true);
                }}
              />

              {/* Recent Ledger Feed */}
              <LedgerFeed
                transactions={transactions}
                accounts={accounts}
                displayCurrency={displayCurrency}
                usdToPhp={fxSnapshot.usdToPhp}
                onOpenManualModal={() => {
                  setManualInitialText('');
                  setIsManualModalOpen(true);
                }}
              />
            </>
          )}

          {activeMobileTab === 'ledger' && (
            <div className="space-y-4">
              <QuickEntryBar
                accounts={accounts}
                aiParsingEnabled={aiParsingEnabled}
                geminiApiKey={geminiApiKey}
                onOpenManualModal={(initialText) => {
                  setManualInitialText(initialText || '');
                  setIsManualModalOpen(true);
                }}
              />
              <LedgerFeed
                transactions={transactions}
                accounts={accounts}
                displayCurrency={displayCurrency}
                usdToPhp={fxSnapshot.usdToPhp}
                onOpenManualModal={() => {
                  setManualInitialText('');
                  setIsManualModalOpen(true);
                }}
              />
            </div>
          )}

          {activeMobileTab === 'budgets' && (
            <BudgetPanel
              budgets={budgets}
              recurringBills={recurringBills}
              transactions={transactions}
              accounts={accounts}
              displayCurrency={displayCurrency}
              usdToPhp={fxSnapshot.usdToPhp}
            />
          )}

          {activeMobileTab === 'settings' && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setIsSettingsOpen(true)}
                className="w-full py-3 rounded-2xl bg-[#6366F1] font-bold text-white text-sm active:scale-[0.98]"
              >
                Open Full Settings Modal
              </button>
            </div>
          )}
        </div>
      </main>

      {/* Floating Action Button "+" for tactile manual entry on mobile */}
      <button
        type="button"
        aria-label="Add transaction"
        onClick={() => {
          setManualInitialText('');
          setIsManualModalOpen(true);
        }}
        className="lg:hidden fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 size-13 rounded-2xl bg-gradient-to-tr from-[#6366F1] to-[#38BDF8] text-white shadow-xl flex items-center justify-center transition-transform duration-150 active:scale-[0.95]"
      >
        <Plus className="size-6" />
      </button>

      {/* Floating Bottom Navigation Dock for Mobile Experience */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[var(--bg-surface)]/95 backdrop-blur-md border-t border-[var(--border-subtle)] px-4 py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-lg">
        <div className="flex items-center justify-around">
          <button
            type="button"
            onClick={() => setActiveMobileTab('dashboard')}
            className={cn(
              'flex flex-col items-center gap-1 text-[11px] font-semibold transition-colors duration-150',
              activeMobileTab === 'dashboard'
                ? 'text-[#6366F1] dark:text-[#38BDF8]'
                : 'text-[var(--text-muted)]'
            )}
          >
            <Wallet className="size-5" />
            <span>Dashboard</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveMobileTab('ledger')}
            className={cn(
              'flex flex-col items-center gap-1 text-[11px] font-semibold transition-colors duration-150',
              activeMobileTab === 'ledger'
                ? 'text-[#6366F1] dark:text-[#38BDF8]'
                : 'text-[var(--text-muted)]'
            )}
          >
            <BookOpen className="size-5" />
            <span>Ledger</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveMobileTab('budgets')}
            className={cn(
              'flex flex-col items-center gap-1 text-[11px] font-semibold transition-colors duration-150',
              activeMobileTab === 'budgets'
                ? 'text-[#6366F1] dark:text-[#38BDF8]'
                : 'text-[var(--text-muted)]'
            )}
          >
            <PieChart className="size-5" />
            <span>Budgets</span>
          </button>

          <button
            type="button"
            onClick={() => setIsSettingsOpen(true)}
            className="flex flex-col items-center gap-1 text-[11px] font-semibold text-[var(--text-muted)]"
          >
            <SettingsIcon className="size-5" />
            <span>Settings</span>
          </button>
        </div>
      </nav>

      {/* Modals */}
      <ManualEntryModal
        isOpen={isManualModalOpen}
        onClose={() => setIsManualModalOpen(false)}
        accounts={accounts}
        initialNote={manualInitialText}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        displayCurrency={displayCurrency}
        onCurrencyChange={handleCurrencyChange}
        isDarkMode={isDarkMode}
        onToggleTheme={handleToggleTheme}
        fxSnapshot={fxSnapshot}
        onRefreshFx={handleRefreshFx}
        aiParsingEnabled={aiParsingEnabled}
        onToggleAiParsing={handleToggleAiParsing}
        geminiApiKey={geminiApiKey}
        onSaveGeminiApiKey={handleSaveGeminiApiKey}
        supabaseUrl={supabaseUrl}
        supabaseAnonKey={supabaseAnonKey}
        onSaveSupabaseCreds={handleSaveSupabaseCreds}
      />
    </div>
  );
}

export default App;
