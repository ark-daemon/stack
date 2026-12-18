import React, {useEffect, useRef} from 'react';
import {
  FileText,
  Scale,
  ShieldCheck,
  X,
} from './icons';
import {motion} from 'motion/react';
import {lockPageScroll} from '../lib/scrollLock';
import {useFluidSheet} from '../lib/triggerOrigin';

export type LegalDocTab = 'privacy' | 'terms';

export const LEGAL_EFFECTIVE_DATE = 'December 13, 2026';

interface LegalCenterModalProps {
  open: boolean;
  activeTab: LegalDocTab;
  onChangeTab: (tab: LegalDocTab) => void;
  onClose: () => void;
  onOpenContact?: () => void;
}

const LEGAL_TABS: {
  id: LegalDocTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{className?: string}>;
}[] = [
  {id: 'privacy', label: 'Privacy Policy', shortLabel: 'Privacy', icon: ShieldCheck},
  {id: 'terms', label: 'Terms of Use', shortLabel: 'Terms', icon: Scale},
];

export const LegalCenterModal: React.FC<LegalCenterModalProps> = ({
  open,
  activeTab,
  onChangeTab,
  onClose,
  onOpenContact,
}) => {
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const {rendered, isDragging, panelRef, panelStyle, backdropStyle, dragHandlers} = useFluidSheet({
    open,
    onClose,
    enableDrag: true,
    pushBackCanvas: true,
  });

  useEffect(() => {
    if (!open) return;
    const unlock = lockPageScroll();
    const focusTimer = window.setTimeout(() => closeBtnRef.current?.focus(), 40);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      unlock();
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (contentRef.current) {
      contentRef.current.scrollTop = 0;
    }
  }, [activeTab, open]);

  if (!rendered) return null;

  return (
    <motion.div
      key="legal-modal-backdrop"
      style={backdropStyle}
      onClick={() => {
        if (open) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      className={`fixed inset-0 w-screen z-[70] flex items-end sm:items-center justify-center glass-backdrop p-0 sm:p-4 ${
        open ? '' : 'pointer-events-none'
      }`}
    >
      <motion.div
        key="legal-modal-panel"
        ref={panelRef}
        style={panelStyle}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[var(--surface-card)] border border-[#15102A]/12 dark:border-white/10 glass-sheet"
      >
        {/* Drag-to-dismiss header */}
        <div
          {...dragHandlers}
          data-sheet-handle
          className={`shrink-0 select-none touch-none sm:touch-auto ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab sm:cursor-default'
          }`}
        >
          <div className="pt-2.5 pb-0.5 sm:hidden flex justify-center">
            <div
              className={`h-1.5 w-10 origin-center rounded-full transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                isDragging
                  ? 'scale-x-[1.2] bg-[#9A95B2] dark:bg-[#5B5578]'
                  : 'scale-x-100 bg-[#D4D0E5] dark:bg-[#332E4A]'
              }`}
            />
          </div>

          <div className="flex items-center justify-between gap-3 px-5 sm:px-6 pt-3 sm:pt-5 pb-3 border-b border-[#15102A]/[0.08] dark:border-white/[0.08]">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink">
                <FileText className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2
                  id="legal-modal-title"
                  className="font-display text-base sm:text-lg font-bold text-[#111820] dark:text-[#F1F5F9] truncate"
                >
                  Privacy &amp; Terms
                </h2>
                <p className="text-xs text-[#57536E] dark:text-[#9AA8B6]">
                  Updated {LEGAL_EFFECTIVE_DATE}
                </p>
              </div>
            </div>

            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Close privacy and terms dialog"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] hover:text-[#111820] dark:hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ink transition"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Tab Bar */}
        <div
          role="tablist"
          aria-label="Policy documents"
          className="shrink-0 flex items-center gap-1.5 px-5 sm:px-6 py-2.5 bg-[#F8F7FC] dark:bg-[var(--surface-input)] border-b border-[#15102A]/[0.07] dark:border-white/[0.07]"
        >
          {LEGAL_TABS.map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`legal-tab-${tab.id}`}
                aria-selected={selected}
                aria-controls={`legal-panel-${tab.id}`}
                onClick={() => onChangeTab(tab.id)}
                className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ink ${
                  selected
                    ? 'border-transparent bg-primary text-primary-foreground shadow-xs'
                    : 'bg-white dark:bg-[#181526] text-[#45415C] dark:text-[#B5B0CC] border-[#E2E0EC] dark:border-white/[0.08] hover:border-brand-ink/45'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Document Body */}
        <div
          ref={contentRef}
          data-sheet-body
          role="tabpanel"
          id={`legal-panel-${activeTab}`}
          aria-labelledby={`legal-tab-${activeTab}`}
          tabIndex={0}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 py-5 space-y-5 text-sm leading-relaxed text-[#36324A] dark:text-[#CBD5E1] focus-visible:outline-none"
        >
          {activeTab === 'privacy' && (
            <>
              <div className="rounded-2xl border border-brand-ink/20 bg-[#F7F5FF] dark:bg-[#1B1630] p-4 space-y-1">
                <p className="text-xs font-semibold text-brand-ink">
                  Short version
                </p>
                <p className="text-xs sm:text-sm text-[#2A263D] dark:text-[#E2E8F0]">
                  Stakd stores your sign-in info and the financial records you enter so they sync across your devices. We never ask for bank passwords, run ad trackers, or sell your data.
                </p>
              </div>

              <section className="space-y-2">
                <h3 className="text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  1. What Stakd collects
                </h3>
                <p>
                  When you sign in with Google or an email magic link through Supabase Auth, Stakd stores your user ID, email address, and display name so only you can open your workspace.
                </p>
                <p>
                  Stakd also stores the entries you create: accounts, savings pockets, categories, transactions, recurring bills, goals, investments, optional modules (credit cards, loans, insurance), and app settings.
                </p>
                <p>
                  Stakd never asks for bank logins, OTPs, card numbers, CVVs, or government IDs.
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  2. Sync, offline storage, and third-party services
                </h3>
                <p>
                  Your records sync through Supabase over HTTPS with per-user access rules. Stakd also keeps local copies in browser storage so your session stays signed in, exchange rates stay cached, and the app works offline. If you use a shared device, sign out when you finish. There are no ad or analytics cookies.
                </p>
                <p>
                  Public currency rates come from ExchangeRate-API (<code className="font-mono text-xs">open.er-api.com</code>) without sending any personal information.
                </p>
                <p>
                  If you send a note through the Contact form, your name, email, and message are routed through Web3Forms so we can reply to you.
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  3. Shared spaces
                </h3>
                <p>
                  When you create or join a shared space, other members can see your display name and the accounts or entries you assign to that space. Personal accounts stay hidden from other members unless you choose to share them.
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  4. Exporting and deleting your data
                </h3>
                <p>
                  You can export a CSV or JSON copy, edit any record, or clear your personal data anytime in <em>Settings &gt; Personal &gt; Import, Export &amp; Backup</em>. To delete your login account permanently, message us through the Contact form.
                </p>
              </section>
            </>
          )}

          {activeTab === 'terms' && (
            <>
              <div className="rounded-2xl border border-[#C84050]/25 bg-[#FCEEEF] dark:bg-[#2F161C] p-4 space-y-1">
                <p className="text-xs font-semibold text-[#A62938] dark:text-[#F87D8A]">
                  Personal tracker only
                </p>
                <p className="text-xs sm:text-sm text-[#4A171E] dark:text-[#FDE2E5]">
                  Stakd is a personal budgeting and record-keeping tool. It is not a bank, advisor, accountant, or law firm, and nothing in the app is financial, tax, or legal advice.
                </p>
              </div>

              <section className="space-y-2">
                <h3 className="text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  1. Your account and shared spaces
                </h3>
                <p>
                  Using Stakd means you agree to these terms and our Privacy Policy. You are responsible for keeping your Google account or email inbox secure, and for checking who you invite into a shared space. Do not abuse the service or attempt to access another person's workspace.
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  2. Balances and exchange rates
                </h3>
                <p>
                  Stakd does not hold money, move funds between banks, or pay bills on your behalf. Currency conversions use public indicative rates from ExchangeRate-API and can differ from your bank or card settlement rate. Check real balances, card statements, and loan due dates directly with your bank or lender.
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  3. Ownership, backups, and changes
                </h3>
                <p>
                  You own all records and notes you enter into Stakd. The app is free right now and provided "as is" without uptime guarantees, so export a CSV or JSON backup occasionally for records you want to keep long term.
                </p>
                <p>
                  Bank and wallet names shown as presets (such as BPI, GoTyme, GCash, or Maya) belong to their respective owners and are included for convenience only. We may update these terms as Stakd changes; the latest update date always appears at the top of this window.
                </p>
              </section>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-5 sm:px-6 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom,0px))] border-t border-[#15102A]/[0.08] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)]">
          {onOpenContact ? (
            <button
              type="button"
              onClick={onOpenContact}
              className="text-xs font-semibold text-brand-ink hover:underline"
            >
              Have a question? Send a message
            </button>
          ) : (
            <span className="text-[11px] text-[#57536E] dark:text-[#9AA8B6]">
              stakd personal finance
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="btn-primary min-h-[40px] rounded-xl px-4 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ink focus-visible:ring-offset-2"
          >
            Done
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};
