import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  CreditCard as CreditCardIcon,
  Edit3,
  Layers,
  LayoutGrid,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from '../components/icons';
import {AccountLogo} from '../components/AccountLogo';
import {CreditCardFace} from '../components/CreditCardFace';
import {HoldToConfirmButton} from '../components/HoldToConfirmButton';
import {MoneyText} from '../components/MoneyText';
import {SelectDropdown} from '../components/SelectDropdown';
import {SheetModal} from '../components/SheetModal';
import {SpaceDropdown} from '../components/SpaceDropdown';
import {useFinance} from '../context/FinanceContext';
import {
  CREDIT_CARD_ART_CATALOG,
  compressCardImageFile,
  resolveCreditCardArt,
} from '../lib/creditCardArt';
import {formatCurrency, formatNumericInput, parseNumericInput} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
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

  const [viewMode, setViewMode] = useState<'wallet' | 'grid'>('wallet');
  const [selectedCardId, setSelectedCardId] = useState<string>('');
  const [flippedIds, setFlippedIds] = useState<Record<string, boolean>>({});

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CreditCard | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [name, setName] = useState('');
  const [issuer, setIssuer] = useState('');
  const [last4, setLast4] = useState('');
  const [artId, setArtId] = useState('');
  const [customArtDataUrl, setCustomArtDataUrl] = useState('');
  const [uploadingArt, setUploadingArt] = useState(false);
  const [creditLimit, setCreditLimit] = useState('');
  const [statementBalance, setStatementBalance] = useState('');
  const [cardCurrency, setCardCurrency] = useState<CurrencyCode>(currency);
  const [statementDay, setStatementDay] = useState('15');
  const [dueDay, setDueDay] = useState('5');
  const [cardScope, setCardScope] = useState<'mine' | 'together'>('mine');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Action sheet for Charge / Pay
  const [actionCard, setActionCard] = useState<CreditCard | null>(null);
  const [actionMode, setActionMode] = useState<'charge' | 'pay'>('pay');
  const [actionAmount, setActionAmount] = useState('');
  const [actionMerchant, setActionMerchant] = useState('');
  const [actionAccountId, setActionAccountId] = useState('');
  const [actionCatId, setActionCatId] = useState('');

  // Keep selected card valid as cards change
  useEffect(() => {
    if (creditCards.length === 0) {
      setSelectedCardId('');
      return;
    }
    if (!creditCards.some((c) => c.id === selectedCardId)) {
      setSelectedCardId(creditCards[0].id);
    }
  }, [creditCards, selectedCardId]);

  const activeCard = useMemo(
    () => creditCards.find((c) => c.id === selectedCardId) ?? creditCards[0] ?? null,
    [creditCards, selectedCardId]
  );

  const stackedOtherCards = useMemo(
    () => creditCards.filter((c) => c.id !== activeCard?.id),
    [creditCards, activeCard]
  );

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

  const toggleFlip = (id: string) => {
    triggerHaptic('selection');
    setFlippedIds((prev) => ({...prev, [id]: !prev[id]}));
  };

  const openModal = (card?: CreditCard) => {
    setConfirmDelete(false);
    if (card) {
      setEditing(card);
      setName(card.name);
      setIssuer(card.issuer);
      setLast4(card.last4 || '');
      setArtId(card.artId || '');
      setCustomArtDataUrl(card.customArtDataUrl || '');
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
      setLast4('');
      setArtId('');
      setCustomArtDataUrl('');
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

  const handleCardImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingArt(true);
    try {
      const compressed = await compressCardImageFile(file);
      setCustomArtDataUrl(compressed);
    } catch {
      // Ignore invalid files silently
    } finally {
      setUploadingArt(false);
    }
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
          last4: last4.replace(/\D/g, '').slice(-4) || undefined,
          artId: artId || undefined,
          customArtDataUrl: customArtDataUrl || undefined,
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

  const getDueMeta = (card: CreditCard) => {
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
    const dueTone =
      card.statementBalance <= 0
        ? 'bg-[#E4F7EE] text-[#146C4C] dark:bg-[#133528] dark:text-[#4ADEA8]'
        : daysUntilDue <= 3
          ? 'bg-[#FCEEEF] text-[#B83242] dark:bg-[#3A1E24] dark:text-[#F87D8A]'
          : 'bg-[#F1F0F6] text-[#4E5D6C] dark:bg-[var(--surface-elevated)] dark:text-[#A4A8B4]';
    return {daysUntilDue, dueBadge, dueTone};
  };

  const renderCardDetailsPanel = (card: CreditCard) => {
    const rawPct =
      card.creditLimit > 0 ? Math.round((card.statementBalance / card.creditLimit) * 100) : 0;
    const pct = Math.min(100, Math.max(0, rawPct));
    const available = Math.max(0, card.creditLimit - card.statementBalance);
    const {dueBadge, dueTone} = getDueMeta(card);

    return (
      <div className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums ${dueTone}`}>
              {dueBadge}
            </span>
            <span className="text-[11px] font-medium tabular-nums text-[#738291] dark:text-[#8A99A8] truncate">
              Stmt {card.statementDay} · Due {card.dueDay}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => toggleFlip(card.id)}
              className="inline-flex h-8 items-center gap-1 rounded-full bg-[#F1F0F6] dark:bg-[var(--surface-elevated)] px-2.5 text-[11px] font-medium text-[#4E5D6C] dark:text-[#A4A8B4] hover:text-[#111820] dark:hover:text-white transition"
              aria-label={`Flip ${card.name}`}
            >
              <RotateCcw className="h-3 w-3" />
              {flippedIds[card.id] ? 'Front' : 'Flip'}
            </button>
            <button
              type="button"
              onClick={() => openModal(card)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#F1F0F6] dark:bg-[var(--surface-elevated)] text-[#4E5D6C] dark:text-[#A4A8B4] hover:text-[#111820] dark:hover:text-white transition"
              aria-label={`Edit ${card.name}`}
            >
              <Edit3 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-2">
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
                privacyMode ? undefined : formatCurrency(card.statementBalance, card.currency)
              }
            >
              <MoneyText
                value={formatCurrency(card.statementBalance, card.currency, {
                  compact: Math.abs(card.statementBalance) >= 1_000_000,
                  masked: privacyMode,
                })}
              />
            </p>
          </div>
          <div className="min-w-0 text-right">
            <p className="text-[11px] font-medium text-[#738291] dark:text-[#6E7E8F]">
              Available
            </p>
            <p
              className="text-sm font-semibold tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8]"
              title={privacyMode ? undefined : formatCurrency(available, card.currency)}
            >
              <MoneyText
                value={formatCurrency(available, card.currency, {
                  compact: Math.abs(available) >= 1_000_000,
                  masked: privacyMode,
                })}
              />
            </p>
          </div>
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
            <span>Credit Used</span>
            <span className="tabular-nums">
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
          <p className="break-words text-xs text-[#4E5D6C] dark:text-[#9A9AA3]">{card.note}</p>
        )}

        <div className="flex items-center gap-2 pt-3 border-t border-[#111820]/[0.06] dark:border-white/[0.06]">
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
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center justify-between gap-2.5">
        <h1 className="font-display text-[22px] sm:text-3xl font-bold tracking-tight text-[#111820] dark:text-[#F2F2F3] min-w-0 truncate">
          Credit Cards
        </h1>

        <div className="flex items-center gap-2 shrink-0">
          {creditCards.length > 1 && (
            <div
              role="group"
              aria-label="Card layout"
              className="inline-flex h-[40px] items-center rounded-full border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] p-0.5"
            >
              <button
                type="button"
                onClick={() => setViewMode('wallet')}
                aria-pressed={viewMode === 'wallet'}
                className={`inline-flex h-full items-center gap-1 rounded-full px-2.5 text-xs font-semibold transition ${
                  viewMode === 'wallet'
                    ? 'bg-[#2B2166] text-white dark:bg-[#9B87F5] dark:text-[#120E24]'
                    : 'text-[#5B586B] dark:text-[#9AA8B6]'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Wallet</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-pressed={viewMode === 'grid'}
                className={`inline-flex h-full items-center gap-1 rounded-full px-2.5 text-xs font-semibold transition ${
                  viewMode === 'grid'
                    ? 'bg-[#2B2166] text-white dark:bg-[#9B87F5] dark:text-[#120E24]'
                    : 'text-[#5B586B] dark:text-[#9AA8B6]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Grid</span>
              </button>
            </div>
          )}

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
              <MoneyText
                value={formatCurrency(summary.totalBalance, currency, {masked: privacyMode})}
              />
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
              <MoneyText
                value={formatCurrency(summary.totalLimit, currency, {masked: privacyMode})}
              />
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
          <p className="mt-1 text-xs text-[#738291] dark:text-[#6E7E8F]">
            Target below 30%
          </p>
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
      ) : viewMode === 'wallet' && activeCard ? (
        /* ─── APPLE WALLET INTERACTIVE STACK ─── */
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)] gap-5 items-start">
          {/* Left / Top: Physical Overlapping Wallet Deck + Spotlight Card */}
          <div className="space-y-3">
            {stackedOtherCards.length > 0 && (
              <div className="relative mx-auto max-w-[420px]" data-cc-wallet-deck>
                {stackedOtherCards.map((card, idx) => {
                  const art = resolveCreditCardArt({
                    artId: card.artId,
                    issuer: card.issuer,
                    name: card.name,
                  });
                  const isDarkInk = art.ink === 'dark';
                  const {dueBadge} = getDueMeta(card);
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic('selection');
                        setSelectedCardId(card.id);
                      }}
                      style={{
                        marginTop: idx === 0 ? 0 : '-18px',
                        zIndex: idx + 1,
                        background: card.customArtDataUrl ? undefined : art.background,
                      }}
                      className={`group relative flex h-[62px] w-full items-start justify-between overflow-hidden rounded-t-[18px] px-4 pt-3 text-left shadow-[0_-6px_18px_-8px_rgba(12,10,28,0.38)] ring-1 ring-inset transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] hover:-translate-y-1.5 ${
                        card.customArtDataUrl
                          ? 'bg-[#141418] text-white ring-white/20'
                          : isDarkInk
                            ? 'text-[#18181B] ring-black/15'
                            : 'text-white ring-white/20'
                      }`}
                    >
                      {card.customArtDataUrl && (
                        <>
                          <img
                            src={card.customArtDataUrl}
                            alt=""
                            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-85"
                          />
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/45 to-black/10"
                          />
                        </>
                      )}
                      <div className="relative flex items-center gap-2 min-w-0">
                        {art.logoPath && !card.customArtDataUrl && (
                          <span className="h-5 w-5 shrink-0 overflow-hidden rounded-md bg-white/95 p-0.5 shadow-sm">
                            <img
                              src={art.logoPath}
                              alt=""
                              className="h-full w-full object-contain"
                            />
                          </span>
                        )}
                        <span className="truncate text-xs font-semibold tracking-tight">
                          {card.name}
                        </span>
                        {card.last4 && (
                          <span
                            className={`font-mono text-[10px] tracking-[0.14em] ${
                              isDarkInk && !card.customArtDataUrl
                                ? 'text-[#18181B]/65'
                                : 'text-white/70'
                            }`}
                          >
                            •••• {card.last4}
                          </span>
                        )}
                      </div>
                      <span
                        className={`relative shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                          isDarkInk && !card.customArtDataUrl
                            ? 'bg-black/10 text-[#18181B]'
                            : 'bg-white/16 text-white'
                        }`}
                      >
                        {dueBadge}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Spotlight Active Card */}
            <div
              className={`relative mx-auto max-w-[420px] ${
                stackedOtherCards.length > 0 ? '-mt-7 z-20' : ''
              }`}
              data-cc-spotlight={activeCard.id}
            >
              <CreditCardFace
                name={activeCard.name}
                issuer={activeCard.issuer}
                artId={activeCard.artId}
                last4={activeCard.last4}
                customArtDataUrl={activeCard.customArtDataUrl}
                interactive
                flipped={Boolean(flippedIds[activeCard.id])}
                onToggleFlip={() => toggleFlip(activeCard.id)}
                backDetails={{
                  statementDay: activeCard.statementDay,
                  dueDay: activeCard.dueDay,
                  limitText: formatCurrency(activeCard.creditLimit, activeCard.currency, {
                    masked: privacyMode,
                  }),
                  availableText: formatCurrency(
                    Math.max(0, activeCard.creditLimit - activeCard.statementBalance),
                    activeCard.currency,
                    {masked: privacyMode}
                  ),
                  note: activeCard.note,
                  onEdit: () => openModal(activeCard),
                }}
              />
            </div>
          </div>

          {/* Right / Bottom: Active Card Controls & Statement Details */}
          <div className="surface-card min-w-0 rounded-[28px] p-4 sm:p-5">
            {renderCardDetailsPanel(activeCard)}
          </div>
        </div>
      ) : (
        /* ─── GRID MODE ─── */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {creditCards.map((card) => (
            <div
              key={card.id}
              className="surface-card min-w-0 rounded-[28px] p-3.5 sm:p-4 space-y-4"
            >
              <CreditCardFace
                name={card.name}
                issuer={card.issuer}
                artId={card.artId}
                last4={card.last4}
                customArtDataUrl={card.customArtDataUrl}
                interactive
                flipped={Boolean(flippedIds[card.id])}
                onToggleFlip={() => toggleFlip(card.id)}
                backDetails={{
                  statementDay: card.statementDay,
                  dueDay: card.dueDay,
                  limitText: formatCurrency(card.creditLimit, card.currency, {
                    masked: privacyMode,
                  }),
                  availableText: formatCurrency(
                    Math.max(0, card.creditLimit - card.statementBalance),
                    card.currency,
                    {masked: privacyMode}
                  ),
                  note: card.note,
                  onEdit: () => openModal(card),
                }}
              />
              {renderCardDetailsPanel(card)}
            </div>
          ))}
        </div>
      )}

      {/* Add/Edit Card Modal */}
      <SheetModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Credit Card' : 'Add Credit Card'}
        footer={
          <div className="flex flex-wrap items-center gap-3">
            {editing &&
              (confirmDelete ? (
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
              ))}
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
          {/* Live Apple Wallet Card Preview */}
          <div className="mx-auto max-w-[300px]">
            <CreditCardFace
              name={name || 'Your Card Name'}
              issuer={issuer || 'Bank / Issuer'}
              artId={artId || undefined}
              last4={last4 || undefined}
              customArtDataUrl={customArtDataUrl || undefined}
            />
          </div>

          {/* Card Artwork Gallery + Custom Upload */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                Card Design
              </label>
              <div className="flex items-center gap-1.5">
                {customArtDataUrl && (
                  <button
                    type="button"
                    onClick={() => setCustomArtDataUrl('')}
                    className="inline-flex h-7 items-center gap-1 rounded-full border border-[#F0D3D7] dark:border-[#4D262C] px-2.5 text-[11px] font-medium text-[#C84050] dark:text-[#F87D8A]"
                  >
                    <X className="h-3 w-3" />
                    Remove photo
                  </button>
                )}
                <button
                  type="button"
                  disabled={uploadingArt}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-7 items-center gap-1 rounded-full border border-[#E2E0EC] dark:border-white/[0.1] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-2.5 text-[11px] font-semibold text-[#2B2166] dark:text-[#D5CFFF] hover:border-brand-ink transition"
                >
                  <Upload className="h-3 w-3" />
                  {uploadingArt ? 'Processing…' : 'Upload card photo'}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleCardImageUpload}
                  className="hidden"
                />
              </div>
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1.5 -mx-1 px-1">
              <button
                type="button"
                onClick={() => {
                  setCustomArtDataUrl('');
                  setArtId('');
                }}
                className={`shrink-0 rounded-xl border px-3 py-2 text-left transition ${
                  !artId && !customArtDataUrl
                    ? 'border-brand-ink bg-[#EFEAFE] dark:bg-[#232040] text-[#2B2166] dark:text-[#E6E0FF]'
                    : 'border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] text-[#4E5D6C] dark:text-[#9AA8B6]'
                }`}
              >
                <span className="block text-[11px] font-semibold">Auto-match</span>
                <span className="block text-[10px] opacity-70">By bank name</span>
              </button>

              {CREDIT_CARD_ART_CATALOG.map((spec) => {
                const selected = !customArtDataUrl && artId === spec.id;
                return (
                  <button
                    key={spec.id}
                    type="button"
                    onClick={() => {
                      setCustomArtDataUrl('');
                      setArtId(spec.id);
                      if (!issuer.trim() && spec.issuer !== 'Stakd') {
                        setIssuer(spec.issuer);
                      }
                    }}
                    className={`group shrink-0 w-[108px] rounded-xl p-1 text-left transition border ${
                      selected
                        ? 'border-brand-ink ring-2 ring-brand-ink/25 bg-[#EFEAFE]/60 dark:bg-[#232040]'
                        : 'border-[#E2E0EC] dark:border-white/[0.08] hover:border-brand-ink/50'
                    }`}
                  >
                    <CreditCardFace
                      name={spec.label}
                      issuer={spec.issuer}
                      artId={spec.id}
                      compact
                    />
                    <span className="mt-1 block truncate px-0.5 text-[10px] font-medium text-[#111820] dark:text-[#E5E7EB]">
                      {spec.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-1">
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
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3.5 text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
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
                placeholder="e.g. BPI, UnionBank"
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3.5 text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Last 4 Digits (optional)
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={last4}
                onChange={(e) => setLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="4821"
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3.5 font-mono text-sm tracking-[0.18em] text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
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
                {CURRENCIES.find((c) => c.code === (actionCard?.currency ?? currency))?.symbol ??
                  '₱'}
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
