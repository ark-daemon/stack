import React, { useMemo, useState } from 'react';
import { Globe, Plus, RefreshCw, Trash2 } from 'lucide-react';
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
import type { CurrencyCode, ForexPosition } from '../db';
import { valueForexPosition } from '../domain/modules';
import {
  createForexPosition,
  deleteForexPosition,
  updateForexPosition,
} from '../domain/moduleStore';
import { convertCurrency } from '../services/fx';
import { cn, formatCurrency, SUPPORTED_CURRENCIES } from '../lib/utils';

interface ForexViewProps {
  positions: ForexPosition[];
  displayCurrency: CurrencyCode;
  usdToPhp: number;
  onRefreshFx: () => void;
  autoOpenAdd?: boolean;
  onConsumedAutoOpen?: () => void;
}

export const ForexView: React.FC<ForexViewProps> = ({
  positions,
  displayCurrency,
  usdToPhp,
  onRefreshFx,
  autoOpenAdd = false,
  onConsumedAutoOpen,
}) => {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [currency, setCurrency] = useState<string>('USD');
  const [baseCurrency, setBaseCurrency] = useState<string>(displayCurrency || 'PHP');
  const [amount, setAmount] = useState<number | null>(1000);
  const [entryRate, setEntryRate] = useState<number | null>(() =>
    Math.round(convertCurrency(1, 'USD', displayCurrency || 'PHP', usdToPhp) * 100) / 100
  );
  const [label, setLabel] = useState('');

  const isFormOpen = showForm || autoOpenAdd;

  const currencyItems = useMemo(
    () =>
      SUPPORTED_CURRENCIES.filter((c) => c.code !== 'USDT').map((c) => ({
        value: c.code,
        label: `${c.code} — ${c.name}`,
      })),
    []
  );

  const valuedRows = useMemo(() => {
    return positions.map((pos) => {
      const liveRate = convertCurrency(
        1,
        pos.currency,
        pos.baseCurrency,
        usdToPhp
      );
      const valuation = valueForexPosition(pos, liveRate);
      const displayValue = convertCurrency(
        pos.amount,
        pos.currency,
        displayCurrency,
        usdToPhp
      );
      const displayCost = convertCurrency(
        valuation.costBase,
        pos.baseCurrency,
        displayCurrency,
        usdToPhp
      );
      const displayGain = displayValue - displayCost;
      return {
        pos,
        valuation,
        displayValue,
        displayCost,
        displayGain,
      };
    });
  }, [positions, displayCurrency, usdToPhp]);

  const summary = useMemo(() => {
    const totalValue = valuedRows.reduce((s, r) => s + r.displayValue, 0);
    const totalCost = valuedRows.reduce((s, r) => s + r.displayCost, 0);
    const totalGain = totalValue - totalCost;
    const totalGainPct = totalCost > 0 ? (totalGain / totalCost) * 100 : 0;
    return { totalValue, totalCost, totalGain, totalGainPct };
  }, [valuedRows]);

  const resetForm = () => {
    setEditingId(null);
    setCurrency('USD');
    setBaseCurrency(displayCurrency || 'PHP');
    setAmount(1000);
    setEntryRate(
      Math.round(convertCurrency(1, 'USD', displayCurrency || 'PHP', usdToPhp) * 100) / 100
    );
    setLabel('');
    setShowForm(false);
    onConsumedAutoOpen?.();
  };

  const handleCurrencyPick = (nextCurr: string) => {
    setCurrency(nextCurr);
    if (!editingId) {
      const rate = convertCurrency(1, nextCurr, baseCurrency, usdToPhp);
      setEntryRate(Math.round(rate * 10000) / 10000);
    }
  };

  const startEdit = (pos: ForexPosition) => {
    setEditingId(pos.id);
    setCurrency(pos.currency);
    setBaseCurrency(pos.baseCurrency);
    setAmount(pos.amount);
    setEntryRate(pos.entryRate);
    setLabel(pos.label || '');
    setShowForm(true);
    onConsumedAutoOpen?.();
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || amount <= 0 || !entryRate || entryRate <= 0) {
      toast.error('Enter positive units held and entry rate.');
      return;
    }
    try {
      if (editingId) {
        await updateForexPosition(editingId, {
          currency,
          baseCurrency,
          amount,
          entryRate,
          label: label.trim() || undefined,
        });
        toast.success(`Updated ${currency} position`);
      } else {
        await createForexPosition({
          currency,
          baseCurrency,
          amount,
          entryRate,
          label,
        });
        toast.success(`Added ${currency} position to Forex`);
      }
      resetForm();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save position');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Forex Positions
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
            Track foreign currency holdings, entry exchange rates, and live unrealized gain or loss.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <SdkButton
            type="button"
            onClick={onRefreshFx}
            className="h-9 px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            <span className="tabular-nums font-medium">1 USD = {usdToPhp.toFixed(2)} PHP</span>
          </SdkButton>

          <SdkButton
            type="button"
            onClick={() => {
              if (isFormOpen) {
                resetForm();
              } else {
                setEditingId(null);
                setShowForm(true);
              }
            }}
            className="h-9 px-3.5 rounded-lg bg-[var(--brand-primary)] text-[var(--ui-primary-foreground)] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[var(--brand-primary-hover)]"
          >
            <Plus className="size-4" aria-hidden="true" />
            <span>{isFormOpen ? 'Close Forex Form' : 'Add Currency Position'}</span>
          </SdkButton>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="apple-glass-card grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--border-subtle)]">
        <div className="p-5 space-y-1">
          <div className="text-xs font-medium text-[var(--text-muted)]">Market Value</div>
          <div className="text-2xl font-bold text-[var(--text-primary)] tabular-nums">
            {formatCurrency(summary.totalValue, displayCurrency)}
          </div>
          <div className="text-xs text-[var(--text-muted)]">
            {positions.length} active currency position{positions.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="p-5 space-y-1">
          <div className="text-xs font-medium text-[var(--text-muted)]">Cost Basis</div>
          <div className="text-2xl font-bold text-[var(--text-primary)] tabular-nums">
            {formatCurrency(summary.totalCost, displayCurrency)}
          </div>
          <div className="text-xs text-[var(--text-muted)]">
            At your recorded entry rates
          </div>
        </div>

        <div className="p-5 space-y-1">
          <div className="text-xs font-medium text-[var(--text-muted)]">Unrealized Gain / Loss</div>
          <div
            className={cn(
              'text-2xl font-bold tabular-nums',
              summary.totalGain >= 0
                ? 'text-[var(--income-emerald)]'
                : 'text-[var(--debt-rose)]'
            )}
          >
            {formatCurrency(summary.totalGain, displayCurrency, { showSign: true })}
          </div>
          <div className="text-xs text-[var(--text-muted)] tabular-nums">
            {summary.totalGain >= 0 ? '+' : ''}
            {summary.totalGainPct.toFixed(2)}% vs. entry cost
          </div>
        </div>
      </div>

      {isFormOpen && (
        <form onSubmit={handleSave} className="apple-glass-card p-5 space-y-4">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            {editingId ? 'Edit Forex Position' : 'New Forex Position'}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-secondary)]">
                Held Currency
              </FieldLabel>
              <Select
                value={currency}
                onValueChange={(v) => v && handleCurrencyPick(v)}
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

            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-secondary)]">
                Units Held
              </FieldLabel>
              <NumberInput
                value={amount}
                onValueChange={setAmount}
                min={0.01}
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
                Entry Rate (per 1 {currency})
              </FieldLabel>
              <NumberInput
                value={entryRate}
                onValueChange={setEntryRate}
                min={0.0001}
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
                Base Currency
              </FieldLabel>
              <Select
                value={baseCurrency}
                onValueChange={(v) => v && setBaseCurrency(v)}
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

            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-secondary)]">
                Where Held (Optional)
              </FieldLabel>
              <SdkInput
                value={label}
                onValueChange={setLabel}
                placeholder="e.g. Wise, BDO USD"
                className="w-full h-9 px-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
              />
            </Field>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <SdkButton
              type="button"
              onClick={resetForm}
              className="h-9 px-3.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)]"
            >
              Cancel Forex
            </SdkButton>
            <SdkButton
              type="submit"
              className="h-9 px-4 rounded-lg bg-[var(--text-primary)] text-[var(--bg-surface)] text-xs font-semibold"
            >
              {editingId ? 'Save Position Changes' : 'Save Currency Position'}
            </SdkButton>
          </div>
        </form>
      )}

      {positions.length === 0 ? (
        <div className="apple-glass-card p-8 text-center space-y-3">
          <div className="size-11 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] flex items-center justify-center mx-auto">
            <Globe className="size-5" aria-hidden="true" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              No forex positions tracked yet
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Log USD, SGD, JPY, EUR, or other foreign currency reserves with your
              entry rate to watch live FX value and gain or loss.
            </p>
          </div>
          {!isFormOpen && (
            <SdkButton
              type="button"
              onClick={() => setShowForm(true)}
              className="h-9 px-4 rounded-lg bg-[var(--brand-primary)] text-[var(--ui-primary-foreground)] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="size-4" aria-hidden="true" />
              <span>Add First Currency Position</span>
            </SdkButton>
          )}
        </div>
      ) : (
        <div className="apple-glass-card overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)]">
                <th className="py-3 px-4 text-xs font-medium text-[var(--text-muted)]">Currency</th>
                <th className="py-3 px-4 text-xs font-medium text-[var(--text-muted)] text-right">Units</th>
                <th className="py-3 px-4 text-xs font-medium text-[var(--text-muted)] text-right">Entry Rate</th>
                <th className="py-3 px-4 text-xs font-medium text-[var(--text-muted)] text-right">Live Rate</th>
                <th className="py-3 px-4 text-xs font-medium text-[var(--text-muted)] text-right">Value ({displayCurrency})</th>
                <th className="py-3 px-4 text-xs font-medium text-[var(--text-muted)] text-right">P&amp;L</th>
                <th className="py-3 px-4 text-xs font-medium text-[var(--text-muted)] text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
              {valuedRows.map(({ pos, valuation, displayValue, displayGain }) => (
                <tr key={pos.id} className="hover:bg-[var(--bg-elevated)]/60">
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-[var(--text-primary)]">
                      {pos.currency} / {pos.baseCurrency}
                    </div>
                    {pos.label && (
                      <div className="text-xs text-[var(--text-muted)]">
                        {pos.label}
                      </div>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-right tabular-nums font-medium">
                    {formatCurrency(pos.amount, pos.currency)}
                  </td>
                  <td className="py-3.5 px-4 text-right tabular-nums text-xs text-[var(--text-secondary)]">
                    {pos.entryRate.toFixed(4)}
                  </td>
                  <td className="py-3.5 px-4 text-right tabular-nums text-xs text-[var(--text-primary)]">
                    {valuation.currentRate.toFixed(4)}
                  </td>
                  <td className="py-3.5 px-4 text-right tabular-nums font-semibold">
                    {formatCurrency(displayValue, displayCurrency)}
                  </td>
                  <td
                    className={cn(
                      'py-3.5 px-4 text-right tabular-nums font-semibold',
                      displayGain >= 0
                        ? 'text-[var(--income-emerald)]'
                        : 'text-[var(--debt-rose)]'
                    )}
                  >
                    <div>
                      {formatCurrency(displayGain, displayCurrency, { showSign: true })}
                    </div>
                    <div className="text-[11px] font-medium">
                      {valuation.gainPct >= 0 ? '+' : ''}
                      {valuation.gainPct.toFixed(2)}%
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <SdkButton
                        type="button"
                        onClick={() => startEdit(pos)}
                        className="h-7 px-2 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)]"
                      >
                        Edit {pos.currency}
                      </SdkButton>
                      <AlertDialog>
                        <AlertDialogTrigger
                          aria-label={`Delete ${pos.currency} position`}
                          className="h-7 px-2 rounded-md text-xs text-[var(--debt-rose)] hover:bg-[var(--debt-rose-bg)] inline-flex items-center"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </AlertDialogTrigger>
                        <AlertDialogBackdrop />
                        <AlertDialogContent className="p-5 max-w-sm">
                          <AlertDialogTitle>
                            Remove {pos.currency} position?
                          </AlertDialogTitle>
                          <AlertDialogDescription>
                            Deletes this {formatCurrency(pos.amount, pos.currency)}{' '}
                            position from Forex.
                          </AlertDialogDescription>
                          <div className="mt-4 flex justify-end gap-2">
                            <AlertDialogClose className="h-8 px-3 rounded-lg bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)]">
                              Keep Position
                            </AlertDialogClose>
                            <AlertDialogClose
                              value="confirm"
                              data-agent-confirm={`Deletes forex position ${pos.currency}`}
                              action={() => {
                                void deleteForexPosition(pos.id);
                                toast.success(`Removed ${pos.currency} position`);
                              }}
                              className="h-8 px-3.5 rounded-lg bg-[var(--debt-rose)] text-white text-xs font-semibold"
                            >
                              Delete {pos.currency}
                            </AlertDialogClose>
                          </div>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
