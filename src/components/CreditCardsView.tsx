import React, { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { CreditCard as CreditCardIcon, Plus, Receipt, Trash2, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@ui-sdk/react/alert-dialog';
import { Button as SdkButton } from '@ui-sdk/react/button';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import { Input as SdkInput } from '@ui-sdk/react/input';
import {
  NumberInput,
  NumberInputControl,
  NumberInputGroup,
} from '@ui-sdk/react/number-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select';
import type { Account, CreditCard, CurrencyCode } from '../db';
import { creditUtilization, nextDateForDay } from '../domain/modules';
import {
  createCreditCard,
  deleteCreditCard,
  payCreditCardStatement,
  recordCreditCardCharge,
  updateCreditCard,
} from '../domain/moduleStore';
import { convertCurrency } from '../services/fx';
import { cn, formatCurrency, SUPPORTED_CURRENCIES } from '../lib/utils';

interface CreditCardsViewProps {
  cards: CreditCard[];
  accounts: Account[];
  displayCurrency: CurrencyCode;
  usdToPhp: number;
  autoOpenAdd?: boolean;
  onConsumedAutoOpen?: () => void;
}

export const CreditCardsView: React.FC<CreditCardsViewProps> = ({
  cards,
  accounts,
  displayCurrency,
  usdToPhp,
  autoOpenAdd = false,
  onConsumedAutoOpen,
}) => {
  const paymentAccounts = useMemo(
    () =>
      accounts.filter(
        (a) => !a.isPocket && (a.type === 'bank' || a.type === 'wallet' || a.type === 'cash')
      ),
    [accounts]
  );

  const [showAddForm, setShowAddForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [issuer, setIssuer] = useState('');
  const [currency, setCurrency] = useState<string>('PHP');
  const [limitVal, setLimitVal] = useState<number | null>(50000);
  const [balanceVal, setBalanceVal] = useState<number | null>(0);
  const [statementDay, setStatementDay] = useState<number | null>(2);
  const [dueDay, setDueDay] = useState<number | null>(22);

  // Action drawers: charge or pay
  const [activeAction, setActiveAction] = useState<{
    cardId: string;
    kind: 'charge' | 'pay';
  } | null>(null);
  const [actionAmount, setActionAmount] = useState<number | null>(null);
  const [payAccountId, setPayAccountId] = useState<string>('');

  const isFormOpen = showAddForm || autoOpenAdd;
  const effectivePayAccountId = payAccountId || paymentAccounts[0]?.id || '';

  const currencyItems = useMemo(
    () =>
      SUPPORTED_CURRENCIES.slice(0, 10).map((c) => ({
        value: c.code,
        label: `${c.code} (${c.symbol.trim()})`,
      })),
    []
  );

  const payAccountItems = useMemo(
    () =>
      paymentAccounts.map((a) => ({
        value: a.id,
        label: `${a.name} (${formatCurrency(a.balance, a.currency)})`,
      })),
    [paymentAccounts]
  );

  const totals = useMemo(() => {
    let totalOwed = 0;
    let totalLimit = 0;
    let soonestCard: { card: CreditCard; dueDate: Date } | null = null;

    for (const card of cards) {
      totalOwed += convertCurrency(
        Math.max(0, card.statementBalance),
        card.currency,
        displayCurrency,
        usdToPhp
      );
      totalLimit += convertCurrency(
        Math.max(0, card.creditLimit),
        card.currency,
        displayCurrency,
        usdToPhp
      );
      if (card.statementBalance > 0) {
        const d = nextDateForDay(card.dueDay);
        if (!soonestCard || d.getTime() < soonestCard.dueDate.getTime()) {
          soonestCard = { card, dueDate: d };
        }
      }
    }

    const overallUtil =
      totalLimit > 0 ? Math.round((totalOwed / totalLimit) * 100) : 0;

    return { totalOwed, totalLimit, overallUtil, soonestCard };
  }, [cards, displayCurrency, usdToPhp]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setIssuer('');
    setCurrency(displayCurrency || 'PHP');
    setLimitVal(50000);
    setBalanceVal(0);
    setStatementDay(2);
    setDueDay(22);
    setShowAddForm(false);
    onConsumedAutoOpen?.();
  };

  const startEdit = (card: CreditCard) => {
    setEditingId(card.id);
    setName(card.name);
    setIssuer(card.issuer || '');
    setCurrency(card.currency);
    setLimitVal(card.creditLimit);
    setBalanceVal(card.statementBalance);
    setStatementDay(card.statementDay);
    setDueDay(card.dueDay);
    setShowAddForm(true);
    onConsumedAutoOpen?.();
  };

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !limitVal || limitVal <= 0) {
      toast.error('Enter a card name and a credit limit greater than zero.');
      return;
    }
    try {
      if (editingId) {
        await updateCreditCard(editingId, {
          name: name.trim(),
          issuer: issuer.trim() || undefined,
          currency,
          creditLimit: limitVal,
          statementBalance: balanceVal ?? 0,
          statementDay: statementDay ?? 1,
          dueDay: dueDay ?? 22,
        });
        toast.success(`Updated ${name.trim()}`);
      } else {
        await createCreditCard({
          name: name.trim(),
          issuer,
          currency,
          creditLimit: limitVal,
          statementBalance: balanceVal ?? 0,
          statementDay: statementDay ?? 1,
          dueDay: dueDay ?? 22,
        });
        toast.success(`Added ${name.trim()} to Credit Cards`);
      }
      resetForm();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save card');
    }
  };

  const handleConfirmAction = async (card: CreditCard) => {
    if (!activeAction || !actionAmount || actionAmount <= 0) {
      toast.error('Enter an amount greater than zero.');
      return;
    }
    try {
      if (activeAction.kind === 'charge') {
        await recordCreditCardCharge(card.id, actionAmount);
        toast.success(
          `Added ${formatCurrency(actionAmount, card.currency)} charge to ${card.name}`
        );
      } else {
        if (!effectivePayAccountId) {
          toast.error('Choose an account to pay from.');
          return;
        }
        await payCreditCardStatement({
          cardId: card.id,
          amount: actionAmount,
          paymentAccountId: effectivePayAccountId,
          usdToPhpRate: usdToPhp,
        });
        toast.success(
          `Recorded ${formatCurrency(actionAmount, card.currency)} payment for ${card.name}`
        );
      }
      setActiveAction(null);
      setActionAmount(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Credit Cards
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
            Track credit limits, statement balances, utilization, and monthly due dates.
          </p>
        </div>

        <SdkButton
          type="button"
          onClick={() => {
            if (isFormOpen) {
              resetForm();
            } else {
              setEditingId(null);
              setShowAddForm(true);
            }
          }}
          className="h-9 px-3.5 rounded-lg bg-[var(--brand-primary)] text-[var(--ui-primary-foreground)] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[var(--brand-primary-hover)]"
        >
          <Plus className="size-4" aria-hidden="true" />
          <span>{isFormOpen ? 'Close Card Form' : 'Add Credit Card'}</span>
        </SdkButton>
      </div>

      {/* Unified Summary Strip */}
      <div className="apple-glass-card grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--border-subtle)]">
        <div className="p-5 space-y-1">
          <div className="text-xs font-medium text-[var(--text-muted)]">Total Statement Balance</div>
          <div className="text-2xl font-bold text-[var(--debt-rose)] tabular-nums">
            {formatCurrency(totals.totalOwed, displayCurrency)}
          </div>
          <div className="text-xs text-[var(--text-muted)]">
            {cards.length} tracked card{cards.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="p-5 space-y-1">
          <div className="text-xs font-medium text-[var(--text-muted)]">Combined Credit Limit</div>
          <div className="text-2xl font-bold text-[var(--text-primary)] tabular-nums">
            {formatCurrency(totals.totalLimit, displayCurrency)}
          </div>
          <div className="text-xs text-[var(--text-muted)] tabular-nums">
            {totals.overallUtil}% overall utilization
          </div>
        </div>

        <div className="p-5 space-y-1">
          <div className="text-xs font-medium text-[var(--text-muted)]">Next Payment Cutoff</div>
          {totals.soonestCard ? (
            <>
              <div className="text-2xl font-bold text-[var(--text-primary)] tabular-nums">
                {format(totals.soonestCard.dueDate, 'MMM d')}
              </div>
              <div className="text-xs text-[var(--brand-text)] font-medium truncate">
                {totals.soonestCard.card.name} ·{' '}
                {formatCurrency(
                  totals.soonestCard.card.statementBalance,
                  totals.soonestCard.card.currency
                )}
              </div>
            </>
          ) : (
            <>
              <div className="text-2xl font-bold text-[var(--income-emerald)]">
                Clear
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                No unpaid statement balances
              </div>
            </>
          )}
        </div>
      </div>

      {/* Inline Add / Edit Card Form */}
      {isFormOpen && (
        <form onSubmit={handleSaveCard} className="apple-glass-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              {editingId ? 'Edit Credit Card' : 'New Credit Card'}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-secondary)]">
                Card Name
              </FieldLabel>
              <SdkInput
                value={name}
                onValueChange={setName}
                placeholder="e.g. BPI Amore Visa"
                className="w-full h-9 px-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                required
              />
            </Field>

            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-secondary)]">
                Bank or Issuer
              </FieldLabel>
              <SdkInput
                value={issuer}
                onValueChange={setIssuer}
                placeholder="e.g. BPI, UnionBank, Citi"
                className="w-full h-9 px-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
              />
            </Field>

            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-secondary)]">
                Card Currency
              </FieldLabel>
              <Select
                value={currency}
                onValueChange={(v) => v && setCurrency(v)}
                items={currencyItems}
              >
                <SelectTrigger className="w-full h-9 px-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {currencyItems.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      <SelectItemIndicator />
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-secondary)]">
                Credit Limit
              </FieldLabel>
              <NumberInput
                value={limitVal}
                onValueChange={setLimitVal}
                min={1}
                step={0.01}
                inputMode="decimal"
              >
                <NumberInputGroup className="w-full h-9 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] px-2.5">
                  <NumberInputControl className="w-full text-sm tabular-nums bg-transparent outline-none" />
                </NumberInputGroup>
              </NumberInput>
            </Field>

            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-secondary)]">
                Current Statement
              </FieldLabel>
              <NumberInput
                value={balanceVal}
                onValueChange={setBalanceVal}
                min={0}
                step={0.01}
                inputMode="decimal"
              >
                <NumberInputGroup className="w-full h-9 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] px-2.5">
                  <NumberInputControl className="w-full text-sm tabular-nums bg-transparent outline-none" />
                </NumberInputGroup>
              </NumberInput>
            </Field>

            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-secondary)]">
                Statement Day
              </FieldLabel>
              <NumberInput
                value={statementDay}
                onValueChange={setStatementDay}
                min={1}
                max={31}
                step={1}
                inputMode="numeric"
              >
                <NumberInputGroup className="w-full h-9 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] px-2.5">
                  <NumberInputControl className="w-full text-sm tabular-nums bg-transparent outline-none" />
                </NumberInputGroup>
              </NumberInput>
            </Field>

            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-secondary)]">
                Due Day
              </FieldLabel>
              <NumberInput
                value={dueDay}
                onValueChange={setDueDay}
                min={1}
                max={31}
                step={1}
                inputMode="numeric"
              >
                <NumberInputGroup className="w-full h-9 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] px-2.5">
                  <NumberInputControl className="w-full text-sm tabular-nums bg-transparent outline-none" />
                </NumberInputGroup>
              </NumberInput>
            </Field>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <SdkButton
              type="button"
              onClick={resetForm}
              className="h-9 px-3.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)]"
            >
              Cancel Card
            </SdkButton>
            <SdkButton
              type="submit"
              className="h-9 px-4 rounded-lg bg-[var(--text-primary)] text-[var(--bg-surface)] text-xs font-semibold"
            >
              {editingId ? 'Save Card Changes' : 'Save Credit Card'}
            </SdkButton>
          </div>
        </form>
      )}

      {/* Cards List or Empty State */}
      {cards.length === 0 ? (
        <div className="apple-glass-card p-8 text-center space-y-3">
          <div className="size-11 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] flex items-center justify-center mx-auto">
            <CreditCardIcon className="size-5" aria-hidden="true" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              No credit cards tracked yet
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Add your first credit card to watch credit utilization, statement
              balances, and upcoming due dates.
            </p>
          </div>
          {!isFormOpen && (
            <SdkButton
              type="button"
              onClick={() => setShowAddForm(true)}
              className="h-9 px-4 rounded-lg bg-[var(--brand-primary)] text-[var(--ui-primary-foreground)] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="size-4" aria-hidden="true" />
              <span>Add First Credit Card</span>
            </SdkButton>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {cards.map((card) => {
            const util = creditUtilization(card);
            const available = Math.max(0, card.creditLimit - card.statementBalance);
            const nextDue = nextDateForDay(card.dueDay);
            const isActionOpen = activeAction?.cardId === card.id;

            return (
              <div key={card.id} className="apple-glass-card p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-semibold text-[var(--text-primary)]">
                        {card.name}
                      </h2>
                      <span className="tabular-nums text-xs px-2 py-0.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                        {card.currency}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      {card.issuer ? `${card.issuer} · ` : ''}Statement day {card.statementDay} · Due {format(nextDue, 'MMM d')}
                    </p>
                  </div>

                  <div className="text-right">
                    <div className="text-lg font-bold tabular-nums text-[var(--text-primary)]">
                      {formatCurrency(card.statementBalance, card.currency)}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] tabular-nums">
                      of {formatCurrency(card.creditLimit, card.currency)} limit
                    </div>
                  </div>
                </div>

                {/* Utilization Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="text-[var(--text-muted)]">
                      Utilization {util}%
                    </span>
                    <span className="text-[var(--text-secondary)] font-medium">
                      {formatCurrency(available, card.currency)} available
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--surface-container)] overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all',
                        util >= 80
                          ? 'bg-[var(--debt-rose)]'
                          : util >= 50
                            ? 'bg-[var(--brand-primary)]'
                            : 'bg-[var(--text-primary)]'
                      )}
                      style={{ width: `${Math.min(100, util)}%` }}
                    />
                  </div>
                </div>

                {/* Inline Pay / Charge Panel */}
                {isActionOpen && (
                  <div className="p-3.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-3">
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      {activeAction.kind === 'pay'
                        ? `Pay ${card.name}`
                        : `Log Charge on ${card.name}`}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <Field>
                        <FieldLabel className="text-[11px] font-medium text-[var(--text-secondary)]">
                          {activeAction.kind === 'pay'
                            ? `Payment amount (${card.name})`
                            : `Charge amount (${card.name})`}
                        </FieldLabel>
                        <NumberInput
                          value={actionAmount}
                          onValueChange={setActionAmount}
                          min={0.01}
                          step={0.01}
                          inputMode="decimal"
                        >
                          <NumberInputGroup className="w-full h-8 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2.5">
                            <NumberInputControl className="w-full text-xs tabular-nums bg-transparent outline-none" />
                          </NumberInputGroup>
                        </NumberInput>
                      </Field>

                      {activeAction.kind === 'pay' && (
                        <Field>
                          <FieldLabel className="text-[11px] font-medium text-[var(--text-secondary)]">
                            Pay from account ({card.name})
                          </FieldLabel>
                          <Select
                            value={effectivePayAccountId}
                            onValueChange={(v) => v && setPayAccountId(v)}
                            items={payAccountItems}
                          >
                            <SelectTrigger className="w-full h-8 px-2.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {payAccountItems.map((item) => (
                                <SelectItem key={item.value} value={item.value}>
                                  <SelectItemIndicator />
                                  {item.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </Field>
                      )}
                    </div>
                    <div className="flex justify-end gap-2">
                      <SdkButton
                        type="button"
                        onClick={() => {
                          setActiveAction(null);
                          setActionAmount(null);
                        }}
                        className="h-7 px-2.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Cancel
                      </SdkButton>
                      <SdkButton
                        type="button"
                        onClick={() => void handleConfirmAction(card)}
                        className="h-7 px-3 rounded-md bg-[var(--brand-primary)] text-[var(--ui-primary-foreground)] text-xs font-semibold"
                      >
                        {activeAction.kind === 'pay'
                          ? `Confirm Payment (${card.name})`
                          : `Confirm Charge (${card.name})`}
                      </SdkButton>
                    </div>
                  </div>
                )}

                {/* Card Footer Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]">
                  <div className="flex items-center gap-2">
                    <SdkButton
                      type="button"
                      onClick={() => {
                        setActiveAction({ cardId: card.id, kind: 'pay' });
                        setActionAmount(card.statementBalance > 0 ? card.statementBalance : null);
                      }}
                      className="h-8 px-2.5 rounded-md bg-[var(--text-primary)] text-[var(--bg-surface)] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Wallet className="size-3.5" aria-hidden="true" />
                      <span>Pay {card.name}</span>
                    </SdkButton>

                    <SdkButton
                      type="button"
                      onClick={() => {
                        setActiveAction({ cardId: card.id, kind: 'charge' });
                        setActionAmount(null);
                      }}
                      className="h-8 px-2.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5"
                    >
                      <Receipt className="size-3.5" aria-hidden="true" />
                      <span>Charge {card.name}</span>
                    </SdkButton>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <SdkButton
                      type="button"
                      onClick={() => startEdit(card)}
                      className="h-8 px-2.5 rounded-md bg-transparent text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
                    >
                      Edit {card.name}
                    </SdkButton>

                    <AlertDialog>
                      <AlertDialogTrigger
                        aria-label={`Delete ${card.name}`}
                        className="h-8 px-2 rounded-md text-xs text-[var(--debt-rose)] hover:bg-[var(--debt-rose-bg)] inline-flex items-center"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </AlertDialogTrigger>
                      <AlertDialogBackdrop />
                      <AlertDialogContent className="p-5 max-w-sm">
                        <AlertDialogTitle>Delete {card.name}?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Removes this card from Credit Cards. Past payment
                          transactions stay in your ledger.
                        </AlertDialogDescription>
                        <div className="mt-4 flex justify-end gap-2">
                          <AlertDialogClose className="h-8 px-3 rounded-lg bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)]">
                            Keep Card
                          </AlertDialogClose>
                          <AlertDialogClose
                            value="confirm"
                            data-agent-confirm={`Deletes credit card ${card.name}`}
                            action={() => {
                              void deleteCreditCard(card.id);
                              toast.success(`Removed ${card.name}`);
                            }}
                            className="h-8 px-3.5 rounded-lg bg-[var(--debt-rose)] text-white text-xs font-semibold"
                          >
                            Remove {card.name}
                          </AlertDialogClose>
                        </div>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
