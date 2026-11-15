import React, { useState, useEffect } from 'react';
import { X, Delete, Check, ArrowRightLeft } from 'lucide-react';
import { type Account } from '../db';
import { recordTransaction } from '../domain/ledger';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '../services/parser';
import { cn, formatCurrency } from '../lib/utils';
import { triggerHaptic } from '../lib/haptics';
import { useSheetDragDismiss } from '../hooks/useSheetDragDismiss';
import { SegmentedControl } from './SegmentedControl';

interface ManualEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: Account[];
  initialNote?: string;
}

const NUMPAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'DEL'];

export const ManualEntryModal: React.FC<ManualEntryModalProps> = ({
  isOpen,
  onClose,
  accounts,
  initialNote = '',
}) => {
  const [txType, setTxType] = useState<'expense' | 'income' | 'transfer'>('expense');
  const [amountStr, setAmountStr] = useState('0');
  const [category, setCategory] = useState<string>('Food & Dining');
  const [sourceAccountId, setSourceAccountId] = useState<string>('gcash');
  const [targetAccountId, setTargetAccountId] = useState<string>('gotyme');
  const [note, setNote] = useState(initialNote);
  const { sheetRef, backdropRef, dragHandleProps, requestClose } = useSheetDragDismiss({
    isOpen,
    onClose,
  });

  useEffect(() => {
    if (isOpen) {
      setNote(initialNote);
      setAmountStr('0');
      if (accounts.length > 0 && !accounts.some((a) => a.id === sourceAccountId)) {
        setSourceAccountId(accounts[0].id);
      }
    }
  }, [isOpen, initialNote, accounts]);

  useEffect(() => {
    if (txType === 'expense') setCategory('Food & Dining');
    if (txType === 'income') setCategory('Salary');
    if (txType === 'transfer') setCategory('Internal Transfer');
  }, [txType]);

  if (!isOpen) return null;

  const handleKeyPress = (key: string) => {
    if (key === 'DEL') {
      setAmountStr((prev) => (prev.length <= 1 ? '0' : prev.slice(0, -1)));
      return;
    }
    if (key === '.') {
      if (amountStr.includes('.')) return;
      setAmountStr((prev) => `${prev}.`);
      return;
    }
    setAmountStr((prev) => {
      if (prev === '0') return key;
      const parts = prev.split('.');
      if (parts[1] && parts[1].length >= 2) return prev;
      return prev + key;
    });
  };

  const selectedSource =
    accounts.find((a) => a.id === sourceAccountId) || accounts[0];
  const numericAmount = parseFloat(amountStr) || 0;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (numericAmount <= 0 || !selectedSource) return;

    await recordTransaction({
      amount: numericAmount,
      currency: selectedSource.currency,
      type: txType,
      category: txType === 'transfer' ? 'Internal Transfer' : category,
      sourceAccountId: selectedSource.id,
      targetAccountId: txType === 'transfer' ? targetAccountId : undefined,
      date: new Date().toISOString(),
      note:
        note.trim() ||
        (txType === 'transfer'
          ? `Transfer to ${accounts.find((a) => a.id === targetAccountId)?.name || ''}`
          : category),
    });

    triggerHaptic('commit');
    requestClose();
  };

  const categoryList =
    txType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 emil-modal-backdrop"
      onClick={() => requestClose()}
    >
      <div
        ref={sheetRef}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-[28px] sm:rounded-[22px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 shadow-2xl pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] max-h-[92dvh] overflow-y-auto sheet-content emil-modal-sheet"
      >
        <div {...dragHandleProps}>
          {/* iOS Page Sheet Drag Handle */}
          <div className="w-10 h-1 rounded-full bg-neutral-400/40 dark:bg-white/25 mx-auto mb-3 sm:hidden" />

          {/* Header */}
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-headline text-base font-bold text-[var(--text-primary)]">
              New Transaction
            </h2>
            <button
              type="button"
              aria-label="Close modal"
              onClick={() => requestClose()}
              className="touch-target size-8 rounded-full bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-transform duration-150 active:scale-[0.97]"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Apple HIG Segmented Control for Transaction Type */}
        <SegmentedControl
          value={txType}
          onChange={setTxType}
          className="mb-4"
          itemClassName="capitalize font-subheadline"
          options={[
            {
              value: 'expense',
              label: 'expense',
              activeClassName: 'text-rose-500 font-bold',
            },
            {
              value: 'income',
              label: 'income',
              activeClassName: 'text-emerald-500 font-bold',
            },
            {
              value: 'transfer',
              label: 'transfer',
              activeClassName: 'text-[#007AFF] dark:text-[#0A84FF] font-bold',
            },
          ]}
        />

        {/* Big Amount Display */}
        <div className="rounded-2xl bg-[var(--bg-base)] border border-[var(--border-subtle)] py-4 px-4 mb-4 text-center">
          <div className="text-[11px] font-medium text-[var(--text-muted)] uppercase">
            {txType === 'expense'
              ? 'Amount to Spend'
              : txType === 'income'
              ? 'Amount Received'
              : 'Amount to Transfer'}{' '}
            ({selectedSource?.currency || 'PHP'})
          </div>
          <div className="mt-1 text-3xl font-extrabold text-[var(--text-primary)] tabular-nums tracking-tight">
            {selectedSource?.currency === 'USD'
              ? '$'
              : selectedSource?.currency === 'USDT'
              ? '₮'
              : '₱'}
            {amountStr}
          </div>
        </div>

        {/* Source Account Selection Pills */}
        <div className="mb-3">
          <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1.5">
            {txType === 'transfer' ? 'From Account / Pocket' : 'Account'}
          </label>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {accounts.map((acc) => (
              <button
                key={acc.id}
                type="button"
                onClick={() => setSourceAccountId(acc.id)}
                className={cn(
                  'px-3 py-1.5 rounded-xl text-xs font-medium shrink-0 border transition-transform duration-160 active:scale-[0.97] flex items-center gap-1.5',
                  sourceAccountId === acc.id
                    ? 'bg-[#6366F1] text-white border-[#6366F1]'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                )}
              >
                <span>{acc.isPocket ? `↳ ${acc.name}` : acc.name}</span>
                <span className="text-[10px] opacity-75 tabular-nums">
                  {formatCurrency(acc.balance, acc.currency, { compact: true })}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Target Account Selection Pills (for Transfer) */}
        {txType === 'transfer' ? (
          <div className="mb-3">
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1.5 flex items-center gap-1">
              <ArrowRightLeft className="size-3 text-[#38BDF8]" />
              To Target Account / Pocket
            </label>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {accounts
                .filter((a) => a.id !== sourceAccountId)
                .map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => setTargetAccountId(acc.id)}
                    className={cn(
                      'px-3 py-1.5 rounded-xl text-xs font-medium shrink-0 border transition-transform duration-160 active:scale-[0.97]',
                      targetAccountId === acc.id
                        ? 'bg-[#38BDF8] text-slate-950 font-semibold border-[#38BDF8]'
                        : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                    )}
                  >
                    {acc.isPocket ? `↳ ${acc.name}` : acc.name}
                  </button>
                ))}
            </div>
          </div>
        ) : (
          /* One-Tap Category Chips */
          <div className="mb-3">
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1.5">
              Category
            </label>
            <div className="flex flex-wrap gap-1.5">
              {categoryList.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={cn(
                    'px-2.5 py-1 rounded-xl text-xs font-medium border transition-transform duration-160 active:scale-[0.97]',
                    category === cat
                      ? 'bg-[#6366F1]/20 text-[#6366F1] dark:text-[#38BDF8] border-[#6366F1]/50 font-semibold'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                  )}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Optional Note Input */}
        <div className="mb-4">
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Add a note (e.g. Ramen dinner, GrabCar to BGC)"
            className="w-full px-3 py-2 rounded-xl bg-[var(--bg-base)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#6366F1]"
          />
        </div>

        {/* Big Tactile Numeric Pad */}
        <div className="grid grid-cols-3 gap-2 mb-4">
          {NUMPAD_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => handleKeyPress(key)}
              className="h-12 rounded-xl bg-[var(--bg-elevated)] hover:opacity-90 border border-[var(--border-subtle)] text-base font-bold text-[var(--text-primary)] flex items-center justify-center tabular-nums transition-transform duration-160 active:scale-[0.97]"
            >
              {key === 'DEL' ? <Delete className="size-5" /> : key}
            </button>
          ))}
        </div>

        {/* Confirm Button */}
        <button
          type="button"
          onClick={handleSave}
          disabled={numericAmount <= 0}
          className={cn(
            'w-full py-3 rounded-xl font-bold text-sm text-white flex items-center justify-center gap-2 transition-transform duration-160 active:scale-[0.97]',
            numericAmount > 0
              ? 'bg-[#6366F1] hover:bg-[#4F46E5] cursor-pointer'
              : 'bg-[#6366F1]/40 cursor-not-allowed'
          )}
        >
          <Check className="size-4" />
          <span>Save {txType}</span>
        </button>
      </div>
    </div>
  );
};
