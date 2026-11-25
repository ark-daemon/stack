import React, {createContext, useCallback, useContext, useState} from 'react';
import {CheckCircle2, Info, RotateCcw, X} from 'lucide-react';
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
    <div className="pointer-events-auto glass-toast select-none inline-flex items-center gap-2 rounded-2xl border border-white/10 text-white pl-4 pr-2 py-2 max-w-[min(calc(100vw-2rem),28rem)]">
      {tone === 'danger' ? (
        <Info className="h-4 w-4 shrink-0 text-[#F87D8A]" />
      ) : (
        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4ADEA8]" />
      )}

      <span className="text-xs sm:text-sm font-medium truncate">{message}</span>

      {actionLabel && onAction && (
        <button
          type="button"
          disabled={actionBusy}
          onClick={handleAction}
          className="ml-1 inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl bg-white/15 hover:bg-white/25 px-3 text-xs font-semibold text-[#C4B5FD] disabled:opacity-50"
        >
          <RotateCcw className="h-3 w-3" />
          {actionBusy ? 'Undoing…' : actionLabel}
        </button>
      )}

      <button
        type="button"
        onClick={() => sonnerToast.dismiss(toastId)}
        aria-label="Dismiss notification"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white/65 hover:text-white hover:bg-white/10"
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
        position="bottom-center"
        visibleToasts={3}
        gap={10}
        offset={{bottom: 24}}
        mobileOffset={{bottom: 100, left: 16, right: 16}}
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
