import React, {useEffect, useRef} from 'react';
import {
  Building2,
  Cookie,
  CreditCard,
  ExternalLink,
  FileText,
  Scale,
  ShieldCheck,
  X,
} from 'lucide-react';
import {AnimatePresence, motion, useReducedMotion} from 'motion/react';
import {FLUID_SPRINGS} from '../lib/fluidPhysics';

export type LegalDocTab = 'privacy' | 'terms' | 'cookies' | 'refunds' | 'business';

export const LEGAL_EFFECTIVE_DATE = 'November 24, 2026';

// Update these operator details with your registered legal entity, address, and live support inbox before commercial launch.
export const BUSINESS_DETAILS = {
  brandName: 'stakd',
  operatorName: 'stakd Personal Finance (Independent Web Operator)',
  jurisdiction: 'Republic of the Philippines',
  registeredLocation: 'Metro Manila, Philippines (Update with registered business address)',
  supportEmail: 'support@stakd.app',
  privacyEmail: 'privacy@stakd.app',
  dpoTitle: 'Data Protection Contact (stakd)',
} as const;

interface LegalCenterModalProps {
  open: boolean;
  activeTab: LegalDocTab;
  onChangeTab: (tab: LegalDocTab) => void;
  onClose: () => void;
}

const LEGAL_TABS: {
  id: LegalDocTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{className?: string}>;
}[] = [
  {id: 'privacy', label: 'Privacy Policy', shortLabel: 'Privacy', icon: ShieldCheck},
  {id: 'terms', label: 'Terms & Conditions', shortLabel: 'Terms', icon: Scale},
  {id: 'cookies', label: 'Cookie & Storage Policy', shortLabel: 'Cookies', icon: Cookie},
  {id: 'refunds', label: 'Refund & Pricing', shortLabel: 'Pricing & Refunds', icon: CreditCard},
  {id: 'business', label: 'Business & Contact', shortLabel: 'Operator', icon: Building2},
];

export const LegalCenterModal: React.FC<LegalCenterModalProps> = ({
  open,
  activeTab,
  onChangeTab,
  onClose,
}) => {
  const prefersReduced = useReducedMotion();
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => closeBtnRef.current?.focus(), 40);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (contentRef.current) {
      contentRef.current.scrollTop = 0;
    }
  }, [activeTab, open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="legal-modal-backdrop"
          initial={{opacity: 0}}
          animate={{opacity: 1}}
          exit={{opacity: 0}}
          transition={{duration: 0.18}}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-modal-title"
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-[#0C0A18]/65 dark:bg-[#05040B]/80 backdrop-blur-md p-0 sm:p-4"
        >
          <motion.div
            key="legal-modal-panel"
            initial={prefersReduced ? {opacity: 0} : {opacity: 0, y: 20, scale: 0.97}}
            animate={prefersReduced ? {opacity: 1} : {opacity: 1, y: 0, scale: 1}}
            exit={prefersReduced ? {opacity: 0} : {opacity: 0, y: 16, scale: 0.97}}
            transition={prefersReduced ? {duration: 0.14} : FLUID_SPRINGS.disclosure}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-3xl max-h-[90dvh] flex flex-col overflow-hidden rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[#14121F] border border-[#15102A]/12 dark:border-white/10 shadow-[0_32px_90px_-16px_rgba(18,12,46,0.45)]"
          >
            {/* Header */}
            <div className="shrink-0 flex items-center justify-between gap-3 px-5 sm:px-6 pt-5 pb-3 border-b border-[#15102A]/[0.08] dark:border-white/[0.08]">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3F0FF] dark:bg-[#221B3D] text-[#5B3FD1] dark:text-[#A78BFA]">
                  <FileText className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2
                    id="legal-modal-title"
                    className="font-display text-base sm:text-lg font-bold text-[#111820] dark:text-[#F1F5F9] truncate"
                  >
                    Legal, Privacy &amp; Policies
                  </h2>
                  <p className="text-xs text-[#57536E] dark:text-[#9AA8B6]">
                    Last updated {LEGAL_EFFECTIVE_DATE}
                  </p>
                </div>
              </div>

              <button
                ref={closeBtnRef}
                type="button"
                onClick={onClose}
                aria-label="Close legal and policy dialog"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] hover:text-[#111820] dark:hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD1] transition"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {/* Accessible Tab Bar */}
            <div
              role="tablist"
              aria-label="Policy documents"
              className="shrink-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar px-5 sm:px-6 py-2.5 bg-[#F8F7FC] dark:bg-[#0F0D18] border-b border-[#15102A]/[0.07] dark:border-white/[0.07]"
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
                    className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD1] ${
                      selected
                        ? 'bg-[#5B3FD1] text-white shadow-xs'
                        : 'bg-white dark:bg-[#181526] text-[#45415C] dark:text-[#B5B0CC] border border-[#E2E0EC] dark:border-[#262338] hover:border-[#5B3FD1]/45'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{tab.shortLabel}</span>
                  </button>
                );
              })}
            </div>

            {/* Scrollable Document Body */}
            <div
              ref={contentRef}
              role="tabpanel"
              id={`legal-panel-${activeTab}`}
              aria-labelledby={`legal-tab-${activeTab}`}
              tabIndex={0}
              className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-5 space-y-5 text-sm leading-relaxed text-[#36324A] dark:text-[#CBD5E1] focus-visible:outline-none"
            >
              {activeTab === 'privacy' && (
                <>
                  <div className="rounded-2xl border border-[#5B3FD1]/20 bg-[#F7F5FF] dark:bg-[#1B1630] p-4 space-y-1.5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#5B3FD1] dark:text-[#C4B5FD]">
                      Plain-English Summary
                    </p>
                    <p className="text-xs sm:text-sm text-[#2A263D] dark:text-[#E2E8F0]">
                      stakd stores only what you enter plus your Google sign-in identity so your ledger syncs across devices. We never ask for bank passwords, run zero ad or analytics trackers, and never sell your financial data.
                    </p>
                  </div>

                  <section className="space-y-2">
                    <h3 className="text-base font-bold text-[#111820] dark:text-[#F1F5F9]">
                      1. Information We Collect
                    </h3>
                    <ul className="list-disc pl-5 space-y-1.5">
                      <li>
                        <strong>Account Identity (via Google Sign-In / Firebase Authentication):</strong>{' '}
                        Your unique user identifier (UID), display name, and verified email address used strictly to authenticate your session and isolate your workspace.
                      </li>
                      <li>
                        <strong>User-Entered Financial Records:</strong> Accounts, savings pockets, budget categories, transactions, recurring bills, goals, portfolio holdings, optional Track More entries (credit card statements, loans, insurance reminders, forex cash positions), and workspace preferences (display currency, theme, privacy toggle).
                      </li>
                      <li>
                        <strong>What We Do Not Collect:</strong> We do <em>not</em> connect to banks via open-banking aggregators, do not ask for online banking passwords, OTPs, CVVs, or payment card numbers, and do not collect government ID numbers.
                      </li>
                    </ul>
                  </section>

                  <section className="space-y-2">
                    <h3 className="text-base font-bold text-[#111820] dark:text-[#F1F5F9]">
                      2. How We Use &amp; Store Your Data
                    </h3>
                    <ul className="list-disc pl-5 space-y-1.5">
                      <li>
                        <strong>Cloud Sync &amp; Auth:</strong> Processed via Google Firebase Authentication and Cloud Firestore using HTTPS encryption in transit and strict per-user / per-space Firestore Security Rules.
                      </li>
                      <li>
                        <strong>Shared &ldquo;Together&rdquo; Spaces:</strong> If you voluntarily create or join a Together Space using an invite code, records you explicitly mark as <em>Together</em> (shared accounts, transactions, recurring items, goals) and your display name are visible to members of that Space. Personal accounts and pockets outside that Space remain private to your UID.
                      </li>
                      <li>
                        <strong>Live Exchange Rates:</strong> The app performs an unauthenticated public request to ExchangeRate-API (<code className="font-mono text-xs">open.er-api.com</code>) to retrieve world FX rates. No personal financial data or user identifiers are transmitted in this request.
                      </li>
                      <li>
                        <strong>Zero Analytics, Zero Ad Pixels, Zero Data Sales:</strong> stakd does not embed third-party advertising SDKs, tracking pixels, or behavioral analytics platforms, and never sells, rents, or brokers your data.
                      </li>
                    </ul>
                  </section>

                  <section className="space-y-2">
                    <h3 className="text-base font-bold text-[#111820] dark:text-[#F1F5F9]">
                      3. Your Privacy Rights (PH RA 10173, GDPR &amp; CCPA)
                    </h3>
                    <p>
                      Depending on your location, including under the Philippine Data Privacy Act of 2012 (Republic Act No. 10173), EU/UK GDPR, and California CCPA/CPRA, you have the right to:
                    </p>
                    <ul className="list-disc pl-5 space-y-1.5">
                      <li>
                        <strong>Access &amp; Portability:</strong> Export your transactions and portfolio as CSV or download a complete JSON workspace backup at any time under <em>Settings → Personal → Export Data</em>.
                      </li>
                      <li>
                        <strong>Correction &amp; Erasure:</strong> Edit or delete individual records anytime, or clear your personal workspace data in <em>Settings</em>. For full authentication account removal or privacy inquiries, email{' '}
                        <a
                          href={`mailto:${BUSINESS_DETAILS.privacyEmail}`}
                          className="font-semibold text-[#5B3FD1] dark:text-[#A78BFA] underline"
                        >
                          {BUSINESS_DETAILS.privacyEmail}
                        </a>
                        .
                      </li>
                      <li>
                        <strong>Objection &amp; Complaints:</strong> You may withdraw consent by stopping use and clearing/deleting your data, and you retain the right to lodge a complaint with the Philippine National Privacy Commission (NPC) or your local data protection authority.
                      </li>
                    </ul>
                  </section>

                  <section className="space-y-2">
                    <h3 className="text-base font-bold text-[#111820] dark:text-[#F1F5F9]">
                      4. Data Retention &amp; Children&apos;s Privacy
                    </h3>
                    <p>
                      We retain your records only while your account remains active or until you delete them. stakd is not directed at children under 13 (or 16 in applicable EEA jurisdictions), and we do not knowingly collect data from minors without verifiable parental consent.
                    </p>
                  </section>
                </>
              )}

              {activeTab === 'terms' && (
                <>
                  <div className="rounded-2xl border border-[#C84050]/25 bg-[#FCEEEF] dark:bg-[#2F161C] p-4 space-y-1.5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#A62938] dark:text-[#F87D8A]">
                      Not Financial, Tax, Investment, or Legal Advice
                    </p>
                    <p className="text-xs sm:text-sm text-[#4A171E] dark:text-[#FDE2E5]">
                      stakd is a personal budgeting and record-keeping tool only. It is not a bank, e-money issuer, licensed investment advisor, accountant, or law firm. Nothing displayed in stakd (including payoff simulations, utilization bars, or FX conversions) constitutes regulated financial, tax, or legal advice.
                    </p>
                  </div>

                  <section className="space-y-2">
                    <h3 className="text-base font-bold text-[#111820] dark:text-[#F1F5F9]">
                      1. Acceptance of Terms
                    </h3>
                    <p>
                      By checking the consent confirmation and signing in to or using {BUSINESS_DETAILS.brandName}, you agree to these Terms &amp; Conditions and our Privacy Policy. You confirm that you are at least 18 years old (or have legal guardian permission where permitted by law).
                    </p>
                  </section>

                  <section className="space-y-2">
                    <h3 className="text-base font-bold text-[#111820] dark:text-[#F1F5F9]">
                      2. Scope of Service &amp; Accuracy of Estimates
                    </h3>
                    <ul className="list-disc pl-5 space-y-1.5">
                      <li>
                        <strong>Manual Ledger Only:</strong> stakd does not hold funds, initiate real bank transfers, pay bills on your behalf, or submit tax filings.
                      </li>
                      <li>
                        <strong>Indicative FX Rates:</strong> Multi-currency conversions (160+ world currencies + USDT) use third-party public rates from ExchangeRate-API cached for up to 6 hours. Rates are indicative only and will differ from bank, remittance, card network, or broker settlement rates and fees.
                      </li>
                      <li>
                        <strong>User Verification:</strong> Always verify real balances, loan payoff schedules, credit card due dates, and insurance renewal deadlines directly with your financial institutions.
                      </li>
                    </ul>
                  </section>

                  <section className="space-y-2">
                    <h3 className="text-base font-bold text-[#111820] dark:text-[#F1F5F9]">
                      3. User Accounts, Shared Spaces &amp; Acceptable Use
                    </h3>
                    <ul className="list-disc pl-5 space-y-1.5">
                      <li>
                        You are responsible for safeguarding your Google Account credentials and for all activity logged under your session.
                      </li>
                      <li>
                        When inviting partners, family members, or friends to a Together Space, share invite codes only with people you trust. You are responsible for reviewing what records you assign to a shared Space.
                      </li>
                      <li>
                        You agree not to attempt unauthorized access, circumvent security rules, automate abusive requests, or use the service for unlawful activity.
                      </li>
                    </ul>
                  </section>

                  <section className="space-y-2">
                    <h3 className="text-base font-bold text-[#111820] dark:text-[#F1F5F9]">
                      4. Intellectual Property &amp; Data Ownership
                    </h3>
                    <p>
                      You retain full ownership of all financial data and notes you enter into stakd. The stakd name, interface design, and source code remain the intellectual property of the operator.
                    </p>
                  </section>

                  <section className="space-y-2">
                    <h3 className="text-base font-bold text-[#111820] dark:text-[#F1F5F9]">
                      5. Warranty Disclaimer, Liability Cap &amp; Governing Law
                    </h3>
                    <p>
                      The service is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo; without warranties of uninterrupted availability or error-free calculations. To the maximum extent permitted by applicable law, the operator shall not be liable for indirect, incidental, special, or consequential damages, lost profits, or financial decisions made in reliance on app figures. Nothing in these terms limits statutory consumer rights that cannot be waived by law. These terms are governed by the laws of the {BUSINESS_DETAILS.jurisdiction}.
                    </p>
                  </section>
                </>
              )}

              {activeTab === 'cookies' && (
                <>
                  <div className="rounded-2xl border border-[#1F7A5A]/25 bg-[#EAF5F0] dark:bg-[#132C23] p-4 space-y-1.5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#175E45] dark:text-[#4ADEA8]">
                      Essential Storage Only (Zero Tracking Cookies)
                    </p>
                    <p className="text-xs sm:text-sm text-[#144735] dark:text-[#D1FAE5]">
                      stakd does not use advertising cookies, cross-site tracking cookies, or third-party analytics scripts. Only strictly necessary browser storage is used to keep the app signed in, fast, and offline-capable.
                    </p>
                  </div>

                  <section className="space-y-2">
                    <h3 className="text-base font-bold text-[#111820] dark:text-[#F1F5F9]">
                      1. Browser Storage Inventory
                    </h3>
                    <div className="overflow-x-auto rounded-2xl border border-[#E2E0EC] dark:border-[#262338]">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-[#F8F7FC] dark:bg-[#0F0D18] text-[#45415C] dark:text-[#B5B0CC] border-b border-[#E2E0EC] dark:border-[#262338]">
                            <th className="px-3 py-2.5 font-semibold">Storage / Key</th>
                            <th className="px-3 py-2.5 font-semibold">Category</th>
                            <th className="px-3 py-2.5 font-semibold">Purpose</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E0EC]/80 dark:divide-[#262338]">
                          <tr>
                            <td className="px-3 py-2.5 font-mono text-[11px]">Firebase Auth (IndexedDB)</td>
                            <td className="px-3 py-2.5 font-medium">Strictly Necessary</td>
                            <td className="px-3 py-2.5">Maintains your authenticated Google Sign-In session securely.</td>
                          </tr>
                          <tr>
                            <td className="px-3 py-2.5 font-mono text-[11px]">stakd_fx_rates_v2</td>
                            <td className="px-3 py-2.5 font-medium">Functional</td>
                            <td className="px-3 py-2.5">Caches 160+ world FX rates locally for 6 hours for offline conversion.</td>
                          </tr>
                          <tr>
                            <td className="px-3 py-2.5 font-mono text-[11px]">stakd_haptics / onboarding / notice</td>
                            <td className="px-3 py-2.5 font-medium">Functional</td>
                            <td className="px-3 py-2.5">Remembers haptic preference, onboarding completion, and notice dismissal.</td>
                          </tr>
                          <tr>
                            <td className="px-3 py-2.5 font-mono text-[11px]">PWA Service Worker Cache</td>
                            <td className="px-3 py-2.5 font-medium">Functional</td>
                            <td className="px-3 py-2.5">Stores static app files so stakd opens reliably on slow or offline connections.</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </section>

                  <section className="space-y-2">
                    <h3 className="text-base font-bold text-[#111820] dark:text-[#F1F5F9]">
                      2. Third-Party Network Requests &amp; Embeds Audit
                    </h3>
                    <ul className="list-disc pl-5 space-y-1.5">
                      <li>
                        <strong>Third-Party Embeds (Iframes/Social Widgets):</strong> None. stakd does not embed YouTube players, social buttons, ad frames, or chat widgets.
                      </li>
                      <li>
                        <strong>Google Firebase (Auth &amp; Firestore):</strong> Required for sign-in and cloud sync once you choose to authenticate.
                      </li>
                      <li>
                        <strong>ExchangeRate-API (<code className="font-mono text-xs">open.er-api.com</code>):</strong> Public rate feed for live FX conversion.{' '}
                        <a
                          href="https://www.exchangerate-api.com"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 font-semibold text-[#5B3FD1] dark:text-[#A78BFA] underline"
                        >
                          Rates By Exchange Rate API
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                        .
                      </li>
                      <li>
                        <strong>Google Fonts (<code className="font-mono text-xs">fonts.googleapis.com</code>):</strong> Loads DM Sans, Plus Jakarta Sans, and JetBrains Mono typefaces. Standard browser font requests expose your IP address and user-agent string to Google&apos;s font CDN without setting marketing cookies.
                      </li>
                    </ul>
                  </section>

                  <section className="space-y-2">
                    <h3 className="text-base font-bold text-[#111820] dark:text-[#F1F5F9]">
                      3. Managing Browser Storage
                    </h3>
                    <p>
                      You can clear site data, cookies, and local storage at any time via your browser settings. Clearing authentication storage will sign you out until you sign in again.
                    </p>
                  </section>
                </>
              )}

              {activeTab === 'refunds' && (
                <>
                  <div className="rounded-2xl border border-[#5B3FD1]/20 bg-[#F7F5FF] dark:bg-[#1B1630] p-4 space-y-1.5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#5B3FD1] dark:text-[#C4B5FD]">
                      Currently 100% Free (No Payments Collected)
                    </p>
                    <p className="text-xs sm:text-sm text-[#2A263D] dark:text-[#E2E8F0]">
                      stakd does not collect credit card numbers, process subscriptions, or charge usage fees at this time.
                    </p>
                  </div>

                  <section className="space-y-2">
                    <h3 className="text-base font-bold text-[#111820] dark:text-[#F1F5F9]">
                      1. Free Access &amp; Zero-Fee Cancellation
                    </h3>
                    <p>
                      All current features, including 160+ currency tracking, Quick Entry, budgets, accounts &amp; pockets, Together Spaces, and CSV/JSON exports, are provided free of charge. Because no payment is taken, no refund is needed and you may export your data or stop using the service at any time with zero cancellation fees.
                    </p>
                  </section>

                  <section className="space-y-2">
                    <h3 className="text-base font-bold text-[#111820] dark:text-[#F1F5F9]">
                      2. If Paid Plans Are Introduced Later
                    </h3>
                    <ul className="list-disc pl-5 space-y-1.5">
                      <li>
                        You will never be billed automatically or upgraded without your explicit opt-in checkout consent.
                      </li>
                      <li>
                        Any future paid subscription or one-time purchase will clearly display total pricing, billing frequency, renewal terms, and a written refund window prior to payment, complying with the Philippine Consumer Act (RA 7394) and applicable local consumer protection statutes.
                      </li>
                    </ul>
                  </section>
                </>
              )}

              {activeTab === 'business' && (
                <>
                  <section className="space-y-2">
                    <h3 className="text-base font-bold text-[#111820] dark:text-[#F1F5F9]">
                      Operator &amp; Legal Contact Information
                    </h3>
                    <p>
                      In accordance with electronic commerce and data privacy transparency standards (including the Philippine E-Commerce Act RA 8792 and Data Privacy Act RA 10173), operator details are listed below:
                    </p>

                    <dl className="rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] divide-y divide-[#E2E0EC] dark:divide-[#262338] text-xs sm:text-sm">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 px-4 py-3">
                        <dt className="font-semibold text-[#57536E] dark:text-[#9AA8B6]">Service Name</dt>
                        <dd className="sm:col-span-2 font-medium text-[#111820] dark:text-[#F1F5F9]">
                          {BUSINESS_DETAILS.brandName}
                        </dd>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 px-4 py-3">
                        <dt className="font-semibold text-[#57536E] dark:text-[#9AA8B6]">Operator</dt>
                        <dd className="sm:col-span-2 font-medium text-[#111820] dark:text-[#F1F5F9]">
                          {BUSINESS_DETAILS.operatorName}
                        </dd>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 px-4 py-3">
                        <dt className="font-semibold text-[#57536E] dark:text-[#9AA8B6]">Location / Jurisdiction</dt>
                        <dd className="sm:col-span-2 font-medium text-[#111820] dark:text-[#F1F5F9]">
                          {BUSINESS_DETAILS.registeredLocation}
                        </dd>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 px-4 py-3">
                        <dt className="font-semibold text-[#57536E] dark:text-[#9AA8B6]">General Support</dt>
                        <dd className="sm:col-span-2">
                          <a
                            href={`mailto:${BUSINESS_DETAILS.supportEmail}`}
                            className="font-semibold text-[#5B3FD1] dark:text-[#A78BFA] underline"
                          >
                            {BUSINESS_DETAILS.supportEmail}
                          </a>
                        </dd>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 px-4 py-3">
                        <dt className="font-semibold text-[#57536E] dark:text-[#9AA8B6]">
                          Privacy / Data Requests
                        </dt>
                        <dd className="sm:col-span-2">
                          <span className="block font-medium text-[#111820] dark:text-[#F1F5F9]">
                            {BUSINESS_DETAILS.dpoTitle}
                          </span>
                          <a
                            href={`mailto:${BUSINESS_DETAILS.privacyEmail}`}
                            className="font-semibold text-[#5B3FD1] dark:text-[#A78BFA] underline"
                          >
                            {BUSINESS_DETAILS.privacyEmail}
                          </a>
                        </dd>
                      </div>
                    </dl>
                  </section>

                  <section className="space-y-2">
                    <h3 className="text-base font-bold text-[#111820] dark:text-[#F1F5F9]">
                      Third-Party Attribution &amp; Copyright
                    </h3>
                    <ul className="list-disc pl-5 space-y-1.5">
                      <li>
                        Exchange rates are provided via{' '}
                        <a
                          href="https://www.exchangerate-api.com"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-[#5B3FD1] dark:text-[#A78BFA] underline"
                        >
                          ExchangeRate-API
                        </a>{' '}
                        (Open Access).
                      </li>
                      <li>
                        Interface icons are rendered using the open-source Lucide icon library (ISC License) and original stakd vector marks. No stock photography or third-party copyrighted screenshots are displayed in the application interface.
                      </li>
                      <li>
                        Bank and e-wallet names mentioned as optional account presets (e.g., BPI, GoTyme, GCash, Maya, Wise) are trademarks of their respective owners and are used solely for user labeling convenience. stakd is not affiliated with, endorsed by, or sponsored by any financial institution.
                      </li>
                    </ul>
                  </section>
                </>
              )}
            </div>

            {/* Footer */}
            <div className="shrink-0 flex items-center justify-between gap-3 px-5 sm:px-6 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-[#15102A]/[0.08] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[#0F0D18]">
              <p className="text-[11px] text-[#57536E] dark:text-[#9AA8B6]">
                Questions? Email{' '}
                <a
                  href={`mailto:${BUSINESS_DETAILS.supportEmail}`}
                  className="font-semibold text-[#5B3FD1] dark:text-[#A78BFA] underline"
                >
                  {BUSINESS_DETAILS.supportEmail}
                </a>
              </p>
              <button
                type="button"
                onClick={onClose}
                className="btn-primary min-h-[40px] rounded-xl px-4 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD1] focus-visible:ring-offset-2"
              >
                Done
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
