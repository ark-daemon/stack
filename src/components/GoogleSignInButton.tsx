import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Loader2} from './icons';
import {
  loadGoogleIdentityScript,
  type GoogleCredentialResponse,
  type GoogleIdentityApi,
} from '../lib/googleIdentity';
import {generateGoogleNonce} from '../lib/googleNonce';
import {googleClientId} from '../lib/supabase';

export interface GoogleSignInButtonProps {
  /** Override VITE_GOOGLE_CLIENT_ID (optional, useful in tests/preview). */
  clientId?: string;
  /** Whether dark theme is currently active. */
  isDark?: boolean;
  /** Disables interaction while another auth flow is running. */
  disabled?: boolean;
  /** Called when GIS returns an ID token alongside the raw nonce used to hash it. */
  onCredential: (idToken: string, rawNonce: string) => Promise<{ok: boolean; error?: string}>;
  /** Fallback redirect OAuth sign-in (`supabase.auth.signInWithOAuth`). */
  onFallbackOAuth: () => Promise<void>;
  /** Surface inline errors to the parent modal. */
  onError?: (message: string) => void;
}

const GoogleMark: React.FC = () => (
  <svg viewBox="0 0 24 24" width={18} height={18} className="h-[18px] w-[18px] shrink-0" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.94-2.91l-3.88-3c-1.07.72-2.45 1.16-4.06 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.09A12 12 0 0 0 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.29a7.12 7.12 0 0 1 0-4.58V6.62H1.29a11.99 11.99 0 0 0 0 10.76l3.99-3.09Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A11.99 11.99 0 0 0 1.29 6.62l3.99 3.09c.95-2.85 3.6-4.96 6.72-4.96Z"
    />
  </svg>
);

function detectStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const standaloneMedia =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone = Boolean(
    (window.navigator as Navigator & {standalone?: boolean}).standalone
  );
  return standaloneMedia || iosStandalone;
}

export const GoogleSignInButton: React.FC<GoogleSignInButtonProps> = ({
  clientId,
  isDark = false,
  disabled = false,
  onCredential,
  onFallbackOAuth,
  onError,
}) => {
  const effectiveClientId = (clientId ?? googleClientId).trim();
  const [status, setStatus] = useState<'loading' | 'ready' | 'fallback'>(() => {
    if (!effectiveClientId) return 'fallback';
    if (typeof globalThis.crypto?.subtle?.digest !== 'function') return 'fallback';
    return 'loading';
  });
  const [verifying, setVerifying] = useState(false);
  const [fallbackBusy, setFallbackBusy] = useState(false);
  const [isStandalonePwa] = useState<boolean>(() => detectStandalonePwa());

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const gisApiRef = useRef<GoogleIdentityApi | null>(null);
  const rawNonceRef = useRef<string>('');
  const mountedRef = useRef(true);
  const onCredentialRef = useRef(onCredential);
  const onErrorRef = useRef(onError);

  onCredentialRef.current = onCredential;
  onErrorRef.current = onError;

  const renderGisButton = useCallback(
    (api: GoogleIdentityApi, dark: boolean) => {
      const host = hostRef.current;
      if (!host) return;
      const measured = wrapperRef.current?.clientWidth ?? 340;
      const clampedWidth = Math.min(400, Math.max(200, Math.floor(measured)));
      host.innerHTML = '';
      api.renderButton(host, {
        type: 'standard',
        shape: 'pill',
        size: 'large',
        text: 'continue_with',
        theme: dark ? 'filled_black' : 'outline',
        logo_alignment: 'left',
        width: clampedWidth,
      });
    },
    []
  );

  const initializeWithFreshNonce = useCallback(
    async (api: GoogleIdentityApi, dark: boolean) => {
      const {rawNonce, hashedNonce} = await generateGoogleNonce();
      if (!mountedRef.current) return;
      if (!rawNonce || !hashedNonce) {
        setStatus('fallback');
        return;
      }

      rawNonceRef.current = rawNonce;

      api.initialize({
        client_id: effectiveClientId,
        nonce: hashedNonce,
        ux_mode: 'popup',
        context: 'signin',
        itp_support: true,
        callback: async (response: GoogleCredentialResponse) => {
          if (!mountedRef.current) return;
          if (!response.credential) {
            onErrorRef.current?.('Google sign-in did not finish. Please try again.');
            void initializeWithFreshNonce(api, dark);
            return;
          }

          setVerifying(true);
          onErrorRef.current?.('');
          const usedRawNonce = rawNonceRef.current;

          try {
            const result = await onCredentialRef.current(response.credential, usedRawNonce);
            if (!mountedRef.current) return;
            if (!result.ok) {
              setVerifying(false);
              if (result.error) {
                onErrorRef.current?.(result.error);
              }
              // Regenerate a fresh nonce pair so failed attempts never reuse a nonce
              await initializeWithFreshNonce(api, dark);
            }
          } catch {
            if (!mountedRef.current) return;
            setVerifying(false);
            onErrorRef.current?.('Unable to verify Google sign-in right now. Please try again.');
            await initializeWithFreshNonce(api, dark);
          }
        },
      });

      renderGisButton(api, dark);
      if (mountedRef.current) {
        setStatus('ready');
      }
    },
    [effectiveClientId, renderGisButton]
  );

  useEffect(() => {
    mountedRef.current = true;
    if (!effectiveClientId || typeof globalThis.crypto?.subtle?.digest !== 'function') {
      setStatus('fallback');
      return () => {
        mountedRef.current = false;
      };
    }

    let cancelled = false;
    setStatus('loading');

    loadGoogleIdentityScript()
      .then((api) => {
        if (cancelled || !mountedRef.current) return;
        gisApiRef.current = api;
        return initializeWithFreshNonce(api, isDark);
      })
      .catch(() => {
        if (!cancelled && mountedRef.current) {
          setStatus('fallback');
        }
      });

    return () => {
      cancelled = true;
      mountedRef.current = false;
    };
  }, [effectiveClientId, initializeWithFreshNonce, isDark]);

  const handleFallbackClick = async () => {
    if (disabled || fallbackBusy || verifying) return;
    setFallbackBusy(true);
    onErrorRef.current?.('');
    try {
      await onFallbackOAuth();
    } catch {
      onErrorRef.current?.('Unable to start Google sign-in right now. Please try again.');
    } finally {
      if (mountedRef.current) {
        setFallbackBusy(false);
      }
    }
  };

  if (status === 'fallback') {
    return (
      <div className="w-full" data-google-auth-mode="fallback">
        <button
          type="button"
          data-google-fallback-btn
          disabled={disabled || fallbackBusy}
          onClick={() => void handleFallbackClick()}
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2.5 rounded-full border border-[#DADCE0] dark:border-white/[0.16] bg-white dark:bg-[var(--surface-elevated)] px-5 text-sm font-semibold text-[#1F1F2B] dark:text-[#F3F2FA] shadow-xs hover:bg-[#F8F7FC] dark:hover:bg-[#26223A] disabled:opacity-60 transition"
        >
          {fallbackBusy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin text-brand-ink" />
              <span>Redirecting to Google…</span>
            </>
          ) : (
            <>
              <GoogleMark />
              <span>Continue with Google</span>
            </>
          )}
        </button>
      </div>
    );
  }

  return (
    <div
      ref={wrapperRef}
      className="w-full space-y-2"
      data-google-auth-mode="gis"
      data-google-theme={isDark ? 'filled_black' : 'outline'}
      style={isDark ? undefined : {colorScheme: 'light', backgroundColor: '#FFFFFF'}}
    >
      <div
        className="relative flex min-h-[44px] w-full items-center justify-center rounded-full"
        style={isDark ? undefined : {colorScheme: 'light', backgroundColor: '#FFFFFF'}}
      >
        {/* Official Google Identity Services pill button host */}
        <div
          ref={hostRef}
          data-gis-button-host
          style={isDark ? undefined : {colorScheme: 'light', backgroundColor: '#FFFFFF'}}
          className={`flex w-full items-center justify-center rounded-full transition-opacity duration-150 ${
            verifying || disabled ? 'pointer-events-none opacity-45' : 'opacity-100'
          }`}
        />

        {/* Skeleton while GIS script initializes */}
        {status === 'loading' && !verifying && (
          <div
            aria-hidden="true"
            className="shimmer-block absolute inset-0 h-[44px] rounded-full border border-[#E2E0EC] dark:border-white/[0.08]"
          />
        )}

        {/* Loading overlay immediately after GIS credential callback fires */}
        {verifying && (
          <div
            role="status"
            aria-live="polite"
            className="absolute inset-0 flex items-center justify-center gap-2 rounded-full border border-brand-ink/25 bg-white/95 dark:bg-[var(--surface-elevated)]/95 text-xs font-semibold text-[#141224] dark:text-[#F3F2FA]"
          >
            <Loader2 className="h-4 w-4 animate-spin text-brand-ink" />
            <span>Signing you in…</span>
          </div>
        )}
      </div>

      {/* Standalone iOS/installed PWA escape hatch when popups are restricted */}
      {isStandalonePwa && !verifying && (
        <div className="text-center">
          <button
            type="button"
            data-standalone-redirect-btn
            disabled={disabled || fallbackBusy}
            onClick={() => void handleFallbackClick()}
            className="min-h-[32px] px-2 text-xs font-medium text-[#6E6E7D] dark:text-[#9A95B5] underline underline-offset-2 hover:text-brand-ink dark:hover:text-[#D4D4FC] disabled:opacity-50 transition"
          >
            {fallbackBusy ? 'Opening Google sign-in…' : 'Popup blocked? Use redirect sign-in'}
          </button>
        </div>
      )}
    </div>
  );
};
