import React, {useMemo, useState} from 'react';
import {Edit3, Globe2, Plus, Trash2} from '../components/icons';
import {MoneyText} from '../components/MoneyText';
import {SelectDropdown} from '../components/SelectDropdown';
import {SheetModal} from '../components/SheetModal';
import {SpaceDropdown} from '../components/SpaceDropdown';
import {useFinance} from '../context/FinanceContext';
import {formatCurrency, formatFxRate, formatNumericInput, formatPercent, parseNumericInput} from '../lib/format';
import {getPairRate} from '../lib/fx';
import {buildCurrencyOptions} from '../lib/selectOptions';
import {CURRENCIES, LIMITS, type CurrencyCode, type ForexPosition} from '../types/finance';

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
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [foreignCurrency, setForeignCurrency] = useState<CurrencyCode>('JPY');
  const [quoteCurrency, setQuoteCurrency] = useState<CurrencyCode>(currency);
  const [amount, setAmount] = useState('');
  const [entryRate, setEntryRate] = useState('');
  const [location, setLocation] = useState('');
  const [fxScope, setFxScope] = useState<'mine' | 'together'>('mine');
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
    setConfirmDelete(false);
    if (pos) {
      setEditing(pos);
      setForeignCurrency(pos.foreignCurrency);
      setQuoteCurrency(pos.quoteCurrency);
      setAmount(formatNumericInput(pos.amount));
      setEntryRate(String(pos.entryRate));
      setLocation(pos.location);
      setFxScope(pos.scope ?? 'mine');
      setNote(pos.note);
    } else {
      setEditing(null);
      const defaultForeign: CurrencyCode = currency === 'USD' ? 'JPY' : 'USD';
      setForeignCurrency(defaultForeign);
      setQuoteCurrency(currency);
      setAmount('');
      const rate = getPairRate(defaultForeign, currency, fxRates);
      setEntryRate(formatFxRate(rate));
      setLocation('');
      setFxScope('mine');
      setNote('');
    }
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmt = parseNumericInput(amount);
    const numRate = parseNumericInput(entryRate);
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
          scope: fxScope,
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
          <h1 className="hidden lg:block font-display text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-[#111820] dark:text-[#F1F5F9]">
            Forex Positions
          </h1>
          <p className="lg:mt-1 text-xs sm:text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
            Check what your foreign currency cash is worth using {fxIsLive ? 'live' : 'offline'}{' '}
            exchange rates for 160+ currencies{' '}
            <span className="text-[#57536E] dark:text-[#8A99A8]">(Rates by ExchangeRate-API)</span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => openModal()}
          className="btn-primary inline-flex min-h-[44px] w-full sm:w-auto shrink-0 whitespace-nowrap items-center justify-center gap-1.5 rounded-2xl px-4 text-sm font-medium transition"
        >
          <Plus className="h-4 w-4" />
          Add Position
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <div className="surface-hero rounded-[28px] p-4 sm:p-5 min-w-0">
          <p className="text-xs font-medium text-[#544A86] dark:text-[#A8A4BA]">
            Foreign Holdings ({currency})
          </p>
          <p
            className="mt-2 text-lg sm:text-3xl font-semibold tracking-[-0.025em] tabular-nums text-[#111820] dark:text-[#F1F5F9]"
            title={privacyMode ? undefined : formatCurrency(totals.totalBaseValue, currency)}
          >
            <span className="sm:hidden">
              <MoneyText
                value={formatCurrency(totals.totalBaseValue, currency, {
                  compact: Math.abs(totals.totalBaseValue) >= 1_000_000,
                  masked: privacyMode,
                })}
              />
            </span>
            <span className="hidden sm:inline">
              <MoneyText value={formatCurrency(totals.totalBaseValue, currency, {masked: privacyMode})} />
            </span>
          </p>
        </div>

        <div className="surface-card rounded-[24px] p-4 sm:p-5 min-w-0">
          <p className="text-xs font-medium text-[#738291] dark:text-[#8A99A8]">
            Unrealized FX P&amp;L
          </p>
          <p
            className={`mt-2 text-lg sm:text-3xl font-semibold tracking-[-0.02em] tabular-nums ${
              Math.abs(totals.totalBasePnl) < 0.005
                ? 'text-[#111820] dark:text-[#F1F5F9]'
                : totals.totalBasePnl > 0
                  ? 'text-cf-pos'
                  : 'text-cf-neg'
            }`}
            title={
              privacyMode
                ? undefined
                : formatCurrency(totals.totalBasePnl, currency, {signed: true})
            }
          >
            <span className="sm:hidden">
              <MoneyText
                value={formatCurrency(totals.totalBasePnl, currency, {
                  compact: Math.abs(totals.totalBasePnl) >= 1_000_000,
                  signed: true,
                  masked: privacyMode,
                })}
              />
            </span>
            <span className="hidden sm:inline">
              <MoneyText
                value={formatCurrency(totals.totalBasePnl, currency, {
                  signed: true,
                  masked: privacyMode,
                })}
              />
            </span>
          </p>
        </div>
      </div>

      {enriched.length === 0 ? (
        <div className="surface-card rounded-[28px] p-10 text-center">
          <div className="icon-squircle mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink">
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
            className="btn-primary mt-5 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl px-5 text-sm font-medium transition"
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
              className="surface-card min-w-0 rounded-[28px] p-4 sm:p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
                    {row.foreignCurrency} / {row.quoteCurrency}
                  </h3>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 tabular-nums text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                    <span className="break-words">{row.location || 'Cash Reserve'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="whitespace-nowrap">Entry {formatFxRate(row.entryRate)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 whitespace-nowrap">
                      <span className="rounded bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-brand-ink">
                        Live
                      </span>
                      <span>{formatFxRate(row.liveRate)}</span>
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openModal(row)}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#1C1C21] transition"
                  aria-label={`Edit ${row.foreignCurrency}`}
                >
                  <Edit3 className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 grid grid-cols-2 items-start gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#738291] dark:text-[#9A9AA3]">Holding</p>
                  <p
                    className="text-xl sm:text-2xl font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]"
                    title={privacyMode ? undefined : formatCurrency(row.amount, row.foreignCurrency)}
                  >
                    <span className="sm:hidden">
                      <MoneyText
                        value={formatCurrency(row.amount, row.foreignCurrency, {
                          compact: Math.abs(row.amount) >= 1_000_000,
                          masked: privacyMode,
                        })}
                      />
                    </span>
                    <span className="hidden sm:inline">
                      <MoneyText
                        value={formatCurrency(row.amount, row.foreignCurrency, {masked: privacyMode})}
                      />
                    </span>
                  </p>
                  <p
                    className="text-xs tabular-nums text-[#6E6C7A] dark:text-[#9A9AA3]"
                    title={
                      privacyMode ? undefined : formatCurrency(row.currentInQuote, row.quoteCurrency)
                    }
                  >
                    Now{' '}
                    <span className="sm:hidden">
                      <MoneyText
                        value={formatCurrency(row.currentInQuote, row.quoteCurrency, {
                          compact: Math.abs(row.currentInQuote) >= 1_000_000,
                          masked: privacyMode,
                        })}
                        muteCents={false}
                      />
                    </span>
                    <span className="hidden sm:inline">
                      <MoneyText
                        value={formatCurrency(row.currentInQuote, row.quoteCurrency, {
                          masked: privacyMode,
                        })}
                        muteCents={false}
                      />
                    </span>
                  </p>
                </div>
                <div className="min-w-0 text-right">
                  <p className="text-[11px] font-medium text-[#738291] dark:text-[#9A9AA3]">FX P&amp;L</p>
                  <p
                    className={`text-base font-semibold tabular-nums ${
                      Math.abs(row.pnlQuote) < 0.005
                        ? 'text-[#111820] dark:text-[#F1F5F9]'
                        : row.pnlQuote > 0
                          ? 'text-cf-pos'
                          : 'text-cf-neg'
                    }`}
                    title={
                      privacyMode
                        ? undefined
                        : formatCurrency(row.pnlQuote, row.quoteCurrency, {signed: true})
                    }
                  >
                    <span className="sm:hidden">
                      <MoneyText
                        value={formatCurrency(row.pnlQuote, row.quoteCurrency, {
                          compact: Math.abs(row.pnlQuote) >= 1_000_000,
                          signed: Math.abs(row.pnlQuote) >= 0.005,
                          masked: privacyMode,
                        })}
                      />
                    </span>
                    <span className="hidden sm:inline">
                      <MoneyText
                        value={formatCurrency(row.pnlQuote, row.quoteCurrency, {
                          signed: Math.abs(row.pnlQuote) >= 0.005,
                          masked: privacyMode,
                        })}
                      />
                    </span>
                  </p>
                  <p
                    className={`text-xs font-medium tabular-nums ${
                      Math.abs(row.pnlPct) < 0.05
                        ? 'text-[#738291] dark:text-[#9A9AA3]'
                        : row.pnlPct > 0
                          ? 'text-cf-pos'
                          : 'text-cf-neg'
                    }`}
                  >
                    {privacyMode ? '••%' : formatPercent(row.pnlPct, Math.abs(row.pnlPct) >= 0.05)}
                  </p>
                </div>
              </div>

              {row.note && (
                <p
                  dir="auto"
                  className="mt-3 pt-2.5 border-t border-[#111820]/[0.06] dark:border-white/[0.06] break-words text-xs text-[#738291] dark:text-[#6E7E8F]"
                >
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
        footer={
          <div className="flex flex-wrap items-center gap-3">
            {editing && (
              confirmDelete ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={async () => {
                      setSaving(true);
                      await deleteForexPosition(editing.id);
                      setSaving(false);
                      setModalOpen(false);
                    }}
                    className="inline-flex min-h-[46px] items-center gap-1.5 rounded-2xl bg-[#C84050] px-4 text-sm font-medium text-white hover:bg-[#B23645] transition whitespace-nowrap"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setConfirmDelete(false)}
                    className="inline-flex min-h-[46px] items-center rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] px-3 text-sm text-[#4E5D6C] dark:text-[#9AA8B6]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex min-h-[46px] items-center gap-1.5 rounded-2xl border border-[#F0D3D7] dark:border-[#4D262C] px-4 text-sm font-medium text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FCEEEF] dark:hover:bg-[#3A1E24] transition"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete
                </button>
              )
            )}
            <button
              type="submit"
              form="forex-editor-form"
              disabled={saving}
              className="btn-primary flex-1 min-h-[46px] rounded-2xl px-5 text-sm font-medium disabled:opacity-60 transition"
            >
              {saving ? 'Saving…' : editing ? 'Save Position' : 'Add Position'}
            </button>
          </div>
        }
      >
        <form id="forex-editor-form" onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Space
            </label>
            <SpaceDropdown
              mode="picker"
              value={fxScope}
              onChange={setFxScope}
              ariaLabel="Forex position space"
            />
          </div>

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
                    setEntryRate(formatFxRate(rate));
                  }
                }}
                options={buildCurrencyOptions(false)}
                searchPlaceholder="Search currency…"
                className="tabular-nums"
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
                    setEntryRate(formatFxRate(rate));
                  }
                }}
                options={buildCurrencyOptions(true)}
                align="right"
                menuMinWidth={240}
                searchPlaceholder="Search currency…"
                className="tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Amount ({foreignCurrency})
              </label>
              <div className="flex min-h-[46px] items-center gap-1.5 rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] px-3.5 focus-within:border-brand-ink focus-within:ring-2 focus-within:ring-brand-ink/20 transition">
                <span className="pointer-events-none shrink-0 tabular-nums text-sm text-[#738291] dark:text-[#8E8E9A]">
                  {(CURRENCIES.find((c) => c.code === foreignCurrency)?.symbol ?? foreignCurrency).trim()}
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={amount}
                  onChange={(e) => setAmount(formatNumericInput(e.target.value))}
                  placeholder={
                    foreignCurrency === 'JPY' || foreignCurrency === 'KRW' || foreignCurrency === 'VND' || foreignCurrency === 'IDR'
                      ? '50,000'
                      : '500'
                  }
                  className="w-full min-w-0 min-h-[44px] bg-transparent text-base tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:outline-none"
                />
              </div>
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
                max={LIMITS.UNIT_PRICE_MAX}
                required
                placeholder="58.50"
                value={entryRate}
                onChange={(e) => setEntryRate(e.target.value)}
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] px-4 text-base tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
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
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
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
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
          </div>
        </form>
      </SheetModal>
    </div>
  );
};
