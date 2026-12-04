import React, {useState} from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  ArrowRight,
  Download,
  FileSpreadsheet,
  Globe2,
  Home,
  Lock,
  PieChart,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
  Zap,
  type AppIcon,
} from '../components/icons';
import {AnimatePresence, motion, useReducedMotion} from 'motion/react';
import desktopAccountsImg from '../assets/showcase/desktop-accounts.webp';
import desktopNetworthImg from '../assets/showcase/desktop-networth.webp';
import desktopOverviewImg from '../assets/showcase/desktop-overview.webp';
import desktopTransactionsImg from '../assets/showcase/desktop-transactions.webp';
import mobileAccountsImg from '../assets/showcase/mobile-accounts.webp';
import mobileNetworthImg from '../assets/showcase/mobile-networth.webp';
import mobileOverviewImg from '../assets/showcase/mobile-overview.webp';
import mobileQuickentryImg from '../assets/showcase/mobile-quickentry.webp';
import {StakdMark} from '../components/CategoryIcon';
import stakdPuppyPeek from '../assets/brand/stakd-puppy-peek.webp';
import {ContactModal} from '../components/ContactModal';
import {
  BUSINESS_DETAILS,
  LegalCenterModal,
  type LegalDocTab,
} from '../components/LegalCenterModal';
import {useFinance} from '../context/FinanceContext';
import {APP_STAGE_LABEL, CURRENCIES} from '../types/finance';

type ShowcaseId = 'overview' | 'networth' | 'accounts' | 'ledger';

const SHOWCASE_VIEWS: {
  id: ShowcaseId;
  label: string;
  caption: string;
  calloutTitle: string;
  calloutBody: string;
  calloutPos: string;
  pinPos: string;
  desktopImg: string;
  desktopAlt: string;
  mobileImg: string;
  mobileAlt: string;
  icon: AppIcon;
}[] = [
  {
    id: 'overview',
    label: 'Overview',
    caption:
      'Safe to Spend subtracts scheduled bills due before payday from liquid cash, so you see your real daily buffer.',
    calloutTitle: 'Safe to Spend, upfront',
    calloutBody: 'Liquid cash minus bills due before payday—tap "See math" anytime.',
    calloutPos: 'left-4 lg:left-6 bottom-5',
    pinPos: 'left-[48%] top-[27%]',
    desktopImg: desktopOverviewImg,
    desktopAlt: 'Stakd desktop overview showing Safe to Spend, 6-month net worth, and monthly cashflow',
    mobileImg: mobileOverviewImg,
    mobileAlt: 'Stakd mobile home screen showing Safe to Spend and net worth summary',
    icon: Home,
  },
  {
    id: 'networth',
    label: 'Net Worth',
    caption:
      'Keep Liquid Cash, Marketable Assets, and Locked Long-Term funds clearly separated across 161 currencies.',
    calloutTitle: '3-tier liquidity honesty',
    calloutBody: 'Locked funds like MP2 never blend into your everyday spendable cash.',
    calloutPos: 'left-4 lg:left-6 bottom-5',
    pinPos: 'left-[53%] top-[85%]',
    desktopImg: desktopNetworthImg,
    desktopAlt: 'Stakd desktop Net Worth view showing 6-month growth curve and 3-tier liquidity split',
    mobileImg: mobileNetworthImg,
    mobileAlt: 'Stakd mobile Net Worth view with liquidity breakdown',
    icon: PieChart,
  },
  {
    id: 'accounts',
    label: 'Accounts',
    caption:
      'Organize banks, e-wallets, and savings pockets—and update real bank balances in one tap without messing up charts.',
    calloutTitle: 'Snap-to-reality balance sync',
    calloutBody: 'Enter your real bank total with pockets; Stakd adjusts Spendable quietly.',
    calloutPos: 'left-4 lg:left-6 bottom-5',
    pinPos: 'left-[48%] top-[78%]',
    desktopImg: desktopAccountsImg,
    desktopAlt: 'Stakd desktop Accounts screen showing Shared BPI Bills, GoTyme Bank pockets, and SeaBank',
    mobileImg: mobileAccountsImg,
    mobileAlt: 'Stakd mobile Accounts screen with Spendable and Savings Pockets summary',
    icon: Wallet,
  },
  {
    id: 'ledger',
    label: 'Quick Entry & Ledger',
    caption:
      'Log spending in plain English with optional fees and tags, then scan every day on your cashflow calendar.',
    calloutTitle: 'Type once, done in seconds',
    calloutBody: 'Natural-language logging with optional + Fee tracking and a daily calendar.',
    calloutPos: 'left-4 lg:left-6 bottom-5',
    pinPos: 'left-[72%] top-[56%]',
    desktopImg: desktopTransactionsImg,
    desktopAlt: 'Stakd desktop Transactions ledger with filters and daily cashflow calendar',
    mobileImg: mobileQuickentryImg,
    mobileAlt: 'Stakd mobile Quick Entry sheet showing natural-language input, categories, and fee pill',
    icon: ArrowLeftRight,
  },
];

const TRUST_ITEMS = [
  {icon: ShieldCheck, title: 'Zero bank passwords', sub: 'Manual & CSV-first privacy'},
  {icon: Zap, title: 'Offline-first & fast', sub: 'Instant on desktop and mobile'},
  {icon: Lock, title: 'No ads, ever', sub: 'Your financial data stays yours'},
  {icon: Download, title: 'One-click export', sub: 'Clean CSV & JSON anytime'},
] as const;

const GoogleMark: React.FC = () => (
  <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.94-2.91l-3.88-3c-1.07.72-2.45 1.16-4.06 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.09A12 12 0 0 0 12 24Z"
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
  const prefersReduced = useReducedMotion();

  const [activeViewId, setActiveViewId] = useState<ShowcaseId>('overview');
  const [showCallout, setShowCallout] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');

  const [legalOpen, setLegalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalDocTab>('privacy');
  const [contactOpen, setContactOpen] = useState(false);

  const activeView = SHOWCASE_VIEWS.find((v) => v.id === activeViewId) ?? SHOWCASE_VIEWS[0];
  const combinedError = contextAuthError || authError;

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
        setAuthError('Sign-in was interrupted. Allow pop-ups and try again.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-[100svh] flex flex-col bg-white text-[#111116] selection:bg-[#D8D7FA] selection:text-[#111116]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[80] rounded-xl bg-[#111116] px-4 py-2.5 text-sm font-semibold text-white"
      >
        Skip to main content
      </a>

      {/* Quiet Floating Sticky Header */}
      <header className="sticky top-0 z-40 w-full bg-white/88 backdrop-blur-md border-b border-black/[0.045]">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111116]"
          >
            <StakdMark className="h-7 w-7 shrink-0" />
            <div className="leading-none">
              <span className="block font-display text-[17px] font-bold tracking-[-0.03em] text-[#111116]">
                stakd
              </span>
              <span className="mt-0.5 block text-[10px] font-medium tracking-wide text-[#6E6E7D] whitespace-nowrap">
                {APP_STAGE_LABEL}
              </span>
            </div>
          </a>

          <div className="flex items-center gap-2 sm:gap-4">
            <a
              href="#how-it-stacks"
              className="hidden sm:inline-flex min-h-[38px] items-center px-3 rounded-full text-sm font-medium text-[#555563] hover:text-[#111116] transition"
            >
              Features
            </a>
            <button
              type="button"
              onClick={() => setContactOpen(true)}
              className="min-h-[38px] px-3 rounded-full text-sm font-medium text-[#555563] hover:text-[#111116] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111116] transition"
            >
              Contact
            </button>
            <button
              type="button"
              disabled={signingIn}
              onClick={handleGoogleSignIn}
              className="inline-flex min-h-[38px] items-center justify-center rounded-full bg-[#111116] px-4.5 text-sm font-semibold text-white hover:bg-[#272733] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111116] focus-visible:ring-offset-2 disabled:opacity-60 transition whitespace-nowrap"
            >
              <span className="btn-label-stack">
                <span data-hidden={signingIn ? 'true' : undefined}>Sign in</span>
                <span data-hidden={!signingIn ? 'true' : undefined}>Signing in…</span>
              </span>
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        {/* ACT 1: Warm Daylight Hero + Annotated Real-Product Dual-Device Stage */}
        <section id="top" className="relative bg-white">
          <div className="mx-auto max-w-6xl px-5 sm:px-8 pt-10 pb-14 sm:pt-14 sm:pb-20">
            {/* Warm, Clear Masthead */}
            <div className="mx-auto max-w-2xl text-center space-y-5">
              <h1
                className="font-display font-bold tracking-[-0.036em] leading-[1.04] text-[#111116]"
                style={{fontSize: 'clamp(2.45rem, 5.2vw, 4.15rem)'}}
              >
                Know where your money stands.
              </h1>

              <p className="mx-auto max-w-[44ch] text-[16px] sm:text-[19px] leading-[1.56] text-[#555563]">
                A calmer personal finance tracker for people who do not want managing money to feel like a second job.
              </p>

              {combinedError && (
                <p
                  role="alert"
                  className="mx-auto max-w-md flex items-center justify-center gap-2 rounded-2xl bg-[#FCEEEF] px-4 py-2.5 text-xs font-medium text-[#A62938]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{combinedError}</span>
                </p>
              )}

              <div className="pt-3 flex flex-col items-center gap-3">
                <div className="group relative inline-flex flex-col items-center">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none relative z-0 -mb-2.5 flex items-end justify-center select-none"
                  >
                    <span className="absolute bottom-0 h-[52px] w-[96px] rounded-t-full bg-[#EAE2FA]/90 transition-transform duration-300 ease-out group-hover:scale-105 motion-reduce:transform-none" />
                    <img
                      src={stakdPuppyPeek}
                      alt=""
                      width={88}
                      height={56}
                      decoding="async"
                      draggable={false}
                      className="relative z-10 h-[54px] w-[86px] object-contain object-bottom drop-shadow-[0_2px_6px_rgba(95,82,150,0.16)] transition-transform duration-300 ease-out group-hover:-translate-y-1 motion-reduce:transform-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={handleGoogleSignIn}
                    className="relative z-10 min-h-[52px] inline-flex items-center justify-center gap-3 rounded-full bg-[#111116] px-7 text-[15px] font-semibold text-white shadow-[0_14px_34px_-12px_rgba(17,17,22,0.42)] hover:bg-[#242430] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111116] focus-visible:ring-offset-2 disabled:opacity-60 transition"
                  >
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white">
                      <GoogleMark />
                    </span>
                    <span className="btn-label-stack">
                      <span data-hidden={signingIn ? 'true' : undefined}>Continue with Google</span>
                      <span data-hidden={!signingIn ? 'true' : undefined}>Connecting to Google…</span>
                    </span>
                  </button>
                </div>

                <p className="text-xs text-[#6E6E7D]">
                  Free to start on desktop and mobile. By signing in, you agree to our{' '}
                  <button
                    type="button"
                    onClick={() => openLegal('terms')}
                    className="font-medium text-[#3A3A4A] underline underline-offset-2 hover:text-[#111116]"
                  >
                    Terms
                  </button>{' '}
                  and{' '}
                  <button
                    type="button"
                    onClick={() => openLegal('privacy')}
                    className="font-medium text-[#3A3A4A] underline underline-offset-2 hover:text-[#111116]"
                  >
                    Privacy Policy
                  </button>
                  .
                </p>
              </div>
            </div>

            {/* REAL-PRODUCT DUAL-DEVICE STAGE WITH INTERACTIVE SPOTLIGHT CALLOUT */}
            <div className="mt-11 sm:mt-14 mx-auto max-w-[1080px]">
              {/* Desktop & Tablet Dual-Device Composition */}
              <div className="hidden md:block relative pb-8 lg:pb-10">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-10 -bottom-2 h-24 rounded-full bg-[#111116]/[0.07] blur-3xl"
                />

                {/* Authentic macOS Desktop Window Frame */}
                <div className="relative w-[86%] lg:w-[85%] rounded-[20px] lg:rounded-[24px] bg-[#F7F7FA] border border-black/[0.09] shadow-[0_36px_90px_-28px_rgba(17,17,22,0.2),0_4px_16px_-4px_rgba(17,17,22,0.06)] overflow-hidden">
                  <div className="h-9 bg-[#F3F3F6] border-b border-black/[0.06] px-4 flex items-center justify-between select-none">
                    <div className="flex items-center gap-1.5" aria-hidden="true">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F56]/85 border border-black/10" />
                      <span className="h-2.5 w-2.5 rounded-full bg-[#FFBD2E]/85 border border-black/10" />
                      <span className="h-2.5 w-2.5 rounded-full bg-[#27C93F]/85 border border-black/10" />
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-white/80 px-3 py-0.5 text-[11px] font-medium text-[#666675] border border-black/[0.04]">
                      <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                      <span>stakd.app</span>
                    </span>
                    <div className="w-12" aria-hidden="true" />
                  </div>

                  {/* Real 2x Retina Desktop App Screen + Guided Spotlight Pin */}
                  <div className="relative aspect-[16/10] w-full bg-[#F7F7FA] overflow-hidden">
                    {SHOWCASE_VIEWS.map((view) => {
                      const active = view.id === activeView.id;
                      return (
                        <img
                          key={view.id}
                          src={view.desktopImg}
                          alt={active ? view.desktopAlt : ''}
                          aria-hidden={active ? undefined : true}
                          width={2560}
                          height={1600}
                          decoding="async"
                          draggable={false}
                          className={`absolute inset-0 h-full w-full object-cover object-top select-none ${
                            prefersReduced ? '' : 'transition-opacity duration-200'
                          } ${active ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
                        />
                      );
                    })}

                    {/* Interactive Spotlight Pin on Real Feature */}
                    <button
                      type="button"
                      onClick={() => setShowCallout((v) => !v)}
                      aria-expanded={showCallout}
                      aria-label={`Toggle feature note: ${activeView.calloutTitle}`}
                      className={`absolute ${activeView.pinPos} z-20 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#111116]/90 text-white shadow-[0_8px_24px_rgba(17,17,22,0.35)] ring-4 ring-white/85 hover:scale-105 transition`}
                    >
                      <Sparkles weight="fill" className="h-3.5 w-3.5 text-[#D8D6FF]" aria-hidden="true" />
                    </button>

                    {/* Editorial Feature Spotlight Callout Card */}
                    <AnimatePresence mode="wait">
                      {showCallout && (
                        <motion.div
                          key={activeView.id}
                          initial={prefersReduced ? false : {opacity: 0, y: 10}}
                          animate={{opacity: 1, y: 0}}
                          exit={{opacity: 0, y: 6}}
                          transition={{duration: 0.22, ease: [0.22, 1, 0.36, 1]}}
                          className={`absolute ${activeView.calloutPos} z-20 max-w-[268px] rounded-2xl bg-[#161426]/95 backdrop-blur-md px-4 py-3.5 text-white shadow-[0_20px_48px_-14px_rgba(17,17,22,0.55)] border border-white/12`}
                        >
                          <p className="font-display text-sm font-bold text-white leading-snug">
                            {activeView.calloutTitle}
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-[#CBC7E2]">
                            {activeView.calloutBody}
                          </p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                {/* Foreground Tactile iPhone Hardware Frame */}
                <div className="absolute right-0 bottom-0 z-20 w-[218px] lg:w-[258px] rounded-[38px] lg:rounded-[44px] bg-[#18181D] p-[8px] lg:p-[10px] shadow-[0_38px_80px_-18px_rgba(17,17,22,0.44),0_2px_10px_rgba(17,17,22,0.18),inset_0_1px_1px_rgba(255,255,255,0.2)]">
                  <div className="relative flex flex-col w-full rounded-[30px] lg:rounded-[34px] overflow-hidden bg-[#F7F7FA]">
                    <div
                      aria-hidden="true"
                      className="relative z-20 flex h-[28px] lg:h-[32px] shrink-0 items-center justify-between bg-[#F7F7FA] px-4 lg:px-5 text-[9px] lg:text-[10px] font-semibold tracking-tight text-[#141224] select-none"
                    >
                      <span>9:41</span>
                      <span className="h-[14px] lg:h-[16px] w-[56px] lg:w-[66px] rounded-full bg-[#111115]" />
                      <span className="flex items-center gap-1">
                        <span className="h-[7px] w-[14px] rounded-[2.5px] border border-[#141224]/70 p-[1px] flex items-center">
                          <span className="h-full w-full rounded-[1px] bg-[#141224]" />
                        </span>
                      </span>
                    </div>

                    <div className="relative aspect-[390/810] w-full overflow-hidden bg-[#F7F7FA]">
                      {SHOWCASE_VIEWS.map((view) => {
                        const active = view.id === activeView.id;
                        return (
                          <img
                            key={view.id}
                            src={view.mobileImg}
                            alt={active ? view.mobileAlt : ''}
                            aria-hidden={active ? undefined : true}
                            width={780}
                            height={1688}
                            decoding="async"
                            draggable={false}
                            className={`absolute inset-0 h-full w-full object-cover object-top select-none ${
                              prefersReduced ? '' : 'transition-opacity duration-200'
                            } ${active ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Mobile Native iPhone Showcase */}
              <div className="md:hidden flex justify-center">
                <div className="relative w-[278px] rounded-[44px] bg-[#18181D] p-[10px] shadow-[0_32px_70px_-20px_rgba(17,17,22,0.36),inset_0_1px_1px_rgba(255,255,255,0.2)]">
                  <div className="relative flex flex-col w-full rounded-[34px] overflow-hidden bg-[#F7F7FA]">
                    <div
                      aria-hidden="true"
                      className="relative z-20 flex h-[32px] shrink-0 items-center justify-between bg-[#F7F7FA] px-5 text-[10px] font-semibold tracking-tight text-[#141224] select-none"
                    >
                      <span>9:41</span>
                      <span className="h-[16px] w-[68px] rounded-full bg-[#111115]" />
                      <span className="h-[7px] w-[15px] rounded-[2.5px] border border-[#141224]/70 p-[1px] flex items-center">
                        <span className="h-full w-full rounded-[1px] bg-[#141224]" />
                      </span>
                    </div>
                    <div className="relative aspect-[390/810] w-full overflow-hidden bg-[#F7F7FA]">
                      {SHOWCASE_VIEWS.map((view) => {
                        const active = view.id === activeView.id;
                        return (
                          <img
                            key={view.id}
                            src={view.mobileImg}
                            alt={active ? view.mobileAlt : ''}
                            aria-hidden={active ? undefined : true}
                            width={780}
                            height={1688}
                            decoding="async"
                            draggable={false}
                            className={`absolute inset-0 h-full w-full object-cover object-top select-none ${
                              prefersReduced ? '' : 'transition-opacity duration-200'
                            } ${active ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Segmented Screen Switcher */}
              <div className="mt-8 sm:mt-10 flex flex-col items-center gap-3.5">
                <div
                  role="tablist"
                  aria-label="Inspect Stakd screens"
                  className="grid grid-cols-2 sm:inline-flex items-center justify-center gap-1 w-full max-w-[340px] sm:w-auto sm:max-w-none rounded-2xl sm:rounded-full bg-[#F2F2F5] p-1"
                >
                  {SHOWCASE_VIEWS.map((view) => {
                    const Icon = view.icon;
                    const active = activeViewId === view.id;
                    return (
                      <button
                        key={view.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setActiveViewId(view.id);
                          setShowCallout(true);
                        }}
                        className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl sm:rounded-full px-3 sm:px-4 text-xs sm:text-[13px] font-semibold whitespace-nowrap transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111116] ${
                          active
                            ? 'bg-white text-[#111116] shadow-[0_2px_8px_rgba(17,17,22,0.08)]'
                            : 'text-[#5C5C6B] hover:text-[#111116]'
                        }`}
                      >
                        <Icon
                          weight={active ? 'fill' : 'regular'}
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        <span>{view.label}</span>
                      </button>
                    );
                  })}
                </div>

                <p className="max-w-[54ch] min-h-[4.5rem] sm:min-h-[3rem] text-center text-sm text-[#555563] leading-relaxed">
                  {activeView.caption}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ACT 2: Clean 4-Point Trust Bar + Warm Inline-Pill Manifesto */}
        <section className="bg-white border-t border-black/[0.05]">
          <div className="mx-auto max-w-5xl px-5 sm:px-8 py-14 sm:py-20 space-y-14 sm:space-y-18">
            {/* Compact Trust Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 rounded-3xl bg-[#F8F8FA] border border-black/[0.05] px-5 py-5 sm:px-7">
              {TRUST_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="flex items-start gap-3">
                    <Icon
                      weight="duotone"
                      className="h-5 w-5 shrink-0 mt-0.5 text-[#1B7354]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-xs sm:text-[13px] font-semibold text-[#111116] leading-snug">
                        {item.title}
                      </p>
                      <p className="text-[11px] sm:text-xs text-[#666675] mt-0.5">{item.sub}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Warm Inline-Pill Editorial Manifesto */}
            <div className="mx-auto max-w-3xl text-center">
              <p className="font-display text-[1.35rem] sm:text-[1.85rem] font-medium tracking-[-0.022em] leading-[1.65] text-[#2A2A35]">
                Stakd is a personal finance app that fits everyday life. Track accounts across{' '}
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#FDF2D8] px-2.5 py-0.5 text-[#7C4C09] font-semibold align-baseline">
                  <Globe2 weight="duotone" className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" aria-hidden="true" />
                  <span>{CURRENCIES.length} currencies</span>
                </span>{' '}
                with{' '}
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#E4F6EE] px-2.5 py-0.5 text-[#155E43] font-semibold align-baseline">
                  <Zap weight="duotone" className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" aria-hidden="true" />
                  <span>plain-English logging</span>
                </span>{' '}
                or{' '}
                <span className="whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#E9F1FD] px-2.5 py-0.5 text-[#224B96] font-semibold align-baseline">
                    <FileSpreadsheet className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" aria-hidden="true" />
                    <span>CSV imports</span>
                  </span>
                  ,
                </span>{' '}
                see what is{' '}
                <span className="whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#ECEAFD] px-2.5 py-0.5 text-[#463A82] font-semibold align-baseline">
                    <Wallet weight="duotone" className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" aria-hidden="true" />
                    <span>safe to spend</span>
                  </span>
                  ,
                </span>{' '}
                and share bills inside{' '}
                <span className="whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#FDECEF] px-2.5 py-0.5 text-[#9B2940] font-semibold align-baseline">
                    <Users weight="duotone" className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" aria-hidden="true" />
                    <span>your household space</span>
                  </span>
                  .
                </span>
              </p>
            </div>
          </div>
        </section>

        {/* ACT 3: SCROLL-STACKING STORY CHAPTERS (Literally "Stakd" as you scroll!) */}
        <section id="how-it-stacks" className="bg-white pb-16 sm:pb-24">
          <div className="mx-auto max-w-5xl px-5 sm:px-8 space-y-6 sm:space-y-8">
            {/* CHAPTER 1: Mint-Emerald — Fast Natural-Language Logging */}
            <article className="md:sticky md:top-20 z-10 rounded-[30px] sm:rounded-[36px] bg-[#E8F6F0] text-[#113528] p-7 sm:p-11 lg:p-14 shadow-[0_24px_60px_-30px_rgba(17,53,40,0.22)] border border-[#1B7354]/[0.1]">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
                <div className="lg:col-span-6 space-y-4">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-1 text-xs font-semibold text-[#186046]">
                    <Zap weight="duotone" className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Quick Entry</span>
                  </span>
                  <h2 className="font-display text-2xl sm:text-[2.25rem] font-bold tracking-[-0.03em] leading-[1.08] text-[#113528]">
                    Tap, type, done in three seconds.
                  </h2>
                  <p className="text-[15px] sm:text-base leading-[1.6] text-[#285343] max-w-[38ch]">
                    Write &ldquo;245 coffee gotyme&rdquo; or &ldquo;3k transfer bpi to maya&rdquo;. Stakd detects the amount, category, account, and optional bank fee—so tracking daily spending never feels like data entry.
                  </p>
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    className="pt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-[#113528] hover:text-[#1B7354] transition"
                  >
                    <span>Start tracking free</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="lg:col-span-6 flex justify-center lg:justify-end">
                  <div className="w-full max-w-[310px] rounded-[26px] bg-white p-2.5 shadow-[0_28px_60px_-20px_rgba(17,53,40,0.28)] sm:rotate-[1.4deg] border border-black/[0.06] overflow-hidden">
                    <img
                      src={mobileQuickentryImg}
                      alt="Stakd Quick Entry sheet parsing natural language with categories and optional fee pill"
                      width={780}
                      height={1688}
                      loading="lazy"
                      decoding="async"
                      className="w-full aspect-[390/490] object-cover object-top rounded-[18px] select-none"
                    />
                  </div>
                </div>
              </div>
            </article>

            {/* CHAPTER 2: Warm Lavender — Shared Space with Private Wallets */}
            <article className="md:sticky md:top-24 z-20 rounded-[30px] sm:rounded-[36px] bg-[#ECEAFD] text-[#181433] p-7 sm:p-11 lg:p-14 shadow-[0_26px_64px_-28px_rgba(48,38,110,0.24)] border border-[#5F5296]/[0.12]">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
                {/* Visual Left on Desktop for Alternating Editorial Rhythm */}
                <div className="order-2 lg:order-1 lg:col-span-6 flex justify-center lg:justify-start">
                  <div className="relative w-full max-w-[390px] sm:-rotate-[1.2deg]">
                    {/* Floating Partner Avatar Pill (Monarch-inspired warmth, Stakd identity) */}
                    <div className="relative z-20 mb-[-16px] ml-auto mr-4 w-fit flex items-center gap-3 rounded-2xl bg-white px-4 py-2.5 shadow-[0_14px_34px_-12px_rgba(24,20,51,0.2)] border border-black/[0.05]">
                      <div className="flex items-center -space-x-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1B7354] text-xs font-bold text-white ring-2 ring-white">
                          AS
                        </span>
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#5F5296] text-xs font-bold text-white ring-2 ring-white">
                          SR
                        </span>
                      </div>
                      <div className="text-left">
                        <p className="text-xs font-bold text-[#181433] leading-tight">Alex &amp; Sam</p>
                        <p className="text-[11px] text-[#57536E]">Household &amp; Travel</p>
                      </div>
                    </div>

                    {/* Clean Shared vs Private Card */}
                    <div className="rounded-[24px] bg-white p-4 sm:p-6 shadow-[0_26px_58px_-20px_rgba(24,20,51,0.22)] border border-black/[0.06] space-y-4">
                      <div className="flex items-center justify-between border-b border-black/[0.06] pb-3.5">
                        <span className="text-xs font-semibold text-[#57536E]">Shared accounts</span>
                        <span className="rounded-full bg-[#ECEAFD] px-2.5 py-0.5 text-[11px] font-semibold text-[#4B3F7D]">
                          Synced live
                        </span>
                      </div>
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full bg-[#C83737] text-[10px] sm:text-[11px] font-bold text-white">
                              BPI
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-semibold text-[#181433] truncate">
                                Shared BPI Bills
                              </p>
                              <p className="text-[11px] sm:text-xs text-[#57536E]">Visible to both</p>
                            </div>
                          </div>
                          <span className="text-xs sm:text-sm font-bold tabular-nums text-[#181433] shrink-0">
                            ₱28,400.00
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2.5 rounded-2xl bg-[#F7F7FA] px-3 py-2.5 sm:px-3.5 sm:py-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full bg-[#00C4CC] text-[10px] sm:text-[11px] font-bold text-[#092C30]">
                              GO
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-semibold text-[#181433] truncate">
                                GoTyme Bank
                              </p>
                              <p className="text-[11px] sm:text-xs text-[#57536E]">Hidden from space</p>
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 sm:px-2.5 py-1 text-[10px] sm:text-[11px] font-semibold text-[#4B3F7D] border border-black/[0.06] shrink-0">
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            <span>Private</span>
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="order-1 lg:order-2 lg:col-span-6 space-y-4">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-1 text-xs font-semibold text-[#4B3F7D]">
                    <Users weight="duotone" className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Shared Spaces</span>
                  </span>
                  <h2 className="font-display text-2xl sm:text-[2.25rem] font-bold tracking-[-0.03em] leading-[1.08] text-[#181433]">
                    One household, separate personal wallets.
                  </h2>
                  <p className="text-[15px] sm:text-base leading-[1.6] text-[#3F3A61] max-w-[38ch]">
                    Track rent, utilities, and travel budgets together with a partner or family—while personal bank balances and pockets remain completely private to your login.
                  </p>
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    className="pt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-[#181433] hover:text-[#4B3F7D] transition"
                  >
                    <span>Set up a shared space</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>

            {/* CHAPTER 3: Deep Ink Obsidian — Honest Clarity, Modular by Choice */}
            <article className="md:sticky md:top-28 z-30 rounded-[30px] sm:rounded-[36px] bg-[#161426] text-white p-7 sm:p-11 lg:p-14 shadow-[0_32px_72px_-26px_rgba(17,17,22,0.5)] border border-white/10">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
                <div className="lg:col-span-5 space-y-4">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-xs font-semibold text-[#D9D6FF]">
                    <PieChart className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Honest Net Worth</span>
                  </span>
                  <h2 className="font-display text-2xl sm:text-[2.25rem] font-bold tracking-[-0.03em] leading-[1.08] text-white">
                    See enough, not everything at once.
                  </h2>
                  <p className="text-[15px] sm:text-base leading-[1.6] text-[#C4C0DB] max-w-[38ch]">
                    Know what is liquid, what is invested, and what is locked away. Start simple and switch on credit cards, loans, insurance, or forex only when you actually want them.
                  </p>
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    className="pt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-[#D9D6FF] hover:text-white transition"
                  >
                    <span>Explore your net worth</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="lg:col-span-7 flex justify-center lg:justify-end">
                  <div className="w-full max-w-[500px] rounded-[22px] bg-white p-2 shadow-[0_28px_60px_-20px_rgba(0,0,0,0.65)] sm:rotate-[1deg] overflow-hidden">
                    <img
                      src={desktopNetworthImg}
                      alt="Stakd Net Worth screen separating Liquid Cash, Marketable Assets, and Locked Long-Term holdings"
                      width={2560}
                      height={1600}
                      loading="lazy"
                      decoding="async"
                      className="w-full aspect-[16/10] object-cover object-right-bottom rounded-[15px] select-none"
                    />
                  </div>
                </div>
              </div>
            </article>
          </div>
        </section>

        {/* ACT 4: Calm Closing Invitation */}
        <section className="border-t border-black/[0.06] bg-[#F8F8FA]">
          <div className="mx-auto max-w-3xl px-5 sm:px-8 py-16 sm:py-22 text-center space-y-6">
            <h2
              className="font-display font-bold tracking-[-0.032em] leading-[1.1] text-[#111116]"
              style={{fontSize: 'clamp(1.85rem, 3.8vw, 2.75rem)'}}
            >
              Ready to see your money clearly?
            </h2>
            <p className="mx-auto max-w-[44ch] text-[15px] sm:text-base text-[#555563]">
              Start free in seconds with Google. No bank linking required, and you can export everything to CSV or JSON whenever you want.
            </p>
            <div className="pt-1">
              <button
                type="button"
                disabled={signingIn}
                onClick={handleGoogleSignIn}
                className="min-h-[52px] inline-flex items-center justify-center gap-3 rounded-full bg-[#111116] px-7 text-[15px] font-semibold text-white shadow-[0_14px_34px_-12px_rgba(17,17,22,0.42)] hover:bg-[#242430] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111116] focus-visible:ring-offset-2 disabled:opacity-60 transition"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white">
                  <GoogleMark />
                </span>
                <span>{signingIn ? 'Connecting to Google…' : 'Continue with Google'}</span>
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet, Minimal Legal & Operator Footer */}
      <footer className="border-t border-black/[0.06] bg-white">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 py-7 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <StakdMark className="h-6 w-6 shrink-0" />
              <span className="font-display text-sm font-bold text-[#111116]">
                {BUSINESS_DETAILS.brandName}
              </span>
              <span className="text-xs text-[#666675]">
                {APP_STAGE_LABEL} · © {new Date().getFullYear()} {BUSINESS_DETAILS.jurisdiction}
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
                  className="inline-flex min-h-[40px] sm:min-h-0 items-center font-medium text-[#555563] hover:text-[#111116] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111116] rounded py-1 sm:py-0.5 transition"
                >
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setContactOpen(true)}
                className="inline-flex min-h-[40px] sm:min-h-0 items-center font-medium text-[#555563] hover:text-[#111116] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111116] rounded py-1 sm:py-0.5 transition"
              >
                Contact
              </button>
              <a
                href={`mailto:${BUSINESS_DETAILS.supportEmail}`}
                className="inline-flex min-h-[40px] sm:min-h-0 items-center font-medium text-[#3A3A4A] hover:text-[#111116] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111116] rounded py-1 sm:py-0.5"
              >
                {BUSINESS_DETAILS.supportEmail}
              </a>
            </nav>
          </div>

          <p className="text-[11px] leading-relaxed text-[#666675] border-t border-black/[0.05] pt-3.5">
            Personal budgeting software only, not financial, tax, or legal advice. Uses strictly necessary browser storage with zero ad trackers. Exchange rates by{' '}
            <a
              href="https://www.exchangerate-api.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#3A3A4A] underline hover:text-[#111116]"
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

      <ContactModal open={contactOpen} onClose={() => setContactOpen(false)} />
    </div>
  );
};
