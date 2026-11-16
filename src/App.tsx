import React, { Suspense, lazy, useState, useEffect, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { toast } from 'sonner';
import {
  Home,
  TrendingUp,
  Wallet,
  PieChart,
  Target,
  ArrowRightLeft,
  Repeat,
  Settings as SettingsIcon,
  Plus,
  Moon,
  Sun,
  Eye,
  EyeOff,
  ChevronRight,
  Sparkles,
  ArrowUpRight,
  ArrowDownLeft,
  Users,
  X,
} from 'lucide-react';
import {
  Tabs,
  TabsList,
  TabsPanel,
  TabsTab,
  TabsTabIcon,
} from '@ui-sdk/react/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import { db, type Account, type CurrencyCode } from './db';
import { ensureSeedData } from './db/seed';
import { createPocket } from './domain/accounts';
import { evaluatePortfolio } from './domain/portfolio';
import {
  fetchUsdPhpRate,
  convertCurrency,
  getCachedFxRateSync,
  type FxRateSnapshot,
} from './services/fx';
import { refreshCryptoPortfolioPrices } from './services/crypto';
import {
  initSupabaseAuthAndInviteSync,
  isPartnerOwnedId,
  scheduleBackgroundAutoSync,
} from './services/sync';
import { AccountCard } from './components/AccountCard';
import { QuickEntryBar } from './components/QuickEntryBar';
import { LedgerFeed } from './components/LedgerFeed';
import { BudgetPanel } from './components/BudgetPanel';
import { OlaLoansCard } from './components/OlaLoansCard';
import { KinsenasPlannerCard } from './components/KinsenasPlannerCard';
import { SegmentedControl } from './components/SegmentedControl';
import { MobileFloatingDock } from './components/MobileFloatingDock';
import { type EntryModalLaunchMode } from './components/ManualEntryModal';
import { type ParsedQuickEntry } from './services/parser';
import { Button } from './components/ui/button';
import { Badge } from './components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from './components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './components/ui/dialog';
import { Input } from './components/ui/input';
import { Separator } from './components/ui/separator';
import { Toaster } from './components/ui/sonner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './components/ui/table';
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

export type DesktopNavView =
  | 'home'
  | 'networth'
  | 'accounts'
  | 'budget'
  | 'goals'
  | 'transactions'
  | 'recurring';

const DESKTOP_NAV_ITEMS: {
  id: DesktopNavView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'networth', label: 'Net Worth', icon: TrendingUp },
  { id: 'accounts', label: 'Accounts', icon: Wallet },
  { id: 'budget', label: 'Budget', icon: PieChart },
  { id: 'goals', label: 'Goals', icon: Target },
  { id: 'transactions', label: 'Transactions', icon: ArrowRightLeft },
  { id: 'recurring', label: 'Recurring & Loans', icon: Repeat },
];

export function App() {
  const [activeDesktopView, setActiveDesktopView] =
    useState<DesktopNavView>('home');
  const [isInitializingDb, setIsInitializingDb] = useState(true);
  const [displayCurrency, setDisplayCurrency] = useState<CurrencyCode>('PHP');
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [isHideBalances, setIsHideBalances] = useState(false);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [manualInitialText, setManualInitialText] = useState('');
  const [entryLaunchMode, setEntryLaunchMode] =
    useState<EntryModalLaunchMode>('quick');
  const [entryPrefill, setEntryPrefill] =
    useState<Partial<ParsedQuickEntry> | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isPartnerModalOpen, setIsPartnerModalOpen] = useState(false);
  const [accountScopeFilter, setAccountScopeFilter] = useState<
    'all' | 'shared' | 'personal'
  >('all');
  const [goalFilter, setGoalFilter] = useState<'all' | 'active' | 'reached'>(
    'all'
  );
  const [netWorthRange, setNetWorthRange] = useState<
    '1M' | '3M' | 'YTD' | '1Y' | '5Y'
  >('1Y');
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(
    null
  );
  const [isScrolled, setIsScrolled] = useState(false);

  // Create Goal / Pocket Dialog state
  const [isGoalDialogOpen, setIsGoalDialogOpen] = useState(false);
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('50000');
  const [goalInitial, setGoalInitial] = useState('0');
  const [goalParentId, setGoalParentId] = useState('gotyme');

  const openTransactionModal = (
    mode: EntryModalLaunchMode,
    initialText = '',
    prefill: Partial<ParsedQuickEntry> | null = null
  ) => {
    setEntryLaunchMode(mode);
    setManualInitialText(initialText);
    setEntryPrefill(prefill);
    setIsManualModalOpen(true);
  };

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const [fxSnapshot, setFxSnapshot] = useState<FxRateSnapshot>(
    getCachedFxRateSync()
  );

  const [aiParsingEnabled, setAiParsingEnabled] = useState(false);
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [supabaseUrl, setSupabaseUrl] = useState('');
  const [supabaseAnonKey, setSupabaseAnonKey] = useState('');

  useEffect(() => {
    let cancelled = false;
    let disposeAuthSync: (() => void) | undefined;
    ensureSeedData().finally(() => {
      if (cancelled) return;
      setIsInitializingDb(false);
      initSupabaseAuthAndInviteSync({
        onPartnerInviteParam: () => {
          setIsPartnerModalOpen(true);
        },
        onSignedIn: (email) => {
          db.settings.put({ key: 'user_email', value: email });
        },
      }).then((cleanup) => {
        if (cancelled) {
          cleanup();
        } else {
          disposeAuthSync = cleanup;
        }
      });
      scheduleBackgroundAutoSync();
    });
    fetchUsdPhpRate().then(setFxSnapshot);
    refreshCryptoPortfolioPrices(false);

    db.settings.get('display_currency').then((s) => {
      if (s?.value) setDisplayCurrency(s.value);
    });
    db.settings.get('theme').then((s) => {
      if (s?.value) {
        setIsDarkMode(s.value === 'dark');
      } else {
        setIsDarkMode(false);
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

    return () => {
      cancelled = true;
      disposeAuthSync?.();
    };
  }, []);

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    const themeColor = isDarkMode ? '#0D1117' : '#F6F8FA';
    document
      .querySelectorAll('meta[name="theme-color"]')
      .forEach((meta) => meta.setAttribute('content', themeColor));
  }, [isDarkMode]);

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
  const userEmailSetting = useLiveQuery(() => db.settings.get('user_email'))
    ?.value as string | undefined;
  const partnerNameSetting = useLiveQuery(() => db.settings.get('partner_name'))
    ?.value as string | undefined;

  const userName = useMemo(() => {
    if (userEmailSetting) {
      const prefix = userEmailSetting.split('@')[0];
      return prefix.charAt(0).toUpperCase() + prefix.slice(1);
    }
    return 'Captain';
  }, [userEmailSetting]);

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
        const baseA = a.id.includes('::') ? a.id.split('::').pop()! : a.id;
        const baseB = b.id.includes('::') ? b.id.split('::').pop()! : b.id;
        const idxA = presetOrder.indexOf(baseA);
        const idxB = presetOrder.indexOf(baseB);
        const orderA = idxA === -1 ? 99 : idxA;
        const orderB = idxB === -1 ? 99 : idxB;
        if (orderA !== orderB) return orderA - orderB;
        const partnerA = isPartnerOwnedId(a.id) ? 1 : 0;
        const partnerB = isPartnerOwnedId(b.id) ? 1 : 0;
        return partnerA - partnerB;
      });
  }, [accounts]);

  const pocketParents = useMemo(
    () =>
      topAccounts.filter(
        (a) => (a.type === 'bank' || a.type === 'wallet') && !isPartnerOwnedId(a.id)
      ),
    [topAccounts]
  );

  const pockets = useMemo(() => accounts.filter((a) => a.isPocket), [accounts]);

  const filteredGoals = useMemo(() => {
    if (goalFilter === 'all') return pockets;
    return pockets.filter((pkt) => {
      const target = pkt.targetAmount || 100000;
      const reached = pkt.balance >= target;
      return goalFilter === 'reached' ? reached : !reached;
    });
  }, [pockets, goalFilter]);

  const sharedAccountsCount = useMemo(
    () => topAccounts.filter((a) => a.isShared || isPartnerOwnedId(a.id)).length,
    [topAccounts]
  );
  const personalAccountsCount = topAccounts.length - sharedAccountsCount;

  const filteredTopAccounts = useMemo(() => {
    if (accountScopeFilter === 'shared') {
      return topAccounts.filter((a) => a.isShared || isPartnerOwnedId(a.id));
    }
    if (accountScopeFilter === 'personal') {
      return topAccounts.filter((a) => !a.isShared && !isPartnerOwnedId(a.id));
    }
    return topAccounts;
  }, [topAccounts, accountScopeFilter]);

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

  const scopedAssetsTotal = useMemo(() => {
    return filteredTopAccounts.reduce((sum, acc) => {
      const val = portfolio.accountsById.get(acc.id);
      const disp =
        val?.displayedTotal ??
        convertCurrency(
          acc.balance,
          acc.currency,
          displayCurrency,
          fxSnapshot.usdToPhp
        );
      return sum + disp;
    }, 0);
  }, [filteredTopAccounts, portfolio.accountsById, displayCurrency, fxSnapshot.usdToPhp]);

  const scopedNetWorth =
    accountScopeFilter === 'all'
      ? totalNetWorth
      : accountScopeFilter === 'personal'
      ? scopedAssetsTotal - portfolio.totalOlaDebt
      : scopedAssetsTotal;

  const selectedAccountObj = useMemo(
    () => accounts.find((a) => a.id === selectedAccountId) ?? null,
    [accounts, selectedAccountId]
  );

  const handleToggleAccountSelection = (accountId: string) => {
    setSelectedAccountId((prev) => (prev === accountId ? null : accountId));
  };

  const handleCurrencyChange = async (c: CurrencyCode) => {
    setDisplayCurrency(c);
    await db.settings.put({ key: 'display_currency', value: c });
  };

  const handleToggleTheme = async () => {
    const nextTheme = !isDarkMode;
    setIsDarkMode(nextTheme);
    await db.settings.put({
      key: 'theme',
      value: nextTheme ? 'dark' : 'light',
    });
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

  const handleOpenGoalDialog = () => {
    setGoalName('');
    setGoalTarget('50000');
    setGoalInitial('0');
    setGoalParentId(pocketParents[0]?.id || 'gotyme');
    setIsGoalDialogOpen(true);
  };

  const handleCreateGoalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parent =
      pocketParents.find((a) => a.id === goalParentId) || pocketParents[0];
    if (!parent || !goalName.trim()) return;

    try {
      const created = await createPocket(parent, {
        name: goalName.trim(),
        initialBalance: Math.max(0, parseFloat(goalInitial) || 0),
        targetAmount: Math.max(100, parseFloat(goalTarget) || 50000),
      });
      setIsGoalDialogOpen(false);
      toast.success(`Created savings goal "${created.name}" under ${parent.name}`);
    } catch (err: any) {
      toast.error(err?.message || 'Could not create savings goal');
    }
  };

  const todayFormatted = useMemo(() => {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    }).format(new Date());
  }, []);

  const timeGreeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  }, []);

  const maskedValue = (val: string) => (isHideBalances ? '••••••' : val);

  return (
    <Tabs
      value={activeDesktopView}
      onValueChange={(val) => {
        if (val) setActiveDesktopView(val as DesktopNavView);
      }}
      orientation="vertical"
      className="cash-sidebar-tabs min-h-dvh flex flex-row bg-[var(--bg-base)] text-[var(--text-primary)] transition-colors duration-200"
    >
      {/* =========================================================================
          CASH CAPTAIN DESKTOP LEFT SIDEBAR (lg: 1024px+)
         ========================================================================= */}
      <aside className="hidden lg:flex w-64 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shrink-0 h-screen sticky top-0 justify-between select-none">
        <div className="space-y-5">
          <div className="flex items-center gap-3 px-2 pt-1">
            <div className="size-10 rounded-2xl bg-gradient-to-tr from-[#007AFF] to-[#5856D6] dark:from-[#0A84FF] dark:to-[#5E5CE6] flex items-center justify-center p-0.5 shadow-xs">
              <div className="size-full bg-black rounded-[14px] flex items-center justify-center text-white font-black text-xs tracking-tighter">
                sd
              </div>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-headline tracking-tight text-[var(--text-primary)]">
                  stakd
                </span>
              </div>
              <span className="text-[11px] text-[var(--text-muted)] font-mono">
                local-first wealth
              </span>
            </div>
          </div>

          <Button
            type="button"
            onClick={() => openTransactionModal('quick')}
            size="lg"
            className="w-full rounded-full font-semibold gap-2 shadow-xs"
          >
            <Plus className="size-4 stroke-[2.5]" />
            <span>New Transaction</span>
          </Button>

          <TabsList
            aria-label="Workspace navigation"
            className="flex flex-col border-0 gap-1"
          >
            {DESKTOP_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <TabsTab key={item.id} value={item.id}>
                  <TabsTabIcon>
                    <Icon className="size-4 shrink-0" />
                  </TabsTabIcon>
                  <span>{item.label}</span>
                </TabsTab>
              );
            })}
          </TabsList>
        </div>

        <div className="space-y-3 pt-4 border-t border-[var(--border-subtle)]">
          <div className="px-1">
            <SegmentedControl
              value={displayCurrency}
              onChange={handleCurrencyChange}
              ariaLabel="Desktop base display currency"
              itemClassName="tabular-nums text-xs font-semibold py-1!"
              options={[
                { value: 'PHP', label: '₱ PHP' },
                { value: 'USD', label: '$ USD' },
                { value: 'USDT', label: '₮ USDT' },
              ]}
            />
          </div>

          <div className="flex items-center justify-between px-1 gap-2">
            <Button
              type="button"
              variant="ghost"
              aria-label="Open partner sharing and login"
              onClick={() => setIsPartnerModalOpen(true)}
              className="flex-1 justify-start gap-2 min-w-0 px-2 h-auto py-1.5"
            >
              <div className="size-8 rounded-full bg-[var(--brand-primary)] text-white flex items-center justify-center font-bold text-xs shrink-0">
                {userName.charAt(0)}
              </div>
              <div className="min-w-0 text-left">
                <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                  {userName}
                </div>
                <div className="text-[11px] text-[var(--text-muted)] truncate">
                  {partnerNameSetting ||
                    (sharedAccountsCount > 0
                      ? `${sharedAccountsCount} shared`
                      : 'Personal')}
                </div>
              </div>
            </Button>

            <div className="flex items-center gap-1 shrink-0">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Toggle theme appearance"
                onClick={handleToggleTheme}
              >
                {isDarkMode ? (
                  <Sun className="size-4 text-amber-400" />
                ) : (
                  <Moon className="size-4 text-[var(--brand-primary)]" />
                )}
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Open settings"
                onClick={() => setIsSettingsOpen(true)}
              >
                <SettingsIcon className="size-4" />
              </Button>
            </div>
          </div>
        </div>
      </aside>

      {/* =========================================================================
          MAIN WORKSPACE SHELL
         ========================================================================= */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Header (< lg) */}
        <header
          data-scrolled={isScrolled}
          className="lg:hidden sticky top-0 z-40 apple-glass-nav py-2 pt-[calc(0.5rem+env(safe-area-inset-top,0px))] px-4 flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2 min-w-0">
            <div className="size-8 rounded-xl bg-gradient-to-tr from-[#007AFF] to-[#5856D6] dark:from-[#0A84FF] dark:to-[#5E5CE6] flex items-center justify-center p-0.5 shadow-xs shrink-0">
              <div className="size-full bg-black rounded-[9px] flex items-center justify-center text-white font-black text-[11px] tracking-tighter">
                sd
              </div>
            </div>
            <span className="font-headline tracking-tight text-[var(--text-primary)] truncate">
              stakd
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <SegmentedControl
              value={displayCurrency}
              onChange={handleCurrencyChange}
              ariaLabel="Base display currency"
              itemClassName="tabular-nums px-2! py-1! text-xs font-semibold"
              options={[
                { value: 'PHP', label: '₱' },
                { value: 'USD', label: '$' },
                { value: 'USDT', label: '₮' },
              ]}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Open partner sharing and login"
              onClick={() => setIsPartnerModalOpen(true)}
            >
              <Users className="size-4 text-[var(--brand-primary)]" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Toggle theme appearance"
              onClick={handleToggleTheme}
            >
              {isDarkMode ? (
                <Sun className="size-4 text-amber-400" />
              ) : (
                <Moon className="size-4 text-[var(--brand-primary)]" />
              )}
            </Button>
          </div>
        </header>

        {/* Mobile Quick View Strip (< lg) so all Cash Captain sections remain reachable */}
        <div className="lg:hidden border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1.5">
            {DESKTOP_NAV_ITEMS.map((item) => {
              const isActive = activeDesktopView === item.id;
              return (
                <Button
                  key={item.id}
                  type="button"
                  size="xs"
                  variant={isActive ? 'default' : 'secondary'}
                  onClick={() => setActiveDesktopView(item.id)}
                  className="rounded-full shrink-0"
                >
                  {item.label}
                </Button>
              );
            })}
          </div>
        </div>

        {/* Demo Data Banner */}
        {isDemoData && (
          <div className="bg-[var(--brand-primary)] text-white text-xs px-4 sm:px-6 py-2 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0 truncate">
              <Sparkles className="size-3.5 shrink-0 text-amber-300" />
              <span className="truncate">
                Exploring sample Philippine bank accounts &amp; cashflow data.
              </span>
            </div>
            <Button
              type="button"
              variant="link"
              size="xs"
              onClick={() => setIsSettingsOpen(true)}
              className="text-white underline font-bold shrink-0 px-1"
            >
              Reset to ₱0.00
            </Button>
          </div>
        )}

        <main className="flex-1 w-full max-w-6xl mx-auto p-4 sm:p-6 lg:p-8 xl:p-10 pb-[calc(5.75rem+env(safe-area-inset-bottom,0px))] lg:pb-12">
          {/* =================================================================
              PANEL: HOME
             ================================================================= */}
          <TabsPanel value="home" className="space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                  {timeGreeting}, {userName}
                </h1>
                <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
                  {todayFormatted}
                </p>
              </div>

              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={isHideBalances ? 'Show balances' : 'Hide balances'}
                onClick={() => setIsHideBalances((h) => !h)}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                {isHideBalances ? (
                  <EyeOff className="size-4.5" />
                ) : (
                  <Eye className="size-4.5" />
                )}
              </Button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <Card className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xs ring-0">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">
                      Net Worth · 1Y
                    </span>
                    <Button
                      type="button"
                      variant="link"
                      size="xs"
                      onClick={() => setActiveDesktopView('networth')}
                      className="text-xs font-semibold text-[var(--brand-primary)] px-0 gap-1"
                    >
                      <span>View net worth</span>
                      <ChevronRight className="size-3" />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2">
                  {isHydrating ? (
                    <div className="h-9 w-44 rounded-lg bg-[var(--bg-elevated)] animate-pulse" />
                  ) : (
                    <div className="text-3xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                      {maskedValue(
                        formatCurrency(totalNetWorth, displayCurrency)
                      )}
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-semibold tabular-nums">
                    <span>
                      +{formatCurrency(monthlyMetrics.income, displayCurrency)}
                    </span>
                    <span className="text-[var(--text-muted)] font-normal">
                      income this month
                    </span>
                  </div>

                  <div className="pt-2 h-16 w-full flex items-end">
                    <svg
                      className="w-full h-full text-emerald-500/20 dark:text-emerald-400/20 overflow-visible"
                      viewBox="0 0 300 60"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient id="nwGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop
                            offset="0%"
                            stopColor="currentColor"
                            stopOpacity="0.35"
                          />
                          <stop
                            offset="100%"
                            stopColor="currentColor"
                            stopOpacity="0.0"
                          />
                        </linearGradient>
                      </defs>
                      <path
                        d="M 0 50 Q 50 48, 100 45 T 200 40 T 260 30 L 290 10 L 300 8"
                        fill="none"
                        stroke="#10B981"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                      <path
                        d="M 0 50 Q 50 48, 100 45 T 200 40 T 260 30 L 290 10 L 300 8 L 300 60 L 0 60 Z"
                        fill="url(#nwGrad)"
                      />
                    </svg>
                  </div>
                </CardContent>
              </Card>

              <Card className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xs ring-0">
                <CardHeader className="pb-2">
                  <CardTitle className="text-[11px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">
                    This Month
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                      <ArrowDownLeft className="size-4 text-emerald-500" />
                      <span>Income</span>
                    </div>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {maskedValue(
                        `+${formatCurrency(monthlyMetrics.income, displayCurrency)}`
                      )}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                      <ArrowUpRight className="size-4 text-rose-500" />
                      <span>Expenses</span>
                    </div>
                    <span className="font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                      {maskedValue(
                        `-${formatCurrency(monthlyMetrics.expense, displayCurrency)}`
                      )}
                    </span>
                  </div>

                  <Separator className="bg-[var(--border-subtle)]" />

                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                      <ArrowRightLeft className="size-4 text-[var(--brand-primary)]" />
                      <span>Net cash flow</span>
                    </div>
                    <span
                      className={cn(
                        'font-semibold tabular-nums',
                        monthlyMetrics.income >= monthlyMetrics.expense
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      )}
                    >
                      {maskedValue(
                        formatCurrency(
                          monthlyMetrics.income - monthlyMetrics.expense,
                          displayCurrency
                        )
                      )}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                      <PieChart className="size-4 text-[var(--text-muted)]" />
                      <span>Savings rate</span>
                    </div>
                    <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                      {monthlyMetrics.income > 0
                        ? `${Math.max(
                            0,
                            Math.round(
                              ((monthlyMetrics.income -
                                monthlyMetrics.expense) /
                                monthlyMetrics.income) *
                                100
                            )
                          )}%`
                        : '—'}
                    </span>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Mobile-only horizontal Account Cards carousel inside Home */}
            <div className="lg:hidden space-y-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs uppercase tracking-wider font-bold text-[var(--text-muted)]">
                  Accounts ({topAccounts.length})
                </h2>
                <Button
                  type="button"
                  variant="link"
                  size="xs"
                  onClick={() => setActiveDesktopView('accounts')}
                  className="text-xs font-semibold text-[var(--brand-primary)] px-0"
                >
                  All accounts
                </Button>
              </div>
              <div className="apple-carousel flex gap-3 overflow-x-auto no-scrollbar pb-2 -mx-4 px-4">
                {topAccounts.map((acc) => (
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
                    onSelectAccount={handleToggleAccountSelection}
                  />
                ))}
              </div>
            </div>

            <Card className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xs ring-0">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-xs uppercase tracking-wider font-bold text-[var(--text-muted)]">
                    Recent Transactions
                  </CardTitle>
                  <Button
                    type="button"
                    variant="link"
                    size="xs"
                    onClick={() => setActiveDesktopView('transactions')}
                    className="text-xs font-semibold text-[var(--brand-primary)] px-0 gap-1"
                  >
                    <span>View all</span>
                    <ChevronRight className="size-3" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <QuickEntryBar
                  accounts={accounts}
                  aiParsingEnabled={aiParsingEnabled}
                  geminiApiKey={geminiApiKey}
                  usdToPhpRate={fxSnapshot.usdToPhp}
                  onOpenManualModal={(initialText) =>
                    openTransactionModal(
                      initialText?.trim() ? 'quick' : 'expense',
                      initialText || ''
                    )
                  }
                />

                <LedgerFeed
                  transactions={transactions.slice(0, 8)}
                  accounts={accounts}
                  displayCurrency={displayCurrency}
                  usdToPhp={fxSnapshot.usdToPhp}
                  selectedAccountId={selectedAccountId}
                  onSelectAccount={setSelectedAccountId}
                  onOpenManualModal={() => openTransactionModal('quick')}
                />
              </CardContent>
            </Card>
          </TabsPanel>

          {/* =================================================================
              PANEL: NET WORTH
             ================================================================= */}
          <TabsPanel value="networth" className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                Net Worth
              </h1>

              <SegmentedControl
                value={accountScopeFilter}
                onChange={setAccountScopeFilter}
                ariaLabel="Net worth ownership scope"
                itemClassName="text-xs py-1! px-2.5! font-semibold"
                options={[
                  { value: 'all', label: 'Combined' },
                  { value: 'personal', label: 'Mine' },
                  { value: 'shared', label: 'Shared' },
                ]}
              />
            </div>

            <Card className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xs ring-0 py-8 px-6 text-center">
              <CardContent className="space-y-2 p-0">
                <div className="text-xs uppercase tracking-wider font-semibold text-[var(--text-muted)]">
                  Total Valuation
                </div>
                <div className="text-4xl sm:text-5xl font-extrabold tracking-tight text-[var(--text-primary)] tabular-nums">
                  {maskedValue(formatCurrency(scopedNetWorth, displayCurrency))}
                </div>
                <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  +{formatCurrency(monthlyMetrics.income, displayCurrency)} this
                  month
                </div>

                <div className="pt-4 flex justify-center">
                  <div className="inline-flex rounded-full bg-[var(--bg-elevated)] p-1 border border-[var(--border-subtle)] gap-1">
                    {(['1M', '3M', 'YTD', '1Y', '5Y'] as const).map((r) => (
                      <Button
                        key={r}
                        type="button"
                        size="xs"
                        variant={netWorthRange === r ? 'default' : 'ghost'}
                        onClick={() => setNetWorthRange(r)}
                        className="rounded-full px-3 text-xs font-semibold"
                      >
                        {r}
                      </Button>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xs ring-0">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs uppercase tracking-wider font-bold text-[var(--text-muted)]">
                  Breakdown
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow className="border-[var(--border-subtle)] hover:bg-transparent">
                      <TableHead className="px-6 text-xs text-[var(--text-muted)]">
                        Assets ({filteredTopAccounts.length})
                      </TableHead>
                      <TableHead className="px-6 text-right text-xs font-semibold text-[var(--text-primary)] tabular-nums">
                        {maskedValue(
                          formatCurrency(scopedAssetsTotal, displayCurrency)
                        )}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredTopAccounts.map((acc) => {
                      const valuation = portfolio.accountsById.get(acc.id);
                      const dispTotal =
                        valuation?.displayedTotal ??
                        convertCurrency(
                          acc.balance,
                          acc.currency,
                          displayCurrency,
                          fxSnapshot.usdToPhp
                        );
                      return (
                        <TableRow
                          key={acc.id}
                          className="border-[var(--border-subtle)]"
                        >
                          <TableCell className="px-6 py-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className="size-8 rounded-xl flex items-center justify-center text-white text-xs font-bold shrink-0"
                                style={{
                                  background:
                                    acc.accentColor ||
                                    (acc.isShared ? '#0284C7' : '#234E68'),
                                }}
                              >
                                {acc.name.slice(0, 2).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                                  {acc.name}
                                </div>
                                <div className="text-[11px] text-[var(--text-muted)]">
                                  {acc.currency} · {acc.type}
                                </div>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="px-6 py-3 text-right font-semibold tabular-nums text-[var(--text-primary)]">
                            {maskedValue(
                              formatCurrency(dispTotal, displayCurrency)
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}

                    <TableRow className="border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40">
                      <TableCell className="px-6 py-3 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                        Liabilities &amp; OLA Loans ({olaLoans.length})
                      </TableCell>
                      <TableCell className="px-6 py-3 text-right font-bold tabular-nums text-rose-600 dark:text-rose-400">
                        {maskedValue(
                          `-${formatCurrency(portfolio.totalOlaDebt, displayCurrency)}`
                        )}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsPanel>

          {/* =================================================================
              PANEL: ACCOUNTS
             ================================================================= */}
          <TabsPanel value="accounts" className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                  Accounts
                </h1>
                <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
                  See every account at a glance before drilling into
                  transactions.
                </p>
              </div>

              <Button
                type="button"
                onClick={handleOpenGoalDialog}
                className="rounded-full text-xs font-semibold gap-1.5"
              >
                <Plus className="size-3.5 stroke-[2.5]" />
                <span>Add Savings Pocket</span>
              </Button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <SegmentedControl
                value={accountScopeFilter}
                onChange={setAccountScopeFilter}
                ariaLabel="Account list scope"
                itemClassName="text-xs py-1! px-3! font-semibold"
                options={[
                  { value: 'all', label: `All (${topAccounts.length})` },
                  {
                    value: 'shared',
                    label: `Shared (${sharedAccountsCount})`,
                  },
                  {
                    value: 'personal',
                    label: `Personal (${personalAccountsCount})`,
                  },
                ]}
              />

              {selectedAccountObj && (
                <div className="flex items-center gap-2 rounded-full bg-[var(--brand-tint)] border border-[var(--brand-primary)]/30 px-3 py-1.5 text-xs">
                  <span className="font-semibold text-[var(--brand-primary)]">
                    Selected: {selectedAccountObj.name}
                  </span>
                  <Button
                    type="button"
                    variant="link"
                    size="xs"
                    onClick={() => setActiveDesktopView('transactions')}
                    className="text-xs font-semibold px-1"
                  >
                    View transactions
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label="Clear account selection"
                    onClick={() => setSelectedAccountId(null)}
                    className="rounded-full"
                  >
                    <X className="size-3" />
                  </Button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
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
                  onSelectAccount={handleToggleAccountSelection}
                />
              ))}
            </div>
          </TabsPanel>

          {/* =================================================================
              PANEL: BUDGET
             ================================================================= */}
          <TabsPanel value="budget" className="space-y-6">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                Budget
              </h1>
              <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
                Plan category ceilings and monitor cutoff cashflow.
              </p>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <div className="xl:col-span-8">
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
                  mode="budgets"
                />
              </div>

              <div className="xl:col-span-4">
                <KinsenasPlannerCard
                  accounts={accounts}
                  recurringBills={recurringBills}
                  loans={olaLoans}
                  displayCurrency={displayCurrency}
                  usdToPhp={fxSnapshot.usdToPhp}
                />
              </div>
            </div>
          </TabsPanel>

          {/* =================================================================
              PANEL: GOALS
             ================================================================= */}
          <TabsPanel value="goals" className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                  Goals &amp; Savings Pockets
                </h1>
                <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
                  Emergency funds, trips, and major milestones tracked locally.
                </p>
              </div>

              <Button
                type="button"
                onClick={handleOpenGoalDialog}
                className="rounded-full text-xs font-semibold gap-1.5"
              >
                <Plus className="size-3.5 stroke-[2.5]" />
                <span>Add Goal</span>
              </Button>
            </div>

            <SegmentedControl
              value={goalFilter}
              onChange={setGoalFilter}
              ariaLabel="Filter goals by status"
              itemClassName="text-xs py-1! px-3! font-semibold"
              options={[
                { value: 'all', label: `All (${pockets.length})` },
                { value: 'active', label: 'In Progress' },
                { value: 'reached', label: 'Completed' },
              ]}
            />

            {filteredGoals.length === 0 ? (
              <Card className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-16 px-6 text-center max-w-lg mx-auto shadow-2xs ring-0">
                <CardContent className="space-y-4 p-0">
                  <div className="text-5xl">⛵</div>
                  <h2 className="text-xl font-bold text-[var(--text-primary)]">
                    Every goal starts somewhere.
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] max-w-sm mx-auto">
                    An emergency fund, a trip, something you&apos;ve been
                    eyeing. Set a target and stakd will track it for you.
                  </p>
                  <Button
                    type="button"
                    onClick={handleOpenGoalDialog}
                    className="rounded-full px-5 font-semibold"
                  >
                    Create a goal
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredGoals.map((pkt) => {
                  const goal = pkt.targetAmount || 100000;
                  const pct = Math.min(
                    100,
                    Math.round((pkt.balance / goal) * 100)
                  );
                  const parentAcc = accounts.find(
                    (a) => a.id === pkt.parentAccountId
                  );
                  return (
                    <Card
                      key={pkt.id}
                      className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xs ring-0"
                    >
                      <CardContent className="p-5 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="secondary" className="text-xs">
                            {parentAcc?.name || 'Savings Pocket'}
                          </Badge>
                          <span className="text-xs font-bold text-[var(--text-primary)] tabular-nums">
                            {pct}%
                          </span>
                        </div>

                        <div>
                          <div className="text-base font-bold text-[var(--text-primary)]">
                            {pkt.name}
                          </div>
                          <div className="text-xs text-[var(--text-muted)] mt-0.5 tabular-nums">
                            Target: {formatCurrency(goal, pkt.currency)}
                          </div>
                        </div>

                        <div className="h-2 w-full rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                          <div
                            className="h-full bg-emerald-500 rounded-full transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>

                        <div className="flex items-center justify-between text-xs pt-1">
                          <span className="text-[var(--text-muted)]">Saved:</span>
                          <span className="font-bold text-[var(--text-primary)] tabular-nums">
                            {formatCurrency(pkt.balance, pkt.currency)}
                          </span>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </TabsPanel>

          {/* =================================================================
              PANEL: TRANSACTIONS
             ================================================================= */}
          <TabsPanel value="transactions" className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                  Transactions Ledger
                </h1>
                <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
                  Chronological history with search, category tags, and account
                  drills.
                </p>
              </div>

              <Button
                type="button"
                onClick={() => openTransactionModal('quick')}
                className="rounded-full text-xs font-semibold gap-1.5"
              >
                <Plus className="size-3.5 stroke-[2.5]" />
                <span>Add Entry</span>
              </Button>
            </div>

            <QuickEntryBar
              accounts={accounts}
              aiParsingEnabled={aiParsingEnabled}
              geminiApiKey={geminiApiKey}
              usdToPhpRate={fxSnapshot.usdToPhp}
              onOpenManualModal={(initialText) =>
                openTransactionModal(
                  initialText?.trim() ? 'quick' : 'expense',
                  initialText || ''
                )
              }
            />

            <LedgerFeed
              transactions={transactions}
              accounts={accounts}
              displayCurrency={displayCurrency}
              usdToPhp={fxSnapshot.usdToPhp}
              selectedAccountId={selectedAccountId}
              onSelectAccount={setSelectedAccountId}
              onOpenManualModal={() => openTransactionModal('quick')}
            />
          </TabsPanel>

          {/* =================================================================
              PANEL: RECURRING & LOANS
             ================================================================= */}
          <TabsPanel value="recurring" className="space-y-6">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                Recurring &amp; Loans
              </h1>
              <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
                Keep subscriptions, paydays, and OLA payoff schedules in one
                place.
              </p>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
              <div className="space-y-6">
                <KinsenasPlannerCard
                  accounts={accounts}
                  recurringBills={recurringBills}
                  loans={olaLoans}
                  displayCurrency={displayCurrency}
                  usdToPhp={fxSnapshot.usdToPhp}
                />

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
                  mode="bills"
                />
              </div>

              <div>
                <OlaLoansCard
                  loans={olaLoans}
                  accounts={accounts}
                  displayCurrency={displayCurrency}
                  usdToPhp={fxSnapshot.usdToPhp}
                />
              </div>
            </div>
          </TabsPanel>
        </main>
      </div>

      {/* =========================================================================
          MOBILE FLOATING DOCK (< lg)
         ========================================================================= */}
      <MobileFloatingDock
        activeTab={
          activeDesktopView === 'transactions'
            ? 'ledger'
            : activeDesktopView === 'budget'
            ? 'budgets'
            : 'dashboard'
        }
        isSettingsOpen={isSettingsOpen}
        onSelectTab={(tab) => {
          if (tab === 'dashboard') setActiveDesktopView('home');
          else if (tab === 'ledger') setActiveDesktopView('transactions');
          else if (tab === 'budgets') setActiveDesktopView('budget');
        }}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onLaunchEntry={(mode, prefill) =>
          openTransactionModal(mode, '', prefill)
        }
      />

      {/* Create Goal / Savings Pocket Dialog */}
      <Dialog open={isGoalDialogOpen} onOpenChange={setIsGoalDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl bg-card border-border">
          <DialogHeader>
            <DialogTitle>Create Savings Goal</DialogTitle>
            <DialogDescription>
              Create a dedicated savings pocket under one of your bank or
              wallet accounts.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateGoalSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="goal-name-input"
                className="text-xs font-semibold text-foreground"
              >
                Goal Name
              </label>
              <Input
                id="goal-name-input"
                value={goalName}
                onChange={(e) => setGoalName(e.target.value)}
                placeholder="e.g. Emergency Fund, Japan Trip"
                required
              />
            </div>

            <Field>
              <FieldLabel>Parent Account</FieldLabel>
              <Select
                value={goalParentId}
                onValueChange={(v) => {
                  if (v) setGoalParentId(v);
                }}
              >
                <SelectTrigger className="w-full rounded-xl bg-muted/50 border-border text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {pocketParents.map((acc) => (
                    <SelectItem key={acc.id} value={acc.id}>
                      {acc.name} ({acc.currency})
                      <SelectItemIndicator />
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="goal-initial-input"
                  className="text-xs font-semibold text-foreground"
                >
                  Starting Balance
                </label>
                <Input
                  id="goal-initial-input"
                  type="number"
                  min={0}
                  step="0.01"
                  value={goalInitial}
                  onChange={(e) => setGoalInitial(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="goal-target-input"
                  className="text-xs font-semibold text-foreground"
                >
                  Target Goal
                </label>
                <Input
                  id="goal-target-input"
                  type="number"
                  min={1}
                  step="0.01"
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(e.target.value)}
                  required
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsGoalDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={!goalName.trim()}>
                Save Goal
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Lazy-Loaded Modals */}
      <Suspense fallback={null}>
        {isManualModalOpen && (
          <ManualEntryModal
            isOpen={isManualModalOpen}
            onClose={() => setIsManualModalOpen(false)}
            accounts={accounts}
            initialNote={manualInitialText}
            initialMode={entryLaunchMode}
            initialPrefill={entryPrefill}
            aiParsingEnabled={aiParsingEnabled}
            geminiApiKey={geminiApiKey}
            usdToPhpRate={fxSnapshot.usdToPhp}
            onOpenSettings={() => setIsSettingsOpen(true)}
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

      <div data-agent-hidden>
        <Toaster position="bottom-right" />
      </div>
    </Tabs>
  );
}

export default App;
