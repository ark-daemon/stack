import React, {useState} from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Banknote,
  BarChart3,
  Calendar,
  ChevronDown,
  CornerDownLeft,
  Home,
  Play,
  Repeat,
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
  type LabTransaction,
  type LabVariantProps,
} from '../labData';
import {
  ActivityRowCompact,
  CheckBillPill,
  InAppAlertButton,
  InAppPrivacyButton,
  MobileBottomThumbNav,
} from './round2Shared';

const TOP_NAV = [
  {id: 'home', label: 'Home'},
  {id: 'wallets', label: 'Wallets'},
  {id: 'bills', label: 'Bills & Routines'},
  {id: 'insights', label: 'Insights'},
] as const;

const MOBILE_TABS = [
  {id: 'home', label: 'Home', icon: Home},
  {id: 'wallets', label: 'Wallets', icon: Wallet},
  {id: 'activity', label: 'Activity', icon: ArrowLeftRight},
  {id: 'bills', label: 'Bills', icon: Repeat},
] as const;

function parseQuickPreview(raw: string): {amount: number | null; merchant: string; wallet: string} {
  const trimmed = raw.trim();
  if (!trimmed) return {amount: null, merchant: '', wallet: 'GoTyme'};
  const exprMatch = trimmed.match(/^(\d+(?:\.\d+)?(?:\s*[+\-*/]\s*\d+(?:\.\d+)?)*)\s*(.*)$/);
  let amount: number | null = null;
  let rest = trimmed;
  if (exprMatch) {
    try {
      const safe = exprMatch[1].replace(/[^0-9.+\-*/]/g, '');
      const parts = safe.split('+').map((p) => Number(p));
      if (parts.every((n) => !Number.isNaN(n))) {
        amount = parts.reduce((a, b) => a + b, 0);
      }
      rest = exprMatch[2].trim();
    } catch {
      amount = null;
    }
  }
  const lower = rest.toLowerCase();
  const wallet = lower.includes('gcash')
    ? 'GCash'
    : lower.includes('bpi')
      ? 'BPI Payroll'
      : lower.includes('maya')
        ? 'Maya'
        : 'GoTyme';
  const cleanMerchant =
    rest.replace(/\b(gcash|gotyme|bpi|maya)\b/gi, '').trim() || 'Quick Expense';
  return {amount, merchant: cleanMerchant, wallet};
}

/**
 * CONCEPT 9: RAPID
 * Command-First Daily Logger.
 * - Mobile: Compact top summary ribbon (`Safe to Spend` left, tappable `Wallets (4)` right) +
 *   Permanently anchored Smart Quick Entry Bar hero w/ 3 routine chips + inline alert pill +
 *   Recent Activity + minimal 4-tab bottom bar (NO redundant `+`!).
 * - Desktop: Clean minimal top bar + Centered Spotlight Command Bar + 60/40 workspace below.
 */
export const RapidVariant: React.FC<LabVariantProps> = ({
  showSafeToSpend,
  hideBalances,
  isMobile,
  onAction,
  onToggleHideBalances,
  initialWalletsExpanded = false,
}) => {
  const [activeNav, setActiveNav] = useState<string>('home');
  const [command, setCommand] = useState<string>('');
  const [walletsOpen, setWalletsOpen] = useState<boolean>(initialWalletsExpanded);
  const [filterAccountId, setFilterAccountId] = useState<string | null>(null);
  const [txList, setTxList] = useState<LabTransaction[]>(LAB_TRANSACTIONS);
  const [paidIds, setPaidIds] = useState<string[]>([]);

  const preview = parseQuickPreview(command);

  const visibleTx = filterAccountId
    ? txList.filter((t) => t.accountId === filterAccountId)
    : txList;

  const submitCommand = (e: React.FormEvent) => {
    e.preventDefault();
    if (!preview.amount || preview.amount <= 0) {
      onAction('Type an amount like "245 coffee gotyme"');
      return;
    }
    const nextTx: LabTransaction = {
      id: `rapid-${Date.now()}`,
      merchant: preview.merchant,
      category: 'Quick Entry',
      categoryIcon: 'coffee',
      categoryColor: 'violet',
      accountId: preview.wallet.toLowerCase().includes('gcash') ? 'gcash' : 'gotyme',
      accountName: preview.wallet,
      amount: preview.amount,
      type: 'expense',
      timeLabel: 'Just now',
      dayGroup: 'Today',
    };
    setTxList((prev) => [nextTx, ...prev]);
    setCommand('');
    onAction(`Saved ${formatPeso(preview.amount)} ${preview.merchant} (${preview.wallet})`);
  };

  const togglePaid = (id: string, name: string) => {
    setPaidIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      onAction(prev.includes(id) ? `Unmarked ${name}` : `Marked ${name} paid`);
      return next;
    });
  };

  return (
    <div className="min-h-full bg-[#F7F7FB] dark:bg-[#0D0C15] text-[#141224] dark:text-[#F4F3FB] flex flex-col">
      {/* HEADER (Minimal — no duplicate + because Quick Entry Command Bar is anchored on screen!) */}
      <header className="sticky top-0 z-20 border-b border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white/92 dark:bg-[#131120]/92 backdrop-blur-md">
        <div
          className={`mx-auto flex items-center justify-between gap-2 ${
            isMobile ? 'px-3.5 h-12' : 'max-w-[1180px] px-6 h-15'
          }`}
        >
          <div className="flex items-center gap-2">
            <StakdMark className={isMobile ? 'h-6.5 w-6.5' : 'h-8 w-8'} />
            <span className="font-display text-sm sm:text-base font-bold tracking-tight">stakd</span>
          </div>

          {!isMobile && (
            <nav className="flex items-center gap-1 rounded-full bg-[#F2F1F8] dark:bg-[#1C192E] p-1">
              {TOP_NAV.map((item) => {
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveNav(item.id);
                      onAction(`Switched to ${item.label}`);
                    }}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-white dark:bg-[#2B2447] text-[#5F5296] dark:text-[#D6D6FF] shadow-xs'
                        : 'text-[#6E6A85] dark:text-[#A39EC0]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          )}

          <div className="flex items-center gap-1.5">
            <InAppPrivacyButton hideBalances={hideBalances} onToggle={onToggleHideBalances} />
            <InAppAlertButton onClick={() => onAction('Opened Notifications')} />
          </div>
        </div>
      </header>

      {/* BODY */}
      <main
        className={`mx-auto w-full flex-1 ${
          isMobile ? 'px-3.5 pt-2.5 pb-4 space-y-3' : 'max-w-[1180px] px-6 py-6 space-y-6'
        }`}
      >
        {/* MOBILE COMPACT TOP SUMMARY RIBBON + INLINE COLLAPSIBLE WALLETS TRAY */}
        {isMobile && (
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2 rounded-2xl bg-white dark:bg-[#14121F] border border-[#15102A]/[0.07] dark:border-white/[0.08] px-3 py-2">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#76728C]">
                  {showSafeToSpend ? 'Safe to Spend' : 'Ready Cash'}
                </p>
                <p className="font-display text-lg font-bold tabular-nums leading-tight">
                  {formatPeso(
                    showSafeToSpend ? LAB_SUMMARY.safeToSpend : LAB_SUMMARY.liquidCash,
                    hideBalances
                  )}
                </p>
              </div>
              <button
                type="button"
                aria-expanded={walletsOpen}
                onClick={() => setWalletsOpen((o) => !o)}
                className="inline-flex items-center gap-1 rounded-full bg-[#ECEAFE] dark:bg-[#272047] px-3 py-1.5 text-xs font-semibold text-[#5F5296] dark:text-[#D6D6FF] shrink-0"
              >
                <Wallet className="h-3.5 w-3.5" />
                <span>Wallets (4)</span>
                <ChevronDown
                  className={`h-3 w-3 transition-transform ${walletsOpen ? 'rotate-180' : ''}`}
                />
              </button>
            </div>

            {walletsOpen && (
              <div className="rounded-2xl border border-[#5F5296]/[0.15] bg-white dark:bg-[#14121F] p-3 space-y-2">
                <div className="grid grid-cols-2 gap-1.5">
                  {LAB_ACCOUNTS.map((acc) => {
                    const active = filterAccountId === acc.id;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => setFilterAccountId(active ? null : acc.id)}
                        className={`flex items-center justify-between gap-1.5 rounded-xl px-2.5 py-2 text-left border ${
                          active
                            ? 'border-[#5F5296] bg-[#F3F2FF] dark:bg-[#241E42]'
                            : 'border-[#15102A]/[0.06] bg-[#F8F7FC] dark:bg-[#1B182C]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <AccountLogo
                            name={acc.name}
                            institution={acc.institution}
                            accountType={acc.type}
                            size="xs"
                          />
                          <span className="text-[11px] font-semibold truncate">{acc.name.split(' ')[0]}</span>
                        </div>
                        <span className="text-[11px] font-bold tabular-nums">
                          {formatPeso(acc.balance, hideBalances, true)}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => onAction('Opened Check balance')}
                  className="w-full rounded-xl bg-[#D6D6FF] py-1.5 text-xs font-semibold text-[#34364A]"
                >
                  Check balance
                </button>
              </div>
            )}
          </section>
        )}

        {/* HERO: SPOTLIGHT SMART QUICK ENTRY BAR (Anchored Hero on Mobile + Centered Spotlight on Desktop!) */}
        <section className={isMobile ? '' : 'mx-auto max-w-[780px]'}>
          <form
            onSubmit={submitCommand}
            className="rounded-[24px] border border-[#5F5296]/25 dark:border-[#D6D6FF]/20 bg-white dark:bg-[#14121F] p-3.5 sm:p-4 shadow-[0_14px_34px_-22px_rgba(95,82,150,0.45)] space-y-3"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#D6D6FF] text-[#34364A]">
                <Sparkles className="h-4.5 w-4.5" />
              </span>
              <input
                type="text"
                value={command}
                onChange={(e) => setCommand(e.target.value)}
                placeholder='Try "245 coffee gotyme" or "145+85 lunch"'
                className="flex-1 min-w-0 bg-transparent text-sm sm:text-base font-medium placeholder:text-[#8E89A8] focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#D6D6FF] hover:bg-[#C9C9FC] px-3.5 text-xs font-semibold text-[#34364A] shrink-0"
              >
                <CornerDownLeft className="h-3.5 w-3.5" />
                <span>Log</span>
              </button>
            </div>

            {preview.amount !== null && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#F4F3FE] dark:bg-[#1E1A33] px-3 py-1.5 text-xs">
                <span className="font-bold text-[#5F5296] dark:text-[#D6D6FF]">Parsed:</span>
                <span className="font-bold tabular-nums">{formatPeso(preview.amount)}</span>
                <span className="text-[#76728C]">·</span>
                <span className="font-semibold">{preview.merchant}</span>
                <span className="text-[#76728C]">·</span>
                <span className="rounded-full bg-white dark:bg-[#292347] px-2 py-0.5 text-[11px] font-semibold">
                  {preview.wallet}
                </span>
              </div>
            )}

            {/* 3 Tappable Routine Chips Hugging Command Bar Bottom */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar pt-1 border-t border-[#15102A]/[0.06] dark:border-white/[0.06]">
              {LAB_ROUTINES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onAction(`Logged routine "${r.name}" (${formatPeso(r.total)})`)}
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-[#F4F3FB] dark:bg-[#1E1B30] hover:bg-[#EAE8FD] px-2.5 py-1 text-[11px] font-semibold text-[#4F4A68] dark:text-[#D5D1EE]"
                >
                  <Play className="h-2.5 w-2.5 text-[#5F5296] dark:text-[#D6D6FF]" weight="fill" />
                  <span>{r.name}</span>
                  <span className="text-[#76728C] tabular-nums">{formatPeso(r.total, hideBalances)}</span>
                </button>
              ))}
            </div>
          </form>
        </section>

        {/* MOBILE INLINE ALERT PILL */}
        {isMobile && (
          <button
            type="button"
            onClick={() => onAction('Opened Bills & Owed to You')}
            className="w-full flex items-center justify-between rounded-2xl bg-[#F2F0FE] dark:bg-[#1D1933] border border-[#5F5296]/[0.14] px-3.5 py-2 text-xs font-semibold text-[#5F5296] dark:text-[#D6D6FF]"
          >
            <span className="inline-flex items-center gap-2">
              <Calendar className="h-3.5 w-3.5" />
              <span>2 bills due · {formatPeso(1670, hideBalances)} owed to you</span>
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}

        {/* WORKSPACE BELOW (Recent Activity on Left / Wallets & Bills Right on Desktop) */}
        <section className={`grid gap-5 ${isMobile ? 'grid-cols-1' : 'grid-cols-12 items-start'}`}>
          {/* Activity Stream (60% Desktop) */}
          <div
            className={`${
              isMobile ? 'p-4 rounded-[22px]' : 'col-span-7 p-5 rounded-[24px]'
            } border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F]`}
          >
            <div className="flex items-center justify-between mb-2">
              <h2 className="font-display text-sm font-bold">
                {filterAccountId
                  ? `${LAB_ACCOUNTS.find((a) => a.id === filterAccountId)?.name} Entries`
                  : 'Recent Activity'}
              </h2>
              {filterAccountId && (
                <button
                  type="button"
                  onClick={() => setFilterAccountId(null)}
                  className="text-xs font-semibold text-[#5F5296]"
                >
                  All wallets
                </button>
              )}
            </div>
            <div className="space-y-0.5">
              {(isMobile ? visibleTx.slice(0, 4) : visibleTx).map((tx) => (
                <ActivityRowCompact
                  key={tx.id}
                  tx={tx}
                  hideBalances={hideBalances}
                  onClick={() => onAction(`Opened ${tx.merchant}`)}
                />
              ))}
            </div>
          </div>

          {/* Right 40% Desktop: Safe to Spend + Interactive Wallets + Bills/Owed */}
          {!isMobile && (
            <div className="col-span-5 space-y-4">
              <div className="rounded-[24px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-5 space-y-4">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#76728C]">
                      {showSafeToSpend ? 'Safe to Spend' : 'Ready Cash'}
                    </p>
                    <p className="font-display text-2xl font-bold tabular-nums">
                      {formatPeso(
                        showSafeToSpend ? LAB_SUMMARY.safeToSpend : LAB_SUMMARY.liquidCash,
                        hideBalances
                      )}
                    </p>
                    {showSafeToSpend && (
                      <p className="text-[11px] text-[#76728C]">
                        Ready Cash: {formatPeso(LAB_SUMMARY.liquidCash, hideBalances)} · {LAB_SUMMARY.paydayLabel}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onAction('Opened Check balance')}
                    className="rounded-full bg-[#ECEAFE] dark:bg-[#272047] px-3 py-1.5 text-[11px] font-semibold text-[#5F5296] dark:text-[#D6D6FF]"
                  >
                    Check balance
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#15102A]/[0.06] dark:border-white/[0.07]">
                  {LAB_ACCOUNTS.map((acc) => {
                    const active = filterAccountId === acc.id;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => setFilterAccountId(active ? null : acc.id)}
                        className={`flex items-center justify-between gap-2 rounded-2xl px-3 py-2 text-left border ${
                          active
                            ? 'border-[#5F5296] bg-[#F3F2FF] dark:bg-[#241E42]'
                            : 'border-[#15102A]/[0.06] bg-[#F8F7FC] dark:bg-[#1A172B] hover:border-[#5F5296]/35'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <AccountLogo
                            name={acc.name}
                            institution={acc.institution}
                            accountType={acc.type}
                            size="xs"
                          />
                          <span className="text-[11px] font-semibold truncate">{acc.name.split(' ')[0]}</span>
                        </div>
                        <span className="text-[11px] font-bold tabular-nums shrink-0">
                          {formatPeso(acc.balance, hideBalances, true)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-[24px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold">Bills & Owed</h2>
                  <span className="text-xs font-bold tabular-nums text-[#187954] dark:text-[#6EE7B7]">
                    Owed +{formatPeso(1670, hideBalances)}
                  </span>
                </div>
                <div className="space-y-2">
                  {LAB_BILLS.slice(0, 2).map((b) => {
                    const paid = paidIds.includes(b.id);
                    return (
                      <div key={b.id} className="flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <p className={`font-semibold truncate ${paid ? 'line-through opacity-50' : ''}`}>
                            {b.name}
                          </p>
                          <p className="text-[10px] text-[#76728C]">{b.dueLabel}</p>
                        </div>
                        <CheckBillPill
                          paid={paid}
                          amount={b.amount}
                          hideBalances={hideBalances}
                          onClick={() => togglePaid(b.id, b.name)}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </section>
      </main>

      {/* MINIMAL 4-TAB MOBILE BAR (No redundant + because Quick Entry bar is permanently anchored!) */}
      {isMobile && (
        <MobileBottomThumbNav
          items={MOBILE_TABS}
          activeId={activeNav}
          onSelect={(id) => {
            setActiveNav(id);
            onAction(`Switched to ${id}`);
          }}
          floating={false}
        />
      )}
    </div>
  );
};
