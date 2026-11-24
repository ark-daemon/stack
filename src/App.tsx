import React, { Suspense, lazy, useState, useEffect, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { toast } from 'sonner';
import {
  LayoutGrid,
  ReceiptText,
  Landmark,
  PieChart,
  Target,
  TrendingUp,
  BarChart3,
  SlidersHorizontal,
  Repeat,
  Users,
  Settings as SettingsIcon,
  Plus,
  Eye,
  EyeOff,
  ChevronRight,
  Search,
  Shield,
  CreditCard as CreditCardIcon,
  Globe,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowRightLeft,
  Percent,
  X,
} from 'lucide-react';
import { differenceInCalendarDays, format, parseISO, subDays } from 'date-fns';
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
import { getBaseAccountId, isPartnerOwned } from './domain/ownership';
import { createPocket } from './domain/accounts';
import {
  MODULES,
  getActiveModuleViews,
  getActiveModules,
  getModule,
  getModuleViewLabel,
  nextDateForDay,
  type ModuleId,
  type ModuleItemCounts,
  type ModuleView,
} from './domain/modules';
import { loadHiddenModules, setModuleHidden } from './domain/moduleStore';
import { evaluatePortfolio } from './domain/portfolio';
import { useHousehold } from './hooks/useHousehold';
import {
  fetchUsdPhpRate,
  convertCurrency,
  getCachedFxRateSync,
  type FxRateSnapshot,
} from './services/fx';
import { refreshCryptoPortfolioPrices } from './services/crypto';
import { initSupabaseAuthAndInviteSync } from './services/auth';
import { scheduleBackgroundAutoSync } from './services/sync';
import { AccountCard } from './components/AccountCard';
import { QuickEntryBar } from './components/QuickEntryBar';
import { LedgerFeed } from './components/LedgerFeed';
import { BudgetPanel } from './components/BudgetPanel';
import { OlaLoansCard } from './components/OlaLoansCard';
import { KinsenasPlannerCard } from './components/KinsenasPlannerCard';
import { SegmentedControl } from './components/SegmentedControl';
import { MobileFloatingDock } from './components/MobileFloatingDock';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { TransactionsHeatmapPanel } from './components/TransactionsHeatmapPanel';
import { InsightsAnalyticsView } from './components/InsightsAnalyticsView';
import { InvestmentsHubView } from './components/InvestmentsHubView';
import { CategoriesRulesView } from './components/CategoriesRulesView';
import { GoalsView } from './components/GoalsView';
import { SettingsPanel } from './components/SettingsPanel';
import { TrackMoreDialog } from './components/TrackMoreDialog';
import { CreditCardsView } from './components/CreditCardsView';
import { InsuranceView } from './components/InsuranceView';
import { ForexView } from './components/ForexView';
import { type EntryModalLaunchMode } from './components/ManualEntryModal';
import { type ParsedQuickEntry } from './services/parser';
import { Button } from './components/ui/button';
import { Badge } from './components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './components/ui/dialog';
import { Input } from './components/ui/input';
import { Toaster } from './components/ui/sonner';
import { cn, formatCurrency, getCurrencyMeta } from './lib/utils';

const ManualEntryModal = lazy(() =>
  import('./components/ManualEntryModal').then((m) => ({
    default: m.ManualEntryModal,
  }))
);
const PartnerAuthModal = lazy(() =>
  import('./components/PartnerAuthModal').then((m) => ({
    default: m.PartnerAuthModal,
  }))
);

export type CoreNavView =
  | 'home'
  | 'transactions'
  | 'budget'
  | 'accounts'
  | 'bills'
  | 'insights'
  | 'categories';

export type DesktopNavView = CoreNavView | ModuleView | 'settings';

const CORE_NAV_ITEMS: {
  id: CoreNavView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'home', label: 'Home', icon: LayoutGrid },
  { id: 'transactions', label: 'Transactions', icon: ReceiptText },
  { id: 'budget', label: 'Budget', icon: PieChart },
  { id: 'accounts', label: 'Accounts', icon: Landmark },
  { id: 'bills', label: 'Bills', icon: Repeat },
  { id: 'insights', label: 'Insights', icon: BarChart3 },
  { id: 'categories', label: 'Categories', icon: SlidersHorizontal },
];

const MODULE_VIEW_ICONS: Record<
  ModuleView,
  React.ComponentType<{ className?: string }>
> = {
  cards: CreditCardIcon,
  loans: Landmark,
  insurance: Shield,
  investments: TrendingUp,
  forex: Globe,
  goals: Target,
  shared: Users,
};

function formatCompactMoney(amount: number, currency: CurrencyCode): string {
  const meta = getCurrencyMeta(currency);
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}${meta.symbol}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${meta.symbol}${(abs / 1_000).toFixed(1)}k`;
  return `${sign}${meta.symbol}${Math.round(abs)}`;
}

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
  const [isPartnerModalOpen, setIsPartnerModalOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isTrackMoreOpen, setIsTrackMoreOpen] = useState(false);
  const [hiddenModules, setHiddenModules] = useState<ModuleId[]>([]);
  const [previewView, setPreviewView] = useState<ModuleView | null>(null);
  const [pendingAutoAdd, setPendingAutoAdd] = useState<ModuleId | null>(null);
  const [accountScopeFilter, setAccountScopeFilter] = useState<
    'all' | 'shared' | 'personal'
  >('all');
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(
    null
  );

  // Create Savings Pocket Dialog state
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
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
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

    loadHiddenModules().then((mods) => {
      if (!cancelled) setHiddenModules(mods);
    });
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
    const themeColor = isDarkMode ? '#121315' : '#f3f4f1';
    document
      .querySelectorAll('meta[name="theme-color"]')
      .forEach((meta) => meta.setAttribute('content', themeColor));
  }, [isDarkMode]);

  const accountsRaw = useLiveQuery(() => db.accounts.toArray());
  const accounts = useMemo(() => accountsRaw ?? [], [accountsRaw]);
  const isHydrating = isInitializingDb || accountsRaw === undefined;
  const transactionsRaw = useLiveQuery(() =>
    db.transactions.orderBy('date').reverse().toArray()
  );
  const transactions = useMemo(
    () => transactionsRaw ?? [],
    [transactionsRaw]
  );
  const budgetsRaw = useLiveQuery(() => db.budgets.toArray());
  const budgets = useMemo(() => budgetsRaw ?? [], [budgetsRaw]);
  const recurringRaw = useLiveQuery(() =>
    db.recurring.orderBy('nextDueDate').toArray()
  );
  const recurringBills = useMemo(() => recurringRaw ?? [], [recurringRaw]);
  const cryptoHoldingsRaw = useLiveQuery(() => db.cryptoHoldings.toArray());
  const cryptoHoldings = useMemo(
    () => cryptoHoldingsRaw ?? [],
    [cryptoHoldingsRaw]
  );
  const stockHoldingsRaw = useLiveQuery(() => db.stockHoldings.toArray());
  const stockHoldings = useMemo(
    () => stockHoldingsRaw ?? [],
    [stockHoldingsRaw]
  );
  const olaLoansRaw = useLiveQuery(() =>
    db.loans.orderBy('nextDueDate').toArray()
  );
  const olaLoans = useMemo(() => olaLoansRaw ?? [], [olaLoansRaw]);
  const goalsRaw = useLiveQuery(() => db.goals.toArray());
  const goals = useMemo(() => goalsRaw ?? [], [goalsRaw]);
  const creditCardsRaw = useLiveQuery(() => db.creditCards.toArray());
  const creditCards = useMemo(() => creditCardsRaw ?? [], [creditCardsRaw]);
  const insurancePoliciesRaw = useLiveQuery(() =>
    db.insurancePolicies.orderBy('nextDueDate').toArray()
  );
  const insurancePolicies = useMemo(
    () => insurancePoliciesRaw ?? [],
    [insurancePoliciesRaw]
  );
  const forexPositionsRaw = useLiveQuery(() => db.forexPositions.toArray());
  const forexPositions = useMemo(
    () => forexPositionsRaw ?? [],
    [forexPositionsRaw]
  );
  const isDemoData =
    useLiveQuery(() => db.settings.get('is_demo_data'))?.value ?? false;
  const household = useHousehold();
  const userName = household.userName;
  const partnerNameSetting =
    household.partnerName !== 'Partner' ? household.partnerName : undefined;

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
        const baseA = getBaseAccountId(a.id);
        const baseB = getBaseAccountId(b.id);
        const idxA = presetOrder.indexOf(baseA);
        const idxB = presetOrder.indexOf(baseB);
        const orderA = idxA === -1 ? 99 : idxA;
        const orderB = idxB === -1 ? 99 : idxB;
        if (orderA !== orderB) return orderA - orderB;
        const partnerA = isPartnerOwned(a, household.userId) ? 1 : 0;
        const partnerB = isPartnerOwned(b, household.userId) ? 1 : 0;
        return partnerA - partnerB;
      });
  }, [accounts, household.userId]);

  const sharedAccounts = useMemo(
    () => topAccounts.filter((a) => a.isShared),
    [topAccounts]
  );
  const sharedAccountsCount = sharedAccounts.length;
  const personalAccountsCount = topAccounts.length - sharedAccountsCount;

  // Module counts & active wings
  const moduleCounts: ModuleItemCounts = useMemo(
    () => ({
      creditCards: creditCards.length,
      loans: olaLoans.length,
      insurance: insurancePolicies.length,
      stocks: stockHoldings.length,
      crypto: cryptoHoldings.length,
      forex: forexPositions.length,
      goals: goals.length,
      shared: sharedAccountsCount + (partnerNameSetting ? 1 : 0),
    }),
    [
      creditCards.length,
      olaLoans.length,
      insurancePolicies.length,
      stockHoldings.length,
      cryptoHoldings.length,
      forexPositions.length,
      goals.length,
      sharedAccountsCount,
      partnerNameSetting,
    ]
  );

  const activeModuleIds = useMemo(
    () => getActiveModules(moduleCounts, hiddenModules),
    [moduleCounts, hiddenModules]
  );

  const activeModuleViews = useMemo(
    () => getActiveModuleViews(activeModuleIds),
    [activeModuleIds]
  );

  const isStocksVisible = activeModuleIds.includes('stocks');
  const isCryptoVisible = activeModuleIds.includes('crypto');
  const isCardsVisible = activeModuleIds.includes('creditCards');
  const isLoansVisible = activeModuleIds.includes('loans');
  const isInsuranceVisible = activeModuleIds.includes('insurance');
  const isForexVisible = activeModuleIds.includes('forex');

  // Filter accounts so dormant Stocks / Crypto accounts stay hidden until active
  const visibleTopAccounts = useMemo(
    () =>
      topAccounts.filter((a) => {
        if (a.type === 'stocks') return isStocksVisible;
        if (a.type === 'crypto') return isCryptoVisible;
        return true;
      }),
    [topAccounts, isStocksVisible, isCryptoVisible]
  );

  const liquidAccounts = useMemo(
    () =>
      visibleTopAccounts.filter(
        (a) => a.type === 'bank' || a.type === 'wallet' || a.type === 'cash'
      ),
    [visibleTopAccounts]
  );

  const pocketParents = useMemo(
    () =>
      visibleTopAccounts.filter(
        (a) =>
          (a.type === 'bank' || a.type === 'wallet') &&
          !isPartnerOwned(a, household.userId)
      ),
    [visibleTopAccounts, household.userId]
  );

  const pockets = useMemo(() => accounts.filter((a) => a.isPocket), [accounts]);

  const filteredTopAccounts = useMemo(() => {
    if (accountScopeFilter === 'shared') {
      return visibleTopAccounts.filter((a) => a.isShared);
    }
    if (accountScopeFilter === 'personal') {
      return visibleTopAccounts.filter((a) => !a.isShared);
    }
    return visibleTopAccounts;
  }, [visibleTopAccounts, accountScopeFilter]);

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
      olaLoans,
      creditCards,
      forexPositions
    );
  }, [
    accounts,
    transactions,
    displayCurrency,
    fxSnapshot.usdToPhp,
    olaLoans,
    creditCards,
    forexPositions,
  ]);

  const totalNetWorth = portfolio.netWorthAfterDebt;
  const monthlyMetrics = portfolio.monthlyMetrics;

  const { liquidTotal, investedTotal } = useMemo(() => {
    let liquid = 0;
    let invested = portfolio.totalForexValue;
    topAccounts.forEach((acc) => {
      const val = portfolio.accountsById.get(acc.id);
      const disp =
        val?.displayedTotal ??
        convertCurrency(
          acc.balance,
          acc.currency,
          displayCurrency,
          fxSnapshot.usdToPhp
        );
      if (acc.type === 'crypto' || acc.type === 'stocks') {
        invested += disp;
      } else {
        liquid += disp;
      }
    });
    return { liquidTotal: liquid, investedTotal: invested };
  }, [
    topAccounts,
    portfolio.accountsById,
    portfolio.totalForexValue,
    displayCurrency,
    fxSnapshot.usdToPhp,
  ]);

  const netWorthSparkline = useMemo(() => {
    const today = new Date();
    const dailyNet = new Map<string, number>();
    transactions.forEach((tx) => {
      if (tx.type === 'transfer') return;
      const d = parseISO(tx.date);
      if (Number.isNaN(d.getTime())) return;
      const key = format(d, 'yyyy-MM-dd');
      const val = convertCurrency(
        tx.amount,
        tx.currency,
        displayCurrency,
        fxSnapshot.usdToPhp
      );
      dailyNet.set(key, (dailyNet.get(key) || 0) + (tx.type === 'income' ? val : -val));
    });

    const values = new Array<number>(14);
    let running = totalNetWorth;
    for (let idx = 13; idx >= 0; idx--) {
      values[idx] = running;
      const key = format(subDays(today, 13 - idx), 'yyyy-MM-dd');
      running -= dailyNet.get(key) || 0;
    }

    const minV = Math.min(...values);
    const maxV = Math.max(...values);
    const span = Math.max(1, maxV - minV);
    const coords = values.map((v, idx) => {
      const x = (idx / 13) * 280 + 10;
      const y = span < 0.01 ? 30 : 48 - ((v - minV) / span) * 38;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const polyline = coords.join(' ');
    const area = `10,56 ${polyline} 290,56`;
    return { polyline, area };
  }, [totalNetWorth, transactions, displayCurrency, fxSnapshot.usdToPhp]);

  // Wing badge figures for directory bar
  const wingEntries = useMemo(() => {
    const viewsToRender = [...activeModuleViews];
    if (previewView && !viewsToRender.includes(previewView)) {
      viewsToRender.push(previewView);
    }

    return viewsToRender.map((view) => {
      const isPreview = !activeModuleViews.includes(view);
      const label = isPreview
        ? getModuleViewLabel(
            view,
            MODULES.filter((m) => m.view === view).map((m) => m.id)
          )
        : getModuleViewLabel(view, activeModuleIds);

      let figure = '';
      if (!isPreview) {
        if (view === 'cards') {
          figure =
            portfolio.totalCreditCardDebt > 0
              ? formatCompactMoney(portfolio.totalCreditCardDebt, displayCurrency)
              : 'Clear';
        } else if (view === 'loans') {
          figure = formatCompactMoney(portfolio.totalOlaDebt, displayCurrency);
        } else if (view === 'investments') {
          const invSum = topAccounts
            .filter(
              (a) =>
                (a.type === 'stocks' && isStocksVisible) ||
                (a.type === 'crypto' && isCryptoVisible)
            )
            .reduce(
              (s, a) =>
                s +
                (portfolio.accountsById.get(a.id)?.displayedTotal ??
                  convertCurrency(a.balance, a.currency, displayCurrency, fxSnapshot.usdToPhp)),
              0
            );
          figure = formatCompactMoney(invSum, displayCurrency);
        } else if (view === 'forex') {
          figure = formatCompactMoney(portfolio.totalForexValue, displayCurrency);
        } else if (view === 'insurance') {
          figure = `${insurancePolicies.length}`;
        } else if (view === 'goals') {
          figure = `${goals.filter((g) => g.status === 'active').length}`;
        } else if (view === 'shared') {
          figure = `${sharedAccountsCount}`;
        }
      }

      return {
        view,
        label,
        figure: isHideBalances && figure ? '•••' : figure,
        isPreview,
        icon: MODULE_VIEW_ICONS[view],
      };
    });
  }, [
    activeModuleViews,
    activeModuleIds,
    previewView,
    portfolio.totalCreditCardDebt,
    portfolio.totalOlaDebt,
    portfolio.totalForexValue,
    portfolio.accountsById,
    displayCurrency,
    topAccounts,
    isStocksVisible,
    isCryptoVisible,
    fxSnapshot.usdToPhp,
    insurancePolicies.length,
    goals,
    sharedAccountsCount,
    isHideBalances,
  ]);

  const dormantCount = useMemo(
    () =>
      MODULES.filter((m) => !activeModuleIds.includes(m.id)).length,
    [activeModuleIds]
  );

  // Upcoming priority dues across bills, active loans, credit cards, and insurance
  const urgentDues = useMemo(() => {
    const items: {
      id: string;
      title: string;
      subtitle: string;
      amount: number;
      dueDateIso: string;
      targetView: DesktopNavView;
    }[] = [];

    if (isCardsVisible) {
      creditCards
        .filter((c) => c.statementBalance > 0)
        .forEach((c) => {
          const d = nextDateForDay(c.dueDay);
          items.push({
            id: c.id,
            title: c.name,
            subtitle: 'Credit card statement',
            amount: convertCurrency(
              c.statementBalance,
              c.currency,
              displayCurrency,
              fxSnapshot.usdToPhp
            ),
            dueDateIso: d.toISOString(),
            targetView: 'cards',
          });
        });
    }

    if (isLoansVisible) {
      olaLoans
        .filter((l) => l.status === 'active')
        .forEach((l) => {
          items.push({
            id: l.id,
            title: l.appName,
            subtitle: `Installment ${l.paidInstallments + 1} of ${l.totalInstallments}`,
            amount: convertCurrency(
              l.installmentAmount,
              'PHP',
              displayCurrency,
              fxSnapshot.usdToPhp
            ),
            dueDateIso: l.nextDueDate,
            targetView: 'loans',
          });
        });
    }

    if (isInsuranceVisible) {
      insurancePolicies.forEach((p) => {
        const d = parseISO(p.nextDueDate);
        if (!Number.isNaN(d.getTime()) && differenceInCalendarDays(d, new Date()) <= 45) {
          items.push({
            id: p.id,
            title: p.name,
            subtitle: `${p.provider} renewal`,
            amount: convertCurrency(
              p.premiumAmount,
              p.currency,
              displayCurrency,
              fxSnapshot.usdToPhp
            ),
            dueDateIso: p.nextDueDate,
            targetView: 'insurance',
          });
        }
      });
    }

    recurringBills.forEach((b) => {
      const acc = accounts.find((a) => a.id === b.accountId);
      items.push({
        id: b.id,
        title: b.name,
        subtitle: `${b.category} · ${acc?.name || 'Wallet'}`,
        amount: convertCurrency(
          b.amount,
          acc?.currency || 'PHP',
          displayCurrency,
          fxSnapshot.usdToPhp
        ),
        dueDateIso: b.nextDueDate,
        targetView: 'bills',
      });
    });

    return items
      .sort(
        (a, b) =>
          parseISO(a.dueDateIso).getTime() - parseISO(b.dueDateIso).getTime()
      )
      .slice(0, 4);
  }, [
    isCardsVisible,
    creditCards,
    isLoansVisible,
    olaLoans,
    isInsuranceVisible,
    insurancePolicies,
    recurringBills,
    accounts,
    displayCurrency,
    fxSnapshot.usdToPhp,
  ]);

  const budgetSummary = useMemo(() => {
    const totalLimit = budgets.reduce(
      (sum, b) =>
        sum +
        convertCurrency(b.limitAmount, 'PHP', displayCurrency, fxSnapshot.usdToPhp),
      0
    );
    const totalSpent = portfolio.totalMonthSpent;
    const pctUsed =
      totalLimit > 0 ? Math.round((totalSpent / totalLimit) * 100) : 0;
    const recurringMonthlyTotal = recurringBills.reduce((sum, b) => {
      const acc = accounts.find((a) => a.id === b.accountId);
      return (
        sum +
        convertCurrency(
          b.amount,
          acc?.currency || 'PHP',
          displayCurrency,
          fxSnapshot.usdToPhp
        )
      );
    }, 0);

    return {
      totalLimit,
      totalSpent,
      pctUsed,
      recurringMonthlyTotal,
    };
  }, [
    budgets,
    portfolio.totalMonthSpent,
    recurringBills,
    accounts,
    displayCurrency,
    fxSnapshot.usdToPhp,
  ]);

  const sharedTransactions = useMemo(() => {
    const sharedIds = new Set(sharedAccounts.map((a) => a.id));
    pockets
      .filter((p) => p.isShared || (p.parentAccountId && sharedIds.has(p.parentAccountId)))
      .forEach((p) => sharedIds.add(p.id));
    return transactions.filter(
      (tx) =>
        sharedIds.has(tx.sourceAccountId) ||
        (tx.targetAccountId ? sharedIds.has(tx.targetAccountId) : false)
    );
  }, [transactions, sharedAccounts, pockets]);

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

  const handleToggleModuleHidden = async (id: ModuleId, hidden: boolean) => {
    const next = await setModuleHidden(id, hidden);
    setHiddenModules(next);
    const mod = getModule(id);
    if (hidden && activeDesktopView === mod.view) {
      const stillActiveInView = getActiveModules(moduleCounts, next).some(
        (m) => getModule(m).view === mod.view
      );
      if (!stillActiveInView) setActiveDesktopView('home');
    }
  };

  const handleOpenModuleFromDirectory = async (id: ModuleId, startAdd: boolean) => {
    const mod = getModule(id);
    if (hiddenModules.includes(id)) {
      const next = await setModuleHidden(id, false);
      setHiddenModules(next);
    }
    if (!activeModuleViews.includes(mod.view)) {
      setPreviewView(mod.view);
    }
    setPendingAutoAdd(startAdd ? id : null);
    setActiveDesktopView(mod.view);
  };

  const handleNavigate = (view: DesktopNavView) => {
    if (previewView && view !== previewView) {
      setPreviewView(null);
    }
    setActiveDesktopView(view);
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
      toast.success(`Created savings pocket "${created.name}" under ${parent.name}`);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Could not create savings pocket'
      );
    }
  };

  const todayGreeting = useMemo(() => {
    const now = new Date();
    const hour = now.getHours();
    const period =
      hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : 'Evening';
    return {
      heading: `${period}, ${userName}`,
      dateLabel: format(now, 'EEEE, MMMM d'),
    };
  }, [userName]);

  const maskedValue = (val: string) => (isHideBalances ? '••••••' : val);

  const savingsRatePct =
    monthlyMetrics.income > 0
      ? Math.max(
          0,
          Math.round(
            ((monthlyMetrics.income - monthlyMetrics.expense) /
              monthlyMetrics.income) *
              100
          )
        )
      : 0;

  const commandNavItems = useMemo(
    () => [
      ...CORE_NAV_ITEMS.map((c) => ({ id: c.id, label: c.label })),
      ...MODULES.map((m) => ({
        id: m.view,
        label:
          m.view === 'investments'
            ? 'Stocks & Crypto (Investments)'
            : m.label,
      })).filter(
        (item, idx, arr) => arr.findIndex((x) => x.id === item.id) === idx
      ),
      { id: 'settings', label: 'Settings' },
    ],
    []
  );

  return (
    <Tabs
      value={activeDesktopView}
      onValueChange={(val) => {
        if (val) handleNavigate(val as DesktopNavView);
      }}
      className="wayfinding-tabs min-h-dvh flex flex-col bg-[var(--bg-base)] text-[var(--text-primary)] transition-colors duration-200"
    >
      {/* =========================================================================
          MUSEUM WAYFINDING TOP SHELL (Identity + Directory Bar)
         ========================================================================= */}
      <header className="sticky top-0 z-40 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] pt-[env(safe-area-inset-top,0px)]">
        {/* Row 1: Brand + Live FX + Global Actions */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="size-7 rounded-md bg-[var(--text-primary)] text-[var(--bg-surface)] flex items-center justify-center font-bold text-xs tracking-tight shrink-0">
              S
            </div>
            <span className="font-bold text-base tracking-tight text-[var(--text-primary)]">
              stakd
            </span>
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-muted)] figure-mono">
              USD/PHP {fxSnapshot.usdToPhp.toFixed(2)}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Quick jump search"
              onClick={() => setIsCommandPaletteOpen(true)}
              title="Quick jump (⌘K)"
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <Search className="size-4" aria-hidden="true" />
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={isHideBalances ? 'Show balances' : 'Hide balances'}
              onClick={() => setIsHideBalances((h) => !h)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              {isHideBalances ? (
                <EyeOff className="size-4" aria-hidden="true" />
              ) : (
                <Eye className="size-4" aria-hidden="true" />
              )}
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label="Partner login and joint accounts"
              onClick={() => setIsPartnerModalOpen(true)}
              className="h-7 px-2 gap-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <span className="size-5 rounded-full bg-[var(--brand-tint)] border border-[var(--brand-soft)]/40 text-[var(--brand-text)] text-[10px] font-bold flex items-center justify-center shrink-0">
                {userName.charAt(0).toUpperCase()}
              </span>
              <span className="text-xs font-medium max-w-[96px] truncate">
                {userName}
              </span>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Open settings"
              onClick={() => handleNavigate('settings')}
              className={cn(
                activeDesktopView === 'settings'
                  ? 'text-[var(--text-primary)] bg-[var(--surface-container)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              )}
            >
              <SettingsIcon className="size-4" aria-hidden="true" />
            </Button>

            <Button
              type="button"
              onClick={() => openTransactionModal('quick')}
              size="sm"
              className="hidden sm:inline-flex rounded-lg font-semibold gap-1.5 px-3 ml-1"
            >
              <Plus className="size-3.5 stroke-[2.5]" aria-hidden="true" />
              <span>New Transaction</span>
            </Button>
          </div>
        </div>

        {/* Row 2: Directory Bar (Core rooms | Active wings with live figures | + Track more) */}
        <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
            <TabsList
              aria-label="Workspace navigation"
              className="wayfinding-scroll flex-1 min-w-0 flex items-center overflow-x-auto no-scrollbar py-1.5"
            >
              {CORE_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <TabsTab key={item.id} value={item.id}>
                    <TabsTabIcon>
                      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                    </TabsTabIcon>
                    <span>{item.label}</span>
                  </TabsTab>
                );
              })}

              {wingEntries.length > 0 && (
                <span
                  aria-hidden="true"
                  className="h-4 w-px bg-[var(--border-strong)] mx-1.5 shrink-0"
                />
              )}

              {wingEntries.map((wing) => {
                const Icon = wing.icon;
                return (
                  <TabsTab
                    key={wing.view}
                    value={wing.view}
                    data-wing={wing.isPreview ? 'preview' : 'active'}
                  >
                    <TabsTabIcon>
                      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                    </TabsTabIcon>
                    <span>{wing.label}</span>
                    {wing.figure ? (
                      <>
                        {' '}
                        <span className="wing-figure">{wing.figure}</span>
                      </>
                    ) : null}
                  </TabsTab>
                );
              })}

              {/* Keep settings tab registered for agent navigation */}
              <TabsTab value="settings" className="sr-only">
                Settings
              </TabsTab>
            </TabsList>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsTrackMoreOpen(true)}
              className="shrink-0 h-8 rounded-lg border-dashed border-[var(--brand-soft)] bg-[var(--brand-tint)] text-[var(--brand-text)] hover:bg-[var(--primary-fixed)] font-semibold text-xs px-2.5 gap-1"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              <span>
                Track more{dormantCount > 0 ? ` (${dormantCount})` : ''}
              </span>
            </Button>
          </div>
        </div>
      </header>

      {/* =========================================================================
          MAIN WORKSPACE
         ========================================================================= */}
      <main className="flex-1 w-full max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] lg:pb-12">
        {/* ===================================================================
            PANEL: HOME (Calm Overview)
           =================================================================== */}
        <TabsPanel value="home" className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
                {todayGreeting.heading}
              </h1>
              <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
                {todayGreeting.dateLabel}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {isDemoData && (
                <Button
                  type="button"
                  variant="secondary"
                  size="xs"
                  onClick={() => handleNavigate('settings')}
                  className="rounded-md bg-[var(--brand-tint)] text-[var(--brand-text)] font-semibold px-2.5"
                >
                  Sample Data
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => openTransactionModal('quick')}
                className="sm:hidden rounded-lg text-xs font-semibold gap-1"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                <span>New Entry</span>
              </Button>
            </div>
          </div>

          {/* Top 2-Plate Row: Net Worth + This Month */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Plate 1: Net Worth + 14-day history */}
            <div className="plate lg:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-2">
                <span className="data-label">
                  Net Worth · {displayCurrency}
                </span>
                <button
                  type="button"
                  onClick={() => handleNavigate('accounts')}
                  className="text-xs font-semibold text-[var(--brand-text)] hover:underline"
                >
                  View accounts →
                </button>
              </div>

              {isHydrating ? (
                <div className="h-9 w-48 rounded-lg bg-[var(--bg-elevated)] animate-pulse" />
              ) : (
                <div>
                  <div className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                    {maskedValue(
                      formatCurrency(totalNetWorth, displayCurrency)
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-1 flex-wrap text-xs">
                    <span
                      className={cn(
                        'font-semibold tabular-nums',
                        monthlyMetrics.income - monthlyMetrics.expense >= 0
                          ? 'text-[var(--income-emerald)]'
                          : 'text-[var(--debt-rose)]'
                      )}
                    >
                      {maskedValue(
                        formatCurrency(
                          monthlyMetrics.income - monthlyMetrics.expense,
                          displayCurrency,
                          { showSign: true }
                        )
                      )}
                    </span>
                    <span className="text-[var(--text-muted)]">
                      net cash flow this month
                    </span>
                  </div>
                </div>
              )}

              <div className="h-14 w-full">
                <svg
                  viewBox="0 0 300 60"
                  className="w-full h-full overflow-visible"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="stakdNwArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--brand-primary)" stopOpacity="0.16" />
                      <stop offset="100%" stopColor="var(--brand-primary)" stopOpacity="0.01" />
                    </linearGradient>
                  </defs>
                  <polygon
                    points={netWorthSparkline.area}
                    fill="url(#stakdNwArea)"
                  />
                  <polyline
                    fill="none"
                    stroke="var(--brand-primary)"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={netWorthSparkline.polyline}
                  />
                </svg>
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-3 border-t border-[var(--border-subtle)] text-xs">
                <div className="min-w-0">
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Liquid Cash
                  </div>
                  <div className="font-semibold tabular-nums text-[var(--text-primary)] mt-0.5">
                    {maskedValue(formatCurrency(liquidTotal, displayCurrency))}
                  </div>
                </div>

                {(isStocksVisible || isCryptoVisible || isForexVisible) && (
                  <div className="min-w-0">
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Active Portfolio
                    </div>
                    <div className="font-semibold tabular-nums text-[var(--text-primary)] mt-0.5">
                      {maskedValue(
                        formatCurrency(investedTotal, displayCurrency)
                      )}
                    </div>
                  </div>
                )}

                {(isCardsVisible || isLoansVisible || portfolio.totalDebt > 0) && (
                  <div className="min-w-0">
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Card &amp; Loan Debt
                    </div>
                    <div className="font-semibold tabular-nums text-[var(--debt-rose)] mt-0.5">
                      {maskedValue(
                        formatCurrency(portfolio.totalDebt, displayCurrency)
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Plate 2: Monthly Budget Pace */}
            <div className="plate lg:col-span-5 p-5 sm:p-6 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-2">
                <span className="data-label">This Month</span>
                <button
                  type="button"
                  onClick={() => handleNavigate('budget')}
                  className="text-xs font-semibold text-[var(--brand-text)] hover:underline"
                >
                  Budgets →
                </button>
              </div>

              {budgetSummary.totalLimit > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 tabular-nums">
                    <span className="text-xl font-bold text-[var(--text-primary)]">
                      {maskedValue(
                        formatCurrency(budgetSummary.totalSpent, displayCurrency)
                      )}
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">
                      of {maskedValue(formatCurrency(budgetSummary.totalLimit, displayCurrency))} limit ({budgetSummary.pctUsed}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--surface-container)] overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all',
                        budgetSummary.pctUsed > 95
                          ? 'bg-[var(--debt-rose)]'
                          : 'bg-[var(--text-primary)]'
                      )}
                      style={{ width: `${Math.min(100, budgetSummary.pctUsed)}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="size-7 rounded-md bg-[var(--income-emerald-tint)] text-[var(--income-emerald)] flex items-center justify-center shrink-0">
                      <ArrowDownLeft className="size-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-sm text-[var(--text-secondary)]">
                      Income
                    </span>
                  </div>
                  <span className="text-sm font-semibold tabular-nums text-[var(--income-emerald)]">
                    {maskedValue(
                      formatCurrency(monthlyMetrics.income, displayCurrency)
                    )}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="size-7 rounded-md bg-[var(--debt-rose-bg)] text-[var(--debt-rose)] flex items-center justify-center shrink-0">
                      <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-sm text-[var(--text-secondary)]">
                      Expenses
                    </span>
                  </div>
                  <span className="text-sm font-semibold tabular-nums text-[var(--debt-rose)]">
                    {maskedValue(
                      formatCurrency(monthlyMetrics.expense, displayCurrency)
                    )}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="size-7 rounded-md bg-[var(--bg-elevated)] text-[var(--text-secondary)] flex items-center justify-center shrink-0">
                      <ArrowRightLeft className="size-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-sm text-[var(--text-secondary)]">
                      Net cash flow
                    </span>
                  </div>
                  <span
                    className={cn(
                      'text-sm font-semibold tabular-nums',
                      monthlyMetrics.income - monthlyMetrics.expense >= 0
                        ? 'text-[var(--income-emerald)]'
                        : 'text-[var(--debt-rose)]'
                    )}
                  >
                    {maskedValue(
                      formatCurrency(
                        monthlyMetrics.income - monthlyMetrics.expense,
                        displayCurrency,
                        { showSign: true }
                      )
                    )}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="size-7 rounded-md bg-[var(--brand-tint)] text-[var(--brand-text)] flex items-center justify-center shrink-0">
                      <Percent className="size-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-sm text-[var(--text-secondary)]">
                      Savings rate
                    </span>
                  </div>
                  <span className="text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                    {savingsRatePct}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Full-width Quick Entry Bar */}
          <div className="plate p-4">
            <QuickEntryBar
              accounts={accounts}
              aiParsingEnabled={aiParsingEnabled}
              geminiApiKey={geminiApiKey}
              usdToPhpRate={fxSnapshot.usdToPhp}
              embedded
              onOpenManualModal={(initialText) =>
                openTransactionModal(
                  initialText?.trim() ? 'quick' : 'expense',
                  initialText || ''
                )
              }
            />
          </div>

          {/* Main Split Grid: Recent Transactions & Cash Accounts | Priority Dues & Track More */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7 space-y-5">
              <div className="plate p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    Recent Transactions
                  </h2>
                  <button
                    type="button"
                    onClick={() => handleNavigate('transactions')}
                    className="text-xs font-semibold text-[var(--brand-text)] hover:underline"
                  >
                    View all →
                  </button>
                </div>
                <LedgerFeed
                  transactions={transactions.slice(0, 6)}
                  accounts={accounts}
                  displayCurrency={displayCurrency}
                  usdToPhp={fxSnapshot.usdToPhp}
                  selectedAccountId={selectedAccountId}
                  onSelectAccount={setSelectedAccountId}
                  compact
                  onOpenManualModal={() => openTransactionModal('quick')}
                />
              </div>

              <div className="plate p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                      Cash &amp; Bank Balances
                    </h2>
                    <p className="text-xs text-[var(--text-muted)]">
                      Select any account to filter transactions
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleNavigate('accounts')}
                    className="text-xs font-semibold text-[var(--brand-text)] hover:underline inline-flex items-center gap-0.5"
                  >
                    <span>Manage ({liquidAccounts.length})</span>
                    <ChevronRight className="size-3.5" aria-hidden="true" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {liquidAccounts.slice(0, 6).map((acc) => {
                    const val = portfolio.accountsById.get(acc.id);
                    const dispTotal =
                      val?.displayedTotal ??
                      convertCurrency(
                        acc.balance,
                        acc.currency,
                        displayCurrency,
                        fxSnapshot.usdToPhp
                      );
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => {
                          setSelectedAccountId(acc.id);
                          handleNavigate('transactions');
                        }}
                        className="p-3 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--surface-container)] border border-[var(--border-subtle)] text-left transition-colors flex items-center justify-between gap-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="size-7 rounded-md flex items-center justify-center text-white text-[10px] font-bold shrink-0"
                            style={{
                              backgroundColor: acc.accentColor || '#17191C',
                            }}
                          >
                            {acc.name.slice(0, 2).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                              {acc.name}
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)] capitalize">
                              {acc.type} · {acc.currency}
                            </div>
                          </div>
                        </div>
                        <div className="text-sm font-semibold tabular-nums text-[var(--text-primary)] shrink-0">
                          {maskedValue(
                            formatCurrency(dispTotal, displayCurrency)
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 space-y-5">
              {urgentDues.length > 0 && (
                <div className="plate p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                      Priority Dues &amp; Cutoffs
                    </h2>
                    <span className="data-label">Next up</span>
                  </div>

                  <div className="divide-y divide-[var(--border-subtle)]">
                    {urgentDues.map((due, index) => (
                      <div
                        key={due.id}
                        className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="figure-mono size-6 rounded bg-[var(--brand-tint)] border border-[var(--brand-soft)]/40 text-[var(--brand-text)] text-[11px] font-semibold flex items-center justify-center shrink-0">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                              {due.title}
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)] truncate">
                              {format(parseISO(due.dueDateIso), 'MMM d')} · {due.subtitle}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                            {maskedValue(
                              formatCurrency(due.amount, displayCurrency)
                            )}
                          </span>
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() => handleNavigate(due.targetView)}
                            className="rounded-md font-semibold"
                          >
                            Open
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Quiet Optional Modules Plate */}
              <div className="plate p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                      Optional Modules
                    </h2>
                    <p className="text-xs text-[var(--text-muted)]">
                      Only what you enable appears in your top bar
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => setIsTrackMoreOpen(true)}
                    className="rounded-md font-semibold"
                  >
                    Manage
                  </Button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {MODULES.map((mod) => {
                    const isActive = activeModuleIds.includes(mod.id);
                    const count = moduleCounts[mod.id] ?? 0;
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() =>
                          void handleOpenModuleFromDirectory(mod.id, !isActive)
                        }
                        className={cn(
                          'px-3 py-2 rounded-lg border text-left transition-colors flex items-center justify-between gap-2',
                          isActive
                            ? 'border-[var(--brand-soft)] bg-[var(--brand-tint)]/60 text-[var(--text-primary)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                        )}
                      >
                        <span className="text-xs font-medium truncate">
                          {mod.label}
                        </span>
                        <span className="figure-mono text-[10px] font-semibold shrink-0 text-[var(--brand-text)]">
                          {isActive ? `${count} on` : '+ Add'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </TabsPanel>

        {/* ===================================================================
            PANEL: TRANSACTIONS & HEATMAP
           =================================================================== */}
        <TabsPanel value="transactions" className="space-y-6">
          <div className="plate p-4">
            <QuickEntryBar
              accounts={accounts}
              aiParsingEnabled={aiParsingEnabled}
              geminiApiKey={geminiApiKey}
              usdToPhpRate={fxSnapshot.usdToPhp}
              embedded
              onOpenManualModal={(initialText) =>
                openTransactionModal(
                  initialText?.trim() ? 'quick' : 'expense',
                  initialText || ''
                )
              }
            />
          </div>
          <TransactionsHeatmapPanel
            transactions={transactions}
            accounts={accounts}
            displayCurrency={displayCurrency}
            usdToPhp={fxSnapshot.usdToPhp}
            selectedAccountId={selectedAccountId}
            onSelectAccount={setSelectedAccountId}
            onOpenManualModal={() => openTransactionModal('quick')}
          />
        </TabsPanel>

        {/* ===================================================================
            PANEL: ACCOUNTS (Cash, Banks, Wallets + Active Investment Accounts)
           =================================================================== */}
        <TabsPanel value="accounts" className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                Accounts
              </h1>
              <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
                Select any account to inspect savings pockets, reconcile balances, or filter transactions.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleOpenGoalDialog}
                className="rounded-lg text-xs font-semibold gap-1.5"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                <span>Add Savings Pocket</span>
              </Button>
              <Button
                type="button"
                onClick={() => openTransactionModal('quick')}
                className="rounded-lg text-xs font-semibold gap-1.5"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                <span>Record Entry</span>
              </Button>
            </div>
          </div>

          <div className="plate grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--border-subtle)]">
            <div className="p-5 space-y-1">
              <div className="data-label">Liquid Cash &amp; Banks</div>
              <div className="text-2xl font-bold text-[var(--text-primary)] tabular-nums">
                {maskedValue(formatCurrency(liquidTotal, displayCurrency))}
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                {liquidAccounts.length} cash &amp; bank accounts
              </div>
            </div>

            <div className="p-5 space-y-1">
              <div className="data-label">Active Debt (Cards + Loans)</div>
              <div className="text-2xl font-bold text-[var(--debt-rose)] tabular-nums">
                {maskedValue(
                  formatCurrency(portfolio.totalDebt, displayCurrency)
                )}
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                {isCardsVisible || isLoansVisible
                  ? 'Across enabled card & loan modules'
                  : 'No debt modules enabled'}
              </div>
            </div>

            <div className="p-5 space-y-1">
              <div className="data-label">Consolidated Net Worth</div>
              <div className="text-2xl font-bold text-[var(--brand-text)] tabular-nums">
                {maskedValue(formatCurrency(totalNetWorth, displayCurrency))}
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                Real-time local valuation
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <SegmentedControl
              value={accountScopeFilter}
              onChange={setAccountScopeFilter}
              ariaLabel="Account list scope"
              itemClassName="text-xs py-1! px-3! font-semibold"
              options={[
                { value: 'all', label: `All (${visibleTopAccounts.length})` },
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
              <div className="flex items-center gap-2 rounded-lg bg-[var(--brand-tint)] border border-[var(--brand-soft)]/40 px-3 py-1.5 text-xs">
                <span className="font-semibold text-[var(--brand-text)]">
                  Selected: {selectedAccountObj.name}
                </span>
                <Button
                  type="button"
                  variant="link"
                  size="xs"
                  onClick={() => handleNavigate('transactions')}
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
                  className="rounded-md"
                >
                  <X className="size-3" />
                </Button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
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

        {/* ===================================================================
            PANEL: BUDGET
           =================================================================== */}
        <TabsPanel value="budget" className="space-y-6">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              Budget
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
              Monthly category ceilings and payday cutoff pacing.
            </p>
          </div>

          <div className="plate p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="size-9 rounded-lg bg-[var(--brand-tint)] text-[var(--brand-text)] flex items-center justify-center shrink-0">
                <PieChart className="size-4" aria-hidden="true" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-sm text-[var(--text-primary)]">
                    {budgetSummary.pctUsed <= 85
                      ? 'Pacing on track'
                      : 'Approaching monthly limit'}
                  </span>
                  <Badge variant="secondary" className="text-[11px] tabular-nums">
                    {budgetSummary.pctUsed}% used
                  </Badge>
                </div>
                <p className="text-xs text-[var(--text-muted)] tabular-nums">
                  {maskedValue(
                    formatCurrency(budgetSummary.totalSpent, displayCurrency)
                  )}{' '}
                  spent of{' '}
                  {maskedValue(
                    formatCurrency(budgetSummary.totalLimit, displayCurrency)
                  )}{' '}
                  total budget.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <div className="xl:col-span-7">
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

            <div className="xl:col-span-5">
              <KinsenasPlannerCard
                accounts={accounts}
                recurringBills={recurringBills}
                loans={isLoansVisible ? olaLoans : []}
                displayCurrency={displayCurrency}
                usdToPhp={fxSnapshot.usdToPhp}
              />
            </div>
          </div>
        </TabsPanel>

        {/* ===================================================================
            PANEL: BILLS (Recurring & Payday Cutoffs)
           =================================================================== */}
        <TabsPanel value="bills" className="space-y-6">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              Bills &amp; Subscriptions
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
              Track monthly utilities, subscriptions, and Kinsenas cashflow readiness.
            </p>
          </div>

          <div className="plate grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)]">
            <div className="p-5 space-y-1">
              <div className="data-label">Monthly Recurring</div>
              <div className="text-2xl font-bold text-[var(--text-primary)] tabular-nums">
                {maskedValue(
                  formatCurrency(
                    budgetSummary.recurringMonthlyTotal,
                    displayCurrency
                  )
                )}
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                {recurringBills.length} active commitments
              </div>
            </div>

            <div className="p-5 space-y-1">
              <div className="data-label">Annual Run Rate</div>
              <div className="text-2xl font-bold text-[var(--text-primary)] tabular-nums">
                {maskedValue(
                  formatCurrency(
                    budgetSummary.recurringMonthlyTotal * 12,
                    displayCurrency
                  )
                )}
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                12-month projection
              </div>
            </div>

            <div className="p-5 space-y-1">
              <div className="data-label">Optional Debt Modules</div>
              <div className="text-sm font-semibold text-[var(--text-primary)] pt-1">
                {isLoansVisible || isCardsVisible
                  ? 'Active in directory'
                  : 'Enable Cards or Loans anytime'}
              </div>
              <button
                type="button"
                onClick={() => setIsTrackMoreOpen(true)}
                className="text-xs font-semibold text-[var(--brand-text)] hover:underline"
              >
                Open Track more →
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
            <BudgetPanel
              budgets={budgets}
              recurringBills={recurringBills}
              transactions={transactions}
              accounts={accounts}
              loans={isLoansVisible ? olaLoans : []}
              displayCurrency={displayCurrency}
              usdToPhp={fxSnapshot.usdToPhp}
              categorySpending={portfolio.categorySpending}
              totalMonthSpent={portfolio.totalMonthSpent}
              mode="bills"
            />

            <KinsenasPlannerCard
              accounts={accounts}
              recurringBills={recurringBills}
              loans={isLoansVisible ? olaLoans : []}
              displayCurrency={displayCurrency}
              usdToPhp={fxSnapshot.usdToPhp}
            />
          </div>
        </TabsPanel>

        {/* ===================================================================
            CORE PANELS: INSIGHTS & CATEGORIES
           =================================================================== */}
        <TabsPanel value="insights">
          <InsightsAnalyticsView
            transactions={transactions}
            accounts={accounts}
            recurring={recurringBills}
            displayCurrency={displayCurrency}
            usdToPhp={fxSnapshot.usdToPhp}
          />
        </TabsPanel>

        <TabsPanel value="categories">
          <CategoriesRulesView
            accounts={accounts}
            categorySpending={portfolio.categorySpending}
            displayCurrency={displayCurrency}
            usdToPhp={fxSnapshot.usdToPhp}
          />
        </TabsPanel>

        {/* ===================================================================
            OPTIONAL MODULE WINGS
           =================================================================== */}
        <TabsPanel value="cards">
          <CreditCardsView
            cards={creditCards}
            accounts={accounts}
            displayCurrency={displayCurrency}
            usdToPhp={fxSnapshot.usdToPhp}
            autoOpenAdd={pendingAutoAdd === 'creditCards'}
            onConsumedAutoOpen={() => setPendingAutoAdd(null)}
          />
        </TabsPanel>

        <TabsPanel value="loans" className="space-y-6">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              Loans &amp; Installments
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
              Track OLA and installment loans, upcoming payments, and payoff priority.
            </p>
          </div>
          <OlaLoansCard
            loans={olaLoans}
            accounts={accounts}
            displayCurrency={displayCurrency}
            usdToPhp={fxSnapshot.usdToPhp}
          />
        </TabsPanel>

        <TabsPanel value="insurance">
          <InsuranceView
            policies={insurancePolicies}
            accounts={accounts}
            displayCurrency={displayCurrency}
            usdToPhp={fxSnapshot.usdToPhp}
            autoOpenAdd={pendingAutoAdd === 'insurance'}
            onConsumedAutoOpen={() => setPendingAutoAdd(null)}
          />
        </TabsPanel>

        <TabsPanel value="investments">
          <InvestmentsHubView
            accounts={accounts}
            pocketsByParent={pocketsByParent}
            accountsById={portfolio.accountsById}
            cryptoHoldings={cryptoHoldings}
            stockHoldings={stockHoldings}
            displayCurrency={displayCurrency}
            usdToPhp={fxSnapshot.usdToPhp}
            selectedAccountId={selectedAccountId}
            onSelectAccount={handleToggleAccountSelection}
            showStocksSection={isStocksVisible || pendingAutoAdd === 'stocks'}
            showCryptoSection={isCryptoVisible || pendingAutoAdd === 'crypto'}
            autoOpenKind={
              pendingAutoAdd === 'stocks' || pendingAutoAdd === 'crypto'
                ? pendingAutoAdd
                : null
            }
            onConsumedAutoOpen={() => setPendingAutoAdd(null)}
          />
        </TabsPanel>

        <TabsPanel value="forex">
          <ForexView
            positions={forexPositions}
            displayCurrency={displayCurrency}
            usdToPhp={fxSnapshot.usdToPhp}
            onRefreshFx={handleRefreshFx}
            autoOpenAdd={pendingAutoAdd === 'forex'}
            onConsumedAutoOpen={() => setPendingAutoAdd(null)}
          />
        </TabsPanel>

        <TabsPanel value="goals">
          <GoalsView
            goals={goals}
            accounts={accounts}
            displayCurrency={displayCurrency}
            usdToPhp={fxSnapshot.usdToPhp}
            hasPartner={Boolean(partnerNameSetting || sharedAccountsCount > 0)}
          />
        </TabsPanel>

        <TabsPanel value="shared" className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                Shared Household
              </h1>
              <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
                Personal accounts stay private. Only accounts marked Shared sync with your partner.
              </p>
            </div>

            <Button
              type="button"
              onClick={() => setIsPartnerModalOpen(true)}
              className="rounded-lg text-xs font-semibold gap-1.5"
            >
              <Users className="size-4" aria-hidden="true" />
              <span>Manage Partner Sync</span>
            </Button>
          </div>

          <div className="plate p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="data-label">Joint Pool Summary</div>
              <div className="text-3xl font-bold text-[var(--text-primary)] tabular-nums">
                {maskedValue(
                  formatCurrency(
                    sharedAccounts.reduce((sum, a) => {
                      const v = portfolio.accountsById.get(a.id);
                      return (
                        sum +
                        (v?.displayedTotal ??
                          convertCurrency(
                            a.balance,
                            a.currency,
                            displayCurrency,
                            fxSnapshot.usdToPhp
                          ))
                      );
                    }, 0),
                    displayCurrency
                  )
                )}
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                {sharedAccountsCount} shared account(s) · {personalAccountsCount} private accounts hidden
              </div>
            </div>

            <Badge variant="secondary" className="text-xs px-3 py-1">
              Privacy Isolation Active
            </Badge>
          </div>

          {sharedAccounts.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
              {sharedAccounts.map((acc) => (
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
          )}

          <LedgerFeed
            transactions={sharedTransactions}
            accounts={accounts}
            displayCurrency={displayCurrency}
            usdToPhp={fxSnapshot.usdToPhp}
            selectedAccountId={selectedAccountId}
            onSelectAccount={setSelectedAccountId}
            onOpenManualModal={() => openTransactionModal('quick')}
          />
        </TabsPanel>

        {/* ===================================================================
            PANEL: SETTINGS & PREFERENCES
           =================================================================== */}
        <TabsPanel value="settings" className="space-y-6 max-w-3xl">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              Settings &amp; Preferences
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
              Primary currency, theme mode, optional modules, FX rates, AI parsing, cloud sync, and local backups.
            </p>
          </div>

          <SettingsPanel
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
            activeModuleLabels={activeModuleIds.map((id) => getModule(id).label)}
            onOpenTrackMore={() => setIsTrackMoreOpen(true)}
          />
        </TabsPanel>
      </main>

      {/* Mobile Floating Dock */}
      <MobileFloatingDock
        activeTab={
          activeDesktopView === 'transactions'
            ? 'ledger'
            : activeDesktopView === 'budget'
              ? 'budgets'
              : 'dashboard'
        }
        isSettingsOpen={activeDesktopView === 'settings'}
        onSelectTab={(tab) => {
          if (tab === 'dashboard') handleNavigate('home');
          else if (tab === 'ledger') handleNavigate('transactions');
          else if (tab === 'budgets') handleNavigate('budget');
        }}
        onOpenSettings={() => handleNavigate('settings')}
        onLaunchEntry={(mode, prefill) =>
          openTransactionModal(mode, '', prefill)
        }
      />

      {/* Track More Modules Directory Dialog */}
      <TrackMoreDialog
        open={isTrackMoreOpen}
        onOpenChange={setIsTrackMoreOpen}
        counts={moduleCounts}
        hiddenModules={hiddenModules}
        onToggleHidden={(id, hidden) => {
          void handleToggleModuleHidden(id, hidden);
        }}
        onOpenModule={(id, startAdd) => {
          void handleOpenModuleFromDirectory(id, startAdd);
        }}
      />

      {/* Command Palette (⌘K) */}
      <CommandPaletteModal
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        transactions={transactions}
        accounts={accounts}
        loans={olaLoans}
        displayCurrency={displayCurrency}
        usdToPhp={fxSnapshot.usdToPhp}
        isDarkMode={isDarkMode}
        navItems={commandNavItems}
        onNavigate={(id) => handleNavigate(id as DesktopNavView)}
        onNewTransaction={(mode) => openTransactionModal(mode)}
        onSelectAccount={(accId) => setSelectedAccountId(accId)}
        onToggleTheme={handleToggleTheme}
        onSwitchCurrency={handleCurrencyChange}
      />

      {/* Create Savings Pocket Dialog */}
      <Dialog open={isGoalDialogOpen} onOpenChange={setIsGoalDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-xl bg-card border-border">
          <DialogHeader>
            <DialogTitle>Create Savings Pocket</DialogTitle>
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
                Pocket Name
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
                <SelectTrigger className="w-full rounded-lg bg-muted/50 border-border text-sm">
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
                  Target Amount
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
                Save Pocket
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
            onOpenSettings={() => {
              setIsManualModalOpen(false);
              handleNavigate('settings');
            }}
          />
        )}

        {isPartnerModalOpen && (
          <PartnerAuthModal
            isOpen={isPartnerModalOpen}
            onClose={() => setIsPartnerModalOpen(false)}
            onOpenSettings={() => {
              setIsPartnerModalOpen(false);
              handleNavigate('settings');
            }}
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
