import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import NumberFlow from '@number-flow/react';
import {AnimatePresence, motion, useReducedMotion} from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  Bitcoin,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  ChevronDown,
  Coffee,
  Coins,
  CreditCard,
  Eye,
  EyeOff,
  Gift,
  Globe2,
  Landmark,
  Loader2,
  Lock,
  Mail,
  Mic,
  PiggyBank,
  Play,
  Receipt,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Target,
  TrendingUp,
  Users,
  Wallet,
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
type StageTab = 'spend' | 'bills' | 'shared';
type StoryBeat = 0 | 1 | 2;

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
    label: 'Morning Coffee',
    category: 'Coffee',
    account: 'Digital Bank',
    amount: 180,
    cashback: 5.4,
    icon: 'coffee',
  },
  {
    chip: '450 ride',
    label: 'City Ride',
    category: 'Transport',
    account: 'E-Wallet',
    amount: 450,
    cashback: 0,
    icon: 'ride',
  },
  {
    chip: '1,250 groceries',
    label: 'Weekly Groceries',
    category: 'Groceries',
    account: 'Local Bank',
    amount: 1250,
    cashback: 25,
    icon: 'food',
  },
];

const UPCOMING_BILLS = [
  {id: 'rent', name: 'Condo Rent', due: 'Dec 15', amount: 14500},
  {id: 'power', name: 'Electric Utility', due: 'Dec 18', amount: 4165},
  {id: 'fiber', name: 'Home Fiber', due: 'Dec 20', amount: 1699},
] as const;

const STORY_BEATS = [
  {
    id: 0 as StoryBeat,
    title: 'Ready Cash, Net Worth, and Safe to Spend',
    body: 'Switch between your liquid wallets and total net worth anytime, with upcoming bills set aside automatically before you spend.',
    puppyLine: 'Full picture!',
    metricLabel: 'Ready cash across 4 wallets',
    metricValue: 44944,
  },
  {
    id: 1 as StoryBeat,
    title: 'Log anything in three seconds',
    body: 'Type in plain words, speak with voice entry, or tap a 1-tap routine. Optional cashback and receipt photos attach right inside the same entry.',
    puppyLine: 'Logged in 3s!',
    metricLabel: 'Today logged',
    metricValue: 180,
  },
  {
    id: 2 as StoryBeat,
    title: 'Shared spaces, budgets, goals, and IOUs',
    body: 'Pool rent and groceries with a partner, track category budgets and savings goals, and keep a clear list of who owes you.',
    puppyLine: 'All tucked in',
    metricLabel: 'Shared household pool',
    metricValue: 28400,
  },
] as const;

const NET_WORTH_HISTORY = [
  {month: 'Jul', value: 168200, ratio: 0.72},
  {month: 'Aug', value: 173500, ratio: 0.77},
  {month: 'Sep', value: 176800, ratio: 0.81},
  {month: 'Oct', value: 181400, ratio: 0.87},
  {month: 'Nov', value: 186900, ratio: 0.93},
  {month: 'Dec', value: 192400, ratio: 1},
] as const;

const STORY_LOG_MODES = [
  {
    id: 'type' as const,
    label: 'Quick type',
    prompt: '180 coffee digital bank',
    title: 'Morning Coffee',
    subtitle: 'Coffee · Digital Bank',
    amount: 180,
    badge: '+₱5.40 cashback',
    meta: 'Receipt attached',
    icon: 'coffee' as const,
  },
  {
    id: 'voice' as const,
    label: 'Voice',
    prompt: '"450 ride e-wallet"',
    title: 'City Ride',
    subtitle: 'Transport · E-Wallet',
    amount: 450,
    badge: 'Voice parsed',
    meta: 'Instant deduct',
    icon: 'ride' as const,
  },
  {
    id: 'routine' as const,
    label: '1-Tap routine',
    prompt: 'Morning Commute + Coffee',
    title: 'Workday Routine',
    subtitle: '2 entries · E-Wallet',
    amount: 300,
    badge: '1 tap saved',
    meta: 'Undo anytime',
    icon: 'coffee' as const,
  },
] as const;

const KINETIC_LANE_TOP = [
  'Ready Cash and Net Worth',
  'Safe to spend',
  'Budgets and savings goals',
  '1-Tap routines',
  'Owed to you',
  'Shared spaces',
];

const KINETIC_LANE_BOTTOM = [
  'Voice and plain-text entry',
  'Receipts and cashback',
  'No bank logins needed',
  'Automatic cloud sync',
  'CSV and JSON export',
  'Private wallets stay private',
];

const ACCOUNT_TYPES = [
  {
    id: 'local-banks',
    label: 'Philippine banks',
    icon: Landmark,
    headline: 'Payroll, checking, and savings in one view',
    detail:
      'Keep your primary bank accounts, ATM withdrawals, and transfers lined up without handing over bank passwords.',
  },
  {
    id: 'e-wallets',
    label: 'E-wallets',
    icon: Smartphone,
    headline: 'QR payments and top-ups logged fast',
    detail:
      'Record rides, bills, and small QR scans in seconds so your balance matches what is actually on your phone.',
  },
  {
    id: 'digital-banks',
    label: 'Digital banks',
    icon: Coins,
    headline: 'Savings pockets and cashback in one place',
    detail:
      'Keep emergency savings separate from spending cash and log card or debit rebates right beside each purchase.',
  },
  {
    id: 'credit-cards',
    label: 'Credit cards',
    icon: CreditCard,
    headline: 'Card balances tracked before statement day',
    detail:
      'Watch credit card spending and recurring charges add up next to your cash wallets so the bill never catches you off guard.',
  },
  {
    id: 'multi-currency',
    label: 'Foreign currency',
    icon: Globe2,
    headline: 'USD, JPY, and other balances converted automatically',
    detail:
      'Track remote pay or travel money in its original currency and see the converted total inside your net worth.',
  },
  {
    id: 'cash-shared',
    label: 'Cash and shared',
    icon: Users,
    headline: 'Cash on hand plus shared household pools',
    detail:
      'Track physical cash and split rent or groceries with a partner while keeping personal accounts to yourself.',
  },
] as const;

const PARSER_DEMOS = [
  {
    id: 'coffee',
    prompt: '180 coffee digital bank',
    merchant: 'Morning Coffee',
    category: 'Coffee',
    account: 'Digital Bank',
    icon: Coffee,
    tint: 'bg-[#FEF3C7] text-[#9A5B06]',
    amount: 180,
    isIncome: false,
    note: '+₱5.40 cashback',
  },
  {
    id: 'ride',
    prompt: '450 ride e-wallet',
    merchant: 'City Ride',
    category: 'Transport',
    account: 'E-Wallet',
    icon: Car,
    tint: 'bg-[#EFF6FF] text-[#2563EB]',
    amount: 450,
    isIncome: false,
    note: 'Instant wallet deduct',
  },
  {
    id: 'groceries',
    prompt: '1250 groceries local bank',
    merchant: 'Weekly Groceries',
    category: 'Groceries',
    account: 'Local Bank',
    icon: ShoppingBag,
    tint: 'bg-[#EAE6FF] text-[#5343C0]',
    amount: 1250,
    isIncome: false,
    note: '+₱25.00 card rebate',
  },
  {
    id: 'payday',
    prompt: '25000 payday local bank',
    merchant: 'Payday Deposit',
    category: 'Income',
    account: 'Local Bank',
    icon: Landmark,
    tint: 'bg-[#EFF6FF] text-[#2563EB]',
    amount: 25000,
    isIncome: true,
    note: 'Ready for Payday Split',
  },
] as const;

const PACE_DAYS = [
  {day: 'Mon', date: '9', amount: 420, pace: 'under' as const, note: 'Coffee and commute'},
  {day: 'Tue', date: '10', amount: 890, pace: 'near' as const, note: 'Lunch and errands'},
  {day: 'Wed', date: '11', amount: 310, pace: 'under' as const, note: 'Quiet home day'},
  {day: 'Thu', date: '12', amount: 1840, pace: 'over' as const, note: 'Weekly groceries'},
  {day: 'Fri', date: '13', amount: 960, pace: 'near' as const, note: 'Dinner with friends'},
  {day: 'Sat', date: '14', amount: 520, pace: 'under' as const, note: 'Weekend market'},
  {day: 'Sun', date: '15', amount: 640, pace: 'under' as const, note: 'Family lunch'},
];

const SIGNIN_ACCOUNT_BADGES = [
  {label: 'Local Bank', icon: Landmark},
  {label: 'E-Wallet', icon: Smartphone},
  {label: 'Digital Bank', icon: Coins},
  {label: 'Credit Card', icon: CreditCard},
  {label: 'Multi-Currency', icon: Globe2},
] as const;

const BASE_SAFE_TO_SPEND = 24580;
const BASE_SAVINGS = 148200;
const RESEND_COOLDOWN_SECONDS = 60;

const HERO_NUMBER_TIMING: EffectTiming = {
  duration: 260,
  easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
};

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

function parseQuickInput(raw: string): Omit<SampleTx, 'id'> | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  const numMatch = cleaned.match(/(\d[\d,]*(?:\.\d{1,2})?)/);
  if (!numMatch) return null;
  const amount = Number(numMatch[1].replace(/,/g, ''));
  if (!Number.isFinite(amount) || amount <= 0) return null;

  const rest = cleaned.replace(numMatch[0], '').trim();
  const lower = rest.toLowerCase();

  let account = 'Digital Bank';
  if (lower.includes('wallet') || lower.includes('ewallet') || lower.includes('e-wallet')) {
    account = 'E-Wallet';
  } else if (lower.includes('bank')) {
    account = 'Local Bank';
  } else if (lower.includes('card')) {
    account = 'Credit Card';
  } else if (lower.includes('cash')) {
    account = 'Cash';
  }

  const merchantRaw = rest
    .replace(/\b(digital bank|local bank|credit card|e-wallet|ewallet|wallet|bank|card|cash)\b/gi, '')
    .trim();

  let icon: 'coffee' | 'ride' | 'food' = 'food';
  let category = 'Everyday';
  if (/coffee|latte|matcha|cafe|espresso|tea/i.test(lower)) {
    icon = 'coffee';
    category = 'Coffee';
  } else if (/ride|taxi|commute|gas|mrt|jeep|bus|train/i.test(lower)) {
    icon = 'ride';
    category = 'Transport';
  } else if (/grocer|market|food|lunch|dinner|ramen|meal/i.test(lower)) {
    icon = 'food';
    category = 'Food';
  }

  const label = merchantRaw
    ? merchantRaw.replace(/\b\w/g, (c) => c.toUpperCase())
    : category;

  const cashback =
    account === 'Digital Bank'
      ? Math.round(amount * 0.03 * 100) / 100
      : account === 'Credit Card'
        ? Math.round(amount * 0.02 * 100) / 100
        : 0;
  return {label, category, account, amount, cashback, icon};
}

function getEmailGreetingName(rawEmail: string): string | null {
  const cleaned = rawEmail.trim();
  if (!cleaned.includes('@')) return null;
  const prefix = cleaned.split('@')[0]?.replace(/[._+-]+/g, ' ').trim();
  if (!prefix) return null;
  const first = prefix.split(/\s+/)[0];
  if (!first || first.length < 2) return null;
  return first.charAt(0).toUpperCase() + first.slice(1, 14).toLowerCase();
}

/**
 * Scroll-reveal wrapper powered by IntersectionObserver + GPU CSS transform/opacity
 * so scroll choreography is unmistakable even on machines where OS animation-effects
 * suppress MotionConfig springs.
 */
const ScrollReveal: React.FC<{
  delayMs?: number;
  offsetY?: number;
  scaleFrom?: number;
  className?: string;
  children: React.ReactNode;
}> = ({delayMs = 0, offsetY = 36, scaleFrom = 0.96, className = '', children}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      {threshold: 0.14, rootMargin: '0px 0px -40px 0px'}
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible
          ? 'none'
          : `translate3d(0, ${offsetY}px, 0) scale(${scaleFrom})`,
        transition: `transform 540ms cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms, opacity 420ms cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms`,
        willChange: visible ? 'auto' : 'transform, opacity',
      }}
    >
      {children}
    </div>
  );
};

const TxGlyph: React.FC<{kind: 'coffee' | 'ride' | 'food'}> = ({kind}) => {
  if (kind === 'coffee') {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#9A5B06]">
        <Coffee className="h-4 w-4" weight="duotone" />
      </span>
    );
  }
  if (kind === 'ride') {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
        <Car className="h-4 w-4" weight="duotone" />
      </span>
    );
  }
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EAE6FF] text-[#5343C0]">
      <ShoppingBag className="h-4 w-4" weight="duotone" />
    </span>
  );
};

/* ============================================================================
 * PAGE 1: HERO PAGE (Scroll-Scrubbed 3D Desk + Pinned 3-Beat Walkthrough + Bento)
 * ============================================================================ */

const HeroPage: React.FC<{
  authError: string;
  onGoSignIn: () => void;
  onExploreDemo: () => void;
  onOpenLegal: (tab: LegalDocTab) => void;
  onOpenContact: () => void;
}> = ({authError, onGoSignIn, onExploreDemo, onOpenLegal, onOpenContact}) => {
  const [mounted, setMounted] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  // Direct GPU scroll-scrub refs (zero React re-renders per scroll frame!)
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const heroWashRef = useRef<HTMLDivElement | null>(null);
  const heroStageRef = useRef<HTMLDivElement | null>(null);
  const leftDeskRef = useRef<HTMLDivElement | null>(null);
  const centerDeskRef = useRef<HTMLDivElement | null>(null);
  const rightDeskRef = useRef<HTMLDivElement | null>(null);
  const storyContainerRef = useRef<HTMLDivElement | null>(null);
  const storyRailRef = useRef<HTMLDivElement | null>(null);
  const storyStageRef = useRef<HTMLDivElement | null>(null);
  const stepCardRefs = useRef<Array<HTMLButtonElement | null>>([null, null, null]);
  const stepBarRefs = useRef<Array<HTMLSpanElement | null>>([null, null, null]);
  const bentoSectionRef = useRef<HTMLElement | null>(null);
  const bentoDarkRef = useRef<HTMLDivElement | null>(null);
  const heroSheenRef = useRef<HTMLDivElement | null>(null);
  const scrolledRef = useRef(false);

  const [stageTab, setStageTab] = useState<StageTab>('spend');
  const [masked, setMasked] = useState(false);
  const [input, setInput] = useState('');
  const [loggedTxs, setLoggedTxs] = useState<SampleTx[]>([]);
  const [flyingCoin, setFlyingCoin] = useState<{amount: number; key: number} | null>(null);
  const [paidBills, setPaidBills] = useState<Record<string, boolean>>({});
  const [sharedWalletOn, setSharedWalletOn] = useState(false);

  const [storyBeat, setStoryBeat] = useState<StoryBeat>(0);
  const [storyOverviewMode, setStoryOverviewMode] = useState<'cash' | 'networth'>('cash');
  const [storyLogMode, setStoryLogMode] = useState<'type' | 'voice' | 'routine'>('type');
  const [storyPlanTab, setStoryPlanTab] = useState<'shared' | 'plan' | 'owed'>('shared');
  const [storyPuppyExcite, setStoryPuppyExcite] = useState(0);
  const [storyPuppyBubble, setStoryPuppyBubble] = useState<{text: string; key: number}>({
    text: '',
    key: 0,
  });
  const lastStoryBeatRef = useRef<StoryBeat>(0);
  const manualBeatLockUntilRef = useRef(0);

  const [activeAccountIdx, setActiveAccountIdx] = useState(0);
  const [parserIndex, setParserIndex] = useState(0);
  const [selectedDayIndex, setSelectedDayIndex] = useState(3);
  const [spacePreview, setSpacePreview] = useState<'personal' | 'shared' | 'owed'>('personal');
  const [modules, setModules] = useState({stocks: true, crypto: false, cards: false});

  const [puppyExcite, setPuppyExcite] = useState(0);
  const [puppyReaction, setPuppyReaction] = useState<{text: string; key: number}>({
    text: '',
    key: 0,
  });

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const excitePuppy = useCallback((text: string) => {
    setPuppyExcite((n) => n + 1);
    setPuppyReaction((prev) => ({text, key: prev.key + 1}));
  }, []);

  const triggerStoryBeat = useCallback((nextBeat: StoryBeat) => {
    if (nextBeat === lastStoryBeatRef.current) return;
    lastStoryBeatRef.current = nextBeat;
    setStoryBeat(nextBeat);
    setStoryPuppyExcite((n) => n + 1);
    setStoryPuppyBubble((prev) => ({
      text: STORY_BEATS[nextBeat].puppyLine,
      key: prev.key + 1,
    }));
  }, []);

  const handleStepSelect = useCallback(
    (beatId: StoryBeat) => {
      triggerHaptic('selection');
      manualBeatLockUntilRef.current = performance.now() + 700;
      triggerStoryBeat(beatId);
      if (typeof window !== 'undefined' && window.innerWidth >= 768) {
        stepCardRefs.current[beatId]?.scrollIntoView({behavior: 'smooth', block: 'center'});
      }
    },
    [triggerStoryBeat]
  );

  // Unified 60fps scroll-scrubbing engine (progress bar, 3D Hero Desk fan-out, sticky 3-beat story, kinetic strip, bento depth)
  useEffect(() => {
    let rafId = 0;

    const updateOnScroll = () => {
      rafId = 0;
      const scrollY = window.scrollY;
      const vh = window.innerHeight;
      const docHeight = Math.max(1, document.documentElement.scrollHeight - vh);
      const totalProgress = clamp01(scrollY / docHeight);

      const isScrolled = scrollY > 20;
      if (isScrolled !== scrolledRef.current) {
        scrolledRef.current = isScrolled;
        setScrolled(isScrolled);
      }

      // 1. Razor-thin top scroll progress bar + ambient hero wash drift
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${totalProgress.toFixed(4)})`;
      }
      if (heroWashRef.current) {
        const washY = Math.min(120, scrollY * 0.16);
        heroWashRef.current.style.transform = `translate3d(0, ${(-washY).toFixed(2)}px, 0)`;
      }

      // 2. Hero 3-Column Desk Fan-Out Parallax (unmistakable 3D depth on scroll!)
      if (heroStageRef.current && window.innerWidth >= 1024) {
        const rect = heroStageRef.current.getBoundingClientRect();
        // p goes from 0 (resting near top) -> 1 (as Hero scrolls away upward)
        const p = clamp01((260 - rect.top) / 560);

        if (leftDeskRef.current) {
          const lx = (-36 * p).toFixed(2);
          const ly = (-82 * p).toFixed(2);
          const lrot = (-3.4 * p).toFixed(2);
          leftDeskRef.current.style.transform = `translate3d(${lx}px, ${ly}px, 0) rotate(${lrot}deg)`;
        }
        if (rightDeskRef.current) {
          const rx = (36 * p).toFixed(2);
          const ry = (-98 * p).toFixed(2);
          const rrot = (3.4 * p).toFixed(2);
          rightDeskRef.current.style.transform = `translate3d(${rx}px, ${ry}px, 0) rotate(${rrot}deg)`;
        }
        if (centerDeskRef.current) {
          const cy = (18 * p).toFixed(2);
          const cscale = (1 - 0.032 * p).toFixed(4);
          centerDeskRef.current.style.transform = `translate3d(0, ${cy}px, 0) scale(${cscale})`;
        }
      } else {
        if (leftDeskRef.current) leftDeskRef.current.style.transform = '';
        if (rightDeskRef.current) rightDeskRef.current.style.transform = '';
        if (centerDeskRef.current) centerDeskRef.current.style.transform = '';
      }

      // 3. Sticky 3-Beat Story Scrubbing (measures real step card positions against reading focal line!)
      if (storyContainerRef.current) {
        const firstCard = stepCardRefs.current[0];
        const lastCard = stepCardRefs.current[2];
        const focalY = vh * 0.46;

        if (firstCard && lastCard) {
          const firstRect = firstCard.getBoundingClientRect();
          const lastRect = lastCard.getBoundingClientRect();
          const spanTop = firstRect.top + firstRect.height * 0.35;
          const spanBottom = lastRect.top + lastRect.height * 0.65;
          const totalSpan = Math.max(1, spanBottom - spanTop);
          const storyProgress = clamp01((focalY - spanTop) / totalSpan);

          if (storyRailRef.current) {
            storyRailRef.current.style.transform = `scaleY(${Math.max(0.08, storyProgress).toFixed(4)})`;
          }

          // Subtle 60fps floating breath on the pinned right stage as you glide through steps
          if (storyStageRef.current) {
            if (window.innerWidth >= 768 && firstRect.top < vh && lastRect.bottom > 0) {
              const wave = Math.sin(storyProgress * Math.PI * 2) * 5;
              storyStageRef.current.style.transform = `translate3d(0, ${wave.toFixed(2)}px, 0)`;
            } else {
              storyStageRef.current.style.transform = '';
            }
          }

          // Automatically advance Step 1 -> Step 2 -> Step 3 on scroll at ALL viewport widths
          if (firstRect.top < vh * 0.9 && lastRect.bottom > vh * 0.1) {
            let closestBeat: StoryBeat = 0;
            let closestDist = Infinity;

            for (let i = 0; i < 3; i++) {
              const el = stepCardRefs.current[i];
              if (!el) continue;
              const r = el.getBoundingClientRect();
              const center = r.top + r.height * 0.5;
              const dist = Math.abs(center - focalY);
              if (dist < closestDist) {
                closestDist = dist;
                closestBeat = i as StoryBeat;
              }
              // Scrub each step's own mini progress bar smoothly 0 -> 1 as you read through it
              const barEl = stepBarRefs.current[i];
              if (barEl) {
                const localP = clamp01((focalY - (r.top - r.height * 0.15)) / Math.max(1, r.height * 0.9));
                barEl.style.transform = `scaleX(${Math.max(0.06, localP).toFixed(4)})`;
              }
            }

            if (
              performance.now() >= manualBeatLockUntilRef.current &&
              closestBeat !== lastStoryBeatRef.current
            ) {
              triggerStoryBeat(closestBeat);
            }
          }
        }
      }

      // 4. Subtle Bento Dual-Column Depth Parallax (pure GPU translate3d, settles cleanly at center)
      if (bentoSectionRef.current && bentoDarkRef.current) {
        if (window.innerWidth >= 1024) {
          const rect = bentoSectionRef.current.getBoundingClientRect();
          const bp = clamp01((vh - rect.top) / Math.max(1, vh + rect.height));
          const drift = (0.5 - bp) * 24;
          bentoDarkRef.current.style.transform = `translate3d(0, ${drift.toFixed(2)}px, 0)`;
        } else {
          bentoDarkRef.current.style.transform = '';
        }
      }
    };

    const schedule = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateOnScroll);
      }
    };

    updateOnScroll();
    window.addEventListener('scroll', schedule, {passive: true});
    window.addEventListener('resize', schedule, {passive: true});
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [triggerStoryBeat]);

  const spentTotal = useMemo(
    () => loggedTxs.reduce((sum, tx) => sum + tx.amount, 0),
    [loggedTxs]
  );
  const cashbackTotal = useMemo(
    () => 5.4 + loggedTxs.reduce((sum, tx) => sum + tx.cashback, 0),
    [loggedTxs]
  );
  const remainingBills = useMemo(
    () => UPCOMING_BILLS.filter((b) => !paidBills[b.id]),
    [paidBills]
  );
  const billsProtectedTotal = useMemo(
    () => remainingBills.reduce((sum, b) => sum + b.amount, 0),
    [remainingBills]
  );
  const paidBillCount = UPCOMING_BILLS.length - remainingBills.length;
  const billRingProgress =
    ((UPCOMING_BILLS.length - remainingBills.length + 1) / (UPCOMING_BILLS.length + 1)) * 100;

  const safeToSpend = Math.max(0, BASE_SAFE_TO_SPEND - spentTotal);
  const sharedTotal = 28400 + (sharedWalletOn ? 48500 : 0);
  const savingsTotal =
    BASE_SAVINGS +
    (modules.stocks ? 64500 : 0) +
    (modules.crypto ? 28400 : 0) -
    (modules.cards ? 18600 : 0);

  const activeAccountType = ACCOUNT_TYPES[activeAccountIdx] ?? ACCOUNT_TYPES[0];
  const activeParserDemo = PARSER_DEMOS[parserIndex] ?? PARSER_DEMOS[0];
  const activePaceDay = PACE_DAYS[selectedDayIndex] ?? PACE_DAYS[0];
  const activeStoryLog =
    STORY_LOG_MODES.find((m) => m.id === storyLogMode) ?? STORY_LOG_MODES[0];

  const exciteStoryPuppy = useCallback((text: string) => {
    setStoryPuppyExcite((n) => n + 1);
    setStoryPuppyBubble((prev) => ({text, key: prev.key + 1}));
  }, []);

  const displayStoryLabel =
    storyBeat === 0
      ? storyOverviewMode === 'cash'
        ? 'Ready cash across 4 wallets'
        : 'Total net worth'
      : storyBeat === 1
        ? `${activeStoryLog.label} entry`
        : storyPlanTab === 'shared'
          ? 'Shared household pool'
          : storyPlanTab === 'plan'
            ? 'Saved across goals'
            : 'Open IOUs owed to you';

  const displayStoryMetric =
    storyBeat === 0
      ? storyOverviewMode === 'cash'
        ? 44944
        : 192400
      : storyBeat === 1
        ? activeStoryLog.amount
        : storyPlanTab === 'shared'
          ? 28400
          : storyPlanTab === 'plan'
            ? 148200
            : 3450;

  const handleHeroCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !heroSheenRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left - 160;
    const y = e.clientY - rect.top - 160;
    heroSheenRef.current.style.opacity = '1';
    heroSheenRef.current.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
  };

  const handleHeroCardPointerLeave = () => {
    if (!heroSheenRef.current) return;
    heroSheenRef.current.style.opacity = '0';
  };

  const handleLog = useCallback(
    (item: Omit<SampleTx, 'id'>) => {
      const id = `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      triggerHaptic('selection');
      setLoggedTxs((prev) => [{...item, id}, ...prev].slice(0, 3));
      setFlyingCoin({amount: item.amount, key: Date.now()});
      setInput('');
      setStageTab('spend');
      excitePuppy(`−₱${item.amount.toLocaleString('en-US')} logged!`);
    },
    [excitePuppy]
  );

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseQuickInput(input);
    if (!parsed) {
      toast('Type an amount and item, like "220 ramen e-wallet"');
      return;
    }
    handleLog(parsed);
  };

  const handleUndoLatest = () => {
    triggerHaptic('selection');
    setLoggedTxs((prev) => prev.slice(1));
    excitePuppy('Undone!');
  };

  const toggleBillPaid = (billId: string, billName: string) => {
    triggerHaptic('selection');
    setPaidBills((prev) => {
      const nextPaid = !prev[billId];
      excitePuppy(nextPaid ? `${billName} paid!` : 'Bill reserved');
      return {...prev, [billId]: nextPaid};
    });
  };

  const toggleSharedWallet = () => {
    triggerHaptic('selection');
    setSharedWalletOn((prev) => {
      const next = !prev;
      excitePuppy(next ? 'Shared with Sam!' : 'Kept private');
      return next;
    });
  };

  const ringRadius = 18;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (billRingProgress / 100) * ringCircumference;

  return (
    <div
      style={{colorScheme: 'light'}}
      className="min-h-[100svh] flex flex-col bg-[#F8F7FC] text-[#1E1D26] selection:bg-[#D5CFFF] selection:text-[#2B2166]"
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[80] rounded-xl bg-[#D5CFFF] px-4 py-2.5 text-sm font-semibold text-[#2B2166]"
      >
        Skip to main content
      </a>

      {/* Fixed Top Scroll Progress Hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2.5px] bg-transparent"
      >
        <div
          ref={progressBarRef}
          className="h-full w-full origin-left bg-gradient-to-r from-[#9B87F5] via-[#6355D8] to-[#2B2166]"
          style={{transform: 'scaleX(0)'}}
        />
      </div>

      {/* Soft top-edge Soft Lilac studio wash (subtle scroll drift, composite-only) */}
      <div
        ref={heroWashRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-[500px] will-change-transform"
        style={{
          background:
            'radial-gradient(66% 58% at 50% 0%, rgba(213, 207, 255, 0.56) 0%, rgba(234, 230, 255, 0.22) 48%, rgba(248, 247, 252, 0) 100%)',
        }}
      />

      {/* Sticky Header that morphs cleanly into frosted glass on scroll (zero backdrop-filter repaint transition) */}
      <header
        className={`sticky top-0 z-40 w-full pt-safe transition-[background-color,border-color] duration-200 ${
          scrolled
            ? 'bg-[#F8F7FC]/88 backdrop-blur-md border-b border-[#2B2166]/[0.08]'
            : 'bg-transparent border-b border-transparent'
        }`}
      >
        <div className="mx-auto max-w-[1120px] px-5 sm:px-8 h-16 sm:h-18 flex items-center justify-between gap-4">
          <a
            href="#main-content"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({top: 0, behavior: 'smooth'});
            }}
            className="inline-flex items-center gap-2.5 rounded-xl focus-visible:outline-none"
          >
            <StakdMark className="h-8 w-8 shrink-0" />
            <span className="font-display text-[20px] font-semibold tracking-[-0.035em] text-[#1E1D26]">
              stakd
            </span>
          </a>

          <nav aria-label="Primary navigation" className="flex items-center gap-2.5 sm:gap-4">
            <button
              type="button"
              onClick={onOpenContact}
              className="hidden sm:inline-flex min-h-[36px] items-center px-2 text-[14px] font-medium text-[#5B586B] hover:text-[#1E1D26] transition-colors duration-150"
            >
              Contact
            </button>
            <button
              type="button"
              data-landing-signin-btn
              onClick={onGoSignIn}
              className="inline-flex h-[36px] pointer-coarse:min-h-[44px] items-center rounded-full border border-[#2B2166]/[0.12] bg-white px-4 text-[13.5px] font-semibold text-[#1E1D26] shadow-[0_1px_2px_rgba(23,21,46,0.06)] hover:border-[#5343C0]/40 hover:text-[#5343C0] transition-[border-color,color,transform] duration-150 whitespace-nowrap"
            >
              Sign in
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main id="main-content" tabIndex={-1} className="relative z-10 flex-1 focus:outline-none">
        {/* ================================================================
         * SECTION 1: HERO WAVE + 3D SCROLL-FANNING INTERACTIVE DESK
         * ================================================================ */}
        <section className="mx-auto w-full max-w-[1120px] px-5 sm:px-8 pt-4 sm:pt-7 pb-14 sm:pb-24">
          <div className="mx-auto max-w-[900px] text-center">
            <h1
              className="font-display font-medium tracking-[-0.036em] leading-[1.04] text-[#1E1D26]"
              style={{
                fontSize: 'clamp(2.2rem, 5.2vw, 4.45rem)',
                opacity: mounted ? 1 : 0,
                transform: mounted ? 'none' : 'translate3d(0, 22px, 0)',
                transition:
                  'transform 540ms cubic-bezier(0.22, 1, 0.36, 1), opacity 420ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              <span className="inline-flex flex-wrap items-center justify-center gap-x-[0.22em] gap-y-2">
                <span>Know you have</span>
                <Tooltip label={masked ? 'Show live balance' : 'Hide balance'}>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('selection');
                      setMasked((m) => {
                        const next = !m;
                        excitePuppy(next ? 'Privacy mode on' : 'Balance visible');
                        return next;
                      });
                    }}
                    aria-label={masked ? 'Show balance' : 'Hide balance'}
                    className="inline-flex items-center gap-2 rounded-[0.32em] bg-[#D5CFFF] px-[0.3em] py-[0.04em] text-[0.78em] leading-[1.12] font-semibold tracking-[-0.03em] text-[#2B2166] align-middle hover:bg-[#C2B8FF] transition-[background-color,transform] duration-150"
                  >
                    <span className="inline-grid items-center justify-items-center">
                      <span
                        aria-hidden={!masked}
                        style={{
                          gridArea: '1 / 1',
                          opacity: masked ? 1 : 0,
                          transition: 'opacity 150ms cubic-bezier(0.23, 1, 0.32, 1)',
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
                          transition: 'opacity 150ms cubic-bezier(0.23, 1, 0.32, 1)',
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
                          className="tabular-nums money-flow-currency"
                        />
                      </span>
                    </span>
                    <span className="icon-morph-stack shrink-0">
                      <span data-hidden={masked ? undefined : 'true'}>
                        <EyeOff className="h-[0.44em] w-[0.44em] text-[#4032A6]" />
                      </span>
                      <span data-hidden={masked ? 'true' : undefined}>
                        <Eye className="h-[0.44em] w-[0.44em] text-[#4032A6]/80" />
                      </span>
                    </span>
                  </button>
                </Tooltip>
              </span>
              <span className="block mt-1">safe to spend today.</span>
            </h1>

            <p
              className="mx-auto mt-4 max-w-[50ch] text-[15.5px] sm:text-[17px] leading-[1.52] text-[#5B586B] text-pretty"
              style={{
                opacity: mounted ? 1 : 0,
                transform: mounted ? 'none' : 'translate3d(0, 16px, 0)',
                transition:
                  'transform 500ms cubic-bezier(0.22, 1, 0.36, 1) 80ms, opacity 420ms cubic-bezier(0.22, 1, 0.36, 1) 80ms',
              }}
            >
              A full personal and shared money tracker for your wallets, budgets, goals, bills, net worth, and shared spaces.
            </p>

            {authError && (
              <p
                role="alert"
                className="mx-auto mt-4 max-w-md flex items-center justify-center gap-2 rounded-2xl border border-[#DC4C4C]/30 bg-[#FEF2F2] px-4 py-2.5 text-[13.5px] font-medium text-[#A62938]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{authError}</span>
              </p>
            )}

            <div
              className="mt-6 flex flex-col items-center gap-3"
              style={{
                opacity: mounted ? 1 : 0,
                transform: mounted ? 'none' : 'translate3d(0, 12px, 0)',
                transition:
                  'transform 460ms cubic-bezier(0.22, 1, 0.36, 1) 140ms, opacity 380ms cubic-bezier(0.22, 1, 0.36, 1) 140ms',
              }}
            >
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  data-hero-start-free-btn
                  onClick={onGoSignIn}
                  className="btn-primary h-[44px] inline-flex items-center justify-center rounded-full px-6 text-[14.5px] font-semibold shadow-[0_10px_24px_-12px_rgba(83,67,192,0.45)] transition-[background-color,transform] duration-150"
                >
                  Start free
                </button>
                <button
                  type="button"
                  data-hero-demo-btn
                  onClick={onExploreDemo}
                  className="h-[44px] inline-flex items-center justify-center rounded-full border border-[#2B2166]/[0.14] bg-white px-5 text-[14px] font-semibold text-[#2B2166] shadow-[0_1px_2px_rgba(23,21,46,0.06)] hover:border-[#5343C0]/40 hover:bg-[#F8F7FC] transition-[border-color,background-color,color,transform] duration-150"
                >
                  Explore live demo
                </button>
              </div>
              <p
                data-landing-trust-line
                className="max-w-[46ch] text-[12.5px] leading-[1.45] text-[#686578]"
              >
                Automatic cloud sync across devices. Delete your account anytime to permanently erase all data and receipts.
              </p>
            </div>
          </div>

          {/* 3-Column Desk Stage — fans outward in 3D depth as you scroll! */}
          <div
            ref={heroStageRef}
            aria-label="Interactive Stakd workspace preview"
            className="relative mx-auto mt-9 sm:mt-12 max-w-[1120px]"
            style={{
              opacity: mounted ? 1 : 0,
              transform: mounted ? 'none' : 'translate3d(0, 28px, 0) scale(0.975)',
              transition:
                'transform 620ms cubic-bezier(0.22, 1, 0.36, 1) 180ms, opacity 500ms cubic-bezier(0.22, 1, 0.36, 1) 180ms',
            }}
          >
            <div className="grid grid-cols-1 lg:grid-cols-[216px_minmax(0,1fr)_224px] lg:items-center gap-5">
              {/* LEFT DESK COLUMN (Fans left + upward on scroll) */}
              <div
                ref={leftDeskRef}
                className="hidden lg:flex flex-col gap-4 lg:pt-14 will-change-transform"
              >
                <div className="rounded-2xl border border-[#2B2166]/[0.1] bg-white p-4 shadow-[0_18px_40px_-18px_rgba(43,33,102,0.18),0_2px_6px_rgba(23,21,46,0.04)]">
                  <div className="flex items-center gap-3">
                    <div className="relative h-11 w-11 shrink-0">
                      <svg viewBox="0 0 44 44" className="h-11 w-11 -rotate-90" aria-hidden="true">
                        <circle cx="22" cy="22" r={ringRadius} fill="none" stroke="#EAE6FF" strokeWidth="4" />
                        <circle
                          cx="22"
                          cy="22"
                          r={ringRadius}
                          fill="none"
                          stroke="#6355D8"
                          strokeWidth="4"
                          strokeLinecap="round"
                          strokeDasharray={ringCircumference}
                          strokeDashoffset={ringOffset}
                          style={{transition: 'stroke-dashoffset 280ms cubic-bezier(0.23, 1, 0.32, 1)'}}
                        />
                      </svg>
                      <span className="absolute inset-0 flex items-center justify-center text-[13px] font-semibold tabular-nums text-[#2B2166]">
                        {remainingBills.length}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-semibold text-[#1E1D26]">Bills protected</div>
                      <div className="text-[13px] text-[#5B586B]">
                        {paidBillCount > 0 ? `${paidBillCount} marked paid` : 'Auto set aside'}
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-[#1E1D26]/[0.07] flex items-baseline justify-between gap-2">
                    <span className="text-[13px] text-[#686578]">Reserved</span>
                    <span className="text-[15px] font-semibold tabular-nums text-[#1E1D26]">
                      <AnimatedCurrency value={billsProtectedTotal} currency="PHP" masked={masked} />
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#2B2166]/[0.08] bg-[#F2F0FE] px-4 py-3.5">
                  <div className="text-[13px] font-medium text-[#4032A6]">Next payday</div>
                  <div className="mt-0.5 text-[15px] font-semibold text-[#1E1D26]">Dec 15 · 9 days</div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white">
                    <div
                      className="h-full w-full origin-left rounded-full bg-[#6355D8]"
                      style={{
                        transform: mounted ? 'scaleX(0.64)' : 'scaleX(0)',
                        transition: 'transform 750ms cubic-bezier(0.22, 1, 0.36, 1) 360ms',
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* CENTER DESK COLUMN: Jumping Puppy + Primary Interactive Workspace Card */}
              <div
                ref={centerDeskRef}
                className="min-w-0 w-full max-w-[650px] mx-auto lg:max-w-none will-change-transform"
              >
                <div className="relative z-40 -mb-1 px-4">
                  <StakdJumpingPuppy
                    behavior="roam"
                    exciteSignal={puppyExcite}
                    reactionText={puppyReaction.text}
                    reactionKey={puppyReaction.key}
                    bounds={[12, 86]}
                  />
                </div>

                <div
                  onPointerMove={handleHeroCardPointerMove}
                  onPointerLeave={handleHeroCardPointerLeave}
                  className="relative z-20 overflow-hidden rounded-[26px] border border-[#2B2166]/[0.1] bg-white shadow-[0_24px_60px_-28px_rgba(43,33,102,0.24)]"
                >
                  {/* Soft Lilac Specular Cursor Aura (single GPU layer, zero child recalc) */}
                  <div
                    ref={heroSheenRef}
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 left-0 z-30 h-[320px] w-[320px] rounded-full opacity-0 transition-opacity duration-300"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(155, 135, 245, 0.16) 0%, rgba(213, 207, 255, 0) 68%)',
                    }}
                  />

                  {/* Parabolic Flying Peso Coin on Quick Log */}
                  {flyingCoin && (
                    <span
                      key={flyingCoin.key}
                      aria-hidden="true"
                      className="pointer-events-none absolute left-1/2 top-[130px] z-40 inline-flex items-center rounded-full bg-[#2B2166] px-3 py-1 text-[13px] font-semibold tabular-nums text-[#EAE6FF] shadow-md"
                      style={{
                        animation: 'stakdCoinArc 620ms cubic-bezier(0.22, 1, 0.36, 1) both',
                      }}
                    >
                      −₱{flyingCoin.amount.toLocaleString('en-US')}
                    </span>
                  )}
                  <div className="bg-gradient-to-b from-[#EAE6FF] to-[#F2F0FE] px-5 sm:px-7 pt-5 pb-4.5 border-b border-[#2B2166]/[0.08]">
                    <div className="flex flex-wrap items-end justify-between gap-3.5">
                      <div>
                        <div className="text-[13px] font-medium text-[#4032A6]">
                          Safe to spend until Dec 15
                        </div>
                        <div className="mt-1 text-[30px] sm:text-[36px] font-semibold tracking-[-0.03em] leading-none tabular-nums text-[#1E1D26]">
                          <AnimatedCurrency value={safeToSpend} currency="PHP" masked={masked} />
                        </div>
                      </div>

                      <div
                        role="tablist"
                        aria-label="Preview Stakd views"
                        className="inline-flex items-center rounded-full bg-white/90 p-1 border border-[#2B2166]/[0.09]"
                      >
                        {(
                          [
                            {id: 'spend', label: 'Quick log'},
                            {id: 'bills', label: 'Bills'},
                            {id: 'shared', label: 'Shared'},
                          ] as const
                        ).map((tab) => {
                          const active = stageTab === tab.id;
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              role="tab"
                              aria-selected={active}
                              onClick={() => {
                                triggerHaptic('selection');
                                setStageTab(tab.id);
                              }}
                              className={`no-press h-[30px] pointer-coarse:min-h-[38px] rounded-full px-3 text-[13px] font-semibold transition-[background-color,color] duration-150 ${
                                active
                                  ? 'bg-[#2B2166] text-white'
                                  : 'text-[#5B586B] hover:text-[#1E1D26]'
                              }`}
                            >
                              {tab.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Active Interactive Panel */}
                  <div className="px-5 sm:px-7 py-5 min-h-[238px]">
                    {stageTab === 'spend' && (
                      <div className="space-y-3.5">
                        <form onSubmit={handleFormSubmit} className="space-y-2.5">
                          <div className="flex items-center gap-2 rounded-2xl border border-[#2B2166]/[0.12] bg-[#F8F7FC] px-3 py-1.5 focus-within:border-[#6355D8] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#6355D8]/20 transition-[border-color,background-color] duration-150">
                            <Zap className="h-4 w-4 shrink-0 text-[#5343C0]" weight="duotone" />
                            <input
                              type="text"
                              enterKeyHint="done"
                              autoCapitalize="none"
                              autoCorrect="off"
                              value={input}
                              onChange={(e) => setInput(e.target.value)}
                              placeholder="220 coffee digital bank"
                              aria-label="Log a sample expense"
                              className="focus-ring-none min-w-0 flex-1 bg-transparent py-1 text-base sm:text-[14.5px] text-[#1E1D26] placeholder:text-[#686578] caret-[#5343C0] focus:outline-none"
                            />
                            <button
                              type="submit"
                              className="btn-primary h-[34px] pointer-coarse:min-h-[40px] shrink-0 rounded-xl px-3.5 text-[13.5px] font-semibold transition-[background-color,transform] duration-150"
                            >
                              Log
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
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
                                  className="h-[32px] pointer-coarse:min-h-[40px] inline-flex items-center rounded-full border border-[#2B2166]/[0.1] bg-[#F8F7FC] px-3 text-[13px] font-medium text-[#1E1D26] hover:border-[#6355D8]/35 hover:bg-[#F2F0FE] transition-[background-color,border-color,transform] duration-150"
                                >
                                  −₱{preset.chip}
                                </button>
                              ))}
                            </div>

                            {loggedTxs.length > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setLoggedTxs([]);
                                  excitePuppy('Fresh slate!');
                                }}
                                className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#5343C0] hover:text-[#2B2166] transition-colors duration-150"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                <span>Reset</span>
                              </button>
                            )}
                          </div>
                        </form>

                        {loggedTxs.length === 0 ? (
                          <div className="rounded-2xl bg-[#F8F7FC] px-4 py-3.5 flex items-center justify-between gap-3 border border-[#1E1D26]/[0.06]">
                            <div className="flex items-center gap-3 min-w-0">
                              <TxGlyph kind="coffee" />
                              <div className="min-w-0">
                                <div className="text-[14px] font-semibold text-[#1E1D26] truncate">
                                  Try logging an expense
                                </div>
                                <div className="text-[13px] text-[#5B586B]">
                                  Type above or pick one of the sample buttons to test it.
                                </div>
                              </div>
                            </div>
                            <span className="hidden sm:inline-block text-[13px] font-medium text-[#5343C0] shrink-0">
                              Interactive
                            </span>
                          </div>
                        ) : (
                          <div className="divide-y divide-[#1E1D26]/[0.07] border-t border-[#1E1D26]/[0.08] pt-1">
                            {loggedTxs.map((tx, idx) => (
                              <div
                                key={tx.id}
                                className="flex items-center justify-between gap-3 py-2.5"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <TxGlyph kind={tx.icon} />
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                      <span className="text-[14px] font-semibold text-[#1E1D26] truncate">
                                        {tx.label}
                                      </span>
                                      {tx.cashback > 0 && (
                                        <span className="inline-flex items-center rounded-md bg-[#EFF6FF] px-1.5 py-0.5 text-[12px] font-semibold text-[#2563EB] shrink-0">
                                          +₱{tx.cashback.toFixed(2)} back
                                        </span>
                                      )}
                                    </div>
                                    <span className="block text-[13px] text-[#5B586B]">
                                      {tx.category} · {tx.account}
                                    </span>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2.5 shrink-0">
                                  <span className="text-[14.5px] font-semibold tabular-nums text-[#1E1D26]">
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
                                      className="h-[28px] pointer-coarse:min-h-[36px] rounded-full border border-[#2B2166]/[0.14] bg-white px-2.5 text-[12.5px] font-semibold text-[#2B2166] hover:bg-[#F2F0FE] transition-colors duration-150"
                                    >
                                      Undo
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {stageTab === 'bills' && (
                      <div className="space-y-2">
                        <p className="text-[13.5px] text-[#5B586B]">
                          Check off a bill to see Stakd update your reserved balance live.
                        </p>
                        <div className="divide-y divide-[#1E1D26]/[0.07] pt-0.5">
                          {UPCOMING_BILLS.map((bill) => {
                            const isPaid = Boolean(paidBills[bill.id]);
                            return (
                              <label
                                key={bill.id}
                                className="flex items-center justify-between gap-3 py-2.5 cursor-pointer select-none"
                              >
                                <span className="flex items-center gap-3 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={isPaid}
                                    onChange={() => toggleBillPaid(bill.id, bill.name)}
                                    className="h-4 w-4 rounded border-[#2B2166]/25 accent-[#6355D8]"
                                  />
                                  <span className="min-w-0">
                                    <span
                                      className={`block text-[14.5px] font-semibold transition-colors duration-150 ${
                                        isPaid ? 'line-through text-[#686578]' : 'text-[#1E1D26]'
                                      }`}
                                    >
                                      {bill.name}
                                    </span>
                                    <span className="block text-[13px] text-[#5B586B]">
                                      {isPaid ? 'Marked paid' : `Due ${bill.due}`}
                                    </span>
                                  </span>
                                </span>
                                <span
                                  className={`text-[14.5px] font-semibold tabular-nums shrink-0 ${
                                    isPaid ? 'text-[#686578]' : 'text-[#1E1D26]'
                                  }`}
                                >
                                  {masked ? '••••' : `₱${bill.amount.toLocaleString('en-US')}`}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {stageTab === 'shared' && (
                      <div className="space-y-3">
                        <p className="text-[13.5px] text-[#5B586B]">
                          Choose wallet by wallet what joins your household space and what stays private.
                        </p>
                        <div className="divide-y divide-[#1E1D26]/[0.07] border-t border-[#1E1D26]/[0.07]">
                          <div className="flex items-center justify-between py-3 text-[14.5px]">
                            <div className="flex items-center gap-3">
                              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EAE6FF] text-[#4032A6]">
                                <Landmark className="h-4 w-4" weight="duotone" />
                              </span>
                              <div>
                                <div className="font-semibold text-[#1E1D26]">Household Bills Bank</div>
                                <div className="text-[13px] text-[#5B586B]">Visible to Alex &amp; Sam</div>
                              </div>
                            </div>
                            <span className="font-semibold tabular-nums text-[#1E1D26]">
                              {masked ? '••••' : '₱28,400.00'}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-3 py-3 text-[14.5px]">
                            <div className="flex items-center gap-3">
                              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F2F0FE] text-[#5343C0]">
                                <Wallet className="h-4 w-4" weight="duotone" />
                              </span>
                              <div>
                                <div className="font-semibold text-[#1E1D26]">Personal Savings</div>
                                <div className="text-[13px] text-[#5B586B]">
                                  {sharedWalletOn
                                    ? 'Included in household total'
                                    : 'Only you can see this'}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={sharedWalletOn}
                              onClick={toggleSharedWallet}
                              className={`inline-flex h-[32px] pointer-coarse:min-h-[40px] items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold transition-colors duration-150 ${
                                sharedWalletOn
                                  ? 'bg-[#5343C0] text-white'
                                  : 'bg-[#F2F0FE] text-[#2B2166] hover:bg-[#EAE6FF]'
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
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* RIGHT DESK COLUMN (Fans right + upward on scroll) */}
              <div
                ref={rightDeskRef}
                className="hidden lg:flex flex-col gap-4 lg:pt-14 will-change-transform"
              >
                <div className="rounded-2xl border border-[#2B2166]/[0.1] bg-white p-4 shadow-[0_18px_40px_-18px_rgba(43,33,102,0.18),0_2px_6px_rgba(23,21,46,0.04)]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13.5px] font-semibold text-[#1E1D26]">Cashback earned</span>
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB]">
                      <Gift className="h-3.5 w-3.5" weight="duotone" />
                    </span>
                  </div>
                  <div className="mt-1.5 text-[20px] font-semibold tracking-[-0.025em] tabular-nums text-[#2563EB]">
                    {masked ? (
                      '••••'
                    ) : (
                      <>
                        +
                        <NumberFlow
                          value={cashbackTotal}
                          locales="en-US"
                          format={{
                            style: 'currency',
                            currency: 'PHP',
                            currencyDisplay: 'narrowSymbol',
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          }}
                          transformTiming={HERO_NUMBER_TIMING}
                          spinTiming={HERO_NUMBER_TIMING}
                          className="tabular-nums"
                        />
                      </>
                    )}
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-[#1E1D26]/[0.07] flex items-center justify-between">
                    <div className="flex -space-x-1">
                      {[Landmark, Smartphone, CreditCard].map((Icon, i) => (
                        <span
                          key={i}
                          className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F2F0FE] text-[#4032A6] ring-2 ring-white"
                          style={{zIndex: 3 - i}}
                        >
                          <Icon className="h-3.5 w-3.5" weight="duotone" />
                        </span>
                      ))}
                    </div>
                    <span className="text-[13px] text-[#5B586B]">3 wallets live</span>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#2B2166]/[0.1] bg-white p-4 shadow-[0_18px_40px_-18px_rgba(43,33,102,0.18),0_2px_6px_rgba(23,21,46,0.04)]">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[13.5px] font-semibold text-[#1E1D26]">Alex &amp; Sam</div>
                      <div className="text-[13px] text-[#5B586B]">Shared space</div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={sharedWalletOn}
                      aria-label="Share Personal Savings wallet in Alex and Sam space"
                      onClick={toggleSharedWallet}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 focus-visible:outline-none ${
                        sharedWalletOn ? 'bg-[#6355D8]' : 'bg-[#EAE6FF]'
                      }`}
                    >
                      <span
                        className="inline-block h-4.5 w-4.5 rounded-full bg-white shadow-xs"
                        style={{
                          transform: sharedWalletOn ? 'translateX(22px)' : 'translateX(3px)',
                          transition: 'transform 160ms cubic-bezier(0.23, 1, 0.32, 1)',
                        }}
                      />
                    </button>
                  </div>
                  <div className="mt-2.5 text-[18px] font-semibold tracking-[-0.02em] tabular-nums text-[#1E1D26]">
                    <AnimatedCurrency value={sharedTotal} currency="PHP" masked={masked} />
                  </div>
                  <div className="mt-1 text-[13px] text-[#5B586B]">
                    {sharedWalletOn ? 'Personal Savings shared' : 'Personal Savings private'}
                  </div>
                </div>
              </div>
            </div>

            {/* Compact Mobile/Tablet Summary Row */}
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5 lg:hidden max-w-[650px] mx-auto">
              <div className="rounded-2xl border border-[#2B2166]/[0.08] bg-white px-4 py-3 flex items-center justify-between">
                <div>
                  <div className="text-[13px] text-[#5B586B]">Bills protected</div>
                  <div className="text-[15.5px] font-semibold tabular-nums text-[#1E1D26]">
                    <AnimatedCurrency value={billsProtectedTotal} currency="PHP" masked={masked} />
                  </div>
                </div>
                <span className="text-[13px] font-semibold text-[#5343C0]">
                  {remainingBills.length} due
                </span>
              </div>
              <div className="rounded-2xl border border-[#2B2166]/[0.08] bg-white px-4 py-3 flex items-center justify-between">
                <div>
                  <div className="text-[13px] text-[#5B586B]">Cashback</div>
                  <div className="text-[15.5px] font-semibold tabular-nums text-[#2563EB]">
                    {masked ? '••••' : `+₱${cashbackTotal.toFixed(2)}`}
                  </div>
                </div>
                <Gift className="h-4 w-4 text-[#2563EB]" weight="duotone" />
              </div>
              <div className="rounded-2xl border border-[#2B2166]/[0.08] bg-white px-4 py-3 flex items-center justify-between">
                <div>
                  <div className="text-[13px] text-[#5B586B]">Alex &amp; Sam</div>
                  <div className="text-[15.5px] font-semibold tabular-nums text-[#1E1D26]">
                    <AnimatedCurrency value={sharedTotal} currency="PHP" masked={masked} />
                  </div>
                </div>
                <Users className="h-4 w-4 text-[#5343C0]" weight="duotone" />
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================
         * SECTION 2: APPLE-STYLE STICKY PINNED 3-BEAT SCROLL WALKTHROUGH
         * ================================================================ */}
        <section
          aria-label="How your money works inside Stakd"
          className="border-y border-[#2B2166]/[0.08] bg-gradient-to-b from-white via-[#F5F3FF] to-white"
        >
          <div
            ref={storyContainerRef}
            className="mx-auto max-w-[1120px] px-5 sm:px-8 py-16 sm:py-24"
          >
            <ScrollReveal className="max-w-[580px]">
              <h2 className="font-display text-[26px] sm:text-[36px] font-semibold tracking-[-0.03em] leading-[1.1] text-[#1E1D26]">
                See your whole money picture in one place
              </h2>
              <p className="mt-2.5 text-[15px] leading-[1.58] text-[#5B586B]">
                Scroll through the three steps below and interact with each preview card as you go.
              </p>
            </ScrollReveal>

            {/* Mobile Step Switcher */}
            <div className="mt-6 flex md:hidden items-center gap-2">
              {STORY_BEATS.map((beat) => {
                const active = storyBeat === beat.id;
                return (
                  <button
                    key={beat.id}
                    type="button"
                    onClick={() => handleStepSelect(beat.id)}
                    className={`flex-1 h-[36px] rounded-full text-[13px] font-semibold transition-[background-color,color] duration-150 ${
                      active
                        ? 'bg-[#2B2166] text-white'
                        : 'bg-white border border-[#2B2166]/[0.1] text-[#5B586B]'
                    }`}
                  >
                    Step {beat.id + 1}
                  </button>
                );
              })}
            </div>

            <div className="mt-8 md:mt-12 lg:mt-14 grid grid-cols-1 md:grid-cols-[0.92fr_1.08fr] gap-8 md:gap-10 lg:gap-14 items-start">
              {/* Left Scroll Narrative Beats + Continuous Scroll Progress Rail */}
              <div className="relative flex gap-4 lg:gap-5">
                <div
                  aria-hidden="true"
                  className="hidden md:block relative w-1 shrink-0 rounded-full bg-[#EAE6FF] overflow-hidden my-6"
                >
                  <div
                    ref={storyRailRef}
                    className="h-full w-full origin-top rounded-full bg-gradient-to-b from-[#6355D8] to-[#2B2166]"
                    style={{transform: 'scaleY(0.08)'}}
                  />
                </div>

                <div className="flex-1 space-y-4 md:space-y-6">
                {STORY_BEATS.map((beat) => {
                  const active = storyBeat === beat.id;
                  return (
                    <button
                      key={beat.id}
                      ref={(el) => {
                        stepCardRefs.current[beat.id] = el;
                      }}
                      type="button"
                      onClick={() => handleStepSelect(beat.id)}
                      className={`no-press w-full text-left rounded-3xl p-6 sm:p-7 md:min-h-[340px] lg:min-h-[380px] flex flex-col justify-center transition-[background-color,border-color,opacity,transform] duration-300 border ${
                        active
                          ? 'bg-white border-[#6355D8]/35 shadow-[0_20px_48px_-24px_rgba(43,33,102,0.2)] opacity-100 md:scale-[1.01]'
                          : 'bg-white/45 border-transparent opacity-55 hover:opacity-85 md:scale-[0.985]'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-[13px] font-semibold tabular-nums transition-colors duration-200 ${
                            active ? 'bg-[#2B2166] text-white' : 'bg-[#EAE6FF] text-[#4032A6]'
                          }`}
                        >
                          {beat.id + 1}
                        </span>
                        <span
                          className="h-1 flex-1 max-w-[96px] rounded-full bg-[#EAE6FF] overflow-hidden"
                          aria-hidden="true"
                        >
                          <span
                            ref={(el) => {
                              stepBarRefs.current[beat.id] = el;
                            }}
                            className="block h-full w-full origin-left rounded-full bg-[#6355D8]"
                            style={{
                              transform: active ? 'scaleX(1)' : 'scaleX(0.06)',
                            }}
                          />
                        </span>
                      </div>
                      <h3 className="mt-4 font-display text-[21px] sm:text-[24px] font-semibold tracking-[-0.025em] leading-[1.2] text-[#1E1D26]">
                        {beat.title}
                      </h3>
                      <p className="mt-2.5 text-[15px] leading-[1.58] text-[#5B586B]">
                        {beat.body}
                      </p>
                    </button>
                  );
                })}
                </div>
              </div>

              {/* Right STICKY Pinned Live Stage — stays pinned smoothly while Steps 1-3 glide past! */}
              <div className="md:sticky md:top-24 lg:top-28">
                <div ref={storyStageRef} className="will-change-transform">
                <div className="relative z-30 -mb-1 px-6">
                  <StakdJumpingPuppy
                    behavior="companion"
                    mood={storyBeat === 0 ? 'curious' : storyBeat === 1 ? 'playful' : 'sleepy'}
                    exciteSignal={storyPuppyExcite}
                    reactionText={storyPuppyBubble.text}
                    reactionKey={storyPuppyBubble.key}
                    bounds={[16, 84]}
                  />
                </div>

                <div
                  className="relative overflow-hidden rounded-[28px] border border-[#2B2166]/[0.12] p-6 sm:p-8 shadow-[0_28px_72px_-26px_rgba(43,33,102,0.28)] transition-colors duration-300"
                  style={{
                    background:
                      storyBeat === 2
                        ? '#2B2166'
                        : storyBeat === 1
                          ? '#FFFFFF'
                          : 'linear-gradient(180deg, #EAE6FF 0%, #FFFFFF 58%)',
                    color: storyBeat === 2 ? '#F8F7FC' : '#1E1D26',
                  }}
                >
                  {/* Top Metric Morph */}
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div
                        className={`text-[13.5px] font-medium transition-colors duration-200 ${
                          storyBeat === 2 ? 'text-[#D5CFFF]' : 'text-[#4032A6]'
                        }`}
                      >
                        {displayStoryLabel}
                      </div>
                      <div className="mt-1 flex flex-wrap items-baseline gap-2.5">
                        <span className="text-[34px] sm:text-[40px] font-semibold tracking-[-0.03em] leading-none tabular-nums">
                          {storyBeat === 1 ? '−' : ''}
                          <NumberFlow
                            value={displayStoryMetric}
                            locales="en-US"
                            format={{
                              style: 'currency',
                              currency: 'PHP',
                              currencyDisplay: 'narrowSymbol',
                              maximumFractionDigits: 0,
                            }}
                            transformTiming={HERO_NUMBER_TIMING}
                            spinTiming={HERO_NUMBER_TIMING}
                            className="tabular-nums"
                          />
                        </span>
                        {storyBeat === 0 && storyOverviewMode === 'networth' && (
                          <span className="inline-flex items-center rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[12px] font-semibold tabular-nums text-[#2563EB]">
                            ↗ +8.4% vs last mo
                          </span>
                        )}
                      </div>
                    </div>
                    <span
                      className={`inline-flex h-10 w-10 items-center justify-center rounded-2xl transition-colors duration-200 shrink-0 ${
                        storyBeat === 2
                          ? 'bg-white/15 text-[#D5CFFF]'
                          : 'bg-[#F2F0FE] text-[#5343C0]'
                      }`}
                    >
                      {storyBeat === 0 ? (
                        <Wallet className="h-5 w-5" weight="duotone" />
                      ) : storyBeat === 1 ? (
                        <Zap className="h-5 w-5" weight="duotone" />
                      ) : (
                        <Users className="h-5 w-5" weight="duotone" />
                      )}
                    </span>
                  </div>

                  {/* Dynamic Visual Scene Inside the Pinned Card */}
                  <div className="mt-5 min-h-[214px]">
                    {storyBeat === 0 && (
                      <div
                        key="story-0"
                        className="space-y-3.5"
                        style={{animation: 'stakdFadeSlideUp 320ms cubic-bezier(0.22, 1, 0.36, 1) both'}}
                      >
                        {/* Live Ready Cash / Net Worth Segmented Toggle (mirrors real Stakd Overview) */}
                        <div
                          role="tablist"
                          aria-label="Preview Ready Cash or Net Worth"
                          className="inline-flex rounded-full bg-white/90 p-1 border border-[#2B2166]/[0.1]"
                        >
                          {(
                            [
                              {id: 'cash', label: 'Ready Cash'},
                              {id: 'networth', label: 'Net Worth'},
                            ] as const
                          ).map((mode) => {
                            const active = storyOverviewMode === mode.id;
                            return (
                              <button
                                key={mode.id}
                                type="button"
                                role="tab"
                                aria-selected={active}
                                onClick={() => {
                                  triggerHaptic('selection');
                                  setStoryOverviewMode(mode.id);
                                  exciteStoryPuppy(
                                    mode.id === 'networth' ? 'Net worth up!' : 'Cash ready!'
                                  );
                                }}
                                className={`no-press h-[30px] pointer-coarse:min-h-[38px] rounded-full px-3.5 text-[13px] font-semibold transition-[background-color,color] duration-150 ${
                                  active
                                    ? 'bg-[#2B2166] text-white'
                                    : 'text-[#5B586B] hover:text-[#1E1D26]'
                                }`}
                              >
                                {mode.label}
                              </button>
                            );
                          })}
                        </div>

                        {storyOverviewMode === 'cash' ? (
                          <div className="space-y-3">
                            <div className="rounded-2xl bg-white border border-[#2B2166]/[0.09] p-4 space-y-2.5">
                              <div className="flex items-center justify-between gap-2 text-[13.5px]">
                                <span className="font-semibold text-[#2B2166]">
                                  Safe to spend · ₱24,580
                                </span>
                                <span className="text-[12.5px] font-medium text-[#5B586B]">
                                  until Dec 15
                                </span>
                              </div>
                              <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#EAE6FF] gap-0.5">
                                <div
                                  className="h-full rounded-l-full bg-[#6355D8]"
                                  style={{flexGrow: 20364}}
                                />
                                <div
                                  className="h-full rounded-r-full bg-[#C2B8FF]"
                                  style={{flexGrow: 24580}}
                                />
                              </div>
                              <div className="flex items-center justify-between text-[12.5px] text-[#5B586B] tabular-nums">
                                <span>₱20,364 upcoming bills reserved</span>
                                <span className="font-semibold text-[#4032A6]">4 wallets</span>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2.5">
                              <div className="rounded-2xl bg-[#F8F7FC] border border-[#2B2166]/[0.07] px-3.5 py-2.5 flex items-center justify-between">
                                <span className="text-[13px] font-medium text-[#5B586B]">Local Bank</span>
                                <span className="text-[13.5px] font-semibold tabular-nums text-[#1E1D26]">
                                  ₱28,400
                                </span>
                              </div>
                              <div className="rounded-2xl bg-[#F8F7FC] border border-[#2B2166]/[0.07] px-3.5 py-2.5 flex items-center justify-between">
                                <span className="text-[13px] font-medium text-[#5B586B]">Digital Bank</span>
                                <span className="text-[13.5px] font-semibold tabular-nums text-[#1E1D26]">
                                  ₱16,544
                                </span>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="rounded-2xl bg-white border border-[#2B2166]/[0.09] p-4 space-y-3">
                            <div className="flex items-center justify-between text-[12.5px] text-[#5B586B]">
                              <span className="font-semibold text-[#1E1D26]">6-Month Net Worth</span>
                              <span className="tabular-nums">Assets ₱204.8k · Debt −₱12.4k</span>
                            </div>
                            <div className="flex items-end justify-between gap-2 h-24 pt-2">
                              {NET_WORTH_HISTORY.map((pt, i) => (
                                <div
                                  key={pt.month}
                                  className="flex-1 h-full flex flex-col items-center justify-end gap-1.5"
                                >
                                  <div className="w-full flex-1 flex items-end">
                                    <span
                                      className={`block w-full h-full origin-bottom rounded-t-lg rounded-b-sm transition-[transform,background-color] duration-200 ${
                                        i === NET_WORTH_HISTORY.length - 1
                                          ? 'bg-[#6355D8]'
                                          : 'bg-[#D5CFFF]'
                                      }`}
                                      style={{transform: `scaleY(${pt.ratio})`}}
                                    />
                                  </div>
                                  <span className="text-[11.5px] font-medium text-[#5B586B]">
                                    {pt.month}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {storyBeat === 1 && (
                      <div
                        key="story-1"
                        className="space-y-3"
                        style={{animation: 'stakdFadeSlideUp 320ms cubic-bezier(0.22, 1, 0.36, 1) both'}}
                      >
                        <div
                          role="tablist"
                          aria-label="Preview logging methods"
                          className="inline-flex flex-wrap items-center gap-1.5"
                        >
                          {STORY_LOG_MODES.map((m) => {
                            const active = storyLogMode === m.id;
                            return (
                              <button
                                key={m.id}
                                type="button"
                                role="tab"
                                aria-selected={active}
                                onClick={() => {
                                  triggerHaptic('selection');
                                  setStoryLogMode(m.id);
                                  exciteStoryPuppy(
                                    m.id === 'voice'
                                      ? 'Heard you!'
                                      : m.id === 'routine'
                                        ? '1-tap done!'
                                        : 'Parsed!'
                                  );
                                }}
                                className={`no-press h-[32px] pointer-coarse:min-h-[38px] inline-flex items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold transition-[background-color,color,border-color] duration-150 ${
                                  active
                                    ? 'bg-[#2B2166] text-white'
                                    : 'bg-[#F8F7FC] border border-[#2B2166]/[0.1] text-[#4032A6] hover:bg-[#F2F0FE]'
                                }`}
                              >
                                {m.id === 'type' ? (
                                  <Zap className="h-3.5 w-3.5" weight="duotone" />
                                ) : m.id === 'voice' ? (
                                  <Mic className="h-3.5 w-3.5" weight="duotone" />
                                ) : (
                                  <Play className="h-3 w-3" weight="fill" />
                                )}
                                <span>{m.label}</span>
                              </button>
                            );
                          })}
                        </div>

                        <div className="rounded-2xl border border-[#6355D8]/30 bg-[#F8F7FC] px-4 py-3 flex items-center justify-between gap-3">
                          <span className="inline-flex items-center gap-2 text-[14.5px] font-medium text-[#1E1D26] min-w-0">
                            {storyLogMode === 'voice' ? (
                              <Mic className="h-4 w-4 shrink-0 text-[#5343C0]" weight="duotone" />
                            ) : storyLogMode === 'routine' ? (
                              <Play className="h-3.5 w-3.5 shrink-0 text-[#5343C0]" weight="fill" />
                            ) : (
                              <Zap className="h-4 w-4 shrink-0 text-[#5343C0]" weight="duotone" />
                            )}
                            <span className="truncate">{activeStoryLog.prompt}</span>
                          </span>
                          <span className="rounded-full bg-[#2B2166] px-3 py-1 text-[12px] font-semibold text-white shrink-0">
                            Saved ✓
                          </span>
                        </div>

                        <div
                          key={activeStoryLog.id}
                          style={{animation: 'stakdFadeSlideUp 220ms cubic-bezier(0.22, 1, 0.36, 1) both'}}
                          className="rounded-2xl border border-[#2B2166]/[0.09] bg-white p-4 flex items-center justify-between gap-3 shadow-xs"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <TxGlyph kind={activeStoryLog.icon} />
                            <div className="min-w-0">
                              <div className="text-[14.5px] font-semibold text-[#1E1D26] truncate">
                                {activeStoryLog.title}
                              </div>
                              <div className="text-[13px] text-[#5B586B]">
                                {activeStoryLog.subtitle}
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-[13px] font-semibold text-[#2563EB]">
                              {activeStoryLog.badge}
                            </div>
                            <div className="inline-flex items-center gap-1 text-[12px] text-[#5B586B]">
                              <Receipt className="h-3.5 w-3.5 text-[#5343C0]" weight="duotone" />
                              <span>{activeStoryLog.meta}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {storyBeat === 2 && (
                      <div
                        key="story-2"
                        className="space-y-3"
                        style={{animation: 'stakdFadeSlideUp 320ms cubic-bezier(0.22, 1, 0.36, 1) both'}}
                      >
                        <div
                          role="tablist"
                          aria-label="Preview shared spaces, budgets, and receivables"
                          className="inline-flex flex-wrap items-center gap-1.5"
                        >
                          {(
                            [
                              {id: 'shared', label: 'Shared'},
                              {id: 'plan', label: 'Budgets & Goals'},
                              {id: 'owed', label: 'Owed to you'},
                            ] as const
                          ).map((tab) => {
                            const active = storyPlanTab === tab.id;
                            return (
                              <button
                                key={tab.id}
                                type="button"
                                role="tab"
                                aria-selected={active}
                                onClick={() => {
                                  triggerHaptic('selection');
                                  setStoryPlanTab(tab.id);
                                  exciteStoryPuppy(
                                    tab.id === 'owed'
                                      ? '2 open IOUs'
                                      : tab.id === 'plan'
                                        ? 'On track!'
                                        : 'Household synced'
                                  );
                                }}
                                className={`no-press h-[32px] pointer-coarse:min-h-[38px] rounded-full px-3 text-[13px] font-semibold transition-[background-color,color] duration-150 ${
                                  active
                                    ? 'bg-[#D5CFFF] text-[#2B2166]'
                                    : 'bg-white/[0.1] text-[#EAE6FF] hover:bg-white/[0.16]'
                                }`}
                              >
                                {tab.label}
                              </button>
                            );
                          })}
                        </div>

                        {storyPlanTab === 'shared' && (
                          <div className="space-y-2.5">
                            <div className="rounded-2xl bg-white/[0.1] border border-white/[0.14] p-3.5 flex items-center justify-between gap-3">
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#D5CFFF] text-[#2B2166]">
                                  <Users className="h-4.5 w-4.5" weight="duotone" />
                                </span>
                                <div className="min-w-0">
                                  <div className="text-[14px] font-semibold text-white truncate">
                                    Household Pool · Alex &amp; Sam
                                  </div>
                                  <div className="text-[12.5px] text-[#D5CFFF]">
                                    Shared rent &amp; groceries
                                  </div>
                                </div>
                              </div>
                              <span className="text-[14.5px] font-semibold tabular-nums text-white shrink-0">
                                ₱28,400
                              </span>
                            </div>

                            <div className="rounded-2xl bg-white/[0.06] border border-white/[0.1] p-3.5 flex items-center justify-between gap-3">
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#D5CFFF]">
                                  <Lock className="h-4.5 w-4.5" weight="duotone" />
                                </span>
                                <div className="min-w-0">
                                  <div className="text-[14px] font-semibold text-white truncate">
                                    Personal Savings
                                  </div>
                                  <div className="text-[12.5px] text-[#C2B8FF]">
                                    Visible only to you
                                  </div>
                                </div>
                              </div>
                              <span className="rounded-full bg-white/12 px-3 py-1 text-[12px] font-semibold text-[#EAE6FF] shrink-0">
                                Private
                              </span>
                            </div>
                          </div>
                        )}

                        {storyPlanTab === 'plan' && (
                          <div className="space-y-2.5">
                            <div className="rounded-2xl bg-white/[0.1] border border-white/[0.14] p-3.5 space-y-2">
                              <div className="flex items-center justify-between text-[13.5px]">
                                <span className="inline-flex items-center gap-2 font-semibold text-white">
                                  <Target className="h-4 w-4 text-[#D5CFFF]" weight="duotone" />
                                  <span>Food &amp; Dining budget</span>
                                </span>
                                <span className="tabular-nums text-[#D5CFFF]">₱4,200 / ₱8,000</span>
                              </div>
                              <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                                <div
                                  className="h-full w-full origin-left rounded-full bg-[#D5CFFF]"
                                  style={{transform: 'scaleX(0.525)'}}
                                />
                              </div>
                            </div>

                            <div className="rounded-2xl bg-white/[0.07] border border-white/[0.12] p-3.5 space-y-2">
                              <div className="flex items-center justify-between text-[13.5px]">
                                <span className="inline-flex items-center gap-2 font-semibold text-white">
                                  <PiggyBank className="h-4 w-4 text-[#D5CFFF]" weight="duotone" />
                                  <span>Emergency Fund goal</span>
                                </span>
                                <span className="tabular-nums text-[#D5CFFF]">68% funded</span>
                              </div>
                              <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                                <div
                                  className="h-full w-full origin-left rounded-full bg-[#9B87F5]"
                                  style={{transform: 'scaleX(0.68)'}}
                                />
                              </div>
                            </div>
                          </div>
                        )}

                        {storyPlanTab === 'owed' && (
                          <div className="space-y-2.5">
                            <div className="rounded-2xl bg-white/[0.1] border border-white/[0.14] p-3.5 flex items-center justify-between gap-3">
                              <div>
                                <div className="text-[14px] font-semibold text-white">
                                  Sam · Weekend dinner split
                                </div>
                                <div className="text-[12.5px] text-[#D5CFFF]">
                                  Open IOU · Due Fri
                                </div>
                              </div>
                              <span className="text-[14.5px] font-semibold tabular-nums text-[#D5CFFF]">
                                +₱1,950
                              </span>
                            </div>

                            <div className="rounded-2xl bg-white/[0.07] border border-white/[0.12] p-3.5 flex items-center justify-between gap-3">
                              <div>
                                <div className="text-[14px] font-semibold text-white">
                                  Mika · Concert tickets
                                </div>
                                <div className="text-[12.5px] text-[#C2B8FF]">
                                  Open IOU · 1 tap to settle
                                </div>
                              </div>
                              <span className="text-[14.5px] font-semibold tabular-nums text-[#D5CFFF]">
                                +₱1,500
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================
         * SECTION 2.5: CONTINUOUS OPPOSING TWO-LANE MARQUEE (Pauses on Hover + Faded Edges)
         * ================================================================ */}
        <section
          aria-hidden="true"
          className="stakd-marquee-wrap overflow-hidden border-b border-[#2B2166]/[0.07] bg-[#F2F0FE]/70 py-6 select-none"
        >
          <div
            className="space-y-3"
            style={{
              maskImage:
                'linear-gradient(to right, transparent 0%, black 7%, black 93%, transparent 100%)',
              WebkitMaskImage:
                'linear-gradient(to right, transparent 0%, black 7%, black 93%, transparent 100%)',
            }}
          >
            <div className="stakd-marquee-track stakd-marquee-left flex w-max will-change-transform">
              {[0, 1].map((dup) => (
                <div key={dup} className="flex shrink-0 items-center gap-4 pr-4 whitespace-nowrap">
                  {KINETIC_LANE_TOP.map((label, i) => (
                    <span
                      key={`${dup}-${i}`}
                      className="inline-flex shrink-0 items-center gap-4 whitespace-nowrap font-display text-[17px] sm:text-[19px] font-medium tracking-[-0.025em] text-[#2B2166]/80"
                    >
                      <span>{label}</span>
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#9B87F5]" />
                    </span>
                  ))}
                </div>
              ))}
            </div>

            <div className="stakd-marquee-track stakd-marquee-right flex w-max will-change-transform">
              {[0, 1].map((dup) => (
                <div key={dup} className="flex shrink-0 items-center gap-3 pr-3 whitespace-nowrap">
                  {KINETIC_LANE_BOTTOM.map((label, i) => (
                    <span
                      key={`${dup}-${i}`}
                      className="inline-flex shrink-0 items-center whitespace-nowrap text-[14px] font-medium text-[#5B586B]"
                    >
                      <span className="rounded-full bg-white/85 border border-[#2B2166]/[0.08] px-3.5 py-1">
                        {label}
                      </span>
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ================================================================
         * SECTION 3: TRADEMARK-SAFE INTERACTIVE ACCOUNT COVERAGE RIBBON
         * ================================================================ */}
        <section aria-label="Account types supported" className="bg-white/80 border-b border-[#2B2166]/[0.07]">
          <ScrollReveal className="mx-auto max-w-[1120px] px-5 sm:px-8 py-12 sm:py-16">
            <div className="text-center max-w-[540px] mx-auto">
              <h2 className="font-display text-[22px] sm:text-[26px] font-semibold tracking-[-0.025em] leading-[1.2] text-[#1E1D26]">
                Works with the accounts you already use
              </h2>
              <p className="mt-2 text-[14.5px] text-[#5B586B]">
                You never have to connect a bank login. Select an account type to see how Stakd organizes it.
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Supported account types"
              className="mt-6 flex flex-wrap items-center justify-center gap-2"
            >
              {ACCOUNT_TYPES.map((acct, idx) => {
                const Icon = acct.icon;
                const active = idx === activeAccountIdx;
                return (
                  <button
                    key={acct.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      triggerHaptic('selection');
                      setActiveAccountIdx(idx);
                    }}
                    className={`no-press h-[36px] pointer-coarse:min-h-[42px] inline-flex items-center gap-2 rounded-full px-3.5 text-[13.5px] font-semibold transition-[background-color,color,border-color,transform] duration-150 ${
                      active
                        ? 'bg-[#2B2166] text-white shadow-xs'
                        : 'border border-[#2B2166]/[0.09] bg-[#F8F7FC] text-[#4032A6] hover:bg-[#F2F0FE]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" weight={active ? 'fill' : 'duotone'} />
                    <span className="whitespace-nowrap">{acct.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="mx-auto mt-5 max-w-[680px] min-h-[84px] flex items-center justify-center">
              <div
                key={activeAccountType.id}
                style={{animation: 'stakdFadeSlideUp 220ms cubic-bezier(0.22, 1, 0.36, 1) both'}}
                className="w-full rounded-2xl border border-[#2B2166]/[0.08] bg-[#F8F7FC] px-5 py-4 text-center"
              >
                <div className="text-[15px] font-semibold text-[#1E1D26]">
                  {activeAccountType.headline}
                </div>
                <p className="mt-1 text-[14px] leading-[1.52] text-[#5B586B]">
                  {activeAccountType.detail}
                </p>
              </div>
            </div>
          </ScrollReveal>
        </section>

        {/* ================================================================
         * SECTION 4: SCROLL-REVEALED ASYMMETRIC 4-BEAT INTERACTIVE BENTO
         * ================================================================ */}
        <section
          ref={bentoSectionRef}
          className="mx-auto w-full max-w-[1120px] px-5 sm:px-8 py-16 sm:py-22"
        >
          <ScrollReveal className="max-w-[560px]">
            <h2 className="font-display text-[26px] sm:text-[34px] font-semibold tracking-[-0.03em] leading-[1.12] text-[#1E1D26]">
              Everything you need for daily money check-ins
            </h2>
            <p className="mt-2.5 text-[15px] leading-[1.58] text-[#5B586B]">
              Log fast, watch your spending pace and budgets, split costs with family, and turn on extra modules only when you want them.
            </p>
          </ScrollReveal>

          <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* BENTO 1: Tightened & enriched 3-second logging card (zero empty dark gap) */}
            <ScrollReveal
              delayMs={0}
              offsetY={44}
              className="lg:col-span-5 lg:row-span-2 flex"
            >
              <div
                ref={bentoDarkRef}
                className="w-full rounded-[26px] bg-[#2B2166] text-[#F8F7FC] p-6 sm:p-7 flex flex-col justify-between gap-5 shadow-[0_24px_56px_-26px_rgba(43,33,102,0.45)] will-change-transform"
              >
                <div className="space-y-3.5">
                  <div>
                    <h3 className="font-display text-[22px] sm:text-[24px] font-semibold tracking-[-0.025em] leading-[1.2] text-white">
                      Type how you actually talk
                    </h3>
                    <p className="mt-2 text-[14.5px] leading-[1.56] text-[#D5CFFF]">
                      Enter an amount, store, and wallet in one line, speak with voice entry, or fire a 1-tap routine. Attach receipts and cashback in the same step.
                    </p>
                  </div>

                  {/* Capability pills */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      {label: 'Plain text', icon: Zap},
                      {label: 'Voice entry', icon: Mic},
                      {label: 'Receipts', icon: Receipt},
                      {label: '1-Tap routines', icon: Play},
                    ].map((cap) => {
                      const CapIcon = cap.icon;
                      return (
                        <span
                          key={cap.label}
                          className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.09] border border-white/[0.12] px-2.5 py-1 text-[12px] font-medium text-[#EAE6FF]"
                        >
                          <CapIcon className="h-3 w-3 text-[#D5CFFF]" weight="duotone" />
                          <span>{cap.label}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="rounded-2xl bg-white/[0.09] border border-white/[0.12] px-4 py-3">
                    <div className="flex items-center justify-between gap-2.5 text-[14.5px] font-medium text-white">
                      <span className="inline-flex items-center gap-2.5 min-w-0">
                        <Zap className="h-4 w-4 shrink-0 text-[#D5CFFF]" weight="duotone" />
                        <span className="truncate">{activeParserDemo.prompt}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.12] px-2 py-0.5 text-[11.5px] font-medium text-[#D5CFFF] shrink-0">
                        <Mic className="h-3 w-3" weight="duotone" />
                        <span>or speak</span>
                      </span>
                    </div>
                  </div>

                  <div
                    key={activeParserDemo.id}
                    style={{animation: 'stakdFadeSlideUp 220ms cubic-bezier(0.22, 1, 0.36, 1) both'}}
                    className="rounded-2xl bg-white text-[#1E1D26] p-4 shadow-[0_12px_28px_-14px_rgba(0,0,0,0.35)]"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${activeParserDemo.tint}`}
                        >
                          <activeParserDemo.icon className="h-4.5 w-4.5" weight="duotone" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-[14.5px] font-semibold text-[#1E1D26] truncate">
                            {activeParserDemo.merchant}
                          </div>
                          <div className="text-[13px] text-[#5B586B]">
                            {activeParserDemo.category} · {activeParserDemo.account}
                          </div>
                        </div>
                      </div>
                      <div
                        className={`text-[15.5px] font-semibold tabular-nums shrink-0 ${
                          activeParserDemo.isIncome ? 'text-[#2563EB]' : 'text-[#1E1D26]'
                        }`}
                      >
                        {activeParserDemo.isIncome ? '+' : '−'}
                        <NumberFlow
                          value={activeParserDemo.amount}
                          locales="en-US"
                          format={{
                            style: 'currency',
                            currency: 'PHP',
                            currencyDisplay: 'narrowSymbol',
                            maximumFractionDigits: 0,
                          }}
                          transformTiming={HERO_NUMBER_TIMING}
                          spinTiming={HERO_NUMBER_TIMING}
                          className="tabular-nums"
                        />
                      </div>
                    </div>
                    <div className="mt-3 pt-2.5 border-t border-[#1E1D26]/[0.07] flex items-center justify-between text-[13px]">
                      <span className="inline-flex items-center gap-1.5 text-[#5B586B]">
                        <Receipt className="h-3.5 w-3.5 text-[#5343C0]" weight="duotone" />
                        <span>Receipt &amp; undo ready</span>
                      </span>
                      <span className="font-semibold text-[#2563EB]">{activeParserDemo.note}</span>
                    </div>
                  </div>

                  <div
                    role="tablist"
                    aria-label="Sample quick-entry phrases"
                    className="grid grid-cols-2 gap-2"
                  >
                    {PARSER_DEMOS.map((demo, idx) => {
                      const active = idx === parserIndex;
                      return (
                        <button
                          key={demo.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => {
                            triggerHaptic('selection');
                            setParserIndex(idx);
                          }}
                          className={`h-[36px] pointer-coarse:min-h-[42px] rounded-xl px-3 text-left text-[13px] font-medium transition-[background-color,color,transform] duration-150 ${
                            active
                              ? 'bg-[#D5CFFF] text-[#2B2166] font-semibold'
                              : 'bg-white/[0.08] text-[#EAE6FF] hover:bg-white/[0.14]'
                          }`}
                        >
                          {demo.merchant}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Compact 1-Tap Routines Bar — anchors bottom cleanly */}
                <div className="rounded-2xl bg-white/[0.07] border border-white/[0.1] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-[12.5px] text-[#D5CFFF]">
                    <span className="font-semibold text-white">1-Tap routines</span>
                    <span>Save repeat entries in one tap</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      {label: 'Coffee · ₱180', idx: 0},
                      {label: 'Commute · ₱450', idx: 1},
                    ].map((rt) => (
                      <button
                        key={rt.label}
                        type="button"
                        onClick={() => {
                          triggerHaptic('selection');
                          setParserIndex(rt.idx);
                        }}
                        className="h-[34px] pointer-coarse:min-h-[40px] rounded-xl bg-white/[0.1] hover:bg-white/[0.18] px-3 flex items-center justify-between gap-2 text-[12.5px] font-semibold text-white transition-colors duration-150"
                      >
                        <span className="truncate">{rt.label}</span>
                        <Play className="h-3 w-3 shrink-0 text-[#D5CFFF]" weight="fill" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </ScrollReveal>

            {/* BENTO 2: Spending Pace + Budgets & Goals */}
            <ScrollReveal delayMs={90} offsetY={40} className="lg:col-span-7 flex">
              <div className="w-full rounded-[26px] border border-[#2B2166]/[0.09] bg-white p-6 sm:p-7 flex flex-col justify-between gap-5 shadow-[0_2px_10px_-4px_rgba(43,33,102,0.08)]">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="max-w-[44ch]">
                    <h3 className="font-display text-[21px] sm:text-[23px] font-semibold tracking-[-0.025em] leading-[1.2] text-[#1E1D26]">
                      Track daily pace, budgets, and goals
                    </h3>
                    <p className="mt-1.5 text-[14.5px] leading-[1.56] text-[#5B586B]">
                      Select any day to inspect what you spent. Simple shapes flag days under, near, or over pace beside your active budgets and savings goals.
                    </p>
                  </div>
                  <Calendar className="h-5.5 w-5.5 text-[#5343C0] shrink-0" weight="duotone" />
                </div>

                <div className="space-y-3.5">
                  <div className="grid grid-cols-7 gap-2" role="tablist" aria-label="Weekly spending pace">
                    {PACE_DAYS.map((item, idx) => {
                      const selected = idx === selectedDayIndex;
                      return (
                        <button
                          key={item.day}
                          type="button"
                          role="tab"
                          aria-selected={selected}
                          onClick={() => {
                            triggerHaptic('selection');
                            setSelectedDayIndex(idx);
                          }}
                          className={`no-press rounded-2xl py-2.5 px-1 flex flex-col items-center gap-1.5 border transition-[background-color,border-color,transform] duration-150 ${
                            selected
                              ? 'border-[#6355D8] bg-[#F2F0FE] -translate-y-0.5'
                              : 'border-[#1E1D26]/[0.07] bg-[#F8F7FC] hover:bg-[#F2F0FE]/60'
                          }`}
                        >
                          <span className="text-[12.5px] font-medium text-[#5B586B]">{item.day}</span>
                          <span className="text-[14.5px] font-semibold tabular-nums text-[#1E1D26]">
                            {item.date}
                          </span>
                          <span aria-hidden="true" className="h-3 flex items-center justify-center">
                            {item.pace === 'under' && (
                              <span className="h-2.5 w-2.5 rounded-full border-[1.75px] border-[#2563EB]" />
                            )}
                            {item.pace === 'near' && (
                              <span className="h-2.5 w-2.5 rounded-full bg-[#6355D8]" />
                            )}
                            {item.pace === 'over' && (
                              <span className="h-2.5 w-2.5 rotate-45 bg-[#DC4C4C]" />
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="pt-2.5 border-t border-[#1E1D26]/[0.07] min-h-[28px]">
                    <div
                      key={activePaceDay.day}
                      style={{animation: 'stakdFadeSlideUp 180ms cubic-bezier(0.22, 1, 0.36, 1) both'}}
                      className="flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="text-[14px] text-[#5B586B]">
                        <span className="font-semibold text-[#1E1D26]">
                          {activePaceDay.day} Dec {activePaceDay.date}:
                        </span>{' '}
                        {activePaceDay.note}
                      </div>
                      <div className="text-[15.5px] font-semibold tabular-nums text-[#1E1D26]">
                        −₱{activePaceDay.amount.toLocaleString('en-US')}
                      </div>
                    </div>
                  </div>

                  {/* Compact Budgets & Goals Strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    <div className="rounded-2xl bg-[#F8F7FC] border border-[#2B2166]/[0.07] px-3.5 py-2.5 space-y-1.5">
                      <div className="flex items-center justify-between text-[12.5px]">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#1E1D26]">
                          <Target className="h-3.5 w-3.5 text-[#5343C0]" weight="duotone" />
                          <span>Food budget</span>
                        </span>
                        <span className="tabular-nums text-[#5B586B]">₱4,200 / ₱8,000</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EAE6FF]">
                        <div
                          className="h-full w-full origin-left rounded-full bg-[#6355D8]"
                          style={{transform: 'scaleX(0.525)'}}
                        />
                      </div>
                    </div>
                    <div className="rounded-2xl bg-[#F8F7FC] border border-[#2B2166]/[0.07] px-3.5 py-2.5 space-y-1.5">
                      <div className="flex items-center justify-between text-[12.5px]">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#1E1D26]">
                          <PiggyBank className="h-3.5 w-3.5 text-[#2563EB]" weight="duotone" />
                          <span>Emergency goal</span>
                        </span>
                        <span className="tabular-nums font-semibold text-[#2563EB]">68%</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EAE6FF]">
                        <div
                          className="h-full w-full origin-left rounded-full bg-[#2563EB]"
                          style={{transform: 'scaleX(0.68)'}}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </ScrollReveal>

            {/* BENTO 3: Shared Spaces + Owed to You */}
            <ScrollReveal delayMs={150} offsetY={36} className="lg:col-span-4 flex">
              <div className="w-full rounded-[26px] border border-[#2B2166]/[0.09] bg-[#F2F0FE] p-6 flex flex-col justify-between gap-5">
                <div>
                  <h3 className="font-display text-[20px] font-semibold tracking-[-0.025em] leading-[1.2] text-[#1E1D26]">
                    Share spaces and track who owes you
                  </h3>
                  <p className="mt-1.5 text-[14.5px] leading-[1.56] text-[#5B586B]">
                    Flip between personal wallets, a shared household space, and open IOUs from friends without mixing totals.
                  </p>
                </div>

                <div className="space-y-3">
                  <div
                    role="tablist"
                    aria-label="Space and receivables preview switcher"
                    className="inline-flex w-full rounded-full bg-white p-1 border border-[#2B2166]/[0.08]"
                  >
                    {(
                      [
                        {id: 'personal', label: 'Personal'},
                        {id: 'shared', label: 'Household'},
                        {id: 'owed', label: 'Owed'},
                      ] as const
                    ).map((item) => {
                      const active = spacePreview === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => {
                            triggerHaptic('selection');
                            setSpacePreview(item.id);
                          }}
                          className={`no-press flex-1 h-[32px] pointer-coarse:min-h-[38px] rounded-full text-[13px] font-semibold transition-[background-color,color] duration-150 ${
                            active ? 'bg-[#2B2166] text-white' : 'text-[#5B586B] hover:text-[#1E1D26]'
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="rounded-2xl bg-white px-4 py-3 flex items-center justify-between border border-[#2B2166]/[0.07]">
                    <div>
                      <div className="text-[14px] font-semibold text-[#1E1D26]">
                        {spacePreview === 'personal'
                          ? 'My Wallets'
                          : spacePreview === 'shared'
                            ? 'Alex & Sam Pool'
                            : 'Owed to you'}
                      </div>
                      <div className="text-[13px] text-[#5B586B]">
                        {spacePreview === 'personal'
                          ? 'Private to you'
                          : spacePreview === 'shared'
                            ? '2 shared accounts'
                            : '2 open IOUs'}
                      </div>
                    </div>
                    <div
                      className={`text-[15.5px] font-semibold tabular-nums ${
                        spacePreview === 'owed' ? 'text-[#2563EB]' : 'text-[#1E1D26]'
                      }`}
                    >
                      {spacePreview === 'owed' ? '+' : ''}
                      <NumberFlow
                        value={
                          spacePreview === 'personal'
                            ? 73080
                            : spacePreview === 'shared'
                              ? 28400
                              : 3450
                        }
                        locales="en-US"
                        format={{
                          style: 'currency',
                          currency: 'PHP',
                          currencyDisplay: 'narrowSymbol',
                          maximumFractionDigits: 0,
                        }}
                        transformTiming={HERO_NUMBER_TIMING}
                        spinTiming={HERO_NUMBER_TIMING}
                        className="tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </ScrollReveal>

            {/* BENTO 4: Optional Track More Modules (Stocks, Crypto, Cards & Loans — no stale USD Forex) */}
            <ScrollReveal delayMs={200} offsetY={36} className="lg:col-span-3 flex">
              <div className="w-full rounded-[26px] border border-[#2B2166]/[0.09] bg-white p-6 flex flex-col justify-between gap-5 shadow-[0_2px_10px_-4px_rgba(43,33,102,0.08)]">
                <div>
                  <h3 className="font-display text-[20px] font-semibold tracking-[-0.025em] leading-[1.2] text-[#1E1D26]">
                    Add more only when you need it
                  </h3>
                  <p className="mt-1.5 text-[14.5px] leading-[1.56] text-[#5B586B]">
                    Turn on stocks, crypto, credit cards, loans, or insurance later. Keep everything else tucked away.
                  </p>
                </div>

                <div className="space-y-3">
                  <div className="text-[21px] font-semibold tracking-[-0.025em] tabular-nums text-[#1E1D26]">
                    <AnimatedCurrency value={savingsTotal} currency="PHP" masked={masked} />
                  </div>
                  <div className="space-y-1.5">
                    {(
                      [
                        {key: 'stocks', label: 'Stocks', delta: '+₱64.5k', icon: TrendingUp},
                        {key: 'crypto', label: 'Crypto', delta: '+₱28.4k', icon: Bitcoin},
                        {key: 'cards', label: 'Cards & Loans', delta: '−₱18.6k', icon: CreditCard},
                      ] as const
                    ).map((mod) => {
                      const Icon = mod.icon;
                      const on = modules[mod.key];
                      return (
                        <button
                          key={mod.key}
                          type="button"
                          aria-pressed={on}
                          onClick={() => {
                            triggerHaptic('selection');
                            setModules((prev) => ({...prev, [mod.key]: !prev[mod.key]}));
                          }}
                          className={`w-full h-[34px] pointer-coarse:min-h-[40px] rounded-xl px-3 flex items-center justify-between gap-2 text-[13px] font-medium transition-[background-color,color] duration-150 ${
                            on
                              ? 'bg-[#EAE6FF] text-[#2B2166] font-semibold'
                              : 'bg-[#F8F7FC] text-[#5B586B] hover:bg-[#F2F0FE]'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <Icon className="h-3.5 w-3.5 shrink-0" weight={on ? 'duotone' : 'regular'} />
                            <span className="truncate">{mod.label}</span>
                          </span>
                          <span className="tabular-nums shrink-0">{mod.delta}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* ================================================================
         * SECTION 5: RAZOR-SHARP CLOSING CTA BAND (Aligned with Pass 4E)
         * ================================================================ */}
        <section className="mx-auto w-full max-w-[1120px] px-5 sm:px-8 pb-16 sm:pb-20">
          <ScrollReveal offsetY={26} scaleFrom={0.98}>
            <div className="rounded-[26px] bg-[#EAE6FF] border border-[#2B2166]/[0.08] px-6 sm:px-10 py-9 sm:py-11 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="max-w-[50ch]">
                <h2 className="font-display text-[24px] sm:text-[30px] font-semibold tracking-[-0.03em] leading-[1.15] text-[#1E1D26]">
                  Ready to try Stakd?
                </h2>
                <p className="mt-1.5 text-[14.5px] leading-[1.55] text-[#4032A6]">
                  Sign in with Google for automatic cloud sync across devices, or explore the live demo first. Delete your account anytime to permanently erase all data and receipts.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={onGoSignIn}
                  className="btn-primary h-[44px] inline-flex items-center justify-center rounded-full px-6 text-[14.5px] font-semibold"
                >
                  Start free
                </button>
                <button
                  type="button"
                  onClick={onExploreDemo}
                  className="h-[44px] inline-flex items-center justify-center rounded-full border border-[#2B2166]/[0.16] bg-white px-5 text-[14px] font-semibold text-[#2B2166] hover:border-[#5343C0]/45 hover:bg-[#F8F7FC] transition-[border-color,background-color,transform] duration-150"
                >
                  Explore live demo
                </button>
              </div>
            </div>
          </ScrollReveal>
        </section>
      </main>

      {/* Quiet Minimal Footer */}
      <footer className="relative z-10 border-t border-[#1E1D26]/[0.07] pb-safe">
        <div className="mx-auto max-w-[1120px] px-5 sm:px-8 py-7 space-y-3 text-[13.5px] text-[#5B586B]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <StakdMark className="h-5 w-5" />
              <span className="font-display font-semibold text-[#1E1D26]">stakd</span>
            </div>
            <nav aria-label="Footer links" className="flex items-center gap-5">
              <button
                type="button"
                onClick={() => onOpenLegal('privacy')}
                className="min-h-[36px] sm:min-h-0 hover:text-[#1E1D26] transition-colors duration-150"
              >
                Privacy
              </button>
              <button
                type="button"
                onClick={() => onOpenLegal('terms')}
                className="min-h-[36px] sm:min-h-0 hover:text-[#1E1D26] transition-colors duration-150"
              >
                Terms
              </button>
              <button
                type="button"
                onClick={onOpenContact}
                className="min-h-[36px] sm:min-h-0 hover:text-[#1E1D26] transition-colors duration-150"
              >
                Contact
              </button>
            </nav>
          </div>
          <p className="text-[13px] text-[#686578]">
            Personal budgeting tool only. Exchange rates by{' '}
            <a
              href="https://www.exchangerate-api.com"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-[#1E1D26]"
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
 * PAGE 2: SIGN-IN PAGE (Framed 50/50 Split Passbook + Tactile 3D Puppy Desk)
 * ============================================================================ */

const SignInPage: React.FC<{
  onBackHero: () => void;
  onExploreDemo: () => void;
  onOpenLegal: (tab: LegalDocTab) => void;
}> = ({onBackHero, onExploreDemo, onOpenLegal}) => {
  const prefersReduced = useReducedMotion();
  const {
    pendingInvite,
    authError: contextAuthError,
    signInWithGoogle,
    signInWithGoogleToken,
    signInWithMagicLink,
  } = useFinance();

  const [mounted, setMounted] = useState(false);
  const [email, setEmail] = useState('');
  const [localError, setLocalError] = useState('');
  const [sendingLink, setSendingLink] = useState(false);
  const [sentEmail, setSentEmail] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [previewMasked, setPreviewMasked] = useState(false);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [mobilePrivacyOpen, setMobilePrivacyOpen] = useState(false);
  const [puppyExcite, setPuppyExcite] = useState(0);
  const [puppyReaction, setPuppyReaction] = useState<{text: string; key: number}>({
    text: '',
    key: 0,
  });

  const emailRef = useRef<HTMLInputElement | null>(null);
  const deskCardRef = useRef<HTMLDivElement | null>(null);
  const deskSheenRef = useRef<HTMLDivElement | null>(null);
  const focusedOnceRef = useRef(false);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const excitePuppy = useCallback((text: string) => {
    setPuppyExcite((n) => n + 1);
    setPuppyReaction((prev) => ({text, key: prev.key + 1}));
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setInterval(() => {
      setCooldown((c) => (c <= 1 ? 0 : c - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldown]);

  const combinedError = localError || contextAuthError || '';
  const greetingName = useMemo(() => getEmailGreetingName(email), [email]);

  const handleDeskPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    if (deskCardRef.current) {
      deskCardRef.current.style.transform = `perspective(900px) rotateX(${(-ny * 5.5).toFixed(2)}deg) rotateY(${(nx * 6.5).toFixed(2)}deg) translate3d(0, -2px, 0)`;
    }
    if (deskSheenRef.current) {
      const sx = e.clientX - rect.left - 140;
      const sy = e.clientY - rect.top - 140;
      deskSheenRef.current.style.opacity = '1';
      deskSheenRef.current.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
    }
  };

  const handleDeskPointerLeave = () => {
    if (deskCardRef.current) {
      deskCardRef.current.style.transform =
        'perspective(900px) rotateX(0deg) rotateY(0deg) translate3d(0, 0, 0)';
    }
    if (deskSheenRef.current) {
      deskSheenRef.current.style.opacity = '0';
    }
  };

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
        setLocalError(
          result.error || 'Unable to send the sign-in link. Check your connection and try again.'
        );
        return;
      }
      triggerHaptic('success');
      setSentEmail(cleaned);
      setCooldown(RESEND_COOLDOWN_SECONDS);
      excitePuppy('Check your inbox!');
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

  return (
    <div
      style={{colorScheme: 'light'}}
      className="min-h-[100svh] flex flex-col bg-[#F2F0FE] text-[#1E1D26] selection:bg-[#D5CFFF] selection:text-[#2B2166]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(76% 58% at 50% 0%, rgba(255, 255, 255, 0.82) 0%, rgba(242, 240, 254, 0) 100%)',
        }}
      />

      {/* Quiet Top Bar */}
      <header className="relative z-20 w-full pt-safe">
        <div className="mx-auto max-w-[1040px] px-5 sm:px-8 h-18 sm:h-20 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackHero}
            className="inline-flex h-[38px] pointer-coarse:min-h-[44px] items-center gap-2 rounded-full px-3 -ml-3 text-[13.5px] font-semibold text-[#2B2166] hover:bg-white/80 hover:text-[#1E1D26] transition-[background-color,color,transform] duration-150"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to stakd</span>
          </button>

          <button
            type="button"
            onClick={onBackHero}
            className="inline-flex items-center gap-2 rounded-xl focus-visible:outline-none"
            aria-label="Return to stakd home"
          >
            <StakdMark className="h-7 w-7" />
            <span className="font-display text-[19px] font-semibold tracking-[-0.03em] text-[#1E1D26]">
              stakd
            </span>
          </button>
        </div>
      </header>

      {/* Main Framed 50/50 Split Passbook Container */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-5 pt-2 pb-14 pb-safe">
        <div className="w-full max-w-[440px] md:max-w-[900px]">
          <div className="md:hidden relative z-20 -mb-1 px-4">
            <StakdJumpingPuppy
              behavior="perch"
              exciteSignal={puppyExcite}
              reactionText={puppyReaction.text}
              reactionKey={puppyReaction.key}
              bounds={[18, 82]}
            />
          </div>

          <div
            className="overflow-hidden rounded-[26px] border border-[#2B2166]/[0.1] bg-white shadow-[0_26px_68px_-26px_rgba(32,24,78,0.22)] grid grid-cols-1 md:grid-cols-[1.02fr_0.98fr]"
            style={{
              opacity: mounted ? 1 : 0,
              transform: mounted ? 'none' : 'translate3d(0, 18px, 0) scale(0.98)',
              transition:
                'transform 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 320ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            {/* LEFT PANE: Fast, Clean Authentication Form */}
            <div className="px-6 py-8 sm:px-10 sm:py-10 flex flex-col justify-center">
              <AnimatePresence mode="popLayout" initial={false}>
                {sentEmail ? (
                  <motion.div
                    key="sent"
                    data-magic-link-sent
                    initial={blurInitial}
                    animate={{...blurAnimate, transition: enterTransition}}
                    exit={{...blurExit, transition: exitTransition}}
                    className="space-y-5 text-center py-3"
                  >
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
                      <CheckCircle2 className="h-6 w-6" weight="duotone" />
                    </div>

                    <div className="space-y-1.5">
                      <h1 className="font-display text-[25px] font-semibold tracking-[-0.03em] leading-[1.12] text-[#1E1D26]">
                        Check your inbox
                      </h1>
                      <p className="text-[14.5px] leading-[1.55] text-[#5B586B]">
                        We sent a sign-in link to{' '}
                        <span className="font-semibold text-[#1E1D26] break-all">{sentEmail}</span>.
                        Open it on this device to continue.
                      </p>
                    </div>

                    {combinedError && (
                      <div
                        role="alert"
                        data-auth-error
                        className="flex items-start gap-2 rounded-2xl border border-[#DC4C4C]/30 bg-[#FEF2F2] px-3.5 py-2.5 text-left text-[13.5px] font-medium text-[#A62938]"
                      >
                        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{combinedError}</span>
                      </div>
                    )}

                    <div className="space-y-2 pt-1">
                      <button
                        type="button"
                        data-resend-link-btn
                        disabled={cooldown > 0 || sendingLink}
                        onClick={handleResend}
                        className="btn-primary w-full h-[44px] inline-flex items-center justify-center gap-2 rounded-full px-5 text-[14px] font-semibold tabular-nums"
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
                        className="w-full min-h-[38px] text-[13.5px] font-medium text-[#5B586B] hover:text-[#1E1D26] transition-colors duration-150"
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
                    className="space-y-5"
                  >
                    <div className="space-y-1.5">
                      <h1 className="font-display text-[26px] font-semibold tracking-[-0.03em] leading-[1.12] text-[#1E1D26]">
                        Open your stack
                      </h1>
                      <p className="text-[14.5px] text-[#5B586B]">
                        Pick up where you left off on any device.
                      </p>

                      {pendingInvite && (
                        <div className="pt-1.5">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAE6FF] px-3 py-1 text-[13px] font-semibold text-[#4032A6]">
                            <Users className="h-3.5 w-3.5 shrink-0" weight="duotone" />
                            <span>Shared space invite ready after sign-in</span>
                          </span>
                        </div>
                      )}
                    </div>

                    <GoogleSignInButton
                      isDark={false}
                      disabled={sendingLink}
                      onCredential={signInWithGoogleToken}
                      onFallbackOAuth={signInWithGoogle}
                      onError={setLocalError}
                    />

                    <button
                      type="button"
                      data-signin-demo-btn
                      onClick={onExploreDemo}
                      className="w-full h-[44px] inline-flex items-center justify-center rounded-full border border-[#2B2166]/[0.14] bg-[#F8F7FC] px-5 text-[14px] font-semibold text-[#2B2166] hover:border-[#5343C0]/40 hover:bg-[#F2F0FE] transition-[border-color,background-color,transform] duration-150"
                    >
                      Explore live demo
                    </button>

                    <p
                      data-signin-trust-line
                      className="text-center text-[12px] leading-[1.48] text-[#686578]"
                    >
                      Automatic cloud sync across devices. Delete your account anytime to permanently erase all data and receipts.
                    </p>

                    <div className="relative flex items-center" aria-hidden="true">
                      <div className="flex-1 border-t border-[#1E1D26]/[0.09]" />
                      <span className="px-3 text-[13px] text-[#686578]">or</span>
                      <div className="flex-1 border-t border-[#1E1D26]/[0.09]" />
                    </div>

                    <form onSubmit={handleSubmit} noValidate className="space-y-2.5">
                      <div>
                        <label
                          htmlFor="passbook-email"
                          className="block text-[13.5px] font-medium text-[#1E1D26] mb-1.5"
                        >
                          Email address
                        </label>
                        <div className="relative">
                          <Mail
                            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#686578]"
                            aria-hidden="true"
                          />
                          <input
                            ref={emailRef}
                            id="passbook-email"
                            name="email"
                            type="email"
                            autoComplete="username"
                            autoCapitalize="none"
                            autoCorrect="off"
                            spellCheck={false}
                            enterKeyHint="send"
                            aria-invalid={Boolean(combinedError)}
                            aria-describedby={combinedError ? 'passbook-email-error' : undefined}
                            value={email}
                            disabled={sendingLink}
                            onFocus={() => {
                              if (!focusedOnceRef.current) {
                                focusedOnceRef.current = true;
                                excitePuppy('Ready to send!');
                              }
                            }}
                            onChange={(e) => {
                              setEmail(e.target.value);
                              if (localError) setLocalError('');
                            }}
                            placeholder="you@example.com"
                            className={`w-full min-h-[44px] rounded-2xl border pl-10 pr-4 text-base sm:text-[14.5px] text-[#1E1D26] placeholder:text-[#686578] caret-[#5343C0] focus:outline-none focus:ring-2 transition-[border-color,background-color] duration-150 ${
                              combinedError
                                ? 'border-[#DC4C4C] bg-[#FEF2F2] focus:border-[#DC4C4C] focus:ring-[#DC4C4C]/20'
                                : 'border-[#1E1D26]/[0.15] bg-[#F8F7FC] focus:border-[#6355D8] focus:bg-white focus:ring-[#6355D8]/20'
                            }`}
                          />
                        </div>

                        <div className="min-h-[24px] pt-1.5">
                          <p
                            id="passbook-email-error"
                            role="alert"
                            aria-live="polite"
                            data-auth-error
                            className={`flex items-center gap-1.5 text-[13px] leading-tight font-medium text-[#A62938] transition-opacity duration-150 ${
                              combinedError ? 'opacity-100' : 'opacity-0'
                            }`}
                          >
                            {combinedError ? (
                              <>
                                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                                <span>{combinedError}</span>
                              </>
                            ) : (
                              '\u00A0'
                            )}
                          </p>
                        </div>
                      </div>

                      <button
                        type="submit"
                        data-magic-link-submit
                        disabled={sendingLink}
                        className="btn-primary w-full h-[44px] inline-flex items-center justify-center gap-2 rounded-full px-5 text-[14.5px] font-semibold"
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

            {/* RIGHT PANE: Flush Soft Lilac Puppy Desk with Cursor Sheen + 3D Flippable Passbook */}
            <div
              onPointerMove={handleDeskPointerMove}
              onPointerLeave={handleDeskPointerLeave}
              className="relative overflow-hidden hidden md:flex flex-col justify-between bg-gradient-to-b from-[#EAE6FF] via-[#F2F0FE] to-[#F8F7FC] border-l border-[#2B2166]/[0.08] p-8 lg:p-9"
            >
              <div
                ref={deskSheenRef}
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-0 z-0 h-[280px] w-[280px] rounded-full opacity-0 transition-opacity duration-300"
                style={{
                  background:
                    'radial-gradient(circle, rgba(255, 255, 255, 0.72) 0%, rgba(255, 255, 255, 0) 68%)',
                }}
              />

              <div className="relative z-10 flex items-center justify-between gap-3">
                <div>
                  <div className="font-display text-[17px] font-semibold tracking-[-0.02em] text-[#2B2166]">
                    {sentEmail
                      ? 'Waiting for your link'
                      : greetingName
                        ? `${greetingName}'s stack`
                        : 'Your Stakd passbook'}
                  </div>
                  <div className="text-[13px] text-[#5B586B]">
                    {sentEmail
                      ? 'Your wallets will sync as soon as you open it.'
                      : 'Select the puppy for a trick, or flip the card.'}
                  </div>
                </div>
                <Tooltip label={cardFlipped ? 'Flip to balance preview' : 'Flip card for privacy details'}>
                  <button
                    type="button"
                    aria-pressed={cardFlipped}
                    onClick={() => {
                      triggerHaptic('selection');
                      setCardFlipped((f) => {
                        const next = !f;
                        excitePuppy(next ? 'Private by design!' : 'Ready to stack!');
                        return next;
                      });
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/85 px-3 text-[12.5px] font-semibold text-[#4032A6] border border-[#2B2166]/[0.1] hover:bg-white transition-colors duration-150 shrink-0"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" weight="duotone" />
                    <span>{cardFlipped ? 'Front' : 'Flip'}</span>
                  </button>
                </Tooltip>
              </div>

              <div
                ref={deskCardRef}
                className="relative z-10 mt-10 mb-5"
                style={{
                  transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                  transformStyle: 'preserve-3d',
                }}
              >
                <div className="relative z-20 -mb-1 px-3">
                  <StakdJumpingPuppy
                    behavior="perch"
                    exciteSignal={puppyExcite}
                    reactionText={puppyReaction.text}
                    reactionKey={puppyReaction.key}
                    bounds={[16, 84]}
                  />
                </div>

                {/* 3D Flippable Stakd Passbook Container */}
                <div style={{perspective: '1100px'}} className="relative z-10">
                  <div
                    className="relative grid"
                    style={{
                      transformStyle: 'preserve-3d',
                      transform: cardFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
                      transition: 'transform 540ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  >
                    {/* FRONT FACE: Live Safe-to-Spend Passbook */}
                    <div
                      style={{gridArea: '1 / 1', backfaceVisibility: 'hidden'}}
                      className="rounded-2xl border border-[#2B2166]/[0.1] bg-white p-5 shadow-[0_18px_40px_-20px_rgba(43,33,102,0.26)]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-[13px] font-medium text-[#5B586B]">Safe to spend</div>
                          <div className="mt-0.5 text-[26px] font-semibold tracking-[-0.03em] leading-tight tabular-nums text-[#1E1D26]">
                            <AnimatedCurrency
                              value={BASE_SAFE_TO_SPEND}
                              currency="PHP"
                              masked={previewMasked}
                            />
                          </div>
                        </div>
                        <Tooltip label={previewMasked ? 'Show preview balance' : 'Hide preview balance'}>
                          <button
                            type="button"
                            aria-label={previewMasked ? 'Show preview balance' : 'Hide preview balance'}
                            onClick={() => {
                              triggerHaptic('selection');
                              setPreviewMasked((m) => {
                                const next = !m;
                                excitePuppy(next ? 'Hidden!' : 'Peek!');
                                return next;
                              });
                            }}
                            className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F2F0FE] text-[#4032A6] hover:bg-[#EAE6FF] transition-colors duration-150"
                          >
                            {previewMasked ? (
                              <EyeOff className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </button>
                        </Tooltip>
                      </div>

                      <div className="mt-4 pt-3.5 border-t border-[#1E1D26]/[0.07] space-y-2.5 text-[13.5px]">
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-2 text-[#5B586B]">
                            <Wallet className="h-4 w-4 text-[#5343C0]" weight="duotone" />
                            <span>3 bills set aside</span>
                          </span>
                          <span className="font-semibold tabular-nums text-[#1E1D26]">
                            {previewMasked ? '••••' : '₱20,364'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-2 text-[#5B586B]">
                            <Users className="h-4 w-4 text-[#5343C0]" weight="duotone" />
                            <span>Shared space</span>
                          </span>
                          <span className="font-semibold text-[#5343C0]">Ready</span>
                        </div>
                      </div>

                      <div className="mt-4 pt-3.5 border-t border-[#1E1D26]/[0.07] flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          {SIGNIN_ACCOUNT_BADGES.map((item) => {
                            const Icon = item.icon;
                            return (
                              <Tooltip key={item.label} label={item.label}>
                                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#F2F0FE] text-[#4032A6]">
                                  <Icon className="h-3.5 w-3.5" weight="duotone" />
                                </span>
                              </Tooltip>
                            );
                          })}
                        </div>
                        <span className="inline-flex items-center gap-1 text-[13px] font-medium text-[#5B586B]">
                          <Check className="h-3.5 w-3.5 text-[#5343C0]" weight="bold" />
                          <span>Cloud synced</span>
                        </span>
                      </div>
                    </div>

                    {/* BACK FACE: Deep Violet Privacy & Ownership Passbook Back */}
                    <div
                      style={{
                        gridArea: '1 / 1',
                        backfaceVisibility: 'hidden',
                        transform: 'rotateY(180deg)',
                      }}
                      className="rounded-2xl border border-[#2B2166]/30 bg-[#2B2166] text-[#F8F7FC] p-5 shadow-[0_20px_44px_-18px_rgba(43,33,102,0.45)] flex flex-col justify-between overflow-hidden"
                    >
                      {/* Holographic Soft Lilac Magnetic Stripe */}
                      <div
                        aria-hidden="true"
                        className="-mx-5 -mt-1 mb-3 h-7 w-[calc(100%+2.5rem)]"
                        style={{
                          background:
                            'linear-gradient(105deg, rgba(213,207,255,0.18) 0%, rgba(155,135,245,0.42) 48%, rgba(213,207,255,0.14) 100%)',
                        }}
                      />

                      <div className="space-y-2 text-[13px]">
                        <div className="font-display text-[15px] font-semibold text-white">
                          Your money data stays yours
                        </div>
                        <ul className="space-y-1.5 text-[#D5CFFF]">
                          <li className="flex items-center gap-2">
                            <Check className="h-3.5 w-3.5 shrink-0 text-[#C2B8FF]" weight="bold" />
                            <span>Never asks for bank passwords</span>
                          </li>
                          <li className="flex items-center gap-2">
                            <Check className="h-3.5 w-3.5 shrink-0 text-[#C2B8FF]" weight="bold" />
                            <span>Automatic cloud sync across devices</span>
                          </li>
                          <li className="flex items-center gap-2">
                            <Check className="h-3.5 w-3.5 shrink-0 text-[#C2B8FF]" weight="bold" />
                            <span>Export CSV/JSON or permanently delete account anytime</span>
                          </li>
                        </ul>
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-white/15 flex items-center justify-between text-[12.5px] text-[#C2B8FF]">
                        <span>Stakd Privacy Guarantee</span>
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic('selection');
                            setCardFlipped(false);
                            excitePuppy('Ready to stack!');
                          }}
                          className="font-semibold text-white underline underline-offset-2"
                        >
                          Flip back
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <p className="relative z-10 text-[13px] leading-[1.52] text-[#5B586B]">
                Sign in with Google or an email link for automatic cloud sync across devices, or explore the live demo first.
              </p>
            </div>
          </div>

          {/* Mobile-only expandable Privacy Guarantee (mirrors desktop 3D Passbook back face) */}
          <div className="md:hidden mt-4 rounded-2xl border border-[#2B2166]/[0.1] bg-white/85 overflow-hidden">
            <button
              type="button"
              aria-expanded={mobilePrivacyOpen}
              onClick={() => {
                triggerHaptic('selection');
                setMobilePrivacyOpen((open) => {
                  const next = !open;
                  if (next) excitePuppy('Private by design!');
                  return next;
                });
              }}
              className="w-full min-h-[44px] px-4 py-2.5 flex items-center justify-between gap-3 text-left text-[13.5px] font-semibold text-[#2B2166] hover:bg-white transition-colors duration-150"
            >
              <span className="inline-flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#5343C0]" weight="duotone" />
                <span>How Stakd protects your data</span>
              </span>
              <ChevronDown
                className="h-4 w-4 shrink-0 text-[#5B586B]"
                style={{
                  transform: mobilePrivacyOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                  transition: 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              />
            </button>
            <div
              className="grid transition-[grid-template-rows,opacity] duration-220 ease-[cubic-bezier(0.23,1,0.32,1)]"
              style={{
                gridTemplateRows: mobilePrivacyOpen ? '1fr' : '0fr',
                opacity: mobilePrivacyOpen ? 1 : 0,
              }}
              aria-hidden={!mobilePrivacyOpen}
            >
              <div className="overflow-hidden">
                <div className="px-4 pb-4 pt-1 border-t border-[#2B2166]/[0.07] bg-[#F8F7FC]">
                  <ul className="mt-2 space-y-2 text-[13px] text-[#454254]">
                    <li className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#5343C0]" weight="bold" />
                      <span>Never asks for bank passwords</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#5343C0]" weight="bold" />
                      <span>Automatic cloud sync across devices</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#5343C0]" weight="bold" />
                      <span>Export CSV/JSON or permanently delete account anytime</span>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </div>

          <p className="mt-5 md:mt-6 text-center text-[13px] text-[#5B586B]">
            By signing in, you agree to our{' '}
            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className="inline-flex min-h-[44px] items-center px-1 font-semibold text-[#2B2166] underline underline-offset-4 hover:text-[#1E1D26] transition-colors duration-150"
            >
              Terms
            </button>{' '}
            and{' '}
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="inline-flex min-h-[44px] items-center px-1 font-semibold text-[#2B2166] underline underline-offset-4 hover:text-[#1E1D26] transition-colors duration-150"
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
  const {pendingInvite, authError: contextAuthError, enterPublicDemo} = useFinance();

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
        @keyframes stakdFadeSlideUp {
          from {
            opacity: 0;
            transform: translate3d(0, 12px, 0);
          }
          to {
            opacity: 1;
            transform: translate3d(0, 0, 0);
          }
        }
        @keyframes stakdCoinArc {
          0% {
            opacity: 0;
            transform: translate3d(-50%, 34px, 0) scale(0.84);
          }
          22% {
            opacity: 1;
            transform: translate3d(-65%, -14px, 0) scale(1.04);
          }
          100% {
            opacity: 0;
            transform: translate3d(-110%, -94px, 0) scale(0.72);
          }
        }
        @keyframes stakdMarqueeLeft {
          from {
            transform: translate3d(0, 0, 0);
          }
          to {
            transform: translate3d(-50%, 0, 0);
          }
        }
        @keyframes stakdMarqueeRight {
          from {
            transform: translate3d(-50%, 0, 0);
          }
          to {
            transform: translate3d(0, 0, 0);
          }
        }
        .stakd-marquee-left {
          animation: stakdMarqueeLeft 34s linear infinite;
        }
        .stakd-marquee-right {
          animation: stakdMarqueeRight 38s linear infinite;
        }
        @media (hover: hover) and (pointer: fine) {
          .stakd-marquee-wrap:hover .stakd-marquee-track {
            animation-play-state: paused;
          }
        }
      `}</style>

      {/* Keep outer page wrappers transform-free so native CSS position: sticky works 100% reliably */}
      <AnimatePresence mode="popLayout" initial={false}>
        {page === 'hero' ? (
          <motion.div
            key="hero-page"
            initial={instantNav ? false : {opacity: 0}}
            animate={{opacity: 1, transition: pageEnterTransition}}
            exit={
              instantNav
                ? {opacity: 1, transition: {duration: 0}}
                : {opacity: 0, transition: pageExitTransition}
            }
          >
            <HeroPage
              authError={contextAuthError || ''}
              onGoSignIn={() => navigate('signin')}
              onExploreDemo={enterPublicDemo}
              onOpenLegal={openLegal}
              onOpenContact={() => setContactOpen(true)}
            />
          </motion.div>
        ) : (
          <motion.div
            key="signin-page"
            initial={instantNav ? false : {opacity: 0}}
            animate={{opacity: 1, transition: pageEnterTransition}}
            exit={
              instantNav
                ? {opacity: 1, transition: {duration: 0}}
                : {opacity: 0, transition: pageExitTransition}
            }
          >
            <SignInPage
              onBackHero={() => navigate('hero')}
              onExploreDemo={enterPublicDemo}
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
