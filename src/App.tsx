import React, { Suspense, lazy, useState, useEffect, useMemo } from 'react';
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
  Users,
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
import { evaluatePortfolio } from './domain/portfolio';
import {
  fetchUsdPhpRate,
  convertCurrency,
  getCachedFxRateSync,
  type FxRateSnapshot,
} from './services/fx';
import { refreshCryptoPortfolioPrices } from './services/crypto';
import { scheduleBackgroundAutoSync } from './services/sync';
import { AccountCard } from './components/AccountCard';
import { QuickEntryBar } from './components/QuickEntryBar';
import { LedgerFeed } from './components/LedgerFeed';
import { BudgetPanel } from './components/BudgetPanel';
import { OlaLoansCard } from './components/OlaLoansCard';
import { KinsenasPlannerCard } from './components/KinsenasPlannerCard';
import { cn, formatCurrency } from './lib/utils';

const ManualEntryModal = lazy(() =>
  import('./components/ManualEntryModal').then((m) => ({
    default: m.ManualEntryModal,
  }))
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({
    default: m.SettingsModal,
  }))
);
const PartnerAuthModal = lazy(() =>
  import('./components/PartnerAuthModal').then((m) => ({
    default: m.PartnerAuthModal,
  }))
);

export function App() {
  const [activeMobileTab, setActiveMobileTab] = useState<
    'dashboard' | 'ledger' | 'budgets' | 'settings'
  >('dashboard');
  const [isInitializingDb, setIsInitializingDb] = useState(true);
  const [displayCurrency, setDisplayCurrency] = useState<CurrencyCode>('PHP');
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [manualInitialText, setManualInitialText] = useState('');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isPartnerModalOpen, setIsPartnerModalOpen] = useState(false);
  const [accountScopeFilter, setAccountScopeFilter] = useState<
    'all' | 'shared' | 'personal'
  >('all');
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
    ensureSeedData().finally(() => {
      setIsInitializingDb(false);
      scheduleBackgroundAutoSync();
    });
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

  // Sync theme class on HTML element + browser chrome theme-color
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    const themeColor = isDarkMode ? '#000000' : '#F2F2F7';
    document
      .querySelectorAll('meta[name="theme-color"]')
      .forEach((meta) => meta.setAttribute('content', themeColor));
  }, [isDarkMode]);

  // Live IndexedDB queries using Dexie hooks (0 latency, auto-updating)
  const accountsRaw = useLiveQuery(() => db.accounts.toArray());
  const accounts = accountsRaw ?? [];
  const isHydrating = isInitializingDb || accountsRaw === undefined;
  const transactions =
    useLiveQuery(() => db.transactions.orderBy('date').reverse().toArray()) ??
    [];
  const budgets = useLiveQuery(() => db.budgets.toArray()) ?? [];
  const recurringBills =
    useLiveQuery(() => db.recurring.orderBy('nextDueDate').toArray()) ?? [];
  const cryptoHoldings = useLiveQuery(() => db.cryptoHoldings.toArray()) ?? [];
  const stockHoldings = useLiveQuery(() => db.stockHoldings.toArray()) ?? [];
  const olaLoans =
    useLiveQuery(() => db.loans.orderBy('nextDueDate').toArray()) ?? [];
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

  const sharedAccountsCount = useMemo(
    () => topAccounts.filter((a) => a.isShared).length,
    [topAccounts]
  );
  const personalAccountsCount = topAccounts.length - sharedAccountsCount;

  const filteredTopAccounts = useMemo(() => {
    if (accountScopeFilter === 'shared') {
      return topAccounts.filter((a) => a.isShared);
    }
    if (accountScopeFilter === 'personal') {
      return topAccounts.filter((a) => !a.isShared);
    }
    return topAccounts;
  }, [topAccounts, accountScopeFilter]);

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

  // Deep Portfolio Valuation: deterministic calculation of Net Worth, accounts, OLA debt, and monthly cashflow
  const portfolio = useMemo(() => {
    return evaluatePortfolio(
      accounts,
      transactions,
      displayCurrency,
      fxSnapshot.usdToPhp,
      olaLoans
    );
  }, [accounts, transactions, displayCurrency, fxSnapshot.usdToPhp, olaLoans]);

  const totalNetWorth = portfolio.totalNetWorth;
  const monthlyMetrics = portfolio.monthlyMetrics;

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
      {/* 1. Cupertino Liquid Glass Navigation Bar */}
      <header className="sticky top-0 z-40 apple-glass-nav py-2 pt-[calc(0.5rem+env(safe-area-inset-top,0px))] pl-[max(0.625rem,env(safe-area-inset-left,0px))] pr-[max(0.625rem,env(safe-area-inset-right,0px))] sm:px-6">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-1.5 sm:gap-3">
          {/* Logo + Tagline */}
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            <div className="size-8 sm:size-9 rounded-[10px] sm:rounded-[11px] bg-gradient-to-tr from-[#007AFF] to-[#5856D6] dark:from-[#0A84FF] dark:to-[#5E5CE6] flex items-center justify-center p-0.5 shadow-sm shrink-0">
              <div className="size-full bg-black rounded-[8px] sm:rounded-[9px] flex items-center justify-center text-white font-black text-xs sm:text-sm tracking-tighter">
                S
              </div>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="hidden min-[360px]:inline font-headline tracking-tight text-[var(--text-primary)]">
                  Stack
                </span>
                <span className="hidden md:inline-flex text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 dark:text-emerald-400 border border-emerald-500/25">
                  Offline
                </span>
              </div>
              <span className="hidden sm:inline font-caption-2 text-[var(--text-muted)]">
                Local-First Wealth Engine
              </span>
            </div>
          </div>

          {/* Right: iOS Segmented Currency Control + Responsive Touch Buttons */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Apple HIG Segmented Control for Base Currency */}
            <div className="apple-segmented-control" role="tablist">
              {(['PHP', 'USD', 'USDT'] as CurrencyCode[]).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  role="tab"
                  aria-selected={displayCurrency === cur}
                  data-active={displayCurrency === cur}
                  onClick={() => handleCurrencyChange(cur)}
                  className="apple-segmented-item tabular-nums whitespace-nowrap px-2! py-1! sm:px-2.5! sm:py-1.5! active:scale-[0.98]"
                  title={`Switch Base Currency to ${cur}`}
                >
                  <span className="hidden sm:inline">
                    {cur === 'PHP' ? '₱ PHP' : cur === 'USD' ? '$ USD' : '₮ USDT'}
                  </span>
                  <span className="sm:hidden font-semibold text-xs">
                    {cur === 'PHP' ? '₱' : cur === 'USD' ? '$' : '₮'}
                  </span>
                </button>
              ))}
            </div>

            {/* Partner / Joint Sharing Button */}
            <button
              type="button"
              aria-label="Open partner sharing and login"
              onClick={() => setIsPartnerModalOpen(true)}
              className="h-9 sm:h-11 px-2 sm:px-2.5 rounded-[11px] sm:rounded-[12px] bg-[#007AFF]/12 dark:bg-[#0A84FF]/15 hover:bg-[#007AFF]/20 text-[#007AFF] dark:text-[#38BDF8] border border-[#007AFF]/25 inline-flex items-center justify-center gap-1.5 text-xs font-semibold touch-manipulation transition-transform duration-160 active:scale-[0.97]"
              title="Partner Login & Joint Accounts"
            >
              <Users className="size-4 shrink-0" />
              <span className="hidden sm:inline">Partner</span>
              {sharedAccountsCount > 0 && (
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-[#007AFF] text-white tabular-nums">
                  {sharedAccountsCount}
                </span>
              )}
            </button>

            {/* Dark/Light mode toggle */}
            <button
              type="button"
              aria-label="Toggle theme appearance"
              onClick={handleToggleTheme}
              className="size-9 sm:size-11 rounded-[11px] sm:rounded-[12px] bg-[var(--bg-elevated)]/60 hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center justify-center touch-manipulation transition-transform duration-160 active:scale-[0.97]"
            >
              {isDarkMode ? (
                <Sun className="size-4.5 text-amber-400" />
              ) : (
                <Moon className="size-4.5 text-[#007AFF]" />
              )}
            </button>

            {/* Settings gear */}
            <button
              type="button"
              aria-label="Open settings"
              onClick={() => setIsSettingsOpen(true)}
              className="size-9 sm:size-11 rounded-[11px] sm:rounded-[12px] bg-[var(--bg-elevated)]/60 hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center justify-center touch-manipulation transition-transform duration-160 active:scale-[0.97]"
            >
              <SettingsIcon className="size-4.5" />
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
      <main className="flex-1 max-w-7xl w-full mx-auto pt-4 sm:pt-6 pl-[max(1rem,env(safe-area-inset-left,0px))] pr-[max(1rem,env(safe-area-inset-right,0px))] sm:px-6 pb-[calc(5rem+env(safe-area-inset-bottom,0px))] lg:pb-8">
        {/* =========================================================================
            DESKTOP EXPERIENCE: 3-COLUMN WIDESCREEN DASHBOARD (lg & xl viewport)
           ========================================================================= */}
        <div className="hidden lg:grid lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: 2-col at 1024px, 3-col at 1280px+ */}
          <div className="lg:col-span-5 xl:col-span-4 space-y-4">
            {/* Master Net Worth Summary Card */}
            <div className="apple-glass-card p-5 text-[var(--text-primary)] relative overflow-hidden">
              <div className="flex items-center justify-between">
                <span className="font-caption-2 uppercase font-semibold text-[var(--text-muted)] tracking-wider">
                  Total Net Worth
                </span>
                <span className="font-caption-1 font-semibold text-[#007AFF] dark:text-[#0A84FF] bg-[#007AFF]/10 dark:bg-[#0A84FF]/15 px-2.5 py-0.5 rounded-full border border-[#007AFF]/25">
                  Live Portfolio
                </span>
              </div>

              {isHydrating ? (
                <div className="mt-2.5 h-10 w-48 rounded-xl bg-[var(--bg-elevated)] animate-pulse" />
              ) : (
                <div className="mt-2.5 font-large-title tabular-nums">
                  {formatCurrency(totalNetWorth, displayCurrency)}
                </div>
              )}

              {portfolio.totalOlaDebt > 0 && (
                <div className="mt-2 flex items-center justify-between text-[11px] tabular-nums rounded-xl bg-[var(--bg-elevated)]/60 border border-[var(--border-subtle)] px-2.5 py-1.5">
                  <span className="text-rose-400 font-medium">
                    OLA Debt: -{formatCurrency(portfolio.totalOlaDebt, displayCurrency)}
                  </span>
                  <span className="text-[var(--text-primary)] font-semibold">
                    After OLA: {formatCurrency(portfolio.netWorthAfterDebt, displayCurrency)}
                  </span>
                </div>
              )}

              {/* Monthly Cashflow Stats */}
              <div className="mt-4 pt-3.5 border-t border-[var(--border-subtle)] grid grid-cols-2 gap-2 text-xs tabular-nums">
                <div>
                  <div className="font-caption-2 text-[var(--text-muted)] flex items-center gap-1">
                    <ArrowDownLeft className="size-3 text-emerald-500 dark:text-emerald-400" /> Income
                  </div>
                  <div className="font-headline text-emerald-500 dark:text-emerald-400 mt-0.5">
                    +{formatCurrency(monthlyMetrics.income, displayCurrency)}
                  </div>
                </div>
                <div>
                  <div className="font-caption-2 text-[var(--text-muted)] flex items-center gap-1">
                    <ArrowUpRight className="size-3 text-rose-500 dark:text-rose-400" /> Expenses
                  </div>
                  <div className="font-headline text-rose-500 dark:text-rose-400 mt-0.5">
                    -{formatCurrency(monthlyMetrics.expense, displayCurrency)}
                  </div>
                </div>
              </div>
            </div>

            {/* Bank & Asset Cards Stack */}
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">
                  Accounts &amp; Pockets ({filteredTopAccounts.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setIsPartnerModalOpen(true)}
                  className="text-[11px] font-medium text-[#007AFF] dark:text-[#38BDF8] hover:underline"
                >
                  Manage Shared
                </button>
              </div>

              {/* Filter Strip: All / Shared / Personal */}
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--bg-elevated)]/70 border border-[var(--border-subtle)] text-[11px]">
                <button
                  type="button"
                  onClick={() => setAccountScopeFilter('all')}
                  className={cn(
                    'py-1 rounded-lg font-semibold transition-colors tabular-nums',
                    accountScopeFilter === 'all'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  )}
                >
                  All ({topAccounts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAccountScopeFilter('shared')}
                  className={cn(
                    'py-1 rounded-lg font-semibold transition-colors tabular-nums',
                    accountScopeFilter === 'shared'
                      ? 'bg-[var(--bg-surface)] text-[#007AFF] dark:text-[#38BDF8] shadow-2xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  )}
                >
                  Shared ({sharedAccountsCount})
                </button>
                <button
                  type="button"
                  onClick={() => setAccountScopeFilter('personal')}
                  className={cn(
                    'py-1 rounded-lg font-semibold transition-colors tabular-nums',
                    accountScopeFilter === 'personal'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  )}
                >
                  Personal ({personalAccountsCount})
                </button>
              </div>

              <div className="space-y-3">
                {filteredTopAccounts.map((acc) => (
                  <AccountCard
                    key={acc.id}
                    account={acc}
                    pockets={pocketsByParent.get(acc.id) || []}
                    valuation={portfolio.accountsById.get(acc.id)}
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

          {/* CENTER COLUMN: Sticky Quick Entry & Chronological Ledger */}
          <div className="lg:col-span-7 xl:col-span-5 space-y-4">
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

          {/* RIGHT COLUMN: Budgets, Donut Chart, OLA Loans, Recurring Bills (2-col grid at 1024px, stacked sidebar at 1280px+) */}
          <div className="lg:col-span-12 xl:col-span-3 space-y-4">
            <BudgetPanel
              budgets={budgets}
              recurringBills={recurringBills}
              transactions={transactions}
              accounts={accounts}
              loans={olaLoans}
              displayCurrency={displayCurrency}
              usdToPhp={fxSnapshot.usdToPhp}
              categorySpending={portfolio.categorySpending}
              totalMonthSpent={portfolio.totalMonthSpent}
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
              <div className="apple-glass-card p-4 text-[var(--text-primary)]">
                <div className="font-caption-2 uppercase font-semibold text-[var(--text-muted)] tracking-wider">
                  Total Net Worth
                </div>
                {isHydrating ? (
                  <div className="mt-1.5 h-8 w-44 rounded-lg bg-[var(--bg-elevated)] animate-pulse" />
                ) : (
                  <div className="mt-1 font-title-1 tabular-nums">
                    {formatCurrency(totalNetWorth, displayCurrency)}
                  </div>
                )}
                {portfolio.totalOlaDebt > 0 && (
                  <div className="mt-2 flex items-center justify-between text-[11px] tabular-nums rounded-lg bg-[var(--bg-elevated)]/60 border border-[var(--border-subtle)] px-2.5 py-1">
                    <span className="text-rose-400 font-medium">
                      OLA Debt: -{formatCurrency(portfolio.totalOlaDebt, displayCurrency)}
                    </span>
                    <span className="text-[var(--text-primary)] font-semibold">
                      After OLA: {formatCurrency(portfolio.netWorthAfterDebt, displayCurrency)}
                    </span>
                  </div>
                )}
                <div className="mt-2.5 pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs tabular-nums">
                  <span className="font-medium text-emerald-500 dark:text-emerald-400">
                    +{formatCurrency(monthlyMetrics.income, displayCurrency)} in
                  </span>
                  <span className="font-medium text-rose-500 dark:text-rose-400">
                    -{formatCurrency(monthlyMetrics.expense, displayCurrency)} out
                  </span>
                </div>
              </div>

              {/* Horizontal Bank & Asset Cards Carousel */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between px-1 gap-2">
                  <span className="text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-wider whitespace-nowrap">
                    Accounts &amp; Pockets ({filteredTopAccounts.length})
                  </span>
                  <div className="flex items-center gap-1 text-[10px] overflow-x-auto no-scrollbar">
                    {(['all', 'shared', 'personal'] as const).map((scope) => (
                      <button
                        key={scope}
                        type="button"
                        onClick={() => setAccountScopeFilter(scope)}
                        className={cn(
                          'px-2.5 py-1 rounded-full font-semibold capitalize whitespace-nowrap shrink-0 touch-manipulation transition-colors tabular-nums',
                          accountScopeFilter === scope
                            ? 'bg-[#007AFF] text-white'
                            : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                        )}
                      >
                        {scope === 'shared'
                          ? `Shared (${sharedAccountsCount})`
                          : scope === 'personal'
                          ? `Personal (${personalAccountsCount})`
                          : 'All'}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="apple-carousel flex gap-3 overflow-x-auto no-scrollbar pb-2 -mx-4 px-4">
                  {isHydrating ? (
                    <>
                      <div className="min-w-[244px] min-[375px]:min-w-[268px] sm:min-w-[290px] h-44 rounded-[20px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] animate-pulse" />
                      <div className="min-w-[244px] min-[375px]:min-w-[268px] sm:min-w-[290px] h-44 rounded-[20px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] opacity-60 animate-pulse" />
                    </>
                  ) : (
                    filteredTopAccounts.map((acc) => (
                      <AccountCard
                        key={acc.id}
                        account={acc}
                        pockets={pocketsByParent.get(acc.id) || []}
                        valuation={portfolio.accountsById.get(acc.id)}
                        cryptoHoldings={cryptoHoldings}
                        stockHoldings={stockHoldings}
                        displayCurrency={displayCurrency}
                        usdToPhp={fxSnapshot.usdToPhp}
                        compact
                        isSelected={selectedAccountId === acc.id}
                        onSelectAccount={setSelectedAccountId}
                      />
                    ))
                  )}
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
              {isHydrating ? (
                <div className="apple-glass-card p-6 space-y-3">
                  <div className="h-4 w-32 rounded-full bg-[var(--bg-elevated)] animate-pulse" />
                  <div className="h-14 w-full rounded-xl bg-[var(--bg-elevated)] animate-pulse" />
                  <div className="h-14 w-full rounded-xl bg-[var(--bg-elevated)] animate-pulse" />
                </div>
              ) : (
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
              )}

              {/* Kinsenas (15th / Month-End) Payday Cashflow */}
              <KinsenasPlannerCard
                accounts={accounts}
                recurringBills={recurringBills}
                loans={olaLoans}
                displayCurrency={displayCurrency}
                usdToPhp={fxSnapshot.usdToPhp}
              />

              {/* OLA & Installment Loans */}
              <OlaLoansCard
                loans={olaLoans}
                accounts={accounts}
                displayCurrency={displayCurrency}
                usdToPhp={fxSnapshot.usdToPhp}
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
              loans={olaLoans}
              displayCurrency={displayCurrency}
              usdToPhp={fxSnapshot.usdToPhp}
              categorySpending={portfolio.categorySpending}
              totalMonthSpent={portfolio.totalMonthSpent}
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

      {/* Cupertino Floating Action Button "+" for tactile manual entry on mobile (48px+ touch area) */}
      <button
        type="button"
        aria-label="Add transaction"
        onClick={() => {
          setManualInitialText('');
          setIsManualModalOpen(true);
        }}
        className="lg:hidden fixed right-[max(1rem,env(safe-area-inset-right,0px))] bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] z-40 size-14 rounded-full bg-gradient-to-tr from-[#007AFF] to-[#5856D6] dark:from-[#0A84FF] dark:to-[#5E5CE6] text-white shadow-xl flex items-center justify-center transition-transform duration-160 active:scale-[0.96]"
      >
        <Plus className="size-6.5" />
      </button>

      {/* Cupertino Frosted Bottom Tab Bar */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 apple-glass-nav h-[calc(54px+env(safe-area-inset-bottom,0px))] pb-[env(safe-area-inset-bottom,0px)] pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))]">
        <div className="h-[54px] flex items-center justify-around">
          <button
            type="button"
            onClick={() => setActiveMobileTab('dashboard')}
            className={cn(
              'touch-target flex flex-col items-center gap-0.5 font-caption-2 transition-transform duration-160 active:scale-[0.96]',
              activeMobileTab === 'dashboard'
                ? 'text-[#007AFF] dark:text-[#0A84FF] font-semibold'
                : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
            )}
          >
            <Wallet className="size-5" />
            <span>Dashboard</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveMobileTab('ledger')}
            className={cn(
              'touch-target flex flex-col items-center gap-0.5 font-caption-2 transition-transform duration-160 active:scale-[0.96]',
              activeMobileTab === 'ledger'
                ? 'text-[#007AFF] dark:text-[#0A84FF] font-semibold'
                : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
            )}
          >
            <BookOpen className="size-5" />
            <span>Ledger</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveMobileTab('budgets')}
            className={cn(
              'touch-target flex flex-col items-center gap-0.5 font-caption-2 transition-transform duration-160 active:scale-[0.96]',
              activeMobileTab === 'budgets'
                ? 'text-[#007AFF] dark:text-[#0A84FF] font-semibold'
                : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
            )}
          >
            <PieChart className="size-5" />
            <span>Budgets</span>
          </button>

          <button
            type="button"
            onClick={() => setIsSettingsOpen(true)}
            className={cn(
              'touch-target flex flex-col items-center gap-0.5 font-caption-2 transition-transform duration-160 active:scale-[0.96]',
              isSettingsOpen
                ? 'text-[#007AFF] dark:text-[#0A84FF] font-semibold'
                : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
            )}
          >
            <SettingsIcon className="size-5" />
            <span>Settings</span>
          </button>
        </div>
      </nav>

      {/* Lazy-Loaded Modals */}
      <Suspense fallback={null}>
        {isManualModalOpen && (
          <ManualEntryModal
            isOpen={isManualModalOpen}
            onClose={() => setIsManualModalOpen(false)}
            accounts={accounts}
            initialNote={manualInitialText}
          />
        )}

        {isSettingsOpen && (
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
        )}

        {isPartnerModalOpen && (
          <PartnerAuthModal
            isOpen={isPartnerModalOpen}
            onClose={() => setIsPartnerModalOpen(false)}
            onOpenSettings={() => setIsSettingsOpen(true)}
            accounts={accounts}
            displayCurrency={displayCurrency}
            usdToPhp={fxSnapshot.usdToPhp}
            supabaseUrl={supabaseUrl}
            supabaseAnonKey={supabaseAnonKey}
          />
        )}
      </Suspense>
    </div>
  );
}

export default App;
