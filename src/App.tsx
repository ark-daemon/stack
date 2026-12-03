import React, {lazy, Suspense, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  BarChart3,
  Check,
  ChevronDown,
  ChevronRight,
  Compass,
  CreditCard,
  Eye,
  EyeOff,
  Globe2,
  Home,
  IconContext,
  Landmark,
  Menu,
  Moon,
  PieChart,
  Plus,
  Repeat,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Tag,
  Target,
  Users,
  Wallet,
  type AppIcon,
} from './components/icons';
import {StakdMark} from './components/CategoryIcon';
import {ErrorBoundary} from './components/ErrorBoundary';
import {OfflineIndicator} from './components/PWAInstallButton';
import {SelectDropdown} from './components/SelectDropdown';
import {SheetModal} from './components/SheetModal';
import {AnimatePresence, motion, MotionConfig, useReducedMotion} from 'motion/react';
import {FinanceProvider, useFinance} from './context/FinanceContext';
import {ToastProvider, useToast} from './context/ToastContext';
import {FLUID_SPRINGS, MOTION_EASINGS, registerAppCanvas} from './lib/fluidPhysics';
import {getCurrentMonthKey} from './lib/format';
import {triggerHaptic} from './lib/haptics';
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
const OnboardingCarouselModal = lazy(() =>
  import('./components/OnboardingCarouselModal').then((m) => ({default: m.OnboardingCarouselModal}))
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

const AccountsView = lazy(() =>
  import('./views/AccountsView').then((m) => ({default: m.AccountsView}))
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
const LoansView = lazy(() =>
  import('./views/LoansView').then((m) => ({default: m.LoansView}))
);
const OverviewView = lazy(() =>
  import('./views/OverviewView').then((m) => ({default: m.OverviewView}))
);
const PortfolioView = lazy(() =>
  import('./views/PortfolioView').then((m) => ({default: m.PortfolioView}))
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

const CORE_NAV_ITEMS: {
  key: NavTab;
  label: string;
  icon: AppIcon;
}[] = [
  {key: 'overview', label: 'Home', icon: Home},
  {key: 'portfolio', label: 'Net Worth', icon: PieChart},
  {key: 'accounts', label: 'Accounts', icon: Wallet},
  {key: 'budget', label: 'Budget', icon: SlidersHorizontal},
  {key: 'goals', label: 'Goals', icon: Target},
  {key: 'transactions', label: 'Transactions', icon: ArrowLeftRight},
  {key: 'recurring', label: 'Recurring', icon: Repeat},
  {key: 'insights', label: 'Insights', icon: BarChart3},
  {key: 'categories', label: 'Categories', icon: Tag},
];

type SidebarModuleKey = Exclude<TrackModuleKey, 'investments'>;

const MODULE_NAV_META: Record<
  SidebarModuleKey,
  {label: string; icon: AppIcon}
> = {
  credit_cards: {label: 'Credit Cards', icon: CreditCard},
  loans: {label: 'Loans & OLA', icon: Landmark},
  insurance: {label: 'Insurance', icon: ShieldCheck},
  forex: {label: 'Forex', icon: Globe2},
};

const PAGE_TITLES: Record<NavTab, string> = {
  overview: 'Home',
  portfolio: 'Net Worth',
  accounts: 'Accounts',
  budget: 'Monthly Budget',
  goals: 'Goals',
  transactions: 'Transactions',
  recurring: 'Recurring',
  insights: 'Insights',
  categories: 'Categories',
  credit_cards: 'Credit Cards',
  loans: 'Loans & OLA Payoff',
  insurance: 'Insurance',
  forex: 'Forex Positions',
  settings: 'Settings',
};

const VIEWS_WITH_SELF_HEADER = new Set<NavTab>([
  'overview',
  'portfolio',
  'accounts',
  'goals',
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

const WorkspaceSkeleton: React.FC = () => (
  <div className="space-y-6 pb-6" aria-busy="true" aria-label="Loading workspace">
    {/* Greeting header */}
    <div className="flex items-start justify-between gap-4">
      <div className="space-y-2.5">
        <div className="shimmer-block h-7 sm:h-8 w-48 sm:w-64 rounded-xl" />
        <div className="shimmer-block h-3.5 w-36 sm:w-52 rounded-lg" />
      </div>
      <div className="hidden lg:block shimmer-block h-10 w-10 rounded-2xl" />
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
    pendingInvite,
    usdToPhp,
    toggleTheme,
    togglePrivacyMode,
    setActiveSpace,
    joinTogetherSpace,
    dismissPendingInvite,
    seedSampleData,
    completeOnboardingSetup,
    updatePreferences,
  } = useFinance();
  const {showToast} = useToast();
  const prefersReduced = useReducedMotion();

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthKey());
  const sidebarModules = activeModules.filter(
    (modKey): modKey is SidebarModuleKey => modKey !== 'investments'
  );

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
  const [onboardingCarouselOpen, setOnboardingCarouselOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [spaceSwitcherOpen, setSpaceSwitcherOpen] = useState(false);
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

  const handleTogglePrivacy = () => {
    triggerHaptic('selection');
    const nextHidden = !privacyMode;
    void togglePrivacyMode();
    showToast(nextHidden ? 'Balances hidden' : 'Balances visible');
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
        !onboardingCarouselOpen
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
          const nextHidden = !privacyMode;
          void togglePrivacyMode();
          showToast(nextHidden ? 'Balances hidden' : 'Balances visible');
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
    onboardingCarouselOpen,
    privacyMode,
    togglePrivacyMode,
    showToast,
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

  const isMoreTabActive =
    activeTab === 'portfolio' ||
    activeTab === 'budget' ||
    activeTab === 'goals' ||
    activeTab === 'recurring' ||
    activeTab === 'insights' ||
    activeTab === 'categories' ||
    activeTab === 'credit_cards' ||
    activeTab === 'loans' ||
    activeTab === 'insurance' ||
    activeTab === 'forex' ||
    activeTab === 'settings';

  const alreadyInPendingSpace = Boolean(
    pendingInvite && spaces.some((s) => s.id === pendingInvite.spaceId)
  );

  return (
    <div className="min-h-screen bg-[#F7F7FA] dark:bg-[#0C0B12] text-[#111820] dark:text-[#F1F5F9]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[80] focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-primary-foreground focus:shadow-lg"
      >
        Skip to main content
      </a>
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:w-64 lg:flex-col bg-white/92 dark:bg-[#110F1B]/92 backdrop-blur-lg border-r border-[#15102A]/[0.068] dark:border-white/[0.075] px-4 py-5">
        <div className="flex items-center gap-2.5 px-2">
          <StakdMark className="h-8 w-8 shrink-0" />
          <div className="min-w-0 leading-none">
            <span className="block font-display text-lg font-bold tracking-tight whitespace-nowrap text-[#111820] dark:text-[#F1F5F9]">
              stakd
            </span>
            <span className="mt-0.5 block text-[10px] font-medium tracking-wide text-[#738291] dark:text-[#8A99A8] whitespace-nowrap">
              {APP_STAGE_LABEL}
            </span>
          </div>
        </div>

        {/* Primary Quick Entry CTA */}
        <button
          type="button"
          data-trigger="quick-entry"
          data-tour="quick-entry"
          onClick={openQuickEntry}
          className="btn-primary mt-4 w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>New Transaction</span>
        </button>

        {/* Active Space Switcher (when user has 1+ spaces) */}
        {spaces.length > 0 && (
          <div className="mt-3">
            <p className="px-1 mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#6E7E8F]">
              Shared Space
            </p>
            {spaces.length === 1 ? (
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                title="Manage shared space in Settings"
                className="w-full flex min-h-[38px] items-center justify-between gap-2 rounded-2xl surface-recessed px-3 py-1.5 hover:border-[#CCC6E2] dark:hover:border-[#342F4D] transition text-left"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Users className="h-3.5 w-3.5 shrink-0 text-brand-ink" />
                  <span className="truncate text-xs font-medium text-[#111820] dark:text-[#F1F5F9]">
                    {spaces[0].name}
                  </span>
                </span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#738291]" />
              </button>
            ) : (
              <SelectDropdown
                variant="sidebar"
                ariaLabel="Active shared space"
                value={activeSpaceId}
                onChange={(val) => void setActiveSpace(val)}
                leadingIcon={<Users className="h-3.5 w-3.5 text-brand-ink" />}
                searchable={spaces.length > 4}
                searchPlaceholder="Filter spaces…"
                options={spaces.map((sp) => ({
                  value: sp.id,
                  label: sp.name,
                }))}
                className="rounded-2xl"
              />
            )}
          </div>
        )}

        <nav className="mt-4 flex-1 space-y-0.5 overflow-y-auto pr-0.5" aria-label="Primary navigation">
          {CORE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            const showDueBadge = item.key === 'recurring' && dueSoonRecurringCount > 0;
            return (
              <button
                key={item.key}
                type="button"
                data-tour={`nav-${item.key}`}
                onClick={() => navigateTo(item.key)}
                className={`relative w-full min-h-[38px] flex items-center justify-between gap-2 rounded-2xl px-3.5 text-sm font-medium whitespace-nowrap transition-colors duration-150 ${
                  active
                    ? 'bg-[#E6E6FA] dark:bg-[#21203B] border border-brand-ink/[0.12] dark:border-brand-ink/[0.18] text-brand-ink'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6]/80 dark:hover:bg-[#1C192B] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
                }`}
              >
                <span className="relative z-10 flex items-center gap-3 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" weight={active ? 'fill' : 'regular'} />
                  <span className="truncate">{item.label}</span>
                </span>
                {showDueBadge && (
                  <span className="relative z-10 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#FCEEEF] dark:bg-[#3A1E24] px-1.5 text-[10px] font-semibold tabular-nums text-[#C84050] dark:text-[#F87D8A]">
                    {dueSoonRecurringCount}
                  </span>
                )}
              </button>
            );
          })}

          <div
            data-tour="track-more"
            className="mt-3 pt-3 pb-1 px-3 border-t border-[#15102A]/[0.06] dark:border-white/[0.06] flex items-center justify-between"
          >
            <span className="text-[11px] font-medium text-[#738291] dark:text-[#6E7E8F]">
              Track More
            </span>
            <button
              type="button"
              onClick={openTrackMore}
              className="text-[11px] font-medium text-brand-ink hover:underline"
            >
              Manage
            </button>
          </div>

          {sidebarModules.map((modKey) => {
            const meta = MODULE_NAV_META[modKey];
            const Icon = meta.icon;
            const active = activeTab === modKey;
            return (
              <button
                key={modKey}
                type="button"
                onClick={() => navigateTo(modKey)}
                className={`relative w-full min-h-[38px] flex items-center gap-3 rounded-2xl px-3.5 text-sm font-medium whitespace-nowrap transition-colors duration-150 ${
                  active
                    ? 'bg-[#E6E6FA] dark:bg-[#21203B] border border-brand-ink/[0.12] dark:border-brand-ink/[0.18] text-brand-ink'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6]/80 dark:hover:bg-[#1C192B] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
                }`}
              >
                <Icon
                  className="relative z-10 h-4 w-4 shrink-0"
                  weight={active ? 'fill' : 'regular'}
                />
                <span className="relative z-10">{meta.label}</span>
              </button>
            );
          })}

          {sidebarModules.length === 0 && (
            <button
              type="button"
              onClick={openTrackMore}
              className="w-full min-h-[36px] flex items-center gap-2.5 rounded-2xl px-3.5 text-xs text-[#738291] dark:text-[#6E7E8F] hover:bg-[#F1F0F6]/80 dark:hover:bg-[#1C192B]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Cards, Loans, Insurance…</span>
            </button>
          )}

          <div className="pt-2 space-y-0.5">
            <button
              type="button"
              data-tour="nav-settings"
              onClick={() => navigateTo('settings')}
              className={`relative w-full min-h-[38px] flex items-center gap-3 rounded-2xl px-3.5 text-sm font-medium whitespace-nowrap transition-colors duration-150 ${
                activeTab === 'settings'
                  ? 'bg-[#E6E6FA] dark:bg-[#21203B] border border-brand-ink/[0.12] dark:border-brand-ink/[0.18] text-brand-ink'
                  : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6]/80 dark:hover:bg-[#1C192B] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
              }`}
            >
              <Settings
                className="relative z-10 h-4 w-4 shrink-0"
                weight={activeTab === 'settings' ? 'fill' : 'regular'}
              />
              <span className="relative z-10">Settings</span>
            </button>
          </div>
        </nav>

        <div className="pt-3 border-t border-[#15102A]/[0.06] dark:border-white/[0.06]">
          <div className="flex items-center justify-between gap-2 rounded-2xl surface-recessed px-3 py-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9] truncate">
                {profile?.nameConfirmed === false
                  ? 'Your Workspace'
                  : profile?.displayName || 'Your Workspace'}
              </p>
              <p className="text-[11px] tabular-nums text-[#738291] dark:text-[#6E7E8F] truncate">
                USD/PHP ₱{usdToPhp.toFixed(2)}
              </p>
            </div>
            <button
              type="button"
              data-tour="theme-toggle"
              onClick={handleToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[#4E5D6C] hover:bg-white dark:text-[#9AA8B6] dark:hover:bg-[#1C192B] transition"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </aside>

      <div ref={registerAppCanvas} className="app-canvas min-h-screen">
      {/* Mobile Compact Sticky Top Bar (52px): translucent glass with scroll-edge depth */}
      <header
        data-scrolled={isScrolled ? 'true' : 'false'}
        className="lg:hidden sticky top-0 z-30 pt-safe glass-chrome-top"
      >
        <div className="h-[52px] px-2.5 min-[380px]:px-3.5 flex items-center justify-between gap-1.5 min-[380px]:gap-2">
          <div className="flex items-center gap-1.5 min-[380px]:gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => window.scrollTo({top: 0, behavior: 'smooth'})}
              aria-label="Scroll to top"
              className="flex items-center gap-1.5 min-[380px]:gap-2.5 min-w-0 text-left active:opacity-80 transition"
            >
              <StakdMark className="h-7 w-7 shrink-0" />
              <div className="min-w-0">
                <span className="block font-display text-base font-semibold tracking-tight leading-tight truncate text-[#111820] dark:text-[#F1F5F9]">
                  {PAGE_TITLES[activeTab]}
                </span>
              </div>
            </button>
            {togetherSpace && (
              <button
                type="button"
                title={togetherSpace.name}
                onClick={() => setSpaceSwitcherOpen(true)}
                aria-label="Switch shared space"
                className="inline-flex min-h-[30px] min-w-0 max-w-[92px] min-[380px]:max-w-[136px] items-center gap-1 rounded-xl border border-brand-ink/18 bg-[#E6E6FA]/92 dark:bg-[#21203B]/92 px-2 min-[380px]:px-2.5 text-[11px] font-medium text-brand-ink transition"
              >
                <Users className="h-3 w-3 shrink-0" />
                <span className="truncate">{togetherSpace.name}</span>
                <ChevronDown className="h-3 w-3 shrink-0 opacity-75" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              data-tour="mobile-privacy-toggle"
              onClick={handleTogglePrivacy}
              aria-label={privacyMode ? 'Show balances' : 'Hide balances'}
              className="flex h-9 w-9 min-[380px]:h-11 min-[380px]:w-11 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6] active:bg-[#ECEAF5] dark:active:bg-[#1C192B] transition"
            >
              {privacyMode ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
            </button>
            <button
              type="button"
              data-trigger="command-palette"
              data-tour="mobile-command-palette"
              onClick={() => {
                setPaletteInstant(false);
                setPaletteOpen(true);
              }}
              aria-label="Open quick search"
              className="flex h-9 w-9 min-[380px]:h-11 min-[380px]:w-11 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6] active:bg-[#ECEAF5] dark:active:bg-[#1C192B] transition"
            >
              <Search className="h-[18px] w-[18px]" />
            </button>
            <button
              type="button"
              data-tour="mobile-theme-toggle"
              onClick={handleToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex h-9 w-9 min-[380px]:h-11 min-[380px]:w-11 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6] active:bg-[#ECEAF5] dark:active:bg-[#1C192B]"
            >
              {theme === 'dark' ? (
                <Sun className="h-[18px] w-[18px]" />
              ) : (
                <Moon className="h-[18px] w-[18px]" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Canvas */}
      <div className="lg:pl-64">
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-10 pt-4 pb-[calc(6.75rem+env(safe-area-inset-bottom))] lg:py-8 focus:outline-none"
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
            <WorkspaceSkeleton />
          ) : (
            <Suspense fallback={<WorkspaceSkeleton />}>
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
                    onStartTour={() => startTour()}
                  />
                )}
                {activeTab === 'portfolio' && (
                  <PortfolioView
                    onOpenAddHolding={openNewHolding}
                    onEditHolding={openEditHolding}
                  />
                )}
                {activeTab === 'accounts' && (
                  <AccountsView onOpenTransfer={openTransferModal} onNavigate={navigateTo} />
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
                {activeTab === 'transactions' && (
                  <TransactionsView
                    onOpenQuickEntry={openQuickEntry}
                    onOpenCsvImport={() => setCsvImportOpen(true)}
                  />
                )}
                {activeTab === 'recurring' && <RecurringView />}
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
                    onOpenWelcomeCarousel={() => {
                      triggerHaptic('selection');
                      setOnboardingCarouselOpen(true);
                    }}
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
        className="lg:hidden pointer-events-none fixed inset-x-0 bottom-0 z-30 h-[calc(5.75rem+env(safe-area-inset-bottom))] glass-dock-scrim"
      />
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden pointer-events-none fixed inset-x-0 bottom-0 z-40 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2"
      >
        <div className="mx-auto flex max-w-md items-center gap-2.5">
          {/* Floating Frosted Oblong Capsule (Home · Accounts · Ledger · More) */}
          <div className="pointer-events-auto glass-dock-pill flex-1 grid grid-cols-4 items-center h-[60px] rounded-full p-1.5">
            {[
              {key: 'overview' as NavTab, label: 'Home', icon: Home},
              {key: 'accounts' as NavTab, label: 'Accounts', icon: Wallet},
              {key: 'transactions' as NavTab, label: 'Ledger', icon: ArrowLeftRight},
            ].map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  data-tour={`mobile-nav-${item.key}`}
                  onClick={() => navigateTo(item.key)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex flex-col items-center justify-center gap-0.5 h-full rounded-full transition-colors duration-150 ${
                    active
                      ? 'bg-[#E6E6FA] dark:bg-[#21203B] shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] dark:shadow-[inset_0_1px_0_rgba(212,212,252,0.18)] text-brand-ink'
                      : 'text-[#5A6978] dark:text-[#8E9EAE]'
                  }`}
                >
                  <Icon
                    className="relative z-10 h-[19px] w-[19px]"
                    weight={active ? 'fill' : 'regular'}
                  />
                  <span className="relative z-10 text-[10px] font-medium tracking-[0.01em] leading-none">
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
              aria-label="More workspaces and controls"
              className={`relative flex flex-col items-center justify-center gap-0.5 h-full rounded-full transition-colors duration-150 ${
                isMoreTabActive
                  ? 'bg-[#E6E6FA] dark:bg-[#21203B] shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] dark:shadow-[inset_0_1px_0_rgba(212,212,252,0.18)] text-brand-ink'
                  : 'text-[#5A6978] dark:text-[#8E9EAE]'
              }`}
            >
              <span className="relative z-10 flex items-center justify-center">
                <Menu className="h-[19px] w-[19px]" />
                {dueSoonRecurringCount > 0 && (
                  <span
                    className="absolute -top-0.5 -right-1.5 h-2 w-2 rounded-full bg-[#C84050] ring-2 ring-white dark:ring-[#14121F]"
                    aria-hidden="true"
                  />
                )}
              </span>
              <span className="relative z-10 text-[10px] font-medium tracking-[0.01em] leading-none">
                More
              </span>
            </button>
          </div>

          {/* Detached Circular Quick-Add Transaction Trigger */}
          <button
            type="button"
            data-trigger="quick-entry"
            data-tour="mobile-quick-entry"
            onClick={openQuickEntry}
            aria-label="New transaction"
            className="pointer-events-auto btn-primary flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-full"
          >
            <Plus className="h-6 w-6" weight="bold" />
          </button>
        </div>
      </nav>

      {/* Mobile More Drawer Sheet */}
      <SheetModal
        open={mobileMoreOpen}
        onClose={() => setMobileMoreOpen(false)}
        title="Workspaces & Controls"
        subtitle={`${APP_STAGE_LABEL} · USD/PHP ₱${usdToPhp.toFixed(2)}${togetherSpace ? ` · ${togetherSpace.name}` : ''}`}
      >
        <div className="space-y-4">
          {/* Active Shared Space Switcher */}
          {spaces.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F]">
                Active Shared Space ({spaces.length})
              </p>
              {spaces.length > 3 ? (
                <SelectDropdown
                  ariaLabel="Active shared space"
                  value={activeSpaceId}
                  onChange={(val) => void setActiveSpace(val)}
                  leadingIcon={<Users className="h-3.5 w-3.5 text-brand-ink" />}
                  searchable
                  searchPlaceholder="Search spaces…"
                  options={spaces.map((sp) => ({
                    value: sp.id,
                    label: sp.name,
                  }))}
                />
              ) : (
                <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
                  {spaces.map((sp) => {
                    const isSelected = sp.id === activeSpaceId;
                    return (
                      <button
                        key={sp.id}
                        type="button"
                        title={sp.name}
                        onClick={() => void setActiveSpace(sp.id)}
                        className={`inline-flex min-h-[42px] max-w-[240px] shrink-0 items-center gap-2 rounded-2xl border px-3.5 text-xs font-medium transition whitespace-nowrap ${
                          isSelected
                            ? 'border-brand-ink bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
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

          {/* Core Workspaces 2-Column Grid */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F]">Workspaces</p>
            <div className="grid grid-cols-2 gap-2">
              {[
                {key: 'portfolio' as NavTab, label: 'Net Worth', icon: PieChart},
                {key: 'budget' as NavTab, label: 'Budget', icon: SlidersHorizontal},
                {key: 'goals' as NavTab, label: 'Goals', icon: Target},
                {key: 'recurring' as NavTab, label: 'Recurring', icon: Repeat},
                {key: 'insights' as NavTab, label: 'Insights', icon: BarChart3},
                {key: 'categories' as NavTab, label: 'Categories', icon: Tag},
              ].map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.key;
                const showDueBadge = item.key === 'recurring' && dueSoonRecurringCount > 0;
                return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        navigateTo(item.key);
                        setMobileMoreOpen(false);
                      }}
                      className={`min-h-[50px] flex items-center justify-between gap-1.5 sm:gap-2 rounded-2xl px-2.5 sm:px-3.5 text-xs sm:text-sm font-medium transition ${
                        active
                          ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink border border-brand-ink/22'
                          : 'bg-[#F7F7FA] dark:bg-[#0F0D18] text-[#111820] dark:text-[#F1F5F9] border border-[#15102A]/[0.05] dark:border-white/[0.06]'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
                        <Icon className="h-4 w-4 shrink-0 text-brand-ink" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {showDueBadge && (
                        <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#FCEEEF] dark:bg-[#3A1E24] px-1.5 text-[10px] font-semibold tabular-nums text-[#C84050] dark:text-[#F87D8A]">
                          {dueSoonRecurringCount}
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
                        className={`min-h-[48px] flex items-center gap-1.5 sm:gap-2.5 rounded-2xl px-2.5 sm:px-3.5 text-xs sm:text-sm font-medium transition ${
                          active
                            ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink border border-brand-ink/22'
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
                  <span>Add Cards, Loans, Insurance or Forex</span>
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
                      ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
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

        {/* Mobile Quick Space Switcher Sheet */}
        <SheetModal
          open={spaceSwitcherOpen}
          onClose={() => setSpaceSwitcherOpen(false)}
          title="Shared Spaces"
          subtitle="Switch active shared workspace or manage invites"
        >
          <div className="space-y-2.5">
            {spaces.map((sp) => {
              const isSelected = sp.id === activeSpaceId;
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
                    <span className="text-sm font-medium truncate">{sp.name}</span>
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
              Manage spaces &amp; invites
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
              className="fixed top-3 left-1/2 -translate-x-1/2 z-[75] flex items-center gap-2.5 rounded-full border border-brand-ink/25 bg-white/95 dark:bg-[#14121F]/95 backdrop-blur-md px-3.5 py-2 shadow-[0_14px_34px_-8px_rgba(20,14,48,0.32)]"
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
              await completeOnboardingSetup(setupInput);
              setSetupWizardOpen(false);
              showToast(`Welcome to stakd, ${setupInput.displayName.split(/\s+/)[0]}!`, {
                tone: 'success',
              });
              if (openQuickEntryAfter) {
                openQuickEntry();
              }
            }}
          />
        </LazyModalGate>

        <LazyModalGate open={onboardingCarouselOpen}>
          <OnboardingCarouselModal
            open={onboardingCarouselOpen}
            userName={
              profile?.nameConfirmed === false ? undefined : profile?.displayName || undefined
            }
            onClose={() => {
              setOnboardingCarouselOpen(false);
              if (profile && !profile.onboardingComplete) {
                void updatePreferences({onboardingComplete: true});
              }
            }}
            onComplete={() => {
              setOnboardingCarouselOpen(false);
              if (profile && !profile.onboardingComplete) {
                void updatePreferences({onboardingComplete: true});
              }
            }}
            onStartButtonTour={() => startTour()}
            onLoadSampleData={async () => {
              await seedSampleData();
              showToast('PH sample data loaded', {tone: 'success'});
            }}
          />
        </LazyModalGate>

        <OfflineIndicator />
      </div>
    );
};

export default function App() {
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
