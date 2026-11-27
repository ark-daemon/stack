import React, {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Compass,
  X,
} from 'lucide-react';
import {AnimatePresence, motion, useReducedMotion} from 'motion/react';
import {FLUID_SPRINGS} from '../lib/fluidPhysics';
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
  const [viewport, setViewport] = useState({w: 1280, h: 800});
  const [cardHeight, setCardHeight] = useState(310);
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

  // Navigate workspace view for steps that showcase a specific screen
  useEffect(() => {
    if (!open || !step.tab) return;
    onNavigateRef.current(step.tab);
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

    const measure = () => {
      const nextW = window.innerWidth;
      const nextH = window.innerHeight;
      setViewport((prev) => (prev.w === nextW && prev.h === nextH ? prev : {w: nextW, h: nextH}));

      if (cardRef.current) {
        const h = cardRef.current.getBoundingClientRect().height;
        if (h > 0) {
          setCardHeight((prev) => (Math.abs(prev - h) < 0.5 ? prev : h));
        }
      }

      const el = resolveTarget();
      if (!el) {
        setSpotBox((prev) => (prev === null ? prev : null));
        return;
      }

      const r = el.getBoundingClientRect();
      const computedRadius = parseFloat(window.getComputedStyle(el).borderRadius) || 14;
      const pad = 6;
      const isCircular = computedRadius >= Math.min(r.width, r.height) / 2 - 1;
      const nextBox: TargetBox = {
        top: Math.max(4, r.top - pad),
        left: Math.max(4, r.left - pad),
        width: r.width + pad * 2,
        height: r.height + pad * 2,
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
      initialEl.scrollIntoView({block: 'nearest', inline: 'nearest', behavior: 'smooth'});
    }

    let rafId = 0;
    const scheduleMeasure = () => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        measure();
      });
    };

    measure();
    const t1 = window.setTimeout(measure, 120);
    const t2 = window.setTimeout(measure, 320);

    window.addEventListener('resize', scheduleMeasure);
    window.addEventListener('scroll', scheduleMeasure, {capture: true, passive: true});

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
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
    const gap = 16;
    const isDesktop = viewport.w >= 1024;
    const cardW = isDesktop ? 376 : Math.min(360, viewport.w - margin * 2);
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

    if (
      isDesktop &&
      spotBox.left + spotBox.width < 320 &&
      viewport.w - (spotBox.left + spotBox.width) > cardW + gap + margin
    ) {
      const left = spotBox.left + spotBox.width + gap;
      const rawTop = targetCenterY - estH / 2;
      const top = Math.max(margin, Math.min(viewport.h - estH - margin, rawTop));
      const caretOffset = Math.max(24, Math.min(estH - 24, targetCenterY - top));
      return {top, left, width: cardW, placement: 'right', caretOffset};
    }

    if (spotBox.top > viewport.h / 2) {
      const top = Math.max(margin, spotBox.top - estH - gap);
      const rawLeft = targetCenterX - cardW / 2;
      const left = Math.max(margin, Math.min(viewport.w - cardW - margin, rawLeft));
      const caretOffset = Math.max(24, Math.min(cardW - 24, targetCenterX - left));
      return {top, left, width: cardW, placement: 'top', caretOffset};
    }

    const top = Math.min(viewport.h - estH - margin, spotBox.top + spotBox.height + gap);
    const rawLeft = targetCenterX - cardW / 2;
    const left = Math.max(margin, Math.min(viewport.w - cardW - margin, rawLeft));
    const caretOffset = Math.max(24, Math.min(cardW - 24, targetCenterX - left));
    return {top, left, width: cardW, placement: 'bottom', caretOffset};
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
            transition={{duration: 0.16}}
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
                          ? {duration: 0.1}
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
                  ? {duration: 0.1}
                  : {duration: 0.22, ease: [0.23, 1, 0.32, 1]}
              }
              style={{
                width: spotBox.width,
                height: spotBox.height,
                borderRadius: spotBox.radius,
              }}
              className="pointer-events-none fixed top-0 left-0 z-[48] border-2 border-[#5B3FD1] dark:border-[#A78BFA] shadow-[0_0_0_5px_rgba(91,63,209,0.22),0_0_28px_rgba(91,63,209,0.28)] dark:shadow-[0_0_0_5px_rgba(167,139,250,0.26),0_0_28px_rgba(167,139,250,0.28)]"
            />
          )}

          {/* Anchored Floating Tour Callout Card */}
          <motion.aside
            ref={cardRef}
            role="dialog"
            aria-modal="false"
            aria-label={`Interactive Tour: ${step.title}`}
            initial={
              prefersReduced
                ? {opacity: 0, x: callout.left, y: callout.top}
                : {
                    opacity: 0,
                    scale: 0.93,
                    x: callout.left + calloutOrigin.enterX,
                    y: callout.top + calloutOrigin.enterY,
                  }
            }
            animate={{
              opacity: 1,
              scale: 1,
              x: callout.left,
              y: callout.top,
            }}
            exit={
              prefersReduced
                ? {opacity: 0}
                : {
                    opacity: 0,
                    scale: 0.93,
                    x: callout.left + calloutOrigin.enterX,
                    y: callout.top + calloutOrigin.enterY,
                  }
            }
            transition={
              prefersReduced
                ? {duration: 0.12}
                : {type: 'spring', stiffness: 380, damping: 32}
            }
            style={{width: callout.width, transformOrigin: calloutOrigin.transformOrigin}}
            onClick={(e) => e.stopPropagation()}
            className="pointer-events-auto fixed top-0 left-0 z-[50] rounded-[24px] bg-white dark:bg-[#14121F] border border-[#5B3FD1]/25 dark:border-[#A78BFA]/30 shadow-[0_24px_64px_-12px_rgba(20,14,48,0.42)] dark:shadow-[0_28px_76px_-12px_rgba(0,0,0,0.82)]"
          >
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
              {/* Interactive Segmented Step Pills */}
              <div className="px-4 sm:px-5 pt-3.5 flex items-center gap-1.5" role="tablist" aria-label="Tour progress">
                {LIVE_TOUR_STEPS.map((item, idx) => {
                  const visited = idx <= safeIdx;
                  const active = idx === safeIdx;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      aria-label={`Jump to step ${idx + 1}: ${item.title}`}
                      onClick={() => goToStep(idx)}
                      className={`h-1.5 flex-1 rounded-full transition-colors duration-150 ${
                        visited
                          ? 'bg-[#5B3FD1] dark:bg-[#A78BFA]'
                          : 'bg-[#ECE8F8] dark:bg-[#231E3A] hover:bg-[#D5CCF0] dark:hover:bg-[#322B50]'
                      }`}
                    />
                  );
                })}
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
                          <span className="tabular-nums">
                            Step {safeIdx + 1} of {LIVE_TOUR_STEPS.length}
                          </span>
                          <ChevronDown
                            className={`h-3 w-3 transition-transform duration-150 ${
                              jumpOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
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

                {/* Quick Jump Directory */}
                <AnimatePresence initial={false}>
                  {jumpOpen && (
                    <motion.div
                      initial={{opacity: 0, height: 0, scale: 0.97}}
                      animate={{opacity: 1, height: 'auto', scale: 1}}
                      exit={{opacity: 0, height: 0, scale: 0.97}}
                      transition={{duration: 0.14, ease: [0.16, 1, 0.3, 1]}}
                      style={{transformOrigin: 'top left'}}
                      className="overflow-hidden"
                    >
                      <div className="max-h-48 overflow-y-auto rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] p-1.5 space-y-0.5">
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
                    initial={prefersReduced ? {opacity: 0} : {opacity: 0, x: direction * 10}}
                    animate={prefersReduced ? {opacity: 1} : {opacity: 1, x: 0}}
                    exit={prefersReduced ? {opacity: 0} : {opacity: 0, x: direction * -8}}
                    transition={{duration: 0.14, ease: [0.16, 1, 0.3, 1]}}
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
                      <div className="space-y-1.5">
                        <button
                          type="button"
                          onClick={handleActionClick}
                          className={`w-full min-h-[40px] inline-flex items-center justify-center gap-2 rounded-xl border px-3.5 text-xs font-semibold transition ${
                            actionDone
                              ? 'border-[#1F7A5A]/30 bg-[#EAF5F0] dark:bg-[#132C23] text-[#1F7A5A] dark:text-[#4ADEA8]'
                              : 'border-[#5B3FD1]/25 dark:border-[#A78BFA]/30 bg-[#F3F0FF] dark:bg-[#221B3D] hover:bg-[#E9E2FF] dark:hover:bg-[#2C234F] text-[#5B3FD1] dark:text-[#A78BFA]'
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
                            <span className="ml-1 rounded-full bg-[#1F7A5A]/15 px-1.5 py-0.5 text-[10px]">
                              Tried
                            </span>
                          )}
                        </button>
                        {step.pausesTourOnAction && (
                          <p className="text-center text-[11px] text-[#738291] dark:text-[#8A99A8]">
                            Opens live — tour continues automatically when you close it.
                          </p>
                        )}
                      </div>
                    )}
                  </motion.div>
                </AnimatePresence>

                {/* Footer Controls */}
                <div className="pt-2.5 border-t border-[#15102A]/[0.07] dark:border-white/[0.08] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={isFirst}
                    onClick={() => goToStep(safeIdx - 1)}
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
