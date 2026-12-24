import React, {useEffect, useRef, useState} from 'react';
import {CheckCircle2, Download, Monitor, PlusSquare, RefreshCw, Share, Smartphone, WifiOff, X} from './icons';
import {motion} from 'motion/react';
import {useOnlineStatus, usePWAInstall} from '../hooks/usePWAInstall';
import {
  getOutboxStatus,
  subscribeOutboxStatus,
  type OutboxStatus,
} from '../lib/offlineOutbox';
import {lockPageScroll} from '../lib/scrollLock';
import {useFluidSheet} from '../lib/triggerOrigin';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({variant = 'compact'}) => {
  const {isInstallable, isInstalled, os, browser, deviceLabel, isMobile, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [isNarrowViewport, setIsNarrowViewport] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 768
  );
  const triggerBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsNarrowViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const {rendered, isDragging, panelRef, panelStyle, backdropStyle, dragHandlers} = useFluidSheet({
    open: showGuide,
    onClose: () => setShowGuide(false),
    triggerRef: triggerBtnRef,
    enableDrag: true,
    pushBackCanvas: true,
  });

  useEffect(() => {
    if (!showGuide) return;
    const unlock = lockPageScroll();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      unlock();
      window.removeEventListener('keydown', onKey);
    };
  }, [showGuide]);

  if (isInstalled) {
    if (variant === 'card') {
      return (
        <div className="rounded-[28px] bg-[#E6E6FA] dark:bg-[#21203B] border border-brand-ink/18 p-5 text-sm text-brand-ink">
          <p className="font-medium">Installed on this {deviceLabel}</p>
          <p className="mt-1 text-xs opacity-85">
            Stakd is running in standalone app mode with offline support enabled.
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

  const treatAsMobile = isMobile || isNarrowViewport;
  const DeviceIcon = treatAsMobile ? Smartphone : Monitor;

  const headline = treatAsMobile
    ? os === 'ios'
      ? 'Add Stakd to your iPhone Home Screen'
      : os === 'android'
        ? 'Install Stakd on your Android'
        : 'Add Stakd to your Home Screen'
    : deviceLabel === 'this device'
      ? 'Install Stakd on your phone or desktop'
      : `Install Stakd on your ${deviceLabel}`;

  const cardDescription = treatAsMobile
    ? 'Add Stakd to your Home Screen for full-screen access and offline logging.'
    : isInstallable
      ? `Detected ${deviceLabel}. Install Stakd in one click for fast launch and offline access.`
      : os === 'macos' && browser === 'safari'
        ? 'Add Stakd to your Mac Dock directly from Safari for instant launch and offline syncing.'
        : 'Pin Stakd as a lightweight desktop app for one-click launch and offline syncing.';

  const cardButtonLabel = treatAsMobile
    ? isInstallable
      ? 'Install App'
      : 'Add to Home Screen'
    : isInstallable
      ? deviceLabel === 'this device'
        ? 'Install App'
        : `Install on ${deviceLabel}`
      : deviceLabel === 'this device'
        ? 'How to Install'
        : `Install on ${deviceLabel}`;

  const renderTailoredSteps = () => {
    if (os === 'ios') {
      return (
        <ol className="mt-4 space-y-3.5 text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
          <li className="flex items-start gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] text-xs font-semibold text-brand-ink">
              1
            </span>
            <span className="pt-0.5">
              Tap the{' '}
              <strong className="text-[#111820] dark:text-[#F1F5F9] inline-flex items-center gap-1">
                Share <Share className="h-3.5 w-3.5 inline" />
              </strong>{' '}
              button in Safari&apos;s toolbar.
            </span>
          </li>
          <li className="flex items-start gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] text-xs font-semibold text-brand-ink">
              2
            </span>
            <span className="pt-0.5">
              Scroll down and tap{' '}
              <strong className="text-[#111820] dark:text-[#F1F5F9] inline-flex items-center gap-1">
                Add to Home Screen <PlusSquare className="h-3.5 w-3.5 inline" />
              </strong>
              .
            </span>
          </li>
          <li className="flex items-start gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] text-xs font-semibold text-brand-ink">
              3
            </span>
            <span className="pt-0.5">
              Tap <strong className="text-[#111820] dark:text-[#F1F5F9]">Add</strong> in the top-right corner to launch Stakd full-screen.
            </span>
          </li>
        </ol>
      );
    }

    if (os === 'android') {
      return (
        <ol className="mt-4 space-y-3.5 text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
          <li className="flex items-start gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] text-xs font-semibold text-brand-ink">
              1
            </span>
            <span className="pt-0.5">
              Open your Android browser menu (<strong className="text-[#111820] dark:text-[#F1F5F9]">⋮</strong>) in Chrome or Edge.
            </span>
          </li>
          <li className="flex items-start gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] text-xs font-semibold text-brand-ink">
              2
            </span>
            <span className="pt-0.5">
              Tap <strong className="text-[#111820] dark:text-[#F1F5F9]">Install app</strong> or{' '}
              <strong className="text-[#111820] dark:text-[#F1F5F9]">Add to Home screen</strong>.
            </span>
          </li>
          <li className="flex items-start gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] text-xs font-semibold text-brand-ink">
              3
            </span>
            <span className="pt-0.5">
              Confirm <strong className="text-[#111820] dark:text-[#F1F5F9]">Install</strong> to launch Stakd cleanly from your app drawer.
            </span>
          </li>
        </ol>
      );
    }

    if (os === 'macos' && browser === 'safari') {
      return (
        <ol className="mt-4 space-y-3.5 text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
          <li className="flex items-start gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] text-xs font-semibold text-brand-ink">
              1
            </span>
            <span className="pt-0.5">
              In Safari&apos;s top menu bar on your Mac, open{' '}
              <strong className="text-[#111820] dark:text-[#F1F5F9]">File</strong> (or click the Share icon).
            </span>
          </li>
          <li className="flex items-start gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] text-xs font-semibold text-brand-ink">
              2
            </span>
            <span className="pt-0.5">
              Click <strong className="text-[#111820] dark:text-[#F1F5F9]">Add to Dock…</strong> and confirm <strong className="text-[#111820] dark:text-[#F1F5F9]">Add</strong>.
            </span>
          </li>
        </ol>
      );
    }

    if (browser === 'firefox') {
      return (
        <div className="mt-4 space-y-3 text-sm text-[#4E5D6C] dark:text-[#9AA8B6] leading-relaxed">
          <p>
            Desktop Firefox does not natively support app installation. To install Stakd on your{' '}
            <strong className="text-[#111820] dark:text-[#F1F5F9]">{deviceLabel}</strong>, open this page in{' '}
            <strong className="text-[#111820] dark:text-[#F1F5F9]">
              {os === 'windows' ? 'Edge or Chrome' : 'Chrome, Edge, or Safari'}
            </strong>
            .
          </p>
        </div>
      );
    }

    return (
      <ol className="mt-4 space-y-3.5 text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
        <li className="flex items-start gap-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] text-xs font-semibold text-brand-ink">
            1
          </span>
          <span className="pt-0.5">
            Look for the <strong className="text-[#111820] dark:text-[#F1F5F9]">Install</strong> icon on the right side of the address bar in{' '}
            <strong className="text-[#111820] dark:text-[#F1F5F9]">
              {browser === 'edge' ? 'Microsoft Edge' : 'Google Chrome'}
            </strong>
            .
          </span>
        </li>
        <li className="flex items-start gap-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] text-xs font-semibold text-brand-ink">
            2
          </span>
          <span className="pt-0.5">
            Or open the browser menu and select{' '}
            <strong className="text-[#111820] dark:text-[#F1F5F9]">Apps → Install this site as an app</strong>.
          </span>
        </li>
      </ol>
    );
  };

  return (
    <>
      {variant === 'card' ? (
        <div className="surface-card rounded-2xl sm:rounded-[24px] px-3.5 py-3.5 sm:px-5 sm:py-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
            <div className="flex items-start gap-3">
              <div className="icon-squircle flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFEBFD] dark:bg-[#241B47] text-brand-ink">
                <DeviceIcon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-[15px] font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  {headline}
                </h3>
                <p className="mt-0.5 text-xs sm:text-[13px] text-[#4E5D6C] dark:text-[#9AA8B6]">
                  {cardDescription}
                </p>
              </div>
            </div>
            <button
              ref={triggerBtnRef}
              type="button"
              onClick={handleClick}
              className="btn-primary inline-flex h-9 min-h-0 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              {cardButtonLabel}
            </button>
          </div>
        </div>
      ) : (
        <button
          ref={triggerBtnRef}
          type="button"
          onClick={handleClick}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] px-4 py-2 text-sm font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4 text-brand-ink" />
          <span>{os === 'ios' ? 'Install on iOS' : 'Install App'}</span>
        </button>
      )}

      {rendered && (
        <motion.div
          style={backdropStyle}
          className={`fixed inset-0 w-screen z-50 flex items-end sm:items-center justify-center glass-backdrop p-0 sm:p-4 ${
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
            className="w-full sm:max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[var(--surface-card)] border border-[#15102A]/[0.07] dark:border-white/[0.08] p-6 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] sm:pb-6 glass-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              {...dragHandlers}
              data-sheet-handle
              className={`sm:hidden pb-4 -mt-2 flex justify-center select-none touch-none sm:touch-auto ${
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
                Install stakd on {deviceLabel}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="flex h-10 w-10 items-center justify-center rounded-xl text-[#4E5D6C] hover:bg-[#F1F0F6] dark:text-[#9AA8B6] dark:hover:bg-[#2A2B2E] transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {renderTailoredSteps()}

            <details className="mt-4 rounded-2xl border border-[#15102A]/[0.06] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3.5 py-2.5 text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
              <summary className="cursor-pointer font-medium text-[#111820] dark:text-[#F1F5F9]">
                Other devices (Android, iPhone, Windows, Mac)
              </summary>
              <div className="mt-2 space-y-1.5 leading-relaxed">
                <p>
                  <strong className="text-[#111820] dark:text-[#F1F5F9]">iPhone / iPad (Safari):</strong>{' '}
                  Share → Add to Home Screen.
                </p>
                <p>
                  <strong className="text-[#111820] dark:text-[#F1F5F9]">Android (Chrome):</strong>{' '}
                  Menu (⋮) → Install app.
                </p>
                <p>
                  <strong className="text-[#111820] dark:text-[#F1F5F9]">Windows / Mac (Chrome or Edge):</strong>{' '}
                  Address bar install icon, or Safari File → Add to Dock.
                </p>
              </div>
            </details>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="btn-primary mt-5 w-full min-h-[44px] rounded-2xl py-2.5 text-sm font-medium"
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
  const [outbox, setOutbox] = useState<OutboxStatus>(() => getOutboxStatus());
  const [showSyncedBanner, setShowSyncedBanner] = useState(false);

  useEffect(() => {
    let prevPending = getOutboxStatus().pendingCount;
    let hideTimer: number | undefined;
    const unsub = subscribeOutboxStatus((next) => {
      setOutbox(next);
      if (prevPending > 0 && next.pendingCount === 0 && !next.syncing && isOnline) {
        setShowSyncedBanner(true);
        window.clearTimeout(hideTimer);
        hideTimer = window.setTimeout(() => setShowSyncedBanner(false), 2600);
      }
      prevPending = next.pendingCount;
    });
    return () => {
      unsub();
      window.clearTimeout(hideTimer);
    };
  }, [isOnline]);

  if (isOnline && outbox.pendingCount === 0 && !outbox.syncing && !showSyncedBanner) {
    return null;
  }

  if (isOnline && showSyncedBanner && outbox.pendingCount === 0 && !outbox.syncing) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-5 left-[max(1rem,env(safe-area-inset-left,0px))] right-[max(1rem,env(safe-area-inset-right,0px))] sm:right-auto z-50 flex items-center gap-2 rounded-full bg-cf-pos-soft text-cf-pos border border-cf-pos/20 px-4 py-2 text-xs font-semibold shadow-sm"
      >
        <CheckCircle2 className="h-4 w-4 shrink-0" />
        <span>All synced</span>
      </div>
    );
  }

  if (isOnline && (outbox.syncing || outbox.pendingCount > 0)) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-5 left-[max(1rem,env(safe-area-inset-left,0px))] right-[max(1rem,env(safe-area-inset-right,0px))] sm:right-auto z-50 flex items-center gap-2 rounded-full bg-[#2B2166] dark:bg-[#232426] border border-white/15 px-4 py-2 text-xs font-medium text-white shadow-lg"
      >
        <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${outbox.syncing ? 'animate-spin' : ''}`} />
        <span>
          Syncing {outbox.pendingCount} {outbox.pendingCount === 1 ? 'change' : 'changes'}…
        </span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-5 left-[max(1rem,env(safe-area-inset-left,0px))] right-[max(1rem,env(safe-area-inset-right,0px))] sm:right-auto z-50 flex items-center gap-2 rounded-full bg-[#B87318] px-4 py-2 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="h-4 w-4 shrink-0" />
      <span>
        {outbox.pendingCount > 0
          ? `Offline · ${outbox.pendingCount} saved locally`
          : 'Offline · saved locally'}
      </span>
    </div>
  );
};
