import React, {useState} from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Banknote,
  Calendar,
  Check,
  ChevronDown,
  FileText,
  Home,
  Play,
  Plus,
  Repeat,
  Search,
  Sparkles,
  Wallet,
} from '../../components/icons';
import {AccountLogo} from '../../components/AccountLogo';
import {CategoryIcon, StakdMark} from '../../components/CategoryIcon';
import {
  formatPeso,
  LAB_ACCOUNTS,
  LAB_BILLS,
  LAB_RECEIVABLES,
  LAB_ROUTINES,
  LAB_SUMMARY,
  LAB_TRANSACTIONS,
  type LabVariantProps,
} from '../labData';

/**
 * CONCEPT 4: STAKD BRIEF
 * Radically calm single-column editorial "Today in Your Money" journal.
 * No sidebar, no heavy boxed dashboards — human prose summary, horizontal wallet pills,
 * inline 3-pill pulse, actionable checklist, and collapsible Net Worth drawer.
 */
export const BriefVariant: React.FC<LabVariantProps> = ({
  showSafeToSpend,
  hideBalances,
  isMobile,
  onAction,
}) => {
  const [activeLink, setActiveLink] = useState<'today' | 'ledger' | 'wallets' | 'bills'>('today');
  const [showNetWorthDrawer, setShowNetWorthDrawer] = useState(false);
  const [doneChecks, setDoneChecks] = useState<string[]>([]);

  const toggleCheck = (id: string, label: string) => {
    setDoneChecks((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    onAction(`Updated "${label}"`);
  };

  return (
    <div className="min-h-full bg-[#FAF9FC] dark:bg-[#0D0C14] text-[#141224] dark:text-[#F3F2FA] flex flex-col">
      {/* MINIMAL EDITORIAL TOP STRIP */}
      <header className="sticky top-0 z-20 bg-[#FAF9FC]/90 dark:bg-[#0D0C14]/90 backdrop-blur-md border-b border-[#15102A]/[0.06] dark:border-white/[0.07]">
        <div
          className={`mx-auto flex items-center justify-between gap-3 ${
            isMobile ? 'px-4 h-14' : 'max-w-[820px] px-6 h-16'
          }`}
        >
          <div className="flex items-center gap-2">
            <StakdMark className="h-7 w-7" />
            <span className="font-display text-sm font-bold tracking-tight">stakd</span>
          </div>

          {!isMobile && (
            <nav className="flex items-center gap-5 text-xs font-medium">
              {(
                [
                  ['today', 'Today'],
                  ['ledger', 'Ledger'],
                  ['wallets', 'Wallets'],
                  ['bills', 'Bills & Routines'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveLink(id);
                    onAction(`Switched to ${label}`);
                  }}
                  className={`py-1 border-b-2 transition-colors ${
                    activeLink === id
                      ? 'border-[#5F5296] dark:border-[#D6D6FF] text-[#141224] dark:text-white font-semibold'
                      : 'border-transparent text-[#76728C] hover:text-[#141224] dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </nav>
          )}

          <div className="flex items-center gap-2">
            {!isMobile && (
              <button
                type="button"
                onClick={() => onAction('Opened Quick Jump')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#15102A]/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#171525] px-3 py-1.5 text-[11px] text-[#76728C]"
              >
                <Search className="h-3 w-3" />
                <span>Jump</span>
                <kbd className="font-mono text-[10px] opacity-65">⌘K</kbd>
              </button>
            )}
            <button
              type="button"
              onClick={() => onAction('Opened Quick Entry')}
              className="inline-flex items-center gap-1 rounded-full bg-[#D6D6FF] hover:bg-[#C9C9FC] px-3.5 py-1.5 text-xs font-semibold text-[#34364A]"
            >
              <Plus className="h-3.5 w-3.5" weight="bold" />
              <span>Log</span>
            </button>
          </div>
        </div>
      </header>

      {/* CENTERED SINGLE-COLUMN EDITORIAL BRIEF */}
      <main
        className={`mx-auto w-full flex-1 ${
          isMobile ? 'px-4 pt-5 pb-24 space-y-6' : 'max-w-[820px] px-6 py-10 space-y-8'
        }`}
      >
        {/* EDITORIAL HEADLINE SUMMARY */}
        <section className="space-y-4">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#5F5296] dark:text-[#C4BFFF]">
            {LAB_SUMMARY.dateLabel} · Daily Brief
          </p>
          <h1 className="font-display text-2xl sm:text-[34px] font-bold leading-[1.2] tracking-tight">
            You have{' '}
            <span className="tabular-nums underline decoration-[#D6D6FF] decoration-4 underline-offset-4">
              {formatPeso(LAB_SUMMARY.liquidCash, hideBalances)}
            </span>{' '}
            ready across 4 wallets, up{' '}
            <span className="tabular-nums text-[#187954] dark:text-[#6EE7B7]">
              {formatPeso(LAB_SUMMARY.netMonth, hideBalances)}
            </span>{' '}
            this month.
          </h1>

          {/* Inline 3-Pill Pulse (Zero boxed SaaS cards!) */}
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white dark:bg-[#171525] border border-[#15102A]/[0.08] dark:border-white/[0.09] px-3 py-1.5">
              <span className="text-[#76728C]">In</span>
              <strong className="tabular-nums text-[#187954] dark:text-[#6EE7B7]">
                +{formatPeso(LAB_SUMMARY.incomeMonth, hideBalances, true)}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white dark:bg-[#171525] border border-[#15102A]/[0.08] dark:border-white/[0.09] px-3 py-1.5">
              <span className="text-[#76728C]">Out</span>
              <strong className="tabular-nums text-[#C84050] dark:text-[#F87D8A]">
                -{formatPeso(LAB_SUMMARY.expensesMonth, hideBalances, true)}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECEAFE] dark:bg-[#262044] px-3 py-1.5 font-semibold text-[#5F5296] dark:text-[#D6D6FF]">
              {LAB_SUMMARY.savingsRate}% kept · {LAB_SUMMARY.paceVsLastMonth}
            </span>
          </div>

          {/* Optional Safe to Spend Calm Callout */}
          {showSafeToSpend && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F1EFFD] dark:bg-[#1D1933] px-4 py-3 text-xs">
              <span className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#5F5296] dark:text-[#D6D6FF]" />
                <span>
                  <strong className="tabular-nums">{formatPeso(LAB_SUMMARY.safeToSpend, hideBalances)}</strong> safe to spend until Dec 15 after {formatPeso(LAB_SUMMARY.billsBeforePayday, hideBalances)} in bills.
                </span>
              </span>
              <button
                type="button"
                onClick={() => onAction('Opened Payday Split')}
                className="font-semibold text-[#5F5296] dark:text-[#D6D6FF] hover:underline"
              >
                Split Payday
              </button>
            </div>
          )}
        </section>

        {/* HORIZONTAL WALLET PILLS + COLLAPSIBLE NET WORTH DRAWER */}
        <section className="space-y-3 border-t border-[#15102A]/[0.07] dark:border-white/[0.08] pt-6">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#76728C]">Wallets</h2>
            <button
              type="button"
              onClick={() => setShowNetWorthDrawer((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#5F5296] dark:text-[#C4BFFF]"
            >
              <span>Net Worth {formatPeso(LAB_SUMMARY.netWorth, hideBalances, true)}</span>
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showNetWorthDrawer ? 'rotate-180' : ''}`} />
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {LAB_ACCOUNTS.map((acc) => (
              <button
                key={acc.id}
                type="button"
                onClick={() => onAction(`Opened ${acc.name}`)}
                className="inline-flex items-center gap-2.5 rounded-full border border-[#15102A]/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#151322] pl-2 pr-4 py-1.5 hover:border-[#5F5296]/40"
              >
                <AccountLogo name={acc.name} institution={acc.institution} accountType={acc.type} size="xs" />
                <span className="text-xs font-medium text-[#514E66] dark:text-[#C4C0DB]">{acc.name}</span>
                <strong className="text-xs font-bold tabular-nums">{formatPeso(acc.balance, hideBalances)}</strong>
              </button>
            ))}
          </div>

          {showNetWorthDrawer && (
            <div className="rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#151322] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <p className="text-[#76728C]">Total Net Worth</p>
                <p className="font-display text-xl font-bold tabular-nums">
                  {formatPeso(LAB_SUMMARY.netWorth, hideBalances)}
                </p>
              </div>
              <div className="flex gap-5">
                <div>
                  <p className="text-[#76728C]">Investments</p>
                  <p className="font-bold tabular-nums">{formatPeso(LAB_SUMMARY.investments, hideBalances, true)}</p>
                </div>
                <div>
                  <p className="text-[#76728C]">Debt</p>
                  <p className="font-bold tabular-nums text-[#C84050]">-{formatPeso(LAB_SUMMARY.debt, hideBalances, true)}</p>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* ACTIONABLE CHECKLIST: BILLS DUE + OWED TO YOU + 1-TAP ROUTINES */}
        <section className="space-y-3 border-t border-[#15102A]/[0.07] dark:border-white/[0.08] pt-6">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#76728C]">
              Needs Your Attention
            </h2>
            <div className="flex items-center gap-2">
              {LAB_ROUTINES.slice(0, 2).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onAction(`Ran "${r.name}"`)}
                  className="inline-flex items-center gap-1 rounded-full bg-[#ECEAFE] dark:bg-[#262044] px-2.5 py-1 text-[11px] font-semibold text-[#5F5296] dark:text-[#D6D6FF]"
                >
                  <Play className="h-2.5 w-2.5" weight="fill" />
                  <span>{r.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-[#15102A]/[0.06] dark:divide-white/[0.07] rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#151322] px-4">
            {LAB_BILLS.slice(0, 2).map((bill) => {
              const checked = doneChecks.includes(bill.id);
              return (
                <div key={bill.id} className="flex items-center justify-between gap-3 py-3">
                  <button
                    type="button"
                    onClick={() => toggleCheck(bill.id, bill.name)}
                    className="flex items-center gap-3 text-left min-w-0"
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                        checked
                          ? 'border-[#187954] bg-[#187954] text-white'
                          : 'border-[#C8C5DA] dark:border-white/20'
                      }`}
                    >
                      {checked && <Check className="h-3 w-3" weight="bold" />}
                    </span>
                    <div className="min-w-0">
                      <p className={`text-sm font-medium truncate ${checked ? 'line-through opacity-50' : ''}`}>
                        Pay {bill.name}
                      </p>
                      <p className="text-[11px] text-[#76728C]">
                        <Calendar className="inline h-3 w-3 mr-1" />
                        {bill.dueLabel} · from {bill.accountName}
                      </p>
                    </div>
                  </button>
                  <span className="text-sm font-bold tabular-nums shrink-0">
                    {formatPeso(bill.amount, hideBalances)}
                  </span>
                </div>
              );
            })}
            {LAB_RECEIVABLES.slice(0, 1).map((rec) => (
              <div key={rec.id} className="flex items-center justify-between gap-3 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#E9F8F1] dark:bg-[#143025] text-[#187954]">
                    <Banknote className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">
                      Collect from {rec.person} ({rec.reason})
                    </p>
                    <p className="text-[11px] text-[#76728C]">Owed {rec.ageLabel}</p>
                  </div>
                </div>
                <span className="text-sm font-bold tabular-nums text-[#187954] dark:text-[#6EE7B7] shrink-0">
                  +{formatPeso(rec.amount, hideBalances)}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* CLEAN CHRONOLOGICAL JOURNAL FEED */}
        <section className="space-y-3 border-t border-[#15102A]/[0.07] dark:border-white/[0.08] pt-6">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#76728C]">Recent Journal</h2>
            <button
              type="button"
              onClick={() => onAction('Opened full ledger')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#5F5296] dark:text-[#C4BFFF]"
            >
              <span>Full ledger</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          <div className="space-y-1">
            {LAB_TRANSACTIONS.map((tx) => (
              <div
                key={tx.id}
                className="flex items-center justify-between gap-3 rounded-xl px-2 py-2.5 hover:bg-white dark:hover:bg-[#171525]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F1F0F8] dark:bg-[#1F1C33] text-[#5F5296] dark:text-[#D6D6FF]">
                    <CategoryIcon icon={tx.categoryIcon} className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-medium truncate">{tx.merchant}</p>
                      {tx.note && <FileText className="h-3.5 w-3.5 text-[#76728C]" />}
                    </div>
                    <p className="text-[11px] text-[#76728C]">
                      {tx.dayGroup} {tx.timeLabel} · {tx.accountName}
                    </p>
                  </div>
                </div>
                <span
                  className={`text-sm font-semibold tabular-nums shrink-0 ${
                    tx.type === 'income' ? 'text-[#187954] dark:text-[#6EE7B7]' : ''
                  }`}
                >
                  {tx.type === 'income' ? '+' : '-'}
                  {formatPeso(tx.amount, hideBalances)}
                </span>
              </div>
            ))}
          </div>
        </section>
      </main>

      {isMobile && (
        <nav className="sticky bottom-0 z-20 flex items-center justify-around border-t border-[#15102A]/[0.07] dark:border-white/[0.08] bg-[#FAF9FC]/95 dark:bg-[#0D0C14]/95 px-2 py-2 backdrop-blur-md">
          {(
            [
              ['today', 'Today', Home],
              ['ledger', 'Ledger', ArrowLeftRight],
              ['wallets', 'Wallets', Wallet],
              ['bills', 'Bills', Repeat],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveLink(id)}
              className={`flex flex-col items-center gap-0.5 px-3 py-1 text-[10px] font-semibold ${
                activeLink === id ? 'text-[#5F5296] dark:text-[#D6D6FF]' : 'text-[#76728C]'
              }`}
            >
              <Icon className="h-4.5 w-4.5" />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      )}
    </div>
  );
};
