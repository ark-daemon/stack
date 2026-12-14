import React, {lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Banknote,
  BarChart3,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  Compass,
  CreditCard,
  Eye,
  EyeOff,
  Globe2,
  Home,
  IconContext,
  Info,
  Landmark,
  LayoutGrid,
  Moon,
  Plus,
  Repeat,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Tag,
  Target,
  TrendingUp,
  User,
  Users,
  Wallet,
  type AppIcon,
} from './components/icons';
import {StakdMark} from './components/StakdMark';
import {DesktopSidebar} from './components/DesktopSidebar';
import {NotificationsSheet} from './components/NotificationsSheet';
import {ErrorBoundary} from './components/ErrorBoundary';
import {OfflineIndicator} from './components/PWAInstallButton';
import {SelectDropdown} from './components/SelectDropdown';
import {SheetModal} from './components/SheetModal';
import {Tooltip} from './components/Tooltip';
import {AnimatePresence, motion, MotionConfig, useReducedMotion} from 'motion/react';
import {
  FinanceProvider,
  useFinanceActions,
  useFinanceAuth,
  useFinanceLedger,
  useFinanceUI,
  usePrivacyMode,
} from './context/FinanceContext';
import {Toaster, toast} from 'sonner';
import {FLUID_SPRINGS, MOTION_EASINGS, registerAppCanvas} from './lib/fluidPhysics';
import {formatCurrency, getCurrentMonthKey, getFirstName} from './lib/format';
import {triggerHaptic} from './lib/haptics';
import {useNotificationAlertCount} from './lib/notificationAlerts';
import {sendLocalSystemNotification} from './lib/pushNotifications';
import {
  getInteractiveTourStorageKey,
  shouldAutoLaunchInteractiveTour,
} from './lib/onboarding';
import {LIVE_TOUR_STEPS, type TourActionType} from './lib/tourSteps';
import {
  APP_STAGE_LABEL,
  type AssetClass,
  type BudgetCategory,
  type CurrencyCode,
  type Holding,
  type NavTab,
  type TrackModuleKey,
  type Transaction,
  type TransactionType,
} from './types/finance';

const SignInView = lazy(() =>
  import('./views/SignInView').then((m) => ({default: m.SignInView}))
);

const AccountModal = lazy(() =>
  import('./components/AccountModal').then((m) => ({default: m.AccountModal}))
);
const CategoryModal = lazy(() =>
  import('./components/CategoryModal').then((m) => ({default: m.CategoryModal}))
);
const CommandPaletteModal = lazy(() =>
  import('./components/CommandPaletteModal').then((m) => ({default: m.CommandPaletteModal}))
);
const CsvImportModal = lazy(() =>
  import('./components/CsvImportModal').then((m) => ({default: m.CsvImportModal}))
);
const GuidedTourOverlay = lazy(() =>
  import('./components/GuidedTourOverlay').then((m) => ({default: m.GuidedTourOverlay}))
);
const HoldingModal = lazy(() =>
  import('./components/HoldingModal').then((m) => ({default: m.HoldingModal}))
);
const QuickEntryModal = lazy(() =>
  import('./components/QuickEntryModal').then((m) => ({default: m.QuickEntryModal}))
);
const RoutineModal = lazy(() =>
  import('./components/RoutineModal').then((m) => ({default: m.RoutineModal}))
);
const PaydaySplitModal = lazy(() =>
  import('./components/PaydaySplitModal').then((m) => ({default: m.PaydaySplitModal}))
);
const TrackMoreModal = lazy(() =>
  import('./components/TrackMoreModal').then((m) => ({default: m.TrackMoreModal}))
);
const TransactionModal = lazy(() =>
  import('./components/TransactionModal').then((m) => ({default: m.TransactionModal}))
);
const WelcomeNameModal = lazy(() =>
  import('./components/WelcomeNameModal').then((m) => ({default: m.WelcomeNameModal}))
);

const WalletsHubView = lazy(() =>
  import('./components/WalletsHubView').then((m) => ({default: m.WalletsHubView}))
);
const BudgetView = lazy(() =>
  import('./views/BudgetView').then((m) => ({default: m.BudgetView}))
);
const CategoriesView = lazy(() =>
  import('./views/CategoriesView').then((m) => ({default: m.CategoriesView}))
);
const CreditCardsView = lazy(() =>
  import('./views/CreditCardsView').then((m) => ({default: m.CreditCardsView}))
);
const ForexView = lazy(() =>
  import('./views/ForexView').then((m) => ({default: m.ForexView}))
);
const GoalsView = lazy(() =>
  import('./views/GoalsView').then((m) => ({default: m.GoalsView}))
);
const InsightsView = lazy(() =>
  import('./views/InsightsView').then((m) => ({default: m.InsightsView}))
);
const InsuranceView = lazy(() =>
  import('./views/InsuranceView').then((m) => ({default: m.InsuranceView}))
);
const InvestmentsView = lazy(() =>
  import('./views/InvestmentsView').then((m) => ({default: m.InvestmentsView}))
);
const LoansView = lazy(() =>
  import('./views/LoansView').then((m) => ({default: m.LoansView}))
);
const OverviewView = lazy(() =>
  import('./views/OverviewView').then((m) => ({default: m.OverviewView}))
);
const ReceivablesView = lazy(() =>
  import('./views/ReceivablesView').then((m) => ({default: m.ReceivablesView}))
);
const RecurringView = lazy(() =>
  import('./views/RecurringView').then((m) => ({default: m.RecurringView}))
);
const SettingsView = lazy(() =>
  import('./views/SettingsView').then((m) => ({default: m.SettingsView}))
);
const TransactionsView = lazy(() =>
  import('./views/TransactionsView').then((m) => ({default: m.TransactionsView}))
);

const LazyModalGate: React.FC<{open: boolean; children: React.ReactNode}> = ({open, children}) => {
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) setMounted(true);
  }, [open]);
  if (!mounted && !open) return null;
  return <Suspense fallback={null}>{children}</Suspense>;
};

const MODULE_NAV_META: Record<
  TrackModuleKey,
  {label: string; icon: AppIcon}
> = {
  investments: {label: 'Portfolio', icon: TrendingUp},
  credit_cards: {label: 'Credit Cards', icon: CreditCard},
  loans: {label: 'Loans & OLA', icon: Landmark},
  insurance: {label: 'Insurance', icon: ShieldCheck},
  forex: {label: 'Forex', icon: Globe2},
};

const PAGE_TITLES: Record<NavTab, string> = {
  overview: 'Overview',
  portfolio: 'Wallets',
  investments: 'Portfolio',
  accounts: 'Wallets',
  budget: 'Budget',
  goals: 'Goals',
  receivables: 'Owed to You',
  transactions: 'Activity',
  recurring: 'Bills & Routines',
  insights: 'Insights',
  categories: 'Categories',
  credit_cards: 'Credit Cards',
  loans: 'Loans & OLA Payoff',
  insurance: 'Insurance',
  forex: 'Forex Positions',
  settings: 'Settings',
};

const SECONDARY_MOBILE_TABS = new Set<NavTab>([
  'investments',
  'budget',
  'goals',
  'receivables',
  'recurring',
  'insights',
  'categories',
  'credit_cards',
  'loans',
  'insurance',
  'forex',
  'settings',
]);

const PLAN_AND_TOOLS_ITEMS: {key: NavTab; label: string; icon: AppIcon}[] = [
  {key: 'budget', label: 'Budget', icon: SlidersHorizontal},
  {key: 'goals', label: 'Goals', icon: Target},
  {key: 'recurring', label: 'Bills & Routines', icon: Repeat},
  {key: 'receivables', label: 'Owed to You', icon: Banknote},
  {key: 'insights', label: 'Insights', icon: BarChart3},
  {key: 'categories', label: 'Categories', icon: Tag},
];

const VIEWS_WITH_SELF_HEADER = new Set<NavTab>([
  'overview',
  'portfolio',
  'investments',
  'accounts',
  'budget',
  'goals',
  'receivables',
  'transactions',
  'recurring',
  'insights',
  'categories',
  'credit_cards',
  'loans',
  'insurance',
  'forex',
  'settings',
]);

const WorkspaceSkeleton: React.FC<{tab?: NavTab}> = ({tab = 'overview'}) => {
  if (tab === 'accounts') {
    return (
      <div className="space-y-5 pb-6" aria-busy="true" aria-label="Loading accounts">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="shimmer-block h-10 w-60 rounded-2xl" />
          <div className="grid grid-cols-2 sm:flex gap-2">
            <div className="shimmer-block h-11 sm:w-28 rounded-2xl" />
            <div className="shimmer-block h-11 sm:w-32 rounded-2xl" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="surface-card rounded-[24px] p-4 sm:p-5 space-y-2.5 min-h-[104px]">
              <div className="shimmer-block h-3.5 w-24 rounded-md" />
              <div className="shimmer-block h-7 w-32 rounded-lg" />
              <div className="shimmer-block h-3 w-28 rounded-md" />
            </div>
          ))}
        </div>
        <div className="space-y-3.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="surface-card rounded-[28px] p-5 space-y-3 min-h-[168px]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="shimmer-block h-11 w-11 rounded-2xl" />
                  <div className="space-y-2">
                    <div className="shimmer-block h-4 w-36 rounded-md" />
                    <div className="shimmer-block h-3 w-24 rounded-md" />
                  </div>
                </div>
                <div className="shimmer-block h-6 w-20 rounded-full" />
              </div>
              <div className="shimmer-block h-7 w-40 rounded-lg" />
              <div className="shimmer-block h-3.5 w-48 rounded-md" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (tab === 'transactions') {
    return (
      <div className="space-y-5 pb-6" aria-busy="true" aria-label="Loading transactions">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="shimmer-block h-7 sm:h-8 w-44 rounded-xl" />
            <div className="shimmer-block h-3.5 w-60 rounded-lg" />
          </div>
          <div className="hidden sm:flex gap-2">
            <div className="shimmer-block h-10 w-24 rounded-2xl" />
            <div className="shimmer-block h-10 w-32 rounded-2xl" />
          </div>
        </div>
        <div className="surface-card rounded-2xl p-3 space-y-2.5">
          <div className="shimmer-block h-10 w-full rounded-xl" />
          <div className="flex gap-2 overflow-hidden">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="shimmer-block h-8 w-24 shrink-0 rounded-full" />
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="surface-card rounded-[24px] p-4 sm:p-5 space-y-2 min-h-[96px]">
              <div className="shimmer-block h-3.5 w-24 rounded-md" />
              <div className="shimmer-block h-7 w-32 rounded-lg" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.05fr)_minmax(344px,0.95fr)] xl:grid-cols-[minmax(0,1.08fr)_minmax(480px,1fr)] 2xl:grid-cols-[minmax(0,1.05fr)_minmax(540px,1fr)] gap-5 lg:gap-6 xl:gap-8">
          <div className="surface-card rounded-[28px] overflow-hidden divide-y divide-[#15102A]/[0.05] dark:divide-white/[0.06]">
            {[0, 1, 2, 3, 4].map((row) => (
              <div key={row} className="flex items-center justify-between gap-3 px-4 sm:px-5 py-4">
                <div className="flex items-center gap-3.5">
                  <div className="shimmer-block h-10 w-10 rounded-2xl shrink-0" />
                  <div className="space-y-2">
                    <div className="shimmer-block h-3.5 w-36 rounded-md" />
                    <div className="shimmer-block h-3 w-24 rounded-md" />
                  </div>
                </div>
                <div className="space-y-2 flex flex-col items-end">
                  <div className="shimmer-block h-4 w-20 rounded-md" />
                  <div className="shimmer-block h-3 w-12 rounded-md" />
                </div>
              </div>
            ))}
          </div>
          <div className="hidden lg:block surface-card rounded-[28px] p-5 min-h-[420px] space-y-3">
            <div className="shimmer-block h-5 w-40 rounded-md" />
            <div className="shimmer-block h-80 w-full rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  if (tab === 'settings') {
    return (
      <div className="space-y-6 pb-6" aria-busy="true" aria-label="Loading settings">
        <div className="hidden lg:block space-y-2">
          <div className="shimmer-block h-8 w-36 rounded-xl" />
          <div className="shimmer-block h-3.5 w-72 rounded-lg" />
        </div>
        <div className="surface-recessed rounded-2xl p-1 grid grid-cols-3 gap-1">
          {[0, 1, 2].map((i) => (
            <div key={i} className="shimmer-block h-[42px] rounded-xl" />
          ))}
        </div>
        <div className="surface-card rounded-[28px] p-5 sm:p-6 divide-y divide-[#15102A]/[0.05] dark:divide-white/[0.06]">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="py-4 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
              <div className="space-y-2">
                <div className="shimmer-block h-4 w-40 rounded-md" />
                <div className="shimmer-block h-3 w-64 rounded-md" />
              </div>
              <div className="shimmer-block h-10 w-32 rounded-2xl shrink-0" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (tab !== 'overview') {
    return (
      <div className="space-y-5 pb-6" aria-busy="true" aria-label="Loading workspace section">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="shimmer-block h-7 sm:h-8 w-44 sm:w-56 rounded-xl" />
            <div className="shimmer-block h-3.5 w-40 sm:w-64 rounded-lg" />
          </div>
          <div className="shimmer-block h-10 w-28 rounded-2xl" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="surface-card rounded-[24px] p-4 sm:p-5 space-y-2.5 min-h-[104px]">
              <div className="shimmer-block h-3.5 w-24 rounded-md" />
              <div className="shimmer-block h-7 w-32 rounded-lg" />
              <div className="shimmer-block h-3 w-20 rounded-md" />
            </div>
          ))}
        </div>
        <div className="surface-card rounded-[28px] p-5 sm:p-6 space-y-4 min-h-[280px]">
          <div className="flex items-center justify-between">
            <div className="shimmer-block h-5 w-40 rounded-md" />
            <div className="shimmer-block h-8 w-24 rounded-xl" />
          </div>
          <div className="space-y-3">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="flex items-center justify-between gap-3 py-2">
                <div className="flex items-center gap-3">
                  <div className="shimmer-block h-10 w-10 rounded-2xl shrink-0" />
                  <div className="space-y-2">
                    <div className="shimmer-block h-3.5 w-36 rounded-md" />
                    <div className="shimmer-block h-3 w-24 rounded-md" />
                  </div>
                </div>
                <div className="shimmer-block h-4 w-20 rounded-md" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-6" aria-busy="true" aria-label="Loading workspace">
      {/* Greeting header */}
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2.5">
          <div className="shimmer-block h-7 sm:h-8 w-48 sm:w-64 rounded-xl" />
          <div className="shimmer-block h-3.5 w-36 sm:w-52 rounded-lg" />
        </div>
        <div className="hidden lg:block shimmer-block h-10 w-10 rounded-2xl" />
      </div>

      {/* 2-Card Hero Row matching OverviewView md:grid-cols-12 */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
        <div className="md:col-span-7 surface-hero rounded-[26px] sm:rounded-[28px] p-4 sm:p-6 flex flex-col justify-between min-h-[240px]">
          <div>
            <div className="flex items-center justify-between">
              <div className="shimmer-block h-7 w-40 rounded-full" />
              <div className="shimmer-block h-6 w-24 rounded-full" />
            </div>
            <div className="shimmer-block mt-4 h-3.5 w-36 rounded-md" />
            <div className="shimmer-block mt-2 h-10 w-52 rounded-xl" />
          </div>
          <div className="shimmer-block mt-4 h-11 w-full rounded-2xl" />
          <div className="mt-3.5 pt-3 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between">
            <div className="shimmer-block h-8 w-28 rounded-full" />
            <div className="shimmer-block h-8 w-32 rounded-full" />
          </div>
        </div>

        <div className="hidden md:flex md:col-span-5 surface-card rounded-[28px] p-5 flex-col justify-between min-h-[240px]">
          <div className="flex items-center justify-between mb-3">
            <div className="shimmer-block h-5 w-36 rounded-md" />
            <div className="shimmer-block h-4 w-20 rounded-md" />
          </div>
          <div className="shimmer-block h-36 w-full rounded-2xl" />
        </div>
      </div>

      {/* Mobile-only 1-Tap Routines strip matching OverviewView md:hidden */}
      <div className="md:hidden space-y-2">
        <div className="flex items-center justify-between px-0.5">
          <div className="shimmer-block h-3.5 w-28 rounded-md" />
          <div className="shimmer-block h-3.5 w-14 rounded-md" />
        </div>
        <div className="flex gap-2 overflow-hidden">
          <div className="shimmer-block h-12 w-40 shrink-0 rounded-2xl" />
          <div className="shimmer-block h-12 w-36 shrink-0 rounded-2xl" />
        </div>
      </div>

      {/* Main Content Row matching OverviewView md:grid-cols-12 (7/5 split) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
        <div className="md:col-span-7 space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <div className="shimmer-block h-3.5 w-32 rounded-md" />
            <div className="shimmer-block h-3.5 w-16 rounded-md" />
          </div>
          <div className="surface-card rounded-[28px] overflow-hidden divide-y divide-[#15102A]/[0.05] dark:divide-white/[0.06]">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="flex items-center justify-between gap-3 px-4 sm:px-5 py-4">
                <div className="flex items-center gap-3.5">
                  <div className="shimmer-block h-9 w-9 rounded-xl shrink-0" />
                  <div className="space-y-2">
                    <div className="shimmer-block h-3.5 w-36 rounded-md" />
                    <div className="shimmer-block h-3 w-24 rounded-md" />
                  </div>
                </div>
                <div className="space-y-2 flex flex-col items-end">
                  <div className="shimmer-block h-4 w-20 rounded-md" />
                  <div className="shimmer-block h-3 w-12 rounded-md" />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="hidden md:block md:col-span-5 space-y-4">
          <div className="surface-card rounded-[28px] p-5 space-y-3 min-h-[156px]">
            <div className="flex items-center justify-between">
              <div className="shimmer-block h-4 w-28 rounded-md" />
              <div className="shimmer-block h-3.5 w-14 rounded-md" />
            </div>
            <div className="shimmer-block h-12 w-full rounded-2xl" />
            <div className="shimmer-block h-12 w-full rounded-2xl" />
          </div>
          <div className="surface-card rounded-[28px] p-5 space-y-3 min-h-[156px]">
            <div className="flex items-center justify-between">
              <div className="shimmer-block h-4 w-32 rounded-md" />
              <div className="shimmer-block h-3.5 w-14 rounded-md" />
            </div>
            <div className="shimmer-block h-11 w-full rounded-2xl" />
            <div className="shimmer-block h-11 w-full rounded-2xl" />
          </div>
        </div>
      </div>
    </div>
  );
};

const TAB_PREFETCHERS: Partial<Record<NavTab, () => Promise<unknown>>> = {
  overview: () => import('./views/OverviewView'),
  accounts: () => import('./components/WalletsHubView'),
  portfolio: () => import('./components/WalletsHubView'),
  investments: () => import('./views/InvestmentsView'),
  transactions: () => import('./views/TransactionsView'),
  recurring: () => import('./views/RecurringView'),
  budget: () => import('./views/BudgetView'),
  goals: () => import('./views/GoalsView'),
  receivables: () => import('./views/ReceivablesView'),
  insights: () => import('./views/InsightsView'),
  categories: () => import('./views/CategoriesView'),
  credit_cards: () => import('./views/CreditCardsView'),
  loans: () => import('./views/LoansView'),
  insurance: () => import('./views/InsuranceView'),
  forex: () => import('./views/ForexView'),
  settings: () => import('./views/SettingsView'),
};

const prefetchedTabs = new Set<NavTab>();
function prefetchTabChunk(tab: NavTab) {
  if (prefetchedTabs.has(tab)) return;
  const loader = TAB_PREFETCHERS[tab];
  if (!loader) return;
  prefetchedTabs.add(tab);
  void loader();
}

let quickEntryPrefetched = false;
function prefetchQuickEntry() {
  if (quickEntryPrefetched) return;
  quickEntryPrefetched = true;
  void import('./components/QuickEntryModal');
  void import('./components/TransactionModal');
}

const DesktopPrivacyButton: React.FC = React.memo(() => {
  const {privacyMode, togglePrivacyMode} = usePrivacyMode();
  return (
    <Tooltip
      label={privacyMode ? 'Show balances (H)' : 'Hide balances (H)'}
      side="bottom"
    >
      <button
        type="button"
        data-tour="privacy-toggle"
        onClick={() => {
          triggerHaptic('selection');
          void togglePrivacyMode();
        }}
        aria-label={privacyMode ? 'Show balances' : 'Hide balances'}
        className="inline-flex h-9 w-9 pointer-coarse:h-10 pointer-coarse:w-10 items-center justify-center rounded-full text-[#514E66] dark:text-[#9A9AA3] hover:bg-white dark:hover:bg-[#1B1B24] hover:text-[#1E1D26] dark:hover:text-[#F4F3FA] border border-transparent hover:border-[var(--border-subtle)]"
      >
        <span className="icon-morph-stack">
          <span data-hidden={privacyMode ? undefined : 'true'}>
            <EyeOff className="h-[18px] w-[18px]" />
          </span>
          <span data-hidden={privacyMode ? 'true' : undefined}>
            <Eye className="h-[18px] w-[18px]" />
          </span>
        </span>
      </button>
    </Tooltip>
  );
});

const DesktopBellButton: React.FC<{
  buttonRef: React.RefObject<HTMLButtonElement | null>;
  open: boolean;
  onToggle: () => void;
}> = React.memo(({buttonRef, open, onToggle}) => {
  const notificationAlertCount = useNotificationAlertCount();
  return (
    <Tooltip label="Notifications" side="bottom" disabled={open}>
      <button
        ref={buttonRef}
        type="button"
        data-tour="notifications-bell"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => {
          triggerHaptic('selection');
          onToggle();
        }}
        aria-label="Open notifications"
        className={`relative inline-flex h-9 w-9 pointer-coarse:h-10 pointer-coarse:w-10 items-center justify-center rounded-full border ${
          open
            ? 'bg-accent text-brand-ink border-brand-ink/20'
            : 'text-[#514E66] dark:text-[#9A9AA3] hover:bg-white dark:hover:bg-[#1B1B24] hover:text-[#1E1D26] dark:hover:text-[#F4F3FA] border-transparent hover:border-[var(--border-subtle)]'
        }`}
      >
        <Bell className="h-[18px] w-[18px]" />
        {notificationAlertCount > 0 && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-0.5 -right-0.5 flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-[#C96A5B] dark:bg-[#D17869] px-[3.5px] text-[9px] leading-none font-bold tabular-nums text-white ring-[1.5px] ring-[#F8F8FC] dark:ring-[#0B0B0D]"
          >
            {notificationAlertCount > 9 ? '9+' : notificationAlertCount}
          </span>
        )}
      </button>
    </Tooltip>
  );
});

const MobilePrivacyButton: React.FC = React.memo(() => {
  const {privacyMode, togglePrivacyMode} = usePrivacyMode();
  return (
    <button
      type="button"
      data-tour="mobile-privacy-toggle"
      onClick={() => {
        triggerHaptic('selection');
        void togglePrivacyMode();
      }}
      aria-label={privacyMode ? 'Show balances' : 'Hide balances'}
      className="flex h-11 w-11 items-center justify-center rounded-full text-[#4E5D6C] dark:text-[#B4ACC9] active:bg-[#EFEBFD] dark:active:bg-white/10"
    >
      <span className="icon-morph-stack">
        <span data-hidden={privacyMode ? undefined : 'true'}>
          <EyeOff className="h-[18px] w-[18px]" />
        </span>
        <span data-hidden={privacyMode ? 'true' : undefined}>
          <Eye className="h-[18px] w-[18px]" />
        </span>
      </span>
    </button>
  );
});

const MobileBellButton: React.FC<{onOpen: () => void}> = React.memo(({onOpen}) => {
  const notificationAlertCount = useNotificationAlertCount();
  return (
    <button
      type="button"
      data-tour="mobile-notifications-bell"
      onClick={() => {
        triggerHaptic('selection');
        onOpen();
      }}
      aria-label="Open notifications"
      className="relative flex h-11 w-11 items-center justify-center rounded-full text-[#4E5D6C] dark:text-[#B4ACC9] active:bg-[#EFEBFD] dark:active:bg-white/10"
    >
      <Bell className="h-[18px] w-[18px]" />
      {notificationAlertCount > 0 && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-0.5 -right-0.5 flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-[#C96A5B] dark:bg-[#D17869] px-[3.5px] text-[9px] leading-none font-semibold tabular-nums text-white ring-[1.5px] ring-[#F8F8FC] dark:ring-[#0B0B0D]"
        >
          {notificationAlertCount > 9 ? '9+' : notificationAlertCount}
        </span>
      )}
    </button>
  );
});

const MobileMoreDueDot: React.FC = React.memo(() => {
  const {recurringItems} = useFinanceLedger();
  const hasDueSoon = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() + 3);
    const cutoffISO = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(
      cutoff.getDate()
    ).padStart(2, '0')}`;
    return recurringItems.some(
      (item) => item.status === 'active' && item.nextDueDate <= cutoffISO
    );
  }, [recurringItems]);
  if (!hasDueSoon) return null;
  return (
    <span
      className="absolute -top-0.5 -right-1.5 h-2 w-2 rounded-full bg-[#C84050] ring-2 ring-white dark:ring-[#1C1438]"
      aria-hidden="true"
    />
  );
});

const MobileMoreToolBadge: React.FC<{tab: NavTab}> = React.memo(({tab}) => {
  const {recurringItems, receivables} = useFinanceLedger();
  const count = useMemo(() => {
    if (tab === 'recurring') {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() + 3);
      const cutoffISO = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(
        cutoff.getDate()
      ).padStart(2, '0')}`;
      return recurringItems.filter(
        (item) => item.status === 'active' && item.nextDueDate <= cutoffISO
      ).length;
    }
    if (tab === 'receivables') {
      return receivables.filter((r) => r.status === 'open').length;
    }
    return 0;
  }, [tab, recurringItems, receivables]);
  if (count <= 0) return null;
  if (tab === 'recurring') {
    return (
      <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#FCEEEF] dark:bg-[#3A1E24] px-1.5 text-[10px] font-semibold tabular-nums text-[#C84050] dark:text-[#F87D8A]">
        {count}
      </span>
    );
  }
  return (
    <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#E9F7F1] dark:bg-[#143428] px-1.5 text-[10px] font-semibold tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8]">
      {count}
    </span>
  );
});

const StakdShell: React.FC = () => {
  const {
    user,
    authLoading,
    dataLoading,
    profile,
    spaces,
    pendingInvite,
    autoDeductedNotices,
  } = useFinanceAuth();
  const {
    theme,
    activeSpaceId,
    togetherSpace,
    activeModules,
    usdToPhp,
  } = useFinanceUI();
  const {
    toggleTheme,
    togglePrivacyMode,
    setActiveSpace,
    joinTogetherSpace,
    dismissPendingInvite,
    completeOnboardingSetup,
    updatePreferences,
    deleteTransaction,
    dismissAutoDeductedNotice,
  } = useFinanceActions();
  const prefersReduced = useReducedMotion();

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [previousTab, setPreviousTab] = useState<NavTab>('overview');
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthKey());
  const [ledgerInitialSearch, setLedgerInitialSearch] = useState<string | null>(null);
  const sidebarModules = activeModules;

  // Modals & sheets
  const [quickEntryOpen, setQuickEntryOpen] = useState(false);
  const [quickEntryInstant, setQuickEntryInstant] = useState(false);
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [defaultTxType, setDefaultTxType] = useState<TransactionType>('expense');
  const [defaultTxToAccountId, setDefaultTxToAccountId] = useState<string | undefined>(undefined);
  const [defaultTxAmount, setDefaultTxAmount] = useState<number | undefined>(undefined);
  const [defaultTxCurrency, setDefaultTxCurrency] = useState<CurrencyCode | undefined>(undefined);

  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<BudgetCategory | null>(null);

  const [holdingModalOpen, setHoldingModalOpen] = useState(false);
  const [editingHolding, setEditingHolding] = useState<Holding | null>(null);
  const [defaultHoldingClass, setDefaultHoldingClass] = useState<AssetClass>('stocks');

  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [routineModalOpen, setRoutineModalOpen] = useState(false);
  const [paydaySplitOpen, setPaydaySplitOpen] = useState(false);
  const [reopenQuickEntryAfterRoutine, setReopenQuickEntryAfterRoutine] = useState(false);
  const [csvImportOpen, setCsvImportOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [trackMoreOpen, setTrackMoreOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStepIdx, setTourStepIdx] = useState(0);
  const [completedTourActions, setCompletedTourActions] = useState<TourActionType[]>([]);
  const [pausedTour, setPausedTour] = useState<{
    action: TourActionType;
    resumeStepIdx: number;
  } | null>(null);
  const wasPausedModalOpenRef = useRef(false);
  const [setupWizardOpen, setSetupWizardOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const desktopBellRef = useRef<HTMLButtonElement | null>(null);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [spaceSwitcherOpen, setSpaceSwitcherOpen] = useState(false);
  const toastedAutoDeductIdsRef = useRef<Set<string>>(new Set());

  // Warm only QuickEntryModal during idle time; other tabs prefetch on pointer intent
  useEffect(() => {
    if (!user) return;
    const warm = () => {
      void import('./components/QuickEntryModal');
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: {timeout: number}) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(warm, {timeout: 1800});
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(warm, 800);
    return () => window.clearTimeout(timer);
  }, [user]);

  // Open Quick Entry automatically when launched from a Daily Log Reminder notification (`/?quick-log=1`)
  useEffect(() => {
    if (!user || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('quick-log') === '1') {
      params.delete('quick-log');
      const nextSearch = params.toString();
      const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      try {
        window.history.replaceState({}, '', cleanUrl);
      } catch {
        // ignore history errors in restricted environments
      }
      setQuickEntryInstant(false);
      setQuickEntryOpen(true);
    }

    if (!('serviceWorker' in navigator)) return;
    const handleSwMessage = (event: MessageEvent) => {
      const data = event.data as {type?: string} | null;
      if (data?.type === 'STAKD_OPEN_QUICK_LOG') {
        setQuickEntryInstant(false);
        setQuickEntryOpen(true);
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, [user]);

  useEffect(() => {
    for (const notice of autoDeductedNotices) {
      if (toastedAutoDeductIdsRef.current.has(notice.id)) continue;
      toastedAutoDeductIdsRef.current.add(notice.id);
      const amtLabel = formatCurrency(notice.amount, notice.currency);
      toast.success(`Auto-deducted ${notice.title} (${amtLabel})`, {
        id: `auto-deduct-${notice.id}`,
        duration: 5000,
        action: {
          label: 'Undo',
          onClick: () => {
            void deleteTransaction(notice.tx).then(() => {
              dismissAutoDeductedNotice(notice.id);
              toast(`Undid ${notice.title}`);
            });
          },
        },
      });
      if (profile?.notificationPrefs?.autoDeduct !== false) {
        void sendLocalSystemNotification(
          `stakd · Auto-deducted ${notice.title}`,
          `${notice.type === 'income' ? '+' : '−'}${amtLabel} was logged automatically.`
        );
      }
    }
  }, [
    autoDeductedNotices,
    deleteTransaction,
    dismissAutoDeductedNotice,
    profile?.notificationPrefs?.autoDeduct,
  ]);
  const [joiningInvite, setJoiningInvite] = useState(false);
  const [inviteError, setInviteError] = useState('');
  const mobileHeaderRef = useRef<HTMLElement | null>(null);
  const tabScrollMapRef = useRef<Map<NavTab, number>>(new Map());
  const activeTabRef = useRef<NavTab>(activeTab);
  activeTabRef.current = activeTab;

  // Scroll-edge awareness via direct DOM attribute mutation (0 React re-renders on scroll)
  useEffect(() => {
    let lastScrolled: boolean | null = null;
    const onScroll = () => {
      const scrolled = window.scrollY > 8;
      if (scrolled === lastScrolled) return;
      lastScrolled = scrolled;
      if (mobileHeaderRef.current) {
        mobileHeaderRef.current.dataset.scrolled = scrolled ? 'true' : 'false';
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, {passive: true});
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Automatically trigger Interactive Tour as the default first-login walkthrough
  useEffect(() => {
    const userId = user?.uid ?? null;
    let alreadySeenLocally = false;
    if (userId) {
      try {
        alreadySeenLocally =
          window.localStorage.getItem(getInteractiveTourStorageKey(userId)) === '1';
      } catch {
        // ignore storage restrictions
      }
    }

    const shouldLaunch = shouldAutoLaunchInteractiveTour({
      authLoading,
      dataLoading,
      userId,
      nameConfirmed: profile?.nameConfirmed,
      onboardingComplete: profile?.onboardingComplete,
      alreadySeenLocally,
      search: window.location.search,
    });

    if (!shouldLaunch || !userId) return;

    try {
      window.localStorage.setItem(getInteractiveTourStorageKey(userId), '1');
    } catch {
      // ignore storage restrictions
    }

    const timer = window.setTimeout(() => {
      setPausedTour(null);
      setTourStepIdx(0);
      setTourOpen(true);
    }, 260);
    return () => window.clearTimeout(timer);
  }, [authLoading, dataLoading, user, profile]);

  // Auto-resume Interactive Tour as soon as the paused modal (Quick Entry, Account, Track More, etc.) closes
  useEffect(() => {
    if (!pausedTour) {
      wasPausedModalOpenRef.current = false;
      return;
    }

    const anyTourModalOpen =
      quickEntryOpen || txModalOpen || accountModalOpen || trackMoreOpen || paletteOpen;

    if (anyTourModalOpen) {
      wasPausedModalOpenRef.current = true;
      return;
    }

    if (!wasPausedModalOpenRef.current) return;
    wasPausedModalOpenRef.current = false;

    const nextIdx = pausedTour.resumeStepIdx;
    const timer = window.setTimeout(() => {
      setPausedTour(null);
      setTourStepIdx(nextIdx);
      setTourOpen(true);
    }, 180);

    return () => window.clearTimeout(timer);
  }, [pausedTour, quickEntryOpen, txModalOpen, accountModalOpen, trackMoreOpen, paletteOpen]);

  const navigateTo = useCallback((tab: NavTab) => {
    triggerHaptic('selection');
    const current = activeTabRef.current;
    if (tab === current) {
      window.scrollTo({top: 0, behavior: 'smooth'});
      return;
    }
    tabScrollMapRef.current.set(current, window.scrollY);
    if (!SECONDARY_MOBILE_TABS.has(current)) {
      setPreviousTab(current);
    }
    setActiveTab(tab);
    const savedY = tabScrollMapRef.current.get(tab) ?? 0;
    window.requestAnimationFrame(() => {
      window.scrollTo({top: savedY, behavior: 'instant' as ScrollBehavior});
    });
  }, []);

  const handleTogglePrivacy = useCallback(() => {
    triggerHaptic('selection');
    void togglePrivacyMode();
  }, [togglePrivacyMode]);

  const handleToggleTheme = useCallback(() => {
    triggerHaptic('selection');
    void toggleTheme();
  }, [toggleTheme]);

  const anyModalOpenRef = useRef(false);
  anyModalOpenRef.current =
    paletteOpen ||
    quickEntryOpen ||
    txModalOpen ||
    catModalOpen ||
    holdingModalOpen ||
    accountModalOpen ||
    csvImportOpen ||
    trackMoreOpen ||
    tourOpen ||
    setupWizardOpen ||
    notificationsOpen;

  // Global Cmd+K / Ctrl+K, N (Quick Entry), and H (Privacy Mode) shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
        return;
      }

      if (!e.metaKey && !e.ctrlKey && !e.altKey && !anyModalOpenRef.current) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName?.toLowerCase();
        const isEditable =
          tag === 'input' ||
          tag === 'textarea' ||
          tag === 'select' ||
          target?.isContentEditable;
        if (isEditable) return;

        const key = e.key.toLowerCase();
        if (key === 'n') {
          e.preventDefault();
          setQuickEntryInstant(true);
          setQuickEntryOpen(true);
        } else if (key === 'h') {
          e.preventDefault();
          void togglePrivacyMode();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePrivacyMode]);

  // Preload Quick Entry, Details Drawer, Activity, and Wallets chunks during idle time for 0ms click feel
  useEffect(() => {
    if (!user || dataLoading) return;
    const run = () => {
      prefetchQuickEntry();
      prefetchTabChunk('transactions');
      prefetchTabChunk('accounts');
    };
    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: {timeout: number}) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(run, {timeout: 1800});
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(run, 900);
    return () => window.clearTimeout(timer);
  }, [user, dataLoading]);

  const handleOpenSpaceSwitcher = useCallback(() => setSpaceSwitcherOpen(true), []);
  const handleOpenNotifications = useCallback(() => setNotificationsOpen((v) => !v), []);
  const handleOpenTrackMoreModal = useCallback(() => setTrackMoreOpen(true), []);
  const handleOpenCsvImport = useCallback(() => setCsvImportOpen(true), []);
  const handleOpenSetupWizard = useCallback(() => setSetupWizardOpen(true), []);
  const handleOpenPaydaySplit = useCallback(() => setPaydaySplitOpen(true), []);
  const handleOpenManageRoutines = useCallback(() => {
    setReopenQuickEntryAfterRoutine(false);
    setRoutineModalOpen(true);
  }, []);

  const tourStateRef = useRef({tourOpen, tourStepIdx});
  tourStateRef.current = {tourOpen, tourStepIdx};

  const handlePauseForTourAction = useCallback((type: TourActionType, currentIdx: number) => {
    setCompletedTourActions((prev) => (prev.includes(type) ? prev : [...prev, type]));
    const resumeIdx = Math.min(currentIdx + 1, LIVE_TOUR_STEPS.length - 1);
    setPausedTour({action: type, resumeStepIdx: resumeIdx});
    setTourOpen(false);
    if (type === 'quick-entry') {
      triggerHaptic('impact');
      setQuickEntryInstant(false);
      setQuickEntryOpen(true);
    } else if (type === 'add-account') {
      setAccountModalOpen(true);
    } else if (type === 'track-more') {
      setTrackMoreOpen(true);
    } else if (type === 'open-notifications') {
      setNotificationsOpen(true);
    } else if (type === 'command-palette') {
      setPaletteOpen(true);
    }
  }, []);

  const openQuickEntry = useCallback(() => {
    if (tourStateRef.current.tourOpen) {
      handlePauseForTourAction('quick-entry', tourStateRef.current.tourStepIdx);
      return;
    }
    triggerHaptic('impact');
    setQuickEntryInstant(false);
    setQuickEntryOpen(true);
  }, [handlePauseForTourAction]);

  const handleOpenCommandPalette = useCallback(() => {
    setPaletteOpen(true);
  }, []);

  const startTour = useCallback((stepId?: string) => {
    triggerHaptic('selection');
    setPausedTour(null);
    const idx = stepId ? LIVE_TOUR_STEPS.findIndex((s) => s.id === stepId) : 0;
    setTourStepIdx(idx >= 0 ? idx : 0);
    setTourOpen(true);
  }, []);

  const openManualTransaction = useCallback(() => {
    setEditingTx(null);
    setDefaultTxType('expense');
    setDefaultTxToAccountId(undefined);
    setDefaultTxAmount(undefined);
    setDefaultTxCurrency(undefined);
    setTxModalOpen(true);
  }, []);

  const openManualWithType = useCallback((type: TransactionType) => {
    setEditingTx(null);
    setDefaultTxType(type);
    setDefaultTxToAccountId(undefined);
    setDefaultTxAmount(undefined);
    setDefaultTxCurrency(undefined);
    setTxModalOpen(true);
  }, []);

  const [quickEntryTransferPreset, setQuickEntryTransferPreset] = useState<{
    toAccountId?: string;
    currency?: CurrencyCode;
  } | null>(null);

  const openTransferModal = useCallback(
    (preset?: {toAccountId?: string; amount?: number; currency?: CurrencyCode}) => {
      if (preset?.toAccountId) {
        setQuickEntryTransferPreset({
          toAccountId: preset.toAccountId,
          currency: preset.currency,
        });
        setQuickEntryInstant(false);
        setQuickEntryOpen(true);
        return;
      }
      setEditingTx(null);
      setDefaultTxType('transfer');
      setDefaultTxToAccountId(preset?.toAccountId);
      setDefaultTxAmount(preset?.amount);
      setDefaultTxCurrency(preset?.currency);
      setTxModalOpen(true);
    },
    []
  );

  const openEditTransaction = useCallback((tx: Transaction) => {
    setEditingTx(tx);
    setDefaultTxToAccountId(undefined);
    setDefaultTxAmount(undefined);
    setDefaultTxCurrency(undefined);
    setTxModalOpen(true);
  }, []);

  const handleFilterByMerchant = useCallback(
    (merchantName: string) => {
      setTxModalOpen(false);
      setLedgerInitialSearch(merchantName);
      navigateTo('transactions');
    },
    [navigateTo]
  );

  const openNewCategory = useCallback(() => {
    setEditingCat(null);
    setCatModalOpen(true);
  }, []);

  const openEditCategory = useCallback((cat: BudgetCategory) => {
    setEditingCat(cat);
    setCatModalOpen(true);
  }, []);

  const openNewHolding = useCallback((cls: AssetClass = 'stocks') => {
    setEditingHolding(null);
    setDefaultHoldingClass(cls);
    setHoldingModalOpen(true);
  }, []);

  const openEditHolding = useCallback((holding: Holding) => {
    setEditingHolding(holding);
    setDefaultHoldingClass(holding.assetClass);
    setHoldingModalOpen(true);
  }, []);

  if (authLoading) {
    return (
      <div className="min-h-[100svh] bg-[var(--surface-canvas)] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <StakdMark className="h-11 w-11" />
          <p className="text-sm font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
            Loading stakd…
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <Suspense
        fallback={
          <div className="min-h-[100svh] bg-[var(--surface-canvas)] flex items-center justify-center">
            <StakdMark className="h-11 w-11" />
          </div>
        }
      >
        <SignInView />
      </Suspense>
    );
  }

  const handleInlineTourAction = (type: TourActionType) => {
    setCompletedTourActions((prev) => (prev.includes(type) ? prev : [...prev, type]));
    if (type === 'toggle-privacy') {
      handleTogglePrivacy();
    } else if (type === 'toggle-theme') {
      handleToggleTheme();
    }
  };

  const resumeTourNow = () => {
    if (!pausedTour) return;
    triggerHaptic('selection');
    const nextIdx = pausedTour.resumeStepIdx;
    setQuickEntryOpen(false);
    setTxModalOpen(false);
    setAccountModalOpen(false);
    setTrackMoreOpen(false);
    setNotificationsOpen(false);
    setPaletteOpen(false);
    setPausedTour(null);
    setTourStepIdx(nextIdx);
    setTourOpen(true);
  };

  const endPausedTour = () => {
    triggerHaptic('selection');
    setPausedTour(null);
    if (profile && !profile.onboardingComplete) {
      void updatePreferences({onboardingComplete: true});
    }
  };

  const handleAcceptInvite = async () => {
    if (!pendingInvite) return;
    setJoiningInvite(true);
    setInviteError('');
    try {
      const res = await joinTogetherSpace(pendingInvite.spaceId, pendingInvite.code);
      if (!res.ok) {
        setInviteError(res.error || 'Could not join shared space.');
      }
    } finally {
      setJoiningInvite(false);
    }
  };

  const isWalletsTabActive = activeTab === 'accounts' || activeTab === 'portfolio';
  const isMobileMoreTabActive = SECONDARY_MOBILE_TABS.has(activeTab);
  const showMobileBackHeader = SECONDARY_MOBILE_TABS.has(activeTab);

  const alreadyInPendingSpace = Boolean(
    pendingInvite && spaces.some((s) => s.id === pendingInvite.spaceId)
  );

  return (
    <div className="min-h-[100svh] bg-[var(--surface-canvas)] text-[var(--text-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[80] focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-primary-foreground focus:shadow-lg"
      >
        Skip to main content
      </a>

      {/* Desktop Fixed 240px Always-Open Left Sidebar (>= 1024px) */}
      <DesktopSidebar
        activeTab={activeTab}
        isWalletsTabActive={isWalletsTabActive}
        togetherSpace={togetherSpace}
        theme={theme}
        activeModules={sidebarModules}
        userDisplayName={
          profile?.nameConfirmed !== false && profile?.displayName?.trim()
            ? profile.displayName.trim()
            : user?.displayName?.trim() || 'Account'
        }
        userSubtitle="Settings"
        onNavigate={navigateTo}
        onPrefetchTab={prefetchTabChunk}
        onPrefetchQuickEntry={prefetchQuickEntry}
        onOpenQuickEntry={openQuickEntry}
        onOpenSpaceSwitcher={handleOpenSpaceSwitcher}
        onToggleTheme={handleToggleTheme}
        onOpenTrackMore={handleOpenTrackMoreModal}
        onOpenCommandPalette={handleOpenCommandPalette}
      />

      <div ref={registerAppCanvas} className="app-canvas min-h-[100svh] lg:pl-[240px]">
      {/* Mobile Compact Sticky Top Bar (< 1024px): Mascot + Space Switcher (or Back) on Left; Plain Privacy Eye + Bell on Right */}
      <header
        ref={mobileHeaderRef}
        data-scrolled="false"
        className="lg:hidden sticky top-0 z-30 pt-safe glass-chrome-top"
      >
        <div className="h-[52px] px-safe flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {showMobileBackHeader ? (
              <button
                type="button"
                onClick={() => navigateTo(SECONDARY_MOBILE_TABS.has(previousTab) ? 'overview' : previousTab)}
                aria-label="Go back"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl pr-2 text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]"
              >
                <ArrowLeft className="h-4.5 w-4.5 shrink-0 text-brand-ink" />
                <span className="truncate font-display">{PAGE_TITLES[activeTab]}</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (activeTab !== 'overview') navigateTo('overview');
                    else window.scrollTo({top: 0, behavior: 'smooth'});
                  }}
                  aria-label="Go to Overview"
                  className="flex items-center gap-1.5 shrink-0 active:opacity-80"
                >
                  <StakdMark className="h-7 w-7 shrink-0" />
                  <span className="text-[9px] font-medium lowercase tracking-[0.04em] text-[#7A778C] dark:text-[#8E8C9B]">
                    beta
                  </span>
                </button>
                <button
                  type="button"
                  title={togetherSpace ? togetherSpace.name : 'Personal (Just Me)'}
                  onClick={() => {
                    triggerHaptic('selection');
                    setSpaceSwitcherOpen(true);
                  }}
                  aria-label="Switch space"
                  className="glass-pill-chip inline-flex min-h-[40px] min-w-0 max-w-full sm:max-w-[196px] overflow-hidden items-center gap-1.5 rounded-full px-2.5 sm:px-3 text-xs font-semibold text-[#34364A] dark:text-[#E5E3F5]"
                >
                  {togetherSpace ? (
                    <Users className="h-3.5 w-3.5 shrink-0 text-brand-ink" />
                  ) : (
                    <User className="h-3.5 w-3.5 shrink-0 text-brand-ink" />
                  )}
                  <span className="truncate">{togetherSpace ? togetherSpace.name : 'Personal'}</span>
                  <ChevronDown className="h-3 w-3 shrink-0 opacity-70" />
                </button>
              </>
            )}
          </div>

          <div className="flex items-center gap-1 pr-0.5 shrink-0">
            <MobilePrivacyButton />
            <MobileBellButton onOpen={handleOpenNotifications} />
          </div>
        </div>
      </header>

      {/* Main Content Canvas (Wide 1380px desktop container; generous mobile bottom padding clear of dock & Safari bar) */}
      <div>
        <main
          id="main-content"
          tabIndex={-1}
          className={`mx-auto pl-[max(1rem,env(safe-area-inset-left,0px))] pr-[max(1rem,env(safe-area-inset-right,0px))] sm:pl-[max(1.5rem,env(safe-area-inset-left,0px))] sm:pr-[max(1.5rem,env(safe-area-inset-right,0px))] lg:px-8 pt-4 pb-[calc(112px+env(safe-area-inset-bottom,0px))] lg:pt-6 lg:pb-8 focus:outline-none ${
            activeTab === 'transactions' ? 'max-w-[1440px]' : 'max-w-[1380px]'
          }`}
        >
          {/* Desktop Top-Right Utility Slot: Privacy Eye + Notifications Bell (aligned with view container) */}
          <div
            data-desktop-header-utilities
            className={`hidden lg:flex items-center justify-end gap-1 ${
              activeTab === 'settings' ? 'max-w-3xl mx-auto ' : ''
            }${activeTab === 'overview' ? '-mb-9 relative z-20' : 'mb-2'}`}
          >
            <DesktopPrivacyButton />
            <DesktopBellButton
              buttonRef={desktopBellRef}
              open={notificationsOpen}
              onToggle={handleOpenNotifications}
            />
          </div>

          {/* Pending Shared Space Invite Banner */}
          <AnimatePresence initial={false}>
            {pendingInvite && !alreadyInPendingSpace && (
              <motion.div
                key="pending-invite-banner"
                initial={prefersReduced ? {opacity: 0} : {opacity: 0, y: -6, scale: 0.98}}
                animate={prefersReduced ? {opacity: 1} : {opacity: 1, y: 0, scale: 1}}
                exit={prefersReduced ? {opacity: 0} : {opacity: 0, y: -6, scale: 0.98}}
                transition={{
                  duration: prefersReduced ? 0.16 : 0.22,
                  ease: MOTION_EASINGS.easeOut,
                }}
                className="overflow-hidden"
              >
                <div className="mb-6 rounded-3xl bg-[#E6E6FA] dark:bg-[#21203B] border border-[#DDD5FE] dark:border-[#372B63] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <Users className="h-5 w-5 shrink-0 text-brand-ink mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                        You were invited to a shared space
                      </p>
                      <p className="text-xs text-[#4B3F7D] dark:text-[#D4D4FC]">
                        Join to collaborate on shared accounts, goals, bills &amp; expenses while keeping personal accounts private.
                      </p>
                      {inviteError && (
                        <p className="mt-1 text-xs font-medium text-[#C84050] dark:text-[#F87D8A]">
                          {inviteError}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={dismissPendingInvite}
                      className="min-h-[40px] rounded-xl px-3 text-xs font-medium text-[#534585] dark:text-[#D4D4FC]"
                    >
                      Dismiss
                    </button>
                    <button
                      type="button"
                      disabled={joiningInvite}
                      onClick={handleAcceptInvite}
                      className="btn-primary min-h-[40px] rounded-xl px-4 text-xs font-medium"
                    >
                      {joiningInvite ? 'Joining…' : 'Join Space'}
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {!VIEWS_WITH_SELF_HEADER.has(activeTab) && (
            <div className="hidden lg:flex items-center justify-between gap-6 mb-6">
              <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-[#111820] dark:text-[#F1F5F9]">
                {PAGE_TITLES[activeTab]}
              </h1>
            </div>
          )}

          {dataLoading ? (
            <WorkspaceSkeleton tab={activeTab} />
          ) : (
            <Suspense fallback={<WorkspaceSkeleton tab={activeTab} />}>
              <div key={isWalletsTabActive ? 'wallets' : activeTab}>
                {activeTab === 'overview' && (
                  <OverviewView
                    selectedMonth={selectedMonth}
                    onChangeMonth={setSelectedMonth}
                    onNavigate={navigateTo}
                    onOpenAddTransaction={openQuickEntry}
                    onOpenManualWithType={openManualWithType}
                    onOpenTransfer={openTransferModal}
                    onEditTransaction={openEditTransaction}
                    onOpenAddHolding={openNewHolding}
                    onOpenPaydaySplit={handleOpenPaydaySplit}
                    onOpenManageRoutines={handleOpenManageRoutines}
                    onStartTour={startTour}
                  />
                )}
                {(activeTab === 'accounts' || activeTab === 'portfolio') && (
                  <WalletsHubView
                    subTab={activeTab === 'portfolio' ? 'portfolio' : 'accounts'}
                    onChangeSubTab={navigateTo}
                    onOpenTransfer={openTransferModal}
                    onNavigate={navigateTo}
                    onOpenAddHolding={openNewHolding}
                    onEditHolding={openEditHolding}
                  />
                )}
                {activeTab === 'investments' && (
                  <InvestmentsView
                    onOpenAddPosition={openNewHolding}
                    onEditPosition={openEditHolding}
                  />
                )}
                {activeTab === 'budget' && (
                  <BudgetView
                    selectedMonth={selectedMonth}
                    onChangeMonth={setSelectedMonth}
                    onOpenAddCategory={openNewCategory}
                    onEditCategory={openEditCategory}
                    onOpenAddTransaction={openQuickEntry}
                    onEditTransaction={openEditTransaction}
                  />
                )}
                {activeTab === 'goals' && <GoalsView />}
                {activeTab === 'receivables' && <ReceivablesView />}
                {activeTab === 'transactions' && (
                  <TransactionsView
                    onOpenQuickEntry={openQuickEntry}
                    onOpenCsvImport={handleOpenCsvImport}
                    initialSearchQuery={ledgerInitialSearch ?? undefined}
                    onConsumedInitialSearch={() => setLedgerInitialSearch(null)}
                  />
                )}
                {activeTab === 'recurring' && (
                  <RecurringView
                    onOpenManageRoutines={handleOpenManageRoutines}
                  />
                )}
                {activeTab === 'insights' && <InsightsView />}
                {activeTab === 'categories' && <CategoriesView />}
                {activeTab === 'credit_cards' && <CreditCardsView />}
                {activeTab === 'loans' && <LoansView />}
                {activeTab === 'insurance' && <InsuranceView />}
                {activeTab === 'forex' && <ForexView />}
                {activeTab === 'settings' && (
                  <SettingsView
                    onOpenTrackMore={handleOpenTrackMoreModal}
                    onOpenCsvImport={handleOpenCsvImport}
                    onOpenSetupWizard={handleOpenSetupWizard}
                    onOpenManageRoutines={handleOpenManageRoutines}
                    onOpenPaydaySplit={handleOpenPaydaySplit}
                    onStartTour={startTour}
                  />
                )}
              </div>
            </Suspense>
          )}
        </main>
      </div>
      </div>

      {/* Mobile Floating Oblong Split Dock: 4-Tab Frosted Capsule + Detached Circular Quick-Add */}
      <div
        aria-hidden="true"
        className="lg:hidden pointer-events-none fixed inset-x-0 bottom-0 z-30 h-[calc(5.75rem+env(safe-area-inset-bottom,0px))] glass-dock-scrim"
      />
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden pointer-events-none fixed inset-x-0 bottom-0 z-40 pl-[max(1rem,env(safe-area-inset-left,0px))] pr-[max(1rem,env(safe-area-inset-right,0px))] pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] pt-2"
      >
        <div className="mx-auto flex max-w-md items-center gap-2.5">
          {/* Floating Frosted Capsule (Home · Wallets · Activity · More) */}
          <div className="pointer-events-auto glass-dock-pill flex-1 grid grid-cols-4 items-center h-[56px] rounded-full p-1">
            {[
              {key: 'overview' as NavTab, label: 'Home', icon: Home, active: activeTab === 'overview'},
              {key: 'accounts' as NavTab, label: 'Wallets', icon: Wallet, active: isWalletsTabActive},
              {
                key: 'transactions' as NavTab,
                label: 'Activity',
                icon: ArrowLeftRight,
                active: activeTab === 'transactions',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  data-tour={`mobile-nav-${item.key}`}
                  onPointerDown={() => prefetchTabChunk(item.key)}
                  onClick={() => navigateTo(item.key)}
                  aria-current={item.active ? 'page' : undefined}
                  className={`no-press relative flex flex-col items-center justify-center gap-0.5 h-full rounded-full border ${
                    item.active
                      ? 'border-transparent bg-accent text-brand-ink dark:bg-[#9B87F5]/[0.16] dark:text-[#D6CBFF] dark:border-[#C4B5FD]/30'
                      : 'border-transparent text-[#5A6978] dark:text-[#A99EC9]'
                  }`}
                >
                  <Icon
                    className="relative z-10 h-[18px] w-[18px]"
                    weight={item.active ? 'fill' : 'regular'}
                  />
                  <span className="relative z-10 text-[10px] font-semibold tracking-[0.01em] leading-none">
                    {item.label}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              data-tour="mobile-nav-more"
              onClick={() => {
                triggerHaptic('selection');
                setMobileMoreOpen(true);
              }}
              aria-expanded={mobileMoreOpen}
              aria-label="More"
              className={`no-press relative flex flex-col items-center justify-center gap-0.5 h-full rounded-full border focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-ink/40 ${
                isMobileMoreTabActive
                  ? 'border-transparent bg-accent text-brand-ink dark:bg-[#9B87F5]/[0.16] dark:text-[#D6CBFF] dark:border-[#C4B5FD]/30'
                  : 'border-transparent text-[#5A6978] dark:text-[#A99EC9]'
              }`}
            >
              <span className="relative z-10 flex items-center justify-center">
                <LayoutGrid
                  className="h-[18px] w-[18px]"
                  weight={isMobileMoreTabActive ? 'fill' : 'regular'}
                />
                <MobileMoreDueDot />
              </span>
              <span className="relative z-10 text-[10px] font-semibold tracking-[0.01em] leading-none">
                More
              </span>
            </button>
          </div>

          {/* Detached Circular Quick-Add Transaction Trigger (Soft Charcoal Light / Soft Lilac Dark) */}
          <button
            type="button"
            data-trigger="quick-entry"
            data-tour="mobile-quick-entry"
            onClick={openQuickEntry}
            aria-label="New transaction"
            className="pointer-events-auto glass-fab flex h-[56px] w-[56px] shrink-0 items-center justify-center rounded-full"
          >
            <Plus className="h-5 w-5" weight="bold" />
          </button>
        </div>
      </nav>

      {/* More Sheet (Mobile Bottom Sheet + Desktop More Hub) */}
      <SheetModal
        open={mobileMoreOpen}
        onClose={() => setMobileMoreOpen(false)}
        title="Plan & Tools"
        subtitle={`USD/PHP ₱${usdToPhp.toFixed(2)} · ${togetherSpace ? togetherSpace.name : 'Personal'}`}
        maxWidthClass="sm:max-w-[540px] md:max-w-[540px] md:mx-auto"
      >
        {mobileMoreOpen && (
        <div className="space-y-4">
          {/* Active Space Switcher (Always includes Personal (Just Me) first!) */}
          {spaces.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#738291] dark:text-[#9A9AA3]">
                Active Space
              </p>
              {spaces.length > 3 ? (
                <SelectDropdown
                  ariaLabel="Active shared space"
                  value={togetherSpace ? activeSpaceId : 'mine'}
                  onChange={(val) => {
                    void setActiveSpace(val);
                    toast(
                      val === 'mine'
                        ? 'Switched to Personal (Just Me)'
                        : `Switched to ${spaces.find((s) => s.id === val)?.name ?? 'Shared space'}`
                    );
                  }}
                  leadingIcon={
                    togetherSpace ? (
                      <Users className="h-3.5 w-3.5 text-brand-ink" />
                    ) : (
                      <User className="h-3.5 w-3.5 text-brand-ink" />
                    )
                  }
                  searchable
                  searchPlaceholder="Search spaces…"
                  options={[
                    {value: 'mine', label: 'Personal (Just Me)'},
                    ...spaces.map((sp) => ({
                      value: sp.id,
                      label: sp.name,
                    })),
                  ]}
                />
              ) : (
                <div className="mobile-h-scroll flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      void setActiveSpace('mine');
                      toast('Switched to Personal (Just Me)');
                    }}
                    className={`inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-2xl border px-3.5 text-xs font-medium transition whitespace-nowrap ${
                      !togetherSpace
                        ? 'border-brand-ink bg-accent text-brand-ink'
                        : 'border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] text-[#4E5D6C] dark:text-[#9AA8B6]'
                    }`}
                  >
                    <User className="h-3.5 w-3.5 shrink-0" />
                    <span>Personal (Just Me)</span>
                  </button>
                  {spaces.map((sp) => {
                    const isSelected = Boolean(togetherSpace && sp.id === activeSpaceId);
                    return (
                      <button
                        key={sp.id}
                        type="button"
                        title={sp.name}
                        onClick={() => {
                          void setActiveSpace(sp.id);
                          toast(`Switched to ${sp.name}`);
                        }}
                        className={`inline-flex min-h-[42px] max-w-[220px] shrink-0 items-center gap-2 rounded-2xl border px-3.5 text-xs font-medium transition whitespace-nowrap ${
                          isSelected
                            ? 'border-brand-ink bg-accent text-brand-ink'
                            : 'border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] text-[#4E5D6C] dark:text-[#9AA8B6]'
                        }`}
                      >
                        <Users className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{sp.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Plan & Tools Symmetrical 3x2 Grid (6 items, zero orphan slot) */}
          <div className="space-y-2">
            <div data-plan-tools-grid className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {PLAN_AND_TOOLS_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onPointerDown={() => prefetchTabChunk(item.key)}
                    onClick={() => {
                      navigateTo(item.key);
                      setMobileMoreOpen(false);
                    }}
                    className={`min-h-[50px] flex items-center justify-between gap-1.5 sm:gap-2 rounded-2xl px-3 text-xs sm:text-sm font-medium transition ${
                      active
                        ? 'bg-accent text-brand-ink border border-brand-ink/22 dark:bg-[#9B87F5]/[0.16] dark:text-[#D6CBFF] dark:border-[#C4B5FD]/30'
                        : 'bg-[#F7F7FA] dark:bg-[#141417] text-[#111820] dark:text-[#F1F5F9] border border-[#15102A]/[0.06] dark:border-white/[0.09]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Icon className="h-4 w-4 shrink-0 text-brand-ink" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {(item.key === 'recurring' || item.key === 'receivables') && (
                      <MobileMoreToolBadge tab={item.key} />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Track More Modules */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F]">Track More</p>
              <button
                type="button"
                onClick={() => {
                  setMobileMoreOpen(false);
                  setTrackMoreOpen(true);
                }}
                className="min-h-[36px] px-1 text-xs font-medium text-brand-ink hover:underline"
              >
                Manage
              </button>
            </div>
            {sidebarModules.length > 0 ? (
              <div className="grid grid-cols-2 gap-2">
                {sidebarModules.map((modKey) => {
                  const meta = MODULE_NAV_META[modKey];
                  const Icon = meta.icon;
                  const active = activeTab === modKey;
                  return (
                    <button
                      key={modKey}
                      type="button"
                      onClick={() => {
                        navigateTo(modKey);
                        setMobileMoreOpen(false);
                      }}
                      className={`min-h-[48px] flex items-center gap-2 rounded-2xl px-3 text-xs sm:text-sm font-medium transition ${
                        active
                          ? 'bg-accent text-brand-ink border border-brand-ink/22 dark:bg-[#9B87F5]/[0.16] dark:text-[#D6CBFF] dark:border-[#C4B5FD]/30'
                          : 'bg-[#F7F7FA] dark:bg-[#141417] text-[#111820] dark:text-[#F1F5F9] border border-[#15102A]/[0.06] dark:border-white/[0.09]'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0 text-brand-ink" />
                      <span className="truncate">{meta.label}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileMoreOpen(false);
                  setTrackMoreOpen(true);
                }}
                className="w-full min-h-[46px] flex items-center gap-2.5 rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] px-3.5 text-sm font-medium text-brand-ink transition"
              >
                <Plus className="h-4 w-4" />
                <span>Add Portfolio, Cards, Loans, Insurance or Forex</span>
              </button>
            )}
          </div>

          {/* Quick Preferences + Settings */}
          <div className="pt-2 border-t border-[#15102A]/[0.06] dark:border-white/[0.06] space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleToggleTheme}
                className="min-h-[48px] flex items-center justify-center gap-2 rounded-2xl bg-[#F7F7FA] dark:bg-[#0E0E11] border border-[#15102A]/[0.05] dark:border-white/[0.06] px-3 text-xs font-medium text-[#111820] dark:text-[#F1F5F9]"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  navigateTo('settings');
                  setMobileMoreOpen(false);
                }}
                className={`min-h-[48px] flex items-center justify-center gap-2 rounded-2xl px-3 text-xs font-medium transition ${
                  activeTab === 'settings'
                    ? 'bg-accent text-brand-ink'
                    : 'bg-[#F7F7FA] dark:bg-[#0E0E11] border border-[#15102A]/[0.05] dark:border-white/[0.06] text-[#111820] dark:text-[#F1F5F9]'
                }`}
              >
                <Settings className="h-4 w-4" />
                <span>Settings</span>
              </button>
            </div>
          </div>
        </div>
        )}
      </SheetModal>

      {/* Quick Space Switcher Sheet (Always includes Personal (Just Me) first!) */}
      <SheetModal
        open={spaceSwitcherOpen}
        onClose={() => setSpaceSwitcherOpen(false)}
        title="Switch Space"
        subtitle="Jump between your personal finances and any shared space"
      >
        {spaceSwitcherOpen && (
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => {
              void setActiveSpace('mine');
              setSpaceSwitcherOpen(false);
              toast('Switched to Personal (Just Me)');
            }}
            className={`no-press w-full min-h-[52px] flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition ${
              !togetherSpace
                ? 'border-brand-ink bg-accent text-brand-ink'
                : 'border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] text-[#111820] dark:text-[#F1F5F9]'
            }`}
          >
            <span className="flex items-center gap-3 min-w-0">
              <User className="h-4 w-4 shrink-0" />
              <span className="min-w-0">
                <span className="block text-sm font-semibold truncate">Personal (Just Me)</span>
                <span className="block text-[11px] opacity-75 truncate">
                  Personal accounts, budgets &amp; ledger only
                </span>
              </span>
            </span>
            {!togetherSpace && <Check className="h-4 w-4 shrink-0" />}
          </button>

            {spaces.map((sp) => {
              const isSelected = Boolean(togetherSpace && sp.id === activeSpaceId);
              return (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => {
                    void setActiveSpace(sp.id);
                    setSpaceSwitcherOpen(false);
                    toast(`Switched to ${sp.name}`);
                  }}
                  className={`no-press w-full min-h-[52px] flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition ${
                    isSelected
                      ? 'border-brand-ink bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
                      : 'border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] text-[#111820] dark:text-[#F1F5F9]'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Users className="h-4 w-4 shrink-0" />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold truncate">{sp.name}</span>
                      <span className="block text-[11px] opacity-75 truncate">Shared space</span>
                    </span>
                  </span>
                  {isSelected && <Check className="h-4 w-4 shrink-0" />}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => {
                setSpaceSwitcherOpen(false);
                navigateTo('settings');
              }}
              className="mt-2 w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] px-4 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F7F7FA] dark:hover:bg-[#1C1C21] transition"
            >
              <Settings className="h-3.5 w-3.5" />
              {spaces.length > 0 ? 'Manage spaces & invites' : 'Create or join a shared space'}
            </button>
          </div>
        )}
        </SheetModal>

        {/* Modals / Mobile Bottom Sheets */}
        <LazyModalGate open={quickEntryOpen}>
          <QuickEntryModal
            open={quickEntryOpen}
            instant={quickEntryInstant}
            defaultTransferToAccountId={quickEntryTransferPreset?.toAccountId}
            defaultCurrency={quickEntryTransferPreset?.currency}
            onClose={() => {
              setQuickEntryOpen(false);
              setQuickEntryTransferPreset(null);
            }}
            onOpenManualForm={openManualTransaction}
            onOpenManageRoutines={() => {
              setQuickEntryOpen(false);
              setReopenQuickEntryAfterRoutine(true);
              setRoutineModalOpen(true);
            }}
          />
        </LazyModalGate>
        <LazyModalGate open={routineModalOpen}>
          <RoutineModal
            open={routineModalOpen}
            onLogged={() => {
              setReopenQuickEntryAfterRoutine(false);
              setRoutineModalOpen(false);
            }}
            onClose={() => {
              setRoutineModalOpen(false);
              if (reopenQuickEntryAfterRoutine) {
                setReopenQuickEntryAfterRoutine(false);
                setQuickEntryInstant(true);
                setQuickEntryOpen(true);
              }
            }}
          />
        </LazyModalGate>
        <LazyModalGate open={paydaySplitOpen}>
          <PaydaySplitModal
            open={paydaySplitOpen}
            onClose={() => setPaydaySplitOpen(false)}
          />
        </LazyModalGate>
        <LazyModalGate open={txModalOpen}>
          <TransactionModal
            open={txModalOpen}
            editing={editingTx}
            defaultMonthKey={selectedMonth}
            defaultType={defaultTxType}
            defaultToAccountId={defaultTxToAccountId}
            defaultAmount={defaultTxAmount}
            defaultCurrency={defaultTxCurrency}
            onFilterByMerchant={handleFilterByMerchant}
            onClose={() => setTxModalOpen(false)}
          />
        </LazyModalGate>
        <LazyModalGate open={catModalOpen}>
          <CategoryModal
            open={catModalOpen}
            editing={editingCat}
            onClose={() => setCatModalOpen(false)}
          />
        </LazyModalGate>
        <LazyModalGate open={holdingModalOpen}>
          <HoldingModal
            open={holdingModalOpen}
            editing={editingHolding}
            defaultAssetClass={defaultHoldingClass}
            onClose={() => setHoldingModalOpen(false)}
          />
        </LazyModalGate>
        <LazyModalGate open={accountModalOpen}>
          <AccountModal
            open={accountModalOpen}
            editing={null}
            onClose={() => setAccountModalOpen(false)}
          />
        </LazyModalGate>
        <LazyModalGate open={paletteOpen}>
          <CommandPaletteModal
            open={paletteOpen}
            instant
            onClose={() => setPaletteOpen(false)}
            onNavigate={navigateTo}
            onAddTransaction={openQuickEntry}
            onAddAccount={() => setAccountModalOpen(true)}
            onOpenTrackMore={() => setTrackMoreOpen(true)}
            onOpenCsvImport={() => setCsvImportOpen(true)}
            onStartTour={() => startTour()}
          />
        </LazyModalGate>
        <LazyModalGate open={csvImportOpen}>
          <CsvImportModal
            open={csvImportOpen}
            onClose={() => setCsvImportOpen(false)}
            onViewTransactions={() => {
              setCsvImportOpen(false);
              navigateTo('transactions');
            }}
          />
        </LazyModalGate>
        <LazyModalGate open={trackMoreOpen}>
          <TrackMoreModal
            open={trackMoreOpen}
            onClose={() => setTrackMoreOpen(false)}
            onNavigate={navigateTo}
          />
        </LazyModalGate>
        <LazyModalGate open={tourOpen}>
          <GuidedTourOverlay
            open={tourOpen}
            stepIndex={tourStepIdx}
            completedActions={completedTourActions}
            onStepIndexChange={setTourStepIdx}
            onClose={() => {
              setTourOpen(false);
              setPausedTour(null);
              if (profile && !profile.onboardingComplete) {
                void updatePreferences({onboardingComplete: true});
              }
            }}
            onNavigate={navigateTo}
            onPauseForAction={handlePauseForTourAction}
            onInlineAction={handleInlineTourAction}
          />
        </LazyModalGate>

        <AnimatePresence>
          {pausedTour && !tourOpen && (
            <motion.div
              key="paused-tour-pill"
              initial={prefersReduced ? {opacity: 0} : {opacity: 0, y: -12, scale: 0.95}}
              animate={prefersReduced ? {opacity: 1} : {opacity: 1, y: 0, scale: 1}}
              exit={prefersReduced ? {opacity: 0} : {opacity: 0, y: -10, scale: 0.95}}
              transition={
                prefersReduced
                  ? {duration: 0.16, ease: MOTION_EASINGS.easeOut}
                  : FLUID_SPRINGS.disclosure
              }
              style={{transformOrigin: 'top center'}}
              className="fixed top-[calc(0.75rem+env(safe-area-inset-top,0px))] left-1/2 -translate-x-1/2 z-[75] flex items-center gap-2.5 rounded-full border border-brand-ink/25 bg-white/95 dark:bg-[#141417]/95 backdrop-blur-md px-3.5 py-2 shadow-[0_14px_34px_-8px_rgba(20,14,48,0.32)]"
            >
              <Compass className="h-4 w-4 text-brand-ink shrink-0" />
              <span className="text-xs font-medium text-[#141224] dark:text-[#F3F2FA] whitespace-nowrap">
                Tour paused · Next: Step {pausedTour.resumeStepIdx + 1} of {LIVE_TOUR_STEPS.length}
              </span>
              <button
                type="button"
                onClick={resumeTourNow}
                className="btn-primary inline-flex min-h-[28px] items-center gap-1 rounded-full px-3 text-[11px] font-semibold whitespace-nowrap"
              >
                <span>Continue</span>
                <ArrowRight className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={endPausedTour}
                className="rounded-full px-2 py-1 text-[11px] font-medium text-[#76728C] hover:text-[#141224] dark:hover:text-white transition"
              >
                End
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <LazyModalGate
          open={Boolean(
            setupWizardOpen ||
              (user && !authLoading && !dataLoading && profile && profile.nameConfirmed !== true)
          )}
        >
          <WelcomeNameModal
            open={Boolean(
              setupWizardOpen ||
                (user && !authLoading && !dataLoading && profile && profile.nameConfirmed !== true)
            )}
            canDismiss={setupWizardOpen && profile?.nameConfirmed === true}
            onClose={() => setSetupWizardOpen(false)}
            suggestedGoogleName={user?.displayName}
            initialName={profile?.nameConfirmed ? profile.displayName : ''}
            initialCurrency={profile?.currency ?? 'PHP'}
            initialPaydaySchedule={profile?.paydaySchedule}
            initialEnabledModules={profile?.enabledModules}
            initialCommuteStyle={profile?.commuteStyle}
            onSubmit={async ({openQuickEntryAfter, ...setupInput}) => {
              if (user) {
                try {
                  window.localStorage.setItem(getInteractiveTourStorageKey(user.uid), '1');
                } catch {
                  // ignore storage restrictions
                }
              }
              setSetupWizardOpen(false);
              void completeOnboardingSetup(setupInput);
              triggerHaptic('success');
              toast.success(`Welcome to stakd, ${getFirstName(setupInput.displayName)}!`);
              if (openQuickEntryAfter) {
                openQuickEntry();
              }
            }}
          />
        </LazyModalGate>

        <NotificationsSheet
          open={notificationsOpen}
          desktopAnchorRef={desktopBellRef}
          onClose={() => setNotificationsOpen(false)}
          onNavigate={navigateTo}
        />

        <OfflineIndicator />
      </div>
    );
};

const ICON_CONTEXT_VALUE = {weight: 'regular' as const};
const MOBILE_SWIPE_DIRECTIONS: ('top' | 'right' | 'bottom' | 'left')[] = ['top', 'left', 'right'];
const DESKTOP_SWIPE_DIRECTIONS: ('top' | 'right' | 'bottom' | 'left')[] = ['bottom', 'right'];
const DESKTOP_TOASTER_OFFSET = {bottom: 24, right: 24} as const;
const TABLET_TOP_TOASTER_OFFSET = {
  top: 'calc(env(safe-area-inset-top, 0px) + 16px)',
} as const;
const MOBILE_TOASTER_OFFSET = {
  top: 'calc(env(safe-area-inset-top, 0px) + 12px)',
  left: 16,
  right: 16,
} as const;
const TOASTER_ROOT_STYLE: React.CSSProperties = {zIndex: 10020};
const TOASTER_ICONS = {
  success: <CheckCircle2 className="h-4 w-4 text-[var(--cf-pos)]" weight="fill" />,
  error: <AlertCircle className="h-4 w-4 text-[var(--cf-neg)]" weight="fill" />,
  warning: <AlertCircle className="h-4 w-4 text-[var(--cf-warn)]" weight="fill" />,
  info: <Info className="h-4 w-4 text-[var(--brand-ink)]" weight="fill" />,
};

const RootToaster: React.FC = () => {
  const {theme} = useFinanceUI();
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return (
    <Toaster
      className="stakd-toaster"
      theme={theme}
      richColors={false}
      position={isDesktop ? 'bottom-right' : 'top-center'}
      swipeDirections={isDesktop ? DESKTOP_SWIPE_DIRECTIONS : MOBILE_SWIPE_DIRECTIONS}
      offset={isDesktop ? DESKTOP_TOASTER_OFFSET : TABLET_TOP_TOASTER_OFFSET}
      mobileOffset={MOBILE_TOASTER_OFFSET}
      visibleToasts={3}
      gap={10}
      expand={false}
      closeButton={false}
      icons={TOASTER_ICONS}
      style={TOASTER_ROOT_STYLE}
    />
  );
};

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <IconContext.Provider value={ICON_CONTEXT_VALUE}>
        <ErrorBoundary>
          <FinanceProvider>
            <StakdShell />
            <RootToaster />
          </FinanceProvider>
        </ErrorBoundary>
      </IconContext.Provider>
    </MotionConfig>
  );
}
