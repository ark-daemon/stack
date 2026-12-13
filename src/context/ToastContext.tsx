import React, {createContext, useCallback, useContext, useEffect, useMemo, useState} from 'react';
import {CheckCircle2, Info, RotateCcw, X} from '../components/icons';
import {Toaster, toast as sonnerToast} from 'sonner';
import {triggerHaptic} from '../lib/haptics';

export interface ToastOptions {
  actionLabel?: string;
  onAction?: () => void | Promise<void>;
  tone?: 'default' | 'success' | 'danger';
  durationMs?: number;
}

interface ToastContextValue {
  showToast: (message: string, options?: ToastOptions) => void;
  dismissToast: () => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
  dismissToast: () => {},
});

interface StakdToastCardProps {
  toastId: string | number;
  message: string;
  tone: 'default' | 'success' | 'danger';
  actionLabel?: string;
  onAction?: () => void | Promise<void>;
}

const StakdToastCard: React.FC<StakdToastCardProps> = ({
  toastId,
  message,
  tone,
  actionLabel,
  onAction,
}) => {
  const [actionBusy, setActionBusy] = useState(false);

  const handleAction = async () => {
    if (!onAction || actionBusy) return;
    setActionBusy(true);
    try {
      await onAction();
    } finally {
      sonnerToast.dismiss(toastId);
    }
  };

  return (
    <div className="pointer-events-auto glass-toast select-none flex w-[min(calc(100vw-2rem),410px)] sm:w-auto sm:min-w-[340px] sm:max-w-[440px] items-center justify-between gap-3 rounded-2xl border border-[#15102A]/[0.09] dark:border-white/[0.1] text-[#1E1D26] dark:text-[#F4F4F6] pl-4 pr-2 py-2.5">
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        {tone === 'danger' ? (
          <Info className="h-4 w-4 shrink-0 text-[#C84050] dark:text-[#F87D8A]" />
        ) : (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1F7A5A] dark:text-[#4ADEA8]" />
        )}

        <span className="text-[13px] font-medium truncate">{message}</span>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {actionLabel && onAction && (
          <button
            type="button"
            disabled={actionBusy}
            onClick={handleAction}
            className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-xl bg-primary hover:bg-primary-hover px-2.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
          >
            <RotateCcw className="h-3 w-3" />
            {actionBusy ? 'Undoing…' : actionLabel}
          </button>
        )}

        <button
          type="button"
          onClick={() => sonnerToast.dismiss(toastId)}
          aria-label="Dismiss notification"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-[#738291] hover:text-[#111820] hover:bg-[#F1F0F6] dark:text-white/60 dark:hover:text-white dark:hover:bg-white/10"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};

function useIsDesktopViewport(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return isDesktop;
}

const TOASTER_OFFSET = {top: 16} as const;
const TOASTER_MOBILE_OFFSET = {top: 64, left: 16, right: 16} as const;
const TOASTER_STYLE = {zIndex: 9990, pointerEvents: 'none'} as const;
const TOASTER_OPTIONS = {
  unstyled: true,
  classNames: {
    toast: 'flex justify-center w-full pointer-events-none',
  },
} as const;

export const ToastProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const isDesktop = useIsDesktopViewport();
  void isDesktop;

  const dismissToast = useCallback(() => {
    sonnerToast.dismiss();
  }, []);

  const showToast = useCallback((message: string, options?: ToastOptions) => {
    const tone = options?.tone ?? 'default';

    if (tone === 'success') triggerHaptic('success');
    else if (tone === 'danger') triggerHaptic('warning');

    const duration = options?.durationMs ?? (options?.onAction ? 4500 : 2800);

    sonnerToast.custom(
      (toastId) => (
        <StakdToastCard
          toastId={toastId}
          message={message}
          tone={tone}
          actionLabel={options?.actionLabel}
          onAction={options?.onAction}
        />
      ),
      {duration}
    );
  }, []);

  const value = useMemo<ToastContextValue>(
    () => ({showToast, dismissToast}),
    [showToast, dismissToast]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <Toaster
        position="top-center"
        expand={false}
        visibleToasts={3}
        gap={8}
        offset={TOASTER_OFFSET}
        mobileOffset={TOASTER_MOBILE_OFFSET}
        style={TOASTER_STYLE}
        toastOptions={TOASTER_OPTIONS}
      />
    </ToastContext.Provider>
  );
};

export const useToast = () => useContext(ToastContext);
