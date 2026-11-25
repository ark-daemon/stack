import React, {Suspense, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CornerDownLeft,
  CreditCard,
  Eye,
  EyeOff,
  Globe2,
  Landmark,
  Lock,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import {AnimatePresence, motion, useReducedMotion} from 'motion/react';
import type {ChartConfig} from '@/components/evilcharts/charts/echarts-area-chart';
import {AnimatedCurrency} from '../components/AnimatedNumber';
import {CategoryIcon, StakdMark} from '../components/CategoryIcon';

const LandingSparkline = React.lazy(() => import('../components/LandingSparkline'));

const SparklineFallback: React.FC = () => (
  <svg
    viewBox="0 0 240 64"
    fill="none"
    preserveAspectRatio="none"
    aria-hidden="true"
    className="h-full w-full"
  >
    <defs>
      <linearGradient id="stakd-fallback-grad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#5B3FD1" stopOpacity="0.16" />
        <stop offset="100%" stopColor="#5B3FD1" stopOpacity="0" />
      </linearGradient>
    </defs>
    <path
      d="M4 54 C 52 46, 112 34, 168 24 C 198 18, 220 14, 236 10 L 236 62 L 4 62 Z"
      fill="url(#stakd-fallback-grad)"
    />
    <path
      d="M4 54 C 52 46, 112 34, 168 24 C 198 18, 220 14, 236 10"
      stroke="#5B3FD1"
      strokeWidth="2.25"
      strokeLinecap="round"
      strokeDasharray="3 4"
    />
  </svg>
);
import {
  BUSINESS_DETAILS,
  LegalCenterModal,
  type LegalDocTab,
} from '../components/LegalCenterModal';
import {SelectDropdown} from '../components/SelectDropdown';
import {useFinance} from '../context/FinanceContext';
import {buildAxisTooltipOption} from '../lib/chartHelpers';
import {FLUID_SPRINGS} from '../lib/fluidPhysics';
import {
  formatCurrency,
  formatMonthLabel,
  formatShortDate,
  getCurrentMonthKey,
  shiftMonthKey,
} from '../lib/format';
import {convertAmount, useLiveFxRates} from '../lib/fx';
import {parseQuickEntry} from '../lib/quickEntry';
import {buildCurrencyOptions} from '../lib/selectOptions';
import {
  CURRENCIES,
  type Account,
  type BudgetCategory,
  type CategoryIconKey,
  type CurrencyCode,
} from '../types/finance';

const DEMO_ACCOUNTS: Account[] = [
  {
    id: 'demo_bpi',
    ownerId: 'demo',
    name: 'BPI Savings',
    institution: 'BPI',
    preset: 'bpi',
    accountType: 'bank',
    balance: 218400,
    currency: 'PHP',
    color: 'rose',
    note: '',
  },
  {
    id: 'demo_gotyme',
    ownerId: 'demo',
    name: 'GoTyme',
    institution: 'GoTyme Bank',
    preset: 'gotyme',
    accountType: 'bank',
    balance: 164250,
    currency: 'PHP',
    color: 'teal',
    note: '',
  },
  {
    id: 'demo_wise',
    ownerId: 'demo',
    name: 'Wise',
    institution: 'Wise',
    preset: 'wise',
    accountType: 'ewallet',
    balance: 41200,
    currency: 'PHP',
    color: 'sage',
    note: '',
  },
  {
    id: 'demo_gcash',
    ownerId: 'demo',
    name: 'GCash',
    institution: 'GCash',
    preset: 'gcash',
    accountType: 'ewallet',
    balance: 18420,
    currency: 'PHP',
    color: 'sky',
    note: '',
  },
];

const DEMO_CATEGORIES: BudgetCategory[] = [
  {
    id: 'cat_food',
    ownerId: 'demo',
    name: 'Food & Dining',
    monthlyLimit: 18000,
    color: 'amber',
    icon: 'utensils',
    categoryType: 'expense',
  },
  {
    id: 'cat_transport',
    ownerId: 'demo',
    name: 'Transport',
    monthlyLimit: 6000,
    color: 'sky',
    icon: 'car',
    categoryType: 'expense',
  },
  {
    id: 'cat_bills',
    ownerId: 'demo',
    name: 'Housing & Bills',
    monthlyLimit: 24000,
    color: 'indigo',
    icon: 'home',
    categoryType: 'expense',
  },
  {
    id: 'cat_travel',
    ownerId: 'demo',
    name: 'Travel',
    monthlyLimit: 15000,
    color: 'plum',
    icon: 'plane',
    categoryType: 'expense',
  },
];

type EntryScope = 'mine' | 'together';

interface DemoFeedEntry {
  id: string;
  merchant: string;
  category: string;
  icon: CategoryIconKey;
  account: string;
  amount: number;
  currency: CurrencyCode;
  type: 'income' | 'expense' | 'transfer';
  date: string;
  scope: EntryScope;
}

const INITIAL_DEMO_FEED: DemoFeedEntry[] = [
  {
    id: 'd1',
    merchant: 'Matcha Latte',
    category: 'Food & Dining',
    icon: 'coffee',
    account: 'GCash',
    amount: 245,
    currency: 'PHP',
    type: 'expense',
    date: '2026-04-12',
    scope: 'mine',
  },
  {
    id: 'd2',
    merchant: 'Client Retainer',
    category: 'Income',
    icon: 'briefcase',
    account: 'Wise',
    amount: 420,
    currency: 'EUR',
    type: 'income',
    date: '2026-04-11',
    scope: 'mine',
  },
  {
    id: 'd3',
    merchant: 'Shibuya Ramen',
    category: 'Food & Dining',
    icon: 'utensils',
    account: 'GoTyme',
    amount: 2800,
    currency: 'JPY',
    type: 'expense',
    date: '2026-04-10',
    scope: 'together',
  },
  {
    id: 'd4',
    merchant: 'Weekly Groceries',
    category: 'Housing & Bills',
    icon: 'home',
    account: 'BPI Savings',
    amount: 4650,
    currency: 'PHP',
    type: 'expense',
    date: '2026-04-09',
    scope: 'together',
  },
];

interface HeroScenario {
  id: string;
  label: string;
  prompt: string;
  suggestedAccountId: string;
}

const HERO_SCENARIOS: HeroScenario[] = [
  {
    id: 'tokyo',
    label: 'Tokyo trip',
    prompt: '2800 jpy ramen gotyme',
    suggestedAccountId: 'demo_gotyme',
  },
  {
    id: 'euro',
    label: 'Euro lunch',
    prompt: '35 eur lunch wise',
    suggestedAccountId: 'demo_wise',
  },
  {
    id: 'payday',
    label: 'Payday',
    prompt: '+48k salary bpi',
    suggestedAccountId: 'demo_bpi',
  },
  {
    id: 'shared',
    label: 'Shared bills',
    prompt: '4200 groceries gcash #household',
    suggestedAccountId: 'demo_gcash',
  },
];

const QUICK_STARTER_TIPS = [
  {
    id: 'tip-quick',
    index: '01',
    label: 'Quick Entry',
    title: 'Log in one line, any currency',
    summary: 'Type an amount, ISO code or symbol, merchant, and wallet with zero multi-step forms.',
    example: '18 chf train wise',
  },
  {
    id: 'tip-pockets',
    index: '02',
    label: 'Savings Pockets',
    title: 'Fence off rent and trip money',
    summary: 'Divide one bank balance into goal pockets so bill funds stay separated from daily cash.',
    example: 'transfer 10k from bpi to gotyme',
  },
  {
    id: 'tip-privacy',
    index: '03',
    label: 'Privacy Veil',
    title: 'Mask figures in one tap',
    summary: 'Toggle the eye icon above (or press H once signed in) whenever someone glances over.',
    example: '380 grabfood gcash',
  },
  {
    id: 'tip-together',
    index: '04',
    label: 'Together Mode',
    title: 'Share only chosen spaces',
    summary: 'Invite a partner to household bills or travel funds while personal wallets stay private.',
    example: '4200 groceries gcash #household',
  },
];

const TRACK_MORE_ITEMS = [
  {key: 'credit_cards', label: 'Credit Cards', detail: 'Limits & due dates', icon: CreditCard},
  {key: 'loans', label: 'Loans & OLA', detail: 'Payoff tracker', icon: Landmark},
  {key: 'insurance', label: 'Insurance', detail: 'Policy renewals', icon: ShieldCheck},
  {key: 'forex', label: 'Forex Cash', detail: '160+ live rates', icon: Globe2},
] as const;

type TogetherLens = 'combined' | 'mine' | 'together';

const TOGETHER_ACCOUNTS = [
  {
    id: 'ta1',
    name: 'Personal Savings',
    owner: 'Private · Only you',
    phpAmount: 218400,
    scope: 'mine' as const,
  },
  {
    id: 'ta2',
    name: 'Household Bills',
    owner: 'Shared Space · 2 members',
    phpAmount: 64500,
    scope: 'together' as const,
  },
  {
    id: 'ta3',
    name: 'Autumn Trip Fund',
    owner: 'Shared Space · 2 members',
    phpAmount: 52000,
    scope: 'together' as const,
  },
];

const SPARKLINE_BASELINE = [382000, 396500, 408200, 419800, 431400];

const GoogleMark: React.FC = () => (
  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.09A11.99 11.99 0 0 0 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.29a7.12 7.12 0 0 1 0-4.58V6.62H1.29a11.99 11.99 0 0 0 0 10.76l3.99-3.09Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A11.99 11.99 0 0 0 1.29 6.62l3.99 3.09c.95-2.85 3.6-4.96 6.72-4.96Z"
    />
  </svg>
);

export const SignInView: React.FC = () => {
  const {signInWithGoogle, authError: contextAuthError} = useFinance();
  const {rates: fxRates, isLive: fxIsLive} = useLiveFxRates();
  const prefersReduced = useReducedMotion();

  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');

  // Legal center modal state (triggered from footer & subtle sign-in notice)
  const [legalOpen, setLegalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalDocTab>('privacy');

  // Living Ledger Stage state
  const [heroCurrency, setHeroCurrency] = useState<CurrencyCode>('PHP');
  const [playgroundInput, setPlaygroundInput] = useState('35 eur lunch wise');
  const [activeScenarioId, setActiveScenarioId] = useState<string>('euro');
  const [privacyMasked, setPrivacyMasked] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<Account[]>(DEMO_ACCOUNTS);
  const [selectedAccountId, setSelectedAccountId] = useState<string>('demo_wise');
  const [demoFeed, setDemoFeed] = useState<DemoFeedEntry[]>(INITIAL_DEMO_FEED);
  const [feedLens, setFeedLens] = useState<'all' | EntryScope>('all');
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  const [loggedCount, setLoggedCount] = useState(0);

  // Compact Capabilities Bento state
  const [budgetRatio, setBudgetRatio] = useState(62);
  const [enabledPreviewModules, setEnabledPreviewModules] = useState<string[]>([
    'credit_cards',
    'forex',
  ]);
  const [togetherLens, setTogetherLens] = useState<TogetherLens>('combined');

  const playgroundInputRef = useRef<HTMLInputElement>(null);

  const currencyOptions = useMemo(() => buildCurrencyOptions(true), []);

  const parsedPlayground = useMemo(
    () => parseQuickEntry(playgroundInput, demoAccounts, DEMO_CATEGORIES, heroCurrency),
    [playgroundInput, demoAccounts, heroCurrency]
  );

  const totalNetWorthPhp = useMemo(
    () => demoAccounts.reduce((sum, acc) => sum + acc.balance, 0),
    [demoAccounts]
  );

  const displayedNetWorth = useMemo(
    () => convertAmount(totalNetWorthPhp, 'PHP', heroCurrency, fxRates),
    [totalNetWorthPhp, heroCurrency, fxRates]
  );

  const sparklineData = useMemo(() => {
    const currentMonth = getCurrentMonthKey();
    const rawPoints = [...SPARKLINE_BASELINE, totalNetWorthPhp];
    return rawPoints.map((phpVal, idx) => {
      const mk = shiftMonthKey(currentMonth, -(rawPoints.length - 1 - idx));
      const converted = convertAmount(phpVal, 'PHP', heroCurrency, fxRates);
      return {
        month: formatMonthLabel(mk, true),
        value: Math.round(converted * 100) / 100,
      };
    });
  }, [totalNetWorthPhp, heroCurrency, fxRates]);

  const sparklineConfig = useMemo<ChartConfig>(
    () => ({
      value: {
        label: 'Sample Net Worth',
        colors: {light: ['#5B3FD1'], dark: ['#5B3FD1']},
      },
    }),
    [],
  );

  const sparklineChartOptions = useMemo(
    () => ({
      grid: {left: 4, right: 4, top: 6, bottom: 2},
      yAxis: {type: 'value', show: false, scale: true},
      tooltip: buildAxisTooltipOption({
        forceLight: true,
        colorMap: {value: '#5B3FD1'},
        formatValue: (val) =>
          formatCurrency(val, heroCurrency, {masked: privacyMasked}),
      }),
    }),
    [heroCurrency, privacyMasked],
  );

  const visibleFeed = useMemo(() => {
    if (feedLens === 'all') return demoFeed.slice(0, 4);
    return demoFeed.filter((entry) => entry.scope === feedLens).slice(0, 4);
  }, [demoFeed, feedLens]);

  const togetherTotalDisplay = useMemo(() => {
    const phpSum = TOGETHER_ACCOUNTS.reduce((sum, acc) => {
      if (togetherLens === 'combined' || togetherLens === acc.scope) return sum + acc.phpAmount;
      return sum;
    }, 0);
    return convertAmount(phpSum, 'PHP', heroCurrency, fxRates);
  }, [togetherLens, heroCurrency, fxRates]);

  const openLegal = (tab: LegalDocTab) => {
    setLegalTab(tab);
    setLegalOpen(true);
  };

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in could not be completed.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Sign-in was interrupted. Please allow pop-ups and try again.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSelectScenario = (scenario: HeroScenario) => {
    setActiveScenarioId(scenario.id);
    setPlaygroundInput(scenario.prompt);
    setSelectedAccountId(scenario.suggestedAccountId);
    playgroundInputRef.current?.focus();
  };

  const handleAddPlaygroundEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsedPlayground.valid) return;

    const phpEquivalent = convertAmount(
      parsedPlayground.amount,
      parsedPlayground.currency,
      'PHP',
      fxRates
    );

    const targetAccountId = parsedPlayground.matchedAccount?.id ?? selectedAccountId;
    const isSharedEntry =
      playgroundInput.toLowerCase().includes('#household') ||
      playgroundInput.toLowerCase().includes('together') ||
      playgroundInput.toLowerCase().includes('shared');

    const newItem: DemoFeedEntry = {
      id: `live_${Date.now()}`,
      merchant: parsedPlayground.merchant,
      category: parsedPlayground.inferredCategoryLabel,
      icon:
        parsedPlayground.matchedCategory?.icon ??
        (parsedPlayground.type === 'income' ? 'briefcase' : 'sparkles'),
      account:
        parsedPlayground.matchedAccount?.name ??
        demoAccounts.find((a) => a.id === targetAccountId)?.name ??
        'Main Account',
      amount: parsedPlayground.amount,
      currency: parsedPlayground.currency,
      type: parsedPlayground.type,
      date: parsedPlayground.date,
      scope: isSharedEntry ? 'together' : 'mine',
    };

    setDemoFeed((prev) => [newItem, ...prev.slice(0, 7)]);
    setDemoAccounts((prev) =>
      prev.map((acc) => {
        if (acc.id !== targetAccountId) return acc;
        if (parsedPlayground.type === 'income') {
          return {...acc, balance: acc.balance + phpEquivalent};
        }
        if (parsedPlayground.type === 'expense') {
          return {...acc, balance: Math.max(0, acc.balance - phpEquivalent)};
        }
        return acc;
      })
    );

    if (parsedPlayground.type === 'expense') {
      const pctBump = Math.max(2, Math.round((phpEquivalent / 18000) * 100));
      setBudgetRatio((prev) => Math.min(100, prev + Math.min(pctBump, 14)));
    }

    setSelectedAccountId(targetAccountId);
    setFeedLens('all');
    setLoggedCount((c) => c + 1);
    setJustAddedId(newItem.id);
    setPlaygroundInput('');
    window.setTimeout(() => setJustAddedId(null), 1600);
  };

  const handleTryTip = (example: string) => {
    setPlaygroundInput(example);
    setActiveScenarioId('');
    playgroundInputRef.current?.scrollIntoView({behavior: 'smooth', block: 'center'});
    window.setTimeout(() => playgroundInputRef.current?.focus(), 260);
  };

  const togglePreviewModule = (key: string) => {
    setEnabledPreviewModules((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  return (
    <div className="min-h-screen bg-[#FBFAFF] text-[#14121F] selection:bg-[#5B3FD1]/15 selection:text-[#4B31B8]">
      {/* Keyboard Skip Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[80] focus:rounded-xl focus:bg-[#5B3FD1] focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>

      {/* 3-Zone Top Bar (No Theme Toggle, Zero Subtitle Clutter) */}
      <header className="sticky top-0 z-30 border-b border-[#15102A]/[0.08] bg-[#FBFAFF]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD1]"
          >
            <StakdMark className="h-8 w-8 shrink-0" />
            <span className="font-display text-lg font-bold tracking-tight text-[#14121F]">
              stakd
            </span>
          </a>

          <nav aria-label="Landing page sections" className="hidden md:flex items-center gap-8">
            <a
              href="#live-ledger"
              className="whitespace-nowrap text-sm font-medium text-[#45415C] hover:text-[#5B3FD1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD1] rounded-lg px-1 py-1 transition"
            >
              Live Ledger
            </a>
            <a
              href="#capabilities"
              className="whitespace-nowrap text-sm font-medium text-[#45415C] hover:text-[#5B3FD1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD1] rounded-lg px-1 py-1 transition"
            >
              Capabilities
            </a>
            <a
              href="#quick-tips"
              className="whitespace-nowrap text-sm font-medium text-[#45415C] hover:text-[#5B3FD1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD1] rounded-lg px-1 py-1 transition"
            >
              Quick Tips
            </a>
          </nav>

          <button
            type="button"
            disabled={signingIn}
            onClick={handleGoogleSignIn}
            className="btn-primary inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 text-xs sm:text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD1] focus-visible:ring-offset-2 disabled:opacity-60 whitespace-nowrap"
          >
            <span>{signingIn ? 'Signing in…' : 'Get started'}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        {/* ACT 1: Editorial Architectural Hero + Living Multi-Currency Ledger Stage */}
        <section
          id="top"
          className="relative overflow-hidden border-b border-[#15102A]/[0.08]"
          style={{
            backgroundImage:
              'radial-gradient(64% 48% at 50% 0%, rgba(91, 63, 209, 0.085) 0%, rgba(91, 63, 209, 0) 72%), linear-gradient(to right, rgba(21, 16, 42, 0.028) 1px, transparent 1px), linear-gradient(to bottom, rgba(21, 16, 42, 0.028) 1px, transparent 1px)',
            backgroundSize: '100% 100%, 40px 40px, 40px 40px',
          }}
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-10 pb-12 sm:pt-14 sm:pb-16">
            {/* Editorial Masthead */}
            <motion.div
              initial={prefersReduced ? false : {opacity: 0, y: 12}}
              animate={{opacity: 1, y: 0}}
              transition={{duration: 0.36, ease: [0.16, 1, 0.3, 1]}}
              className="mx-auto max-w-3xl text-center space-y-5"
            >
              <p className="inline-flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[11px] sm:text-xs font-semibold uppercase tracking-[0.14em] text-[#5B3FD1]">
                <span>{CURRENCIES.length} World Currencies</span>
                <span aria-hidden="true" className="text-[#B8B1D6]">
                  ·
                </span>
                <span>{fxIsLive ? 'Live FX Rates' : 'Multi-Currency FX'}</span>
                <span aria-hidden="true" className="text-[#B8B1D6]">
                  ·
                </span>
                <span>Zero Bank Passwords</span>
              </p>

              <h1
                className="font-display font-bold tracking-[-0.04em] leading-[1.04] text-[#14121F]"
                style={{fontSize: 'clamp(2.35rem, 5vw, 4.15rem)'}}
              >
                Stack every account.{' '}
                <span className="block text-[#5B3FD1]">Keep money quiet.</span>
              </h1>

              <p className="mx-auto max-w-xl text-sm sm:text-base leading-relaxed text-[#45415C]">
                Log spending in plain English, convert across all major and world currencies on the spot, and keep personal accounts strictly separate from shared spaces.
              </p>

              {(contextAuthError || authError) && (
                <p
                  role="alert"
                  className="mx-auto max-w-md flex items-center justify-center gap-2 rounded-xl bg-[#FCEEEF] border border-[#C84050]/25 px-3.5 py-2 text-xs font-medium text-[#A62938]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{contextAuthError || authError}</span>
                </p>
              )}

              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={handleGoogleSignIn}
                  className="btn-primary min-h-[48px] inline-flex items-center justify-center gap-2.5 rounded-2xl px-6 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD1] focus-visible:ring-offset-2 disabled:opacity-60"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white">
                    <GoogleMark />
                  </span>
                  <span>{signingIn ? 'Connecting to Google…' : 'Continue with Google'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    playgroundInputRef.current?.scrollIntoView({behavior: 'smooth', block: 'center'});
                    window.setTimeout(() => playgroundInputRef.current?.focus(), 220);
                  }}
                  className="min-h-[48px] inline-flex items-center gap-1.5 rounded-2xl border border-[#D8D2EE] bg-white px-5 text-sm font-semibold text-[#2E2A42] hover:border-[#5B3FD1]/55 hover:text-[#5B3FD1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD1] transition"
                >
                  <span>Try live ledger below</span>
                  <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <p className="text-xs text-[#57536E]">
                Free to start. By signing in, you agree to our{' '}
                <button
                  type="button"
                  onClick={() => openLegal('terms')}
                  className="inline-flex min-h-[32px] sm:min-h-0 items-center px-0.5 font-medium text-[#4B31B8] underline hover:text-[#3A2299] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD1] rounded"
                >
                  Terms
                </button>{' '}
                and{' '}
                <button
                  type="button"
                  onClick={() => openLegal('privacy')}
                  className="inline-flex min-h-[32px] sm:min-h-0 items-center px-0.5 font-medium text-[#4B31B8] underline hover:text-[#3A2299] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD1] rounded"
                >
                  Privacy Policy
                </button>
                .
              </p>
            </motion.div>

            {/* THE LIVING LEDGER DESK: Single-Elevation Architectural Surface (Hairline Grid, Zero Cards-Within-Cards) */}
            <motion.div
              id="live-ledger"
              initial={prefersReduced ? false : {opacity: 0, y: 20, scale: 0.99}}
              animate={{opacity: 1, y: 0, scale: 1}}
              transition={{duration: 0.45, delay: prefersReduced ? 0 : 0.08, ease: [0.16, 1, 0.3, 1]}}
              className="mt-9 sm:mt-11 rounded-[28px] border border-[#15102A]/12 bg-white shadow-[0_28px_80px_-28px_rgba(32,20,88,0.2)] overflow-hidden"
            >
              {/* TOP COMMAND RIBBON: Live Plain-English Parser + Scenario Presets */}
              <form
                onSubmit={handleAddPlaygroundEntry}
                className="border-b border-[#15102A]/[0.08] bg-[#FAF9FF] px-4 sm:px-6 py-4 space-y-3"
              >
                <div className="flex flex-col lg:flex-row lg:items-center gap-3">
                  <div className="flex-1 flex items-center gap-2.5 rounded-2xl border border-[#DDD7F2] bg-white px-3.5 py-1.5 focus-within:border-[#5B3FD1] focus-within:ring-2 focus-within:ring-[#5B3FD1]/20 transition">
                    <span
                      aria-hidden="true"
                      className="font-mono text-sm font-bold text-[#5B3FD1] select-none"
                    >
                      &gt;
                    </span>
                    <label htmlFor="hero-quick-entry" className="sr-only">
                      Type a sample transaction in plain English with any currency
                    </label>
                    <input
                      ref={playgroundInputRef}
                      id="hero-quick-entry"
                      type="text"
                      value={playgroundInput}
                      onChange={(e) => {
                        setPlaygroundInput(e.target.value);
                        setActiveScenarioId('');
                      }}
                      placeholder='Type anything, e.g. "2800 jpy ramen" or "+48k salary bpi"'
                      className="focus-ring-none w-full min-h-[38px] bg-transparent font-mono text-xs sm:text-sm text-[#14121F] placeholder-[#6B6682] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!parsedPlayground.valid}
                      aria-label="Log sample transaction into preview ledger"
                      className="btn-primary min-h-[40px] sm:min-h-[36px] shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD1] focus-visible:ring-offset-1"
                    >
                      <span>Log</span>
                      <CornerDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Scenario Quick-Switchers */}
                  <div
                    role="group"
                    aria-label="Try sample scenarios"
                    className="flex flex-wrap items-center gap-1.5 shrink-0"
                  >
                    {HERO_SCENARIOS.map((sc) => {
                      const active = activeScenarioId === sc.id;
                      return (
                        <button
                          key={sc.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => handleSelectScenario(sc)}
                          className={`min-h-[40px] sm:min-h-[34px] rounded-xl border px-3 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD1] ${
                            active
                              ? 'border-[#5B3FD1] bg-[#5B3FD1] text-white'
                              : 'border-[#DDD7F2] bg-white text-[#45415C] hover:border-[#5B3FD1]/60 hover:text-[#5B3FD1]'
                          }`}
                        >
                          {sc.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Inline Real-Time Parse Feedback Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  {parsedPlayground.valid ? (
                    <>
                      <p className="text-[#45415C]">
                        <span className="font-semibold text-[#5B3FD1]">Understood:</span>{' '}
                        <strong className="font-semibold text-[#14121F]">
                          {parsedPlayground.merchant}
                        </strong>{' '}
                        · {parsedPlayground.inferredCategoryLabel}
                        {parsedPlayground.matchedAccount
                          ? ` · ${parsedPlayground.matchedAccount.name}`
                          : ''}
                      </p>
                      <p
                        className={`font-mono font-semibold tabular-nums ${
                          parsedPlayground.type === 'income' ? 'text-[#146347]' : 'text-[#B02A3A]'
                        }`}
                      >
                        {parsedPlayground.type === 'income' ? '+' : '−'}
                        {formatCurrency(parsedPlayground.amount, parsedPlayground.currency, {
                          masked: privacyMasked,
                        })}
                        {parsedPlayground.currency !== heroCurrency && !privacyMasked && (
                          <span className="ml-1.5 font-normal text-[#57536E]">
                            (≈{' '}
                            {formatCurrency(
                              convertAmount(
                                parsedPlayground.amount,
                                parsedPlayground.currency,
                                heroCurrency,
                                fxRates
                              ),
                              heroCurrency
                            )}
                            )
                          </span>
                        )}
                      </p>
                    </>
                  ) : (
                    <p className="text-[#57536E]">
                      Try any currency code (JPY, EUR, USD, GBP, INR, CHF, KRW) or tap a scenario button to watch the ledger update.
                    </p>
                  )}
                </div>
              </form>

              {/* SPLIT STAGE: Left Architectural Balance & Account Stack | Right Live Multi-Currency Ledger */}
              <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#15102A]/[0.08]">
                {/* LEFT PANE: Live Net Worth + Reactive Curve + Tactile Account Stack */}
                <div className="lg:col-span-5 p-5 sm:p-6 flex flex-col justify-between gap-5">
                  <div className="space-y-4">
                    {/* Controls Row (stacks cleanly on narrow screens so large balances never clip) */}
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#57536E]">
                          Sample Net Worth
                        </p>
                        <p className="mt-1 font-mono text-2xl sm:text-[2rem] font-bold tracking-[-0.03em] leading-none tabular-nums text-[#14121F]">
                          <AnimatedCurrency
                            value={displayedNetWorth}
                            currency={heroCurrency}
                            masked={privacyMasked}
                          />
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 self-start sm:self-auto">
                        <div className="w-[122px] sm:w-[132px]">
                          <SelectDropdown
                            ariaLabel="Choose display currency from 160+ world currencies"
                            value={heroCurrency}
                            onChange={(val) => setHeroCurrency(val as CurrencyCode)}
                            options={currencyOptions}
                            align="right"
                            menuMinWidth={264}
                            searchPlaceholder="Search 160+ currencies…"
                            className="min-h-[44px] sm:min-h-[38px]"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => setPrivacyMasked((v) => !v)}
                          aria-pressed={privacyMasked}
                          aria-label={privacyMasked ? 'Show sample balances' : 'Hide sample balances'}
                          title={privacyMasked ? 'Show balances' : 'Mask balances'}
                          className={`flex h-[44px] w-[44px] sm:h-[38px] sm:w-[38px] shrink-0 items-center justify-center rounded-xl border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD1] ${
                            privacyMasked
                              ? 'border-[#5B3FD1] bg-[#5B3FD1] text-white'
                              : 'border-[#E2E0EC] bg-[#F8F7FC] text-[#45415C] hover:border-[#5B3FD1]/55'
                          }`}
                        >
                          {privacyMasked ? (
                            <EyeOff className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Reactive 6-Month Sparkline Curve */}
                    <div className="pt-1">
                      <div className="flex items-center justify-between text-[11px] text-[#57536E] mb-1.5">
                        <span>6-month trajectory</span>
                        <span className="font-mono font-medium text-[#146347] tabular-nums">
                          {loggedCount > 0
                            ? `${loggedCount} ${loggedCount === 1 ? 'entry' : 'entries'} logged live`
                            : fxIsLive
                              ? 'Live FX synced'
                              : 'FX estimate active'}
                        </span>
                      </div>
                      <div
                        className="h-16 w-full"
                        role="img"
                        aria-label="Sample 6-month net worth trend chart"
                      >
                        <Suspense fallback={<SparklineFallback />}>
                          <LandingSparkline
                            data={sparklineData}
                            config={sparklineConfig}
                            reducedMotion={Boolean(prefersReduced)}
                            chartOptions={sparklineChartOptions}
                          />
                        </Suspense>
                      </div>
                    </div>
                  </div>

                  {/* Interactive Account Stack (Hairline Rows, Zero Nested Boxes) */}
                  <div className="border-t border-[#15102A]/[0.08] pt-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#57536E]">
                        Stacked Accounts
                      </span>
                      <span className="text-[11px] text-[#57536E]">Tap to focus</span>
                    </div>
                    <div className="divide-y divide-[#15102A]/[0.06]">
                      {demoAccounts.map((acc) => {
                        const isSelected = selectedAccountId === acc.id;
                        const converted = convertAmount(acc.balance, 'PHP', heroCurrency, fxRates);
                        return (
                          <button
                            key={acc.id}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => setSelectedAccountId(acc.id)}
                            className={`w-full flex items-center justify-between gap-3 py-2.5 px-2 -mx-2 rounded-xl text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD1] ${
                              isSelected ? 'bg-[#F5F2FF]' : 'hover:bg-[#FAF9FF]'
                            }`}
                          >
                            <div className="min-w-0 flex items-center gap-2.5">
                              <span
                                aria-hidden="true"
                                className={`h-2 w-2 rounded-full shrink-0 ${
                                  isSelected ? 'bg-[#5B3FD1]' : 'bg-[#CFC9E6]'
                                }`}
                              />
                              <div className="min-w-0">
                                <p className="text-xs sm:text-sm font-semibold text-[#14121F] truncate">
                                  {acc.name}
                                </p>
                                <p className="text-[11px] text-[#57536E] truncate">
                                  {acc.accountType === 'bank' ? 'Bank account' : 'E-wallet'}
                                </p>
                              </div>
                            </div>
                            <span className="font-mono text-xs sm:text-sm font-semibold tabular-nums text-[#14121F] shrink-0">
                              {formatCurrency(converted, heroCurrency, {masked: privacyMasked})}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* RIGHT PANE: Live Multi-Currency Activity Ledger + Lens Filter + Live Pace Bar */}
                <div className="lg:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-5">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#57536E]">
                        Multi-Currency Activity
                      </span>

                      <div
                        role="group"
                        aria-label="Filter sample activity by visibility"
                        className="inline-flex rounded-xl bg-[#F2EFFA] p-0.5"
                      >
                        {(
                          [
                            {id: 'all', label: 'All'},
                            {id: 'mine', label: 'Private'},
                            {id: 'together', label: 'Together'},
                          ] as const
                        ).map((lens) => {
                          const active = feedLens === lens.id;
                          return (
                            <button
                              key={lens.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() => setFeedLens(lens.id)}
                              className={`min-h-[38px] sm:min-h-[30px] rounded-[9px] px-2.5 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD1] ${
                                active
                                  ? 'bg-white text-[#14121F] shadow-xs'
                                  : 'text-[#4E4A66] hover:text-[#14121F]'
                              }`}
                            >
                              {lens.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Hairline Ledger Feed */}
                    <div className="divide-y divide-[#15102A]/[0.07]">
                      <AnimatePresence initial={false}>
                        {visibleFeed.map((entry) => {
                          const converted = convertAmount(
                            entry.amount,
                            entry.currency,
                            heroCurrency,
                            fxRates
                          );
                          const isNew = justAddedId === entry.id;
                          return (
                            <motion.div
                              key={entry.id}
                              layout={!prefersReduced}
                              initial={prefersReduced ? false : {opacity: 0, y: -8}}
                              animate={{opacity: 1, y: 0}}
                              exit={prefersReduced ? {opacity: 0} : {opacity: 0, height: 0}}
                              transition={FLUID_SPRINGS.gentleSettle}
                              className={`flex items-center justify-between gap-3 py-3 px-2 -mx-2 rounded-xl transition-colors ${
                                isNew ? 'bg-[#F3F0FF]' : ''
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3F0FF] text-[#5B3FD1]">
                                  <CategoryIcon icon={entry.icon} className="h-4 w-4" />
                                </span>
                                <div className="min-w-0">
                                  <p className="text-xs sm:text-sm font-semibold text-[#14121F] truncate">
                                    {entry.merchant}
                                  </p>
                                  <p className="text-[11px] text-[#57536E] truncate">
                                    {entry.category} · {entry.account} ·{' '}
                                    {entry.scope === 'together' ? 'Together' : 'Private'} ·{' '}
                                    {formatShortDate(entry.date)}
                                  </p>
                                </div>
                              </div>

                              <div className="text-right shrink-0">
                                <p
                                  className={`font-mono text-xs sm:text-sm font-semibold tabular-nums ${
                                    entry.type === 'income' ? 'text-[#146347]' : 'text-[#B02A3A]'
                                  }`}
                                >
                                  {entry.type === 'income' ? '+' : '−'}
                                  {formatCurrency(entry.amount, entry.currency, {
                                    masked: privacyMasked,
                                  })}
                                </p>
                                {entry.currency !== heroCurrency && !privacyMasked && (
                                  <p className="font-mono text-[10px] tabular-nums text-[#57536E]">
                                    ≈ {formatCurrency(converted, heroCurrency)}
                                  </p>
                                )}
                              </div>
                            </motion.div>
                          );
                        })}
                      </AnimatePresence>
                    </div>
                  </div>

                  {/* Live Reactive Monthly Pace Strip */}
                  <div className="border-t border-[#15102A]/[0.08] pt-4 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#14121F]">
                        Monthly Food &amp; Dining Envelope
                      </span>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          budgetRatio > 85
                            ? 'text-[#B02A3A]'
                            : budgetRatio > 68
                              ? 'text-[#9A5B0C]'
                              : 'text-[#146347]'
                        }`}
                      >
                        {budgetRatio}% ·{' '}
                        {budgetRatio > 85
                          ? 'Near limit'
                          : budgetRatio > 68
                            ? 'Watch pace'
                            : 'On track'}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#ECE9F7] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-[width,background-color] duration-300 ${
                          budgetRatio > 85
                            ? 'bg-[#C84050]'
                            : budgetRatio > 68
                              ? 'bg-[#C48228]'
                              : 'bg-[#1F7A5A]'
                        }`}
                        style={{width: `${budgetRatio}%`}}
                      />
                    </div>
                    <p className="text-[11px] text-[#57536E]">
                      Log an expense above or adjust the pace slider below to preview envelope thresholds.
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* ACT 2: Compact Asymmetric Capabilities & Starter Tips (Short Scroll, Hairline Architecture) */}
        <section
          id="capabilities"
          aria-labelledby="capabilities-heading"
          className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-12 sm:py-14 space-y-10"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
            <div>
              <h2
                id="capabilities-heading"
                className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-[#14121F]"
              >
                Quietly modular, private by default
              </h2>
              <p className="mt-1 text-sm text-[#45415C]">
                Enable specialized trackers only when needed and separate shared household budgets from personal accounts.
              </p>
            </div>
            <span className="text-xs font-medium text-[#57536E]">
              Every preview below reacts to your selected currency ({heroCurrency})
            </span>
          </div>

          {/* Asymmetric 12-Column Hairline Bento */}
          <div className="grid grid-cols-1 lg:grid-cols-12 rounded-[24px] border border-[#15102A]/10 bg-white divide-y lg:divide-y-0 lg:divide-x divide-[#15102A]/[0.08] overflow-hidden">
            {/* 01. Track More Modules + Budget Pace Slider */}
            <div className="lg:col-span-7 p-6 sm:p-7 space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[#5B3FD1]">
                    01. Track More &amp; Spending Pace
                  </p>
                  <h3 className="font-display text-lg sm:text-xl font-bold text-[#14121F]">
                    Keep your sidebar minimal until you need more
                  </h3>
                </div>
                <Sparkles className="h-5 w-5 text-[#5B3FD1] shrink-0 mt-0.5" aria-hidden="true" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {TRACK_MORE_ITEMS.map((mod) => {
                  const Icon = mod.icon;
                  const active = enabledPreviewModules.includes(mod.key);
                  return (
                    <button
                      key={mod.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => togglePreviewModule(mod.key)}
                      className={`min-h-[58px] flex items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD1] ${
                        active
                          ? 'border-[#5B3FD1] bg-[#F6F3FF]'
                          : 'border-[#E5E2F0] bg-white hover:border-[#C5C0DA]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                            active
                              ? 'bg-[#5B3FD1] text-white'
                              : 'bg-[#F0EEF8] text-[#45415C]'
                          }`}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#14121F] truncate">
                            {mod.label}
                          </p>
                          <p className="text-[11px] text-[#57536E] truncate">{mod.detail}</p>
                        </div>
                      </div>
                      <span
                        aria-hidden="true"
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                          active ? 'bg-[#5B3FD1] text-white' : 'border border-[#B9B3CF]'
                        }`}
                      >
                        {active && <Check className="h-3 w-3" />}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="border-t border-[#15102A]/[0.07] pt-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="budget-pace-slider" className="font-semibold text-[#14121F]">
                    Preview envelope pace
                  </label>
                  <span className="font-mono font-semibold tabular-nums text-[#45415C]">
                    {budgetRatio}% of monthly limit
                  </span>
                </div>
                <input
                  id="budget-pace-slider"
                  type="range"
                  min={15}
                  max={100}
                  value={budgetRatio}
                  onChange={(e) => setBudgetRatio(Number(e.target.value))}
                  className="w-full accent-[#5B3FD1] cursor-pointer"
                />
              </div>
            </div>

            {/* 02. Together Spaces Interactive Visibility Lens */}
            <div className="lg:col-span-5 p-6 sm:p-7 flex flex-col justify-between gap-5">
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[#5B3FD1]">02. Together Spaces</p>
                <h3 className="font-display text-lg sm:text-xl font-bold text-[#14121F]">
                  Share household bills without exposing personal wallets
                </h3>
                <p className="text-xs sm:text-sm text-[#45415C] leading-relaxed">
                  Switch between Combined, Mine Only, and Together lenses anytime.
                </p>
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div
                    role="group"
                    aria-label="Preview Together visibility lens"
                    className="inline-flex rounded-xl bg-[#F2EFFA] p-0.5"
                  >
                    {(
                      [
                        {id: 'combined' as TogetherLens, label: 'Combined'},
                        {id: 'mine' as TogetherLens, label: 'Mine'},
                        {id: 'together' as TogetherLens, label: 'Together'},
                      ]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={togetherLens === opt.id}
                        onClick={() => setTogetherLens(opt.id)}
                        className={`min-h-[38px] sm:min-h-[32px] rounded-[9px] px-2.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD1] ${
                          togetherLens === opt.id
                            ? 'bg-white text-[#14121F] shadow-xs'
                            : 'text-[#4E4A66] hover:text-[#14121F]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <span className="font-mono text-sm font-bold tabular-nums text-[#5B3FD1]">
                    <AnimatedCurrency
                      value={togetherTotalDisplay}
                      currency={heroCurrency}
                      masked={privacyMasked}
                    />
                  </span>
                </div>

                <div className="divide-y divide-[#15102A]/[0.07] border-t border-[#15102A]/[0.07]">
                  {TOGETHER_ACCOUNTS.map((acc) => {
                    const visible = togetherLens === 'combined' || togetherLens === acc.scope;
                    const isShared = acc.scope === 'together';
                    return (
                      <div
                        key={acc.id}
                        className={`flex items-center justify-between gap-3 py-2.5 transition-opacity ${
                          visible ? 'opacity-100' : 'opacity-35'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                              isShared
                                ? 'bg-[#F3F0FF] text-[#5B3FD1]'
                                : 'bg-[#F1F0F6] text-[#45415C]'
                            }`}
                          >
                            {isShared ? (
                              <Users className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#14121F] truncate">
                              {acc.name}
                            </p>
                            <p className="text-[11px] text-[#57536E] truncate">{acc.owner}</p>
                          </div>
                        </div>
                        <span className="font-mono text-xs font-semibold tabular-nums text-[#14121F] shrink-0">
                          {formatCurrency(
                            convertAmount(acc.phpAmount, 'PHP', heroCurrency, fxRates),
                            heroCurrency,
                            {masked: privacyMasked}
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* 03. Compact Editorial Quick Tips Strip (One-Tap Inject into Hero Command Bar) */}
          <div id="quick-tips" className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-display text-lg sm:text-xl font-bold text-[#14121F]">
                03. Quick tips before you sign in
              </h3>
              <p className="text-xs text-[#57536E]">
                Tap any command below to test it directly in the live ledger above.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 rounded-[22px] border border-[#15102A]/10 bg-white divide-y sm:divide-y-0 sm:divide-x divide-[#15102A]/[0.08] overflow-hidden">
              {QUICK_STARTER_TIPS.map((tip) => (
                <article
                  key={tip.id}
                  className="p-5 flex flex-col justify-between gap-4 hover:bg-[#FCFBFF] transition-colors"
                >
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5B3FD1]">
                      {tip.index} · {tip.label}
                    </p>
                    <h4 className="text-sm font-bold text-[#14121F] leading-snug">{tip.title}</h4>
                    <p className="text-xs leading-relaxed text-[#45415C]">{tip.summary}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTryTip(tip.example)}
                    className="group min-h-[42px] sm:min-h-[34px] inline-flex items-center justify-between gap-2 border-t border-[#15102A]/[0.07] pt-3 text-left text-xs font-semibold text-[#4B31B8] hover:text-[#3A2299] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD1] rounded transition"
                  >
                    <span className="font-mono text-[11px] truncate">{tip.example}</span>
                    <ArrowUpRight
                      className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </button>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet, Minimal Legal & Operator Footer */}
      <footer className="border-t border-[#15102A]/[0.08] bg-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-7 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <StakdMark className="h-6 w-6 shrink-0" />
              <span className="font-display text-sm font-bold text-[#14121F]">
                {BUSINESS_DETAILS.brandName}
              </span>
              <span className="text-xs text-[#57536E]">
                · © {new Date().getFullYear()} · {BUSINESS_DETAILS.jurisdiction}
              </span>
            </div>

            <nav
              aria-label="Legal and policy links"
              className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs"
            >
              {(
                [
                  {tab: 'privacy' as LegalDocTab, label: 'Privacy Policy'},
                  {tab: 'terms' as LegalDocTab, label: 'Terms'},
                  {tab: 'cookies' as LegalDocTab, label: 'Cookies'},
                  {tab: 'refunds' as LegalDocTab, label: 'Pricing & Refunds'},
                  {tab: 'business' as LegalDocTab, label: 'Business & Contact'},
                ]
              ).map((item) => (
                <button
                  key={item.tab}
                  type="button"
                  onClick={() => openLegal(item.tab)}
                  className="inline-flex min-h-[40px] sm:min-h-0 items-center font-medium text-[#45415C] hover:text-[#5B3FD1] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD1] rounded py-1 sm:py-0.5 transition"
                >
                  {item.label}
                </button>
              ))}
              <a
                href={`mailto:${BUSINESS_DETAILS.supportEmail}`}
                className="inline-flex min-h-[40px] sm:min-h-0 items-center font-medium text-[#4B31B8] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD1] rounded py-1 sm:py-0.5"
              >
                {BUSINESS_DETAILS.supportEmail}
              </a>
            </nav>
          </div>

          <p className="text-[11px] leading-relaxed text-[#57536E] border-t border-[#15102A]/[0.06] pt-3.5">
            Personal budgeting software only, not financial, tax, or legal advice. Uses strictly necessary browser storage with zero ad trackers. Exchange rates by{' '}
            <a
              href="https://www.exchangerate-api.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#4B31B8] underline hover:text-[#3A2299]"
            >
              ExchangeRate-API
            </a>
            .
          </p>
        </div>
      </footer>

      <LegalCenterModal
        open={legalOpen}
        activeTab={legalTab}
        onChangeTab={setLegalTab}
        onClose={() => setLegalOpen(false)}
      />
    </div>
  );
};
