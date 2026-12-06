import React, {useMemo, useState} from 'react';
import {
  ArrowLeftRight,
  ArrowUpRight,
  ChevronDown,
  CreditCard as CreditCardIcon,
  Edit3,
  Eye,
  EyeOff,
  LayoutGrid,
  List,
  Lock,
  PiggyBank,
  Plus,
  Scale,
  Users,
  Wallet,
  Zap,
} from '../components/icons';
import {AccountLogo} from '../components/AccountLogo';
import {AccountModal} from '../components/AccountModal';
import {PocketModal} from '../components/PocketModal';
import {useFinance} from '../context/FinanceContext';
import {
  LIQUIDITY_TIER_META,
  isAccountLowBalance,
  resolveAccountLiquidityTier,
} from '../lib/financeMetrics';
import {formatCurrency, formatPossessiveName, formatShortDate} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import {
  type Account,
  type CreditCard,
  type CurrencyCode,
  type NavTab,
  type Pocket,
} from '../types/finance';

interface AccountsViewProps {
  embedded?: boolean;
  onOpenTransfer?: (preset?: {
    toAccountId?: string;
    amount?: number;
    currency?: CurrencyCode;
  }) => void;
  onNavigate?: (tab: NavTab) => void;
}

export const AccountsView: React.FC<AccountsViewProps> = ({
  embedded = false,
  onOpenTransfer,
  onNavigate,
}) => {
  const {
    user,
    accounts,
    creditCards,
    pockets,
    transactions,
    currency,
    privacyMode,
    togglePrivacyMode,
    togetherSpace,
    spaceMembers,
    convertToBase,
  } = useFinance();

  // Per-member / scope filter: 'combined' | 'mine' | <memberUid>
  const [ownerFilter, setOwnerFilter] = useState<string>('combined');
  const [sharedCollapsed, setSharedCollapsed] = useState(false);
  const [privateCollapsed, setPrivateCollapsed] = useState(false);
  const [cardsCollapsed, setCardsCollapsed] = useState(false);

  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [accountModalMode, setAccountModalMode] = useState<'details' | 'reconcile'>('details');
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);

  const [pocketModalOpen, setPocketModalOpen] = useState(false);
  const [pocketParent, setPocketParent] = useState<Account | null>(null);
  const [editingPocket, setEditingPocket] = useState<Pocket | null>(null);
  const [pocketInitialTab, setPocketInitialTab] = useState<'details' | 'transfer'>('details');

  const [expandedAccountId, setExpandedAccountId] = useState<string | null>(null);
  const [expandedCardId, setExpandedCardId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'compact' | 'cards'>(() => {
    try {
      const saved = window.localStorage.getItem('stakd_accounts_view_v1');
      if (saved === 'compact' || saved === 'cards') return saved;
    } catch {
      // ignore storage errors
    }
    return typeof window !== 'undefined' && window.innerWidth < 640 ? 'compact' : 'cards';
  });

  const handleSetViewMode = (next: 'compact' | 'cards') => {
    if (next === viewMode) return;
    triggerHaptic('selection');
    setViewMode(next);
    try {
      window.localStorage.setItem('stakd_accounts_view_v1', next);
    } catch {
      // ignore storage errors
    }
  };

  const otherMembers = useMemo(
    () => spaceMembers.filter((m) => !m.isMe),
    [spaceMembers]
  );

  const filteredAccounts = useMemo(() => {
    if (ownerFilter === 'combined') return accounts;
    if (ownerFilter === 'mine') {
      return accounts.filter((a) => !user || a.ownerId === user.uid);
    }
    return accounts.filter((a) => a.ownerId === ownerFilter);
  }, [accounts, ownerFilter, user]);

  const visibleCreditCards = useMemo(() => {
    if (ownerFilter !== 'combined' && ownerFilter !== 'mine') return [];
    return creditCards;
  }, [creditCards, ownerFilter]);

  const sharedGroupAccounts = useMemo(
    () => filteredAccounts.filter((a) => a.scope === 'together'),
    [filteredAccounts]
  );
  const personalGroupAccounts = useMemo(
    () => filteredAccounts.filter((a) => a.scope !== 'together'),
    [filteredAccounts]
  );

  const totals = useMemo(() => {
    let spendableBase = 0;
    let pocketsBase = 0;
    let visiblePocketCount = 0;
    for (const acc of filteredAccounts) {
      spendableBase += convertToBase(acc.balance, acc.currency);
      if (acc.scope !== 'together') {
        const accPockets = pockets.filter((p) => p.accountId === acc.id);
        visiblePocketCount += accPockets.length;
        for (const p of accPockets) {
          pocketsBase += convertToBase(p.balance, acc.currency);
        }
      }
    }
    const cardDebtBase = visibleCreditCards.reduce(
      (sum, c) => sum + convertToBase(c.statementBalance, c.currency),
      0
    );
    const cardLimitBase = visibleCreditCards.reduce(
      (sum, c) => sum + convertToBase(c.creditLimit, c.currency),
      0
    );
    const cardUtilization =
      cardLimitBase > 0 ? Math.round((cardDebtBase / cardLimitBase) * 100) : 0;
    return {
      spendableBase,
      pocketsBase,
      visiblePocketCount,
      combinedBase: spendableBase + pocketsBase,
      cardDebtBase,
      cardLimitBase,
      cardUtilization,
    };
  }, [filteredAccounts, pockets, visibleCreditCards, convertToBase]);

  const openNewAccount = () => {
    setEditingAccount(null);
    setAccountModalMode('details');
    setAccountModalOpen(true);
  };

  const openEditAccount = (acc: Account) => {
    setEditingAccount(acc);
    setAccountModalMode('details');
    setAccountModalOpen(true);
  };

  const openReconcileAccount = (acc: Account) => {
    setEditingAccount(acc);
    setAccountModalMode('reconcile');
    setAccountModalOpen(true);
  };

  const openNewPocket = (acc: Account) => {
    setPocketParent(acc);
    setEditingPocket(null);
    setPocketInitialTab('details');
    setPocketModalOpen(true);
  };

  const openEditPocket = (acc: Account, pocket: Pocket, tab: 'details' | 'transfer') => {
    setPocketParent(acc);
    setEditingPocket(pocket);
    setPocketInitialTab(tab);
    setPocketModalOpen(true);
  };

  const renderAccountCard = (acc: Account) => {
    const isOwner = !user || acc.ownerId === user.uid;
    const accPockets =
      acc.scope !== 'together' ? pockets.filter((p) => p.accountId === acc.id) : [];
    const pocketsSum = accPockets.reduce((sum, p) => sum + p.balance, 0);
    const accLedger = transactions
      .filter((t) => t.accountId === acc.id || t.toAccountId === acc.id)
      .slice(0, 6);
    const isExpanded = expandedAccountId === acc.id;

    if (viewMode === 'compact') {
      const totalWithPockets = acc.balance + pocketsSum;
      return (
        <div
          key={`${acc.scope ?? 'mine'}_${acc.id}`}
          className="surface-card rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3 transition hover:bg-[#FAF9FE] dark:hover:bg-[#1B182A]"
        >
          <button
            type="button"
            onClick={() => (isOwner ? openReconcileAccount(acc) : openEditAccount(acc))}
            className="flex flex-1 items-center justify-between gap-3 min-w-0 text-left"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <h3
                  dir="auto"
                  title={acc.name}
                  className="truncate text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]"
                >
                  {acc.name}
                </h3>
                {accPockets.length > 0 && (
                  <span className="shrink-0 rounded-md bg-[#E6E6FA]/80 dark:bg-[#21203B] px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-brand-ink">
                    +{accPockets.length}
                  </span>
                )}
                {isAccountLowBalance(acc) && (
                  <span className="shrink-0 h-1.5 w-1.5 rounded-full bg-[#B87318]" aria-label="Low balance" />
                )}
              </div>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                {formatCurrency(totalWithPockets, acc.currency, {masked: privacyMode})}
              </p>
              <p className="text-[10px] font-medium uppercase tracking-wide text-[#738291] dark:text-[#6E7E8F] truncate">
                {acc.currency}
                {acc.institution ? ` · ${acc.institution}` : ''}
                {acc.scope === 'together' && togetherSpace ? ` · ${togetherSpace.name}` : ''}
              </p>
            </div>
            <AccountLogo
              name={acc.name}
              institution={acc.institution}
              preset={acc.preset}
              accountType={acc.accountType}
              color={acc.color}
              size="md"
            />
          </button>
          {isOwner && (
            <button
              type="button"
              onClick={() => openEditAccount(acc)}
              aria-label={`Edit ${acc.name}`}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#738291] hover:bg-[#F1F0F6] dark:hover:bg-[#231F36] transition"
            >
              <Edit3 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      );
    }

    return (
      <div
        key={`${acc.scope ?? 'mine'}_${acc.id}`}
        className="surface-card rounded-[28px] p-5 flex flex-col justify-between"
      >
        <div>
          <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center gap-3 min-w-[175px] flex-1">
              <AccountLogo
                name={acc.name}
                institution={acc.institution}
                preset={acc.preset}
                accountType={acc.accountType}
                color={acc.color}
                size="lg"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h3
                    dir="auto"
                    title={acc.name}
                    className="truncate text-base font-semibold text-[#111820] dark:text-[#F1F5F9]"
                  >
                    {acc.name}
                  </h3>
                  {togetherSpace && acc.scope !== 'together' && (
                    <span
                      title={`Private — hidden from ${togetherSpace.name}`}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#15102A]/[0.08] dark:border-white/[0.1] bg-[#F4F3FA] dark:bg-[#1E1B2E] px-2 py-0.5 text-[10px] font-semibold text-[#514E66] dark:text-[#B8B3D2]"
                    >
                      <Lock className="h-2.5 w-2.5" />
                      <span>Private</span>
                    </span>
                  )}
                </div>
                <p
                  title={`${acc.institution || acc.accountType} · ${acc.currency}${
                    acc.scope === 'together' && togetherSpace
                      ? ` · ${togetherSpace.name}${!isOwner && acc.ownerName ? ` (${acc.ownerName})` : ''}`
                      : ''
                  }`}
                  className="truncate text-xs text-[#4E5D6C] dark:text-[#9AA8B6]"
                >
                  {acc.institution ||
                    (acc.accountType === 'stored_value' ? 'Stored-Value Card' : acc.accountType)}{' '}
                  · {acc.currency}
                  {resolveAccountLiquidityTier(acc) !== 'liquid' && (
                    <span> · {LIQUIDITY_TIER_META[resolveAccountLiquidityTier(acc)].shortLabel}</span>
                  )}
                  {acc.scope === 'together' && togetherSpace && (
                    <span className="text-brand-ink">
                      {' '}
                      · {togetherSpace.name}
                      {!isOwner && acc.ownerName ? ` (${acc.ownerName})` : ''}
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0 ml-auto">
              {isOwner ? (
                <>
                  <button
                    type="button"
                    onClick={() => openReconcileAccount(acc)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-2.5 text-xs font-medium text-brand-ink hover:bg-[#E6E6FA]/60 dark:hover:bg-[#21203B] transition whitespace-nowrap"
                    aria-label={`Update balance for ${acc.name}`}
                  >
                    <Scale className="h-3.5 w-3.5" />
                    <span className="sm:hidden">Balance</span>
                    <span className="hidden sm:inline">Update balance</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditAccount(acc)}
                    className="flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] transition"
                    aria-label={`Edit ${acc.name}`}
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                </>
              ) : (
                <span
                  className="inline-flex items-center gap-1 text-[11px] text-[#738291] dark:text-[#6E7E8F]"
                  title="Member-owned account is view-only"
                >
                  <Lock className="h-3.5 w-3.5" />
                  View only
                </span>
              )}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-end justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[11px] font-medium text-[#738291] dark:text-[#6E7E8F]">
                  Spendable
                </p>
                {isAccountLowBalance(acc) && (
                  <span
                    title={`Low-balance alert at ${formatCurrency(
                      acc.lowBalanceThreshold ?? 0,
                      acc.currency,
                      {masked: privacyMode}
                    )}`}
                    className="inline-flex items-center gap-1 rounded-full bg-[#FDF4E6] dark:bg-[#312412] px-2 py-0.5 text-[10px] font-semibold text-[#B87318] dark:text-[#F0B95B]"
                  >
                    <Zap className="h-3 w-3" />
                    Low · Reload soon
                  </span>
                )}
              </div>
              <p className="text-2xl font-semibold tracking-[-0.02em] tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                {formatCurrency(acc.balance, acc.currency, {masked: privacyMode})}
              </p>
              {acc.currency !== currency && (
                <p className="text-xs tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                  ≈ {formatCurrency(convertToBase(acc.balance, acc.currency), currency, {masked: privacyMode})}
                </p>
              )}
            </div>

            <div className="flex flex-col items-start sm:items-end gap-1.5">
              {pocketsSum > 0 && (
                <div className="text-left sm:text-right">
                  <p className="text-[11px] font-medium text-[#738291] dark:text-[#6E7E8F]">
                    Total w/ Pockets
                  </p>
                  <p className="text-base font-medium tabular-nums text-brand-ink">
                    {formatCurrency(acc.balance + pocketsSum, acc.currency, {masked: privacyMode})}
                  </p>
                </div>
              )}
              {isOwner &&
                onOpenTransfer &&
                (acc.accountType === 'stored_value' || isAccountLowBalance(acc)) && (
                  <button
                    type="button"
                    aria-label={`Top up ${acc.name}`}
                    onClick={() =>
                      onOpenTransfer({
                        toAccountId: acc.id,
                        currency: acc.currency,
                      })
                    }
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-brand-ink/25 bg-[#E6E6FA]/75 dark:bg-[#21203B] px-3 text-xs font-semibold text-brand-ink hover:bg-[#DCDCF7] dark:hover:bg-[#2B2A4D] transition whitespace-nowrap"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    <span>Top up</span>
                  </button>
                )}
            </div>
          </div>

          {acc.note && (
            <p className="mt-2 break-words text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">{acc.note}</p>
          )}

          {/* Nested Pockets */}
          {acc.scope !== 'together' && (
            <div className="mt-4 border-t border-[#111820]/[0.06] dark:border-white/[0.06] pt-3.5">
              <div className="flex items-center justify-between mb-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                  <PiggyBank className="h-3.5 w-3.5" />
                  Savings Pockets ({accPockets.length})
                </span>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => openNewPocket(acc)}
                    className="inline-flex min-h-[40px] sm:min-h-[32px] items-center rounded-xl px-2 text-xs font-medium text-brand-ink hover:bg-[#E6E6FA] dark:hover:bg-[#21203B] active:scale-[0.97] transition"
                  >
                    + Add Pocket
                  </button>
                )}
              </div>

              {accPockets.length === 0 ? (
                <p className="text-xs text-[#738291] dark:text-[#6E7E8F]">No pockets inside this account yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {accPockets.map((pocket) => {
                    const pct =
                      pocket.targetAmount > 0
                        ? Math.round((pocket.balance / pocket.targetAmount) * 100)
                        : 0;
                    return (
                      <div
                        key={pocket.id}
                        className="surface-recessed rounded-2xl p-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p
                              dir="auto"
                              title={pocket.name}
                              className="truncate text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]"
                            >
                              {pocket.name}
                            </p>
                            <p className="text-xs tabular-nums text-[#4E5D6C] dark:text-[#9AA8B6]">
                              {formatCurrency(pocket.balance, acc.currency, {masked: privacyMode})}
                              {pocket.targetAmount > 0 && (
                                <span>
                                  {' '}
                                  / {formatCurrency(pocket.targetAmount, acc.currency, {masked: privacyMode})} (
                                  {privacyMode ? '••%' : `${pct}%`})
                                </span>
                              )}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditPocket(acc, pocket, 'transfer')}
                              className="inline-flex min-h-[38px] sm:min-h-[32px] items-center gap-1 rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] px-3 sm:px-2.5 text-xs sm:text-[11px] font-medium text-brand-ink hover:bg-[#E6E6FA] dark:hover:bg-[#21203B] transition"
                            >
                              <ArrowLeftRight className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                              Move
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditPocket(acc, pocket, 'details')}
                              className="flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-white dark:hover:bg-[#1C192B] transition"
                              aria-label={`Edit ${pocket.name}`}
                            >
                              <Edit3 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                            </button>
                          </div>
                        </div>

                        {pocket.targetAmount > 0 && (
                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#EAE7F5] dark:bg-[#1C192B]">
                            <div
                              className="h-full w-full origin-left rounded-full bg-brand-track transition-transform duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)]"
                              style={{transform: `scaleX(${Math.min(100, Math.max(0, pct)) / 100})`}}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Recent Activity toggle */}
        <div className="mt-4 border-t border-[#111820]/[0.06] dark:border-white/[0.06] pt-1.5">
          <button
            type="button"
            onClick={() => setExpandedAccountId(isExpanded ? null : acc.id)}
            aria-expanded={isExpanded}
            className="flex w-full min-h-[42px] items-center justify-between rounded-xl px-1 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9] active:bg-[#F1F0F6] dark:active:bg-[#1C192B] transition"
          >
            <span>Recent Activity ({accLedger.length})</span>
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
            />
          </button>

          {isExpanded && (
            <div className="animate-origin-top mt-2.5 space-y-2">
              {accLedger.length === 0 ? (
                <p className="break-words text-xs text-[#738291] dark:text-[#6E7E8F]">
                  No transactions linked to {acc.name} yet.
                </p>
              ) : (
                accLedger.map((tx) => {
                  const isIncomingTransfer = tx.type === 'transfer' && tx.toAccountId === acc.id;
                  const isPositive = tx.type === 'income' || isIncomingTransfer;
                  const displayAmt = isIncomingTransfer && tx.toAmount ? tx.toAmount : tx.amount;
                  const displayCurr =
                    isIncomingTransfer && tx.toCurrency ? tx.toCurrency : tx.currency ?? currency;
                  return (
                    <div
                      key={`${tx.scope ?? 'mine'}_${tx.id}`}
                      className="flex items-center justify-between gap-2 text-xs py-1"
                    >
                      <div className="min-w-0">
                        <p
                          dir="auto"
                          title={tx.merchant}
                          className="truncate font-medium text-[#111820] dark:text-[#F1F5F9]"
                        >
                          {tx.merchant}
                        </p>
                        <p
                          title={`${formatShortDate(tx.date)} · ${tx.categoryName}`}
                          className="truncate text-[11px] text-[#738291] dark:text-[#6E7E8F]"
                        >
                          {formatShortDate(tx.date)} · {tx.categoryName}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 font-medium tabular-nums ${
                          isPositive
                            ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                            : 'text-[#111820] dark:text-[#F1F5F9]'
                        }`}
                      >
                        {isPositive ? '+' : '−'}
                        {formatCurrency(displayAmt, displayCurr, {masked: privacyMode})}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderCreditCardItem = (card: CreditCard) => {
    const util =
      card.creditLimit > 0 ? Math.round((card.statementBalance / card.creditLimit) * 100) : 0;
    const available = Math.max(0, card.creditLimit - card.statementBalance);
    const cardTx = transactions
      .filter((t) => t.accountId === card.id || t.toAccountId === card.id)
      .slice(0, 5);
    const isExpanded = expandedCardId === card.id;

    return (
      <div
        key={card.id}
        className="surface-card surface-interactive rounded-[28px] overflow-hidden flex flex-col justify-between"
      >
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center gap-3 min-w-[175px] flex-1">
              <AccountLogo
                name={card.name}
                institution={card.issuer}
                isCreditCard
                color="plum"
                size="lg"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h3
                    dir="auto"
                    title={card.name}
                    className="truncate text-base font-semibold text-[#111820] dark:text-[#F1F5F9]"
                  >
                    {card.name}
                  </h3>
                  {togetherSpace && (
                    <span
                      title={`Private — hidden from ${togetherSpace.name}`}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#15102A]/[0.08] dark:border-white/[0.1] bg-[#F4F3FA] dark:bg-[#1E1B2E] px-2 py-0.5 text-[10px] font-semibold text-[#514E66] dark:text-[#B8B3D2]"
                    >
                      <Lock className="h-2.5 w-2.5" />
                      <span>Private</span>
                    </span>
                  )}
                </div>
                <p
                  title={`${card.issuer || 'Credit Card'} · ${card.currency} · Due day ${card.dueDay}`}
                  className="truncate text-xs text-[#4E5D6C] dark:text-[#9AA8B6]"
                >
                  {card.issuer || 'Credit Card'} · {card.currency} · Due day {card.dueDay}
                </p>
              </div>
            </div>

            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('credit_cards')}
                aria-label={`Manage ${card.name} in Credit Cards`}
                title="Manage in Credit Cards"
                className="flex h-11 w-11 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] transition"
              >
                <ArrowUpRight className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-[11px] font-medium text-[#738291] dark:text-[#6E7E8F]">
                Statement Owed
              </p>
              <p
                className={`text-2xl font-semibold tracking-[-0.02em] tabular-nums ${
                  card.statementBalance > 0
                    ? 'text-[#C84050] dark:text-[#F87D8A]'
                    : 'text-[#111820] dark:text-[#F1F5F9]'
                }`}
              >
                {formatCurrency(card.statementBalance, card.currency, {masked: privacyMode})}
              </p>
              {card.currency !== currency && (
                <p className="text-xs tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                  ≈ {formatCurrency(convertToBase(card.statementBalance, card.currency), currency, {masked: privacyMode})}
                </p>
              )}
            </div>

            <div className="text-left sm:text-right">
              <p className="text-[11px] font-medium text-[#738291] dark:text-[#6E7E8F]">
                Available Credit
              </p>
              <p className="text-base font-medium tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8]">
                {formatCurrency(available, card.currency, {masked: privacyMode})}
              </p>
            </div>
          </div>

          {/* Credit utilization bar */}
          <div className="mt-3.5 space-y-1.5">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EAE7F5] dark:bg-[#1C192B]">
              <div
                className={`h-full w-full origin-left rounded-full transition-[transform,background-color] duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
                  util > 70
                    ? 'bg-[#C84050] dark:bg-[#F87D8A]'
                    : util > 30
                      ? 'bg-[#C9851E] dark:bg-[#F0B95B]'
                      : 'bg-[#1F7A5A] dark:bg-[#4ADEA8]'
                }`}
                style={{
                  transform: `scaleX(${Math.min(100, Math.max(util, card.statementBalance > 0 ? 3 : 0)) / 100})`,
                }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#738291] dark:text-[#6E7E8F]">
              <span className="tabular-nums">
                {privacyMode ? '••% utilized' : `${util}% utilized`}
              </span>
              <span className="tabular-nums">
                Limit {formatCurrency(card.creditLimit, card.currency, {masked: privacyMode})}
              </span>
            </div>
          </div>

          {card.note && (
            <p className="mt-2.5 break-words text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">{card.note}</p>
          )}
        </div>

        {/* Footer: recent activity + quick Pay shortcut */}
        <div className="border-t border-[#111820]/[0.06] dark:border-white/[0.06] bg-[#F8F7FC]/70 dark:bg-[#0F0D18]/70 px-5 sm:px-6 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setExpandedCardId(isExpanded ? null : card.id)}
              aria-expanded={isExpanded}
              className="flex min-h-[38px] items-center gap-1.5 py-1.5 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9] transition"
            >
              <span>Recent card activity ({cardTx.length})</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-150 ${
                  isExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>

            <div className="flex items-center gap-1.5">
              {onOpenTransfer && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenTransfer({
                      toAccountId: card.id,
                      amount: card.statementBalance > 0 ? card.statementBalance : undefined,
                      currency: card.currency,
                    })
                  }
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-xl px-2.5 text-xs font-medium text-brand-ink hover:bg-[#E6E6FA] dark:hover:bg-[#21203B] transition"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  Pay
                </button>
              )}
            </div>
          </div>

          {isExpanded && (
            <div className="animate-origin-top mt-1 pb-1.5 divide-y divide-[#111820]/[0.05] dark:divide-white/[0.05]">
              {cardTx.length === 0 ? (
                <p className="py-2 text-xs text-[#738291] dark:text-[#6E7E8F]">
                  No transactions linked to this card yet. Select it in Quick Entry or Transfer to log charges or payments.
                </p>
              ) : (
                cardTx.map((tx) => {
                  const isPaymentToCard = tx.type === 'transfer' && tx.toAccountId === card.id;
                  const reducesDebt = isPaymentToCard || tx.type === 'income';
                  const displayAmt =
                    isPaymentToCard && tx.toAmount !== undefined ? tx.toAmount : tx.amount;
                  const displayCurr =
                    isPaymentToCard && tx.toCurrency
                      ? tx.toCurrency
                      : tx.currency ?? card.currency;
                  return (
                    <div
                      key={`${tx.scope ?? 'mine'}_${tx.id}`}
                      className="flex items-center justify-between gap-2 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p
                          dir="auto"
                          title={tx.merchant}
                          className="truncate font-medium text-[#111820] dark:text-[#F1F5F9]"
                        >
                          {tx.merchant}
                        </p>
                        <p
                          title={`${formatShortDate(tx.date)} · ${tx.categoryName}`}
                          className="truncate text-[11px] text-[#738291] dark:text-[#6E7E8F]"
                        >
                          {formatShortDate(tx.date)} · {tx.categoryName}
                        </p>
                      </div>
                      <span
                        className={`font-medium tabular-nums shrink-0 ${
                          reducesDebt
                            ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                            : 'text-[#C84050] dark:text-[#F87D8A]'
                        }`}
                      >
                        {reducesDebt ? '−' : '+'}
                        {formatCurrency(displayAmt, displayCurr, {masked: privacyMode})}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4 sm:space-y-6 pb-6 sm:pb-8">
      <div className="space-y-3">
        {!embedded && (
          <div className="hidden lg:block">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-[#111820] dark:text-[#F1F5F9]">
              Accounts
            </h1>
            <p className="mt-1 text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
              Banks, e-wallets, credit cards, shared accounts, and savings pockets
            </p>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 w-full">
          {togetherSpace && (
            <div className="surface-card inline-flex rounded-2xl p-1 overflow-x-auto no-scrollbar scroll-fade-right sm:scroll-fade-none max-w-full">
              <button
                type="button"
                onClick={() => {
                  if (ownerFilter !== 'combined') triggerHaptic('selection');
                  setOwnerFilter('combined');
                }}
                className={`relative min-h-[38px] sm:min-h-[34px] rounded-xl px-3.5 sm:px-3 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
                  ownerFilter === 'combined'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                }`}
              >
                <span className="relative z-10">Combined</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (ownerFilter !== 'mine') triggerHaptic('selection');
                  setOwnerFilter('mine');
                }}
                className={`relative min-h-[38px] sm:min-h-[34px] rounded-xl px-3.5 sm:px-3 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
                  ownerFilter === 'mine'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                }`}
              >
                <span className="relative z-10">Mine</span>
              </button>
              {otherMembers.map((m) => (
                <button
                  key={m.uid}
                  type="button"
                  title={m.name}
                  onClick={() => {
                    if (ownerFilter !== m.uid) triggerHaptic('selection');
                    setOwnerFilter(m.uid);
                  }}
                  className={`relative min-h-[38px] sm:min-h-[34px] rounded-xl px-3.5 sm:px-3 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
                    ownerFilter === m.uid
                      ? 'bg-primary text-primary-foreground'
                      : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                  }`}
                >
                  <span
                    dir="auto"
                    className="relative z-10 inline-block max-w-[120px] truncate align-bottom"
                  >
                    {formatPossessiveName(m.name)}
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2 w-full sm:w-auto">
            {/* List vs Cards view toggle */}
            <div
              role="group"
              aria-label="Accounts view style"
              className="surface-card inline-flex shrink-0 rounded-2xl p-1"
            >
              <button
                type="button"
                onClick={() => handleSetViewMode('compact')}
                aria-pressed={viewMode === 'compact'}
                className={`inline-flex h-8 items-center gap-1 rounded-xl px-2.5 text-xs font-semibold transition ${
                  viewMode === 'compact'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                <span>List</span>
              </button>
              <button
                type="button"
                onClick={() => handleSetViewMode('cards')}
                aria-pressed={viewMode === 'cards'}
                className={`inline-flex h-8 items-center gap-1 rounded-xl px-2.5 text-xs font-semibold transition ${
                  viewMode === 'cards'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>Cards</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:flex items-center gap-2 flex-1 sm:flex-initial">
              {onOpenTransfer && (
                <button
                  type="button"
                  onClick={() => onOpenTransfer()}
                  className="surface-card inline-flex min-h-[42px] sm:min-h-[44px] items-center justify-center gap-1.5 rounded-2xl px-3 sm:px-4 text-xs sm:text-sm font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F8F7FC] dark:hover:bg-[#1C192B] active:scale-[0.98] transition whitespace-nowrap"
                >
                  <ArrowLeftRight className="h-4 w-4 text-brand-ink" />
                  Transfer
                </button>
              )}
              <button
                type="button"
                onClick={openNewAccount}
                className={`${onOpenTransfer ? '' : 'col-span-2'} btn-primary inline-flex min-h-[42px] sm:min-h-[44px] items-center justify-center gap-1.5 rounded-2xl px-3 sm:px-4 text-xs sm:text-sm font-medium active:scale-[0.98] transition whitespace-nowrap`}
              >
                <Plus className="h-4 w-4" />
                Add Account
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Summary strip */}
      <div
        className={`grid grid-cols-2 ${
          visibleCreditCards.length > 0 ? 'sm:grid-cols-2 xl:grid-cols-4' : 'sm:grid-cols-3'
        } gap-2.5 sm:gap-4`}
      >
        <div className="col-span-2 sm:col-span-1 surface-hero rounded-2xl sm:rounded-[28px] p-3.5 sm:p-5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F]">Total Liquid ({currency})</p>
            <div className="flex items-center gap-1.5">
              <p className="text-[11px] tabular-nums text-[#738291] dark:text-[#6E7E8F] sm:hidden">
                {filteredAccounts.length} {filteredAccounts.length === 1 ? 'acct' : 'accts'}
              </p>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  void togglePrivacyMode();
                }}
                aria-label={privacyMode ? 'Show balances' : 'Hide balances'}
                className="flex h-7 w-7 items-center justify-center rounded-full text-[#6B6E82] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition"
              >
                {privacyMode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <p
            title={formatCurrency(totals.combinedBase, currency, {masked: privacyMode})}
            className="mt-1 text-[clamp(1.25rem,5.4vw,1.65rem)] sm:text-2xl xl:text-[26px] font-semibold tracking-[-0.03em] tabular-nums text-[#111820] dark:text-[#F1F5F9]"
          >
            <span className="sm:hidden">
              {formatCurrency(totals.combinedBase, currency, {
                compact: Math.abs(totals.combinedBase) >= 100_000,
                masked: privacyMode,
              })}
            </span>
            <span className="hidden sm:inline">
              {formatCurrency(totals.combinedBase, currency, {masked: privacyMode})}
            </span>
          </p>
          <p className="hidden sm:block mt-1 text-xs tabular-nums text-[#738291] dark:text-[#6E7E8F]">
            {filteredAccounts.length} {filteredAccounts.length === 1 ? 'account' : 'accounts'}
          </p>
        </div>

        <div className="surface-card rounded-[24px] p-4 sm:p-5 min-w-0">
          <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F] truncate">Spendable</p>
          <p
            title={formatCurrency(totals.spendableBase, currency, {masked: privacyMode})}
            className="mt-1 text-[clamp(1rem,4.5vw,1.25rem)] sm:text-xl xl:text-2xl font-semibold tracking-[-0.02em] tabular-nums text-[#111820] dark:text-[#F1F5F9]"
          >
            <span className="sm:hidden">
              {formatCurrency(totals.spendableBase, currency, {
                compact: Math.abs(totals.spendableBase) >= 100_000,
                masked: privacyMode,
              })}
            </span>
            <span className="hidden sm:inline">
              {formatCurrency(totals.spendableBase, currency, {masked: privacyMode})}
            </span>
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-[#738291] dark:text-[#6E7E8F] truncate">Everyday bills &amp; transfers</p>
        </div>

        <div className="surface-card rounded-[24px] p-4 sm:p-5 min-w-0">
          <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F] truncate">Savings Pockets</p>
          <p
            title={formatCurrency(totals.pocketsBase, currency, {masked: privacyMode})}
            className="mt-1 text-[clamp(1rem,4.5vw,1.25rem)] sm:text-xl xl:text-2xl font-semibold tracking-[-0.02em] tabular-nums text-brand-ink"
          >
            <span className="sm:hidden">
              {formatCurrency(totals.pocketsBase, currency, {
                compact: Math.abs(totals.pocketsBase) >= 100_000,
                masked: privacyMode,
              })}
            </span>
            <span className="hidden sm:inline">
              {formatCurrency(totals.pocketsBase, currency, {masked: privacyMode})}
            </span>
          </p>
          <p className="mt-1 text-[11px] sm:text-xs tabular-nums text-[#738291] dark:text-[#6E7E8F] truncate">
            {totals.visiblePocketCount} {totals.visiblePocketCount === 1 ? 'pocket' : 'pockets'}
          </p>
        </div>

        {visibleCreditCards.length > 0 && (
          <div className="col-span-2 sm:col-span-1 surface-card rounded-[24px] p-4 sm:p-5 min-w-0">
            <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F] truncate">Credit Card Debt</p>
            <p
              title={formatCurrency(totals.cardDebtBase, currency, {masked: privacyMode})}
              className={`mt-1 text-[clamp(1rem,4.5vw,1.25rem)] sm:text-xl xl:text-2xl font-semibold tracking-[-0.02em] tabular-nums ${
                totals.cardDebtBase > 0
                  ? 'text-[#C84050] dark:text-[#F87D8A]'
                  : 'text-[#111820] dark:text-[#F1F5F9]'
              }`}
            >
              <span className="sm:hidden">
                {formatCurrency(totals.cardDebtBase, currency, {
                  compact: Math.abs(totals.cardDebtBase) >= 100_000,
                  masked: privacyMode,
                })}
              </span>
              <span className="hidden sm:inline">
                {formatCurrency(totals.cardDebtBase, currency, {masked: privacyMode})}
              </span>
            </p>
            <p className="mt-1 text-[11px] sm:text-xs tabular-nums text-[#738291] dark:text-[#6E7E8F] truncate">
              {visibleCreditCards.length} {visibleCreditCards.length === 1 ? 'card' : 'cards'} ·{' '}
              {privacyMode ? '••% used' : `${totals.cardUtilization}% used`}
            </p>
          </div>
        )}
      </div>

      {/* Collapsible Account & Credit Card Groups */}
      {filteredAccounts.length === 0 && visibleCreditCards.length === 0 ? (
        <div className="surface-card rounded-[28px] p-10 text-center">
          <div className="icon-squircle mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink">
            <Wallet className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
            No accounts in this view
          </h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
            Add GoTyme, SeaBank, GCash, Maya, BPI, or Cash to track balances and savings pockets.
          </p>
          <button
            type="button"
            onClick={openNewAccount}
            className="btn-primary mt-5 inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl px-5 text-sm font-medium transition"
          >
            <Plus className="h-4 w-4" />
            Add First Account
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Shared Space Accounts Group */}
          {togetherSpace && sharedGroupAccounts.length > 0 && (
            <section className="space-y-3">
              <button
                type="button"
                onClick={() => setSharedCollapsed((v) => !v)}
                aria-expanded={!sharedCollapsed}
                className="flex w-full items-center justify-between px-1 text-left"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#738291] dark:text-[#6E7E8F] transition-transform duration-200 ${
                      sharedCollapsed ? '-rotate-90' : ''
                    }`}
                  />
                  <span
                    title={`Shared · ${togetherSpace.name}`}
                    className="truncate text-xs font-semibold uppercase tracking-wider text-brand-ink"
                  >
                    Shared · {togetherSpace.name}
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                    ({sharedGroupAccounts.length})
                  </span>
                </div>
              </button>

              {!sharedCollapsed && (
                <div
                  className={`animate-origin-top-left grid grid-cols-1 lg:grid-cols-2 ${
                    viewMode === 'compact' ? 'gap-2 sm:gap-2.5' : 'gap-3.5 sm:gap-4'
                  }`}
                >
                  {sharedGroupAccounts.map(renderAccountCard)}
                </div>
              )}
            </section>
          )}

          {/* Personal / Private Accounts Group */}
          {personalGroupAccounts.length > 0 && (
            <section className="space-y-3">
              <button
                type="button"
                onClick={() => setPrivateCollapsed((v) => !v)}
                aria-expanded={!privateCollapsed}
                className="flex w-full items-center justify-between px-1 text-left"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#738291] dark:text-[#6E7E8F] transition-transform duration-200 ${
                      privateCollapsed ? '-rotate-90' : ''
                    }`}
                  />
                  <span className="shrink-0 text-xs font-semibold uppercase tracking-wider text-[#4E5D6C] dark:text-[#9AA8B6]">
                    My Accounts
                  </span>
                  {togetherSpace && (
                    <span
                      title={`· ${personalGroupAccounts.length} hidden from ${togetherSpace.name}`}
                      className="truncate text-xs tabular-nums text-[#738291] dark:text-[#6E7E8F]"
                    >
                      · {personalGroupAccounts.length} hidden from {togetherSpace.name}
                    </span>
                  )}
                </div>
              </button>

              {!privateCollapsed && (
                <div
                  className={`animate-origin-top-left grid grid-cols-1 lg:grid-cols-2 ${
                    viewMode === 'compact' ? 'gap-2 sm:gap-2.5' : 'gap-3.5 sm:gap-4'
                  }`}
                >
                  {personalGroupAccounts.map(renderAccountCard)}
                </div>
              )}
            </section>
          )}

          {/* Credit Cards Liability Group */}
          {visibleCreditCards.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2 px-1">
                <button
                  type="button"
                  onClick={() => setCardsCollapsed((v) => !v)}
                  aria-expanded={!cardsCollapsed}
                  className="flex min-w-0 items-center gap-2 text-left"
                >
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#738291] dark:text-[#6E7E8F] transition-transform duration-200 ${
                      cardsCollapsed ? '-rotate-90' : ''
                    }`}
                  />
                  <CreditCardIcon className="h-3.5 w-3.5 shrink-0 text-[#738291] dark:text-[#6E7E8F]" />
                  <span className="truncate text-xs font-semibold uppercase tracking-wider text-[#4E5D6C] dark:text-[#9AA8B6]">
                    Credit Cards
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                    ({visibleCreditCards.length})
                  </span>
                </button>

                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('credit_cards')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-brand-ink hover:underline"
                  >
                    Manage cards
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {!cardsCollapsed && (
                <div className="animate-origin-top-left grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {visibleCreditCards.map(renderCreditCardItem)}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {!togetherSpace && (
        <div className="rounded-[24px] bg-[#E6E6FA] dark:bg-[#1D1633] border border-[#DDD5FE] dark:border-[#322659] p-4 flex items-center gap-3">
          <span className="icon-squircle flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/85 dark:bg-[#261D45] text-brand-ink">
            <Users className="h-4.5 w-4.5" />
          </span>
          <p className="text-xs text-[#3B2A85] dark:text-[#D5C9FF]">
            Want to share accounts or track group expenses with a partner, family, or trip crew? Create a shared space anytime in{' '}
            <span className="font-semibold">Settings → Spaces</span>.
          </p>
        </div>
      )}

      <AccountModal
        open={accountModalOpen}
        editing={editingAccount}
        initialMode={accountModalMode}
        defaultScope="mine"
        onClose={() => setAccountModalOpen(false)}
      />

      <PocketModal
        open={pocketModalOpen}
        parentAccount={pocketParent}
        editing={editingPocket}
        initialTab={pocketInitialTab}
        onClose={() => setPocketModalOpen(false)}
      />
    </div>
  );
};
