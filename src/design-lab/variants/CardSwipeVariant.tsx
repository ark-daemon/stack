import React, {useState} from 'react';
import {
  ArrowLeftRight,
  Banknote,
  BarChart3,
  Calendar,
  ChevronDown,
  Home,
  LayoutGrid,
  List,
  Play,
  Plus,
  Repeat,
  Settings,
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
import {
  ActivityRowCompact,
  CheckBillPill,
  InAppAlertButton,
  InAppPrivacyButton,
  MobileBottomThumbNav,
} from './round2Shared';

const TOP_TABS = [
  {id: 'home', label: 'Home', icon: Home},
  {id: 'wallets', label: 'Wallets', icon: Wallet},
  {id: 'activity', label: 'Activity', icon: ArrowLeftRight},
  {id: 'bills', label: 'Bills & Routines', icon: Repeat},
  {id: 'insights', label: 'Insights', icon: BarChart3},
] as const;

const MOBILE_TABS = [
  {id: 'home', label: 'Home', icon: Home},
  {id: 'wallets', label: 'Wallets', icon: Wallet},
  {id: 'activity', label: 'Activity', icon: ArrowLeftRight},
  {id: 'bills', label: 'Bills', icon: Repeat},
] as const;

/**
 * CONCEPT 7: CARD SWIPE
 * - Mobile: Snap-scrolling Wallet Shelf with right-edge card peek + `List view` toggle,
 *   slim 1-Tap Routines + Next Bill pill, and live-filtered Activity + bottom nav with `+`.
 * - Desktop: Opens into full 5-card Wallet Shelf (`All Cash` hero + 4 tactile bank cards)
 *   live-filtering the 65/35 workspace below.
 */
export const CardSwipeVariant: React.FC<LabVariantProps> = ({
  showSafeToSpend,
  hideBalances,
  isMobile,
  onAction,
  onToggleHideBalances,
}) => {
  const [activeNav, setActiveNav] = useState<string>('home');
  const [selectedCardId, setSelectedCardId] = useState<string>('all');
  const [mobileListView, setMobileListView] = useState<boolean>(false);
  const [paidIds, setPaidIds] = useState<string[]>([]);

  const selectedAccount = LAB_ACCOUNTS.find((a) => a.id === selectedCardId);
  const filteredTx =
    selectedCardId === 'all'
      ? LAB_TRANSACTIONS
      : LAB_TRANSACTIONS.filter((t) => t.accountId === selectedCardId);

  const togglePaid = (id: string, name: string) => {
    setPaidIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      onAction(prev.includes(id) ? `Unmarked ${name}` : `Marked ${name} paid`);
      return next;
    });
  };

  return (
    <div className="min-h-full bg-[#F7F7FA] dark:bg-[#0D0C15] text-[#141224] dark:text-[#F4F3FB] flex flex-col">
      {/* HEADER */}
      <header className="sticky top-0 z-20 border-b border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white/92 dark:bg-[#131120]/92 backdrop-blur-md">
        <div
          className={`mx-auto flex items-center justify-between gap-2 ${
            isMobile ? 'px-3.5 h-13' : 'max-w-[1220px] px-6 h-16'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <StakdMark className={isMobile ? 'h-7 w-7 shrink-0' : 'h-8 w-8 shrink-0'} />
            <span className="font-display text-sm sm:text-base font-bold tracking-tight">stakd</span>
          </div>

          {!isMobile && (
            <nav className="flex items-center gap-1 rounded-full bg-[#F2F1F8] dark:bg-[#1C192E] p-1">
              {TOP_TABS.map((t) => {
                const active = activeNav === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setActiveNav(t.id);
                      onAction(`Switched to ${t.label}`);
                    }}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-white dark:bg-[#2B2447] text-[#5F5296] dark:text-[#D6D6FF] shadow-xs'
                        : 'text-[#6E6A85] dark:text-[#A39EC0] hover:text-[#141224] dark:hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </nav>
          )}

          <div className="flex items-center gap-1.5 shrink-0">
            <InAppPrivacyButton hideBalances={hideBalances} onToggle={onToggleHideBalances} />
            <InAppAlertButton onClick={() => onAction('Opened Notifications')} />
            {!isMobile && (
              <>
                <button
                  type="button"
                  onClick={() => onAction('Opened Settings')}
                  aria-label="Settings"
                  className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-full border border-[#15102A]/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#1B182C] text-[#514E66] dark:text-[#C4C0DB]"
                >
                  <Settings className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onAction('Opened Log Entry')}
                  className="ml-1 inline-flex h-9 items-center gap-1.5 rounded-full bg-[#D6D6FF] hover:bg-[#C9C9FC] px-4 text-xs font-semibold text-[#34364A]"
                >
                  <Plus className="h-3.5 w-3.5" weight="bold" />
                  <span>Log Entry</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main
        className={`mx-auto w-full flex-1 ${
          isMobile ? 'pt-3 pb-4 space-y-3' : 'max-w-[1220px] px-6 py-6 space-y-6'
        }`}
      >
        {/* TOP WALLET SHELF (Snap Carousel on Mobile with Peek / 5-Card Grid on Desktop) */}
        <section className={isMobile ? 'space-y-2' : 'space-y-3'}>
          <div className={`flex items-center justify-between ${isMobile ? 'px-3.5' : ''}`}>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-sm sm:text-base font-bold">Wallet Shelf</h1>
              {selectedCardId !== 'all' && (
                <button
                  type="button"
                  onClick={() => setSelectedCardId('all')}
                  className="rounded-full bg-[#ECEAFE] dark:bg-[#272047] px-2 py-0.5 text-[11px] font-semibold text-[#5F5296] dark:text-[#D6D6FF]"
                >
                  Show All
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              {isMobile && (
                <button
                  type="button"
                  onClick={() => setMobileListView((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#15102A]/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#191629] px-2.5 py-1 text-[11px] font-semibold text-[#514E66] dark:text-[#C4C0DB]"
                >
                  {mobileListView ? (
                    <>
                      <LayoutGrid className="h-3 w-3" />
                      <span>Cards</span>
                    </>
                  ) : (
                    <>
                      <List className="h-3 w-3" />
                      <span>List view</span>
                      <ChevronDown className="h-3 w-3" />
                    </>
                  )}
                </button>
              )}
              {!isMobile && (
                <button
                  type="button"
                  onClick={() => onAction('Opened Check balance')}
                  className="text-xs font-semibold text-[#5F5296] dark:text-[#C4BFFF] hover:underline"
                >
                  Check balance
                </button>
              )}
            </div>
          </div>

          {isMobile && mobileListView ? (
            <div className="px-3.5 space-y-1.5">
              <button
                type="button"
                onClick={() => setSelectedCardId('all')}
                className={`w-full flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-left border ${
                  selectedCardId === 'all'
                    ? 'border-[#5F5296] bg-[#F2F1FF] dark:bg-[#241E42]'
                    : 'border-[#15102A]/[0.07] bg-white dark:bg-[#14121F]'
                }`}
              >
                <div>
                  <p className="text-xs font-bold">All Ready Cash</p>
                  {showSafeToSpend && (
                    <p className="text-[10px] text-[#5F5296] dark:text-[#C4BFFF]">
                      Safe to Spend: {formatPeso(LAB_SUMMARY.safeToSpend, hideBalances)}
                    </p>
                  )}
                </div>
                <span className="font-display text-sm font-bold tabular-nums">
                  {formatPeso(LAB_SUMMARY.liquidCash, hideBalances)}
                </span>
              </button>
              {LAB_ACCOUNTS.map((acc) => {
                const active = selectedCardId === acc.id;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => setSelectedCardId(active ? 'all' : acc.id)}
                    className={`w-full flex items-center justify-between rounded-2xl px-3 py-2 text-left border ${
                      active
                        ? 'border-[#5F5296] bg-[#F7F6FF] dark:bg-[#241E42]'
                        : 'border-[#15102A]/[0.07] bg-white dark:bg-[#14121F]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <AccountLogo
                        name={acc.name}
                        institution={acc.institution}
                        accountType={acc.type}
                        size="xs"
                      />
                      <span className="text-xs font-semibold truncate">{acc.name}</span>
                    </div>
                    <span className="text-xs font-bold tabular-nums">
                      {formatPeso(acc.balance, hideBalances)}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div
              className={
                isMobile
                  ? 'flex gap-2.5 overflow-x-auto snap-x snap-mandatory pl-3.5 pr-8 pb-1 no-scrollbar'
                  : 'grid grid-cols-5 gap-3'
              }
            >
              {/* Card 1: Soft Lilac All Ready Cash Hero */}
              <button
                type="button"
                onClick={() => setSelectedCardId('all')}
                className={`${
                  isMobile ? 'snap-start shrink-0 w-[238px]' : ''
                } text-left rounded-[22px] p-4 border transition-all bg-gradient-to-br from-[#F3F2FF] via-[#EAE9FF] to-[#D6D6FF] dark:from-[#262045] dark:to-[#18142B] flex flex-col justify-between min-h-[126px] ${
                  selectedCardId === 'all'
                    ? 'border-[#5F5296] ring-2 ring-[#5F5296]/30'
                    : 'border-[#5F5296]/20 hover:border-[#5F5296]/45'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#5F5296] dark:text-[#D6D6FF]">
                    All Ready Cash
                  </span>
                  <Sparkles className="h-3.5 w-3.5 text-[#5F5296] dark:text-[#D6D6FF]" />
                </div>
                <div className="mt-2">
                  <p className="font-display text-2xl font-bold tabular-nums text-[#1E1F30] dark:text-white">
                    {formatPeso(LAB_SUMMARY.liquidCash, hideBalances)}
                  </p>
                  {showSafeToSpend && (
                    <p className="mt-1 text-[11px] font-semibold text-[#5F5296] dark:text-[#C4BFFF] truncate">
                      Safe: {formatPeso(LAB_SUMMARY.safeToSpend, hideBalances)}
                    </p>
                  )}
                </div>
              </button>

              {/* Cards 2-5: Tactile Wallet Cards */}
              {LAB_ACCOUNTS.map((acc) => {
                const active = selectedCardId === acc.id;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => setSelectedCardId(active ? 'all' : acc.id)}
                    className={`${
                      isMobile ? 'snap-start shrink-0 w-[178px]' : ''
                    } text-left rounded-[22px] p-4 border bg-white dark:bg-[#14121F] flex flex-col justify-between min-h-[126px] transition-all ${
                      active
                        ? 'border-[#5F5296] ring-2 ring-[#D6D6FF] bg-[#FBFBFF] dark:bg-[#1D1933]'
                        : 'border-[#15102A]/[0.07] dark:border-white/[0.08] hover:border-[#5F5296]/35'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <AccountLogo
                        name={acc.name}
                        institution={acc.institution}
                        accountType={acc.type}
                        size="sm"
                      />
                      <span className="rounded-full bg-[#F4F3FA] dark:bg-[#221E38] px-2 py-0.5 text-[10px] font-semibold text-[#6E6A85] dark:text-[#B8B3D2]">
                        {acc.type === 'bank' ? 'Bank' : 'Wallet'}
                      </span>
                    </div>
                    <div className="mt-2.5">
                      <p className="text-[11px] font-medium text-[#6E6A85] dark:text-[#9A95B5] truncate">
                        {acc.name}
                      </p>
                      <p className="font-display text-lg font-bold tabular-nums">
                        {formatPeso(acc.balance, hideBalances)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* MOBILE ABOVE-THE-FOLD: Slim 1-Tap Routines + Next Bill Pill */}
        {isMobile && (
          <section className="px-3.5 space-y-2">
            <div className="flex gap-2 overflow-x-auto pb-0.5 no-scrollbar">
              {LAB_ROUTINES.slice(0, 2).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onAction(`Logged "${r.name}" (${formatPeso(r.total)})`)}
                  className="shrink-0 inline-flex items-center gap-2 rounded-full border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] pl-2 pr-3 py-1.5 text-xs font-semibold"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#D6D6FF] text-[#34364A]">
                    <Play className="h-2.5 w-2.5" weight="fill" />
                  </span>
                  <span>{r.name}</span>
                  <span className="text-[#76728C] tabular-nums">{formatPeso(r.total, hideBalances)}</span>
                </button>
              ))}
            </div>

            {LAB_BILLS.slice(0, 1).map((bill) => {
              const paid = paidIds.includes(bill.id);
              return (
                <div
                  key={bill.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-[#5F5296]/[0.14] bg-[#F4F3FE] dark:bg-[#1D1933] px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Calendar className="h-3.5 w-3.5 shrink-0 text-[#5F5296] dark:text-[#D6D6FF]" />
                    <span className={`font-semibold truncate ${paid ? 'line-through opacity-50' : ''}`}>
                      Next Bill: {bill.name}
                    </span>
                    <span className="text-[10px] text-[#76728C] shrink-0">· {bill.dueLabel}</span>
                  </div>
                  <CheckBillPill
                    paid={paid}
                    amount={bill.amount}
                    hideBalances={hideBalances}
                    onClick={() => togglePaid(bill.id, bill.name)}
                  />
                </div>
              );
            })}
          </section>
        )}

        {/* MAIN 65 / 35 WORKSPACE: LIVE-FILTERED ACTIVITY + ROUTINES & BILLS */}
        <section
          className={`grid gap-4 ${
            isMobile ? 'px-3.5 grid-cols-1' : 'grid-cols-12 items-start'
          }`}
        >
          {/* Left (65%): Recent Activity */}
          <div
            className={`${
              isMobile ? 'p-4 rounded-[22px]' : 'col-span-8 p-5 rounded-[26px]'
            } border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F]`}
          >
            <div className="flex items-center justify-between mb-2">
              <h2 className="font-display text-sm font-bold">
                {selectedAccount ? `${selectedAccount.name} Activity` : 'Recent Activity'}
              </h2>
              <span className="text-[11px] font-medium text-[#76728C]">
                {filteredTx.length} {filteredTx.length === 1 ? 'entry' : 'entries'}
              </span>
            </div>
            <div className="space-y-0.5">
              {(isMobile ? filteredTx.slice(0, 4) : filteredTx).map((tx) => (
                <ActivityRowCompact
                  key={tx.id}
                  tx={tx}
                  hideBalances={hideBalances}
                  onClick={() => onAction(`Opened ${tx.merchant}`)}
                />
              ))}
            </div>
          </div>

          {/* Right (35% Desktop only — Mobile already showed Routines & Next Bill above Activity) */}
          {!isMobile && (
            <div className="col-span-4 space-y-4">
              <div className="rounded-[24px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold">1-Tap Routines</h2>
                  <button
                    type="button"
                    onClick={() => onAction('Opened Bills & Routines')}
                    className="text-xs font-semibold text-[#5F5296] dark:text-[#C4BFFF]"
                  >
                    Manage
                  </button>
                </div>
                {LAB_ROUTINES.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onAction(`Logged "${r.name}"`)}
                    className="w-full flex items-center justify-between gap-2 rounded-2xl bg-[#F8F7FC] dark:bg-[#1A172B] px-3 py-2.5 hover:bg-[#EFEBFD]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <CategoryIcon icon={r.icon} className="h-4 w-4 text-[#5F5296] dark:text-[#D6D6FF]" />
                      <div className="text-left min-w-0">
                        <p className="text-xs font-semibold truncate">{r.name}</p>
                        <p className="text-[10px] text-[#76728C]">{formatPeso(r.total, hideBalances)}</p>
                      </div>
                    </div>
                    <span className="flex h-6.5 w-6.5 items-center justify-center rounded-full bg-[#D6D6FF] text-[#34364A]">
                      <Play className="h-3 w-3" weight="fill" />
                    </span>
                  </button>
                ))}
              </div>

              <div className="rounded-[24px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-5 space-y-3">
                <h2 className="font-display text-sm font-bold">Bills & Owed to You</h2>
                <div className="space-y-2">
                  {LAB_BILLS.slice(0, 2).map((bill) => {
                    const paid = paidIds.includes(bill.id);
                    return (
                      <div key={bill.id} className="flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <p className={`font-semibold truncate ${paid ? 'line-through opacity-50' : ''}`}>
                            {bill.name}
                          </p>
                          <p className="text-[10px] text-[#76728C]">{bill.dueLabel}</p>
                        </div>
                        <CheckBillPill
                          paid={paid}
                          amount={bill.amount}
                          hideBalances={hideBalances}
                          onClick={() => togglePaid(bill.id, bill.name)}
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="pt-2.5 border-t border-[#15102A]/[0.06] dark:border-white/[0.07] flex items-center justify-between text-xs text-[#187954] dark:text-[#6EE7B7] font-semibold">
                  <span className="inline-flex items-center gap-1.5">
                    <Banknote className="h-3.5 w-3.5" />
                    Owed to You (2)
                  </span>
                  <span className="tabular-nums font-bold">{formatPeso(1670, hideBalances)}</span>
                </div>
              </div>
            </div>
          )}
        </section>
      </main>

      {isMobile && (
        <MobileBottomThumbNav
          items={MOBILE_TABS}
          activeId={activeNav}
          onSelect={(id) => {
            setActiveNav(id);
            onAction(`Switched to ${id}`);
          }}
          onPlus={() => onAction('Opened New Entry')}
          floating={false}
        />
      )}
    </div>
  );
};
