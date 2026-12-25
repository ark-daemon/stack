import React, {useMemo, useState} from 'react';
import {CreditCard as CreditCardIcon, Edit3, Plus, Trash2} from '../components/icons';
import {AccountLogo} from '../components/AccountLogo';
import {HoldToConfirmButton} from '../components/HoldToConfirmButton';
import {MoneyText} from '../components/MoneyText';
import {SelectDropdown} from '../components/SelectDropdown';
import {SheetModal} from '../components/SheetModal';
import {SpaceDropdown} from '../components/SpaceDropdown';
import {useFinance} from '../context/FinanceContext';
import {formatCurrency, formatNumericInput, parseNumericInput} from '../lib/format';
import {buildCategorySelectOptions, buildCurrencyOptions} from '../lib/selectOptions';
import {CURRENCIES, LIMITS, type CreditCard, type CurrencyCode} from '../types/finance';

export const CreditCardsView: React.FC = () => {
  const {
    user,
    creditCards,
    accounts,
    categories,
    currency,
    privacyMode,
    convertToBase,
    saveCreditCard,
    deleteCreditCard,
    logCardCharge,
    payCardStatement,
  } = useFinance();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CreditCard | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [name, setName] = useState('');
  const [issuer, setIssuer] = useState('');
  const [creditLimit, setCreditLimit] = useState('');
  const [statementBalance, setStatementBalance] = useState('');
  const [cardCurrency, setCardCurrency] = useState<CurrencyCode>(currency);
  const [statementDay, setStatementDay] = useState('15');
  const [dueDay, setDueDay] = useState('5');
  const [cardScope, setCardScope] = useState<'mine' | 'together'>('mine');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  // Action sheet for Charge / Pay
  const [actionCard, setActionCard] = useState<CreditCard | null>(null);
  const [actionMode, setActionMode] = useState<'charge' | 'pay'>('pay');
  const [actionAmount, setActionAmount] = useState('');
  const [actionMerchant, setActionMerchant] = useState('');
  const [actionAccountId, setActionAccountId] = useState('');
  const [actionCatId, setActionCatId] = useState('');

  const summary = useMemo(() => {
    const totalBalance = creditCards.reduce(
      (sum, c) => sum + convertToBase(c.statementBalance, c.currency),
      0
    );
    const totalLimit = creditCards.reduce(
      (sum, c) => sum + convertToBase(c.creditLimit, c.currency),
      0
    );
    const utilization = totalLimit > 0 ? Math.round((totalBalance / totalLimit) * 100) : 0;
    return {totalBalance, totalLimit, utilization};
  }, [creditCards, convertToBase]);

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.categoryType !== 'income'),
    [categories]
  );

  const openModal = (card?: CreditCard) => {
    setConfirmDelete(false);
    if (card) {
      setEditing(card);
      setName(card.name);
      setIssuer(card.issuer);
      setCreditLimit(formatNumericInput(card.creditLimit));
      setStatementBalance(formatNumericInput(card.statementBalance));
      setCardCurrency(card.currency);
      setStatementDay(String(card.statementDay));
      setDueDay(String(card.dueDay));
      setCardScope(card.scope ?? 'mine');
      setNote(card.note);
    } else {
      setEditing(null);
      setName('');
      setIssuer('');
      setCreditLimit('100,000');
      setStatementBalance('0');
      setCardCurrency(currency);
      setStatementDay('15');
      setDueDay('5');
      setCardScope('mine');
      setNote('');
    }
    setModalOpen(true);
  };

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await saveCreditCard(
        {
          name: name.trim(),
          issuer: issuer.trim(),
          creditLimit: parseNumericInput(creditLimit || '0') || 0,
          statementBalance: parseNumericInput(statementBalance || '0') || 0,
          currency: cardCurrency,
          statementDay: parseInt(statementDay || '15', 10) || 15,
          dueDay: parseInt(dueDay || '5', 10) || 5,
          note: note.trim(),
          scope: cardScope,
        },
        editing?.id
      );
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const openActionSheet = (card: CreditCard, mode: 'charge' | 'pay') => {
    setActionCard(card);
    setActionMode(mode);
    setActionAmount(mode === 'pay' && card.statementBalance > 0 ? String(card.statementBalance) : '');
    setActionMerchant('');
    const ownedAccounts = accounts.filter((a) => !user || a.ownerId === user.uid);
    setActionAccountId(ownedAccounts[0]?.id ?? '');
    setActionCatId(expenseCategories[0]?.id ?? 'general');
  };

  const handleActionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionCard) return;
    const amt = parseFloat(actionAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;

    setSaving(true);
    try {
      if (actionMode === 'charge') {
        const cat = categories.find((c) => c.id === actionCatId);
        await logCardCharge(
          actionCard,
          amt,
          actionMerchant.trim() || `${actionCard.name} Charge`,
          cat?.id,
          cat?.name
        );
      } else {
        const src = accounts.find((a) => a.id === actionAccountId);
        await payCardStatement(actionCard, amt, src);
      }
      setActionCard(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2.5">
          <h1 className="font-display text-[22px] sm:text-3xl font-bold tracking-tight text-[#111820] dark:text-[#F2F2F3] min-w-0 truncate">
            Credit Cards
          </h1>

          <button
            type="button"
            onClick={() => openModal()}
            className="btn-primary inline-flex min-h-[42px] shrink-0 whitespace-nowrap items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold shadow-sm transition"
          >
            <Plus className="h-4 w-4 shrink-0" weight="bold" />
            Add Card
          </button>
        </div>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="surface-hero rounded-[28px] p-4 sm:p-5 min-w-0">
          <p className="text-xs font-medium text-[#544A86] dark:text-[#A8A4BA]">
            Statement Due ({currency})
          </p>
          <p
            className={`mt-2 text-lg sm:text-3xl font-semibold tracking-[-0.025em] tabular-nums ${
              summary.totalBalance > 0
                ? 'text-cf-neg'
                : 'text-[#111820] dark:text-[#F1F5F9]'
            }`}
            title={privacyMode ? undefined : formatCurrency(summary.totalBalance, currency)}
          >
            <span className="sm:hidden">
              <MoneyText
                value={formatCurrency(summary.totalBalance, currency, {
                  compact: Math.abs(summary.totalBalance) >= 1_000_000,
                  masked: privacyMode,
                })}
              />
            </span>
            <span className="hidden sm:inline">
              <MoneyText value={formatCurrency(summary.totalBalance, currency, {masked: privacyMode})} />
            </span>
          </p>
        </div>

        <div className="surface-card rounded-[24px] p-4 sm:p-5 min-w-0">
          <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F]">
            Combined Limit
          </p>
          <p
            className="mt-2 text-lg sm:text-2xl font-semibold tracking-[-0.02em] tabular-nums text-[#111820] dark:text-[#F1F5F9]"
            title={privacyMode ? undefined : formatCurrency(summary.totalLimit, currency)}
          >
            <span className="sm:hidden">
              <MoneyText
                value={formatCurrency(summary.totalLimit, currency, {
                  compact: Math.abs(summary.totalLimit) >= 1_000_000,
                  masked: privacyMode,
                })}
              />
            </span>
            <span className="hidden sm:inline">
              <MoneyText value={formatCurrency(summary.totalLimit, currency, {masked: privacyMode})} />
            </span>
          </p>
        </div>

        <div className="col-span-2 sm:col-span-1 surface-card rounded-[24px] p-4 sm:p-5 min-w-0">
          <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F]">
            Credit Used
          </p>
          <p
            className={`mt-2 text-xl sm:text-2xl font-semibold tabular-nums ${
              summary.utilization >= 50
                ? 'text-[#C84050] dark:text-[#F87D8A]'
                : summary.utilization >= 30
                  ? 'text-[#B87318] dark:text-[#F0B95B]'
                  : 'text-[#1F7A5A] dark:text-[#4ADEA8]'
            }`}
          >
            {privacyMode ? '••%' : `${summary.utilization}%`}
          </p>
          <p className="mt-1 text-xs text-[#738291] dark:text-[#6E7E8F]">Healthy target is below 30%</p>
        </div>
      </div>

      {creditCards.length === 0 ? (
        <div className="surface-card rounded-[28px] p-10 text-center">
          <div className="icon-squircle mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink">
            <CreditCardIcon className="h-5 w-5" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
            No credit cards tracked
          </h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
            Add your cards to track bills, limits, and payments.
          </p>
          <button
            type="button"
            onClick={() => openModal()}
            className="btn-primary mt-5 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl px-5 text-sm font-medium transition"
          >
            <Plus className="h-4 w-4" />
            Add Credit Card
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {creditCards.map((card) => {
            const rawPct =
              card.creditLimit > 0
                ? Math.round((card.statementBalance / card.creditLimit) * 100)
                : 0;
            const pct = Math.min(100, Math.max(0, rawPct));
            const available = Math.max(0, card.creditLimit - card.statementBalance);
            const keyText = `${card.issuer} ${card.name}`.toLowerCase();
            const cardGradient = keyText.includes('bpi')
              ? 'from-[#7A1C2E] via-[#5E1423] to-[#2F0A12]'
              : keyText.includes('bdo')
                ? 'from-[#163A7A] via-[#0F2A5B] to-[#0A1A38]'
                : keyText.includes('metrobank')
                  ? 'from-[#283B8F] via-[#1C2A69] to-[#111940]'
                  : keyText.includes('unionbank') || keyText.includes('ub')
                    ? 'from-[#3A2F2A] via-[#26201D] to-[#151210]'
                    : keyText.includes('rcbc')
                      ? 'from-[#134E5E] via-[#0E3844] to-[#0A2229]'
                      : keyText.includes('security')
                        ? 'from-[#1B4965] via-[#13364B] to-[#0B202C]'
                        : keyText.includes('eastwest')
                          ? 'from-[#4A266A] via-[#341A4B] to-[#1E0F2C]'
                          : keyText.includes('maya')
                            ? 'from-[#162922] via-[#101C18] to-[#0A110E]'
                            : keyText.includes('hsbc')
                              ? 'from-[#2D2D32] via-[#1E1E22] to-[#121215]'
                              : keyText.includes('citi')
                                ? 'from-[#1D4E89] via-[#143763] to-[#0C213C]'
                                : 'from-[#352C66] via-[#251E4A] to-[#17132E]';
            const nowDay = new Date().getDate();
            const daysUntilDue =
              card.dueDay >= nowDay ? card.dueDay - nowDay : 30 - nowDay + card.dueDay;
            const dueBadge =
              card.statementBalance <= 0
                ? 'Paid'
                : daysUntilDue === 0
                  ? 'Due today'
                  : daysUntilDue === 1
                    ? 'Due tomorrow'
                    : `Due in ${daysUntilDue}d`;
            return (
              <div
                key={card.id}
                className="surface-card min-w-0 rounded-[28px] p-3.5 sm:p-4 space-y-3.5"
              >
                {/* Tactile Tilt-to-Shimmer Visual Credit Card Face */}
                <div
                  data-cc-visual-face={card.id}
                  onPointerMove={(e) => {
                    if (e.pointerType !== 'mouse') return;
                    if (
                      typeof window !== 'undefined' &&
                      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
                    ) {
                      return;
                    }
                    const el = e.currentTarget;
                    const r = el.getBoundingClientRect();
                    if (r.width <= 0 || r.height <= 0) return;
                    const px = ((e.clientX - r.left) / r.width) * 100;
                    const py = ((e.clientY - r.top) / r.height) * 100;
                    const rx = ((py - 50) / 50) * -4;
                    const ry = ((px - 50) / 50) * 5;
                    el.style.transition = 'none';
                    el.style.transform = `perspective(800px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
                    const sheen = el.firstElementChild as HTMLElement | null;
                    if (sheen?.dataset.ccSheen !== undefined) {
                      sheen.style.opacity = '1';
                      sheen.style.background = `radial-gradient(220px circle at ${px.toFixed(1)}% ${py.toFixed(1)}%, rgba(255,255,255,0.22), transparent 65%)`;
                    }
                  }}
                  onPointerLeave={(e) => {
                    const el = e.currentTarget;
                    el.style.transition = 'transform 220ms var(--ease-out)';
                    el.style.transform = '';
                    const sheen = el.firstElementChild as HTMLElement | null;
                    if (sheen?.dataset.ccSheen !== undefined) {
                      sheen.style.opacity = '0';
                    }
                  }}
                  onPointerUp={(e) => {
                    const el = e.currentTarget;
                    el.style.transition = 'transform 220ms var(--ease-out)';
                    el.style.transform = '';
                    const sheen = el.firstElementChild as HTMLElement | null;
                    if (sheen?.dataset.ccSheen !== undefined) {
                      sheen.style.opacity = '0';
                    }
                  }}
                  className={`relative overflow-hidden rounded-2xl bg-gradient-to-br ${cardGradient} p-4 sm:p-5 text-white shadow-md motion-reduce:transform-none`}
                >
                  {/* Specular light sheen gliding with fine pointer (updated directly, zero parent var recalc) */}
                  <span
                    data-cc-sheen
                    aria-hidden="true"
                    style={{opacity: 0}}
                    className="pointer-events-none absolute inset-0 transition-opacity duration-200"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-white/[0.08]"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -left-8 -bottom-14 h-32 w-32 rounded-full bg-white/[0.05]"
                  />
                  <div className="relative flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <AccountLogo
                        name={card.name}
                        institution={card.issuer}
                        accountType="bank"
                        color="indigo"
                        size="sm"
                        className="ring-1 ring-white/25"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-white/75">
                          {card.issuer || 'Credit Card'}
                        </p>
                        <h3
                          dir="auto"
                          title={card.name}
                          className="truncate text-sm sm:text-base font-semibold leading-tight text-white"
                        >
                          {card.name}
                        </h3>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openModal(card)}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/14 text-white hover:bg-white/24 transition"
                      aria-label={`Edit ${card.name}`}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="relative mt-5 flex items-end justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      {/* Metallic EMV chip with fine contact lines */}
                      <span
                        aria-hidden="true"
                        className="relative h-6 w-8 overflow-hidden rounded-md bg-gradient-to-br from-[#F7E6AE] via-[#D8B968] to-[#9E7E36] border border-white/30 shadow-inner"
                      >
                        <span className="absolute inset-y-0 left-1/3 w-px bg-black/15" />
                        <span className="absolute inset-y-0 right-1/3 w-px bg-black/15" />
                        <span className="absolute inset-x-0 top-1/2 h-px bg-black/15" />
                      </span>
                      <span className="text-[11px] font-medium tabular-nums text-white/80">
                        Stmt {card.statementDay} · Due {card.dueDay}
                      </span>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                        card.statementBalance <= 0
                          ? 'bg-emerald-400/20 text-emerald-100'
                          : daysUntilDue <= 3
                            ? 'bg-rose-400/30 text-rose-50'
                            : 'bg-white/15 text-white'
                      }`}
                    >
                      {dueBadge}
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-[#738291] dark:text-[#8A99A8]">
                      Statement Due
                    </p>
                    <p
                      className={`text-xl sm:text-2xl font-semibold tabular-nums ${
                        card.statementBalance > 0
                          ? 'text-[#C84050] dark:text-[#F87D8A]'
                          : 'text-[#111820] dark:text-[#F1F5F9]'
                      }`}
                      title={
                        privacyMode
                          ? undefined
                          : formatCurrency(card.statementBalance, card.currency)
                      }
                    >
                      <span className="sm:hidden">
                        <MoneyText
                          value={formatCurrency(card.statementBalance, card.currency, {
                            compact: Math.abs(card.statementBalance) >= 1_000_000,
                            masked: privacyMode,
                          })}
                        />
                      </span>
                      <span className="hidden sm:inline">
                        <MoneyText
                          value={formatCurrency(card.statementBalance, card.currency, {
                            masked: privacyMode,
                          })}
                        />
                      </span>
                    </p>
                  </div>
                  <div className="min-w-0 text-left sm:text-right">
                    <p className="text-[11px] font-medium text-[#738291] dark:text-[#6E7E8F]">
                      Available
                    </p>
                    <p
                      className="text-sm font-medium tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8]"
                      title={privacyMode ? undefined : formatCurrency(available, card.currency)}
                    >
                      <span className="sm:hidden">
                        <MoneyText
                          value={formatCurrency(available, card.currency, {
                            compact: Math.abs(available) >= 1_000_000,
                            masked: privacyMode,
                          })}
                        />
                      </span>
                      <span className="hidden sm:inline">
                        <MoneyText value={formatCurrency(available, card.currency, {masked: privacyMode})} />
                      </span>
                    </p>
                  </div>
                </div>

                <div className="mt-3">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                    <span>Used</span>
                    <span className="tabular-nums break-words">
                      {privacyMode ? '••%' : `${rawPct}%`} of{' '}
                      <MoneyText
                        value={formatCurrency(card.creditLimit, card.currency, {masked: privacyMode})}
                        muteCents={false}
                      />
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#EAE7F5] dark:bg-[var(--surface-elevated)]">
                    <div
                      className={`h-full w-full origin-left rounded-full transition-[transform,background-color] duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
                        rawPct >= 50
                          ? 'bg-[#C84050] dark:bg-[#F87D8A]'
                          : rawPct >= 30
                            ? 'bg-[#B87318] dark:bg-[#F0B95B]'
                            : 'bg-[#1F7A5A] dark:bg-[#4ADEA8]'
                      }`}
                      style={{transform: `scaleX(${pct / 100})`}}
                    />
                  </div>
                </div>

                {card.note && (
                  <p className="mt-2.5 break-words text-xs text-[#4E5D6C] dark:text-[#9A9AA3]">
                    {card.note}
                  </p>
                )}

                <div className="mt-4 flex items-center gap-2 pt-3 border-t border-[#111820]/[0.06] dark:border-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => openActionSheet(card, 'charge')}
                    className="flex-1 min-h-[42px] rounded-xl bg-[#F1F0F6] dark:bg-[var(--surface-elevated)] text-xs font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#E6E3F2] dark:hover:bg-[#2A2B2E] transition"
                  >
                    + Log Charge
                  </button>
                  <button
                    type="button"
                    onClick={() => openActionSheet(card, 'pay')}
                    className="btn-card-action flex-1 min-h-[42px] rounded-xl text-xs font-semibold transition"
                  >
                    Pay Statement
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add/Edit Card Modal */}
      <SheetModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Credit Card' : 'Add Credit Card'}
        footer={
          <div className="flex flex-wrap items-center gap-3">
            {editing && (
              confirmDelete ? (
                <div className="flex items-center gap-1.5">
                  <HoldToConfirmButton
                    busy={saving}
                    holdMs={1500}
                    label="Hold to Delete"
                    holdingLabel="Keep holding…"
                    busyLabel="Deleting…"
                    onConfirm={async () => {
                      setSaving(true);
                      await deleteCreditCard(editing.id);
                      setSaving(false);
                      setModalOpen(false);
                    }}
                    className="inline-flex min-h-[46px] items-center gap-1.5 rounded-2xl bg-[#C84050] px-4 text-sm font-medium text-white hover:bg-[#B23645] transition-colors duration-150 whitespace-nowrap"
                  />
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setConfirmDelete(false)}
                    className="inline-flex min-h-[46px] items-center rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] px-3 text-sm text-[#4E5D6C] dark:text-[#9AA8B6]"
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
              form="credit-card-form"
              disabled={saving}
              className="btn-primary flex-1 min-h-[46px] rounded-2xl px-5 text-sm font-medium disabled:opacity-60 transition"
            >
              {saving ? 'Saving…' : editing ? 'Save Card' : 'Add Card'}
            </button>
          </div>
        }
      >
        <form id="credit-card-form" onSubmit={handleSaveCard} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Space
            </label>
            <SpaceDropdown
              mode="picker"
              value={cardScope}
              onChange={setCardScope}
              ariaLabel="Credit card space"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Card Name
              </label>
              <input
                type="text"
                required
                maxLength={LIMITS.ACCOUNT_NAME_MAX}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. BPI Amore Cashback"
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Issuer / Bank
              </label>
              <input
                type="text"
                maxLength={LIMITS.INSTITUTION_MAX}
                value={issuer}
                onChange={(e) => setIssuer(e.target.value)}
                placeholder="e.g. BPI, UnionBank, BDO"
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Credit Limit
              </label>
              <div className="flex min-h-[46px] items-center gap-1.5 rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3 focus-within:border-brand-ink focus-within:ring-2 focus-within:ring-brand-ink/20 transition">
                <span className="pointer-events-none shrink-0 tabular-nums text-sm text-[#738291] dark:text-[#8E8E9A]">
                  {(CURRENCIES.find((c) => c.code === cardCurrency)?.symbol ?? '₱').trim()}
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  placeholder="100,000"
                  value={creditLimit}
                  onChange={(e) => setCreditLimit(formatNumericInput(e.target.value))}
                  className="w-full min-w-0 min-h-[44px] bg-transparent text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Statement Due
              </label>
              <div className="flex min-h-[46px] items-center gap-1.5 rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3 focus-within:border-brand-ink focus-within:ring-2 focus-within:ring-brand-ink/20 transition">
                <span className="pointer-events-none shrink-0 tabular-nums text-sm text-[#738291] dark:text-[#8E8E9A]">
                  {(CURRENCIES.find((c) => c.code === cardCurrency)?.symbol ?? '₱').trim()}
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  placeholder="0"
                  value={statementBalance}
                  onChange={(e) => setStatementBalance(formatNumericInput(e.target.value))}
                  className="w-full min-w-0 min-h-[44px] bg-transparent text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:outline-none"
                />
              </div>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Currency
              </label>
              <SelectDropdown
                ariaLabel="Card Currency"
                value={cardCurrency}
                onChange={(val) => setCardCurrency(val as CurrencyCode)}
                options={buildCurrencyOptions(true)}
                align="right"
                menuMinWidth={240}
                searchPlaceholder="Search currency…"
                className="tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Statement Day (1–31)
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                max="31"
                value={statementDay}
                onChange={(e) => setStatementDay(e.target.value)}
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 tabular-nums text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Payment Due Day (1–31)
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                max="31"
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 tabular-nums text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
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
              placeholder="e.g. Auto-debit, cashback perks"
              className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
            />
          </div>
        </form>
      </SheetModal>

      {/* Charge / Pay Statement Sheet */}
      <SheetModal
        open={Boolean(actionCard)}
        onClose={() => setActionCard(null)}
        title={
          actionMode === 'charge'
            ? `Log Charge: ${actionCard?.name ?? ''}`
            : `Pay Statement: ${actionCard?.name ?? ''}`
        }
        footer={
          <button
            type="submit"
            form="card-action-form"
            disabled={saving}
            className="btn-primary w-full min-h-[46px] rounded-2xl text-sm font-medium disabled:opacity-60 transition"
          >
            {saving
              ? 'Recording…'
              : actionMode === 'charge'
                ? 'Log Charge'
                : 'Confirm Statement Payment'}
          </button>
        }
      >
        <form id="card-action-form" onSubmit={handleActionSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Amount ({actionCard?.currency ?? currency})
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 tabular-nums text-lg text-[#738291] dark:text-[#8E8E9A]">
                {CURRENCIES.find((c) => c.code === (actionCard?.currency ?? currency))?.symbol ?? '₱'}
              </span>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0.01"
                max={LIMITS.AMOUNT_MAX}
                required
                value={actionAmount}
                onChange={(e) => setActionAmount(e.target.value)}
                placeholder="0.00"
                className="w-full min-h-[50px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] pl-10 pr-4 text-xl tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
            {actionMode === 'pay' && actionCard && actionCard.statementBalance > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setActionAmount(String(actionCard.statementBalance))}
                  className="min-h-[34px] rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] px-3 text-xs font-medium text-brand-ink hover:opacity-90 transition"
                >
                  Full Statement (
                  {formatCurrency(actionCard.statementBalance, actionCard.currency, {
                    compact: true,
                    masked: privacyMode,
                  })}
                  )
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActionAmount(String(Math.round(actionCard.statementBalance * 50) / 100))
                  }
                  className="min-h-[34px] rounded-xl bg-[#F1F0F6] dark:bg-[var(--surface-elevated)] px-3 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#E6E3F2] dark:hover:bg-[#2A2B2E] transition"
                >
                  50%
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActionAmount(
                      String(Math.max(500, Math.round(actionCard.statementBalance * 0.05)))
                    )
                  }
                  className="min-h-[34px] rounded-xl bg-[#F1F0F6] dark:bg-[var(--surface-elevated)] px-3 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#E6E3F2] dark:hover:bg-[#2A2B2E] transition"
                >
                  Est. Min Due
                </button>
              </div>
            )}
          </div>

          {actionMode === 'charge' ? (
            <>
              <div>
                <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                  Merchant
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.MERCHANT_MAX}
                  value={actionMerchant}
                  onChange={(e) => setActionMerchant(e.target.value)}
                  placeholder="e.g. Power Mac, Landers, Uniqlo"
                  className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                  Category
                </label>
                <SelectDropdown
                  ariaLabel="Charge Category"
                  value={actionCatId}
                  onChange={setActionCatId}
                  options={buildCategorySelectOptions(expenseCategories, {
                    includeFallbackGeneral: true,
                  })}
                  searchPlaceholder="Search categories…"
                />
              </div>
            </>
          ) : (
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Pay From Account (optional)
              </label>
              <SelectDropdown
                ariaLabel="Pay From Account"
                value={actionAccountId}
                onChange={setActionAccountId}
                searchPlaceholder="Search accounts…"
                options={[
                  {
                    value: '',
                    label: 'Do not deduct from an account',
                    sublabel: 'Record statement payment only',
                  },
                  ...accounts
                    .filter((acc) => !user || acc.ownerId === user.uid)
                    .map((acc) => ({
                    value: acc.id,
                    label: acc.name,
                    meta: formatCurrency(acc.balance, acc.currency, {masked: privacyMode}),
                    keywords: `${acc.name} ${acc.institution} ${acc.currency}`,
                    icon: (
                      <AccountLogo
                        name={acc.name}
                        institution={acc.institution}
                        preset={acc.preset}
                        accountType={acc.accountType}
                        color={acc.color}
                        size="xs"
                      />
                    ),
                  })),
                ]}
              />
            </div>
          )}
        </form>
      </SheetModal>
    </div>
  );
};
