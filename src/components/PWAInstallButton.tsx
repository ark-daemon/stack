import React, {useEffect, useRef, useState} from 'react';
import {Download, PlusSquare, Share, Smartphone, WifiOff, X} from 'lucide-react';
import {motion} from 'motion/react';
import {useOnlineStatus, usePWAInstall} from '../hooks/usePWAInstall';
import {useFluidSheet} from '../lib/triggerOrigin';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({variant = 'compact'}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const triggerBtnRef = useRef<HTMLButtonElement>(null);

  const {rendered, isDragging, panelRef, panelStyle, backdropStyle, dragHandlers} = useFluidSheet({
    open: showGuide,
    onClose: () => setShowGuide(false),
    triggerRef: triggerBtnRef,
    enableDrag: true,
    pushBackCanvas: true,
  });

  useEffect(() => {
    if (!showGuide) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showGuide]);

  if (isInstalled) {
    if (variant === 'card') {
      return (
        <div className="rounded-[28px] bg-[#F3F0FF] dark:bg-[#221B3D] border border-[#5B3FD1]/18 dark:border-[#A78BFA]/20 p-5 text-sm text-[#5B3FD1] dark:text-[#A78BFA]">
          <p className="font-medium">Installed on this device</p>
          <p className="mt-1 text-xs opacity-85">
            stakd is running in standalone app mode with offline support enabled.
          </p>
        </div>
      );
    }
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      {variant === 'card' ? (
        <div className="surface-card rounded-[28px] p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="icon-squircle flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F3F0FF] dark:bg-[#221B3D] text-[#5B3FD1] dark:text-[#A78BFA]">
                <Smartphone className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  Install stakd on your phone or desktop
                </h3>
                <p className="mt-1 text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
                  {isIOS
                    ? 'Add stakd to your iPhone or iPad home screen for full-screen access and offline logging.'
                    : 'Install as a lightweight app for one-tap launch and seamless offline syncing.'}
                </p>
              </div>
            </div>
            <button
              ref={triggerBtnRef}
              type="button"
              onClick={handleClick}
              className="btn-primary inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-medium transition whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              {isInstallable ? 'Install App' : isIOS ? 'iOS Install Guide' : 'How to Install'}
            </button>
          </div>
        </div>
      ) : (
        <button
          ref={triggerBtnRef}
          type="button"
          onClick={handleClick}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] px-4 py-2 text-sm font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] transition whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4 text-[#5B3FD1] dark:text-[#A78BFA]" />
          <span>{isInstallable ? 'Install App' : isIOS ? 'Install on iOS' : 'Install App'}</span>
        </button>
      )}

      {rendered && (
        <motion.div
          style={backdropStyle}
          className={`fixed inset-0 z-50 flex items-end sm:items-center justify-center glass-backdrop p-0 sm:p-4 ${
            showGuide ? '' : 'pointer-events-none'
          }`}
          onClick={() => {
            if (showGuide) setShowGuide(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Install stakd guide"
        >
          <motion.div
            ref={panelRef}
            style={panelStyle}
            className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[#14121F] border border-[#15102A]/[0.07] dark:border-white/[0.08] p-6 pb-8 sm:pb-6 glass-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              {...dragHandlers}
              className={`sm:hidden pb-4 -mt-2 flex justify-center select-none touch-none ${
                isDragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
            >
              <div
                className={`h-1.5 w-10 origin-center rounded-full transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                  isDragging
                    ? 'scale-x-[1.2] bg-[#9A95B2] dark:bg-[#5B5578]'
                    : 'scale-x-100 bg-[#D4D0E5] dark:bg-[#332E4A]'
                }`}
              />
            </div>
            <div className="flex items-center justify-between gap-4">
              <h3 className="text-lg font-semibold text-[#111820] dark:text-[#F1F5F9]">
                {isIOS ? 'Install stakd on iPhone / iPad' : 'Install stakd App'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="flex h-10 w-10 items-center justify-center rounded-xl text-[#4E5D6C] hover:bg-[#F1F0F6] dark:text-[#9AA8B6] dark:hover:bg-[#1C192B] transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-3.5 text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
                <li className="flex items-start gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#F3F0FF] dark:bg-[#221B3D] text-xs font-semibold text-[#5B3FD1] dark:text-[#A78BFA]">
                    1
                  </span>
                  <span className="pt-0.5">
                    Tap the <strong className="text-[#111820] dark:text-[#F1F5F9] inline-flex items-center gap-1">Share <Share className="h-3.5 w-3.5 inline" /></strong> button in Safari&apos;s bottom toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#F3F0FF] dark:bg-[#221B3D] text-xs font-semibold text-[#5B3FD1] dark:text-[#A78BFA]">
                    2
                  </span>
                  <span className="pt-0.5">
                    Scroll down and tap <strong className="text-[#111820] dark:text-[#F1F5F9] inline-flex items-center gap-1">Add to Home Screen <PlusSquare className="h-3.5 w-3.5 inline" /></strong>.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#F3F0FF] dark:bg-[#221B3D] text-xs font-semibold text-[#5B3FD1] dark:text-[#A78BFA]">
                    3
                  </span>
                  <span className="pt-0.5">
                    Tap <strong className="text-[#111820] dark:text-[#F1F5F9]">Add</strong> in the top-right corner to launch stakd full-screen.
                  </span>
                </li>
              </ol>
            ) : (
              <div className="mt-4 space-y-3 text-sm text-[#4E5D6C] dark:text-[#9AA8B6] leading-relaxed">
                <p>
                  <strong className="text-[#111820] dark:text-[#F1F5F9]">Android (Chrome):</strong> Open
                  the browser menu (<span className="font-mono">⋮</span>) and tap{' '}
                  <strong className="text-[#111820] dark:text-[#F1F5F9]">Install app</strong> or{' '}
                  <strong className="text-[#111820] dark:text-[#F1F5F9]">Add to Home screen</strong>.
                </p>
                <p>
                  <strong className="text-[#111820] dark:text-[#F1F5F9]">iPhone / iPad (Safari):</strong>{' '}
                  Tap the <strong className="text-[#111820] dark:text-[#F1F5F9]">Share</strong> icon and
                  choose <strong className="text-[#111820] dark:text-[#F1F5F9]">Add to Home Screen</strong>.
                </p>
                <p>
                  <strong className="text-[#111820] dark:text-[#F1F5F9]">Desktop (Chrome / Edge):</strong>{' '}
                  Click the install icon in the right side of the address bar.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="btn-primary mt-6 w-full min-h-[44px] rounded-2xl py-2.5 text-sm font-medium"
            >
              Got it
            </button>
          </motion.div>
        </motion.div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] lg:bottom-5 left-4 right-4 sm:right-auto z-50 flex items-center gap-2.5 rounded-2xl bg-[#B87318] px-4 py-2.5 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="h-4 w-4 shrink-0" />
      <span>Offline mode: changes are cached locally and will sync automatically.</span>
    </div>
  );
};
