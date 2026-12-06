import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  AlertCircle,
  ArrowRight,
  Download,
  FileSpreadsheet,
  Globe2,
  Lock,
  PieChart,
  ShieldCheck,
  Users,
  Wallet,
  Zap,
} from '../components/icons';
import desktopNetworthImg from '../assets/showcase/desktop-networth.webp';
import mobileQuickentryImg from '../assets/showcase/mobile-quickentry.webp';
import {StakdMark} from '../components/CategoryIcon';
import stakdPuppyPeek from '../assets/brand/stakd-puppy-peek.webp';
import {ContactModal} from '../components/ContactModal';
import {
  LegalCenterModal,
  type LegalDocTab,
} from '../components/LegalCenterModal';
import {StakdHeroStage} from '../components/stageshow/StakdHeroStage';
import {useFinance} from '../context/FinanceContext';
import {
  generateGoogleNoncePair,
  loadGoogleIdentityScript,
  type GoogleCredentialResponse,
  type GoogleIdentityApi,
} from '../lib/googleIdentity';
import {googleClientId} from '../lib/supabase';
import {APP_STAGE_LABEL, CURRENCIES} from '../types/finance';

const TRUST_ITEMS = [
  {icon: ShieldCheck, title: 'No bank passwords', sub: 'Manual entry and CSV import'},
  {icon: Zap, title: 'Works offline', sub: 'Fast on phone and desktop'},
  {icon: Lock, title: 'No ads or trackers', sub: 'Your data stays private'},
  {icon: Download, title: 'Easy export', sub: 'Download CSV or JSON anytime'},
] as const;

const GoogleMark: React.FC = () => (
  <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" aria-hidden="true">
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

export const SignInView: React.FC = () => {
  const {
    signInWithGoogle,
    signInWithGoogleToken,
    authError: contextAuthError,
  } = useFinance();

  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');
  const [gisReady, setGisReady] = useState(false);

  const gisApiRef = useRef<GoogleIdentityApi | null>(null);
  const rawNonceRef = useRef<string | undefined>(undefined);
  const tokenHandlerRef = useRef<(res: GoogleCredentialResponse) => void>(() => {});

  const [legalOpen, setLegalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalDocTab>('privacy');
  const [contactOpen, setContactOpen] = useState(false);

  const combinedError = contextAuthError || authError;

  const openLegal = (tab: LegalDocTab) => {
    setLegalTab(tab);
    setLegalOpen(true);
  };

  const handleClassicGoogleSignIn = useCallback(async () => {
    setSigningIn(true);
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in could not be completed.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Sign-in was interrupted. Allow pop-ups and try again.');
      }
    } finally {
      setSigningIn(false);
    }
  }, [signInWithGoogle]);

  const initGisSession = useCallback(async (api: GoogleIdentityApi) => {
    const {rawNonce, hashedNonce} = await generateGoogleNoncePair();
    rawNonceRef.current = rawNonce;
    api.initialize({
      client_id: googleClientId,
      callback: (res) => tokenHandlerRef.current(res),
      ...(hashedNonce ? {nonce: hashedNonce} : {}),
      context: 'signin',
      ux_mode: 'popup',
      use_fedcm_for_prompt: true,
    });
  }, []);

  tokenHandlerRef.current = async (response: GoogleCredentialResponse) => {
    if (!response.credential) {
      setAuthError('Google sign-in did not finish. Try again.');
      return;
    }
    setSigningIn(true);
    setAuthError('');
    const usedRawNonce = rawNonceRef.current;
    try {
      await signInWithGoogleToken(response.credential, usedRawNonce);
    } finally {
      setSigningIn(false);
      if (gisApiRef.current) {
        void initGisSession(gisApiRef.current);
      }
    }
  };

  useEffect(() => {
    if (!googleClientId) {
      setGisReady(false);
      return;
    }
    let cancelled = false;
    loadGoogleIdentityScript()
      .then((api) => {
        if (cancelled) return;
        gisApiRef.current = api;
        setGisReady(true);
        void initGisSession(api);
      })
      .catch(() => {
        if (!cancelled) {
          setGisReady(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [initGisSession]);

  const handleHeaderOrFeatureSignIn = () => {
    if (gisReady && gisApiRef.current) {
      setAuthError('');
      gisApiRef.current.prompt((notification) => {
        if (notification.isNotDisplayed?.() || notification.isSkippedMoment?.()) {
          void handleClassicGoogleSignIn();
        }
      });
      return;
    }
    void handleClassicGoogleSignIn();
  };

  return (
    <div className="min-h-[100svh] flex flex-col bg-white text-[#111116] selection:bg-[#D6D6FF] selection:text-[#111116]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[80] rounded-xl bg-[#D6D6FF] border border-[#5F5296]/25 px-4 py-2.5 text-sm font-semibold text-[#34364A]"
      >
        Skip to main content
      </a>

      {/* Sticky Header */}
      <header className="sticky top-0 z-40 w-full pt-safe bg-white/90 backdrop-blur-md border-b border-black/[0.045]">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A73C4]"
          >
            <StakdMark className="h-7 w-7 shrink-0" />
            <div className="leading-none">
              <span className="block font-display text-[17px] font-bold tracking-[-0.03em] text-[#111116]">
                stakd
              </span>
              <span className="mt-0.5 block text-[10px] font-medium tracking-wide text-[#6E6E7D] whitespace-nowrap">
                {APP_STAGE_LABEL}
              </span>
            </div>
          </a>

          <div className="flex items-center gap-2 sm:gap-4">
            <a
              href="#how-it-stacks"
              className="hidden sm:inline-flex min-h-[38px] items-center px-3 rounded-full text-sm font-medium text-[#555563] hover:text-[#5F5296] transition"
            >
              Features
            </a>
            <button
              type="button"
              onClick={() => setContactOpen(true)}
              className="min-h-[38px] px-3 rounded-full text-sm font-medium text-[#555563] hover:text-[#5F5296] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A73C4] transition"
            >
              Contact
            </button>
            <button
              type="button"
              disabled={signingIn}
              onClick={handleHeaderOrFeatureSignIn}
              className="inline-flex min-h-[38px] items-center justify-center rounded-full bg-[#D6D6FF] border border-[#5F5296]/22 px-4.5 text-sm font-semibold text-[#34364A] shadow-[0_8px_18px_-8px_rgba(95,82,150,0.38)] hover:bg-[#C9C9FC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A73C4] focus-visible:ring-offset-2 disabled:opacity-60 transition whitespace-nowrap"
            >
              <span className="btn-label-stack">
                <span data-hidden={signingIn ? 'true' : undefined}>Sign in</span>
                <span data-hidden={!signingIn ? 'true' : undefined}>Signing in…</span>
              </span>
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        {/* Hero + Product Showcase */}
        <section id="top" className="relative bg-white">
          <div className="mx-auto max-w-6xl px-5 sm:px-8 pt-10 pb-14 sm:pt-14 sm:pb-20">
            <div className="mx-auto max-w-2xl text-center space-y-5">
              <h1
                className="font-display font-bold tracking-[-0.036em] leading-[1.04] text-[#111116]"
                style={{fontSize: 'clamp(2.45rem, 5.2vw, 4.15rem)'}}
              >
                Know where your money stands.
              </h1>

              <p className="mx-auto max-w-[42ch] text-[16px] sm:text-[19px] leading-[1.56] text-[#555563]">
                Keep your banks, daily spending, bills, and shared budgets in one place.
              </p>

              {combinedError && (
                <p
                  role="alert"
                  className="mx-auto max-w-md flex items-center justify-center gap-2 rounded-2xl bg-[#FCEEEF] px-4 py-2.5 text-xs font-medium text-[#A62938]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{combinedError}</span>
                </p>
              )}

              <div id="hero-signin-cta" className="pt-3 flex flex-col items-center gap-3">
                <div className="group relative inline-flex flex-col items-center">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none relative z-0 -mb-2.5 flex items-end justify-center select-none"
                  >
                    <span className="absolute bottom-0 h-[52px] w-[96px] rounded-t-full bg-[#E6E6FA]/95 transition-transform duration-300 ease-out group-hover:scale-105 motion-reduce:transform-none" />
                    <img
                      src={stakdPuppyPeek}
                      alt=""
                      width={88}
                      height={56}
                      decoding="async"
                      draggable={false}
                      className="relative z-10 h-[54px] w-[86px] object-contain object-bottom drop-shadow-[0_2px_6px_rgba(95,82,150,0.16)] transition-transform duration-300 ease-out group-hover:-translate-y-1 motion-reduce:transform-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={handleHeaderOrFeatureSignIn}
                    className="relative z-10 min-h-[52px] inline-flex items-center justify-center gap-3 rounded-full bg-[#D6D6FF] border border-[#5F5296]/22 px-7 text-[15px] font-semibold text-[#34364A] shadow-[0_14px_32px_-10px_rgba(95,82,150,0.42)] hover:bg-[#C9C9FC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A73C4] focus-visible:ring-offset-2 disabled:opacity-60 transition"
                  >
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white shadow-xs">
                      <GoogleMark />
                    </span>
                    <span className="btn-label-stack">
                      <span data-hidden={signingIn ? 'true' : undefined}>Continue with Google</span>
                      <span data-hidden={!signingIn ? 'true' : undefined}>Connecting to Google…</span>
                    </span>
                  </button>
                </div>

                <p className="text-xs text-[#6E6E7D]">
                  Free on phone and desktop. By signing in, you agree to our{' '}
                  <button
                    type="button"
                    onClick={() => openLegal('terms')}
                    className="font-medium text-[#5F5296] underline underline-offset-2 hover:text-[#4B3F7D]"
                  >
                    Terms
                  </button>{' '}
                  and{' '}
                  <button
                    type="button"
                    onClick={() => openLegal('privacy')}
                    className="font-medium text-[#5F5296] underline underline-offset-2 hover:text-[#4B3F7D]"
                  >
                    Privacy Policy
                  </button>
                  .
                </p>
              </div>
            </div>

            {/* INTERACTIVE STAGESHOW DUAL-DEVICE HERO */}
            <StakdHeroStage />
          </div>
        </section>

        {/* ACT 2: Clean 4-Point Trust Bar + Warm Inline-Pill Manifesto */}
        <section className="bg-white border-t border-black/[0.05]">
          <div className="mx-auto max-w-5xl px-5 sm:px-8 py-14 sm:py-20 space-y-14 sm:space-y-18">
            {/* Compact Trust Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 rounded-3xl bg-[#F8F8FA] border border-black/[0.05] px-5 py-5 sm:px-7">
              {TRUST_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="flex items-start gap-3">
                    <Icon
                      weight="duotone"
                      className="h-5 w-5 shrink-0 mt-0.5 text-[#5F5296]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-xs sm:text-[13px] font-semibold text-[#111116] leading-snug">
                        {item.title}
                      </p>
                      <p className="text-[11px] sm:text-xs text-[#666675] mt-0.5">{item.sub}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Inline-Pill Feature Summary */}
            <div className="mx-auto max-w-3xl text-center">
              <p className="font-display text-[1.35rem] sm:text-[1.85rem] font-medium tracking-[-0.022em] leading-[1.65] text-[#2A2A35]">
                Stakd keeps everyday money simple. Track accounts in{' '}
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#FDF2D8] px-2.5 py-0.5 text-[#7C4C09] font-semibold align-baseline">
                  <Globe2 weight="duotone" className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" aria-hidden="true" />
                  <span>{CURRENCIES.length} currencies</span>
                </span>{' '}
                with{' '}
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#E4F6EE] px-2.5 py-0.5 text-[#155E43] font-semibold align-baseline">
                  <Zap weight="duotone" className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" aria-hidden="true" />
                  <span>fast entry &amp; cashback</span>
                </span>{' '}
                or{' '}
                <span className="whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#E9F1FD] px-2.5 py-0.5 text-[#224B96] font-semibold align-baseline">
                    <FileSpreadsheet className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" aria-hidden="true" />
                    <span>CSV imports</span>
                  </span>
                  ,
                </span>{' '}
                see what is{' '}
                <span className="whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#ECEAFD] px-2.5 py-0.5 text-[#463A82] font-semibold align-baseline">
                    <Wallet weight="duotone" className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" aria-hidden="true" />
                    <span>safe to spend</span>
                  </span>
                  ,
                </span>{' '}
                and split bills inside{' '}
                <span className="whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#FDECEF] px-2.5 py-0.5 text-[#9B2940] font-semibold align-baseline">
                    <Users weight="duotone" className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" aria-hidden="true" />
                    <span>shared spaces</span>
                  </span>
                  .
                </span>
              </p>
            </div>
          </div>
        </section>

        {/* Scroll-Stacking Feature Cards */}
        <section id="how-it-stacks" className="bg-white pb-16 sm:pb-24">
          <div className="mx-auto max-w-5xl px-5 sm:px-8 space-y-6 sm:space-y-8">
            {/* Chapter 1: Quick Entry */}
            <article className="md:sticky md:top-20 z-10 rounded-[30px] sm:rounded-[36px] bg-[#E8F6F0] text-[#113528] p-7 sm:p-11 lg:p-14 shadow-[0_24px_60px_-30px_rgba(17,53,40,0.22)] border border-[#1B7354]/[0.1]">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
                <div className="lg:col-span-6 space-y-4">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-1 text-xs font-semibold text-[#186046]">
                    <Zap weight="duotone" className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Quick Entry</span>
                  </span>
                  <h2 className="font-display text-2xl sm:text-[2.25rem] font-bold tracking-[-0.03em] leading-[1.08] text-[#113528]">
                    Log an expense before you pocket your phone.
                  </h2>
                  <p className="text-[15px] sm:text-base leading-[1.6] text-[#285343] max-w-[38ch]">
                    Use the built-in keypad or type "245 coffee gotyme". Stakd picks up the amount, category, account, bank fee, and cashback automatically.
                  </p>
                  <button
                    type="button"
                    onClick={handleHeaderOrFeatureSignIn}
                    className="pt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-[#113528] hover:text-[#1B7354] transition"
                  >
                    <span>Start tracking free</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="lg:col-span-6 flex justify-center lg:justify-end">
                  <div className="w-full max-w-[310px] rounded-[26px] bg-white p-2.5 shadow-[0_28px_60px_-20px_rgba(17,53,40,0.28)] sm:rotate-[1.4deg] border border-black/[0.06] overflow-hidden">
                    <img
                      src={mobileQuickentryImg}
                      alt="Stakd Quick Entry sheet parsing natural language with categories and optional fee pill"
                      width={780}
                      height={1688}
                      loading="lazy"
                      decoding="async"
                      className="w-full aspect-[390/490] object-cover object-top rounded-[18px] select-none"
                    />
                  </div>
                </div>
              </div>
            </article>

            {/* Chapter 2: Shared Spaces */}
            <article className="md:sticky md:top-24 z-20 rounded-[30px] sm:rounded-[36px] bg-[#ECEAFD] text-[#181433] p-7 sm:p-11 lg:p-14 shadow-[0_26px_64px_-28px_rgba(48,38,110,0.24)] border border-[#5F5296]/[0.12]">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
                {/* Visual Left on Desktop for Alternating Editorial Rhythm */}
                <div className="order-2 lg:order-1 lg:col-span-6 flex justify-center lg:justify-start">
                  <div className="relative w-full max-w-[390px] sm:-rotate-[1.2deg]">
                    {/* Floating Partner Avatar Pill (Monarch-inspired warmth, Stakd identity) */}
                    <div className="relative z-20 mb-[-16px] ml-auto mr-4 w-fit flex items-center gap-3 rounded-2xl bg-white px-4 py-2.5 shadow-[0_14px_34px_-12px_rgba(24,20,51,0.2)] border border-black/[0.05]">
                      <div className="flex items-center -space-x-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1B7354] text-xs font-bold text-white ring-2 ring-white">
                          AS
                        </span>
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#5F5296] text-xs font-bold text-white ring-2 ring-white">
                          SR
                        </span>
                      </div>
                      <div className="text-left">
                        <p className="text-xs font-bold text-[#181433] leading-tight">Alex &amp; Sam</p>
                        <p className="text-[11px] text-[#57536E]">Household &amp; Travel</p>
                      </div>
                    </div>

                    {/* Clean Shared vs Private Card */}
                    <div className="rounded-[24px] bg-white p-4 sm:p-6 shadow-[0_26px_58px_-20px_rgba(24,20,51,0.22)] border border-black/[0.06] space-y-4">
                      <div className="flex items-center justify-between border-b border-black/[0.06] pb-3.5">
                        <span className="text-xs font-semibold text-[#57536E]">Shared accounts</span>
                        <span className="rounded-full bg-[#ECEAFD] px-2.5 py-0.5 text-[11px] font-semibold text-[#4B3F7D]">
                          Synced live
                        </span>
                      </div>
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full bg-[#C83737] text-[10px] sm:text-[11px] font-bold text-white">
                              BPI
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-semibold text-[#181433] truncate">
                                Shared BPI Bills
                              </p>
                              <p className="text-[11px] sm:text-xs text-[#57536E]">Visible to both</p>
                            </div>
                          </div>
                          <span className="text-xs sm:text-sm font-bold tabular-nums text-[#181433] shrink-0">
                            ₱28,400.00
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2.5 rounded-2xl bg-[#F7F7FA] px-3 py-2.5 sm:px-3.5 sm:py-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full bg-[#00C4CC] text-[10px] sm:text-[11px] font-bold text-[#092C30]">
                              GO
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-semibold text-[#181433] truncate">
                                GoTyme Bank
                              </p>
                              <p className="text-[11px] sm:text-xs text-[#57536E]">Hidden from space</p>
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 sm:px-2.5 py-1 text-[10px] sm:text-[11px] font-semibold text-[#4B3F7D] border border-black/[0.06] shrink-0">
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            <span>Private</span>
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="order-1 lg:order-2 lg:col-span-6 space-y-4">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-1 text-xs font-semibold text-[#4B3F7D]">
                    <Users weight="duotone" className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Shared Spaces</span>
                  </span>
                  <h2 className="font-display text-2xl sm:text-[2.25rem] font-bold tracking-[-0.03em] leading-[1.08] text-[#181433]">
                    One household, separate personal wallets.
                  </h2>
                  <p className="text-[15px] sm:text-base leading-[1.6] text-[#3F3A61] max-w-[38ch]">
                    Share rent, utilities, and travel budgets with a partner or family. Your personal bank balances and savings pockets stay private to you.
                  </p>
                  <button
                    type="button"
                    onClick={handleHeaderOrFeatureSignIn}
                    className="pt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-[#181433] hover:text-[#4B3F7D] transition"
                  >
                    <span>Set up a shared space</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>

            {/* Chapter 3: Net Worth & Modular Tools */}
            <article className="md:sticky md:top-28 z-30 rounded-[30px] sm:rounded-[36px] bg-[#161426] text-white p-7 sm:p-11 lg:p-14 shadow-[0_32px_72px_-26px_rgba(17,17,22,0.5)] border border-white/10">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
                <div className="lg:col-span-5 space-y-4">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-xs font-semibold text-[#D9D6FF]">
                    <PieChart className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Net Worth</span>
                  </span>
                  <h2 className="font-display text-2xl sm:text-[2.25rem] font-bold tracking-[-0.03em] leading-[1.08] text-white">
                    Start simple. Add tools when you need them.
                  </h2>
                  <p className="text-[15px] sm:text-base leading-[1.6] text-[#C4C0DB] max-w-[38ch]">
                    See your cash, investments, and locked funds separately. Turn on credit cards, loans, insurance, or forex only if you track them.
                  </p>
                  <button
                    type="button"
                    onClick={handleHeaderOrFeatureSignIn}
                    className="pt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-[#D9D6FF] hover:text-white transition"
                  >
                    <span>Check your net worth</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="lg:col-span-7 flex justify-center lg:justify-end">
                  <div className="w-full max-w-[500px] rounded-[22px] bg-white p-2 shadow-[0_28px_60px_-20px_rgba(0,0,0,0.65)] sm:rotate-[1deg] overflow-hidden">
                    <img
                      src={desktopNetworthImg}
                      alt="Stakd Net Worth screen separating Cash and Banks, Stocks and Crypto, and Long-Term and Property holdings"
                      width={2560}
                      height={1600}
                      loading="lazy"
                      decoding="async"
                      className="w-full aspect-[16/10] object-cover object-right-bottom rounded-[15px] select-none"
                    />
                  </div>
                </div>
              </div>
            </article>
          </div>
        </section>

        {/* Closing CTA */}
        <section className="border-t border-black/[0.06] bg-[#F8F7FC]">
          <div className="mx-auto max-w-3xl px-5 sm:px-8 py-16 sm:py-22 text-center space-y-6">
            <h2
              className="font-display font-bold tracking-[-0.032em] leading-[1.1] text-[#111116]"
              style={{fontSize: 'clamp(1.85rem, 3.8vw, 2.75rem)'}}
            >
              Start your stack today.
            </h2>
            <p className="mx-auto max-w-[42ch] text-[15px] sm:text-base text-[#555563]">
              Sign in with Google on phone or desktop. Export your records to CSV or JSON anytime.
            </p>
            <div className="pt-1 flex flex-col items-center gap-2">
              <button
                type="button"
                disabled={signingIn}
                onClick={handleHeaderOrFeatureSignIn}
                className="min-h-[52px] inline-flex items-center justify-center gap-3 rounded-full bg-[#D6D6FF] border border-[#5F5296]/22 px-7 text-[15px] font-semibold text-[#34364A] shadow-[0_14px_32px_-10px_rgba(95,82,150,0.42)] hover:bg-[#C9C9FC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A73C4] focus-visible:ring-offset-2 disabled:opacity-60 transition"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white shadow-xs">
                  <GoogleMark />
                </span>
                <span>{signingIn ? 'Connecting to Google…' : 'Continue with Google'}</span>
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Clean Minimal Footer (only real links, zero fake emails or boilerplate tabs) */}
      <footer className="border-t border-black/[0.06] bg-white pb-safe">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 py-7 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <StakdMark className="h-6 w-6 shrink-0" />
              <span className="font-display text-sm font-bold text-[#111116]">stakd</span>
              <span className="text-xs text-[#666675]">
                {APP_STAGE_LABEL} · © {new Date().getFullYear()} stakd
              </span>
            </div>

            <nav
              aria-label="Footer links"
              className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs"
            >
              <button
                type="button"
                onClick={() => openLegal('privacy')}
                className="inline-flex min-h-[40px] sm:min-h-0 items-center font-medium text-[#555563] hover:text-[#5F5296] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A73C4] rounded py-1 sm:py-0.5 transition"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => openLegal('terms')}
                className="inline-flex min-h-[40px] sm:min-h-0 items-center font-medium text-[#555563] hover:text-[#5F5296] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A73C4] rounded py-1 sm:py-0.5 transition"
              >
                Terms
              </button>
              <button
                type="button"
                onClick={() => setContactOpen(true)}
                className="inline-flex min-h-[40px] sm:min-h-0 items-center font-medium text-[#555563] hover:text-[#5F5296] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A73C4] rounded py-1 sm:py-0.5 transition"
              >
                Contact
              </button>
            </nav>
          </div>

          <p className="text-[11px] leading-relaxed text-[#666675] border-t border-black/[0.05] pt-3.5">
            Personal budgeting tool only, not financial, tax, or legal advice. Exchange rates by{' '}
            <a
              href="https://www.exchangerate-api.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#5F5296] underline hover:text-[#4B3F7D]"
            >
              ExchangeRate-API
            </a>
            .
          </p>
        </div>
      </footer>

      <LegalCenterModal
        open={legalOpen}
        activeTab={legalTab}
        onChangeTab={setLegalTab}
        onClose={() => setLegalOpen(false)}
        onOpenContact={() => {
          setLegalOpen(false);
          setContactOpen(true);
        }}
      />

      <ContactModal open={contactOpen} onClose={() => setContactOpen(false)} />
    </div>
  );
};
