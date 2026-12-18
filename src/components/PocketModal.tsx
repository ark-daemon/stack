import React, {useEffect, useState} from 'react';
import {ArrowLeftRight, RotateCcw} from './icons';
import {useFinance} from '../context/FinanceContext';
import {formatCurrency, formatNumericInput, parseNumericInput} from '../lib/format';
import {LIMITS, type Account, type Pocket} from '../types/finance';
import {SheetModal} from './SheetModal';

interface PocketModalProps {
  open: boolean;
  parentAccount: Account | null;
  editing?: Pocket | null;
  initialTab?: 'details' | 'transfer';
  onClose: () => void;
}

export const PocketModal: React.FC<PocketModalProps> = ({
  open,
  parentAccount,
  editing,
  initialTab = 'details',
  onClose,
}) => {
  const {savePocket, transferPocketFunds, closePocketAndRefund, privacyMode} = useFinance();

  const [tab, setTab] = useState<'details' | 'transfer'>('details');
  const [name, setName] = useState('');
  const [balance, setBalance] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [note, setNote] = useState('');

  const [direction, setDirection] = useState<'to_pocket' | 'to_account'>('to_pocket');
  const [transferAmount, setTransferAmount] = useState('');
  const [confirmClose, setConfirmClose] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setConfirmClose(false);
    setTransferAmount('');
    setDirection('to_pocket');
    if (editing) {
      setTab(initialTab);
      setName(editing.name);
      setBalance(formatNumericInput(editing.balance));
      setTargetAmount(formatNumericInput(editing.targetAmount));
      setNote(editing.note);
    } else {
      setTab('details');
      setName('');
      setBalance('0');
      setTargetAmount('50,000');
      setNote('');
    }
  }, [open, editing, initialTab]);

  if (!parentAccount) return null;

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Enter a pocket name.');
      return;
    }
    const numBal = parseNumericInput(balance || '0');
    const numTarget = parseNumericInput(targetAmount || '0');
    if (!Number.isFinite(numBal) || numBal < 0 || !Number.isFinite(numTarget) || numTarget < 0) {
      setError('Enter valid positive amounts.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await savePocket(
        {
          accountId: parentAccount.id,
          name: name.trim(),
          balance: numBal,
          targetAmount: numTarget,
          note: note.trim(),
        },
        editing?.id
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const amt = parseFloat(transferAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError('Enter a transfer amount greater than zero.');
      return;
    }
    if (direction === 'to_account' && amt > editing.balance) {
      setError('Amount exceeds current pocket balance.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await transferPocketFunds(editing, direction, amt);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleCloseAndRefund = async () => {
    if (!editing) return;
    if (!confirmClose) {
      setConfirmClose(true);
      return;
    }
    setSaving(true);
    try {
      await closePocketAndRefund(editing);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <SheetModal
      open={open}
      onClose={onClose}
      title={editing ? editing.name : `New Pocket in ${parentAccount.name}`}
      subtitle={`Spendable in ${parentAccount.name}: ${formatCurrency(
        parentAccount.balance,
        parentAccount.currency,
        { masked: privacyMode }
      )}`}
    >
      {editing && (
        <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-2xl surface-recessed p-1">
          <button
            type="button"
            onClick={() => setTab('transfer')}
            className={`min-h-[40px] rounded-xl text-xs font-medium transition ${
              tab === 'transfer'
                ? 'bg-white dark:bg-[#2A2B2E] text-[#111820] dark:text-[#F1F5F9] shadow-xs'
                : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
            }`}
          >
            Transfer Funds
          </button>
          <button
            type="button"
            onClick={() => setTab('details')}
            className={`min-h-[40px] rounded-xl text-xs font-medium transition ${
              tab === 'details'
                ? 'bg-white dark:bg-[#2A2B2E] text-[#111820] dark:text-[#F1F5F9] shadow-xs'
                : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
            }`}
          >
            Edit Goal &amp; Close
          </button>
        </div>
      )}

      {editing && tab === 'transfer' ? (
        <form onSubmit={handleTransfer} className="space-y-4">
          <div className="rounded-2xl bg-[#F1F0F6]/80 dark:bg-[var(--surface-input)] border border-[#111820]/[0.05] dark:border-white/[0.06] p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">Current Pocket Balance</p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                {formatCurrency(editing.balance, parentAccount.currency, {masked: privacyMode})}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setDirection((d) => (d === 'to_pocket' ? 'to_account' : 'to_pocket'))
              }
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white dark:bg-[var(--surface-elevated)] border border-[#E2E0EC] dark:border-white/[0.08] px-3 text-xs font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F8F7FC] dark:hover:bg-[#2A2B2E] transition"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              Flip Direction
            </button>
          </div>

          <p className="text-xs font-medium text-brand-ink">
            {direction === 'to_pocket'
              ? `Move from ${parentAccount.name} Spendable → ${editing.name}`
              : `Move from ${editing.name} → ${parentAccount.name} Spendable`}
          </p>

          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Amount ({parentAccount.currency})
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              min="0.01"
              required
              value={transferAmount}
              onChange={(e) => setTransferAmount(e.target.value)}
              placeholder="0.00"
              className="w-full min-h-[50px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-xl font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
            />
          </div>

          {error && (
            <p className="rounded-xl bg-[#FCEEEF] dark:bg-[#32171D] px-3.5 py-2.5 text-xs font-medium text-[#C84050] dark:text-[#F87D8A]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="btn-primary w-full min-h-[46px] rounded-2xl px-5 text-sm font-medium disabled:opacity-60"
          >
            {saving ? 'Transferring…' : 'Confirm Transfer'}
          </button>
        </form>
      ) : (
        <form onSubmit={handleSaveDetails} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Pocket Name
            </label>
            <input
              type="text"
              maxLength={LIMITS.ACCOUNT_NAME_MAX}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Emergency Fund, Japan Trip"
              className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Current Balance ({parentAccount.currency})
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={balance}
                onChange={(e) => setBalance(formatNumericInput(e.target.value))}
                placeholder="0"
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-base tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Target Goal ({parentAccount.currency})
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={targetAmount}
                onChange={(e) => setTargetAmount(formatNumericInput(e.target.value))}
                placeholder="50,000"
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-base tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Note (optional)
            </label>
            <input
              type="text"
              maxLength={LIMITS.SHORT_NOTE_MAX}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. 6 months essential expenses"
              className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
            />
          </div>

          {error && (
            <p className="rounded-xl bg-[#FCEEEF] dark:bg-[#32171D] px-3.5 py-2.5 text-xs font-medium text-[#C84050] dark:text-[#F87D8A]">
              {error}
            </p>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-2">
            {editing && (
              <button
                type="button"
                disabled={saving}
                onClick={handleCloseAndRefund}
                className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-[#C84050]/25 dark:border-[#F87D8A]/25 px-4 text-xs font-medium text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FCEEEF] dark:hover:bg-[#32171D] transition"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {confirmClose
                  ? `Confirm Refund ${formatCurrency(editing.balance, parentAccount.currency)}`
                  : 'Close & Refund'}
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="btn-primary flex-1 min-h-[46px] rounded-2xl px-5 text-sm font-medium disabled:opacity-60"
            >
              {saving ? 'Saving…' : editing ? 'Save Pocket' : 'Create Pocket'}
            </button>
          </div>
        </form>
      )}
    </SheetModal>
  );
};
