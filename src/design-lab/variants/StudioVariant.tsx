import React, {useId, useState} from 'react';
import {
  ArrowLeftRight,
  ArrowUpRight,
  Banknote,
  BarChart3,
  Calendar,
  Check,
  FileText,
  Gift,
  Home,
  Play,
  Plus,
  Repeat,
  Settings,
  Sparkles,
  Wallet,
  X,
} from '../../components/icons';
import {AccountLogo} from '../../components/AccountLogo';
import {CategoryIcon, StakdMark} from '../../components/CategoryIcon';
import {
  formatPeso,
  LAB_ACCOUNTS,
  LAB_BILLS,
  LAB_NET_WORTH_SERIES,
  LAB_RECEIVABLES,
  LAB_ROUTINES,
  LAB_SUMMARY,
  LAB_TRANSACTIONS,
  type LabTransaction,
  type LabVariantProps,
} from '../labData';

const SEGMENTS = [
  {id: 'home', label: 'Studio', icon: Home},
  {id: 'money', label: 'Money', icon: Wallet},
  {id: 'activity', label: 'Activity', icon: ArrowLeftRight},
  {id: 'bills', label: 'Bills & Routines', icon: Repeat},
  {id: 'insights', label: 'Insights', icon: BarChart3},
] as const;

const MiniCurve: React.FC = () => {
  const grad = useId();
  const vals = LAB_NET_WORTH_SERIES.map((d) => d.value);
  const min = Math.min(...vals) * 0.96;
  const max = Math.max(...vals) * 1.01;
  const pts = vals.map((v, i) => [
    (i / (vals.length - 1)) * 180,
    48 - ((v - min) / (max - min)) * 38 - 5,
  ]);
  const d = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  return (
    <svg viewBox="0 0 180 48" className="w-full h-12 overflow-visible">
      <defs>
        <linearGradient id={grad} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5F5296" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#5F5296" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} L180,48 L0,48 Z`} fill={`url(#${grad})`} />
      <path d={d} fill="none" stroke="#5F5296" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

/**
 * CONCEPT 5: STAKD STUDIO
 * Segmented Top Workspace Bar + Live Click-to-Filter Bank Wallet Ribbon +
 * Visual Cashflow Flow Strip + 3-Column Smart Cards + Click-to-Inspect Slide-In Detail Panel.
 */
export const StudioVariant: React.FC<LabVariantProps> = ({
  showSafeToSpend,
  hideBalances,
  isMobile,
  onAction,
}) => {
  const [segment, setSegment] = useState<string>('home');
  const [selectedBankId, setSelectedBankId] = useState<string>('all');
  const [range, setRange] = useState<'3M' | '6M' | '1Y'>('6M');
  const [inspectedTx, setInspectedTx] = useState<LabTransaction | null>(null);
  const [paidIds, setPaidIds] = useState<string[]>([]);

  const selectedAccount = LAB_ACCOUNTS.find((a) => a.id === selectedBankId);
  const heroBalance = selectedAccount ? selectedAccount.balance : LAB_SUMMARY.liquidCash;
  const visibleTx =
    selectedBankId === 'all'
      ? LAB_TRANSACTIONS
      : LAB_TRANSACTIONS.filter((t) => t.accountId === selectedBankId);

  const spendRatio = Math.round((LAB_SUMMARY.expensesMonth / LAB_SUMMARY.incomeMonth) * 100);

  return (
    <div className="min-h-full bg-[#F4F4F9] dark:bg-[#0B0A13] text-[#141224] dark:text-[#F4F3FB] flex flex-col">
      {/* SEGMENTED WORKSPACE HEADER */}
      <header className="sticky top-0 z-20 border-b border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white/95 dark:bg-[#131120]/95 backdrop-blur-md">
        <div
          className={`mx-auto flex items-center justify-between gap-3 ${
            isMobile ? 'px-4 h-14' : 'max-w-[1220px] px-6 h-15'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <StakdMark className="h-8 w-8" />
            <span className="font-display text-sm font-bold">stakd</span>
          </div>

          {!isMobile && (
            <div className="inline-flex items-center rounded-2xl bg-[#F2F1F8] dark:bg-[#1C192E] p-1 border border-[#15102A]/[0.06] dark:border-white/[0.07]">
              {SEGMENTS.map((s) => {
                const Icon = s.icon;
                const active = segment === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setSegment(s.id);
                      onAction(`Switched workspace to ${s.label}`);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-white dark:bg-[#2A2447] text-[#5F5296] dark:text-[#D6D6FF] shadow-xs'
                        : 'text-[#6E6A85] dark:text-[#9D98BA] hover:text-[#141224] dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" weight={active ? 'fill' : 'regular'} />
                    <span>{s.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center gap-2">
            {!isMobile && (
              <button
                type="button"
                onClick={() => onAction('Opened Settings')}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#15102A]/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#1C192E] text-[#6E6A85]"
              >
                <Settings className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onAction('Opened Quick Entry')}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#D6D6FF] hover:bg-[#C9C9FC] px-3.5 text-xs font-semibold text-[#34364A]"
            >
              <Plus className="h-3.5 w-3.5" weight="bold" />
              <span>New Entry</span>
            </button>
          </div>
        </div>
      </header>

      {/* WORKSPACE CANVAS */}
      <main
        className={`mx-auto w-full flex-1 ${
          isMobile ? 'px-4 pt-4 pb-24 space-y-4' : 'max-w-[1220px] px-6 py-6 space-y-5'
        }`}
      >
        {/* TOP ROW: INTERACTIVE FILTERABLE BALANCE CARD + SOLID NET WORTH SPARKCARD */}
        <section className={`grid gap-4 ${isMobile ? 'grid-cols-1' : 'grid-cols-12'}`}>
          {/* Live Filterable Account Balance */}
          <div className={`${isMobile ? '' : 'col-span-8'} rounded-[24px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-5 space-y-4`}>
            {/* Interactive Account Pill Strip */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedBankId('all')}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  selectedBankId === 'all'
                    ? 'bg-[#D6D6FF] text-[#34364A] ring-1 ring-[#5F5296]/25'
                    : 'bg-[#F3F2F9] dark:bg-[#1D1A30] text-[#514E66] dark:text-[#B8B3D2]'
                }`}
              >
                All Wallets
              </button>
              {LAB_ACCOUNTS.map((acc) => {
                const active = selectedBankId === acc.id;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => setSelectedBankId(acc.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full pl-1.5 pr-3 py-1 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#ECEAFE] dark:bg-[#2B234D] text-[#5F5296] dark:text-[#D6D6FF] ring-1 ring-[#5F5296]/35'
                        : 'bg-[#F7F7FB] dark:bg-[#1A172B] text-[#514E66] dark:text-[#B8B3D2] hover:bg-[#EFEBFD]'
                    }`}
                  >
                    <AccountLogo name={acc.name} institution={acc.institution} accountType={acc.type} size="xs" />
                    <span>{acc.name.split(' ')[0]}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#76728C]">
                  {selectedAccount ? `${selectedAccount.name} · ${selectedAccount.changeLabel}` : 'Combined Ready Cash · 4 active accounts'}
                </p>
                <h1 className="mt-1 font-display text-3xl sm:text-[36px] font-bold tabular-nums tracking-tight">
                  {formatPeso(heroBalance, hideBalances)}
                </h1>
              </div>

              {showSafeToSpend && (
                <div className="rounded-2xl bg-[#F4F3FE] dark:bg-[#1F1B36] px-3.5 py-2 border border-[#5F5296]/[0.14]">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#5F5296] dark:text-[#C4BFFF] flex items-center gap-1">
                    <Sparkles className="h-3 w-3" />
                    Safe to Spend
                  </p>
                  <p className="font-display text-base font-bold tabular-nums">
                    {formatPeso(LAB_SUMMARY.safeToSpend, hideBalances)}
                  </p>
                </div>
              )}
            </div>

            {/* Cashflow Gauge Ribbon */}
            <div className="pt-2 border-t border-[#15102A]/[0.06] dark:border-white/[0.07] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-3">
                  <span>
                    In <strong className="tabular-nums text-[#187954] dark:text-[#6EE7B7]">+{formatPeso(LAB_SUMMARY.incomeMonth, hideBalances, true)}</strong>
                  </span>
                  <span>
                    Out <strong className="tabular-nums text-[#C84050] dark:text-[#F87D8A]">-{formatPeso(LAB_SUMMARY.expensesMonth, hideBalances, true)}</strong>
                  </span>
                  <span>
                    Kept <strong className="tabular-nums text-[#5F5296] dark:text-[#D6D6FF]">{LAB_SUMMARY.savingsRate}%</strong>
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#187954] dark:text-[#6EE7B7]">
                  <Gift className="h-3 w-3" />
                  +{formatPeso(LAB_SUMMARY.cashbackMonth, hideBalances)} cashback
                </span>
              </div>
              <div className="flex h-2 w-full rounded-full overflow-hidden bg-[#EFEFF6] dark:bg-[#221F35]">
                <div className="h-full bg-[#D6D6FF]" style={{width: `${spendRatio}%`}} />
                <div className="h-full bg-[#5F5296] dark:bg-[#9D94F8]" style={{width: `${100 - spendRatio}%`}} />
              </div>
            </div>
          </div>

          {/* Solid Net Worth Sparkcard with Range Switcher */}
          <div className={`${isMobile ? '' : 'col-span-4'} rounded-[24px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-5 flex flex-col justify-between`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#514E66] dark:text-[#C4C0DB]">Net Worth</span>
              <div className="inline-flex rounded-lg bg-[#F2F1F8] dark:bg-[#1C192E] p-0.5 text-[10px] font-semibold">
                {(['3M', '6M', '1Y'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRange(r)}
                    className={`rounded-md px-2 py-0.5 ${
                      range === r
                        ? 'bg-white dark:bg-[#2B2447] text-[#5F5296] dark:text-[#D6D6FF]'
                        : 'text-[#76728C]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-2">
              <p className="font-display text-2xl font-bold tabular-nums">
                {formatPeso(LAB_SUMMARY.netWorth, hideBalances)}
              </p>
              <p className="text-xs font-semibold text-[#187954] dark:text-[#6EE7B7] inline-flex items-center gap-0.5">
                <ArrowUpRight className="h-3.5 w-3.5" />
                +{formatPeso(LAB_SUMMARY.netWorthDelta, hideBalances, true)} ({LAB_SUMMARY.netWorthPct})
              </p>
            </div>

            <div className="mt-3">
              <MiniCurve />
            </div>
          </div>
        </section>

        {/* BOTTOM 3-COLUMN SMART WORKSPACE (Activity + Bills/Owed + Routines/Inspector) */}
        <section className={`grid gap-4 ${isMobile ? 'grid-cols-1' : 'grid-cols-12'}`}>
          {/* Column 1: Clickable Entries (Click any row to open Inspector!) */}
          <div className={`${isMobile ? '' : 'col-span-5'} rounded-[24px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-5 space-y-3`}>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold">
                Entries <span className="text-xs font-normal text-[#76728C]">(tap any row)</span>
              </h2>
              <span className="text-[11px] text-[#76728C]">{visibleTx.length} shown</span>
            </div>
            <div className="space-y-1">
              {visibleTx.map((tx) => {
                const selected = inspectedTx?.id === tx.id;
                return (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => setInspectedTx(selected ? null : tx)}
                    className={`w-full flex items-center justify-between gap-2.5 rounded-2xl px-3 py-2.5 text-left transition-colors ${
                      selected
                        ? 'bg-[#ECEAFE] dark:bg-[#272047] ring-1 ring-[#5F5296]/35'
                        : 'hover:bg-[#F7F7FB] dark:hover:bg-[#1B182C]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#F3F2FA] dark:bg-[#1F1C33] text-[#5F5296] dark:text-[#D6D6FF]">
                        <CategoryIcon icon={tx.categoryIcon} className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-xs font-semibold truncate">{tx.merchant}</p>
                          {tx.note && <FileText className="h-3 w-3 text-[#76728C]" />}
                        </div>
                        <p className="text-[10px] text-[#76728C] truncate">{tx.accountName} · {tx.timeLabel}</p>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-bold tabular-nums shrink-0 ${
                        tx.type === 'income' ? 'text-[#187954] dark:text-[#6EE7B7]' : ''
                      }`}
                    >
                      {tx.type === 'income' ? '+' : '-'}
                      {formatPeso(tx.amount, hideBalances)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Column 2: Upcoming Bills + Owed to You */}
          <div className={`${isMobile ? '' : 'col-span-4'} rounded-[24px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-5 space-y-4`}>
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-bold flex items-center gap-1.5">
                  <Calendar className="h-4 w-4 text-[#5F5296] dark:text-[#C4BFFF]" />
                  <span>Upcoming Bills</span>
                </h2>
                <span className="text-[11px] font-semibold text-[#76728C]">
                  {formatPeso(LAB_SUMMARY.billsBeforePayday, hideBalances)}
                </span>
              </div>
              {LAB_BILLS.map((bill) => {
                const paid = paidIds.includes(bill.id);
                return (
                  <div key={bill.id} className="flex items-center justify-between gap-2 text-xs py-1">
                    <div className="min-w-0">
                      <p className={`font-semibold truncate ${paid ? 'line-through opacity-50' : ''}`}>{bill.name}</p>
                      <p className="text-[10px] text-[#76728C]">{bill.dueLabel}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPaidIds((p) => (p.includes(bill.id) ? p.filter((x) => x !== bill.id) : [...p, bill.id]));
                        onAction(paid ? `Unmarked ${bill.name}` : `Paid ${bill.name}`);
                      }}
                      className="rounded-lg bg-[#F3F2FA] dark:bg-[#221E38] px-2.5 py-1 text-[11px] font-semibold text-[#5F5296] dark:text-[#D6D6FF]"
                    >
                      {paid ? <Check className="h-3 w-3" /> : formatPeso(bill.amount, hideBalances)}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="pt-3 border-t border-[#15102A]/[0.06] dark:border-white/[0.06] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold flex items-center gap-1 text-[#187954] dark:text-[#6EE7B7]">
                  <Banknote className="h-3.5 w-3.5" />
                  Owed to You
                </span>
                <strong className="tabular-nums text-[#187954] dark:text-[#6EE7B7]">{formatPeso(1670, hideBalances)}</strong>
              </div>
              {LAB_RECEIVABLES.map((r) => (
                <div key={r.id} className="flex items-center justify-between text-[11px]">
                  <span className="truncate text-[#514E66] dark:text-[#B8B3D2]">{r.person} · {r.reason}</span>
                  <strong className="tabular-nums shrink-0">{formatPeso(r.amount, hideBalances)}</strong>
                </div>
              ))}
            </div>
          </div>

          {/* Column 3: Dynamic Slide-In Inspector OR Quick Routines */}
          <div className={`${isMobile ? '' : 'col-span-3'} rounded-[24px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-5 space-y-3`}>
            {inspectedTx ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#5F5296] dark:text-[#C4BFFF]">
                    Entry Details
                  </span>
                  <button
                    type="button"
                    onClick={() => setInspectedTx(null)}
                    className="rounded-lg p-1 text-[#76728C] hover:bg-[#F3F2FA]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div>
                  <p className="font-display text-base font-bold">{inspectedTx.merchant}</p>
                  <p className="font-display text-2xl font-bold tabular-nums mt-0.5">
                    {inspectedTx.type === 'income' ? '+' : '-'}
                    {formatPeso(inspectedTx.amount, hideBalances)}
                  </p>
                </div>
                <div className="space-y-1.5 text-xs text-[#514E66] dark:text-[#B8B3D2]">
                  <p>Wallet: <strong className="text-[#141224] dark:text-white">{inspectedTx.accountName}</strong></p>
                  <p>Category: <strong className="text-[#141224] dark:text-white">{inspectedTx.category}</strong></p>
                  <p>Time: <strong className="text-[#141224] dark:text-white">{inspectedTx.dayGroup} · {inspectedTx.timeLabel}</strong></p>
                  {inspectedTx.note && (
                    <div className="rounded-xl bg-[#F6F5FC] dark:bg-[#1C1830] p-2.5 text-[11px]">
                      {inspectedTx.note}
                    </div>
                  )}
                  {inspectedTx.tags && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {inspectedTx.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-md bg-[#ECEAFE] dark:bg-[#272047] px-2 py-0.5 text-[10px] font-semibold text-[#5F5296] dark:text-[#D6D6FF]"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onAction(`Logged ${inspectedTx.merchant} again`)}
                  className="w-full rounded-xl bg-[#D6D6FF] hover:bg-[#C9C9FC] py-2 text-xs font-semibold text-[#34364A]"
                >
                  Log Again
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold">Routines</h2>
                  <span className="text-[10px] font-semibold text-[#76728C]">1-Tap</span>
                </div>
                <div className="space-y-2">
                  {LAB_ROUTINES.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onAction(`Logged "${r.name}" (${formatPeso(r.total)})`)}
                      className="w-full flex items-center justify-between gap-2 rounded-2xl bg-[#F6F5FC] dark:bg-[#1B182E] px-3 py-2.5 hover:bg-[#ECEAFE] dark:hover:bg-[#272047] text-left"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{r.name}</p>
                        <p className="text-[10px] text-[#76728C]">{formatPeso(r.total, hideBalances)}</p>
                      </div>
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#D6D6FF] text-[#34364A]">
                        <Play className="h-2.5 w-2.5" weight="fill" />
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </section>
      </main>

      {isMobile && (
        <nav className="sticky bottom-0 z-20 flex items-center justify-around border-t border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white/95 dark:bg-[#131120]/95 px-2 py-2 backdrop-blur-md">
          {SEGMENTS.slice(0, 4).map((s) => {
            const Icon = s.icon;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSegment(s.id)}
                className={`flex flex-col items-center gap-0.5 px-3 py-1 text-[10px] font-semibold ${
                  segment === s.id ? 'text-[#5F5296] dark:text-[#D6D6FF]' : 'text-[#76728C]'
                }`}
              >
                <Icon className="h-4.5 w-4.5" />
                <span>{s.id === 'bills' ? 'Bills' : s.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onAction('Opened Quick Entry')}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-[#D6D6FF] text-[#34364A]"
          >
            <Plus className="h-5 w-5" weight="bold" />
          </button>
        </nav>
      )}
    </div>
  );
};
