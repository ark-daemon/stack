import React, {useCallback, useMemo, useRef, useState} from 'react';
import {
  Archive,
  ArrowLeft,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Edit3,
  HelpCircle,
  Plus,
  QrCode,
  Scale,
  Trash2,
} from '../components/icons';
import {AccountLogo} from '../components/AccountLogo';
import {AccountModal} from '../components/AccountModal';
import {MoneyText} from '../components/MoneyText';
import {SheetModal} from '../components/SheetModal';
import {TransactionDetailSheet} from '../components/TransactionDetailSheet';
import {TransactionRow} from '../components/TransactionRow';
import {WalletQrModal} from '../components/WalletQrModal';
import {WalletStatisticsSheet} from '../components/WalletStatisticsSheet';
import {useFinance} from '../context/FinanceContext';
import {isSupabaseConfigured} from '../lib/supabase';
import {toast} from 'sonner';
import {
  formatCurrency,
  formatDayHeading,
  getCurrentTimeHHMM,
  getTodayISO,
  shiftIsoDate,
} from '../lib/format';
import {hapticSuccess, hapticTap, triggerHaptic} from '../lib/haptics';
import {getWalletTransactions} from '../lib/walletStats';
import type {Account, AccountType, Transaction} from '../types/finance';

interface WalletDetailViewProps {
  accountId: string;
  onSelectAccountId: (nextId: string) => void;
  onBack: () => void;
  onAddTransactionForAccount: (accountId: string) => void;
  onEditTransaction: (tx: Transaction) => void;
  onViewReceipt?: (tx: Transaction) => void;
}

const ACCOUNT_TYPE_BADGE: Record<AccountType, string> = {
  bank: 'Debit',
  ewallet: 'E-Wallet',
  cash: 'Cash',
  stored_value: 'Stored Value',
  crypto: 'Crypto',
  stocks: 'Brokerage',
};

export const WalletDetailView: React.FC<WalletDetailViewProps> = ({
  accountId,
  onSelectAccountId,
  onBack,
  onAddTransactionForAccount,
  onEditTransaction,
  onViewReceipt,
}) => {
  const {
    user,
    isPublicDemo,
    accounts,
    pockets,
    transactions,
    categories,
    recurringItems,
    currency,
    fxRates,
    privacyMode,
    togetherSpace,
    spaceMembers,
    archiveAccount,
    deleteAccount,
    saveTransaction,
    deleteTransaction,
    restoreTransaction,
  } = useFinance();

  const [statsOpen, setStatsOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [accountModalMode, setAccountModalMode] = useState<'details' | 'reconcile'>('details');
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [spendableHelpOpen, setSpendableHelpOpen] = useState(false);
  const [viewingTx, setViewingTx] = useState<Transaction | null>(null);

  // Horizontal swipe gesture tracking on the hero card carousel
  const swipeStartRef = useRef<{x: number; y: number} | null>(null);

  const activeWallets = useMemo(
    () => accounts.filter((a) => !a.archived),
    [accounts]
  );

  const account = useMemo(
    () => accounts.find((a) => a.id === accountId) ?? activeWallets[0] ?? null,
    [accounts, accountId, activeWallets]
  );

  const currentIdx = useMemo(
    () => (account ? activeWallets.findIndex((a) => a.id === account.id) : -1),
    [activeWallets, account]
  );

  const canSwitchWallets = activeWallets.length > 1 && currentIdx >= 0;

  const goPrevWallet = () => {
    if (!canSwitchWallets) return;
    hapticTap();
    setSpendableHelpOpen(false);
    const nextIdx = (currentIdx - 1 + activeWallets.length) % activeWallets.length;
    onSelectAccountId(activeWallets[nextIdx].id);
  };

  const goNextWallet = () => {
    if (!canSwitchWallets) return;
    hapticTap();
    setSpendableHelpOpen(false);
    const nextIdx = (currentIdx + 1) % activeWallets.length;
    onSelectAccountId(activeWallets[nextIdx].id);
  };

  const accPockets = useMemo(
    () =>
      account && account.scope !== 'together'
        ? pockets.filter((p) => p.accountId === account.id)
        : [],
    [account, pockets]
  );

  const pocketsSum = useMemo(
    () => accPockets.reduce((sum, p) => sum + p.balance, 0),
    [accPockets]
  );

  const walletTransactions = useMemo(
    () => (account ? getWalletTransactions(account.id, transactions) : []),
    [account, transactions]
  );

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );

  const handleWalletRowSwipeDelete = useCallback(
    (rowTx: Transaction) => {
      if (user && rowTx.ownerId !== user.uid) return;
      const deleted = {...rowTx};
      void deleteTransaction(rowTx).then(() => {
        triggerHaptic('warning');
        toast(`Deleted "${deleted.merchant}"`, {
          duration: 7000,
          action: {
            label: 'Undo',
            onClick: () => {
              void restoreTransaction(deleted).then(() => {
                hapticSuccess();
                toast.success('Transaction restored');
              });
            },
          },
        });
      });
    },
    [user, deleteTransaction, restoreTransaction]
  );

  const handleWalletRowAction = useCallback(
    (_e: React.MouseEvent<HTMLButtonElement>, rowTx: Transaction) => {
      onEditTransaction(rowTx);
    },
    [onEditTransaction]
  );

  const handleWalletRowDuplicate = useCallback(
    (rowTx: Transaction) => {
      triggerHaptic('selection');
      void saveTransaction({
        type: rowTx.type,
        amount: rowTx.amount,
        currency: rowTx.currency ?? currency,
        categoryId: rowTx.categoryId,
        categoryName: rowTx.categoryName,
        merchant: rowTx.merchant,
        note: rowTx.note,
        date: getTodayISO(),
        time: getCurrentTimeHHMM(),
        accountId: rowTx.accountId,
        accountName: rowTx.accountName,
        toAccountId: rowTx.toAccountId,
        toAccountName: rowTx.toAccountName,
        toAmount: rowTx.toAmount,
        toCurrency: rowTx.toCurrency,
        transferFee: rowTx.transferFee,
        fee: rowTx.fee,
        cashback: rowTx.cashback,
        cashbackAccountId: rowTx.cashbackAccountId,
        cashbackAccountName: rowTx.cashbackAccountName,
        tags: rowTx.tags,
        scope: rowTx.scope ?? 'mine',
      }).then((created) => {
        hapticSuccess();
        toast.success(`Duplicated "${rowTx.merchant}" for today`, {
          duration: 5000,
          ...(created
            ? {
                action: {
                  label: 'Undo',
                  onClick: () => {
                    void deleteTransaction(created).then(() => {
                      toast('Removed duplicate');
                    });
                  },
                },
              }
            : {}),
        });
      });
    },
    [saveTransaction, deleteTransaction, currency]
  );

  const groupedTransactions = useMemo(() => {
    const today = getTodayISO();
    const yesterday = shiftIsoDate(today, -1);
    const map = new Map<string, {date: string; label: string; items: Transaction[]; net: number}>();

    for (const tx of walletTransactions) {
      const existing = map.get(tx.date);
      const delta =
        tx.type === 'income'
          ? tx.amount
          : tx.type === 'expense'
            ? -tx.amount
            : tx.toAccountId === account?.id
              ? (tx.toAmount ?? tx.amount)
              : -tx.amount;

      if (existing) {
        existing.items.push(tx);
        existing.net += delta;
      } else {
        const label =
          tx.date === today
            ? 'Today'
            : tx.date === yesterday
              ? 'Yesterday'
              : formatDayHeading(tx.date);
        map.set(tx.date, {date: tx.date, label, items: [tx], net: delta});
      }
    }
    return Array.from(map.values());
  }, [walletTransactions, account?.id]);

  if (!account) {
    return (
      <div className="space-y-4 py-6 text-center">
        <p className="text-sm text-[#6E6C7A] dark:text-[#9A9AA3]">Wallet not found.</p>
        <button
          type="button"
          onClick={onBack}
          className="btn-primary min-h-[40px] rounded-full px-4 text-xs font-semibold"
        >
          Back to Wallets
        </button>
      </div>
    );
  }

  const isOwner = !user || account.ownerId === user.uid;
  const netBalance = account.balance + pocketsSum;
  const spendableBalance = account.balance;
  const hasTransactions = walletTransactions.length > 0;

  const handleToggleArchive = async () => {
    if (!isOwner) return;
    const target = account;
    const nextArchived = !target.archived;
    await archiveAccount(target, nextArchived);
    hapticSuccess();
    if (nextArchived) {
      toast(`Archived ${target.name}`, {
        duration: 6000,
        action: {
          label: 'Undo',
          onClick: () => {
            void archiveAccount({...target, archived: true}, false).then(() => {
              hapticSuccess();
              toast.success(`Restored ${target.name}`);
            });
          },
        },
      });
      onBack();
    } else {
      toast.success(`Restored ${target.name}`);
    }
  };

  const handleConfirmDelete = async () => {
    if (!isOwner || deleting) return;
    setDeleting(true);
    try {
      await deleteAccount(account);
      hapticSuccess();
      setDeleteConfirmOpen(false);
      toast(`Deleted ${account.name}`);
      onBack();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div data-wallet-detail-view={account.id} className="space-y-4 pb-8 max-w-3xl mx-auto">
      {/* Top Action Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          data-wallet-detail-back
          onClick={() => {
            triggerHaptic('selection');
            onBack();
          }}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl -ml-1.5 px-2.5 text-sm font-semibold text-[#111820] dark:text-[#F2F2F3] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors"
        >
          <ArrowLeft className="h-4 w-4 text-brand-ink" />
          <span>Wallets</span>
        </button>

        {isOwner && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              data-wallet-detail-delete
              onClick={() => {
                hapticTap();
                setDeleteConfirmOpen(true);
              }}
              aria-label={`Delete ${account.name}`}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-[#6E6C7A] dark:text-[#9A9AA3] hover:bg-[#FCEEEF] dark:hover:bg-[#32171D] hover:text-[#C84050] dark:hover:text-[#F87D8A] transition-colors"
            >
              <Trash2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              data-wallet-detail-archive
              onClick={() => void handleToggleArchive()}
              aria-label={account.archived ? `Unarchive ${account.name}` : `Archive ${account.name}`}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-[#6E6C7A] dark:text-[#9A9AA3] hover:bg-black/[0.04] dark:hover:bg-white/[0.08] hover:text-[#111820] dark:hover:text-[#F2F2F3] transition-colors"
            >
              <Archive className="h-4 w-4" />
            </button>
            <button
              type="button"
              data-wallet-detail-edit
              onClick={() => {
                hapticTap();
                setAccountModalMode('details');
                setEditOpen(true);
              }}
              aria-label={`Edit ${account.name}`}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-[#6E6C7A] dark:text-[#9A9AA3] hover:bg-black/[0.04] dark:hover:bg-white/[0.08] hover:text-brand-ink transition-colors"
            >
              <Edit3 className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* Hero Wallet Card Carousel */}
      <section
        data-wallet-hero-carousel
        onTouchStart={(e) => {
          if (!canSwitchWallets || e.touches.length !== 1) return;
          swipeStartRef.current = {x: e.touches[0].clientX, y: e.touches[0].clientY};
        }}
        onTouchEnd={(e) => {
          if (!swipeStartRef.current || !canSwitchWallets) return;
          const touch = e.changedTouches[0];
          const dx = touch.clientX - swipeStartRef.current.x;
          const dy = touch.clientY - swipeStartRef.current.y;
          swipeStartRef.current = null;
          if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.35) {
            if (dx < 0) goNextWallet();
            else goPrevWallet();
          }
        }}
        className="surface-hero-overview rounded-[26px] p-5 sm:p-6 relative overflow-hidden touch-pan-y select-none [-webkit-touch-callout:none]"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <AccountLogo
              name={account.name}
              institution={account.institution}
              preset={account.preset}
              accountType={account.accountType}
              color={account.color}
              size="lg"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h1
                  data-wallet-detail-name
                  className="font-display text-lg sm:text-xl font-semibold tracking-[-0.02em] text-[#111820] dark:text-[#F2F2F3] truncate"
                >
                  {account.name}
                </h1>
                {account.excludeFromTotal && (
                  <span className="shrink-0 rounded-full bg-black/[0.06] dark:bg-white/[0.09] px-2 py-0.5 text-[10px] font-semibold text-[#5B586B] dark:text-[#B3B3B8]">
                    Excluded
                  </span>
                )}
              </div>
              <p className="text-xs text-[#686578] dark:text-[#9A9AA3] truncate">
                {ACCOUNT_TYPE_BADGE[account.accountType] ?? 'Wallet'} · {account.currency}
                {account.scope === 'together' && togetherSpace ? ` · ${togetherSpace.name}` : ''}
              </p>
            </div>
          </div>

          {canSwitchWallets && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                data-wallet-carousel-prev
                onClick={goPrevWallet}
                aria-label="Previous wallet"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#2B2166]/[0.10] dark:border-white/[0.10] bg-white/80 dark:bg-white/[0.06] text-[#2B2166] dark:text-[#F2F2F3] hover:bg-white dark:hover:bg-white/[0.12] transition-colors"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                data-wallet-carousel-next
                onClick={goNextWallet}
                aria-label="Next wallet"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#2B2166]/[0.10] dark:border-white/[0.10] bg-white/80 dark:bg-white/[0.06] text-[#2B2166] dark:text-[#F2F2F3] hover:bg-white dark:hover:bg-white/[0.12] transition-colors"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        <div className="mt-5 flex items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#686578] dark:text-[#8E8F94]">
              Balance
            </p>
            <p
              data-wallet-detail-balance
              className="mt-0.5 text-2xl sm:text-3xl font-semibold tabular-nums tracking-[-0.025em] text-[#111820] dark:text-[#F2F2F3]"
            >
              <MoneyText value={formatCurrency(netBalance, account.currency, {masked: privacyMode})} />
            </p>
          </div>
          {canSwitchWallets && (
            <span className="text-[11px] font-medium tabular-nums text-[#686578] dark:text-[#8E8F94]">
              {currentIdx + 1} / {activeWallets.length}
            </span>
          )}
        </div>
      </section>

      {/* Balance Breakdown & Action Pills Card */}
      <section className="surface-card rounded-2xl p-4 space-y-3.5">
        <div className="grid grid-cols-2 divide-x divide-[#15102A]/[0.07] dark:divide-white/[0.08]">
          <div className="pr-3">
            <p className="text-[11px] font-medium text-[#6E6C7A] dark:text-[#8E8F94]">
              Net Balance
            </p>
            <p className="mt-0.5 text-base font-semibold tabular-nums text-[#111820] dark:text-[#F2F2F3]">
              <MoneyText value={formatCurrency(netBalance, account.currency, {masked: privacyMode})} />
            </p>
          </div>
          <div className="pl-3.5 relative">
            <div className="flex items-center gap-1">
              <p className="text-[11px] font-medium text-[#6E6C7A] dark:text-[#8E8F94]">
                Available
              </p>
              <button
                type="button"
                onClick={() => setSpendableHelpOpen((v) => !v)}
                aria-label="Explain available balance"
                aria-expanded={spendableHelpOpen}
                className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[#738291] dark:text-[#8E8F94] hover:text-brand-ink transition-colors"
              >
                <HelpCircle className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-0.5 text-base font-semibold tabular-nums text-[#111820] dark:text-[#F2F2F3]">
              <MoneyText
                value={formatCurrency(spendableBalance, account.currency, {masked: privacyMode})}
              />
            </p>
          </div>
        </div>

        {spendableHelpOpen && (
          <p className="rounded-xl bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3 py-2 text-[11px] text-[#5B586B] dark:text-[#B3B3B8] leading-relaxed">
            {pocketsSum > 0
              ? `${formatCurrency(pocketsSum, account.currency, {masked: privacyMode})} is set aside inside ${accPockets.length} Savings ${accPockets.length === 1 ? 'Pocket' : 'Pockets'}. Available shows what's free to use right now.`
              : 'All funds in this wallet are currently available with no Savings Pockets reserved.'}
          </p>
        )}

        {/* Action Pills: Summary + QR code + optional Update Balance */}
        <div className="space-y-2">
          <div className={`grid gap-2 ${hasTransactions ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {hasTransactions && (
              <button
                type="button"
                data-wallet-stats-btn
                onClick={() => {
                  hapticTap();
                  setStatsOpen(true);
                }}
                className="h-10 inline-flex items-center justify-center gap-2 rounded-xl border border-[#E2E0EC] dark:border-white/[0.09] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3 text-xs font-medium text-[#111820] dark:text-[#F2F2F3] hover:border-brand-ink/40 transition-colors"
              >
                <BarChart3 className="h-4 w-4 text-brand-ink" />
                <span>Summary</span>
              </button>
            )}
            <button
              type="button"
              data-wallet-qr-btn
              onClick={() => {
                hapticTap();
                setQrOpen(true);
              }}
              className="h-10 inline-flex items-center justify-center gap-2 rounded-xl border border-[#E2E0EC] dark:border-white/[0.09] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3 text-xs font-medium text-[#111820] dark:text-[#F2F2F3] hover:border-brand-ink/40 transition-colors"
            >
              <QrCode className="h-4 w-4 text-brand-ink" />
              <span>{account.qrPath ? 'QR code' : 'Add QR code'}</span>
            </button>
          </div>
          {isOwner && (
            <button
              type="button"
              data-wallet-check-balance-btn
              onClick={() => {
                hapticTap();
                setAccountModalMode('reconcile');
                setEditOpen(true);
              }}
              className="w-full h-9 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E0EC] dark:border-white/[0.09] bg-transparent px-3 text-xs font-medium text-[#5B586B] dark:text-[#C5C5CE] hover:border-brand-ink/40 hover:text-brand-ink transition-colors"
            >
              <Scale className="h-3.5 w-3.5 text-brand-ink" />
              <span>Update Balance</span>
            </button>
          )}
        </div>
      </section>

      {/* Wallet-Scoped Transactions Feed directly on canvas */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <h2 className="font-display text-sm font-semibold text-[#111820] dark:text-[#F2F2F3]">
            Activity ({walletTransactions.length})
          </h2>
          <button
            type="button"
            data-wallet-detail-add-tx
            onClick={() => {
              hapticTap();
              onAddTransactionForAccount(account.id);
            }}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-full bg-accent dark:bg-[#9B87F5]/20 px-3 text-xs font-semibold text-brand-ink dark:text-[#D6CBFF] hover:opacity-90 transition-opacity"
          >
            <Plus className="h-3.5 w-3.5" weight="bold" />
            <span>Log entry</span>
          </button>
        </div>

        {groupedTransactions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#DCD8EA] dark:border-white/[0.08] px-4 py-8 text-center space-y-2">
            <p className="text-xs font-medium text-[#6E6C7A] dark:text-[#9A9AA3]">
              Nothing logged here yet.
            </p>
            <button
              type="button"
              onClick={() => onAddTransactionForAccount(account.id)}
              className="btn-primary inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" weight="bold" />
              <span>Add first entry</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3.5">
            {groupedTransactions.map((group) => (
              <div key={group.date} className="space-y-1.5">
                <div className="flex items-center justify-between px-1 py-0.5 text-[11px] font-semibold uppercase tracking-[0.05em] text-[#738291] dark:text-[#8E8F94]">
                  <span>{group.label}</span>
                  <span className="tabular-nums">
                    {group.net >= 0 ? '+' : '−'}
                    <MoneyText
                      value={formatCurrency(Math.abs(group.net), account.currency, {
                        masked: privacyMode,
                      })}
                    />
                  </span>
                </div>
                <div className="space-y-1.5">
                  {group.items.map((tx) => {
                    const cat = categoryMap.get(tx.categoryId);
                    const isOwnedTx = !user || tx.ownerId === user.uid;
                    return (
                      <TransactionRow
                        key={tx.id}
                        tx={tx}
                        category={cat}
                        account={tx.accountId ? accountMap.get(tx.accountId) : undefined}
                        toAccount={tx.toAccountId ? accountMap.get(tx.toAccountId) : undefined}
                        displayAccountName={tx.accountName}
                        displayToAccountName={tx.toAccountName}
                        displayCategoryName={tx.categoryName}
                        currency={currency}
                        fxRates={fxRates}
                        privacyMode={privacyMode}
                        variant="card"
                        hideDate
                        togetherSpaceName={togetherSpace?.name}
                        showMemberAvatar={spaceMembers.length > 1}
                        actorName={tx.loggedByName || 'You'}
                        swipeDisabled={!isOwnedTx}
                        onSwipeEdit={onEditTransaction}
                        onSwipeDelete={handleWalletRowSwipeDelete}
                        onSelect={setViewingTx}
                        onActionClick={handleWalletRowAction}
                        actionAriaLabel={`Edit ${tx.merchant}`}
                        onViewReceipt={onViewReceipt}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Read-Only Transaction Overview Sheet */}
      <TransactionDetailSheet
        open={Boolean(viewingTx)}
        tx={viewingTx}
        category={viewingTx ? categoryMap.get(viewingTx.categoryId) : undefined}
        account={viewingTx?.accountId ? accountMap.get(viewingTx.accountId) : undefined}
        toAccount={viewingTx?.toAccountId ? accountMap.get(viewingTx.toAccountId) : undefined}
        cashbackAccount={
          viewingTx?.cashbackAccountId ? accountMap.get(viewingTx.cashbackAccountId) : undefined
        }
        currency={currency}
        privacyMode={privacyMode}
        useSupabaseReceipts={Boolean(user && !isPublicDemo && isSupabaseConfigured)}
        togetherSpaceName={togetherSpace?.name}
        isReadOnly={Boolean(viewingTx && user && viewingTx.ownerId !== user.uid)}
        onClose={() => setViewingTx(null)}
        onEdit={(target) => {
          setViewingTx(null);
          onEditTransaction(target);
        }}
        onDuplicate={(target) => {
          setViewingTx(null);
          handleWalletRowDuplicate(target);
        }}
        onDelete={(target) => {
          setViewingTx(null);
          handleWalletRowSwipeDelete(target);
        }}
        onViewReceipt={onViewReceipt}
      />

      {/* Statistics Bottom Sheet */}
      <WalletStatisticsSheet
        open={statsOpen}
        account={account}
        transactions={transactions}
        categories={categories}
        recurringItems={recurringItems}
        privacyMode={privacyMode}
        onClose={() => setStatsOpen(false)}
      />

      {/* Offline-Ready Payment QR Modal */}
      <WalletQrModal
        open={qrOpen}
        account={account}
        onClose={() => setQrOpen(false)}
      />

      {/* Edit / Check Balance Wallet Modal */}
      <AccountModal
        open={editOpen}
        editing={account}
        initialMode={accountModalMode}
        onClose={() => setEditOpen(false)}
      />

      {/* Delete Wallet Centered Confirmation Dialog */}
      <SheetModal
        open={deleteConfirmOpen}
        mobileLayout="dialog"
        maxWidthClass="sm:max-w-sm"
        onClose={() => {
          if (!deleting) setDeleteConfirmOpen(false);
        }}
        title={`Delete ${account.name}?`}
        subtitle="Removes this wallet, its savings pockets, and any saved QR photo."
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={deleting}
              onClick={() => setDeleteConfirmOpen(false)}
              className="min-h-[40px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] px-3.5 text-xs font-semibold text-[#4E5D6C] dark:text-[#B3B3B8]"
            >
              Cancel
            </button>
            <button
              type="button"
              data-confirm-delete-wallet
              disabled={deleting}
              onClick={() => void handleConfirmDelete()}
              className="min-h-[40px] rounded-xl bg-[#C84050] px-4 text-xs font-semibold text-white hover:bg-[#B23645] disabled:opacity-60 transition"
            >
              {deleting ? 'Deleting…' : 'Delete Wallet'}
            </button>
          </div>
        }
      >
        <p className="text-xs text-[#5B586B] dark:text-[#B3B3B8] leading-relaxed">
          Past transactions remain in Activity history, while this wallet will no longer appear in your Wallets Hub.
        </p>
      </SheetModal>
    </div>
  );
};
