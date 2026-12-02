import React, {createContext, useCallback, useContext, useState} from 'react';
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
    <div className="pointer-events-auto glass-toast select-none inline-flex items-center gap-2 rounded-2xl border border-[#15102A]/[0.09] dark:border-white/[0.11] text-[#111820] dark:text-[#F1F5F9] pl-3.5 pr-2 py-2 max-w-[min(calc(100vw-2rem),28rem)]">
      {tone === 'danger' ? (
        <Info className="h-4 w-4 shrink-0 text-[#C84050] dark:text-[#F87D8A]" />
      ) : (
        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1F7A5A] dark:text-[#4ADEA8]" />
      )}

      <span className="text-xs sm:text-sm font-medium truncate">{message}</span>

      {actionLabel && onAction && (
        <button
          type="button"
          disabled={actionBusy}
          onClick={handleAction}
          className="ml-1 inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-xl bg-[#E6E6FA] hover:bg-[#D8D8FC] dark:bg-[#26233D] dark:hover:bg-[#312D4E] px-2.5 text-xs font-semibold text-brand-ink dark:text-[#D4D4FC] disabled:opacity-50 transition"
        >
          <RotateCcw className="h-3 w-3" />
          {actionBusy ? 'Undoing…' : actionLabel}
        </button>
      )}

      <button
        type="button"
        onClick={() => sonnerToast.dismiss(toastId)}
        aria-label="Dismiss notification"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[#738291] hover:text-[#111820] hover:bg-[#F1F0F6] dark:text-white/60 dark:hover:text-white dark:hover:bg-white/10 transition"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
};

export const ToastProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const dismissToast = useCallback(() => {
    sonnerToast.dismiss();
  }, []);

  const showToast = useCallback((message: string, options?: ToastOptions) => {
    const tone = options?.tone ?? 'default';

    if (tone === 'success') triggerHaptic('success');
    else if (tone === 'danger') triggerHaptic('warning');

    const duration = options?.durationMs ?? (options?.onAction ? 5200 : 3200);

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

  return (
    <ToastContext.Provider value={{showToast, dismissToast}}>
      {children}
      <Toaster
        position="top-right"
        visibleToasts={3}
        gap={10}
        offset={{top: 16, right: 16}}
        mobileOffset={{top: 14, left: 16, right: 16}}
        style={{zIndex: 60}}
        toastOptions={{
          unstyled: true,
          classNames: {
            toast: 'flex justify-center w-full pointer-events-none',
          },
        }}
      />
    </ToastContext.Provider>
  );
};

export const useToast = () => useContext(ToastContext);
