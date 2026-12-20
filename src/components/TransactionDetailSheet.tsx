import React, {useEffect, useState} from 'react';
import {
  ArrowLeftRight,
  Copy,
  Edit3,
  Gift,
  Image as ImageIcon,
  Loader2,
  Scale,
  Trash2,
} from './icons';
import {AccountLogo} from './AccountLogo';
import {CategoryIcon} from './CategoryIcon';
import {MoneyText} from './MoneyText';
import {SheetModal} from './SheetModal';
import {isBalanceAdjustmentTransaction} from '../lib/ledgerEngine';
import {formatCurrency, formatLongDate, formatTimeLabel} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import {resolveReceiptUrl} from '../lib/receiptStorage';
import {
  CATEGORY_COLOR_META,
  type Account,
  type BudgetCategory,
  type CurrencyCode,
  type Transaction,
} from '../types/finance';

const PAYMENT_METHOD_LABEL: Record<NonNullable<Transaction['paymentMethod']>, string> = {
  qr: 'QR',
  card: 'Card',
  transfer: 'Transfer',
};

interface TransactionDetailSheetProps {
  open: boolean;
  tx: Transaction | null;
  category?: BudgetCategory;
  account?: Account;
  toAccount?: Account;
  cashbackAccount?: Account;
  currency: CurrencyCode;
  privacyMode: boolean;
  useSupabaseReceipts: boolean;
  togetherSpaceName?: string;
  isReadOnly?: boolean;
  onClose: () => void;
  onEdit: (tx: Transaction) => void;
  onDuplicate?: (tx: Transaction) => void;
  onDelete?: (tx: Transaction) => void;
  onViewReceipt?: (tx: Transaction) => void;
}

export const TransactionDetailSheet: React.FC<TransactionDetailSheetProps> = ({
  open,
  tx,
  category,
  account,
  toAccount,
  cashbackAccount,
  currency,
  privacyMode,
  useSupabaseReceipts,
  togetherSpaceName,
  isReadOnly = false,
  onClose,
  onEdit,
  onDuplicate,
  onDelete,
  onViewReceipt,
}) => {
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  const [receiptLoading, setReceiptLoading] = useState(false);

  useEffect(() => {
    if (!open || !tx?.receiptPath) {
      setReceiptUrl(null);
      setReceiptLoading(false);
      return;
    }
    let cancelled = false;
    setReceiptLoading(true);
    void resolveReceiptUrl({path: tx.receiptPath, useSupabase: useSupabaseReceipts})
      .then((url) => {
        if (!cancelled) setReceiptUrl(url);
      })
      .finally(() => {
        if (!cancelled) setReceiptLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, tx?.receiptPath, useSupabaseReceipts]);

  const txCurr = tx?.currency ?? currency;
  const isTransfer = tx?.type === 'transfer';
  const isIncome = tx?.type === 'income';
  const isReconciliation = tx ? isBalanceAdjustmentTransaction(tx) : false;
  const tone = category ? CATEGORY_COLOR_META[category.color] : CATEGORY_COLOR_META.slate;

  const resolvedWalletName = account?.name ?? tx?.accountName ?? '';
  const resolvedToWalletName = toAccount?.name ?? tx?.toAccountName ?? '';
  const resolvedCategoryName = category?.name ?? tx?.categoryName ?? '';
  const heroTitle =
    isTransfer && resolvedWalletName && resolvedToWalletName
      ? `${resolvedWalletName} → ${resolvedToWalletName}`
      : tx?.merchant || resolvedCategoryName || 'Transaction';

  const txTimeLabel = tx ? formatTimeLabel(tx.time, tx.createdAt) : '';
  const dateTimeText = tx
    ? txTimeLabel
      ? `${formatLongDate(tx.date)} · ${txTimeLabel}`
      : formatLongDate(tx.date)
    : '';

  const txFee =
    tx?.type === 'expense'
      ? tx.fee && tx.fee > 0
        ? tx.fee
        : 0
      : tx?.type === 'transfer' && tx.transferFee && tx.transferFee > 0
        ? tx.transferFee
        : 0;
  const txCashback =
    tx?.type === 'expense' && tx.cashback && tx.cashback > 0 ? tx.cashback : 0;
  const txTags = (tx?.tags ?? []).filter(Boolean);
  const hasNote = Boolean(tx?.note && tx.note.trim().length > 0);
  const hasPaymentMethod = Boolean(tx?.paymentMethod);
  const showSharedRow = Boolean(tx && (tx.scope === 'together' || tx.loggedByName));

  const signedAmount = tx
    ? `${isIncome ? '+' : isTransfer ? '' : '−'}${formatCurrency(tx.amount, txCurr, {
        masked: privacyMode,
      })}`
    : '';

  const amountColorClass = isReconciliation
    ? 'text-[#6E6C7A] dark:text-[#9A9AA3]'
    : isIncome
      ? 'text-cf-pos'
      : isTransfer
        ? 'text-brand-ink'
        : 'text-cf-neg';

  const headerActions =
    tx && !isReadOnly ? (
      <>
        <button
          type="button"
          data-tx-detail-edit-icon
          onClick={() => {
            triggerHaptic('selection');
            onClose();
            onEdit(tx);
          }}
          aria-label="Edit transaction"
          title="Edit"
          className="flex h-10 w-10 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#B3B3B8] hover:bg-[#F2F0FE] dark:hover:bg-white/[0.07] hover:text-brand-ink transition-colors"
        >
          <Edit3 className="h-4 w-4" />
        </button>
        {onDuplicate && (
          <button
            type="button"
            data-tx-detail-duplicate-icon
            onClick={() => {
              triggerHaptic('selection');
              onClose();
              onDuplicate(tx);
            }}
            aria-label="Duplicate transaction"
            title="Duplicate"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#B3B3B8] hover:bg-[#F2F0FE] dark:hover:bg-white/[0.07] hover:text-brand-ink transition-colors"
          >
            <Copy className="h-4 w-4" />
          </button>
        )}
        {onDelete && (
          <button
            type="button"
            data-tx-detail-delete-icon
            onClick={() => {
              triggerHaptic('warning');
              onClose();
              onDelete(tx);
            }}
            aria-label="Delete transaction"
            title="Delete"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#B3B3B8] hover:bg-cf-neg-soft hover:text-cf-neg transition-colors"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </>
    ) : null;

  return (
    <SheetModal
      open={open && Boolean(tx)}
      title="Transaction"
      hideHeaderDivider
      headerActions={headerActions}
      maxWidthClass="sm:max-w-[460px] md:max-w-[460px] md:mx-auto"
      onClose={onClose}
      footer={
        tx && !isReadOnly ? (
          <button
            type="button"
            data-tx-detail-edit-btn
            onClick={() => {
              triggerHaptic('selection');
              onClose();
              onEdit(tx);
            }}
            className="btn-primary w-full min-h-[46px] rounded-2xl text-sm font-semibold"
          >
            Edit Entry
          </button>
        ) : undefined
      }
    >
      {tx && (
        <div data-tx-detail-sheet className="space-y-3">
          {/* Hero Card */}
          <div className="rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.07] bg-[#F8F7FC] dark:bg-[#232426] px-4 py-5 flex flex-col items-center text-center gap-2">
            <div
              className={`icon-squircle flex h-12 w-12 items-center justify-center rounded-2xl ring-1 ring-inset ring-black/[0.05] dark:ring-white/[0.08] ${
                isReconciliation
                  ? 'bg-[#EFEBFD] dark:bg-[var(--surface-elevated)] text-brand-ink'
                  : isTransfer || isIncome
                    ? 'bg-cf-pos-soft text-cf-pos'
                    : `${tone.bg} ${tone.text}`
              }`}
            >
              {isReconciliation ? (
                <Scale className="h-5 w-5" weight="duotone" />
              ) : isTransfer ? (
                <ArrowLeftRight className="h-5 w-5" weight="duotone" />
              ) : (
                <CategoryIcon icon={category?.icon ?? 'layers'} className="h-5 w-5" />
              )}
            </div>

            <div className="min-w-0 max-w-full space-y-0.5">
              <p
                dir="auto"
                className="text-base font-semibold tracking-[-0.015em] text-[#111820] dark:text-[#F2F2F3] break-words"
              >
                {heroTitle}
              </p>
              {isReconciliation && (
                <span className="inline-flex items-center rounded-full bg-accent px-2 py-0.5 text-[10px] font-semibold text-brand-ink">
                  Balance Update
                </span>
              )}
            </div>

            <p
              className={`font-display text-2xl sm:text-3xl font-semibold tabular-nums tracking-[-0.025em] ${amountColorClass}`}
            >
              <MoneyText value={signedAmount} />
            </p>
          </div>

          {/* Receipt Photo Card (only when attached) */}
          {tx.receiptPath && (
            <div className="rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.07] bg-[#F8F7FC] dark:bg-[#232426] p-2.5">
              <button
                type="button"
                data-tx-detail-receipt-card
                onClick={() => {
                  triggerHaptic('selection');
                  onViewReceipt?.(tx);
                }}
                className="group relative block w-full overflow-hidden rounded-xl bg-white dark:bg-[#18181A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ink"
              >
                {receiptLoading ? (
                  <div className="flex h-36 items-center justify-center gap-2 text-xs text-[#738291] dark:text-[#8E8F94]">
                    <Loader2 className="h-4 w-4 animate-spin text-brand-ink" />
                    <span>Loading receipt…</span>
                  </div>
                ) : receiptUrl ? (
                  <img
                    src={receiptUrl}
                    alt={`Receipt for ${tx.merchant}`}
                    className="max-h-52 w-full object-cover"
                  />
                ) : (
                  <div className="flex h-28 items-center justify-center gap-2 text-xs text-[#738291] dark:text-[#8E8F94]">
                    <ImageIcon className="h-4 w-4 text-brand-ink" />
                    <span>Tap to view receipt photo</span>
                  </div>
                )}
              </button>
            </div>
          )}

          {/* Read-Only Details Card */}
          <div className="rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.07] bg-[#F8F7FC] dark:bg-[#232426] divide-y divide-[#15102A]/[0.06] dark:divide-white/[0.06]">
            {/* Date & Time */}
            {dateTimeText && (
              <div className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                <span className="text-[#6E6C7A] dark:text-[#9A9AA3] shrink-0">Date &amp; Time</span>
                <span className="font-medium tabular-nums text-right text-[#111820] dark:text-[#F2F2F3]">
                  {dateTimeText}
                </span>
              </div>
            )}

            {/* Wallet (or From -> To for Transfers) */}
            {(resolvedWalletName || resolvedToWalletName) && (
              <div className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                <span className="text-[#6E6C7A] dark:text-[#9A9AA3] shrink-0">Wallet</span>
                <div className="flex items-center justify-end gap-1.5 min-w-0 font-medium text-[#111820] dark:text-[#F2F2F3]">
                  {isTransfer ? (
                    <>
                      <AccountLogo
                        name={account?.name ?? (resolvedWalletName || 'Wallet')}
                        institution={account?.institution}
                        preset={account?.preset}
                        accountType={account?.accountType}
                        color={account?.color}
                        size="micro"
                      />
                      <span className="truncate">{resolvedWalletName || 'Wallet'}</span>
                      <span className="opacity-60 shrink-0" aria-hidden="true">→</span>
                      <AccountLogo
                        name={toAccount?.name ?? (resolvedToWalletName || 'Wallet')}
                        institution={toAccount?.institution}
                        preset={toAccount?.preset}
                        accountType={toAccount?.accountType}
                        color={toAccount?.color}
                        size="micro"
                      />
                      <span className="truncate">{resolvedToWalletName || 'Wallet'}</span>
                    </>
                  ) : (
                    <>
                      <AccountLogo
                        name={account?.name ?? resolvedWalletName}
                        institution={account?.institution}
                        preset={account?.preset}
                        accountType={account?.accountType}
                        color={account?.color}
                        size="micro"
                      />
                      <span className="truncate">{resolvedWalletName}</span>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Category */}
            {!isTransfer && resolvedCategoryName && (
              <div className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                <span className="text-[#6E6C7A] dark:text-[#9A9AA3] shrink-0">Category</span>
                <span className="inline-flex items-center gap-1.5 min-w-0 font-medium text-[#111820] dark:text-[#F2F2F3]">
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${tone.bg} ${tone.text}`}
                  >
                    <CategoryIcon icon={category?.icon ?? 'layers'} className="h-3 w-3" />
                  </span>
                  <span className="truncate">{resolvedCategoryName}</span>
                </span>
              </div>
            )}

            {/* Note */}
            {hasNote && (
              <div className="flex items-start justify-between gap-3 px-4 py-3 text-xs">
                <span className="text-[#6E6C7A] dark:text-[#9A9AA3] shrink-0">Note</span>
                <p
                  dir="auto"
                  className="text-right font-medium text-[#111820] dark:text-[#F2F2F3] break-words [overflow-wrap:anywhere]"
                >
                  {tx.note}
                </p>
              </div>
            )}

            {/* #Tags */}
            {txTags.length > 0 && (
              <div className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                <span className="text-[#6E6C7A] dark:text-[#9A9AA3] shrink-0">Tags</span>
                <div className="flex flex-wrap justify-end gap-1">
                  {txTags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-md bg-white dark:bg-[#18181A] border border-[#E2E0EC] dark:border-white/[0.08] px-2 py-0.5 text-[11px] font-medium text-brand-ink"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Payment Method */}
            {hasPaymentMethod && tx.paymentMethod && (
              <div className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                <span className="text-[#6E6C7A] dark:text-[#9A9AA3] shrink-0">Payment Method</span>
                <span className="font-medium text-[#111820] dark:text-[#F2F2F3]">
                  {PAYMENT_METHOD_LABEL[tx.paymentMethod]}
                </span>
              </div>
            )}

            {/* Fee */}
            {txFee > 0 && (
              <div className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                <span className="text-[#6E6C7A] dark:text-[#9A9AA3] shrink-0">Fee</span>
                <span className="font-medium tabular-nums text-[#111820] dark:text-[#F2F2F3]">
                  {formatCurrency(txFee, txCurr, {masked: privacyMode})}
                </span>
              </div>
            )}

            {/* Cashback */}
            {txCashback > 0 && (
              <div className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                <span className="text-[#6E6C7A] dark:text-[#9A9AA3] shrink-0">Cashback</span>
                <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-cf-pos">
                  <Gift className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    +{formatCurrency(txCashback, txCurr, {masked: privacyMode})}
                    {cashbackAccount?.name || tx.cashbackAccountName
                      ? ` → ${cashbackAccount?.name || tx.cashbackAccountName}`
                      : ''}
                  </span>
                </span>
              </div>
            )}

            {/* Space / Logged by */}
            {showSharedRow && (
              <div className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                <span className="text-[#6E6C7A] dark:text-[#9A9AA3] shrink-0">
                  {tx.scope === 'together' ? 'Space' : 'Logged by'}
                </span>
                <span className="font-medium text-right text-[#111820] dark:text-[#F2F2F3]">
                  {tx.scope === 'together' && togetherSpaceName
                    ? `${togetherSpaceName}${tx.loggedByName ? ` · ${tx.loggedByName}` : ''}`
                    : tx.loggedByName || 'You'}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </SheetModal>
  );
};
