import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {CheckCircle2, Info, RotateCcw, X} from 'lucide-react';
import {AnimatePresence, animate, motion, useMotionValue} from 'motion/react';
import {
  FLUID_SPRINGS,
  prefersReducedMotion,
  project,
  rubberband,
  VelocityTracker,
} from '../lib/fluidPhysics';
import {triggerHaptic} from '../lib/haptics';

export interface ToastOptions {
  actionLabel?: string;
  onAction?: () => void | Promise<void>;
  tone?: 'default' | 'success' | 'danger';
  durationMs?: number;
}

interface ToastState {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void | Promise<void>;
  tone: 'default' | 'success' | 'danger';
}

interface ToastContextValue {
  showToast: (message: string, options?: ToastOptions) => void;
  dismissToast: () => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
  dismissToast: () => {},
});

/**
 * Direct-manipulation translucent toast pill:
 * - Critically damped spring entry from bottom edge
 * - 1:1 Pointer Events drag with rubber-banding upward and momentum-projected flick-to-dismiss
 */
const FluidToastCard: React.FC<{
  toast: ToastState;
  actionBusy: boolean;
  onAction: () => void;
  onDismiss: () => void;
}> = ({toast, actionBusy, onAction, onDismiss}) => {
  const y = useMotionValue(0);
  const dragRef = useRef<{
    pointerId: number | null;
    startY: number;
    startVal: number;
    committed: boolean;
    tracker: VelocityTracker;
  }>({
    pointerId: null,
    startY: 0,
    startVal: 0,
    committed: false,
    tracker: new VelocityTracker(),
  });

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion()) return;
    if (e.target instanceof Element && e.target.closest('button')) return;
    y.stop();
    dragRef.current = {
      pointerId: e.pointerId,
      startY: e.clientY,
      startVal: y.get(),
      committed: false,
      tracker: new VelocityTracker(),
    };
    dragRef.current.tracker.reset(e.clientX, e.clientY, e.timeStamp || performance.now());
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const ds = dragRef.current;
    if (ds.pointerId !== e.pointerId) return;
    const dy = e.clientY - ds.startY;
    if (!ds.committed) {
      if (Math.abs(dy) < 6) return;
      ds.committed = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    }
    ds.tracker.add(e.clientX, e.clientY, e.timeStamp || performance.now());
    const raw = ds.startVal + dy;
    y.set(raw < 0 ? rubberband(raw, 120, 0.45) : raw);
  };

  const handlePointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const ds = dragRef.current;
    if (ds.pointerId !== e.pointerId) return;
    const wasCommitted = ds.committed;
    ds.pointerId = null;
    ds.committed = false;
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    }
    if (!wasCommitted) return;

    const {vy} = ds.tracker.getVelocity(e.timeStamp || performance.now());
    const currentY = y.get();
    const projectedY = currentY + project(vy, 0.992);

    if (currentY > 10 && projectedY > 44 && vy > -180) {
      triggerHaptic('selection');
      animate(y, 72, {...FLUID_SPRINGS.sheetExit, velocity: vy});
      onDismiss();
    } else {
      const spring = Math.abs(vy) > 150 || currentY < -4
        ? FLUID_SPRINGS.momentumBounce
        : FLUID_SPRINGS.gentleSettle;
      animate(y, 0, {...spring, velocity: vy});
    }
  };

  const reduced = prefersReducedMotion();

  return (
    <motion.div
      role="status"
      aria-live="polite"
      initial={reduced ? {opacity: 0} : {opacity: 0, y: 18, scale: 0.94}}
      animate={reduced ? {opacity: 1} : {opacity: 1, y: 0, scale: 1}}
      exit={reduced ? {opacity: 0} : {opacity: 0, y: 14, scale: 0.95}}
      transition={reduced ? {duration: 0.16} : FLUID_SPRINGS.disclosure}
      style={{transformOrigin: 'bottom center'}}
      className="fixed left-1/2 -translate-x-1/2 bottom-[calc(6.25rem+env(safe-area-inset-bottom))] lg:bottom-6 z-[60] w-[calc(100%-2rem)] max-w-md pointer-events-none flex justify-center"
    >
      <motion.div
        style={{y}}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        className="pointer-events-auto glass-toast select-none touch-none inline-flex items-center gap-2 rounded-2xl border border-white/10 text-white pl-4 pr-2 py-2 max-w-full cursor-grab active:cursor-grabbing"
      >
        {toast.tone === 'success' ? (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4ADEA8]" />
        ) : toast.tone === 'danger' ? (
          <Info className="h-4 w-4 shrink-0 text-[#F87D8A]" />
        ) : (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4ADEA8]" />
        )}

        <span className="text-xs sm:text-sm font-medium truncate">{toast.message}</span>

        {toast.actionLabel && toast.onAction && (
          <button
            type="button"
            disabled={actionBusy}
            onClick={onAction}
            className="ml-1 inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl bg-white/15 hover:bg-white/25 px-3 text-xs font-semibold text-[#C4B5FD] disabled:opacity-50"
          >
            <RotateCcw className="h-3 w-3" />
            {actionBusy ? 'Undoing…' : toast.actionLabel}
          </button>
        )}

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white/65 hover:text-white hover:bg-white/10"
        >
          <X className="h-4 w-4" />
        </button>
      </motion.div>
    </motion.div>
  );
};

export const ToastProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [toast, setToast] = useState<ToastState | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const timerRef = useRef<number | null>(null);
  const idRef = useRef(0);

  const dismissToast = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setToast(null);
    setActionBusy(false);
  }, []);

  const showToast = useCallback((message: string, options?: ToastOptions) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    idRef.current += 1;
    const tone = options?.tone ?? 'default';
    const next: ToastState = {
      id: idRef.current,
      message,
      actionLabel: options?.actionLabel,
      onAction: options?.onAction,
      tone,
    };
    setActionBusy(false);
    setToast(next);

    if (tone === 'success') triggerHaptic('success');
    else if (tone === 'danger') triggerHaptic('warning');

    const duration = options?.durationMs ?? (options?.onAction ? 5200 : 3200);
    timerRef.current = window.setTimeout(() => {
      setToast((cur) => (cur?.id === next.id ? null : cur));
      timerRef.current = null;
    }, duration);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleAction = async () => {
    if (!toast?.onAction || actionBusy) return;
    setActionBusy(true);
    try {
      await toast.onAction();
    } finally {
      dismissToast();
    }
  };

  return (
    <ToastContext.Provider value={{showToast, dismissToast}}>
      {children}
      <AnimatePresence>
        {toast && (
          <FluidToastCard
            key={toast.id}
            toast={toast}
            actionBusy={actionBusy}
            onAction={handleAction}
            onDismiss={dismissToast}
          />
        )}
      </AnimatePresence>
    </ToastContext.Provider>
  );
};

export const useToast = () => useContext(ToastContext);
