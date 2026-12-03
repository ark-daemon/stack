import React, {useState} from 'react';
import {
  AlertCircle,
  Globe2,
  Layers,
  LayoutGrid,
  Lock,
  Users,
  Wallet,
  Zap,
} from '../components/icons';
import {motion, useReducedMotion} from 'motion/react';
import {StakdMark} from '../components/CategoryIcon';
import {ContactModal} from '../components/ContactModal';
import {
  BUSINESS_DETAILS,
  LegalCenterModal,
  type LegalDocTab,
} from '../components/LegalCenterModal';
import {useFinance} from '../context/FinanceContext';
import {APP_STAGE_LABEL, CURRENCIES} from '../types/finance';

type StackCardId = 'safe' | 'tiers' | 'shared';

const STACK_CARDS: {id: StackCardId; label: string}[] = [
  {id: 'safe', label: 'Safe to Spend'},
  {id: 'tiers', label: 'Liquidity Tiers'},
  {id: 'shared', label: 'Shared Space'},
];

const LIQUIDITY_ROWS = [
  {label: 'Liquid', detail: 'Banks & e-wallets', share: 41, color: '#4ADEA8'},
  {label: 'Marketable', detail: 'Stocks & ETFs', share: 48, color: '#CCCCFF'},
  {label: 'Locked', detail: 'MP2 & time deposits', share: 11, color: '#F3B768'},
] as const;

const PILLARS = [
  {
    icon: Zap,
    title: 'Log in plain English',
    body: 'Type "245 coffee gotyme" or "3k transfer bpi to maya". Balances update right away without linking bank passwords.',
  },
  {
    icon: LayoutGrid,
    title: 'Modular by choice',
    body: 'Start with everyday accounts and budgets. Enable credit cards, investments, loans, insurance, or forex only when you use them.',
  },
  {
    icon: Globe2,
    title: `Built for ${CURRENCIES.length} currencies`,
    body: 'Track local banks alongside USD, EUR, JPY, or SGD. Totals convert cleanly so multi-currency money stays legible.',
  },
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

  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [deckHovered, setDeckHovered] = useState(false);

  const [legalOpen, setLegalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalDocTab>('privacy');
  const [contactOpen, setContactOpen] = useState(false);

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

  const cardTransition = prefersReduced
    ? {duration: 0.14}
    : {type: 'spring' as const, stiffness: 280, damping: 28, mass: 0.9};

  const getSlotStyle = (slot: number) => {
    if (prefersReduced) {
      if (slot === 0) return {y: 78, x: 0, scale: 1, rotate: 0, opacity: 1};
      if (slot === 1) return {y: 38, x: 0, scale: 0.96, rotate: 0, opacity: 0.96};
      return {y: 0, x: 0, scale: 0.92, rotate: 0, opacity: 0.92};
    }
    if (slot === 0) {
      return {
        y: deckHovered ? 90 : 78,
        x: 0,
        scale: 1,
        rotate: 0,
        opacity: 1,
      };
    }
    if (slot === 1) {
      return {
        y: deckHovered ? 34 : 38,
        x: deckHovered ? 8 : 0,
        scale: 0.96,
        rotate: deckHovered ? 1.4 : 0.6,
        opacity: 0.98,
      };
    }
    return {
      y: deckHovered ? -14 : 0,
      x: deckHovered ? -8 : 0,
      scale: 0.92,
      rotate: deckHovered ? -1.6 : -0.7,
      opacity: 0.95,
    };
  };

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#F7F7FA] text-[#141224] selection:bg-[#CCCCFF]/75 selection:text-[#141224]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[80] rounded-xl bg-[#141224] px-4 py-2.5 text-sm font-semibold text-white"
      >
        Skip to main content
      </a>

      {/* Quiet Single-Row Header */}
      <header className="w-full">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 h-16 sm:h-20 flex items-center justify-between gap-4">
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5F5296]"
          >
            <StakdMark className="h-7 w-7 shrink-0" />
            <div className="leading-none">
              <span className="block font-display text-lg font-bold tracking-[-0.03em] text-[#141224]">
                stakd
              </span>
              <span className="mt-0.5 block text-[10px] font-medium tracking-wide text-[#6B6682] whitespace-nowrap">
                {APP_STAGE_LABEL}
              </span>
            </div>
          </a>

          <div className="flex items-center gap-2 sm:gap-4">
            <button
              type="button"
              onClick={() => setContactOpen(true)}
              className="min-h-[40px] px-2.5 rounded-xl text-sm font-medium text-[#514E66] hover:text-[#141224] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5F5296] transition"
            >
              Contact
            </button>
            <button
              type="button"
              disabled={signingIn}
              onClick={handleGoogleSignIn}
              className="btn-primary inline-flex min-h-[40px] items-center justify-center rounded-xl px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5F5296] focus-visible:ring-offset-2 disabled:opacity-60 whitespace-nowrap"
            >
              {signingIn ? 'Signing in…' : 'Sign in'}
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        {/* HERO: Calm Left Editorial Column + Sculptural Tactile Card Stack */}
        <section id="top" className="mx-auto max-w-6xl px-5 sm:px-8 pt-6 pb-16 sm:pt-12 sm:pb-24 lg:pt-16 lg:pb-28">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            {/* Left: Quiet Typography & Primary Sign-In */}
            <div className="lg:col-span-6 space-y-6">
              <div className="space-y-4">
                <h1
                  className="font-display font-bold tracking-[-0.032em] leading-[1.06] text-[#141224] max-w-[14ch]"
                  style={{fontSize: 'clamp(2.3rem, 4.1vw, 3.55rem)'}}
                >
                  Every account, stacked in one quiet view.
                </h1>

                <p className="max-w-[40ch] text-[15px] sm:text-[17px] leading-[1.6] text-[#514E66]">
                  See what is safe to spend before payday, separate liquid cash from locked savings, and keep personal wallets out of shared spaces.
                </p>
              </div>

              {(contextAuthError || authError) && (
                <p
                  role="alert"
                  className="max-w-md flex items-start gap-2 rounded-2xl bg-[#FCEEEF] px-4 py-3 text-xs font-medium text-[#A62938]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{contextAuthError || authError}</span>
                </p>
              )}

              <div className="space-y-3 pt-1">
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={handleGoogleSignIn}
                  className="btn-primary min-h-[52px] w-full sm:w-auto inline-flex items-center justify-center gap-3 rounded-2xl px-6 text-[15px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5F5296] focus-visible:ring-offset-2 disabled:opacity-60"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white">
                    <GoogleMark />
                  </span>
                  <span>{signingIn ? 'Connecting to Google…' : 'Continue with Google'}</span>
                </button>

                <p className="text-[13px] text-[#514E66]">
                  Free to start. No bank passwords required.
                </p>

                <p className="text-xs text-[#6B6682]">
                  By signing in, you agree to our{' '}
                  <button
                    type="button"
                    onClick={() => openLegal('terms')}
                    className="font-medium text-[#4B3F7D] underline underline-offset-2 hover:text-[#3B3166] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5F5296] rounded"
                  >
                    Terms
                  </button>{' '}
                  and{' '}
                  <button
                    type="button"
                    onClick={() => openLegal('privacy')}
                    className="font-medium text-[#4B3F7D] underline underline-offset-2 hover:text-[#3B3166] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5F5296] rounded"
                  >
                    Privacy Policy
                  </button>
                  .
                </p>
              </div>
            </div>

            {/* Right: Tactile Stacked Cards Sculpture */}
            <div className="lg:col-span-6 flex flex-col items-center lg:items-end">
              <div className="w-full max-w-[440px]">
                {/* Stack Stage */}
                <div
                  className="relative h-[368px] sm:h-[388px] w-full select-none"
                  onMouseEnter={() => setDeckHovered(true)}
                  onMouseLeave={() => setDeckHovered(false)}
                >
                  {STACK_CARDS.map((card, idx) => {
                    const slot = (idx - activeIndex + STACK_CARDS.length) % STACK_CARDS.length;
                    const isFront = slot === 0;
                    const zIndex = slot === 0 ? 30 : slot === 1 ? 20 : 10;
                    const target = getSlotStyle(slot);

                    return (
                      <motion.div
                        key={card.id}
                        initial={false}
                        animate={target}
                        transition={cardTransition}
                        style={{zIndex}}
                        onClick={() => {
                          if (!isFront) setActiveIndex(idx);
                        }}
                        role={isFront ? undefined : 'button'}
                        tabIndex={isFront ? undefined : 0}
                        aria-label={isFront ? undefined : `Bring ${card.label} card to front`}
                        onKeyDown={(e) => {
                          if (!isFront && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault();
                            setActiveIndex(idx);
                          }
                        }}
                        className={`absolute inset-x-0 top-4 rounded-[22px] px-5 py-4 sm:px-6 sm:py-5 will-change-transform ${
                          isFront ? 'cursor-default' : 'cursor-pointer'
                        } ${
                          card.id === 'safe'
                            ? 'bg-white text-[#141224] shadow-[0_24px_54px_-18px_rgba(20,18,36,0.16),0_2px_8px_rgba(20,18,36,0.05)]'
                            : card.id === 'tiers'
                              ? 'bg-[#141224] text-[#F5F4FC] shadow-[0_26px_58px_-18px_rgba(20,18,36,0.34),inset_0_1px_0_rgba(255,255,255,0.12)]'
                              : 'bg-[#E2E0FC] text-[#141224] shadow-[0_22px_50px_-18px_rgba(68,58,128,0.22),inset_0_1px_0_rgba(255,255,255,0.75)]'
                        }`}
                      >
                        {card.id === 'safe' && (
                          <div className="space-y-5">
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2.5">
                                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EBF7F2] text-[#1F7A5A]">
                                  <Wallet weight="duotone" className="h-4 w-4" aria-hidden="true" />
                                </span>
                                <span className="text-xs sm:text-sm font-semibold text-[#141224]">
                                  Safe to Spend
                                </span>
                              </div>
                              <span className="rounded-full bg-[#F1F0F8] px-2.5 py-0.5 text-[11px] font-medium text-[#514E66]">
                                Until Dec 15
                              </span>
                            </div>

                            <div className={`space-y-5 transition-opacity duration-200 ${isFront ? 'opacity-100' : 'opacity-0'}`}>
                              <div>
                                <p className="font-display text-[2rem] sm:text-[2.25rem] font-bold tracking-[-0.03em] leading-none tabular-nums text-[#141224]">
                                  ₱245,486.00
                                </p>
                                <p className="mt-2 text-xs text-[#514E66]">
                                  Real cash left after bills scheduled before payday
                                </p>
                              </div>

                              <div className="border-t border-[#141224]/[0.08] pt-4 space-y-2 text-xs sm:text-[13px]">
                                <div className="flex items-center justify-between gap-3">
                                  <span className="text-[#514E66]">Liquid cash across 5 accounts</span>
                                  <span className="font-semibold tabular-nums text-[#141224]">
                                    ₱265,850.00
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-3">
                                  <span className="text-[#514E66]">3 bills due before Dec 15</span>
                                  <span className="font-semibold tabular-nums text-[#B02A3A]">
                                    −₱20,364.00
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>
                        )}

                        {card.id === 'tiers' && (
                          <div className="space-y-5">
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2.5">
                                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-[#CCCCFF]">
                                  <Layers weight="duotone" className="h-4 w-4" aria-hidden="true" />
                                </span>
                                <span className="text-xs sm:text-sm font-semibold text-[#F5F4FC]">
                                  Liquidity Tiers
                                </span>
                              </div>
                              <span className="text-xs sm:text-sm font-semibold tabular-nums text-[#CCCCFF]">
                                ₱1,272,619
                              </span>
                            </div>

                            <div className={`space-y-4 transition-opacity duration-200 ${isFront ? 'opacity-100' : 'opacity-0'}`}>
                              <div className="space-y-3 pt-0.5">
                                {LIQUIDITY_ROWS.map((row) => (
                                  <div key={row.label} className="space-y-1.5">
                                    <div className="flex items-baseline justify-between gap-2 text-xs">
                                      <div className="flex items-baseline gap-2 min-w-0">
                                        <span className="font-semibold text-[#F5F4FC]">
                                          {row.label}
                                        </span>
                                        <span className="text-[#B4AFCE] truncate">{row.detail}</span>
                                      </div>
                                      <span className="font-semibold tabular-nums text-[#F5F4FC] shrink-0">
                                        {row.share}%
                                      </span>
                                    </div>
                                    <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                                      <div
                                        className="h-full rounded-full"
                                        style={{width: `${row.share}%`, backgroundColor: row.color}}
                                      />
                                    </div>
                                  </div>
                                ))}
                              </div>

                              <p className="border-t border-white/10 pt-3 text-xs text-[#B4AFCE]">
                                Locked funds stay separated from everyday cash.
                              </p>
                            </div>
                          </div>
                        )}

                        {card.id === 'shared' && (
                          <div className="space-y-5">
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2.5">
                                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/80 text-[#4B3F7D]">
                                  <Users weight="duotone" className="h-4 w-4" aria-hidden="true" />
                                </span>
                                <span className="text-xs sm:text-sm font-semibold text-[#141224]">
                                  Shared Space
                                </span>
                              </div>
                              <span className="rounded-full bg-white/75 px-2.5 py-0.5 text-[11px] font-medium text-[#3F3766]">
                                Household &amp; Travel
                              </span>
                            </div>

                            <div className={`space-y-4 transition-opacity duration-200 ${isFront ? 'opacity-100' : 'opacity-0'}`}>
                              <div className="divide-y divide-[#141224]/[0.1] border-y border-[#141224]/[0.1]">
                                <div className="flex items-center justify-between gap-3 py-3">
                                  <div className="min-w-0">
                                    <p className="text-sm font-semibold text-[#141224] truncate">
                                      Shared BPI Bills
                                    </p>
                                    <p className="text-xs text-[#3F3766]">Visible to both members</p>
                                  </div>
                                  <span className="text-sm font-semibold tabular-nums text-[#141224] shrink-0">
                                    ₱28,400.00
                                  </span>
                                </div>

                                <div className="flex items-center justify-between gap-3 py-3">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <Lock
                                      weight="duotone"
                                      className="h-4 w-4 shrink-0 text-[#4B3F7D]"
                                      aria-hidden="true"
                                    />
                                    <div className="min-w-0">
                                      <p className="text-sm font-semibold text-[#141224] truncate">
                                        Personal GoTyme
                                      </p>
                                      <p className="text-xs text-[#3F3766]">Private to your login</p>
                                    </div>
                                  </div>
                                  <span className="text-xs font-semibold text-[#3F3766] shrink-0">
                                    Private
                                  </span>
                                </div>
                              </div>

                              <p className="text-xs text-[#3F3766]">
                                Split rent and trips without exposing personal balances.
                              </p>
                            </div>
                          </div>
                        )}
                      </motion.div>
                    );
                  })}
                </div>

                {/* Tactile Stack Switcher + Honest Example Label */}
                <div className="mt-4 flex flex-col items-center gap-2.5">
                  <div
                    role="group"
                    aria-label="Inspect stacked layers"
                    className="grid w-full max-w-[360px] grid-cols-3 gap-1 rounded-2xl bg-[#ECEAF5] p-1"
                  >
                    {STACK_CARDS.map((card, idx) => {
                      const active = activeIndex === idx;
                      return (
                        <button
                          key={card.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setActiveIndex(idx)}
                          className={`min-h-[38px] sm:min-h-[34px] rounded-xl px-2 text-[11px] sm:text-xs font-semibold whitespace-nowrap transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5F5296] ${
                            active
                              ? 'bg-white text-[#141224] shadow-[0_1px_3px_rgba(20,18,36,0.08)]'
                              : 'text-[#514E66] hover:text-[#141224]'
                          }`}
                        >
                          {card.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-[#6B6682]">
                    Illustrative figures. Tap any card to bring it forward.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* COMPACT EDITORIAL OVERVIEW: Three Quiet Pillars, Zero Boxed Cards */}
        <section
          aria-labelledby="overview-heading"
          className="border-t border-[#141224]/[0.08] bg-white"
        >
          <div className="mx-auto max-w-6xl px-5 sm:px-8 py-14 sm:py-20 space-y-10">
            <h2
              id="overview-heading"
              className="font-display text-2xl sm:text-[1.85rem] font-bold tracking-[-0.026em] text-[#141224] max-w-md"
            >
              Built for how real money moves
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-9 lg:gap-12">
              {PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <div
                    key={pillar.title}
                    className="border-t border-[#141224]/[0.09] pt-5 space-y-2.5"
                  >
                    <Icon
                      weight="duotone"
                      className="h-5 w-5 text-[#5F5296]"
                      aria-hidden="true"
                    />
                    <h3 className="font-display text-base font-bold text-[#141224]">
                      {pillar.title}
                    </h3>
                    <p className="text-sm leading-[1.6] text-[#514E66]">{pillar.body}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet, Minimal Legal & Operator Footer */}
      <footer className="border-t border-[#141224]/[0.08] bg-white">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 py-7 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <StakdMark className="h-6 w-6 shrink-0" />
              <span className="font-display text-sm font-bold text-[#141224]">
                {BUSINESS_DETAILS.brandName}
              </span>
              <span className="text-xs text-[#57536E]">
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
                  className="inline-flex min-h-[40px] sm:min-h-0 items-center font-medium text-[#45415C] hover:text-[#5F5296] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5F5296] rounded py-1 sm:py-0.5 transition"
                >
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setContactOpen(true)}
                className="inline-flex min-h-[40px] sm:min-h-0 items-center font-medium text-[#45415C] hover:text-[#5F5296] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5F5296] rounded py-1 sm:py-0.5 transition"
              >
                Contact
              </button>
              <a
                href={`mailto:${BUSINESS_DETAILS.supportEmail}`}
                className="inline-flex min-h-[40px] sm:min-h-0 items-center font-medium text-[#4B3F7D] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5F5296] rounded py-1 sm:py-0.5"
              >
                {BUSINESS_DETAILS.supportEmail}
              </a>
            </nav>
          </div>

          <p className="text-[11px] leading-relaxed text-[#57536E] border-t border-[#141224]/[0.06] pt-3.5">
            Personal budgeting software only, not financial, tax, or legal advice. Uses strictly necessary browser storage with zero ad trackers. Exchange rates by{' '}
            <a
              href="https://www.exchangerate-api.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#4B3F7D] underline hover:text-[#3B3166]"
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
