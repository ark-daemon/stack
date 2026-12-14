import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import NumberFlow from '@number-flow/react';
import {AnimatePresence, motion, useReducedMotion} from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  Car,
  Check,
  CheckCircle2,
  Coffee,
  Eye,
  EyeOff,
  Gift,
  Globe2,
  Landmark,
  Loader2,
  Lock,
  Mail,
  Moon,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Sun,
  TrendingUp,
  Users,
  Zap,
} from '../components/icons';
import {AnimatedCurrency} from '../components/AnimatedNumber';
import {ContactModal} from '../components/ContactModal';
import {GoogleSignInButton} from '../components/GoogleSignInButton';
import {LegalCenterModal, type LegalDocTab} from '../components/LegalCenterModal';
import {StakdJumpingPuppy} from '../components/StakdJumpingPuppy';
import {StakdMark} from '../components/StakdMark';
import {Tooltip} from '../components/Tooltip';
import {useFinance} from '../context/FinanceContext';
import {toast} from 'sonner';
import {MOTION_EASINGS} from '../lib/fluidPhysics';
import {triggerHaptic} from '../lib/haptics';

type PageRoute = 'hero' | 'signin';
type LayerId = 'spend' | 'bills' | 'shared' | 'savings';

interface SampleTx {
  id: string;
  label: string;
  category: string;
  account: string;
  amount: number;
  cashback: number;
  icon: 'coffee' | 'ride' | 'food';
}

const PRESETS: Array<Omit<SampleTx, 'id'> & {chip: string}> = [
  {
    chip: '180 coffee',
    label: 'Pickup Coffee',
    category: 'Coffee',
    account: 'GoTyme',
    amount: 180,
    cashback: 5.4,
    icon: 'coffee',
  },
  {
    chip: '450 grab',
    label: 'GrabCar',
    category: 'Transport',
    account: 'GCash',
    amount: 450,
    cashback: 0,
    icon: 'ride',
  },
  {
    chip: '1,250 groceries',
    label: 'SM Marketplace',
    category: 'Groceries',
    account: 'BPI',
    amount: 1250,
    cashback: 25,
    icon: 'food',
  },
];

const UPCOMING_BILLS = [
  {name: 'Condo Rent', due: 'Dec 15', amount: 14500},
  {name: 'Meralco Electric', due: 'Dec 18', amount: 4165},
  {name: 'Converge Fiber', due: 'Dec 20', amount: 1699},
];

const BASE_SAFE_TO_SPEND = 24580;
const BASE_BILLS = 20364;
const BASE_SAVINGS = 148200;
const RESEND_COOLDOWN_SECONDS = 60;

const HERO_NUMBER_TIMING: EffectTiming = {
  duration: 240,
  easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
};

function parseQuickInput(raw: string): Omit<SampleTx, 'id'> | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  const numMatch = cleaned.match(/(\d[\d,]*(?:\.\d{1,2})?)/);
  if (!numMatch) return null;
  const amount = Number(numMatch[1].replace(/,/g, ''));
  if (!Number.isFinite(amount) || amount <= 0) return null;

  const rest = cleaned.replace(numMatch[0], '').trim();
  const lower = rest.toLowerCase();

  let account = 'GoTyme';
  if (lower.includes('gcash')) account = 'GCash';
  else if (lower.includes('bpi')) account = 'BPI';
  else if (lower.includes('maya')) account = 'Maya';
  else if (lower.includes('cash')) account = 'Cash';

  const merchantRaw = rest.replace(/\b(gotyme|gcash|bpi|maya|cash)\b/gi, '').trim();

  let icon: 'coffee' | 'ride' | 'food' = 'food';
  let category = 'Everyday';
  if (/coffee|latte|matcha|cafe|pickup|sbux|starbucks/i.test(lower)) {
    icon = 'coffee';
    category = 'Coffee';
  } else if (/grab|taxi|uber|ride|angkas|gas|mrt|jeep/i.test(lower)) {
    icon = 'ride';
    category = 'Transport';
  } else if (/grocer|market|sm|food|lunch|dinner|ramen|jollibee/i.test(lower)) {
    icon = 'food';
    category = 'Food';
  }

  const label = merchantRaw
    ? merchantRaw.replace(/\b\w/g, (c) => c.toUpperCase())
    : category;

  const cashback = account === 'GoTyme' ? Math.round(amount * 0.03 * 100) / 100 : 0;
  return {label, category, account, amount, cashback, icon};
}

const TxGlyph: React.FC<{kind: 'coffee' | 'ride' | 'food'}> = ({kind}) => {
  if (kind === 'coffee') {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FDF0D5] dark:bg-[#332712] text-[#8F5306] dark:text-[#F0B95B]">
        <Coffee className="h-4 w-4" weight="duotone" />
      </span>
    );
  }
  if (kind === 'ride') {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E4EFFD] dark:bg-[#13263E] text-[#1D569D] dark:text-[#6EB2FF]">
        <Car className="h-4 w-4" weight="duotone" />
      </span>
    );
  }
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E0F5EC] dark:bg-[#122E24] text-[#0F7B63] dark:text-[#2EC9A6]">
      <ShoppingBag className="h-4 w-4" weight="duotone" />
    </span>
  );
};

/* Interruptible CSS grid-row accordion helper for the 4 stacked money layers */
const StackLayerBody: React.FC<{
  open: boolean;
  prefersReduced: boolean;
  className?: string;
  children: React.ReactNode;
}> = ({open, prefersReduced, className = '', children}) => (
  <div
    aria-hidden={!open}
    style={{
      display: 'grid',
      gridTemplateRows: open ? '1fr' : '0fr',
      opacity: open ? 1 : 0,
      transition: prefersReduced
        ? 'opacity 140ms ease'
        : open
          ? 'grid-template-rows 240ms var(--ease-out), opacity 200ms var(--ease-out)'
          : 'grid-template-rows 190ms var(--ease-out), opacity 140ms var(--ease-out)',
    }}
  >
    <div
      inert={!open}
      className="overflow-hidden"
      style={{
        filter: open || prefersReduced ? 'blur(0px)' : 'blur(2px)',
        transition: prefersReduced ? 'none' : 'filter 180ms var(--ease-out)',
        pointerEvents: open ? 'auto' : 'none',
      }}
    >
      <div className={className}>{children}</div>
    </div>
  </div>
);

/* ============================================================================
 * PAGE 1: HERO PAGE
 * ============================================================================ */

const HeroPage: React.FC<{
  isDark: boolean;
  authError: string;
  onToggleTheme: () => void;
  onGoSignIn: () => void;
  onOpenLegal: (tab: LegalDocTab) => void;
  onOpenContact: () => void;
}> = ({isDark, authError, onToggleTheme, onGoSignIn, onOpenLegal, onOpenContact}) => {
  const prefersReduced = useReducedMotion();

  const [openLayer, setOpenLayer] = useState<LayerId>('spend');
  const [masked, setMasked] = useState(false);
  const [input, setInput] = useState('');
  const [loggedTxs, setLoggedTxs] = useState<SampleTx[]>([]);
  const [sharedWalletOn, setSharedWalletOn] = useState(false);
  const [modules, setModules] = useState({stocks: true, forex: false, cards: false});
  const [puppyExcite, setPuppyExcite] = useState(0);

  const spentTotal = useMemo(
    () => loggedTxs.reduce((sum, tx) => sum + tx.amount, 0),
    [loggedTxs]
  );
  const safeToSpend = Math.max(0, BASE_SAFE_TO_SPEND - spentTotal);
  const sharedTotal = 28400 + (sharedWalletOn ? 48500 : 0);
  const savingsTotal =
    BASE_SAVINGS +
    (modules.stocks ? 64500 : 0) +
    (modules.forex ? 42800 : 0) -
    (modules.cards ? 12400 : 0);

  const handleLog = useCallback((item: Omit<SampleTx, 'id'>) => {
    const id = `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    triggerHaptic('selection');
    setLoggedTxs((prev) => [{...item, id}, ...prev].slice(0, 3));
    setInput('');
    setPuppyExcite((n) => n + 1);
  }, []);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseQuickInput(input);
    if (!parsed) {
      toast('Type an amount and item, like "220 ramen gotyme"');
      return;
    }
    handleLog(parsed);
  };

  const handleUndoLatest = () => {
    triggerHaptic('selection');
    setLoggedTxs((prev) => prev.slice(1));
  };

  return (
    <div className="min-h-[100svh] flex flex-col bg-[#FAF9FE] dark:bg-[#0B0B0D] text-[#161329] dark:text-[#F4F4F6] selection:bg-[#D8D0FF] selection:text-[#161329] dark:selection:bg-[#4A39B8] dark:selection:text-white">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[80] rounded-xl bg-[#D5CFFF] px-4 py-2.5 text-sm font-semibold text-[#2B2166]"
      >
        Skip to main content
      </a>

      {/* Soft top-edge lilac wash bleeding cleanly to y = 0 */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-[420px] dark:opacity-75"
        style={{
          background: isDark
            ? 'radial-gradient(64% 58% at 50% 0%, rgba(155, 135, 245, 0.16) 0%, rgba(11, 11, 13, 0) 100%)'
            : 'radial-gradient(64% 58% at 50% 0%, rgba(216, 208, 255, 0.42) 0%, rgba(250, 249, 254, 0) 100%)',
        }}
      />

      {/* Borderless Single-Line Header */}
      <header className="relative z-20 w-full pt-safe">
        <div className="mx-auto max-w-[1080px] px-5 sm:px-8 h-20 flex items-center justify-between gap-4">
          <a
            href="#main-content"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({top: 0, behavior: 'smooth'});
            }}
            className="inline-flex items-center gap-2.5 rounded-xl focus-visible:outline-none"
          >
            <StakdMark className="h-8 w-8 shrink-0" />
            <span className="font-display text-[20px] font-semibold tracking-[-0.035em] text-[#161329] dark:text-[#F4F4F6]">
              stakd
            </span>
          </a>

          <nav aria-label="Primary navigation" className="flex items-center gap-2.5 sm:gap-5">
            <button
              type="button"
              onClick={onOpenContact}
              className="hidden sm:inline-flex min-h-[38px] items-center px-2 text-[14px] font-medium text-[#5A5575] dark:text-[#9A9AA3] hover:text-[#161329] dark:hover:text-[#F4F4F6] transition-colors duration-150"
            >
              Contact
            </button>
            <Tooltip label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  onToggleTheme();
                }}
                aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#161329]/[0.1] dark:border-[var(--border-subtle)] bg-white/80 dark:bg-[var(--surface-card)] text-[#5A5575] dark:text-[#B8B6C8] hover:text-[#161329] dark:hover:text-[#F4F4F6] transition-[background-color,color,border-color,transform] duration-150"
              >
                <span className="icon-morph-stack">
                  <span data-hidden={isDark ? undefined : 'true'}>
                    <Sun className="h-4 w-4" weight="duotone" />
                  </span>
                  <span data-hidden={isDark ? 'true' : undefined}>
                    <Moon className="h-4 w-4" weight="duotone" />
                  </span>
                </span>
              </button>
            </Tooltip>
            <button
              type="button"
              data-landing-signin-btn
              onClick={onGoSignIn}
              className="inline-flex min-h-[40px] items-center rounded-full border border-[#161329]/[0.12] dark:border-white/[0.12] bg-white dark:bg-[#141417] px-5 text-[14px] font-semibold text-[#161329] dark:text-[#F4F4F6] hover:border-[#4A39B8]/40 dark:hover:border-[#C4B5FD]/35 hover:text-[#4A39B8] dark:hover:text-[#D5CFFF] transition-[border-color,color,transform] duration-150 whitespace-nowrap"
            >
              Sign in
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main id="main-content" tabIndex={-1} className="relative z-10 flex-1 flex flex-col justify-center focus:outline-none">
        <section className="mx-auto w-full max-w-[1080px] px-5 sm:px-8 pt-3 sm:pt-6 pb-16">
          {/* Monumental Centered Headline with Inline Live Balance Tile */}
          <div className="mx-auto max-w-[920px] text-center">
            <h1
              className="hero-stagger hero-stagger-1 font-display font-medium tracking-[-0.036em] leading-[1.04] text-[#161329] dark:text-[#F4F4F6]"
              style={{fontSize: 'clamp(2.2rem, 5.4vw, 4.65rem)'}}
            >
              <span className="inline-flex flex-wrap items-center justify-center gap-x-[0.22em] gap-y-2">
                <span>Know you have</span>
                <Tooltip label={masked ? 'Show live balance' : 'Hide balance'}>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('selection');
                      setMasked((m) => !m);
                    }}
                    aria-label={masked ? 'Show balance' : 'Hide balance'}
                    className="inline-flex items-center gap-2 rounded-[0.32em] bg-[#D5CFFF] dark:bg-[#1E1A33] dark:border dark:border-[#C4B5FD]/22 px-[0.32em] py-[0.05em] text-[0.78em] leading-[1.12] font-semibold tracking-[-0.03em] text-[#2B2166] dark:text-[#DDD5FF] align-middle hover:bg-[#C7BFFF] dark:hover:bg-[#272242] transition-[background-color,transform] duration-150"
                  >
                    <span className="inline-grid items-center justify-items-center">
                      <span
                        aria-hidden={!masked}
                        style={{
                          gridArea: '1 / 1',
                          opacity: masked ? 1 : 0,
                          filter: masked || prefersReduced ? 'blur(0px)' : 'blur(2px)',
                          transition: prefersReduced
                            ? 'opacity 140ms ease'
                            : 'opacity 150ms var(--ease-out), filter 150ms var(--ease-out)',
                          pointerEvents: 'none',
                        }}
                        className="tabular-nums"
                      >
                        •••••
                      </span>
                      <span
                        aria-hidden={masked}
                        style={{
                          gridArea: '1 / 1',
                          opacity: masked ? 0 : 1,
                          filter: !masked || prefersReduced ? 'blur(0px)' : 'blur(2px)',
                          transition: prefersReduced
                            ? 'opacity 140ms ease'
                            : 'opacity 150ms var(--ease-out), filter 150ms var(--ease-out)',
                        }}
                      >
                        <NumberFlow
                          value={safeToSpend}
                          locales="en-US"
                          format={{
                            style: 'currency',
                            currency: 'PHP',
                            currencyDisplay: 'narrowSymbol',
                            maximumFractionDigits: 0,
                          }}
                          transformTiming={HERO_NUMBER_TIMING}
                          spinTiming={HERO_NUMBER_TIMING}
                          respectMotionPreference
                          className="tabular-nums money-flow-currency"
                        />
                      </span>
                    </span>
                    <span className="icon-morph-stack shrink-0">
                      <span data-hidden={masked ? undefined : 'true'}>
                        <EyeOff className="h-[0.44em] w-[0.44em] text-[#4A39B8] dark:text-[#C4B5FD]" />
                      </span>
                      <span data-hidden={masked ? 'true' : undefined}>
                        <Eye className="h-[0.44em] w-[0.44em] text-[#4A39B8]/75 dark:text-[#C4B5FD]/80" />
                      </span>
                    </span>
                  </button>
                </Tooltip>
              </span>
              <span className="block mt-1">safe to spend today.</span>
            </h1>

            <p className="hero-stagger hero-stagger-2 mx-auto mt-5 max-w-[38ch] text-[16px] sm:text-[18px] leading-[1.52] text-[#5A5575] dark:text-[#9A9AA3] text-pretty">
              Accounts, bills, and shared budgets in one place. No bank login required.
            </p>

            {authError && (
              <p
                role="alert"
                className="mx-auto mt-4 max-w-md flex items-center justify-center gap-2 rounded-2xl border border-[#DC4C4C]/30 dark:border-[#FB7185]/30 bg-[#FEF2F2] dark:bg-[#351822] px-4 py-2.5 text-xs font-medium text-[#A62938] dark:text-[#FDA4AF]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{authError}</span>
              </p>
            )}

            {/* Single Primary CTA */}
            <div className="hero-stagger hero-stagger-3 mt-7 flex justify-center">
              <button
                type="button"
                data-hero-start-free-btn
                onClick={onGoSignIn}
                className="btn-primary min-h-[50px] min-w-[196px] inline-flex items-center justify-center rounded-full px-8 text-[15px] font-semibold shadow-[0_12px_28px_-14px_rgba(83,67,192,0.45)] dark:shadow-none transition-[background-color,transform] duration-150"
              >
                Start free
              </button>
            </div>
          </div>

          {/* Living Money Stack with jumping Stakd puppy */}
          <div
            aria-label="Interactive Stakd money layers"
            className="hero-stagger hero-stagger-4 mx-auto mt-4 sm:mt-5 max-w-[820px]"
          >
            <div className="relative z-50 -mb-1 px-4">
              <StakdJumpingPuppy exciteSignal={puppyExcite} bounds={[10, 88]} />
            </div>

            {/* LAYER 1: Safe to spend */}
            <div
              className={`relative z-40 rounded-[22px] bg-[#D5CFFF] dark:bg-[#141417] dark:bg-[radial-gradient(circle_at_0%_0%,rgba(155,135,245,0.18)_0%,rgba(155,135,245,0.05)_40%,transparent_72%)] dark:border dark:border-[#C4B5FD]/22 text-[#1E1D26] dark:text-[#F4F4F6] shadow-[0_18px_40px_-24px_rgba(83,67,192,0.3)] dark:shadow-none transition-[transform] duration-200 ease-[var(--ease-out)] ${
                openLayer !== 'spend' ? 'hero-stack-hover' : ''
              }`}
            >
              <button
                type="button"
                aria-expanded={openLayer === 'spend'}
                onClick={() => setOpenLayer('spend')}
                className="no-press w-full px-5 sm:px-8 py-5 flex items-center justify-between gap-4 text-left"
              >
                <div className="min-w-0">
                  <span className="block font-display text-[17px] sm:text-[18px] font-semibold tracking-[-0.02em] text-[#161329] dark:text-[#F4F4F6]">
                    Safe to spend
                  </span>
                  <span className="block text-[14px] text-[#4A3F82] dark:text-[#B8B0DF]">
                    Until Dec 15
                  </span>
                </div>
                <span className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.025em] tabular-nums text-[#161329] dark:text-[#F4F4F6] shrink-0">
                  <AnimatedCurrency value={safeToSpend} currency="PHP" masked={masked} />
                </span>
              </button>

              <StackLayerBody
                open={openLayer === 'spend'}
                prefersReduced={Boolean(prefersReduced)}
                className="px-5 sm:px-8 pb-6 pt-1 space-y-4"
              >
                <form onSubmit={handleFormSubmit} className="space-y-3">
                  <div className="flex items-center gap-2 rounded-2xl bg-white/95 dark:bg-[#0B0B0D]/90 dark:border dark:border-white/[0.1] px-3.5 py-2 shadow-[0_4px_14px_-6px_rgba(42,31,110,0.18)] dark:shadow-none">
                    <Zap className="h-4 w-4 shrink-0 text-[#4A39B8] dark:text-[#C4B5FD]" weight="duotone" />
                    <input
                      type="text"
                      enterKeyHint="done"
                      autoCapitalize="none"
                      autoCorrect="off"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      placeholder="220 coffee gotyme"
                      aria-label="Log a sample expense"
                      className="focus-ring-none min-w-0 flex-1 bg-transparent py-1 text-base sm:text-[15px] text-[#161329] dark:text-[#F4F4F6] placeholder:text-[#787296] dark:placeholder:text-[#7B7B86] caret-[#4A39B8] dark:caret-[#C4B5FD] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="btn-primary shrink-0 rounded-xl px-4 py-1.5 text-[14px] font-semibold transition-[background-color,transform] duration-150"
                    >
                      Log
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {PRESETS.map((preset) => (
                        <button
                          key={preset.chip}
                          type="button"
                          onClick={() =>
                            handleLog({
                              label: preset.label,
                              category: preset.category,
                              account: preset.account,
                              amount: preset.amount,
                              cashback: preset.cashback,
                              icon: preset.icon,
                            })
                          }
                          className="rounded-full bg-white/85 dark:bg-[#1B1B20] dark:border dark:border-white/[0.08] px-3.5 py-1 text-[13.5px] font-medium text-[#161329] dark:text-[#E6E4F0] hover:bg-white dark:hover:bg-[#24242B] transition-[background-color,transform] duration-150"
                        >
                          + {preset.chip}
                        </button>
                      ))}
                    </div>

                    {loggedTxs.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setLoggedTxs([])}
                        className="inline-flex items-center gap-1 text-[13.5px] font-semibold text-[#3C2F8F] dark:text-[#C4B5FD] hover:text-[#161329] dark:hover:text-white transition-colors duration-150"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Reset</span>
                      </button>
                    )}
                  </div>
                </form>

                <AnimatePresence initial={false}>
                  {loggedTxs.length > 0 && (
                    <motion.div
                      initial={prefersReduced ? {opacity: 0} : {opacity: 0, transform: 'translateY(-6px)'}}
                      animate={{opacity: 1, transform: 'translateY(0px)'}}
                      exit={prefersReduced ? {opacity: 0} : {opacity: 0}}
                      transition={{duration: 0.2, ease: MOTION_EASINGS.easeOut}}
                      className="divide-y divide-[#2A1F6E]/[0.1] dark:divide-white/[0.08] border-t border-[#2A1F6E]/[0.12] dark:border-white/[0.08] pt-2"
                    >
                      <AnimatePresence initial={false}>
                        {loggedTxs.map((tx, idx) => (
                          <motion.div
                            key={tx.id}
                            initial={
                              prefersReduced
                                ? {opacity: 0}
                                : {opacity: 0, transform: 'translateY(-8px) scale(0.97)'}
                            }
                            animate={{
                              opacity: 1,
                              transform: 'translateY(0px) scale(1)',
                              transition: {
                                duration: prefersReduced ? 0.14 : 0.2,
                                ease: MOTION_EASINGS.easeOut,
                              },
                            }}
                            exit={
                              prefersReduced
                                ? {opacity: 0, transition: {duration: 0.12}}
                                : {
                                    opacity: 0,
                                    transform: 'translateY(-4px) scale(0.97)',
                                    transition: {duration: 0.14, ease: MOTION_EASINGS.easeOut},
                                  }
                            }
                            className="flex items-center justify-between gap-3 py-2.5"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <TxGlyph kind={tx.icon} />
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="text-[14px] font-semibold text-[#161329] dark:text-[#F4F4F6] truncate">
                                    {tx.label}
                                  </span>
                                  {tx.cashback > 0 && (
                                    <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#0F7B63] dark:text-[#2EC9A6] shrink-0">
                                      <Gift className="h-3.5 w-3.5" weight="fill" />
                                      +₱{tx.cashback.toFixed(2)} back
                                    </span>
                                  )}
                                </div>
                                <span className="block text-[13.5px] text-[#4A3F82] dark:text-[#A39EC0]">
                                  {tx.category}, {tx.account}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-3 shrink-0">
                              <span className="text-[14px] font-semibold tabular-nums text-[#161329] dark:text-[#F4F4F6]">
                                {masked
                                  ? '••••'
                                  : `−₱${tx.amount.toLocaleString('en-US', {
                                      minimumFractionDigits: 2,
                                    })}`}
                              </span>
                              {idx === 0 && (
                                <button
                                  type="button"
                                  onClick={handleUndoLatest}
                                  className="rounded-full bg-white/95 dark:bg-[#232036] border border-[#2B2166]/[0.12] dark:border-white/[0.1] px-3 py-1 text-[12.5px] font-semibold text-[#2B2166] dark:text-[#D5CFFF] hover:bg-white dark:hover:bg-[#2D2944] transition-colors duration-150"
                                >
                                  Undo
                                </button>
                              )}
                            </div>
                          </motion.div>
                        ))}
                      </AnimatePresence>
                    </motion.div>
                  )}
                </AnimatePresence>
              </StackLayerBody>
            </div>

            {/* LAYER 2: Bills */}
            <div
              className={`relative z-30 -mt-3 pt-3 rounded-b-[22px] bg-white dark:bg-[#141417] dark:border dark:border-white/[0.07] text-[#161329] dark:text-[#F4F4F6] shadow-[0_14px_34px_-22px_rgba(22,19,41,0.18)] dark:shadow-none transition-[transform] duration-200 ease-[var(--ease-out)] ${
                openLayer !== 'bills' ? 'hero-stack-hover' : ''
              }`}
            >
              <button
                type="button"
                aria-expanded={openLayer === 'bills'}
                onClick={() => setOpenLayer('bills')}
                className="no-press w-full px-5 sm:px-8 py-5 flex items-center justify-between gap-4 text-left"
              >
                <div>
                  <span className="block font-display text-[17px] sm:text-[18px] font-semibold tracking-[-0.02em]">
                    Bills
                  </span>
                  <span className="block text-[14px] text-[#5A5575] dark:text-[#9A9AA3]">
                    3 due soon
                  </span>
                </div>
                <span className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] tabular-nums shrink-0">
                  <AnimatedCurrency value={BASE_BILLS} currency="PHP" masked={masked} />
                </span>
              </button>

              <StackLayerBody
                open={openLayer === 'bills'}
                prefersReduced={Boolean(prefersReduced)}
                className="px-5 sm:px-8 pb-6"
              >
                <div className="divide-y divide-[#161329]/[0.07] dark:divide-white/[0.07] border-t border-[#161329]/[0.07] dark:border-white/[0.07]">
                  {UPCOMING_BILLS.map((bill) => (
                    <div
                      key={bill.name}
                      className="flex items-center justify-between py-3 text-[14px]"
                    >
                      <div>
                        <span className="font-semibold text-[#161329] dark:text-[#F4F4F6]">{bill.name}</span>
                        <span className="ml-2 text-[#5A5575] dark:text-[#9A9AA3]">Due {bill.due}</span>
                      </div>
                      <span className="font-semibold tabular-nums text-[#161329] dark:text-[#F4F4F6]">
                        {masked ? '••••' : `₱${bill.amount.toLocaleString('en-US')}`}
                      </span>
                    </div>
                  ))}
                </div>
              </StackLayerBody>
            </div>

            {/* LAYER 3: Shared space */}
            <div
              className={`relative z-20 -mt-3 pt-3 rounded-b-[22px] bg-[#F1EEFC] dark:bg-[#181722] dark:border dark:border-[#C4B5FD]/14 text-[#161329] dark:text-[#F4F4F6] shadow-[0_14px_34px_-22px_rgba(42,31,110,0.2)] dark:shadow-none transition-[transform] duration-200 ease-[var(--ease-out)] ${
                openLayer !== 'shared' ? 'hero-stack-hover' : ''
              }`}
            >
              <button
                type="button"
                aria-expanded={openLayer === 'shared'}
                onClick={() => setOpenLayer('shared')}
                className="no-press w-full px-5 sm:px-8 py-5 flex items-center justify-between gap-4 text-left"
              >
                <div>
                  <span className="block font-display text-[17px] sm:text-[18px] font-semibold tracking-[-0.02em]">
                    Shared space
                  </span>
                  <span className="block text-[14px] text-[#564D87] dark:text-[#ABA3CF]">
                    Alex &amp; Sam
                  </span>
                </div>
                <span className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] tabular-nums shrink-0">
                  <AnimatedCurrency value={sharedTotal} currency="PHP" masked={masked} />
                </span>
              </button>

              <StackLayerBody
                open={openLayer === 'shared'}
                prefersReduced={Boolean(prefersReduced)}
                className="px-5 sm:px-8 pb-6"
              >
                <div className="divide-y divide-[#2A1F6E]/[0.09] dark:divide-white/[0.08] border-t border-[#2A1F6E]/[0.09] dark:border-white/[0.08]">
                  <div className="flex items-center justify-between py-3.5 text-[14px]">
                    <span className="font-semibold text-[#161329] dark:text-[#F4F4F6]">Shared BPI Bills</span>
                    <span className="font-semibold tabular-nums">
                      {masked ? '••••' : '₱28,400.00'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3 py-3.5 text-[14px]">
                    <span className="font-semibold text-[#161329] dark:text-[#F4F4F6]">GoTyme Personal</span>
                    <button
                      type="button"
                      onClick={() => setSharedWalletOn((v) => !v)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13.5px] font-semibold transition-colors duration-150 ${
                        sharedWalletOn
                          ? 'bg-[#0F8A70] text-white dark:bg-[#2EC9A6] dark:text-[#092821]'
                          : 'bg-white text-[#4A39B8] dark:bg-[#232036] dark:text-[#D5CFFF]'
                      }`}
                    >
                      {sharedWalletOn ? (
                        <>
                          <Users className="h-3.5 w-3.5" />
                          <span>Shared</span>
                        </>
                      ) : (
                        <>
                          <Lock className="h-3.5 w-3.5" />
                          <span>Private</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </StackLayerBody>
            </div>

            {/* LAYER 4: Savings & tools */}
            <div
              className={`relative z-10 -mt-3 pt-3 rounded-b-[22px] bg-[#E6E1FF] dark:bg-[#1D1C26] border border-[#2B2166]/[0.07] dark:border-white/[0.09] text-[#1E1D26] dark:text-[#F4F4F6] shadow-[0_20px_42px_-24px_rgba(83,67,192,0.28)] dark:shadow-none transition-[transform] duration-200 ease-[var(--ease-out)] ${
                openLayer !== 'savings' ? 'hero-stack-hover' : ''
              }`}
            >
              <button
                type="button"
                aria-expanded={openLayer === 'savings'}
                onClick={() => setOpenLayer('savings')}
                className="no-press w-full px-5 sm:px-8 py-5 flex items-center justify-between gap-4 text-left"
              >
                <div>
                  <span className="block font-display text-[17px] sm:text-[18px] font-semibold tracking-[-0.02em] text-[#1E1D26] dark:text-[#F4F4F6]">
                    Savings &amp; tools
                  </span>
                </div>
                <span className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] tabular-nums text-[#1E1D26] dark:text-[#F4F4F6] shrink-0">
                  <AnimatedCurrency value={savingsTotal} currency="PHP" masked={masked} />
                </span>
              </button>

              <StackLayerBody
                open={openLayer === 'savings'}
                prefersReduced={Boolean(prefersReduced)}
                className="px-5 sm:px-8 pb-6"
              >
                <div className="border-t border-[#2B2166]/[0.09] dark:border-white/[0.12] pt-4 flex flex-wrap gap-2.5">
                  {(
                    [
                      {key: 'stocks', label: 'Stocks (+₱64.5k)', icon: TrendingUp},
                      {key: 'forex', label: 'USD Forex (+₱42.8k)', icon: Globe2},
                      {key: 'cards', label: 'Credit Cards (−₱12.4k)', icon: Landmark},
                    ] as const
                  ).map((mod) => {
                    const Icon = mod.icon;
                    const on = modules[mod.key];
                    return (
                      <button
                        key={mod.key}
                        type="button"
                        onClick={() =>
                          setModules((prev) => ({...prev, [mod.key]: !prev[mod.key]}))
                        }
                        className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-[13.5px] font-medium transition-[background-color,color,transform] duration-150 ${
                          on
                            ? 'bg-white dark:bg-[#D5CFFF] text-[#2B2166] dark:text-[#181626] shadow-[0_2px_8px_-4px_rgba(43,33,102,0.18)] dark:shadow-none'
                            : 'bg-white/55 dark:bg-white/[0.08] text-[#4A4466] dark:text-[#D2CCE8] hover:bg-white/80 dark:hover:bg-white/[0.14]'
                        }`}
                      >
                        <Icon className="h-4 w-4" weight={on ? 'duotone' : 'regular'} />
                        <span>{mod.label}</span>
                        {on && <Check className="h-3.5 w-3.5 text-[#5343C0] dark:text-[#181626]" weight="bold" />}
                      </button>
                    );
                  })}
                </div>
              </StackLayerBody>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Minimal Footer */}
      <footer className="relative z-10 border-t border-[#161329]/[0.07] dark:border-white/[0.07] pb-safe">
        <div className="mx-auto max-w-[1080px] px-5 sm:px-8 py-6 space-y-3 text-[13.5px] text-[#5A5575] dark:text-[#9A9AA3]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <StakdMark className="h-5 w-5" />
              <span className="font-display font-semibold text-[#161329] dark:text-[#F4F4F6]">stakd</span>
            </div>
            <nav aria-label="Footer links" className="flex items-center gap-5">
              <button
                type="button"
                onClick={() => onOpenLegal('privacy')}
                className="min-h-[36px] sm:min-h-0 hover:text-[#161329] dark:hover:text-[#F4F4F6] transition-colors duration-150"
              >
                Privacy
              </button>
              <button
                type="button"
                onClick={() => onOpenLegal('terms')}
                className="min-h-[36px] sm:min-h-0 hover:text-[#161329] dark:hover:text-[#F4F4F6] transition-colors duration-150"
              >
                Terms
              </button>
              <button
                type="button"
                onClick={onOpenContact}
                className="min-h-[36px] sm:min-h-0 hover:text-[#161329] dark:hover:text-[#F4F4F6] transition-colors duration-150"
              >
                Contact
              </button>
            </nav>
          </div>
          <p className="text-[12px] text-[#6E6A85] dark:text-[#7E7E8A]">
            Personal budgeting tool only. Exchange rates by{' '}
            <a
              href="https://www.exchangerate-api.com"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-[#161329] dark:hover:text-[#F4F4F6]"
            >
              ExchangeRate-API
            </a>
            .
          </p>
        </div>
      </footer>
    </div>
  );
};

/* ============================================================================
 * PAGE 2: SIGN-IN PAGE (Tactile Stacked Passbook with real GIS + Supabase OTP)
 * ============================================================================ */

const SignInPage: React.FC<{
  isDark: boolean;
  onToggleTheme: () => void;
  onBackHero: () => void;
  onOpenLegal: (tab: LegalDocTab) => void;
}> = ({isDark, onToggleTheme, onBackHero, onOpenLegal}) => {
  const prefersReduced = useReducedMotion();
  const {
    pendingInvite,
    authError: contextAuthError,
    signInWithGoogle,
    signInWithGoogleToken,
    signInWithMagicLink,
  } = useFinance();

  const [email, setEmail] = useState('');
  const [localError, setLocalError] = useState('');
  const [sendingLink, setSendingLink] = useState(false);
  const [sentEmail, setSentEmail] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [puppyExcite, setPuppyExcite] = useState(0);
  const emailRef = useRef<HTMLInputElement | null>(null);
  const contentMeasureRef = useRef<HTMLDivElement | null>(null);
  const [sheetHeight, setSheetHeight] = useState<number | undefined>(undefined);

  useEffect(() => {
    const el = contentMeasureRef.current;
    if (!el) return;
    setSheetHeight(el.offsetHeight);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const blockSize = entries[0]?.borderBoxSize?.[0]?.blockSize;
      setSheetHeight(blockSize ? Math.round(blockSize) : el.offsetHeight);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setInterval(() => {
      setCooldown((c) => (c <= 1 ? 0 : c - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldown]);

  const combinedError = localError || contextAuthError || '';

  const sendMagicLinkTo = async (targetEmail: string) => {
    const cleaned = targetEmail.trim().toLowerCase();
    if (!cleaned) {
      setLocalError('Enter your email address.');
      emailRef.current?.focus();
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      setLocalError('Enter a valid email address.');
      emailRef.current?.focus();
      return;
    }

    setSendingLink(true);
    setLocalError('');
    try {
      const result = await signInWithMagicLink(cleaned);
      if (!result.ok) {
        setLocalError(result.error || 'Could not send a sign-in link right now. Please try again.');
        return;
      }
      triggerHaptic('success');
      setSentEmail(cleaned);
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setPuppyExcite((n) => n + 1);
      toast.success(`Sign-in link sent to ${cleaned}`);
    } finally {
      setSendingLink(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (sendingLink) return;
    const rawEmail = emailRef.current ? emailRef.current.value : email;
    void sendMagicLinkTo(rawEmail);
  };

  const handleResend = () => {
    if (!sentEmail || cooldown > 0 || sendingLink) return;
    void sendMagicLinkTo(sentEmail);
  };

  const blurInitial = prefersReduced
    ? {opacity: 0}
    : {opacity: 0, filter: 'blur(2.5px)', transform: 'scale(0.985)'};
  const blurAnimate = {opacity: 1, filter: 'blur(0px)', transform: 'scale(1)'};
  const blurExit = prefersReduced
    ? {opacity: 0}
    : {opacity: 0, filter: 'blur(2.5px)', transform: 'scale(0.985)'};
  const enterTransition = prefersReduced
    ? {duration: 0.12, ease: MOTION_EASINGS.easeOut}
    : {duration: 0.19, ease: MOTION_EASINGS.easeOut};
  const exitTransition = prefersReduced
    ? {duration: 0.1, ease: MOTION_EASINGS.easeOut}
    : {duration: 0.13, ease: MOTION_EASINGS.easeOut};

  const isSent = Boolean(sentEmail);

  return (
    <div className="min-h-[100svh] flex flex-col bg-[#EEEAFF] dark:bg-[#0B0B0D] text-[#1E1D26] dark:text-[#F4F4F6] selection:bg-[#D5CFFF] selection:text-[#2B2166] dark:selection:bg-[#4A39B8] dark:selection:text-white">
      {/* Soft top-edge atmosphere */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background: isDark
            ? 'radial-gradient(70% 55% at 50% 0%, rgba(155, 135, 245, 0.14) 0%, rgba(11, 11, 13, 0) 100%)'
            : 'radial-gradient(75% 60% at 50% 0%, rgba(255, 255, 255, 0.72) 0%, rgba(238, 234, 255, 0) 100%)',
        }}
      />

      {/* Quiet Top Bar */}
      <header className="relative z-20 w-full pt-safe">
        <div className="mx-auto max-w-[1080px] px-5 sm:px-8 h-20 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackHero}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-full px-3 -ml-3 text-[14px] font-medium transition-[background-color,color,transform] duration-150 ${
              isDark
                ? 'text-[#CFC8EE] hover:bg-white/[0.06] hover:text-white'
                : 'text-[#4A3F82] hover:bg-white/60 hover:text-[#161329]'
            }`}
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to stakd</span>
          </button>

          <div className="flex items-center gap-3">
            <Tooltip label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  onToggleTheme();
                }}
                aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
                className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition-[background-color,color,border-color,transform] duration-150 ${
                  isDark
                    ? 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[#C8C6D6] hover:text-white'
                    : 'border-[#161329]/[0.1] bg-white/80 text-[#4A3F82] hover:text-[#161329]'
                }`}
              >
                <span className="icon-morph-stack">
                  <span data-hidden={isDark ? undefined : 'true'}>
                    <Sun className="h-4 w-4" weight="duotone" />
                  </span>
                  <span data-hidden={isDark ? 'true' : undefined}>
                    <Moon className="h-4 w-4" weight="duotone" />
                  </span>
                </span>
              </button>
            </Tooltip>
            <button
              type="button"
              onClick={onBackHero}
              className="inline-flex items-center gap-2"
              aria-label="Return to stakd home"
            >
              <StakdMark className="h-7 w-7" />
              <span className="font-display text-[18px] font-semibold tracking-[-0.03em] text-[#161329] dark:text-[#F4F4F6]">
                stakd
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Centered Tactile Stacked Passbook Sheet */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-5 pt-2 pb-16 pb-safe">
        <div className="relative w-full max-w-[432px]">
          <div className="relative z-20 -mb-1 px-4">
            <StakdJumpingPuppy exciteSignal={puppyExcite} bounds={[18, 82]} />
          </div>

          {/* Physical stacked back sheets */}
          <div className="relative">
            <div
              aria-hidden="true"
              className="absolute inset-x-6 -bottom-3.5 h-10 rounded-b-[22px] bg-[#D6CEFC] dark:bg-[#1D1A2E] dark:border dark:border-[#C4B5FD]/14"
              style={{
                transform: isSent && !prefersReduced ? 'translateY(-3px)' : 'translateY(0px)',
                transition: prefersReduced ? 'none' : 'transform 240ms var(--ease-out)',
              }}
            />
            <div
              aria-hidden="true"
              className="absolute inset-x-3 -bottom-1.5 h-10 rounded-b-[24px] bg-[#F7F5FF] dark:bg-[#1A1A20] dark:border dark:border-white/[0.07] shadow-[0_14px_30px_-14px_rgba(42,31,110,0.22)] dark:shadow-none"
              style={{
                transform: isSent && !prefersReduced ? 'translateY(-2px)' : 'translateY(0px)',
                transition: prefersReduced ? 'none' : 'transform 240ms var(--ease-out)',
              }}
            />

            {/* Primary Passbook Sheet */}
            <div className="relative z-10 overflow-hidden rounded-[24px] bg-white dark:bg-[#141417] dark:border dark:border-white/[0.09] shadow-[0_26px_60px_-28px_rgba(32,24,78,0.28)] dark:shadow-[0_26px_60px_-28px_rgba(0,0,0,0.75)]">
              <div ref={contentMeasureRef} className="px-6 py-8 sm:px-9 sm:py-10">
                <AnimatePresence mode="popLayout" initial={false}>
                  {sentEmail ? (
                    <motion.div
                      key="sent"
                      data-magic-link-sent
                      initial={blurInitial}
                      animate={{...blurAnimate, transition: enterTransition}}
                      exit={{...blurExit, transition: exitTransition}}
                      className="space-y-6 text-center py-2"
                    >
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E0F5EC] dark:bg-[#143428] text-[#0F7B63] dark:text-[#4ADEA8]">
                        <CheckCircle2 className="h-6 w-6" weight="duotone" />
                      </div>
                      <div className="space-y-2">
                        <h1 className="font-display text-[26px] font-semibold tracking-[-0.03em] leading-[1.1] text-[#161329] dark:text-[#F4F4F6]">
                          Check your inbox
                        </h1>
                        <p className="text-[15px] leading-[1.55] text-[#5A5575] dark:text-[#9A9AA3]">
                          We sent a sign-in link to{' '}
                          <span className="font-semibold text-[#161329] dark:text-[#F4F4F6] break-all">
                            {sentEmail}
                          </span>
                          . Open it on this device.
                        </p>
                      </div>

                      {combinedError && (
                        <div
                          role="alert"
                          data-auth-error
                          className="flex items-start gap-2 rounded-2xl border border-[#DC4C4C]/30 dark:border-[#FB7185]/30 bg-[#FEF2F2] dark:bg-[#351822] px-3.5 py-2.5 text-left text-xs font-medium text-[#A62938] dark:text-[#FDA4AF]"
                        >
                          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                          <span>{combinedError}</span>
                        </div>
                      )}

                      <div className="space-y-2.5 pt-1">
                        <button
                          type="button"
                          data-resend-link-btn
                          disabled={cooldown > 0 || sendingLink}
                          onClick={handleResend}
                          className="btn-primary w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-full px-5 text-[14px] font-semibold tabular-nums"
                        >
                          {sendingLink ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              <span>Sending link…</span>
                            </>
                          ) : cooldown > 0 ? (
                            <>
                              <RefreshCw className="h-4 w-4" />
                              <span>Resend link in {cooldown}s</span>
                            </>
                          ) : (
                            <>
                              <RefreshCw className="h-4 w-4" />
                              <span>Resend link</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSentEmail(null);
                            setLocalError('');
                            setCooldown(0);
                          }}
                          className="w-full min-h-[40px] text-[14px] font-medium text-[#5A5575] dark:text-[#9A9AA3] hover:text-[#161329] dark:hover:text-[#F4F4F6] transition-colors duration-150"
                        >
                          Use a different email
                        </button>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="form"
                      initial={blurInitial}
                      animate={{...blurAnimate, transition: enterTransition}}
                      exit={{...blurExit, transition: exitTransition}}
                      className="space-y-6"
                    >
                      <div className="space-y-2.5">
                        <h1 className="font-display text-[28px] font-semibold tracking-[-0.03em] leading-[1.1] text-[#161329] dark:text-[#F4F4F6]">
                          Open your stack
                        </h1>
                        {pendingInvite && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAE6FF] dark:bg-[#9B87F5]/18 px-3 py-1 text-xs font-semibold text-[#5343C0] dark:text-[#D5CFFF]">
                            <Users className="h-3.5 w-3.5 shrink-0" weight="duotone" />
                            <span>Shared space invite ready after sign-in</span>
                          </span>
                        )}
                      </div>

                      {/* Primary: Production Google GIS button with OAuth & iOS PWA fallback */}
                      <GoogleSignInButton
                        isDark={isDark}
                        disabled={sendingLink}
                        onCredential={signInWithGoogleToken}
                        onFallbackOAuth={signInWithGoogle}
                        onError={setLocalError}
                      />

                      {/* Hairline Divider */}
                      <div className="relative flex items-center" aria-hidden="true">
                        <div className="flex-1 border-t border-[#161329]/[0.09] dark:border-white/[0.09]" />
                        <span className="px-3 text-[13.5px] text-[#6B6587] dark:text-[#8E8E99]">or</span>
                        <div className="flex-1 border-t border-[#161329]/[0.09] dark:border-white/[0.09]" />
                      </div>

                      {/* Secondary: Supabase Email Magic Link */}
                      <form onSubmit={handleSubmit} noValidate className="space-y-3">
                        <div>
                          <label
                            htmlFor="passbook-email"
                            className="block text-[13.5px] font-medium text-[#4A4466] dark:text-[#B4B2C2] mb-1.5"
                          >
                            Email address
                          </label>
                          <div className="relative">
                            <Mail
                              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6B6587] dark:text-[#8E8E99]"
                              aria-hidden="true"
                            />
                            <input
                              ref={emailRef}
                              id="passbook-email"
                              name="email"
                              type="email"
                              autoComplete="email"
                              autoCapitalize="none"
                              autoCorrect="off"
                              spellCheck={false}
                              enterKeyHint="send"
                              aria-invalid={Boolean(combinedError)}
                              aria-describedby={combinedError ? 'passbook-email-error' : undefined}
                              value={email}
                              disabled={sendingLink}
                              onChange={(e) => {
                                setEmail(e.target.value);
                                if (localError) setLocalError('');
                              }}
                              placeholder="you@example.com"
                              className={`w-full min-h-[48px] rounded-2xl border pl-10 pr-4 text-base sm:text-[15px] transition-[border-color,background-color] duration-150 ${
                                isDark
                                  ? 'border-white/[0.12] bg-[#0E0E11] text-[#F4F4F6] placeholder:text-[#7B7B88] caret-[#C4B5FD] focus:border-[#9B87F5] focus:bg-[#15151A]'
                                  : 'border-[#161329]/[0.12] bg-[#F8F7FC] text-[#161329] placeholder:text-[#86809E] caret-[#4A39B8] focus:border-[#4A39B8] focus:bg-white'
                              }`}
                            />
                          </div>
                          <div className="min-h-[26px] pt-1.5">
                            <p
                              id="passbook-email-error"
                              role="alert"
                              aria-live="polite"
                              data-auth-error
                              className={`text-[13.5px] leading-tight text-[#B83242] dark:text-[#F87D8A] transition-opacity duration-150 ${
                                combinedError ? 'opacity-100' : 'opacity-0'
                              }`}
                            >
                              {combinedError || '\u00A0'}
                            </p>
                          </div>
                        </div>

                        <button
                          type="submit"
                          data-magic-link-submit
                          disabled={sendingLink}
                          className="btn-primary w-full min-h-[50px] inline-flex items-center justify-center gap-2 rounded-full px-5 text-[15px] font-semibold"
                        >
                          {sendingLink ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              <span>Sending sign-in link…</span>
                            </>
                          ) : (
                            <span>Send sign-in link</span>
                          )}
                        </button>
                      </form>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>

          <p className="mt-9 text-center text-[13.5px] text-[#524885] dark:text-[#9A9AA3]">
            By signing in, you agree to our{' '}
            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className={`font-semibold underline underline-offset-4 transition-colors duration-150 ${
                isDark
                  ? 'text-[#DDD6FE] hover:text-white'
                  : 'text-[#2A1F6E] hover:text-[#161329]'
              }`}
            >
              Terms
            </button>{' '}
            and{' '}
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className={`font-semibold underline underline-offset-4 transition-colors duration-150 ${
                isDark
                  ? 'text-[#DDD6FE] hover:text-white'
                  : 'text-[#2A1F6E] hover:text-[#161329]'
              }`}
            >
              Privacy Policy
            </button>
            .
          </p>
        </div>
      </main>
    </div>
  );
};

/* ============================================================================
 * ROOT SIGN-IN VIEW (Connected Hero Page <-> Dedicated Sign-In Page)
 * ============================================================================ */

export const SignInView: React.FC = () => {
  const prefersReduced = useReducedMotion();
  const {theme, toggleTheme, pendingInvite, authError: contextAuthError} = useFinance();

  const isDark =
    theme === 'dark' ||
    (typeof document !== 'undefined' && document.documentElement.classList.contains('dark'));

  const [page, setPage] = useState<PageRoute>(() => {
    if (typeof window === 'undefined') return 'hero';
    const params = new URLSearchParams(window.location.search);
    if (params.get('view') === 'signin' || params.has('invite')) return 'signin';
    return 'hero';
  });
  const [instantNav, setInstantNav] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalDocTab>('privacy');
  const [contactOpen, setContactOpen] = useState(false);

  // If a shared space invite resolves after mount, surface Sign-In directly
  useEffect(() => {
    if (pendingInvite) {
      setPage('signin');
    }
  }, [pendingInvite]);

  const navigate = useCallback((next: PageRoute) => {
    triggerHaptic('selection');
    setInstantNav(false);
    setPage(next);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (next === 'signin') url.searchParams.set('view', 'signin');
      else url.searchParams.delete('view');
      window.history.pushState({view: next}, '', url.toString());
      window.scrollTo({top: 0, behavior: 'instant' as ScrollBehavior});
    }
  }, []);

  useEffect(() => {
    const onPop = () => {
      const params = new URLSearchParams(window.location.search);
      setInstantNav(true);
      setPage(params.get('view') === 'signin' ? 'signin' : 'hero');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const openLegal = useCallback((tab: LegalDocTab) => {
    setLegalTab(tab);
    setLegalOpen(true);
  }, []);

  const pageEnterTransition = instantNav
    ? {duration: 0}
    : prefersReduced
      ? {duration: 0.12, ease: MOTION_EASINGS.easeOut}
      : {duration: 0.18, ease: MOTION_EASINGS.easeOut};

  const pageExitTransition = instantNav
    ? {duration: 0}
    : {duration: 0.11, ease: MOTION_EASINGS.easeOut};

  return (
    <div className="relative">
      <style>{`
        @media (hover: hover) and (pointer: fine) {
          .hero-stack-hover:hover {
            transform: translateY(-2px);
          }
        }
        @keyframes hero-enter-rise {
          from {
            opacity: 0;
            transform: translate3d(0, 8px, 0);
          }
          to {
            opacity: 1;
            transform: translate3d(0, 0, 0);
          }
        }
        .hero-stagger {
          animation: hero-enter-rise 260ms var(--ease-out) both;
        }
        .hero-stagger-1 { animation-delay: 0ms; }
        .hero-stagger-2 { animation-delay: 45ms; }
        .hero-stagger-3 { animation-delay: 85ms; }
        .hero-stagger-4 { animation-delay: 135ms; }
        @media (prefers-reduced-motion: reduce) {
          .hero-stack-hover:hover {
            transform: none;
          }
          @keyframes hero-enter-fade {
            from { opacity: 0; }
            to { opacity: 1; }
          }
          .hero-stagger {
            animation: hero-enter-fade 160ms var(--ease-out) both;
            animation-delay: 0ms;
          }
        }
      `}</style>

      <AnimatePresence mode="popLayout" initial={false}>
        {page === 'hero' ? (
          <motion.div
            key="hero-page"
            initial={
              instantNav
                ? false
                : prefersReduced
                  ? {opacity: 0}
                  : {opacity: 0, transform: 'scale(0.992)'}
            }
            animate={{opacity: 1, transform: 'scale(1)', transition: pageEnterTransition}}
            exit={
              instantNav
                ? {opacity: 1, transition: {duration: 0}}
                : prefersReduced
                  ? {opacity: 0, transition: pageExitTransition}
                  : {opacity: 0, transform: 'scale(0.992)', transition: pageExitTransition}
            }
          >
            <HeroPage
              isDark={isDark}
              authError={contextAuthError || ''}
              onToggleTheme={toggleTheme}
              onGoSignIn={() => navigate('signin')}
              onOpenLegal={openLegal}
              onOpenContact={() => setContactOpen(true)}
            />
          </motion.div>
        ) : (
          <motion.div
            key="signin-page"
            initial={
              instantNav
                ? false
                : prefersReduced
                  ? {opacity: 0}
                  : {opacity: 0, transform: 'scale(0.992)'}
            }
            animate={{opacity: 1, transform: 'scale(1)', transition: pageEnterTransition}}
            exit={
              instantNav
                ? {opacity: 1, transition: {duration: 0}}
                : prefersReduced
                  ? {opacity: 0, transition: pageExitTransition}
                  : {opacity: 0, transform: 'scale(0.992)', transition: pageExitTransition}
            }
          >
            <SignInPage
              isDark={isDark}
              onToggleTheme={toggleTheme}
              onBackHero={() => navigate('hero')}
              onOpenLegal={openLegal}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <LegalCenterModal
        open={legalOpen}
        activeTab={legalTab}
        onChangeTab={setLegalTab}
        onClose={() => setLegalOpen(false)}
        onOpenContact={() => {
          setLegalOpen(false);
          setContactOpen(true);
        }}
      />

      <ContactModal open={contactOpen} onClose={() => setContactOpen(false)} />
    </div>
  );
};
