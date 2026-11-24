import React, {useMemo, useState} from 'react';
import {Edit3, Globe2, Plus, Trash2} from 'lucide-react';
import {SelectDropdown} from '../components/SelectDropdown';
import {SheetModal} from '../components/SheetModal';
import {useFinance} from '../context/FinanceContext';
import {formatCurrency, formatPercent} from '../lib/format';
import {getPairRate} from '../lib/fx';
import {buildCurrencyOptions} from '../lib/selectOptions';
import {LIMITS, type CurrencyCode, type ForexPosition} from '../types/finance';

export const ForexView: React.FC = () => {
  const {
    forexPositions,
    currency,
    privacyMode,
    fxRates,
    fxIsLive,
    convertToBase,
    saveForexPosition,
    deleteForexPosition,
  } = useFinance();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ForexPosition | null>(null);
  const [foreignCurrency, setForeignCurrency] = useState<CurrencyCode>('JPY');
  const [quoteCurrency, setQuoteCurrency] = useState<CurrencyCode>(currency);
  const [amount, setAmount] = useState('');
  const [entryRate, setEntryRate] = useState('');
  const [location, setLocation] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const enriched = useMemo(() => {
    return forexPositions.map((pos) => {
      const liveRate = getPairRate(pos.foreignCurrency, pos.quoteCurrency, fxRates);
      const costInQuote = pos.amount * pos.entryRate;
      const currentInQuote = pos.amount * liveRate;
      const pnlQuote = currentInQuote - costInQuote;
      const pnlPct = costInQuote > 0 ? (pnlQuote / costInQuote) * 100 : 0;
      const currentBase = convertToBase(pos.amount, pos.foreignCurrency);
      const pnlBase = convertToBase(pnlQuote, pos.quoteCurrency);
      return {...pos, liveRate, currentInQuote, pnlQuote, pnlPct, currentBase, pnlBase};
    });
  }, [forexPositions, fxRates, convertToBase]);

  const totals = useMemo(() => {
    const totalBaseValue = enriched.reduce((sum, r) => sum + r.currentBase, 0);
    const totalBasePnl = enriched.reduce((sum, r) => sum + r.pnlBase, 0);
    return {totalBaseValue, totalBasePnl};
  }, [enriched]);

  const openModal = (pos?: ForexPosition) => {
    if (pos) {
      setEditing(pos);
      setForeignCurrency(pos.foreignCurrency);
      setQuoteCurrency(pos.quoteCurrency);
      setAmount(String(pos.amount));
      setEntryRate(String(pos.entryRate));
      setLocation(pos.location);
      setNote(pos.note);
    } else {
      setEditing(null);
      const defaultForeign: CurrencyCode = currency === 'USD' ? 'JPY' : 'USD';
      setForeignCurrency(defaultForeign);
      setQuoteCurrency(currency);
      setAmount('');
      const rate = getPairRate(defaultForeign, currency, fxRates);
      setEntryRate(rate.toFixed(rate < 1 ? 4 : 2));
      setLocation('');
      setNote('');
    }
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmt = parseFloat(amount);
    const numRate = parseFloat(entryRate);
    if (!Number.isFinite(numAmt) || numAmt <= 0 || !Number.isFinite(numRate) || numRate <= 0) return;

    setSaving(true);
    try {
      await saveForexPosition(
        {
          foreignCurrency,
          quoteCurrency,
          amount: numAmt,
          entryRate: numRate,
          location: location.trim(),
          note: note.trim(),
        },
        editing?.id
      );
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="hidden lg:block text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-[#111820] dark:text-[#F1F5F9]">
            Forex Positions
          </h1>
          <p className="lg:mt-1 text-xs sm:text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
            Compare your foreign currency cash &amp; reserves against {fxIsLive ? 'live' : 'offline'}{' '}
            160+ world currency exchange rates{' '}
            <span className="text-[#57536E] dark:text-[#8A99A8]">(Rates by ExchangeRate-API)</span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => openModal()}
          className="btn-primary inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-1.5 rounded-2xl px-4 text-sm font-medium text-white transition"
        >
          <Plus className="h-4 w-4" />
          Add Position
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <div className="surface-hero rounded-[28px] p-4 sm:p-5 min-w-0">
          <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F]">
            Foreign Holdings ({currency})
          </p>
          <p className="mt-2 font-mono text-lg sm:text-3xl font-semibold tracking-[-0.025em] tabular-nums text-[#111820] dark:text-[#F1F5F9] truncate">
            {formatCurrency(totals.totalBaseValue, currency, {masked: privacyMode})}
          </p>
        </div>

        <div className="surface-card rounded-[24px] p-4 sm:p-5 min-w-0">
          <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F]">
            Unrealized FX P&L
          </p>
          <p
            className={`mt-2 font-mono text-lg sm:text-3xl font-semibold tracking-[-0.02em] tabular-nums truncate ${
              totals.totalBasePnl >= 0
                ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                : 'text-[#C84050] dark:text-[#F87D8A]'
            }`}
          >
            {totals.totalBasePnl >= 0 ? '+' : ''}
            {formatCurrency(totals.totalBasePnl, currency, {masked: privacyMode})}
          </p>
        </div>
      </div>

      {enriched.length === 0 ? (
        <div className="surface-card rounded-[28px] p-10 text-center">
          <div className="icon-squircle mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F3F0FF] dark:bg-[#221B3D] text-[#5B3FD1] dark:text-[#A78BFA]">
            <Globe2 className="h-5 w-5" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
            No forex holdings tracked
          </h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
            Track travel cash (JPY, SGD, USD, EUR) or multi-currency accounts and watch real-time conversion P&L.
          </p>
          <button
            type="button"
            onClick={() => openModal()}
            className="btn-primary mt-5 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl px-5 text-sm font-medium text-white transition"
          >
            <Plus className="h-4 w-4" />
            Add Position
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {enriched.map((row) => (
            <div
              key={row.id}
              className="surface-card rounded-[28px] p-4 sm:p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
                    {row.foreignCurrency} / {row.quoteCurrency}
                  </h3>
                  <p className="text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                    {row.location || 'Cash Reserve'} · Entry {row.entryRate.toFixed(row.entryRate < 1 ? 4 : 2)} · Live{' '}
                    {row.liveRate.toFixed(row.liveRate < 1 ? 4 : 2)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openModal(row)}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] transition"
                  aria-label={`Edit ${row.foreignCurrency}`}
                >
                  <Edit3 className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 flex items-baseline justify-between gap-2">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-[#738291] dark:text-[#6E7E8F]">Holding</p>
                  <p className="font-mono text-2xl font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                    {formatCurrency(row.amount, row.foreignCurrency, {masked: privacyMode})}
                  </p>
                  <p className="font-mono text-xs tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                    Now {formatCurrency(row.currentInQuote, row.quoteCurrency, {masked: privacyMode})}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] uppercase tracking-wider text-[#738291] dark:text-[#6E7E8F]">FX P&L</p>
                  <p
                    className={`font-mono text-base font-semibold tabular-nums ${
                      row.pnlQuote >= 0
                        ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                        : 'text-[#C84050] dark:text-[#F87D8A]'
                    }`}
                  >
                    {row.pnlQuote >= 0 ? '+' : ''}
                    {formatCurrency(row.pnlQuote, row.quoteCurrency, {masked: privacyMode})}
                  </p>
                  <p className="font-mono text-xs tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                    {formatPercent(row.pnlPct, true)}
                  </p>
                </div>
              </div>

              {row.note && (
                <p className="mt-3 pt-2.5 border-t border-[#111820]/[0.06] dark:border-white/[0.06] text-xs text-[#738291] dark:text-[#6E7E8F]">
                  {row.note}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      <SheetModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Forex Position' : 'Add Forex Position'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Foreign Currency Held
              </label>
              <SelectDropdown
                ariaLabel="Foreign Currency Held"
                value={foreignCurrency}
                onChange={(val) => {
                  const next = val as CurrencyCode;
                  setForeignCurrency(next);
                  if (!editing) {
                    const rate = getPairRate(next, quoteCurrency, fxRates);
                    setEntryRate(rate.toFixed(rate < 1 ? 4 : 2));
                  }
                }}
                options={buildCurrencyOptions(false)}
                searchPlaceholder="Search currency…"
                className="font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Quote Currency
              </label>
              <SelectDropdown
                ariaLabel="Quote Currency"
                value={quoteCurrency}
                onChange={(val) => {
                  const next = val as CurrencyCode;
                  setQuoteCurrency(next);
                  if (!editing) {
                    const rate = getPairRate(foreignCurrency, next, fxRates);
                    setEntryRate(rate.toFixed(rate < 1 ? 4 : 2));
                  }
                }}
                options={buildCurrencyOptions(true)}
                align="right"
                menuMinWidth={240}
                searchPlaceholder="Search currency…"
                className="font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Amount ({foreignCurrency})
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 50000"
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 font-mono text-base tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Entry Rate (1 {foreignCurrency} → {quoteCurrency})
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0.000001"
                required
                value={entryRate}
                onChange={(e) => setEntryRate(e.target.value)}
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 font-mono text-base tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Where Stored
              </label>
              <input
                type="text"
                maxLength={LIMITS.INSTITUTION_MAX}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Travel Envelope, Wise"
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
              />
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
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
              />
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            {editing && (
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  setSaving(true);
                  await deleteForexPosition(editing.id);
                  setSaving(false);
                  setModalOpen(false);
                }}
                className="inline-flex min-h-[46px] items-center gap-1.5 rounded-2xl border border-[#F0D3D7] dark:border-[#4D262C] px-4 text-sm font-medium text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FCEEEF] dark:hover:bg-[#3A1E24] transition"
              >
                <Trash2 className="h-4 w-4" />
                Delete
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="btn-primary flex-1 min-h-[46px] rounded-2xl px-5 text-sm font-medium text-white disabled:opacity-60 transition"
            >
              {saving ? 'Saving…' : editing ? 'Save Position' : 'Add Position'}
            </button>
          </div>
        </form>
      </SheetModal>
    </div>
  );
};
