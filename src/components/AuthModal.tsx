import React, {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {motion} from 'motion/react';
import {AlertCircle, CheckCircle2, Loader2, Mail, RefreshCw, Users, X} from './icons';
import {StakdMark} from './CategoryIcon';
import {GoogleSignInButton} from './GoogleSignInButton';
import type {LegalDocTab} from './LegalCenterModal';
import {useFinance} from '../context/FinanceContext';
import {useToast} from '../context/ToastContext';
import {triggerHaptic} from '../lib/haptics';
import {lockPageScroll} from '../lib/scrollLock';
import {useFluidSheet} from '../lib/triggerOrigin';

export interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onOpenLegal: (tab: LegalDocTab) => void;
  /** Optional override for VITE_GOOGLE_CLIENT_ID (used in automated fallback checks). */
  googleClientIdOverride?: string;
}

const RESEND_COOLDOWN_SECONDS = 60;

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  onClose,
  onOpenLegal,
  googleClientIdOverride,
}) => {
  const {
    user,
    theme,
    pendingInvite,
    authError: contextAuthError,
    signInWithGoogle,
    signInWithGoogleToken,
    signInWithMagicLink,
  } = useFinance();
  const {showToast} = useToast();

  const [email, setEmail] = useState('');
  const [sendingLink, setSendingLink] = useState(false);
  const [sentEmail, setSentEmail] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [localError, setLocalError] = useState('');
  const emailInputRef = useRef<HTMLInputElement | null>(null);

  const isDark =
    theme === 'dark' ||
    (typeof document !== 'undefined' && document.documentElement.classList.contains('dark'));

  const {rendered, isDragging, panelRef, scrollBodyRef, panelStyle, backdropStyle, dragHandlers} =
    useFluidSheet({
      open,
      onClose,
      enableDrag: true,
      pushBackCanvas: false,
    });

  // Close automatically once user auth state resolves
  useEffect(() => {
    if (open && user) {
      onClose();
    }
  }, [open, user, onClose]);

  // Reset transient error when reopening
  useEffect(() => {
    if (open) {
      setLocalError('');
    }
  }, [open]);

  // Lock background scroll & bind Esc
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const unlock = lockPageScroll();
    window.addEventListener('keydown', handleKey);
    return () => {
      unlock();
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  // 60-second resend cooldown timer
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  if (!rendered || typeof document === 'undefined') return null;

  const combinedError = localError || contextAuthError || '';

  const sendMagicLinkTo = async (targetEmail: string) => {
    const cleaned = targetEmail.trim().toLowerCase();
    if (!cleaned || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      setLocalError('Enter a valid email address.');
      emailInputRef.current?.focus();
      return;
    }

    setSendingLink(true);
    setLocalError('');
    try {
      const result = await signInWithMagicLink(cleaned);
      if (!result.ok) {
        setLocalError(result.error || 'Could not send sign-in link right now.');
        return;
      }
      triggerHaptic('success');
      setSentEmail(cleaned);
      setCooldown(RESEND_COOLDOWN_SECONDS);
      showToast(`Sign-in link sent to ${cleaned}`, {tone: 'success'});
    } finally {
      setSendingLink(false);
    }
  };

  const handleMagicLinkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (sendingLink) return;
    void sendMagicLinkTo(email);
  };

  const handleResend = () => {
    if (!sentEmail || cooldown > 0 || sendingLink) return;
    void sendMagicLinkTo(sentEmail);
  };

  return createPortal(
    <motion.div
      style={backdropStyle}
      className={`fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 glass-backdrop ${
        open ? '' : 'pointer-events-none'
      }`}
      onClick={() => {
        if (open) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      data-auth-modal
    >
      <motion.div
        ref={panelRef}
        data-sheet-panel
        style={panelStyle}
        className="w-full sm:max-w-[420px] max-h-[90dvh] flex flex-col rounded-t-[28px] sm:rounded-[28px] border border-[#15102A]/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#141417] text-[#111820] dark:text-[#F1F5F9] glass-sheet overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle & top close bar */}
        <div
          {...dragHandlers}
          data-sheet-handle
          className={`shrink-0 select-none touch-none px-4 pt-2.5 sm:pt-3 pb-1 flex items-center justify-between ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab sm:cursor-default'
          }`}
        >
          <span className="h-10 w-10 shrink-0" aria-hidden="true" />
          <div className="sm:hidden flex justify-center">
            <div
              className={`h-1.5 w-10 origin-center rounded-full transition-[transform,background-color] duration-150 ease-[var(--ease-out)] ${
                isDragging
                  ? 'scale-x-[1.2] bg-[#9A95B2] dark:bg-[#5B5578]'
                  : 'scale-x-100 bg-[#D4D0E5] dark:bg-[#332E4A]'
              }`}
            />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign-in modal"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-[#514E66] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#1C1C21] transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable modal body */}
        <div
          ref={scrollBodyRef}
          data-sheet-body
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-6 pt-1 pb-[calc(1.75rem+env(safe-area-inset-bottom,0px))] sm:pb-7"
        >
          {/* Centered Header */}
          <div className="flex flex-col items-center text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EFEBFD] dark:bg-[#221C3E] ring-1 ring-[#5F5296]/15 dark:ring-white/10 shadow-xs">
              <StakdMark className="h-10 w-10" />
            </div>
            <h2
              id="auth-modal-title"
              className="mt-4 font-display text-xl sm:text-[22px] font-bold tracking-[-0.024em] text-[#111820] dark:text-[#F1F5F9]"
            >
              Welcome to stakd
            </h2>
            <p className="mt-1.5 max-w-[30ch] text-xs sm:text-sm text-[#514E66] dark:text-[#A39EB8]">
              Sign in to sync your wallets, routines, and spaces.
            </p>

            {pendingInvite && (
              <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-[11px] font-semibold text-brand-ink">
                <Users className="h-3.5 w-3.5 shrink-0" />
                <span>Shared space invite ready after sign-in</span>
              </span>
            )}
          </div>

          {combinedError && (
            <div
              role="alert"
              aria-live="polite"
              data-auth-error
              className="mt-4 flex items-start gap-2 rounded-2xl bg-[#FCEEEF] dark:bg-[#32171D] px-3.5 py-2.5 text-xs font-medium text-[#A62938] dark:text-[#F87D8A]"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{combinedError}</span>
            </div>
          )}

          {sentEmail ? (
            /* Magic Link Sent Confirmation State */
            <div
              data-magic-link-sent
              className="mt-6 rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[#0E0E11] p-5 text-center space-y-3.5"
            >
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E4F6EE] dark:bg-[#143428] text-[#1F7A5A] dark:text-[#4ADEA8]">
                <CheckCircle2 className="h-6 w-6" weight="duotone" />
              </div>

              <div className="space-y-1">
                <h3 className="font-display text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  Check your inbox
                </h3>
                <p className="text-xs sm:text-[13px] leading-relaxed text-[#514E66] dark:text-[#A39EB8]">
                  We sent a sign-in link to{' '}
                  <span className="font-semibold text-[#111820] dark:text-[#F1F5F9] break-all">
                    {sentEmail}
                  </span>
                  . Open the link on this device to finish signing in.
                </p>
              </div>

              <div className="pt-1 flex flex-col gap-2">
                <button
                  type="button"
                  data-resend-link-btn
                  disabled={cooldown > 0 || sendingLink}
                  onClick={handleResend}
                  className="btn-primary w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full px-4 text-xs sm:text-sm font-semibold tabular-nums disabled:opacity-55"
                >
                  {sendingLink ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Sending link…</span>
                    </>
                  ) : cooldown > 0 ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Resend link in {cooldown}s</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Resend link</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSentEmail(null);
                    setLocalError('');
                    setCooldown(0);
                  }}
                  className="min-h-[36px] text-xs font-medium text-[#514E66] dark:text-[#9A95B5] hover:text-brand-ink dark:hover:text-[#D4D4FC] transition"
                >
                  Use a different email
                </button>
              </div>
            </div>
          ) : (
            /* Default Sign-In Options: Google GIS + Divider + Magic Link */
            <div className="mt-6 space-y-5">
              {/* Primary Option: Official Google GIS Button (with automatic OAuth fallback) */}
              <GoogleSignInButton
                clientId={googleClientIdOverride}
                isDark={isDark}
                disabled={sendingLink}
                onCredential={signInWithGoogleToken}
                onFallbackOAuth={signInWithGoogle}
                onError={setLocalError}
              />

              {/* Hairline Divider */}
              <div className="relative flex items-center" aria-hidden="true">
                <div className="flex-1 border-t border-[#15102A]/[0.09] dark:border-white/[0.09]" />
                <span className="px-3 text-xs font-medium text-[#76728C] dark:text-[#8A99A8]">
                  or
                </span>
                <div className="flex-1 border-t border-[#15102A]/[0.09] dark:border-white/[0.09]" />
              </div>

              {/* Secondary Option: Email Magic Link */}
              <form onSubmit={handleMagicLinkSubmit} noValidate className="space-y-3">
                <div>
                  <label
                    htmlFor="auth-magic-email"
                    className="block text-xs font-medium text-[#514E66] dark:text-[#A39EB8] mb-1.5"
                  >
                    Email address
                  </label>
                  <div className="relative">
                    <Mail
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#76728C] dark:text-[#8A99A8]"
                      aria-hidden="true"
                    />
                    <input
                      ref={emailInputRef}
                      id="auth-magic-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      enterKeyHint="send"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (localError) setLocalError('');
                      }}
                      disabled={sendingLink}
                      placeholder="you@example.com"
                      className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] pl-10 pr-3.5 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#8E96A8] dark:placeholder:text-[#5E697A] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  data-magic-link-submit
                  disabled={sendingLink}
                  className="btn-primary w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold disabled:opacity-60"
                >
                  {sendingLink ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Sending sign-in link…</span>
                    </>
                  ) : (
                    <span>Email me a sign-in link</span>
                  )}
                </button>
              </form>
            </div>
          )}

          {/* Subtle Legal Footer */}
          <p className="mt-6 text-center text-[11px] leading-relaxed text-[#76728C] dark:text-[#8A99A8]">
            By signing in, you agree to our{' '}
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="font-medium text-brand-ink underline underline-offset-2 hover:text-brand-ink-hover"
            >
              Privacy Policy
            </button>{' '}
            and{' '}
            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className="font-medium text-brand-ink underline underline-offset-2 hover:text-brand-ink-hover"
            >
              Terms
            </button>
            .
          </p>
        </div>
      </motion.div>
    </motion.div>,
    document.body
  );
};
