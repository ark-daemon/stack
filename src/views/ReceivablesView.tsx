import React, {useMemo, useState} from 'react';
import {
  Banknote,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  Plus,
  RotateCcw,
  Trash2,
  Wallet,
} from '../components/icons';
import {AccountLogo} from '../components/AccountLogo';
import {AnimatedCurrency} from '../components/AnimatedNumber';
import {CurrencyPicker} from '../components/CurrencyPicker';
import {DatePicker} from '../components/DatePicker';
import {MoneyText} from '../components/MoneyText';
import {SelectDropdown} from '../components/SelectDropdown';
import {SheetModal} from '../components/SheetModal';
import {useFinance} from '../context/FinanceContext';
import {toast} from 'sonner';
import {
  collapseWhitespace,
  formatCurrency,
  formatRelativeDate,
  formatShortDate,
  getInitials,
  getTodayISO,
  isValidIsoDate,
} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import {
  CURRENCIES,
  LIMITS,
  type CurrencyCode,
  type Receivable,
  type ReceivableStatus,
} from '../types/finance';

const RECEIVABLES_PAGE_SIZE = 50;

function getDueBadge(dueDate?: string): {label: string; tone: 'overdue' | 'soon' | 'normal'} | null {
  if (!dueDate || !isValidIsoDate(dueDate)) return null;
  const today = getTodayISO();
  if (dueDate < today) {
    return {label: `Overdue · ${formatShortDate(dueDate)}`, tone: 'overdue'};
  }
  if (dueDate === today) {
    return {label: 'Due today', tone: 'soon'};
  }
  const [y, m, d] = dueDate.split('-').map(Number);
  const target = new Date(y, (m || 1) - 1, d || 1);
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((target.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 3) {
    return {label: `Due in ${diffDays}d`, tone: 'soon'};
  }
  return {label: `Due ${formatShortDate(dueDate)}`, tone: 'normal'};
}

export const ReceivablesView: React.FC = () => {
  const {
    receivables,
    accounts,
    currency,
    privacyMode,
    convertToBase,
    saveReceivable,
    deleteReceivable,
    settleReceivable,
    reopenReceivable,
  } = useFinance();

  const [statusTab, setStatusTab] = useState<ReceivableStatus>('open');
  const [visibleCount, setVisibleCount] = useState(RECEIVABLES_PAGE_SIZE);

  // Add / Edit modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Receivable | null>(null);
  const [personName, setPersonName] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [itemCurrency, setItemCurrency] = useState<CurrencyCode>(currency);
  const [date, setDate] = useState(getTodayISO());
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Settle modal state
  const [settlingItem, setSettlingItem] = useState<Receivable | null>(null);
  const [settleAccountId, setSettleAccountId] = useState('');
  const [logReimbursementTx, setLogReimbursementTx] = useState(true);
  const [settling, setSettling] = useState(false);

  const openItems = useMemo(
    () =>
      receivables
        .filter((r) => r.status === 'open')
        .sort((a, b) => {
          if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
            return a.dueDate.localeCompare(b.dueDate);
          }
          return b.date.localeCompare(a.date);
        }),
    [receivables]
  );

  const settledItems = useMemo(
    () =>
      receivables
        .filter((r) => r.status === 'settled')
        .sort((a, b) => (b.settledDate || b.date).localeCompare(a.settledDate || a.date)),
    [receivables]
  );

  const visibleItems = statusTab === 'open' ? openItems : settledItems;
  const paginatedItems = useMemo(
    () => visibleItems.slice(0, visibleCount),
    [visibleItems, visibleCount]
  );

  const totals = useMemo(() => {
    const openTotal = openItems.reduce((sum, r) => sum + convertToBase(r.amount, r.currency), 0);
    const settledTotal = settledItems.reduce(
      (sum, r) => sum + convertToBase(r.amount, r.currency),
      0
    );
    const peopleCount = new Set(openItems.map((r) => r.personName.trim().toLowerCase())).size;
    return {openTotal, settledTotal, peopleCount};
  }, [openItems, settledItems, convertToBase]);

  const openAddForm = () => {
    setEditing(null);
    setPersonName('');
    setDescription('');
    setAmount('');
    setItemCurrency(currency);
    setDate(getTodayISO());
    setDueDate('');
    setNote('');
    setFormError('');
    setFormOpen(true);
  };

  const openEditForm = (item: Receivable) => {
    setEditing(item);
    setPersonName(item.personName);
    setDescription(item.description);
    setAmount(String(item.amount));
    setItemCurrency(item.currency);
    setDate(item.date);
    setDueDate(item.dueDate ?? '');
    setNote(item.note ?? '');
    setFormError('');
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPerson = personName.trim();
    const parsedAmt = parseFloat(amount);
    if (!cleanPerson) {
      setFormError('Enter who owes you.');
      return;
    }
    if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      setFormError('Enter an amount greater than 0.');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      await saveReceivable(
        {
          personName: cleanPerson,
          description: description.trim() || 'Shared expense',
          amount: parsedAmt,
          currency: itemCurrency,
          date: date || getTodayISO(),
          dueDate: dueDate || undefined,
          status: editing?.status ?? 'open',
          note: note.trim(),
        },
        editing?.id
      );
      triggerHaptic('success');
      setFormOpen(false);
      toast.success(
        editing ? `Updated entry for ${cleanPerson}` : `Added entry for ${cleanPerson}`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: Receivable) => {
    await deleteReceivable(item.id);
    setFormOpen(false);
    triggerHaptic('selection');
    toast(`Deleted entry for ${item.personName}`, {
      duration: 7000,
      action: {
        label: 'Undo',
        onClick: () => {
          void saveReceivable({
            personName: item.personName,
            description: item.description,
            amount: item.amount,
            currency: item.currency,
            date: item.date,
            dueDate: item.dueDate,
            status: item.status,
            note: item.note,
          }).then(() => {
            triggerHaptic('success');
            toast.success(`Restored entry for ${item.personName}`);
          });
        },
      },
    });
  };

  const openSettleModal = (item: Receivable) => {
    setSettlingItem(item);
    const matchingCurrencyAcc = accounts.find((a) => a.currency === item.currency);
    setSettleAccountId(matchingCurrencyAcc?.id ?? accounts[0]?.id ?? '');
    setLogReimbursementTx(true);
  };

  const handleConfirmSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settlingItem) return;
    setSettling(true);
    try {
      const targetItem = settlingItem;
      const targetAcc = accounts.find((a) => a.id === settleAccountId);
      const settledTx = await settleReceivable(targetItem, targetAcc, {
        logTransaction: logReimbursementTx,
      });
      setSettlingItem(null);
      triggerHaptic('success');
      const amtText = privacyMode
        ? 'settled'
        : formatCurrency(targetItem.amount, targetItem.currency);
      toast.success(
        targetAcc
          ? `${targetItem.personName} paid (${amtText}) into ${targetAcc.name}`
          : `Marked ${targetItem.personName} (${amtText}) as settled`,
        {
          duration: 5000,
          action: {
            label: 'Undo',
            onClick: () => {
              void reopenReceivable(targetItem, settledTx).then(() => {
                toast(`Reopened entry for ${targetItem.personName}`);
              });
            },
          },
        }
      );
    } finally {
      setSettling(false);
    }
  };

  const handleReopen = async (item: Receivable) => {
    await reopenReceivable(item);
    triggerHaptic('selection');
    toast(`Moved ${item.personName} back to Open`);
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2.5">
        <h1 className="font-display text-[22px] sm:text-3xl font-bold tracking-tight text-[#111820] dark:text-[#F2F2F3] min-w-0 truncate">
          To Collect
        </h1>

        <button
          type="button"
          onClick={openAddForm}
          className="btn-primary inline-flex h-11 shrink-0 whitespace-nowrap items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold transition"
        >
          <Plus className="h-4 w-4 shrink-0" />
          Add Entry
        </button>
      </div>

      {/* Compact Summary Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
        <div className="surface-hero rounded-2xl sm:rounded-[26px] p-3.5 sm:p-5 min-w-0">
          <p className="text-[11px] sm:text-xs font-medium text-[#544A86] dark:text-[#A8A4BA]">
            Total to Collect
          </p>
          <p
            title={formatCurrency(totals.openTotal, currency, {masked: privacyMode})}
            className="mt-1 text-lg sm:text-2xl font-semibold tracking-[-0.02em] tabular-nums text-[#121118] dark:text-[#F4F4F6]"
          >
            <span className="sm:hidden">
              <MoneyText
                value={formatCurrency(totals.openTotal, currency, {
                  compact: Math.abs(totals.openTotal) >= 100_000,
                  masked: privacyMode,
                })}
              />
            </span>
            <span className="hidden sm:inline">
              <AnimatedCurrency value={totals.openTotal} currency={currency} masked={privacyMode} />
            </span>
          </p>
          <p className="mt-0.5 text-[11px] text-[#5B6775] dark:text-[#9A9AA3]">
            {openItems.length === 0
              ? 'All square'
              : `${openItems.length} open · ${totals.peopleCount} ${totals.peopleCount === 1 ? 'person' : 'people'}`}
          </p>
        </div>

        <div className="surface-card rounded-2xl sm:rounded-[24px] p-3.5 sm:p-5 min-w-0">
          <p className="text-[11px] sm:text-xs font-medium text-[#738291] dark:text-[#8E89A6]">
            Collected Back
          </p>
          <p
            title={formatCurrency(totals.settledTotal, currency, {masked: privacyMode})}
            className="mt-1 text-lg sm:text-2xl font-semibold tracking-[-0.02em] tabular-nums text-[#111820] dark:text-[#F1F5F9]"
          >
            <span className="sm:hidden">
              <MoneyText
                value={formatCurrency(totals.settledTotal, currency, {
                  compact: Math.abs(totals.settledTotal) >= 100_000,
                  masked: privacyMode,
                })}
              />
            </span>
            <span className="hidden sm:inline">
              <AnimatedCurrency
                value={totals.settledTotal}
                currency={currency}
                masked={privacyMode}
              />
            </span>
          </p>
          <p className="mt-0.5 text-[11px] text-[#5B6775] dark:text-[#8A97A6]">
            {settledItems.length} settled {settledItems.length === 1 ? 'entry' : 'entries'}
          </p>
        </div>
      </div>

      {/* Segmented Status Tabs */}
      <div className="inline-flex h-11 items-stretch rounded-full p-1 surface-recessed">
        {(
          [
            {key: 'open' as ReceivableStatus, label: `Unpaid (${openItems.length})`},
            {key: 'settled' as ReceivableStatus, label: `Paid (${settledItems.length})`},
          ] as const
        ).map((opt) => {
          const active = statusTab === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setStatusTab(opt.key);
              }}
              className={`no-press h-full rounded-full px-4 text-xs sm:text-sm font-semibold transition ${
                active
                  ? 'seg-pill-active'
                  : 'text-[#5A6978] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* List */}
      {visibleItems.length === 0 ? (
        <div className="surface-card rounded-3xl p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFEBFD] dark:bg-[#241B47] text-brand-ink">
            <Banknote className="h-5 w-5" />
          </div>
          <h2 className="mt-3 text-sm sm:text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
            {statusTab === 'open' ? 'Nobody owes you right now' : 'No paid items yet'}
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-[#5B6775] dark:text-[#9AA8B6] max-w-sm mx-auto">
            {statusTab === 'open'
              ? 'Covered dinner, concert tickets, or a shared ride? Log it here and settle it in one tap when they pay'
              : 'Settled reimbursements will show up here with the account they landed in'}
          </p>
          {statusTab === 'open' && (
            <button
              type="button"
              onClick={openAddForm}
              className="btn-primary mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl px-4 text-xs sm:text-sm font-medium"
            >
              <Plus className="h-4 w-4" />
              Add First Entry
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {paginatedItems.map((item) => {
            const dueBadge = item.status === 'open' ? getDueBadge(item.dueDate) : null;
            const displayName = collapseWhitespace(item.personName) || 'Unnamed';
            return (
              <div
                key={item.id}
                className="surface-card rounded-2xl sm:rounded-3xl p-3.5 sm:p-4 flex flex-col gap-3 min-w-0"
              >
                <div className="flex items-start justify-between gap-3 min-w-0">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-xs font-bold ${
                        item.status === 'open'
                          ? 'bg-[#EFEBFD] dark:bg-[#241B47] text-brand-ink'
                          : 'bg-[#EAE6FF] dark:bg-[#221D3A] text-[#432EA8] dark:text-[#C4B5FD]'
                      }`}
                    >
                      {getInitials(displayName)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start gap-1.5 min-w-0">
                        <p
                          dir="auto"
                          title={displayName}
                          className="text-sm sm:text-base font-semibold text-[#111820] dark:text-[#F1F5F9] line-clamp-2 break-words [overflow-wrap:anywhere] min-w-0"
                        >
                          {displayName}
                        </p>
                        {dueBadge && (
                          <span
                            className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              dueBadge.tone === 'overdue'
                                ? 'bg-[#FCEEEF] dark:bg-[#3A1E24] text-[#C84050] dark:text-[#F87D8A]'
                                : dueBadge.tone === 'soon'
                                  ? 'bg-[#FEF3DF] dark:bg-[#3A2B14] text-[#A86207] dark:text-[#F6C46A]'
                                  : 'bg-[#F2F0FA] dark:bg-[#1E1A33] text-[#5B5578] dark:text-[#B3ACC9]'
                            }`}
                          >
                            <Clock className="h-2.5 w-2.5 shrink-0" />
                            {dueBadge.label}
                          </span>
                        )}
                      </div>
                      {item.description && (
                        <p
                          dir="auto"
                          title={item.description}
                          className="text-xs sm:text-sm text-[#4E5D6C] dark:text-[#9AA8B6] truncate"
                        >
                          {item.description}
                        </p>
                      )}
                      <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[#738291] dark:text-[#7D8C9C] min-w-0">
                        <span className="inline-flex items-center gap-1 shrink-0">
                          <Calendar className="h-3 w-3 shrink-0" />
                          {formatRelativeDate(item.date)}
                        </span>
                        {item.status === 'settled' && item.settledDate && (
                          <span
                            title={
                              item.settledAccountName
                                ? `Paid ${formatShortDate(item.settledDate)} into ${item.settledAccountName}`
                                : `Paid ${formatShortDate(item.settledDate)}`
                            }
                            className="inline-flex items-center gap-1 text-[#432EA8] dark:text-[#C4B5FD] font-medium min-w-0 max-w-full"
                          >
                            <CheckCircle2 className="h-3 w-3 shrink-0" />
                            <span className="truncate">
                              Paid {formatShortDate(item.settledDate)}
                              {item.settledAccountName ? ` into ${item.settledAccountName}` : ''}
                            </span>
                          </span>
                        )}
                      </div>
                      {item.note && (
                        <p
                          dir="auto"
                          title={item.note}
                          className="mt-1.5 text-xs text-[#5A6978] dark:text-[#8E9CAC] line-clamp-2 break-words [overflow-wrap:anywhere]"
                        >
                          {item.note}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p
                      className={`text-sm sm:text-base font-semibold tabular-nums ${
                        item.status === 'open'
                          ? 'text-[#121118] dark:text-[#F4F4F6]'
                          : 'text-[#738291] dark:text-[#8A99A8] line-through'
                      }`}
                    >
                      <MoneyText value={formatCurrency(item.amount, item.currency, {masked: privacyMode})} />
                    </p>
                    {item.currency !== currency && !privacyMode && (
                      <p className="text-[10px] tabular-nums text-[#738291] dark:text-[#7D8C9C]">
                        ≈{' '}
                        <MoneyText
                          value={formatCurrency(convertToBase(item.amount, item.currency), currency)}
                        />
                      </p>
                    )}
                  </div>
                </div>

                {/* Row Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#15102A]/[0.05] dark:border-white/[0.06]">
                  <div className="flex items-center gap-1">
                    {item.status === 'open' && (
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('selection');
                          const amt = formatCurrency(item.amount, item.currency);
                          const reason = item.description ? ` for ${item.description}` : '';
                          const msg = `Hey ${displayName}! Friendly reminder on ${amt}${reason} 🙂`;
                          void navigator.clipboard?.writeText(msg).then(
                            () => toast.success(`Copied reminder for ${displayName}`),
                            () => toast(msg)
                          );
                        }}
                        className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-semibold text-brand-ink hover:bg-accent/70 transition"
                      >
                        <Copy className="h-3.5 w-3.5 shrink-0" />
                        Nudge
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditForm(item)}
                      className="inline-flex min-h-[38px] items-center gap-1 whitespace-nowrap rounded-full px-3 text-xs font-medium text-[#5A6978] dark:text-[#9AA8B6] hover:bg-[#F2F0FA] dark:hover:bg-[#1E1A33] transition"
                    >
                      <Edit3 className="h-3.5 w-3.5 shrink-0" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(item)}
                      aria-label={`Delete entry for ${displayName}`}
                      className="inline-flex min-h-[38px] items-center gap-1 whitespace-nowrap rounded-full px-3 text-xs font-medium text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FCEEEF] dark:hover:bg-[#3A1E24]/50 transition"
                    >
                      <Trash2 className="h-3.5 w-3.5 shrink-0" />
                      Delete
                    </button>
                  </div>

                  {item.status === 'open' ? (
                    <button
                      type="button"
                      onClick={() => openSettleModal(item)}
                      className="btn-card-action inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full px-4 text-xs font-semibold transition"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      Mark Settled
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleReopen(item)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full border border-[#DFDCEA] dark:border-[#2C2745] px-3.5 text-xs font-medium text-[#4E5D6C] dark:text-[#B9B3CC] hover:bg-[#F5F3FC] dark:hover:bg-[#1E1A33] transition"
                    >
                      <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                      Reopen
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {visibleItems.length > paginatedItems.length && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + RECEIVABLES_PAGE_SIZE)}
                className="inline-flex min-h-[40px] items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-recessed)]"
              >
                Show {Math.min(RECEIVABLES_PAGE_SIZE, visibleItems.length - paginatedItems.length)} more ({paginatedItems.length} of {visibleItems.length})
              </button>
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Owed Modal */}
      <SheetModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Entry' : 'Add to Collect'}
        subtitle="Keep track of who owes you so nothing gets forgotten"
        footer={
          <button
            type="submit"
            form="receivable-editor-form"
            disabled={saving}
            className="btn-primary w-full min-h-[46px] rounded-2xl px-5 text-sm font-semibold disabled:opacity-60"
          >
            {saving ? 'Saving…' : editing ? 'Save Changes' : 'Save Entry'}
          </button>
        }
      >
        <form id="receivable-editor-form" onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Who owes you?
            </label>
            <input
              type="text"
              required
              maxLength={LIMITS.DISPLAY_NAME_MAX}
              placeholder="e.g. Marco, Jules, Mom"
              value={personName}
              onChange={(e) => setPersonName(e.target.value)}
              className="w-full min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3.5 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:outline-none focus:border-brand-ink"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              What was it for?
            </label>
            <input
              type="text"
              maxLength={LIMITS.MERCHANT_MAX}
              placeholder="e.g. Dinner split, Grab, tickets"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3.5 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:outline-none focus:border-brand-ink"
            />
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_118px] gap-2.5">
            <div className="min-w-0">
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Amount
              </label>
              <div className="flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3.5 focus-within:border-brand-ink">
                <span className="pointer-events-none shrink-0 tabular-nums text-sm text-[#738291] dark:text-[#8E8E9A]">
                  {(CURRENCIES.find((c) => c.code === itemCurrency)?.symbol ?? '₱').trim()}
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0.01"
                  max={LIMITS.AMOUNT_MAX}
                  required
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full min-w-0 min-h-[42px] bg-transparent text-sm font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:outline-none"
                />
              </div>
            </div>
            <div className="min-w-0">
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Currency
              </label>
              <CurrencyPicker
                value={itemCurrency}
                onChange={setItemCurrency}
                compactTrigger
                align="right"
                ariaLabel="Entry currency"
                className="px-2.5"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Date lent
              </label>
              <DatePicker
                value={date}
                onChange={setDate}
                placeholder="Select date"
              />
            </div>
            <div className="min-w-0">
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Expected back (optional)
              </label>
              <DatePicker
                value={dueDate}
                onChange={setDueDate}
                placeholder="No due date"
                clearable
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Note (optional)
            </label>
            <textarea
              rows={2}
              maxLength={LIMITS.NOTE_MAX}
              placeholder="e.g. Paying via GCash on payday"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full resize-none rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-elevated)] px-3.5 py-2.5 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:outline-none focus:border-brand-ink"
            />
          </div>

          {formError && (
            <p className="text-xs font-medium text-[#C84050] dark:text-[#F87D8A]">{formError}</p>
          )}
        </form>
      </SheetModal>

      {/* 1-Tap Mark Settled Modal */}
      <SheetModal
        open={Boolean(settlingItem)}
        onClose={() => setSettlingItem(null)}
        title="Mark as Settled"
        mobileLayout="dialog"
        maxWidthClass="sm:max-w-md"
        subtitle={
          settlingItem
            ? `${settlingItem.personName} · ${formatCurrency(settlingItem.amount, settlingItem.currency, {masked: privacyMode})}`
            : undefined
        }
        footer={
          settlingItem ? (
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSettlingItem(null)}
                className="min-h-[44px] rounded-2xl px-4 text-xs sm:text-sm font-medium text-[#5A6978] dark:text-[#9AA8B6]"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="receivable-settle-form"
                disabled={settling}
                className="btn-primary min-h-[44px] inline-flex items-center gap-1.5 rounded-2xl px-5 text-xs sm:text-sm font-semibold disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                {settling ? 'Settling…' : 'Confirm Paid'}
              </button>
            </div>
          ) : undefined
        }
      >
        {settlingItem && (
          <form id="receivable-settle-form" onSubmit={handleConfirmSettle} className="space-y-4">
            <div className="rounded-2xl bg-[#E9F7F1] dark:bg-[#132E24] border border-[#1F7A5A]/15 px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#1F7A5A] dark:text-[#4ADEA8]">
                  Reimbursement received
                </p>
                <p className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9] truncate">
                  {settlingItem.personName} · {settlingItem.description}
                </p>
              </div>
              <p className="text-base font-semibold tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8] shrink-0">
                <MoneyText
                  value={`+${formatCurrency(settlingItem.amount, settlingItem.currency, {
                    masked: privacyMode,
                  })}`}
                />
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Where did the money land?
              </label>
              <SelectDropdown
                ariaLabel="Deposit account for reimbursement"
                value={settleAccountId}
                onChange={setSettleAccountId}
                leadingIcon={<Wallet className="h-3.5 w-3.5 text-brand-ink" />}
                options={[
                  ...accounts.map((acc) => ({
                    value: acc.id,
                    label: acc.name,
                    sublabel: privacyMode
                      ? acc.currency
                      : formatCurrency(acc.balance, acc.currency),
                    icon: (
                      <AccountLogo
                        preset={acc.preset}
                        name={acc.name}
                        institution={acc.institution}
                        accountType={acc.accountType}
                        color={acc.color}
                        size="sm"
                      />
                    ),
                  })),
                  {
                    value: '',
                    label: 'No account (record settled only)',
                  },
                ]}
              />
            </div>

            <label className="flex items-center justify-between gap-3 rounded-2xl surface-recessed px-3.5 py-3 cursor-pointer">
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-medium text-[#111820] dark:text-[#F1F5F9]">
                  Log Reimbursement in Activity
                </p>
                <p className="text-[11px] text-[#5A6978] dark:text-[#8A99A8]">
                  Records an income entry today so your balance history stays accurate.
                </p>
              </div>
              <input
                type="checkbox"
                checked={logReimbursementTx}
                onChange={(e) => setLogReimbursementTx(e.target.checked)}
                className="h-4 w-4 rounded accent-[#5F5296] shrink-0"
              />
            </label>
          </form>
        )}
      </SheetModal>
    </div>
  );
};
