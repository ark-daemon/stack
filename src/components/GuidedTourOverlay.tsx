import React, {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Compass,
  X,
} from './icons';
import {AnimatePresence, motion, useReducedMotion} from 'motion/react';
import {MOTION_EASINGS} from '../lib/fluidPhysics';
import {triggerHaptic} from '../lib/haptics';
import {
  LIVE_TOUR_STEPS,
  type LiveTourStep,
  type TourActionType,
} from '../lib/tourSteps';
import type {NavTab} from '../types/finance';

export {LIVE_TOUR_STEPS, type LiveTourStep, type TourActionType};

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
  stepIndex: number;
  completedActions?: TourActionType[];
  onStepIndexChange: (nextIndex: number) => void;
  onClose: () => void;
  onNavigate: (tab: NavTab) => void;
  onPauseForAction: (type: TourActionType, currentStepIndex: number) => void;
  onInlineAction: (type: TourActionType) => void;
}

export const GuidedTourOverlay: React.FC<GuidedTourOverlayProps> = ({
  open,
  stepIndex,
  completedActions = [],
  onStepIndexChange,
  onClose,
  onNavigate,
  onPauseForAction,
  onInlineAction,
}) => {
  const safeIdx = Math.max(0, Math.min(LIVE_TOUR_STEPS.length - 1, stepIndex));
  const [direction, setDirection] = useState<1 | -1>(1);
  const [spotBox, setSpotBox] = useState<TargetBox | null>(null);
  const [viewport, setViewport] = useState(() =>
    typeof window !== 'undefined'
      ? {w: window.innerWidth, h: window.innerHeight}
      : {w: 1280, h: 800}
  );
  const [cardHeight, setCardHeight] = useState(290);
  const [jumpOpen, setJumpOpen] = useState(false);

  const prefersReduced = useReducedMotion();
  const cardRef = useRef<HTMLElement | null>(null);
  const onNavigateRef = useRef(onNavigate);
  onNavigateRef.current = onNavigate;

  const step = LIVE_TOUR_STEPS[safeIdx];

  const goToStep = useCallback(
    (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(LIVE_TOUR_STEPS.length - 1, nextIdx));
      triggerHaptic('selection');
      setDirection(clamped >= safeIdx ? 1 : -1);
      onStepIndexChange(clamped);
      setJumpOpen(false);
    },
    [safeIdx, onStepIndexChange]
  );

  // Close dropdown when reopened
  useEffect(() => {
    if (open) {
      setJumpOpen(false);
    }
  }, [open]);

  // Navigate workspace view for steps that showcase a specific screen and reset scroll instantly
  useLayoutEffect(() => {
    if (!open) return;
    if (typeof window !== 'undefined') {
      window.scrollTo({top: 0, behavior: 'instant' as ScrollBehavior});
    }
    if (step.tab) {
      onNavigateRef.current(step.tab);
    }
  }, [open, safeIdx, step.tab]);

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

    let observedTarget: HTMLElement | null = null;
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            scheduleMeasure();
          })
        : null;

    const measure = () => {
      const nextW = window.innerWidth;
      const nextH = window.innerHeight;
      setViewport((prev) => (prev.w === nextW && prev.h === nextH ? prev : {w: nextW, h: nextH}));

      if (cardRef.current) {
        const h = cardRef.current.getBoundingClientRect().height;
        if (h > 0) {
          setCardHeight((prev) => (Math.abs(prev - h) < 2 ? prev : h));
        }
      }

      const el = resolveTarget();
      if (resizeObserver && el !== observedTarget) {
        if (observedTarget) resizeObserver.unobserve(observedTarget);
        observedTarget = el;
        if (el) resizeObserver.observe(el);
      }

      if (!el) {
        setSpotBox((prev) => (prev === null ? prev : null));
        return;
      }

      const r = el.getBoundingClientRect();
      const computedRadius = parseFloat(window.getComputedStyle(el).borderRadius) || 14;
      const pad = 6;
      const isCircular = computedRadius >= Math.min(r.width, r.height) / 2 - 1;
      const rawLeft = Math.max(4, r.left - pad);
      const rawTop = Math.max(4, r.top - pad);
      const maxWidth = Math.max(24, nextW - rawLeft - 4);
      const maxHeight = Math.max(24, nextH - rawTop - 4);
      const nextBox: TargetBox = {
        top: rawTop,
        left: rawLeft,
        width: Math.min(r.width + pad * 2, maxWidth),
        height: Math.min(r.height + pad * 2, maxHeight),
        radius: isCircular
          ? (Math.min(r.width, r.height) + pad * 2) / 2
          : Math.min(22, computedRadius + 4),
      };
      setSpotBox((prev) => {
        if (
          prev &&
          Math.abs(prev.top - nextBox.top) < 0.5 &&
          Math.abs(prev.left - nextBox.left) < 0.5 &&
          Math.abs(prev.width - nextBox.width) < 0.5 &&
          Math.abs(prev.height - nextBox.height) < 0.5 &&
          Math.abs(prev.radius - nextBox.radius) < 0.5
        ) {
          return prev;
        }
        return nextBox;
      });
    };

    const initialEl = resolveTarget();
    if (initialEl) {
      initialEl.scrollIntoView({block: 'nearest', inline: 'nearest', behavior: 'instant' as ScrollBehavior});
    }

    let rafId = 0;
    const scheduleMeasure = () => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        measure();
      });
    };

    if (resizeObserver) {
      resizeObserver.observe(document.documentElement);
      if (cardRef.current) resizeObserver.observe(cardRef.current);
    }

    measure();
    const t1 = window.setTimeout(() => {
      const targetAfterNav = resolveTarget();
      if (targetAfterNav) {
        targetAfterNav.scrollIntoView({block: 'nearest', inline: 'nearest', behavior: 'instant' as ScrollBehavior});
      }
      measure();
    }, 90);
    const t2 = window.setTimeout(measure, 240);

    window.addEventListener('resize', scheduleMeasure);
    window.addEventListener('scroll', scheduleMeasure, {capture: true, passive: true});

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', scheduleMeasure);
      window.removeEventListener('scroll', scheduleMeasure, true);
    };
  }, [open, step.desktopSelector, step.mobileSelector, safeIdx, jumpOpen]);

  // Measure card height whenever step content changes
  useLayoutEffect(() => {
    if (!open || !cardRef.current) return;
    const h = cardRef.current.getBoundingClientRect().height;
    if (h > 0) setCardHeight(h);
  }, [open, safeIdx, jumpOpen]);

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
        if (safeIdx < LIVE_TOUR_STEPS.length - 1) {
          goToStep(safeIdx + 1);
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (safeIdx > 0) {
          goToStep(safeIdx - 1);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, safeIdx, goToStep, onClose]);

  const callout: CalloutPosition = (() => {
    const margin = 14;
    const gap = 14;
    const isDesktop = viewport.w >= 1024;
    // Keep mobile tour card cleanly clear of the floating bottom dock & Safari home indicator
    const bottomSafe = isDesktop ? margin : 92;
    const cardW = isDesktop ? 376 : Math.min(360, viewport.w - margin * 2);
    const maxUsableH = Math.max(180, viewport.h - margin - bottomSafe);
    const estH = Math.min(cardHeight, maxUsableH);
    const maxTop = Math.max(margin, viewport.h - estH - bottomSafe);

    if (!spotBox) {
      return {
        top: Math.max(margin, Math.min(maxTop, (viewport.h - bottomSafe - estH) / 2)),
        left: Math.max(margin, (viewport.w - cardW) / 2),
        width: cardW,
        placement: 'center',
        caretOffset: cardW / 2,
      };
    }

    const targetCenterX = spotBox.left + spotBox.width / 2;
    const targetCenterY = spotBox.top + spotBox.height / 2;
    const targetBottom = spotBox.top + spotBox.height;

    // On mobile viewports, keep the callout rock-steady in one of two predictable slots
    // (pinned cleanly above the bottom dock when target is upper-half, or cleanly below the top bar when target is lower-half)
    if (!isDesktop) {
      const centeredLeft = Math.max(margin, (viewport.w - cardW) / 2);
      const caretOffset = Math.max(24, Math.min(cardW - 24, targetCenterX - centeredLeft));
      if (targetCenterY > viewport.h * 0.55) {
        const top = Math.max(margin, Math.min(maxTop, Math.min(spotBox.top - estH - gap, 72)));
        return {top, left: centeredLeft, width: cardW, placement: 'top', caretOffset};
      }
      return {top: maxTop, left: centeredLeft, width: cardW, placement: 'center', caretOffset};
    }

    if (
      isDesktop &&
      spotBox.left + spotBox.width < 320 &&
      viewport.w - (spotBox.left + spotBox.width) > cardW + gap + margin
    ) {
      const left = spotBox.left + spotBox.width + gap;
      const rawTop = targetCenterY - estH / 2;
      const top = Math.max(margin, Math.min(maxTop, rawTop));
      const caretOffset = Math.max(24, Math.min(estH - 24, targetCenterY - top));
      return {top, left, width: cardW, placement: 'right', caretOffset};
    }

    const spaceBelow = viewport.h - bottomSafe - (targetBottom + gap);
    const spaceAbove = spotBox.top - gap - margin;
    const rawLeft = targetCenterX - cardW / 2;
    const left = Math.max(margin, Math.min(viewport.w - cardW - margin, rawLeft));
    const caretOffset = Math.max(24, Math.min(cardW - 24, targetCenterX - left));

    if (spaceBelow >= estH || (spaceBelow >= spaceAbove && spaceBelow >= 170)) {
      const top = Math.max(margin, Math.min(maxTop, targetBottom + gap));
      return {top, left, width: cardW, placement: 'bottom', caretOffset};
    }

    if (spaceAbove >= estH || spaceAbove >= 170) {
      const top = Math.max(margin, Math.min(maxTop, spotBox.top - estH - gap));
      return {top, left, width: cardW, placement: 'top', caretOffset};
    }

    // Large target occupies most of mobile viewport — dock callout cleanly at the bottom safe band
    return {
      top: maxTop,
      left: Math.max(margin, (viewport.w - cardW) / 2),
      width: cardW,
      placement: 'center',
      caretOffset: cardW / 2,
    };
  })();

  const StepIcon = step.icon;
  const isFirst = safeIdx === 0;
  const isLast = safeIdx === LIVE_TOUR_STEPS.length - 1;
  const actionDone = Boolean(step.actionType && completedActions.includes(step.actionType));

  const calloutOrigin = (() => {
    if (callout.placement === 'right') {
      return {
        transformOrigin: `0px ${callout.caretOffset.toFixed(1)}px`,
        enterX: -10,
        enterY: 0,
      };
    }
    if (callout.placement === 'bottom') {
      return {
        transformOrigin: `${callout.caretOffset.toFixed(1)}px 0px`,
        enterX: 0,
        enterY: -10,
      };
    }
    if (callout.placement === 'top') {
      return {
        transformOrigin: `${callout.caretOffset.toFixed(1)}px 100%`,
        enterX: 0,
        enterY: 10,
      };
    }
    return {
      transformOrigin: '50% 100%',
      enterX: 0,
      enterY: 12,
    };
  })();

  const handleActionClick = () => {
    if (!step.actionType) return;
    triggerHaptic('selection');
    if (step.pausesTourOnAction) {
      onPauseForAction(step.actionType, safeIdx);
    } else {
      onInlineAction(step.actionType);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          key="stakd-spotlight-tour"
          className="fixed inset-0 z-[47] pointer-events-none"
          aria-live="polite"
        >
          {/* Dimmed SVG Backdrop (pointer-events-none so the spotlighted button itself stays clickable!) */}
          <motion.div
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            transition={{duration: 0.16, ease: MOTION_EASINGS.easeOut}}
            aria-hidden="true"
            className="fixed inset-0 pointer-events-none"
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
                          ? {duration: 0}
                          : {type: 'spring', stiffness: 420, damping: 34}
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

          {/* Click-Catcher Edges Leaving the Highlighted Button Cutout Interactive */}
          {spotBox ? (
            <>
              <div
                aria-hidden="true"
                className="fixed left-0 right-0 top-0 pointer-events-auto"
                style={{height: Math.max(0, spotBox.top)}}
              />
              <div
                aria-hidden="true"
                className="fixed left-0 right-0 bottom-0 pointer-events-auto"
                style={{top: spotBox.top + spotBox.height}}
              />
              <div
                aria-hidden="true"
                className="fixed left-0 pointer-events-auto"
                style={{
                  top: spotBox.top,
                  height: spotBox.height,
                  width: Math.max(0, spotBox.left),
                }}
              />
              <div
                aria-hidden="true"
                className="fixed right-0 pointer-events-auto"
                style={{
                  top: spotBox.top,
                  height: spotBox.height,
                  left: spotBox.left + spotBox.width,
                }}
              />
            </>
          ) : (
            <div aria-hidden="true" className="fixed inset-0 pointer-events-auto" />
          )}

          {/* Gliding Violet Focus Ring Around the Highlighted Button */}
          {spotBox && (
            <motion.div
              key={step.id}
              aria-hidden="true"
              initial={
                prefersReduced
                  ? {opacity: 0, x: spotBox.left, y: spotBox.top}
                  : {opacity: 0, scale: 0.96, x: spotBox.left, y: spotBox.top}
              }
              animate={{
                opacity: 1,
                scale: 1,
                x: spotBox.left,
                y: spotBox.top,
              }}
              exit={{opacity: 0}}
              transition={
                prefersReduced
                  ? {duration: 0.12, ease: MOTION_EASINGS.easeOut}
                  : {duration: 0.22, ease: MOTION_EASINGS.easeOut}
              }
              style={{
                width: spotBox.width,
                height: spotBox.height,
                borderRadius: spotBox.radius,
              }}
              className="pointer-events-none fixed top-0 left-0 z-[48] border-2 border-brand-ink shadow-[0_0_0_5px_rgba(122,115,196,0.22),0_0_28px_rgba(122,115,196,0.26)] dark:shadow-[0_0_0_5px_rgba(204,204,255,0.22),0_0_28px_rgba(204,204,255,0.24)]"
            />
          )}

          {/* Anchored Floating Tour Callout Card (instant deterministic top/left placement so Next/Finish never drift mid-click) */}
          <motion.aside
            ref={cardRef}
            data-tour-overlay
            role="dialog"
            aria-modal="false"
            aria-label={`Interactive Tour: ${step.title}`}
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            transition={{duration: 0.12, ease: MOTION_EASINGS.easeOut}}
            style={{
              top: Math.round(callout.top),
              left: Math.round(callout.left),
              width: Math.round(callout.width),
              transformOrigin: calloutOrigin.transformOrigin,
            }}
            onClick={(e) => e.stopPropagation()}
            className="pointer-events-auto fixed z-[50] max-h-[calc(100dvh-108px)] rounded-[24px] bg-white dark:bg-[var(--surface-card)] border border-brand-ink/25 shadow-[0_24px_64px_-12px_rgba(20,14,48,0.42)] dark:shadow-[0_28px_76px_-12px_rgba(0,0,0,0.82)]"
          >
            {callout.placement === 'right' && (
              <span
                aria-hidden="true"
                style={{top: callout.caretOffset - 7}}
                className="pointer-events-none absolute -left-[7px] h-3.5 w-3.5 rotate-45 rounded-[2px] bg-white dark:bg-[var(--surface-card)] border-l border-b border-brand-ink/25"
              />
            )}
            {callout.placement === 'bottom' && (
              <span
                aria-hidden="true"
                style={{left: callout.caretOffset - 7}}
                className="pointer-events-none absolute -top-[7px] h-3.5 w-3.5 rotate-45 rounded-[2px] bg-white dark:bg-[var(--surface-card)] border-l border-t border-brand-ink/25"
              />
            )}
            {callout.placement === 'top' && (
              <span
                aria-hidden="true"
                style={{left: callout.caretOffset - 7}}
                className="pointer-events-none absolute -bottom-[7px] h-3.5 w-3.5 rotate-45 rounded-[2px] bg-white dark:bg-[var(--surface-card)] border-r border-b border-brand-ink/25"
              />
            )}

            <div className="overflow-y-auto overscroll-contain max-h-[calc(100dvh-110px)] rounded-[24px]">
              {/* Compact Segmented Progress Bar (no role="tab" so coarse-pointer min-h rules never blow segments into giant circles) */}
              <div
                data-tour-progress-bar
                role="progressbar"
                aria-label="Tour progress"
                aria-valuemin={1}
                aria-valuemax={LIVE_TOUR_STEPS.length}
                aria-valuenow={safeIdx + 1}
                className="px-4 sm:px-5 pt-2.5 flex items-center gap-1.5"
              >
                {LIVE_TOUR_STEPS.map((item, idx) => {
                  const visited = idx <= safeIdx;
                  const active = idx === safeIdx;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-label={`Jump to step ${idx + 1}: ${item.title}`}
                      aria-current={active ? 'step' : undefined}
                      onClick={() => goToStep(idx)}
                      className="no-press group flex-1 py-1.5 !min-h-0 flex items-center focus-visible:outline-none"
                    >
                      <span
                        data-tour-progress-segment
                        className={`block h-1.5 w-full rounded-full transition-colors duration-150 ${
                          active
                            ? 'bg-brand-track'
                            : visited
                              ? 'bg-brand-track/55'
                              : 'bg-[#ECE8F8] dark:bg-white/[0.12] group-hover:bg-[#D5CCF0] dark:group-hover:bg-white/[0.22]'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-1.5 space-y-3">
                {/* Header Row */}
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink">
                      <StepIcon className="h-4.5 w-4.5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setJumpOpen((v) => !v)}
                          aria-expanded={jumpOpen}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#E6E6FA] dark:bg-[#21203B] px-2 py-0.5 text-[11px] font-semibold text-brand-ink hover:bg-[#EAE3FF] dark:hover:bg-[#2C244E] transition"
                        >
                          <span data-tour-step-label className="tabular-nums">
                            Step {safeIdx + 1} of {LIVE_TOUR_STEPS.length}
                          </span>
                          <ChevronDown
                            className={`h-3 w-3 transition-transform duration-150 ${
                              jumpOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                        {step.shortcut && (
                          <kbd className="desktop-kbd-only rounded border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F7F7FA] dark:bg-[var(--surface-input)] px-1.5 py-0.5 font-mono text-[10px] text-[#514E66] dark:text-[#A39EB8]">
                            {step.shortcut}
                          </kbd>
                        )}
                      </div>
                      <h3 className="mt-0.5 font-display text-base font-semibold text-[#141224] dark:text-[#F3F2FA] leading-snug">
                        {step.title}
                      </h3>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close interactive tour"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[#76728C] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] hover:text-[#141224] dark:hover:text-white transition"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Quick Jump Directory */}
                <AnimatePresence initial={false}>
                  {jumpOpen && (
                    <motion.div
                      initial={prefersReduced ? {opacity: 0} : {opacity: 0, y: -4, scale: 0.97}}
                      animate={prefersReduced ? {opacity: 1} : {opacity: 1, y: 0, scale: 1}}
                      exit={prefersReduced ? {opacity: 0} : {opacity: 0, y: -4, scale: 0.97}}
                      transition={{duration: 0.14, ease: MOTION_EASINGS.easeOut}}
                      style={{transformOrigin: 'top left'}}
                    >
                      <div className="max-h-48 overflow-y-auto overscroll-contain rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] p-1.5 space-y-0.5">
                        {LIVE_TOUR_STEPS.map((item, idx) => {
                          const Icon = item.icon;
                          const active = idx === safeIdx;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => goToStep(idx)}
                              className={`w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium transition ${
                                active
                                  ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
                                  : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-white dark:hover:bg-[#2A2B2E] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
                              }`}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <Icon className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">{item.title}</span>
                              </span>
                              <span className="text-[10px] tabular-nums opacity-70 shrink-0">
                                {idx + 1}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Directional Step Copy (single-render fade without popLayout dual-height jitter) */}
                <motion.div
                  key={step.id}
                  initial={prefersReduced ? false : {opacity: 0, x: direction * 6}}
                  animate={{opacity: 1, x: 0}}
                  transition={{duration: 0.12, ease: MOTION_EASINGS.easeOut}}
                  className="space-y-2.5"
                >
                  <p className="text-[13px] text-[#3F4B59] dark:text-[#B4C0CE] leading-relaxed">
                    {step.body}
                  </p>

                  <div className="flex items-start gap-2 rounded-xl bg-[#F8F7FC] dark:bg-[var(--surface-input)] border border-[#15102A]/[0.05] dark:border-white/[0.06] px-3 py-2 text-xs text-[#514E66] dark:text-[#9AA8B6] leading-relaxed">
                    <Check className="h-3.5 w-3.5 mt-0.5 shrink-0 text-brand-ink" />
                    <span>{step.tip}</span>
                  </div>

                  {step.actionLabel && step.actionType && (
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        onClick={handleActionClick}
                        className={`w-full min-h-[40px] inline-flex items-center justify-center gap-2 rounded-xl border px-3.5 text-xs font-semibold transition ${
                          actionDone
                            ? 'border-cf-pos/30 bg-cf-pos-soft text-cf-pos'
                            : 'border-brand-ink/25 bg-[#E6E6FA] dark:bg-[#21203B] hover:bg-[#E9E2FF] dark:hover:bg-[#2C234F] text-brand-ink'
                        }`}
                      >
                        {actionDone ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Compass className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {actionDone ? `${step.actionLabel} again` : step.actionLabel}
                        </span>
                        {actionDone && (
                          <span className="ml-1 rounded-full bg-current/15 px-1.5 py-0.5 text-[10px]">
                            Tried
                          </span>
                        )}
                      </button>
                      {step.pausesTourOnAction && (
                        <p className="text-center text-[11px] text-[#738291] dark:text-[#8A99A8]">
                          Opens live. The tour continues automatically when you close it.
                        </p>
                      )}
                    </div>
                  )}
                </motion.div>

                {/* Footer Controls */}
                <div className="pt-2.5 border-t border-[#15102A]/[0.07] dark:border-white/[0.08] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={isFirst}
                    onClick={() => goToStep(safeIdx - 1)}
                    className="min-h-[36px] inline-flex items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-[#514E66] dark:text-[#A39EB8] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] disabled:opacity-35 transition"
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
                      onClick={() => goToStep(safeIdx + 1)}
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
                      <span>Finish tour</span>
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
