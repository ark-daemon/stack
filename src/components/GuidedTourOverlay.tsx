import React, {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  BarChart3,
  Check,
  ChevronDown,
  Compass,
  Eye,
  Home,
  Moon,
  PieChart,
  Plus,
  Repeat,
  Search,
  Settings,
  SlidersHorizontal,
  Tag,
  Target,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import {AnimatePresence, motion, useReducedMotion} from 'motion/react';
import {FLUID_SPRINGS} from '../lib/fluidPhysics';
import {triggerHaptic} from '../lib/haptics';
import type {NavTab} from '../types/finance';

export type TourActionType =
  | 'quick-entry'
  | 'add-account'
  | 'track-more'
  | 'toggle-privacy'
  | 'toggle-theme'
  | 'command-palette';

export interface LiveTourStep {
  id: string;
  tab?: NavTab;
  desktopSelector: string;
  mobileSelector: string;
  pillRadius?: number;
  title: string;
  buttonLabel: string;
  body: string;
  tip: string;
  shortcut?: string;
  actionLabel?: string;
  actionType?: TourActionType;
  closesTourOnAction?: boolean;
  icon: React.ComponentType<{className?: string}>;
}

export const LIVE_TOUR_STEPS: LiveTourStep[] = [
  {
    id: 'quick-entry',
    tab: 'overview',
    desktopSelector: '[data-tour="quick-entry"]',
    mobileSelector: '[data-tour="mobile-quick-entry"]',
    title: 'New Transaction',
    buttonLabel: 'Quick Entry Button',
    body: 'Log expenses, income, or transfers in plain English. Just type "378 grab gcash", "+48k salary bpi", or "2800 jpy ramen" and stakd parses the rest.',
    tip: 'Works with 160+ live world currencies (plus USDT) and #tags for trips or shared projects.',
    shortcut: 'N',
    actionLabel: 'Try Quick Entry',
    actionType: 'quick-entry',
    closesTourOnAction: true,
    icon: Zap,
  },
  {
    id: 'privacy',
    tab: 'overview',
    desktopSelector: '[data-tour="privacy-toggle"]',
    mobileSelector: '[data-tour="mobile-privacy-toggle"]',
    title: 'Privacy Mode',
    buttonLabel: 'Hide Balances Button',
    body: 'Checking your finances in a cafe or beside someone? Tap this eye button to instantly mask every balance and chart total as •••••.',
    tip: 'Tap "Test Privacy Mode" below to see your numbers mask live.',
    shortcut: 'H',
    actionLabel: 'Test Privacy Mode',
    actionType: 'toggle-privacy',
    closesTourOnAction: false,
    icon: Eye,
  },
  {
    id: 'command-palette',
    desktopSelector: '[data-tour="command-palette"]',
    mobileSelector: '[data-tour="mobile-command-palette"]',
    title: 'Quick Jump Search',
    buttonLabel: 'Search & Command Bar',
    body: 'Jump to any workspace, find a past transaction, switch display currencies, or trigger actions from your keyboard in two keystrokes.',
    tip: 'Use arrow keys and Enter to navigate without touching your mouse.',
    shortcut: '⌘K',
    actionLabel: 'Open Quick Jump',
    actionType: 'command-palette',
    closesTourOnAction: true,
    icon: Search,
  },
  {
    id: 'overview',
    tab: 'overview',
    desktopSelector: '[data-tour="nav-overview"]',
    mobileSelector: '[data-tour="mobile-nav-overview"]',
    title: 'Home Overview',
    buttonLabel: 'Home Tab',
    body: 'Your daily command center, showing your 6-month Net Worth sparkline, monthly cash flow summary, due-soon bills, and recent transactions.',
    tip: 'Use the month arrows on the right card to glide through previous months.',
    icon: Home,
  },
  {
    id: 'portfolio',
    tab: 'portfolio',
    desktopSelector: '[data-tour="nav-portfolio"]',
    mobileSelector: '[data-tour="mobile-nav-more"]',
    title: 'Net Worth & Portfolio',
    buttonLabel: 'Net Worth Tab',
    body: 'Track your combined wealth across liquid bank cash, stocks, crypto, property, and liabilities with automatic live currency conversion.',
    tip: 'On mobile, reach Net Worth anytime through the More menu.',
    icon: PieChart,
  },
  {
    id: 'accounts',
    tab: 'accounts',
    desktopSelector: '[data-tour="nav-accounts"]',
    mobileSelector: '[data-tour="mobile-nav-accounts"]',
    title: 'Accounts & Pockets',
    buttonLabel: 'Accounts Tab',
    body: 'Manage local banks (BPI, GoTyme, SeaBank), e-wallets (GCash, Maya), and cash. Split any account into dedicated Savings Pockets.',
    tip: 'Spendable cash stays clearly separated from your pocketed savings.',
    actionLabel: 'Add an Account',
    actionType: 'add-account',
    closesTourOnAction: true,
    icon: Wallet,
  },
  {
    id: 'budget',
    tab: 'budget',
    desktopSelector: '[data-tour="nav-budget"]',
    mobileSelector: '[data-tour="mobile-nav-more"]',
    title: 'Monthly Budget',
    buttonLabel: 'Budget Tab',
    body: 'Set a savings-first monthly goal, then monitor each category against a live month-pace marker so you know if you are spending too fast.',
    tip: 'Tap any category card to edit its monthly allowance.',
    icon: SlidersHorizontal,
  },
  {
    id: 'goals',
    tab: 'goals',
    desktopSelector: '[data-tour="nav-goals"]',
    mobileSelector: '[data-tour="mobile-nav-more"]',
    title: 'Savings Goals',
    buttonLabel: 'Goals Tab',
    body: 'Plan milestones like an Emergency Fund, Japan Trip, or Down Payment with target dates, monthly pace calculations, and one-tap contributions.',
    tip: 'Link a goal to a bank account to deduct contributions automatically.',
    icon: Target,
  },
  {
    id: 'transactions',
    tab: 'transactions',
    desktopSelector: '[data-tour="nav-transactions"]',
    mobileSelector: '[data-tour="mobile-nav-transactions"]',
    title: 'Transactions Ledger',
    buttonLabel: 'Transactions / Ledger Tab',
    body: 'Inspect your complete day-grouped ledger, switch to the monthly cashflow calendar, or filter by account, category, #tag, and space.',
    tip: 'Tap any row to edit details or delete with instant undo.',
    icon: ArrowLeftRight,
  },
  {
    id: 'recurring',
    tab: 'recurring',
    desktopSelector: '[data-tour="nav-recurring"]',
    mobileSelector: '[data-tour="mobile-nav-more"]',
    title: 'Recurring Bills',
    buttonLabel: 'Recurring Tab',
    body: 'Schedule rent, utilities, subscriptions, and paydays. Bills due within 3 days automatically surface a badge so nothing slips past you.',
    tip: 'Mark a bill paid in one click to log the transaction and advance its due date.',
    icon: Repeat,
  },
  {
    id: 'insights',
    tab: 'insights',
    desktopSelector: '[data-tour="nav-insights"]',
    mobileSelector: '[data-tour="mobile-nav-more"]',
    title: 'Insights & Analytics',
    buttonLabel: 'Insights Tab',
    body: 'Visualize your spending curve, category share donut, top merchants, and savings rate trend to spot habits before they compound.',
    tip: 'Switch time ranges to compare this month against the last 6 months.',
    icon: BarChart3,
  },
  {
    id: 'categories',
    tab: 'categories',
    desktopSelector: '[data-tour="nav-categories"]',
    mobileSelector: '[data-tour="mobile-nav-more"]',
    title: 'Categories & Groups',
    buttonLabel: 'Categories Tab',
    body: 'Customize icons, accent colors, and groups for your income and expense categories so Quick Entry matches the way you actually spend.',
    tip: 'Every custom category is immediately recognized by the Quick Entry parser.',
    icon: Tag,
  },
  {
    id: 'track-more',
    tab: 'overview',
    desktopSelector: '[data-tour="track-more"]',
    mobileSelector: '[data-tour="mobile-nav-more"]',
    title: 'Track More Modules',
    buttonLabel: 'Track More Control',
    body: 'Keep your sidebar uncluttered. Enable Credit Cards, Loans & OLA Payoff, Insurance Renewals, or Forex Lots only when you need them.',
    tip: 'Hiding a module keeps your saved data intact if you turn it back on later.',
    actionLabel: 'Configure Track More',
    actionType: 'track-more',
    closesTourOnAction: true,
    icon: Plus,
  },
  {
    id: 'settings',
    tab: 'settings',
    desktopSelector: '[data-tour="nav-settings"]',
    mobileSelector: '[data-tour="mobile-nav-more"]',
    title: 'Settings & Together Spaces',
    buttonLabel: 'Settings Tab',
    body: 'Create or join a Together Space with a partner via invite code, change your base display currency, replay this Interactive Tour anytime, or export backups.',
    tip: 'You can restart the Interactive Tour or jump to any button guide under Settings -> Tutorial.',
    icon: Settings,
  },
  {
    id: 'theme',
    desktopSelector: '[data-tour="theme-toggle"]',
    mobileSelector: '[data-tour="mobile-theme-toggle"]',
    title: 'Light & Dark Appearance',
    buttonLabel: 'Theme Switcher Button',
    body: 'Switch seamlessly between crisp editorial daylight and low-glare obsidian violet dark mode whenever you like.',
    tip: 'Try switching right now to preview both surfaces live.',
    actionLabel: 'Switch Theme',
    actionType: 'toggle-theme',
    closesTourOnAction: false,
    icon: Moon,
  },
];

interface TargetBox {
  top: number;
  left: number;
  width: number;
  height: number;
  radius: number;
}

interface CalloutPosition {
  top: number;
  left: number;
  width: number;
  placement: 'right' | 'bottom' | 'top' | 'center';
  caretOffset: number;
}

interface GuidedTourOverlayProps {
  open: boolean;
  initialStepId?: string;
  onClose: () => void;
  onNavigate: (tab: NavTab) => void;
  onAction: (type: TourActionType) => void;
}

export const GuidedTourOverlay: React.FC<GuidedTourOverlayProps> = ({
  open,
  initialStepId,
  onClose,
  onNavigate,
  onAction,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [spotBox, setSpotBox] = useState<TargetBox | null>(null);
  const [viewport, setViewport] = useState({w: 1280, h: 800});
  const [cardHeight, setCardHeight] = useState(290);
  const [jumpOpen, setJumpOpen] = useState(false);

  const prefersReduced = useReducedMotion();
  const cardRef = useRef<HTMLElement | null>(null);
  const onNavigateRef = useRef(onNavigate);
  onNavigateRef.current = onNavigate;

  const step = LIVE_TOUR_STEPS[stepIdx];

  const goToStep = useCallback(
    (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(LIVE_TOUR_STEPS.length - 1, nextIdx));
      triggerHaptic('selection');
      setDirection(clamped >= stepIdx ? 1 : -1);
      setStepIdx(clamped);
      setJumpOpen(false);
    },
    [stepIdx]
  );

  // Reset to initialStepId (or step 0) whenever opened
  useEffect(() => {
    if (open) {
      const targetIdx = initialStepId
        ? LIVE_TOUR_STEPS.findIndex((s) => s.id === initialStepId)
        : 0;
      setDirection(1);
      setStepIdx(targetIdx >= 0 ? targetIdx : 0);
      setJumpOpen(false);
    }
  }, [open, initialStepId]);

  // Navigate workspace view for steps that showcase a specific screen
  useEffect(() => {
    if (!open || !step.tab) return;
    onNavigateRef.current(step.tab);
  }, [open, stepIdx, step.tab]);

  // Resolve and measure the active button on both desktop and mobile
  useLayoutEffect(() => {
    if (!open) {
      setSpotBox(null);
      return;
    }

    const resolveTarget = (): HTMLElement | null => {
      const isDesktop = window.innerWidth >= 1024;
      const primarySel = isDesktop ? step.desktopSelector : step.mobileSelector;
      const secondarySel = isDesktop ? step.mobileSelector : step.desktopSelector;

      const tryFind = (sel: string): HTMLElement | null => {
        const el = document.querySelector<HTMLElement>(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return null;
        return el;
      };

      return tryFind(primarySel) ?? tryFind(secondarySel);
    };

    const measure = () => {
      setViewport({w: window.innerWidth, h: window.innerHeight});
      if (cardRef.current) {
        const h = cardRef.current.getBoundingClientRect().height;
        if (h > 0) setCardHeight(h);
      }

      const el = resolveTarget();
      if (!el) {
        setSpotBox(null);
        return;
      }

      const r = el.getBoundingClientRect();
      const computedRadius = parseFloat(window.getComputedStyle(el).borderRadius) || 14;
      const pad = 6;
      const isCircular = computedRadius >= Math.min(r.width, r.height) / 2 - 1;
      setSpotBox({
        top: Math.max(4, r.top - pad),
        left: Math.max(4, r.left - pad),
        width: r.width + pad * 2,
        height: r.height + pad * 2,
        radius: isCircular ? (Math.min(r.width, r.height) + pad * 2) / 2 : Math.min(22, computedRadius + 4),
      });
    };

    // Scroll sidebar or page container if the target button is clipped
    const initialEl = resolveTarget();
    if (initialEl) {
      initialEl.scrollIntoView({block: 'nearest', inline: 'nearest', behavior: 'smooth'});
    }

    measure();
    const t1 = window.setTimeout(measure, 120);
    const t2 = window.setTimeout(measure, 320);

    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open, step.desktopSelector, step.mobileSelector, stepIdx, jumpOpen]);

  // Measure card height whenever step content changes
  useLayoutEffect(() => {
    if (!open || !cardRef.current) return;
    const h = cardRef.current.getBoundingClientRect().height;
    if (h > 0) setCardHeight(h);
  }, [open, stepIdx, jumpOpen]);

  // Keyboard navigation (Left / Right / Escape)
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const isEditable =
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target?.isContentEditable;
      if (isEditable) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (stepIdx < LIVE_TOUR_STEPS.length - 1) {
          goToStep(stepIdx + 1);
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (stepIdx > 0) {
          goToStep(stepIdx - 1);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, stepIdx, goToStep, onClose]);

  // Calculate smart anchored callout coordinates next to the highlighted button
  const callout: CalloutPosition = (() => {
    const margin = 14;
    const gap = 16;
    const isDesktop = viewport.w >= 1024;
    const cardW = isDesktop ? 368 : Math.min(360, viewport.w - margin * 2);
    const estH = Math.min(cardHeight, viewport.h - margin * 2);

    if (!spotBox) {
      return {
        top: Math.max(margin, viewport.h - estH - 28),
        left: Math.max(margin, (viewport.w - cardW) / 2),
        width: cardW,
        placement: 'center',
        caretOffset: cardW / 2,
      };
    }

    const targetCenterX = spotBox.left + spotBox.width / 2;
    const targetCenterY = spotBox.top + spotBox.height / 2;

    // Desktop sidebar button -> anchor cleanly to the RIGHT of the button
    if (isDesktop && spotBox.left + spotBox.width < 320 && viewport.w - (spotBox.left + spotBox.width) > cardW + gap + margin) {
      const left = spotBox.left + spotBox.width + gap;
      const rawTop = targetCenterY - estH / 2;
      const top = Math.max(margin, Math.min(viewport.h - estH - margin, rawTop));
      const caretOffset = Math.max(24, Math.min(estH - 24, targetCenterY - top));
      return {top, left, width: cardW, placement: 'right', caretOffset};
    }

    // Bottom dock / lower-screen button -> anchor ABOVE the button
    if (spotBox.top > viewport.h / 2) {
      const top = Math.max(margin, spotBox.top - estH - gap);
      const rawLeft = targetCenterX - cardW / 2;
      const left = Math.max(margin, Math.min(viewport.w - cardW - margin, rawLeft));
      const caretOffset = Math.max(24, Math.min(cardW - 24, targetCenterX - left));
      return {top, left, width: cardW, placement: 'top', caretOffset};
    }

    // Top bar / upper-screen button -> anchor BELOW the button
    const top = Math.min(viewport.h - estH - margin, spotBox.top + spotBox.height + gap);
    const rawLeft = targetCenterX - cardW / 2;
    const left = Math.max(margin, Math.min(viewport.w - cardW - margin, rawLeft));
    const caretOffset = Math.max(24, Math.min(cardW - 24, targetCenterX - left));
    return {top, left, width: cardW, placement: 'bottom', caretOffset};
  })();

  const StepIcon = step.icon;
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === LIVE_TOUR_STEPS.length - 1;

  const handleActionClick = () => {
    if (!step.actionType) return;
    triggerHaptic('selection');
    if (step.closesTourOnAction) {
      onClose();
    }
    onAction(step.actionType);
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          key="stakd-spotlight-tour"
          className="fixed inset-0 z-[47] pointer-events-none"
          aria-live="polite"
        >
          {/* Dimmed SVG Backdrop with Smooth Animated Cutout Over the Active Button */}
          <motion.div
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            transition={{duration: 0.2}}
            onClick={onClose}
            aria-hidden="true"
            className="fixed inset-0 pointer-events-auto cursor-pointer"
          >
            <svg className="h-full w-full" preserveAspectRatio="none">
              <defs>
                <mask id="stakd-tour-spotlight-mask">
                  <rect x="0" y="0" width="100%" height="100%" fill="white" />
                  {spotBox && (
                    <motion.rect
                      initial={false}
                      animate={{
                        x: spotBox.left,
                        y: spotBox.top,
                        width: spotBox.width,
                        height: spotBox.height,
                        rx: spotBox.radius,
                        ry: spotBox.radius,
                      }}
                      transition={
                        prefersReduced
                          ? {duration: 0.12}
                          : {type: 'spring', stiffness: 360, damping: 32}
                      }
                      fill="black"
                    />
                  )}
                </mask>
              </defs>
              <rect
                x="0"
                y="0"
                width="100%"
                height="100%"
                fill="rgba(12, 10, 24, 0.56)"
                className="dark:fill-[rgba(6,5,14,0.72)]"
                mask="url(#stakd-tour-spotlight-mask)"
              />
            </svg>
          </motion.div>

          {/* Gliding Violet Focus Ring Around the Highlighted Button */}
          {spotBox && (
            <motion.div
              aria-hidden="true"
              initial={{opacity: 0, scale: 0.96}}
              animate={{
                opacity: 1,
                scale: 1,
                top: spotBox.top,
                left: spotBox.left,
                width: spotBox.width,
                height: spotBox.height,
                borderRadius: spotBox.radius,
              }}
              exit={{opacity: 0}}
              transition={
                prefersReduced
                  ? {duration: 0.12}
                  : {type: 'spring', stiffness: 360, damping: 32}
              }
              className="pointer-events-none fixed z-[48] border-2 border-[#5B3FD1] dark:border-[#A78BFA] shadow-[0_0_0_5px_rgba(91,63,209,0.22),0_0_28px_rgba(91,63,209,0.28)] dark:shadow-[0_0_0_5px_rgba(167,139,250,0.26),0_0_28px_rgba(167,139,250,0.28)]"
            />
          )}

          {/* Anchored Floating Tour Callout Card (Travels to Each Button) */}
          <motion.aside
            ref={cardRef}
            role="dialog"
            aria-modal="false"
            aria-label={`Interactive Tour: ${step.title}`}
            initial={
              prefersReduced
                ? {opacity: 0, top: callout.top, left: callout.left}
                : {opacity: 0, scale: 0.95, top: callout.top + 8, left: callout.left}
            }
            animate={{
              opacity: 1,
              scale: 1,
              top: callout.top,
              left: callout.left,
            }}
            exit={prefersReduced ? {opacity: 0} : {opacity: 0, scale: 0.95}}
            transition={
              prefersReduced
                ? {duration: 0.14}
                : {type: 'spring', stiffness: 340, damping: 30}
            }
            style={{width: callout.width}}
            onClick={(e) => e.stopPropagation()}
            className="pointer-events-auto fixed z-[50] rounded-[24px] bg-white dark:bg-[#14121F] border border-[#5B3FD1]/25 dark:border-[#A78BFA]/30 shadow-[0_24px_64px_-12px_rgba(20,14,48,0.42)] dark:shadow-[0_28px_76px_-12px_rgba(0,0,0,0.82)]"
          >
            {/* Directional Pointer Caret Aimed Directly at the Highlighted Button */}
            {callout.placement === 'right' && (
              <span
                aria-hidden="true"
                style={{top: callout.caretOffset - 7}}
                className="pointer-events-none absolute -left-[7px] h-3.5 w-3.5 rotate-45 rounded-[2px] bg-white dark:bg-[#14121F] border-l border-b border-[#5B3FD1]/25 dark:border-[#A78BFA]/30"
              />
            )}
            {callout.placement === 'bottom' && (
              <span
                aria-hidden="true"
                style={{left: callout.caretOffset - 7}}
                className="pointer-events-none absolute -top-[7px] h-3.5 w-3.5 rotate-45 rounded-[2px] bg-white dark:bg-[#14121F] border-l border-t border-[#5B3FD1]/25 dark:border-[#A78BFA]/30"
              />
            )}
            {callout.placement === 'top' && (
              <span
                aria-hidden="true"
                style={{left: callout.caretOffset - 7}}
                className="pointer-events-none absolute -bottom-[7px] h-3.5 w-3.5 rotate-45 rounded-[2px] bg-white dark:bg-[#14121F] border-r border-b border-[#5B3FD1]/25 dark:border-[#A78BFA]/30"
              />
            )}

            <div className="overflow-hidden rounded-[24px]">
              {/* Top Progress Hairline */}
              <div className="h-1 w-full bg-[#ECE8F8] dark:bg-[#231E3A] overflow-hidden">
                <motion.div
                  initial={false}
                  animate={{scaleX: (stepIdx + 1) / LIVE_TOUR_STEPS.length}}
                  transition={prefersReduced ? {duration: 0.12} : FLUID_SPRINGS.indicator}
                  className="h-full w-full origin-left bg-[#5B3FD1] dark:bg-[#A78BFA]"
                />
              </div>

              <div className="p-4 sm:p-5 space-y-3.5">
                {/* Header Row */}
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3F0FF] dark:bg-[#221B3D] text-[#5B3FD1] dark:text-[#A78BFA]">
                      <StepIcon className="h-4.5 w-4.5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setJumpOpen((v) => !v)}
                          aria-expanded={jumpOpen}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#F3F0FF] dark:bg-[#221B3D] px-2 py-0.5 text-[11px] font-semibold text-[#5B3FD1] dark:text-[#A78BFA] hover:bg-[#EAE3FF] dark:hover:bg-[#2C244E] transition"
                        >
                          <span className="font-mono tabular-nums">
                            {stepIdx + 1} / {LIVE_TOUR_STEPS.length}
                          </span>
                          <ChevronDown
                            className={`h-3 w-3 transition-transform duration-150 ${
                              jumpOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                        <span className="text-[11px] font-medium text-[#738291] dark:text-[#8A99A8] truncate">
                          {step.buttonLabel}
                        </span>
                        {step.shortcut && (
                          <kbd className="rounded border border-[#E2E0EC] dark:border-[#262338] bg-[#F7F7FA] dark:bg-[#0F0D18] px-1.5 py-0.5 font-mono text-[10px] text-[#514E66] dark:text-[#A39EB8]">
                            {step.shortcut}
                          </kbd>
                        )}
                      </div>
                      <h3 className="mt-0.5 font-display text-base font-bold text-[#141224] dark:text-[#F3F2FA] truncate">
                        {step.title}
                      </h3>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close interactive tour"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[#76728C] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] hover:text-[#141224] dark:hover:text-white transition"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Quick Jump Button Directory */}
                <AnimatePresence initial={false}>
                  {jumpOpen && (
                    <motion.div
                      initial={{opacity: 0, height: 0}}
                      animate={{opacity: 1, height: 'auto'}}
                      exit={{opacity: 0, height: 0}}
                      transition={{duration: 0.16, ease: [0.16, 1, 0.3, 1]}}
                      className="overflow-hidden"
                    >
                      <div className="max-h-44 overflow-y-auto rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] p-1.5 space-y-0.5">
                        {LIVE_TOUR_STEPS.map((item, idx) => {
                          const Icon = item.icon;
                          const active = idx === stepIdx;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => goToStep(idx)}
                              className={`w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium transition ${
                                active
                                  ? 'bg-[#F3F0FF] dark:bg-[#221B3D] text-[#5B3FD1] dark:text-[#A78BFA]'
                                  : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-white dark:hover:bg-[#1C192B] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
                              }`}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <Icon className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">{item.title}</span>
                              </span>
                              <span className="font-mono text-[10px] tabular-nums opacity-70 shrink-0">
                                {idx + 1}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Directional Step Copy */}
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={step.id}
                    initial={prefersReduced ? {opacity: 0} : {opacity: 0, x: direction * 12}}
                    animate={prefersReduced ? {opacity: 1} : {opacity: 1, x: 0}}
                    exit={prefersReduced ? {opacity: 0} : {opacity: 0, x: direction * -10}}
                    transition={{duration: 0.15, ease: [0.16, 1, 0.3, 1]}}
                    className="space-y-2.5"
                  >
                    <p className="text-[13px] text-[#3F4B59] dark:text-[#B4C0CE] leading-relaxed">
                      {step.body}
                    </p>

                    <div className="flex items-start gap-2 rounded-xl bg-[#F8F7FC] dark:bg-[#0F0D18] border border-[#15102A]/[0.05] dark:border-white/[0.06] px-3 py-2 text-xs text-[#514E66] dark:text-[#9AA8B6] leading-relaxed">
                      <Check className="h-3.5 w-3.5 mt-0.5 shrink-0 text-[#5B3FD1] dark:text-[#A78BFA]" />
                      <span>{step.tip}</span>
                    </div>

                    {step.actionLabel && step.actionType && (
                      <button
                        type="button"
                        onClick={handleActionClick}
                        className="w-full min-h-[38px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#5B3FD1]/25 dark:border-[#A78BFA]/30 bg-[#F3F0FF] dark:bg-[#221B3D] hover:bg-[#E9E2FF] dark:hover:bg-[#2C234F] px-3.5 text-xs font-semibold text-[#5B3FD1] dark:text-[#A78BFA] transition"
                      >
                        <Compass className="h-3.5 w-3.5" />
                        <span>{step.actionLabel}</span>
                      </button>
                    )}
                  </motion.div>
                </AnimatePresence>

                {/* Footer Controls */}
                <div className="pt-2.5 border-t border-[#15102A]/[0.07] dark:border-white/[0.08] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={isFirst}
                    onClick={() => goToStep(stepIdx - 1)}
                    className="min-h-[36px] inline-flex items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-[#514E66] dark:text-[#A39EB8] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] disabled:opacity-35 transition"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Back</span>
                  </button>

                  <button
                    type="button"
                    onClick={onClose}
                    className="text-[11px] font-medium text-[#738291] dark:text-[#6E7E8F] hover:text-[#111820] dark:hover:text-[#F1F5F9] transition px-2 py-1"
                  >
                    Skip tour
                  </button>

                  {!isLast ? (
                    <button
                      type="button"
                      onClick={() => goToStep(stepIdx + 1)}
                      className="btn-primary min-h-[36px] inline-flex items-center gap-1 rounded-xl px-3.5 text-xs font-semibold whitespace-nowrap"
                    >
                      <span>Next</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onClose}
                      className="btn-primary min-h-[36px] inline-flex items-center gap-1 rounded-xl px-3.5 text-xs font-semibold whitespace-nowrap"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Finish</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
