import React, {useEffect, useMemo, useState} from 'react';
import {ArrowRight, Check, Compass, Sparkles} from 'lucide-react';
import {AnimatePresence, motion, useReducedMotion} from 'motion/react';
import {StakdMark} from './CategoryIcon';
import {SelectDropdown} from './SelectDropdown';
import {FLUID_SPRINGS} from '../lib/fluidPhysics';
import {triggerHaptic} from '../lib/haptics';
import {buildCurrencyOptions} from '../lib/selectOptions';
import {LIMITS, type CurrencyCode} from '../types/finance';

interface WelcomeNameModalProps {
  open: boolean;
  suggestedGoogleName?: string | null;
  initialName?: string;
  initialCurrency: CurrencyCode;
  onSubmit: (result: {
    displayName: string;
    currency: CurrencyCode;
    startTour: boolean;
  }) => Promise<void>;
}

const QUICK_CURRENCIES: CurrencyCode[] = ['PHP', 'USD', 'EUR', 'SGD', 'JPY'];

export const WelcomeNameModal: React.FC<WelcomeNameModalProps> = ({
  open,
  suggestedGoogleName,
  initialName = '',
  initialCurrency,
  onSubmit,
}) => {
  const prefersReduced = useReducedMotion();
  const [name, setName] = useState(initialName);
  const [currency, setCurrency] = useState<CurrencyCode>(initialCurrency);
  const [savingMode, setSavingMode] = useState<'tour' | 'workspace' | null>(null);

  const currencyOptions = useMemo(() => buildCurrencyOptions(true), []);

  const suggestedFirstName = useMemo(() => {
    const clean = (suggestedGoogleName ?? '').trim();
    if (!clean) return '';
    return clean.split(/\s+/)[0] || clean;
  }, [suggestedGoogleName]);

  useEffect(() => {
    if (!open) return;
    setName(initialName);
    setCurrency(initialCurrency);
    setSavingMode(null);
  }, [open, initialName, initialCurrency]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const trimmedName = name.trim();
  const canSubmit = trimmedName.length > 0 && savingMode === null;

  const handleComplete = async (startTour: boolean) => {
    if (!trimmedName || savingMode !== null) return;
    triggerHaptic('selection');
    setSavingMode(startTour ? 'tour' : 'workspace');
    try {
      await onSubmit({
        displayName: trimmedName.slice(0, LIMITS.DISPLAY_NAME_MAX),
        currency,
        startTour,
      });
    } finally {
      setSavingMode(null);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="welcome-name-backdrop"
          initial={{opacity: 0}}
          animate={{opacity: 1}}
          exit={{opacity: 0}}
          transition={{duration: 0.16}}
          role="dialog"
          aria-modal="true"
          aria-labelledby="welcome-name-heading"
          className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center bg-[#0C0A18]/65 dark:bg-[#05040B]/80 backdrop-blur-md p-0 sm:p-4"
        >
          <motion.div
            key="welcome-name-card"
            initial={prefersReduced ? {opacity: 0} : {opacity: 0, y: 24, scale: 0.96}}
            animate={prefersReduced ? {opacity: 1} : {opacity: 1, y: 0, scale: 1}}
            exit={prefersReduced ? {opacity: 0} : {opacity: 0, y: 16, scale: 0.96}}
            transition={prefersReduced ? {duration: 0.14} : FLUID_SPRINGS.disclosure}
            style={{
              transformOrigin:
                typeof window !== 'undefined' && window.innerWidth < 640
                  ? '50% 100%'
                  : '50% 18%',
            }}
            className="w-full sm:max-w-[460px] rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[#14121F] border border-[#15102A]/[0.08] dark:border-white/[0.09] shadow-[0_32px_90px_-16px_rgba(18,12,46,0.48)] dark:shadow-[0_36px_96px_-16px_rgba(0,0,0,0.85)] overflow-hidden"
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleComplete(true);
              }}
              className="p-6 sm:p-7 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-5"
            >
              <div className="flex items-center gap-3">
                <StakdMark className="h-9 w-9 shrink-0" />
                <div>
                  <h2
                    id="welcome-name-heading"
                    className="font-display text-xl font-bold tracking-tight text-[#141224] dark:text-[#F3F2FA]"
                  >
                    What should we call you?
                  </h2>
                  <p className="mt-0.5 text-xs sm:text-sm text-[#514E66] dark:text-[#A39EB8]">
                    Used in your greeting and shared Together spaces. You can change it anytime in Settings → Personal.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="welcome-display-name"
                  className="block text-xs font-semibold text-[#141224] dark:text-[#F3F2FA]"
                >
                  Display name
                </label>
                <input
                  id="welcome-display-name"
                  type="text"
                  autoFocus
                  maxLength={LIMITS.DISPLAY_NAME_MAX}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Type your first name or nickname"
                  className="w-full min-h-[46px] rounded-2xl border border-[#DDD7F2] dark:border-[#2C2744] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm font-medium text-[#141224] dark:text-[#F3F2FA] placeholder-[#76728C] dark:placeholder-[#75708C] focus:border-[#5B3FD1] dark:focus:border-[#A78BFA] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
                />

                {suggestedFirstName && name.trim().toLowerCase() !== suggestedFirstName.toLowerCase() && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('selection');
                      setName(suggestedFirstName);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#F3F0FF] dark:bg-[#221B3D] px-3 py-1.5 text-xs font-medium text-[#5B3FD1] dark:text-[#A78BFA] hover:bg-[#E9E2FF] dark:hover:bg-[#2D2452] transition"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Use &ldquo;{suggestedFirstName}&rdquo; from Google</span>
                  </button>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#141224] dark:text-[#F3F2FA]">
                    Base display currency
                  </span>
                  <div className="w-[126px]">
                    <SelectDropdown
                      ariaLabel="Choose base display currency"
                      variant="compact"
                      value={currency}
                      onChange={(val) => setCurrency(val as CurrencyCode)}
                      options={currencyOptions}
                      align="right"
                      menuMinWidth={260}
                      searchPlaceholder="Search 160+ currencies…"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_CURRENCIES.map((code) => {
                    const active = currency === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => {
                          triggerHaptic('selection');
                          setCurrency(code);
                        }}
                        className={`min-h-[34px] rounded-xl px-3 text-xs font-semibold transition ${
                          active
                            ? 'bg-[#5B3FD1] text-white'
                            : 'border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] text-[#514E66] dark:text-[#A39EB8] hover:border-[#5B3FD1]/45'
                        }`}
                      >
                        {code}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-1 space-y-2">
                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="btn-primary w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl px-5 text-sm font-semibold disabled:opacity-45"
                >
                  <Compass className="h-4 w-4" />
                  <span>
                    {savingMode === 'tour' ? 'Starting tour…' : 'Save & Start Interactive Tour'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  disabled={!canSubmit}
                  onClick={() => void handleComplete(false)}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#0F0D18] px-4 text-xs font-semibold text-[#141224] dark:text-[#F3F2FA] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] disabled:opacity-45 transition"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>
                    {savingMode === 'workspace' ? 'Opening workspace…' : 'Save & enter workspace'}
                  </span>
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
