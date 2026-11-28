import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  Eye,
  EyeOff,
  Globe2,
  Loader2,
  Lock,
  Sparkles,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import {AnimatePresence, motion, type PanInfo, useReducedMotion} from 'motion/react';
import {AnimatedCurrency} from './AnimatedNumber';
import {StakdMark} from './CategoryIcon';
import {MOTION_EASINGS} from '../lib/fluidPhysics';
import {triggerHaptic} from '../lib/haptics';
import {useFluidSheet} from '../lib/triggerOrigin';

interface OnboardingCarouselModalProps {
  open: boolean;
  userName?: string;
  onClose: () => void;
  onComplete: () => void;
  onStartButtonTour: () => void;
  onLoadSampleData: () => Promise<void>;
}

const QUICK_ENTRY_SAMPLES = [
  {
    raw: '245 coffee gcash',
    type: 'expense' as const,
    amount: '−₱245.00',
    merchant: 'Coffee',
    category: 'Food & Dining',
    account: 'GCash',
    fxNote: null,
  },
  {
    raw: '+48k salary bpi',
    type: 'income' as const,
    amount: '+₱48,000.00',
    merchant: 'Salary',
    category: 'Income',
    account: 'BPI Savings',
    fxNote: null,
  },
  {
    raw: '2800 jpy ramen gotyme',
    type: 'expense' as const,
    amount: '−¥2,800',
    merchant: 'Ramen',
    category: 'Food & Dining',
    account: 'GoTyme',
    fxNote: '≈ ₱1,036 live FX',
  },
] as const;

const SHARED_SPACE_ACCOUNTS = [
  {
    id: 'personal_gotyme',
    name: 'GoTyme Personal',
    subtitle: 'Visible only to you',
    amount: 148200,
    scope: 'mine' as const,
  },
  {
    id: 'shared_home',
    name: 'Household Fund',
    subtitle: 'Synced with partner',
    amount: 64500,
    scope: 'together' as const,
  },
  {
    id: 'shared_trip',
    name: 'Japan Trip Pocket',
    subtitle: 'Synced with partner',
    amount: 42800,
    scope: 'together' as const,
  },
] as const;

const TOTAL_SLIDES = 4;

export const OnboardingCarouselModal: React.FC<OnboardingCarouselModalProps> = ({
  open,
  userName,
  onClose,
  onComplete,
  onStartButtonTour,
  onLoadSampleData,
}) => {
  const prefersReduced = useReducedMotion();
  const {rendered, isDragging, panelRef, panelStyle, backdropStyle, dragHandlers} = useFluidSheet({
    open,
    onClose,
    enableDrag: true,
    pushBackCanvas: true,
  });
  const [slideIdx, setSlideIdx] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);

  // Slide 1: Quick Entry interactive state
  const [sampleIdx, setSampleIdx] = useState(0);
  const [simulatedLog, setSimulatedLog] = useState(false);

  // Slide 2: Privacy Mode interactive state
  const [demoPrivacyMasked, setDemoPrivacyMasked] = useState(false);
  const [userToggledPrivacy, setUserToggledPrivacy] = useState(false);

  // Slide 3: Shared Spaces lens state
  const [demoLens, setDemoLens] = useState<'combined' | 'mine' | 'together'>('combined');

  // Slide 4: Sample Data loading state
  const [loadingSample, setLoadingSample] = useState(false);

  const firstName = useMemo(() => {
    const raw = (userName || '').trim();
    return raw ? raw.split(/\s+/)[0] : 'there';
  }, [userName]);

  // Reset slides when modal opens
  useEffect(() => {
    if (!open) return;
    setSlideIdx(0);
    setDirection(1);
    setSampleIdx(0);
    setSimulatedLog(false);
    setDemoPrivacyMasked(false);
    setUserToggledPrivacy(false);
    setDemoLens('combined');
    setLoadingSample(false);
  }, [open]);

  // Lock body scroll while open
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  // Subtle auto-demonstration on Slide 2 (Privacy Mode) if user hasn't clicked manually yet
  useEffect(() => {
    if (!open || slideIdx !== 1 || userToggledPrivacy || prefersReduced) return;
    const t1 = window.setTimeout(() => setDemoPrivacyMasked(true), 1100);
    const t2 = window.setTimeout(() => setDemoPrivacyMasked(false), 3200);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [open, slideIdx, userToggledPrivacy, prefersReduced]);

  const goToSlide = useCallback(
    (next: number) => {
      const clamped = Math.max(0, Math.min(TOTAL_SLIDES - 1, next));
      if (clamped === slideIdx) return;
      triggerHaptic('selection');
      setDirection(clamped > slideIdx ? 1 : -1);
      setSlideIdx(clamped);
    },
    [slideIdx]
  );

  // Keyboard navigation
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (slideIdx < TOTAL_SLIDES - 1) goToSlide(slideIdx + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (slideIdx > 0) goToSlide(slideIdx - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, slideIdx, goToSlide, onClose]);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.x < -55 || info.velocity.x < -380) {
      if (slideIdx < TOTAL_SLIDES - 1) goToSlide(slideIdx + 1);
    } else if (info.offset.x > 55 || info.velocity.x > 380) {
      if (slideIdx > 0) goToSlide(slideIdx - 1);
    }
  };

  const handleSimulateQuickLog = () => {
    triggerHaptic('success');
    setSimulatedLog(true);
    window.setTimeout(() => setSimulatedLog(false), 1400);
  };

  const handleSeedClick = async () => {
    if (loadingSample) return;
    setLoadingSample(true);
    try {
      await onLoadSampleData();
      onComplete();
    } finally {
      setLoadingSample(false);
    }
  };

  const activeSample = QUICK_ENTRY_SAMPLES[sampleIdx];

  const visibleSharedTotal = useMemo(() => {
    return SHARED_SPACE_ACCOUNTS.reduce((sum, acc) => {
      if (demoLens === 'combined') return sum + acc.amount;
      if (demoLens === acc.scope) return sum + acc.amount;
      return sum;
    }, 0);
  }, [demoLens]);

  const isFirst = slideIdx === 0;
  const isLast = slideIdx === TOTAL_SLIDES - 1;

  if (!rendered) return null;

  return (
    <motion.div
      key="onboarding-carousel-backdrop"
      style={backdropStyle}
      onClick={() => {
        if (open) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to stakd"
      className={`fixed inset-0 z-[60] flex items-end sm:items-center justify-center glass-backdrop p-0 sm:p-4 ${
        open ? '' : 'pointer-events-none'
      }`}
    >
      <motion.div
        key="onboarding-carousel-card"
        ref={panelRef}
        style={panelStyle}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-[540px] max-h-[92dvh] flex flex-col overflow-hidden rounded-t-[30px] sm:rounded-[30px] bg-white dark:bg-[#14121F] border border-[#15102A]/[0.08] dark:border-white/[0.09] glass-sheet"
      >
        {/* Top Segmented Story Progress Bars + Drag-to-Dismiss Header */}
        <div
          {...dragHandlers}
          className={`px-5 sm:px-6 pt-2.5 sm:pt-5 pb-3 shrink-0 space-y-3 select-none touch-none ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab sm:cursor-default'
          }`}
        >
          <div className="pb-1 sm:hidden flex justify-center">
            <div
              className={`h-1.5 w-10 origin-center rounded-full transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                isDragging
                  ? 'scale-x-[1.2] bg-[#9A95B2] dark:bg-[#5B5578]'
                  : 'scale-x-100 bg-[#D4D0E5] dark:bg-[#332E4A]'
              }`}
            />
          </div>
              <div className="grid grid-cols-4 gap-1.5" role="tablist" aria-label="Onboarding steps">
                {Array.from({length: TOTAL_SLIDES}).map((_, idx) => {
                  const done = idx < slideIdx;
                  const active = idx === slideIdx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      aria-label={`Slide ${idx + 1} of ${TOTAL_SLIDES}`}
                      onClick={() => goToSlide(idx)}
                      className="h-1.5 rounded-full bg-[#ECE8F8] dark:bg-[#231E3A] overflow-hidden cursor-pointer"
                    >
                      <motion.div
                        initial={false}
                        animate={{scaleX: done || active ? 1 : 0}}
                        transition={
                          prefersReduced
                            ? {duration: 0.1}
                            : {duration: 0.35, ease: [0.16, 1, 0.3, 1]}
                        }
                        className={`h-full w-full origin-left rounded-full ${
                          done || active
                            ? 'bg-brand-track'
                            : 'bg-transparent'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <StakdMark className="h-7 w-7 shrink-0" />
                  <span className="text-xs font-semibold text-brand-ink truncate">
                    Welcome, {firstName} · {slideIdx + 1} of {TOTAL_SLIDES}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Skip welcome carousel"
                  className="inline-flex h-8 items-center gap-1 rounded-xl px-2.5 text-xs font-medium text-[#738291] dark:text-[#8A99A8] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] hover:text-[#111820] dark:hover:text-[#F1F5F9] transition"
                >
                  <span>Skip</span>
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Swipeable Animated Slide Body */}
            <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 pb-4">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={slideIdx}
                  drag={prefersReduced ? false : 'x'}
                  dragConstraints={{left: 0, right: 0}}
                  dragElastic={0.18}
                  onDragEnd={handleDragEnd}
                  initial={prefersReduced ? {opacity: 0} : {opacity: 0, x: direction * 28}}
                  animate={prefersReduced ? {opacity: 1} : {opacity: 1, x: 0}}
                  exit={prefersReduced ? {opacity: 0} : {opacity: 0, x: direction * -24}}
                  transition={{duration: 0.22, ease: [0.16, 1, 0.3, 1]}}
                  className="space-y-5"
                >
                  {/* SLIDE 1: QUICK ENTRY */}
                  {slideIdx === 0 && (
                    <>
                      <div className="rounded-[24px] bg-gradient-to-b from-[#F7F5FF] to-[#FBFAFF] dark:from-[#1B1630] dark:to-[#12101D] border border-brand-ink/14 p-4 sm:p-5 space-y-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-ink">
                            <Zap className="h-3.5 w-3.5" />
                            Live Parser Preview
                          </span>
                          <kbd className="rounded-md border border-[#DDD7F2] dark:border-[#2F284D] bg-white dark:bg-[#14121F] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#514E66] dark:text-[#A39EB8]">
                            Press N anytime
                          </kbd>
                        </div>

                        {/* Simulated Natural-Language Input Bar */}
                        <div className="rounded-2xl bg-white dark:bg-[#0F0D18] border border-brand-ink/25 px-3.5 py-3 flex items-center justify-between gap-2 shadow-xs">
                          <motion.span
                            key={activeSample.raw}
                            initial={prefersReduced ? false : {opacity: 0, y: 4}}
                            animate={{opacity: 1, y: 0}}
                            transition={{duration: 0.18}}
                            className="tabular-nums text-sm font-medium text-[#111820] dark:text-[#F1F5F9] truncate"
                          >
                            {activeSample.raw}
                          </motion.span>
                          <button
                            type="button"
                            onClick={handleSimulateQuickLog}
                            className={`relative shrink-0 inline-flex h-8 min-w-[74px] items-center justify-center rounded-xl px-3 text-xs font-semibold transition-colors ${
                              simulatedLog
                                ? 'bg-[#1F7A5A] dark:bg-[#22956C] text-white'
                                : 'bg-primary text-primary-foreground hover:bg-primary-hover'
                            }`}
                          >
                            <AnimatePresence mode="popLayout" initial={false}>
                              <motion.span
                                key={simulatedLog ? 'logged' : 'test'}
                                initial={prefersReduced ? {opacity: 0} : {opacity: 0, scale: 0.94}}
                                animate={prefersReduced ? {opacity: 1} : {opacity: 1, scale: 1}}
                                exit={prefersReduced ? {opacity: 0} : {opacity: 0, scale: 0.94}}
                                transition={{duration: 0.16, ease: MOTION_EASINGS.easeOut}}
                                className="inline-flex items-center gap-1"
                              >
                                {simulatedLog ? (
                                  <>
                                    <Check className="h-3.5 w-3.5" />
                                    <span>Logged</span>
                                  </>
                                ) : (
                                  <span>Test</span>
                                )}
                              </motion.span>
                            </AnimatePresence>
                          </button>
                        </div>

                        {/* Spring-Popped Parsed Result Card */}
                        <motion.div
                          key={`parsed-${sampleIdx}`}
                          initial={prefersReduced ? false : {opacity: 0, scale: 0.97, y: 6}}
                          animate={{opacity: 1, scale: 1, y: 0}}
                          transition={{duration: 0.22, ease: [0.16, 1, 0.3, 1]}}
                          className="rounded-2xl bg-white/95 dark:bg-[#14121F] border border-[#15102A]/[0.06] dark:border-white/[0.07] p-3.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9] truncate">
                              {activeSample.merchant}
                            </p>
                            <p className="mt-0.5 text-xs text-[#738291] dark:text-[#8A99A8] truncate">
                              {activeSample.category} · {activeSample.account}
                              {activeSample.fxNote ? ` · ${activeSample.fxNote}` : ''}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 text-sm font-semibold tabular-nums ${
                              activeSample.type === 'income'
                                ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                                : 'text-[#C84050] dark:text-[#F87D8A]'
                            }`}
                          >
                            {activeSample.amount}
                          </span>
                        </motion.div>

                        {/* Preset Example Switcher */}
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {QUICK_ENTRY_SAMPLES.map((item, idx) => {
                            const selected = idx === sampleIdx;
                            return (
                              <button
                                key={item.raw}
                                type="button"
                                onClick={() => {
                                  triggerHaptic('selection');
                                  setSampleIdx(idx);
                                  setSimulatedLog(false);
                                }}
                                className={`min-h-[32px] rounded-xl px-2.5 tabular-nums text-[11px] font-medium transition ${
                                  selected
                                    ? 'bg-primary text-primary-foreground'
                                    : 'bg-white dark:bg-[#1A162C] border border-[#E2E0EC] dark:border-[#292442] text-[#514E66] dark:text-[#A39EB8] hover:border-brand-ink/40'
                                }`}
                              >
                                {item.raw}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#111820] dark:text-[#F1F5F9]">
                          Log anything in plain English
                        </h2>
                        <p className="text-sm text-[#4E5D6C] dark:text-[#9AA8B6] leading-relaxed">
                          Skip tedious multi-field forms. Type an amount, merchant, currency, or account, and stakd automatically categorizes, converts 160+ world currencies, and updates your balances.
                        </p>
                      </div>
                    </>
                  )}

                  {/* SLIDE 2: PRIVACY MODE */}
                  {slideIdx === 1 && (
                    <>
                      <div className="rounded-[24px] bg-gradient-to-b from-[#F7F5FF] to-[#FBFAFF] dark:from-[#1B1630] dark:to-[#12101D] border border-brand-ink/14 p-4 sm:p-5 space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-[#738291] dark:text-[#8A99A8]">
                            Total Net Worth
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              triggerHaptic('selection');
                              setUserToggledPrivacy(true);
                              setDemoPrivacyMasked((v) => !v);
                            }}
                            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition ${
                              demoPrivacyMasked
                                ? 'bg-primary text-primary-foreground'
                                : 'bg-white dark:bg-[#1A162C] border border-[#E2E0EC] dark:border-[#2A2542] text-[#111820] dark:text-[#F1F5F9]'
                            }`}
                          >
                            {demoPrivacyMasked ? (
                              <>
                                <EyeOff className="h-3.5 w-3.5" />
                                <span>Hidden</span>
                              </>
                            ) : (
                              <>
                                <Eye className="h-3.5 w-3.5" />
                                <span>Try Hide (H)</span>
                              </>
                            )}
                          </button>
                        </div>

                        <p className="text-3xl font-semibold tracking-tight tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                          <AnimatedCurrency
                            value={428650}
                            currency="PHP"
                            masked={demoPrivacyMasked}
                          />
                        </p>

                        <div className="grid grid-cols-2 gap-2.5">
                          {[
                            {label: 'GoTyme Savings', val: 184200, color: 'text-[#1F7A5A] dark:text-[#4ADEA8]'},
                            {label: 'BPI Payroll', val: 244450, color: 'text-[#111820] dark:text-[#F1F5F9]'},
                          ].map((acc) => (
                            <div
                              key={acc.label}
                              className="rounded-2xl bg-white dark:bg-[#14121F] border border-[#15102A]/[0.06] dark:border-white/[0.07] p-3"
                            >
                              <p className="text-[11px] text-[#738291] dark:text-[#8A99A8] truncate">
                                {acc.label}
                              </p>
                              <p className={`mt-1 text-sm font-semibold tabular-nums ${acc.color}`}>
                                <AnimatedCurrency
                                  value={acc.val}
                                  currency="PHP"
                                  masked={demoPrivacyMasked}
                                />
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#111820] dark:text-[#F1F5F9]">
                          Mask every figure in one tap
                        </h2>
                        <p className="text-sm text-[#4E5D6C] dark:text-[#9AA8B6] leading-relaxed">
                          Reviewing your budget at a coffee shop or commuting? Tap the Eye icon (or press <kbd className="font-mono text-xs">H</kbd>) to immediately mask every balance across charts, cards, and ledgers.
                        </p>
                      </div>
                    </>
                  )}

                  {/* SLIDE 3: SHARED SPACES */}
                  {slideIdx === 2 && (
                    <>
                      <div className="rounded-[24px] bg-gradient-to-b from-[#F7F5FF] to-[#FBFAFF] dark:from-[#1B1630] dark:to-[#12101D] border border-brand-ink/14 p-4 sm:p-5 space-y-3.5">
                        {/* Gliding 3-way lens switch */}
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="inline-flex rounded-xl bg-[#ECE8F8] dark:bg-[#231E3A] p-0.5">
                            {(
                              [
                                {key: 'combined', label: 'Combined'},
                                {key: 'mine', label: 'Mine'},
                                {key: 'together', label: 'Together'},
                              ] as const
                            ).map((lens) => {
                              const active = demoLens === lens.key;
                              return (
                                <button
                                  key={lens.key}
                                  type="button"
                                  onClick={() => {
                                    triggerHaptic('selection');
                                    setDemoLens(lens.key);
                                  }}
                                  className={`relative rounded-[10px] px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150 ${
                                    active
                                      ? 'bg-white dark:bg-[#14121F] shadow-xs text-[#111820] dark:text-[#F1F5F9]'
                                      : 'text-[#514E66] dark:text-[#9AA8B6]'
                                  }`}
                                >
                                  <span className="relative z-10">{lens.label}</span>
                                </button>
                              );
                            })}
                          </div>

                          <span className="text-sm font-semibold tabular-nums text-brand-ink">
                            <AnimatedCurrency value={visibleSharedTotal} currency="PHP" />
                          </span>
                        </div>

                        {/* Interactive Account Visibility Rows */}
                        <div className="space-y-2">
                          {SHARED_SPACE_ACCOUNTS.map((acc) => {
                            const visible =
                              demoLens === 'combined' || demoLens === acc.scope;
                            const isShared = acc.scope === 'together';
                            return (
                              <motion.div
                                key={acc.id}
                                animate={{opacity: visible ? 1 : 0.35, scale: visible ? 1 : 0.985}}
                                transition={{duration: 0.2}}
                                className="rounded-2xl bg-white dark:bg-[#14121F] border border-[#15102A]/[0.06] dark:border-white/[0.07] px-3.5 py-2.5 flex items-center justify-between gap-3"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                                      isShared
                                        ? 'bg-[#F3F0FF] dark:bg-[#221B3D] text-brand-ink'
                                        : 'bg-[#F1F0F6] dark:bg-[#1C192B] text-[#4E5D6C] dark:text-[#9AA8B6]'
                                    }`}
                                  >
                                    {isShared ? (
                                      <Users className="h-4 w-4" />
                                    ) : (
                                      <Lock className="h-3.5 w-3.5" />
                                    )}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="text-xs sm:text-sm font-semibold text-[#111820] dark:text-[#F1F5F9] truncate">
                                      {acc.name}
                                    </p>
                                    <p className="text-[11px] text-[#738291] dark:text-[#8A99A8] truncate">
                                      {acc.subtitle}
                                    </p>
                                  </div>
                                </div>
                                <span className="shrink-0 text-xs sm:text-sm font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                                  ₱{acc.amount.toLocaleString()}
                                </span>
                              </motion.div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#111820] dark:text-[#F1F5F9]">
                          Collaborate without losing privacy
                        </h2>
                        <p className="text-sm text-[#4E5D6C] dark:text-[#9AA8B6] leading-relaxed">
                          Create a Together Space in Settings for your partner, household, or trip group. Only items marked Together sync, and your personal accounts and pockets always stay yours alone.
                        </p>
                      </div>
                    </>
                  )}

                  {/* SLIDE 4: READY TO START */}
                  {slideIdx === 3 && (
                    <>
                      <div className="rounded-[24px] bg-gradient-to-b from-[#F7F5FF] to-[#FBFAFF] dark:from-[#1B1630] dark:to-[#12101D] border border-brand-ink/14 p-4 sm:p-5 space-y-3">
                        {[
                          {
                            icon: Wallet,
                            title: 'Accounts & Savings Pockets',
                            desc: 'Organize BPI, GoTyme, GCash, Maya & dedicated stashes',
                          },
                          {
                            icon: Globe2,
                            title: '160+ World Currencies',
                            desc: 'Automatic live FX conversion across accounts, transactions & portfolio',
                          },
                          {
                            icon: Compass,
                            title: 'Replay Anytime in Settings → Tutorial',
                            desc: 'Jump directly to any button spotlight whenever you need a refresher',
                          },
                        ].map((item, idx) => {
                          const Icon = item.icon;
                          return (
                            <motion.div
                              key={item.title}
                              initial={prefersReduced ? false : {opacity: 0, y: 8}}
                              animate={{opacity: 1, y: 0}}
                              transition={{
                                duration: 0.22,
                                delay: prefersReduced ? 0 : idx * 0.06,
                                ease: [0.16, 1, 0.3, 1],
                              }}
                              className="flex items-center gap-3 rounded-2xl bg-white dark:bg-[#14121F] border border-[#15102A]/[0.06] dark:border-white/[0.07] p-3"
                            >
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3F0FF] dark:bg-[#221B3D] text-brand-ink">
                                <Icon className="h-4 w-4" />
                              </span>
                              <div className="min-w-0">
                                <p className="text-xs sm:text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                                  {item.title}
                                </p>
                                <p className="text-[11px] text-[#738291] dark:text-[#8A99A8] leading-snug">
                                  {item.desc}
                                </p>
                              </div>
                            </motion.div>
                          );
                        })}
                      </div>

                      <div className="space-y-3">
                        <div className="space-y-1">
                          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#111820] dark:text-[#F1F5F9]">
                            Choose how you want to begin
                          </h2>
                          <p className="text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
                            Take the live button-by-button spotlight tour, load Philippine sample data, or jump right in.
                          </p>
                        </div>

                        <div className="space-y-2">
                          <button
                            type="button"
                            disabled={loadingSample}
                            onClick={() => {
                              onComplete();
                              onStartButtonTour();
                            }}
                            className="btn-primary w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold disabled:opacity-60"
                          >
                            <Compass className="h-4 w-4" />
                            <span>Start Interactive Button Tour</span>
                            <ArrowRight className="h-4 w-4" />
                          </button>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={loadingSample}
                              onClick={handleSeedClick}
                              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-2xl border border-brand-ink/25 bg-[#F3F0FF] dark:bg-[#221B3D] px-3.5 text-xs font-semibold text-brand-ink hover:bg-[#E9E2FF] dark:hover:bg-[#2D2452] disabled:opacity-60 transition"
                            >
                              {loadingSample ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Sparkles className="h-3.5 w-3.5" />
                              )}
                              <span>{loadingSample ? 'Loading Sample…' : 'Load PH Sample Data'}</span>
                            </button>

                            <button
                              type="button"
                              disabled={loadingSample}
                              onClick={onComplete}
                              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#0F0D18] px-3.5 text-xs font-semibold text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] disabled:opacity-60 transition"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Start Clean Slate</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Footer Navigation (hidden on final launchpad slide where CTAs are primary, kept crisp for Back) */}
            <div className="shrink-0 border-t border-[#15102A]/[0.06] dark:border-white/[0.07] bg-[#F8F7FC]/75 dark:bg-[#0F0D18]/75 px-5 sm:px-6 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={isFirst}
                onClick={() => goToSlide(slideIdx - 1)}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#ECEAF5] dark:hover:bg-[#1C192B] disabled:opacity-35 transition"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>

              <div className="flex items-center gap-2" aria-hidden="true">
                {Array.from({length: TOTAL_SLIDES}).map((_, idx) => (
                  <span
                    key={idx}
                    className={`h-1.5 w-2 rounded-full transition-[transform,opacity,background-color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                      idx === slideIdx
                        ? 'scale-x-[2] opacity-100 bg-brand-track'
                        : 'scale-x-100 opacity-60 bg-[#D4CFE6] dark:bg-[#312D46]'
                    }`}
                  />
                ))}
              </div>

              {!isLast ? (
                <button
                  type="button"
                  onClick={() => goToSlide(slideIdx + 1)}
                  className="btn-primary min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-4 text-xs font-semibold whitespace-nowrap"
                >
                  <span>Next</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onComplete}
                  className="min-h-[40px] inline-flex items-center gap-1 rounded-xl px-3 text-xs font-semibold text-brand-ink hover:bg-[#F3F0FF] dark:hover:bg-[#221B3D] transition whitespace-nowrap"
                >
                  <span>Enter App</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
  );
};
