import React, {lazy, Suspense, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Banknote,
  BarChart3,
  Bell,
  Check,
  ChevronDown,
  Compass,
  CreditCard,
  Eye,
  EyeOff,
  Globe2,
  Home,
  IconContext,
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
import {StakdMark} from './components/CategoryIcon';
import {ErrorBoundary} from './components/ErrorBoundary';
import {NotificationsSheet, useNotificationAlertCount} from './components/NotificationsSheet';
import {OfflineIndicator} from './components/PWAInstallButton';
import {SelectDropdown} from './components/SelectDropdown';
import {SheetModal} from './components/SheetModal';
import {AnimatePresence, motion, MotionConfig, useReducedMotion} from 'motion/react';
import {FinanceProvider, useFinance} from './context/FinanceContext';
import {ToastProvider, useToast} from './context/ToastContext';
import {FLUID_SPRINGS, MOTION_EASINGS, registerAppCanvas} from './lib/fluidPhysics';
import {formatCurrency, getCurrentMonthKey} from './lib/format';
import {triggerHaptic} from './lib/haptics';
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
import {SignInView} from './views/SignInView';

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
const StakdDesignLab = lazy(() =>
  import('./design-lab/StakdDesignLab').then((m) => ({default: m.StakdDesignLab}))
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
  overview: 'Home',
  portfolio: 'Wallets',
  investments: 'Portfolio',
  accounts: 'Wallets',
  budget: 'Monthly Budget',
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
  {key: 'recurring', label: 'Recurring', icon: Repeat},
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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 surface-card rounded-[28px] overflow-hidden divide-y divide-[#15102A]/[0.05] dark:divide-white/[0.06]">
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
          <div className="lg:col-span-5 surface-card rounded-[28px] p-5 min-h-[300px] space-y-3">
            <div className="shimmer-block h-5 w-40 rounded-md" />
            <div className="shimmer-block h-56 w-full rounded-2xl" />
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

      {/* Safe-to-Spend Top Card skeleton matching OverviewView */}
      <div className="surface-card rounded-[28px] p-5 sm:p-6 min-h-[126px] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="shimmer-block h-3.5 w-24 rounded-md" />
            <div className="shimmer-block h-5 w-28 rounded-full" />
          </div>
          <div className="shimmer-block h-9 w-48 rounded-xl" />
          <div className="shimmer-block h-3.5 w-60 rounded-md" />
        </div>
        <div className="flex items-center gap-2">
          <div className="shimmer-block h-9 w-28 rounded-xl" />
          <div className="shimmer-block h-9 w-24 rounded-xl" />
        </div>
      </div>

      {/* 2-Card Hero Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
        <div className="lg:col-span-6 surface-hero rounded-[28px] p-5 sm:p-6 flex flex-col justify-between min-h-[244px]">
          <div>
            <div className="flex items-center justify-between">
              <div className="shimmer-block h-3.5 w-24 rounded-md" />
              <div className="shimmer-block h-3.5 w-24 rounded-md" />
            </div>
            <div className="shimmer-block mt-3 h-10 w-52 rounded-xl" />
            <div className="shimmer-block mt-2.5 h-3.5 w-32 rounded-md" />
          </div>
          <div className="shimmer-block mt-5 h-24 w-full rounded-2xl" />
        </div>

        <div className="lg:col-span-6 surface-card rounded-[28px] p-5 sm:p-6 flex flex-col justify-between min-h-[244px]">
          <div className="flex items-center justify-between mb-3">
            <div className="shimmer-block h-7 w-32 rounded-xl" />
            <div className="shimmer-block h-4 w-16 rounded-md" />
          </div>
          <div className="space-y-2.5">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="flex items-center justify-between gap-3 px-2 py-1.5">
                <div className="flex items-center gap-3">
                  <div className="shimmer-block h-8 w-8 rounded-xl" />
                  <div className="shimmer-block h-3.5 w-24 rounded-md" />
                </div>
                <div className="shimmer-block h-4 w-20 rounded-md" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Desktop Quick Entry Bar */}
      <div className="hidden sm:flex surface-card rounded-2xl px-4 py-3 items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="shimmer-block h-8 w-8 rounded-xl" />
          <div className="shimmer-block h-4 w-72 rounded-md" />
        </div>
        <div className="shimmer-block h-6 w-6 rounded-lg" />
      </div>

      {/* Due-Soon Recurring Strip skeleton */}
      <div className="surface-card rounded-2xl px-4 py-3 min-h-[64px] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="shimmer-block h-9 w-9 rounded-xl" />
          <div className="space-y-2">
            <div className="shimmer-block h-3.5 w-44 rounded-md" />
            <div className="shimmer-block h-3 w-32 rounded-md" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="shimmer-block h-8 w-24 rounded-xl" />
          <div className="shimmer-block h-4 w-10 rounded-md" />
        </div>
      </div>

      {/* Recent Transactions Inset List */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <div className="shimmer-block h-3.5 w-32 rounded-md" />
          <div className="shimmer-block h-3.5 w-16 rounded-md" />
        </div>
        <div className="surface-card rounded-[28px] overflow-hidden divide-y divide-[#15102A]/[0.05] dark:divide-white/[0.06]">
          {[0, 1, 2, 3].map((row) => (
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
      </div>
    </div>
  );
};

const StakdShell: React.FC = () => {
  const {
    user,
    authLoading,
    dataLoading,
    profile,
    theme,
    privacyMode,
    activeModules,
    spaces,
    activeSpaceId,
    togetherSpace,
    recurringItems,
    receivables,
    pendingInvite,
    usdToPhp,
    toggleTheme,
    togglePrivacyMode,
    setActiveSpace,
    joinTogetherSpace,
    dismissPendingInvite,
    completeOnboardingSetup,
    updatePreferences,
    deleteTransaction,
    autoDeductedNotices,
    dismissAutoDeductedNotice,
  } = useFinance();
  const {showToast} = useToast();
  const prefersReduced = useReducedMotion();
  const notificationAlertCount = useNotificationAlertCount();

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
  const [paletteInstant, setPaletteInstant] = useState(false);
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
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [spaceSwitcherOpen, setSpaceSwitcherOpen] = useState(false);
  const toastedAutoDeductIdsRef = useRef<Set<string>>(new Set());

  // Warm lazy chunks during idle time so switching tabs & opening Quick Entry feels instant
  useEffect(() => {
    if (!user) return;
    const warm = () => {
      void import('./components/QuickEntryModal');
      void import('./views/AccountsView');
      void import('./views/TransactionsView');
      void import('./views/PortfolioView');
      void import('./views/RecurringView');
      void import('./views/BudgetView');
      void import('./views/CategoriesView');
      void import('./views/SettingsView');
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: {timeout: number}) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(warm, {timeout: 1800});
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(warm, 600);
    return () => window.clearTimeout(timer);
  }, [user]);

  useEffect(() => {
    for (const notice of autoDeductedNotices) {
      if (toastedAutoDeductIdsRef.current.has(notice.id)) continue;
      toastedAutoDeductIdsRef.current.add(notice.id);
      const amtLabel = formatCurrency(notice.amount, notice.currency);
      showToast(`Auto-deducted ${notice.title} (${amtLabel})`, {
        tone: 'success',
        actionLabel: 'Undo',
        onAction: async () => {
          await deleteTransaction(notice.tx);
          dismissAutoDeductedNotice(notice.id);
          showToast(`Undid ${notice.title}`);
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
    showToast,
  ]);
  const [joiningInvite, setJoiningInvite] = useState(false);
  const [inviteError, setInviteError] = useState('');
  const [isScrolled, setIsScrolled] = useState(false);

  // Scroll-edge awareness for translucent floating top chrome (no harsh static divider at top)
  useEffect(() => {
    const onScroll = () => {
      const scrolled = window.scrollY > 8;
      setIsScrolled((prev) => (prev === scrolled ? prev : scrolled));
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

  const navigateTo = (tab: NavTab) => {
    triggerHaptic('selection');
    if (tab === activeTab) {
      window.scrollTo({top: 0, behavior: 'smooth'});
      return;
    }
    if (!SECONDARY_MOBILE_TABS.has(activeTab)) {
      setPreviousTab(activeTab);
    }
    setActiveTab(tab);
    window.scrollTo({top: 0, behavior: 'instant' as ScrollBehavior});
  };

  const dueSoonRecurringCount = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() + 3);
    const cutoffISO = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(
      cutoff.getDate()
    ).padStart(2, '0')}`;
    return recurringItems.filter(
      (item) => item.status === 'active' && item.nextDueDate <= cutoffISO
    ).length;
  }, [recurringItems]);

  const openReceivablesCount = useMemo(
    () => receivables.filter((r) => r.status === 'open').length,
    [receivables]
  );

  const handleTogglePrivacy = () => {
    triggerHaptic('selection');
    void togglePrivacyMode();
  };

  const handleToggleTheme = () => {
    triggerHaptic('selection');
    void toggleTheme();
  };

  // Global Cmd+K / Ctrl+K, N (Quick Entry), and H (Privacy Mode) shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteInstant(true);
        setPaletteOpen((prev) => !prev);
        return;
      }

      if (
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !paletteOpen &&
        !quickEntryOpen &&
        !txModalOpen &&
        !catModalOpen &&
        !holdingModalOpen &&
        !accountModalOpen &&
        !csvImportOpen &&
        !trackMoreOpen &&
        !tourOpen &&
        !setupWizardOpen &&
        !notificationsOpen
      ) {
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
  }, [
    paletteOpen,
    quickEntryOpen,
    txModalOpen,
    catModalOpen,
    holdingModalOpen,
    accountModalOpen,
    trackMoreOpen,
    tourOpen,
    setupWizardOpen,
    notificationsOpen,
    togglePrivacyMode,
  ]);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F7F7FA] dark:bg-[#0C0B12] flex items-center justify-center">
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
    return <SignInView />;
  }

  const startTour = (stepId?: string) => {
    triggerHaptic('selection');
    setPausedTour(null);
    const idx = stepId ? LIVE_TOUR_STEPS.findIndex((s) => s.id === stepId) : 0;
    setTourStepIdx(idx >= 0 ? idx : 0);
    setTourOpen(true);
  };

  const handlePauseForTourAction = (type: TourActionType, currentIdx: number) => {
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
      setPaletteInstant(false);
      setPaletteOpen(true);
    }
  };

  const handleInlineTourAction = (type: TourActionType) => {
    setCompletedTourActions((prev) => (prev.includes(type) ? prev : [...prev, type]));
    if (type === 'toggle-privacy') {
      handleTogglePrivacy();
    } else if (type === 'toggle-theme') {
      handleToggleTheme();
    }
  };

  const openQuickEntry = () => {
    if (tourOpen) {
      handlePauseForTourAction('quick-entry', tourStepIdx);
      return;
    }
    triggerHaptic('impact');
    setQuickEntryInstant(false);
    setQuickEntryOpen(true);
  };

  const openTrackMore = () => {
    if (tourOpen) {
      handlePauseForTourAction('track-more', tourStepIdx);
      return;
    }
    setTrackMoreOpen(true);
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

  const openManualTransaction = () => {
    setEditingTx(null);
    setDefaultTxType('expense');
    setDefaultTxToAccountId(undefined);
    setDefaultTxAmount(undefined);
    setDefaultTxCurrency(undefined);
    setTxModalOpen(true);
  };

  const openManualWithType = (type: TransactionType) => {
    setEditingTx(null);
    setDefaultTxType(type);
    setDefaultTxToAccountId(undefined);
    setDefaultTxAmount(undefined);
    setDefaultTxCurrency(undefined);
    setTxModalOpen(true);
  };

  const openTransferModal = (preset?: {
    toAccountId?: string;
    amount?: number;
    currency?: CurrencyCode;
  }) => {
    setEditingTx(null);
    setDefaultTxType('transfer');
    setDefaultTxToAccountId(preset?.toAccountId);
    setDefaultTxAmount(preset?.amount);
    setDefaultTxCurrency(preset?.currency);
    setTxModalOpen(true);
  };

  const openEditTransaction = (tx: Transaction) => {
    setEditingTx(tx);
    setDefaultTxToAccountId(undefined);
    setDefaultTxAmount(undefined);
    setDefaultTxCurrency(undefined);
    setTxModalOpen(true);
  };

  const handleFilterByMerchant = (merchantName: string) => {
    setTxModalOpen(false);
    setLedgerInitialSearch(merchantName);
    navigateTo('transactions');
  };

  const openNewCategory = () => {
    setEditingCat(null);
    setCatModalOpen(true);
  };

  const openEditCategory = (cat: BudgetCategory) => {
    setEditingCat(cat);
    setCatModalOpen(true);
  };

  const openNewHolding = (cls: AssetClass = 'stocks') => {
    setEditingHolding(null);
    setDefaultHoldingClass(cls);
    setHoldingModalOpen(true);
  };

  const openEditHolding = (holding: Holding) => {
    setEditingHolding(holding);
    setDefaultHoldingClass(holding.assetClass);
    setHoldingModalOpen(true);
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
  const isDesktopMoreTabActive =
    activeTab === 'investments' ||
    activeTab === 'budget' ||
    activeTab === 'goals' ||
    activeTab === 'receivables' ||
    activeTab === 'insights' ||
    activeTab === 'categories' ||
    activeTab === 'credit_cards' ||
    activeTab === 'loans' ||
    activeTab === 'insurance' ||
    activeTab === 'forex';
  const showMobileBackHeader = SECONDARY_MOBILE_TABS.has(activeTab);

  const alreadyInPendingSpace = Boolean(
    pendingInvite && spaces.some((s) => s.id === pendingInvite.spaceId)
  );

  return (
    <div className="min-h-[100dvh] bg-[#F7F7FA] dark:bg-[#0C0B12] text-[#111820] dark:text-[#F1F5F9]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[80] focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-primary-foreground focus:shadow-lg"
      >
        Skip to main content
      </a>

      <div ref={registerAppCanvas} className="app-canvas min-h-[100dvh]">
      {/* Desktop Frosted-Glass Pocket Deck Top Bar (Replaces 14-item sidebar) */}
      <header
        data-scrolled={isScrolled ? 'true' : 'false'}
        className="hidden lg:block sticky top-0 z-30 glass-chrome-top"
      >
        <div className="mx-auto max-w-[1380px] h-16 px-6 lg:px-8 flex items-center justify-between gap-4">
          {/* Left: Puppy Mascot + Wordmark + Space Switcher */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigateTo('overview')}
              className="flex items-center gap-2.5 shrink-0 text-left focus-visible:outline-none rounded-xl"
            >
              <StakdMark className="h-8 w-8 shrink-0" />
              <span className="font-display text-lg font-bold tracking-tight text-[#111820] dark:text-[#F1F5F9]">
                stakd
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setSpaceSwitcherOpen(true);
              }}
              aria-label="Switch active space"
              title={togetherSpace ? togetherSpace.name : 'Personal (Just Me)'}
              className="inline-flex min-h-[34px] max-w-[190px] items-center gap-1.5 rounded-full border border-[#15102A]/[0.09] dark:border-white/[0.11] bg-white/80 dark:bg-[#1B182C]/85 px-3 text-xs font-semibold text-[#34364A] dark:text-[#E5E3F5] hover:border-brand-ink/40 transition"
            >
              {togetherSpace ? (
                <Users className="h-3.5 w-3.5 shrink-0 text-brand-ink" />
              ) : (
                <User className="h-3.5 w-3.5 shrink-0 text-brand-ink" />
              )}
              <span className="truncate">{togetherSpace ? togetherSpace.name : 'Personal'}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-65" />
            </button>
          </div>

          {/* Center: 5-Tab Top Pill Bar (Overview · Wallets · Activity · Bills & Routines · More) */}
          <nav
            aria-label="Primary navigation"
            className="inline-flex items-center gap-1 rounded-full bg-[#F1F0F7]/90 dark:bg-[#1A172B]/90 border border-[#15102A]/[0.06] dark:border-white/[0.08] p-1"
          >
            {(
              [
                {id: 'overview', label: 'Overview', tab: 'overview' as NavTab, active: activeTab === 'overview'},
                {id: 'wallets', label: 'Wallets', tab: 'accounts' as NavTab, active: isWalletsTabActive},
                {id: 'activity', label: 'Activity', tab: 'transactions' as NavTab, active: activeTab === 'transactions'},
                {
                  id: 'bills',
                  label: 'Bills & Routines',
                  tab: 'recurring' as NavTab,
                  active: activeTab === 'recurring',
                  badge: dueSoonRecurringCount,
                },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                data-tour={`nav-${item.tab}`}
                onClick={() => navigateTo(item.tab)}
                aria-current={item.active ? 'page' : undefined}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  item.active
                    ? 'bg-white dark:bg-[#2A2447] text-brand-ink shadow-xs'
                    : 'text-[#514E66] dark:text-[#A39EC0] hover:text-[#141224] dark:hover:text-white'
                }`}
              >
                <span>{item.label}</span>
                {'badge' in item && item.badge > 0 && (
                  <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#FCEEEF] dark:bg-[#3A1E24] px-1 text-[10px] font-bold tabular-nums text-[#C84050] dark:text-[#F87D8A]">
                    {item.badge}
                  </span>
                )}
              </button>
            ))}

            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setMobileMoreOpen(true);
              }}
              aria-expanded={mobileMoreOpen}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                isDesktopMoreTabActive
                  ? 'bg-white dark:bg-[#2A2447] text-brand-ink shadow-xs'
                  : 'text-[#514E66] dark:text-[#A39EC0] hover:text-[#141224] dark:hover:text-white'
              }`}
            >
              <span>More</span>
              {openReceivablesCount > 0 && (
                <span className="h-1.5 w-1.5 rounded-full bg-[#1F7A5A] dark:bg-[#4ADEA8]" />
              )}
            </button>
          </nav>

          {/* Right: Plain Privacy Eye + Notifications + Settings Gear + Log Entry CTA */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-tour="privacy-toggle"
              onClick={handleTogglePrivacy}
              aria-label={privacyMode ? 'Show balances' : 'Hide balances'}
              title={privacyMode ? 'Show balances (H)' : 'Hide balances (H)'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#514E66] dark:text-[#B8B3D2] hover:bg-[#F1F0F6] dark:hover:bg-white/10 hover:text-[#141224] dark:hover:text-white transition"
            >
              {privacyMode ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
            </button>

            <button
              type="button"
              data-tour="notifications-bell"
              onClick={() => {
                triggerHaptic('selection');
                setNotificationsOpen(true);
              }}
              aria-label="Open notifications"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-full text-[#514E66] dark:text-[#B8B3D2] hover:bg-[#F1F0F6] dark:hover:bg-white/10 hover:text-[#141224] dark:hover:text-white transition"
            >
              <Bell className="h-[18px] w-[18px]" />
              {notificationAlertCount > 0 && (
                <span className="absolute top-1 right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#C84050] px-1 text-[9px] font-bold tabular-nums text-white">
                  {notificationAlertCount > 9 ? '9+' : notificationAlertCount}
                </span>
              )}
            </button>

            <button
              type="button"
              data-tour="nav-settings"
              onClick={() => navigateTo('settings')}
              aria-label="Open settings"
              className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition ${
                activeTab === 'settings'
                  ? 'bg-accent text-brand-ink'
                  : 'text-[#514E66] dark:text-[#B8B3D2] hover:bg-[#F1F0F6] dark:hover:bg-white/10 hover:text-[#141224] dark:hover:text-white'
              }`}
            >
              <Settings className="h-[18px] w-[18px]" weight={activeTab === 'settings' ? 'fill' : 'regular'} />
            </button>

            <button
              type="button"
              data-trigger="quick-entry"
              data-tour="quick-entry"
              onClick={openQuickEntry}
              className="btn-primary ml-1 inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" weight="bold" />
              <span>Log Entry</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Compact Sticky Top Bar: Mascot + Space Switcher (or Back) on Left; Plain Privacy Eye + Bell on Right */}
      <header
        data-scrolled={isScrolled ? 'true' : 'false'}
        className="lg:hidden sticky top-0 z-30 pt-safe glass-chrome-top"
      >
        <div className="h-[52px] px-safe flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {showMobileBackHeader ? (
              <button
                type="button"
                onClick={() => navigateTo(SECONDARY_MOBILE_TABS.has(previousTab) ? 'overview' : previousTab)}
                aria-label="Go back"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl pr-2 text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]"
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
                  aria-label="Go to Home"
                  className="flex items-center gap-2 shrink-0 active:opacity-80"
                >
                  <StakdMark className="h-7 w-7 shrink-0" />
                </button>
                <button
                  type="button"
                  title={togetherSpace ? togetherSpace.name : 'Personal (Just Me)'}
                  onClick={() => {
                    triggerHaptic('selection');
                    setSpaceSwitcherOpen(true);
                  }}
                  aria-label="Switch space"
                  className="glass-pill-chip inline-flex min-h-[30px] max-w-[164px] items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-[#34364A] dark:text-[#E5E3F5]"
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

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              data-tour="mobile-privacy-toggle"
              onClick={handleTogglePrivacy}
              aria-label={privacyMode ? 'Show balances' : 'Hide balances'}
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#4E5D6C] dark:text-[#B4ACC9] active:bg-[#EFEBFD] dark:active:bg-white/10"
            >
              {privacyMode ? (
                <EyeOff className="h-[18px] w-[18px]" />
              ) : (
                <Eye className="h-[18px] w-[18px]" />
              )}
            </button>
            <button
              type="button"
              data-tour="mobile-notifications-bell"
              onClick={() => {
                triggerHaptic('selection');
                setNotificationsOpen(true);
              }}
              aria-label="Open notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-full text-[#4E5D6C] dark:text-[#B4ACC9] active:bg-[#EFEBFD] dark:active:bg-white/10"
            >
              <Bell className="h-[18px] w-[18px]" />
              {notificationAlertCount > 0 && (
                <span className="absolute top-1.5 right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#C84050] px-1 text-[9px] font-bold tabular-nums text-white ring-2 ring-[#F7F7FA] dark:ring-[#0C0B12]">
                  {notificationAlertCount > 9 ? '9+' : notificationAlertCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Canvas (Wide 1380px desktop container; generous mobile bottom padding clear of dock & Safari bar) */}
      <div>
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-8 pt-4 pb-[calc(112px+env(safe-area-inset-bottom,0px))] lg:py-7 focus:outline-none"
        >
          {/* Pending Shared Space Invite Banner */}
          <AnimatePresence initial={false}>
            {pendingInvite && !alreadyInPendingSpace && (
              <motion.div
                key="pending-invite-banner"
                initial={prefersReduced ? {opacity: 0} : {opacity: 0, y: -6, scale: 0.98}}
                animate={prefersReduced ? {opacity: 1} : {opacity: 1, y: 0, scale: 1}}
                exit={prefersReduced ? {opacity: 0} : {opacity: 0, height: 0}}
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
                      className="btn-primary min-h-[40px] rounded-xl px-4 text-xs font-medium disabled:opacity-60 transition"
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
              <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#111820] dark:text-[#F1F5F9]">
                {PAGE_TITLES[activeTab]}
              </h1>
            </div>
          )}

          {dataLoading ? (
            <WorkspaceSkeleton tab={activeTab} />
          ) : (
            <Suspense fallback={<WorkspaceSkeleton tab={activeTab} />}>
              <div key={activeTab}>
                {activeTab === 'overview' && (
                  <OverviewView
                    selectedMonth={selectedMonth}
                    onChangeMonth={setSelectedMonth}
                    onNavigate={navigateTo}
                    onOpenAddTransaction={openQuickEntry}
                    onOpenManualWithType={openManualWithType}
                    onOpenTransfer={openTransferModal}
                    onEditTransaction={openEditTransaction}
                    onOpenAddHolding={() => openNewHolding('stocks')}
                    onOpenPaydaySplit={() => setPaydaySplitOpen(true)}
                    onOpenManageRoutines={() => {
                      setReopenQuickEntryAfterRoutine(false);
                      setRoutineModalOpen(true);
                    }}
                    onStartTour={() => startTour()}
                  />
                )}
                {(activeTab === 'accounts' || activeTab === 'portfolio') && (
                  <WalletsHubView
                    subTab={activeTab === 'portfolio' ? 'portfolio' : 'accounts'}
                    onChangeSubTab={(next) => navigateTo(next)}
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
                    onOpenCsvImport={() => setCsvImportOpen(true)}
                    initialSearchQuery={ledgerInitialSearch ?? undefined}
                    onConsumedInitialSearch={() => setLedgerInitialSearch(null)}
                  />
                )}
                {activeTab === 'recurring' && (
                  <RecurringView
                    onOpenManageRoutines={() => {
                      setReopenQuickEntryAfterRoutine(false);
                      setRoutineModalOpen(true);
                    }}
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
                    onOpenTrackMore={() => setTrackMoreOpen(true)}
                    onOpenCsvImport={() => setCsvImportOpen(true)}
                    onOpenSetupWizard={() => setSetupWizardOpen(true)}
                    onOpenManageRoutines={() => {
                      setReopenQuickEntryAfterRoutine(false);
                      setRoutineModalOpen(true);
                    }}
                    onOpenPaydaySplit={() => setPaydaySplitOpen(true)}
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
                  onClick={() => navigateTo(item.key)}
                  aria-current={item.active ? 'page' : undefined}
                  className={`relative flex flex-col items-center justify-center gap-0.5 h-full rounded-full transition-colors duration-150 ${
                    item.active
                      ? 'bg-accent text-brand-ink'
                      : 'text-[#5A6978] dark:text-[#A99EC9]'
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
              className={`relative flex flex-col items-center justify-center gap-0.5 h-full rounded-full transition-colors duration-150 ${
                isMobileMoreTabActive
                  ? 'bg-accent text-brand-ink'
                  : 'text-[#5A6978] dark:text-[#A99EC9]'
              }`}
            >
              <span className="relative z-10 flex items-center justify-center">
                <LayoutGrid
                  className="h-[18px] w-[18px]"
                  weight={isMobileMoreTabActive ? 'fill' : 'regular'}
                />
                {dueSoonRecurringCount > 0 && (
                  <span
                    className="absolute -top-0.5 -right-1.5 h-2 w-2 rounded-full bg-[#C84050] ring-2 ring-white dark:ring-[#1C1438]"
                    aria-hidden="true"
                  />
                )}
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
        subtitle={`${APP_STAGE_LABEL} · USD/PHP ₱${usdToPhp.toFixed(2)}${togetherSpace ? ` · ${togetherSpace.name}` : ' · Personal'}`}
        maxWidthClass="sm:max-w-xl"
      >
        <div className="space-y-4">
          {/* Active Shared Space Switcher (Always includes Personal (Just Me) first!) */}
          {spaces.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F]">
                Active Shared Space
              </p>
              {spaces.length > 3 ? (
                <SelectDropdown
                  ariaLabel="Active shared space"
                  value={togetherSpace ? activeSpaceId : 'mine'}
                  onChange={(val) => {
                    void setActiveSpace(val);
                    showToast(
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
                      showToast('Switched to Personal (Just Me)');
                    }}
                    className={`inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-2xl border px-3.5 text-xs font-medium transition whitespace-nowrap ${
                      !togetherSpace
                        ? 'border-brand-ink bg-accent text-brand-ink'
                        : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] text-[#4E5D6C] dark:text-[#9AA8B6]'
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
                          showToast(`Switched to ${sp.name}`);
                        }}
                        className={`inline-flex min-h-[42px] max-w-[220px] shrink-0 items-center gap-2 rounded-2xl border px-3.5 text-xs font-medium transition whitespace-nowrap ${
                          isSelected
                            ? 'border-brand-ink bg-accent text-brand-ink'
                            : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] text-[#4E5D6C] dark:text-[#9AA8B6]'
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
                const showDueBadge = item.key === 'recurring' && dueSoonRecurringCount > 0;
                const showOwedBadge = item.key === 'receivables' && openReceivablesCount > 0;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      navigateTo(item.key);
                      setMobileMoreOpen(false);
                    }}
                    className={`min-h-[50px] flex items-center justify-between gap-1.5 sm:gap-2 rounded-2xl px-3 text-xs sm:text-sm font-medium transition ${
                      active
                        ? 'bg-accent text-brand-ink border border-brand-ink/22'
                        : 'bg-[#F7F7FA] dark:bg-[#0F0D18] text-[#111820] dark:text-[#F1F5F9] border border-[#15102A]/[0.05] dark:border-white/[0.06]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Icon className="h-4 w-4 shrink-0 text-brand-ink" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {showDueBadge && (
                      <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#FCEEEF] dark:bg-[#3A1E24] px-1.5 text-[10px] font-semibold tabular-nums text-[#C84050] dark:text-[#F87D8A]">
                        {dueSoonRecurringCount}
                      </span>
                    )}
                    {showOwedBadge && (
                      <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#E9F7F1] dark:bg-[#143428] px-1.5 text-[10px] font-semibold tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8]">
                        {openReceivablesCount}
                      </span>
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
                          ? 'bg-accent text-brand-ink border border-brand-ink/22'
                          : 'bg-[#F7F7FA] dark:bg-[#0F0D18] text-[#111820] dark:text-[#F1F5F9] border border-[#15102A]/[0.05] dark:border-white/[0.06]'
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
                className="w-full min-h-[46px] flex items-center gap-2.5 rounded-2xl border border-[#E2E0EC] dark:border-[#262338] px-3.5 text-sm font-medium text-brand-ink transition"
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
                className="min-h-[48px] flex items-center justify-center gap-2 rounded-2xl bg-[#F7F7FA] dark:bg-[#0F0D18] border border-[#15102A]/[0.05] dark:border-white/[0.06] px-3 text-xs font-medium text-[#111820] dark:text-[#F1F5F9]"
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
                    : 'bg-[#F7F7FA] dark:bg-[#0F0D18] border border-[#15102A]/[0.05] dark:border-white/[0.06] text-[#111820] dark:text-[#F1F5F9]'
                }`}
              >
                <Settings className="h-4 w-4" />
                <span>Settings</span>
              </button>
            </div>
          </div>
        </div>
      </SheetModal>

      {/* Quick Space Switcher Sheet (Always includes Personal (Just Me) first!) */}
      <SheetModal
        open={spaceSwitcherOpen}
        onClose={() => setSpaceSwitcherOpen(false)}
        title="Switch Space"
        subtitle="Jump between your personal finances and any shared space"
      >
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => {
              void setActiveSpace('mine');
              setSpaceSwitcherOpen(false);
              showToast('Switched to Personal (Just Me)');
            }}
            className={`no-press w-full min-h-[52px] flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition ${
              !togetherSpace
                ? 'border-brand-ink bg-accent text-brand-ink'
                : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] text-[#111820] dark:text-[#F1F5F9]'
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
                    showToast(`Switched to ${sp.name}`);
                  }}
                  className={`no-press w-full min-h-[52px] flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition ${
                    isSelected
                      ? 'border-brand-ink bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
                      : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] text-[#111820] dark:text-[#F1F5F9]'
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
              className="mt-2 w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-2xl border border-[#E2E0EC] dark:border-[#262338] px-4 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F7F7FA] dark:hover:bg-[#1C192B] transition"
            >
              <Settings className="h-3.5 w-3.5" />
              {spaces.length > 0 ? 'Manage spaces & invites' : 'Create or join a shared space'}
            </button>
          </div>
        </SheetModal>

        {/* Modals / Mobile Bottom Sheets */}
        <LazyModalGate open={quickEntryOpen}>
          <QuickEntryModal
            open={quickEntryOpen}
            instant={quickEntryInstant}
            onClose={() => setQuickEntryOpen(false)}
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
            instant={paletteInstant}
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
              initial={{opacity: 0, y: -12, scale: 0.95}}
              animate={{opacity: 1, y: 0, scale: 1}}
              exit={{opacity: 0, y: -10, scale: 0.95}}
              transition={FLUID_SPRINGS.disclosure}
              style={{transformOrigin: 'top center'}}
              className="fixed top-[calc(0.75rem+env(safe-area-inset-top,0px))] left-1/2 -translate-x-1/2 z-[75] flex items-center gap-2.5 rounded-full border border-brand-ink/25 bg-white/95 dark:bg-[#14121F]/95 backdrop-blur-md px-3.5 py-2 shadow-[0_14px_34px_-8px_rgba(20,14,48,0.32)]"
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
              showToast(`Welcome to stakd, ${setupInput.displayName.split(/\s+/)[0]}!`, {
                tone: 'success',
              });
              if (openQuickEntryAfter) {
                openQuickEntry();
              }
            }}
          />
        </LazyModalGate>

        <NotificationsSheet
          open={notificationsOpen}
          onClose={() => setNotificationsOpen(false)}
          onNavigate={navigateTo}
        />

        <OfflineIndicator />
      </div>
    );
};

export default function App() {
  const isDesignLab =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('design_lab') === 'true';

  if (isDesignLab) {
    return (
      <MotionConfig reducedMotion="user">
        <IconContext.Provider value={{weight: 'regular'}}>
          <Suspense fallback={null}>
            <StakdDesignLab />
          </Suspense>
        </IconContext.Provider>
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <IconContext.Provider value={{weight: 'regular'}}>
        <ErrorBoundary>
          <FinanceProvider>
            <ToastProvider>
              <StakdShell />
            </ToastProvider>
          </FinanceProvider>
        </ErrorBoundary>
      </IconContext.Provider>
    </MotionConfig>
  );
}
