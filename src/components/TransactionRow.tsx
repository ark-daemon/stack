import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  ArrowLeftRight,
  Edit3,
  Gift,
  Image as ImageIcon,
  MoreVertical,
  Scale,
  StickyNote,
  Trash2,
  X,
} from './icons';
import {AccountLogo} from './AccountLogo';
import {CategoryIcon} from './CategoryIcon';
import {MoneyText} from './MoneyText';
import {Tooltip} from './Tooltip';
import {type FxRatesMap} from '../lib/fx';
import {isBalanceAdjustmentTransaction, resolveTransactionBaseAmount} from '../lib/ledgerEngine';
import {
  formatCurrency,
  formatShortDate,
  formatTimeLabel,
  getAvatarColorClass,
  getInitials,
} from '../lib/format';
import {hapticTap, triggerHaptic} from '../lib/haptics';
import {
  SWIPE_ACTION_WIDTH,
  clampSwipeOffset,
  closeAnyOpenSwipeRow,
  getOpenSwipeRowId,
  isWithinScreenEdgeBuffer,
  resolveSwipeAxis,
  setOpenSwipeRowId,
  shouldSnapOpenSwipe,
  subscribeOpenSwipeRow,
  type SwipeAxis,
} from '../lib/swipeRowPhysics';
import {
  CATEGORY_COLOR_META,
  type Account,
  type BudgetCategory,
  type CurrencyCode,
  type Transaction,
} from '../types/finance';

export interface TransactionRowProps {
  tx: Transaction;
  category?: BudgetCategory;
  account?: Account;
  toAccount?: Account;
  displayAccountName?: string;
  displayToAccountName?: string;
  displayCategoryName?: string;
  currency: CurrencyCode;
  fxRates: FxRatesMap;
  privacyMode: boolean;
  density?: 'comfortable' | 'compact';
  /** 'flat' (default) for rows inside an existing card container (e.g. Home); 'card' for individual floating cards on canvas-level feeds. */
  variant?: 'flat' | 'card';
  /** Hide the short date (e.g. 'Dec 20') when already shown by a parent date group header, displaying only the time. */
  hideDate?: boolean;
  togetherSpaceName?: string;
  showMemberAvatar?: boolean;
  actorName?: string;
  queryTokens?: string[];
  selectedTags?: string[];
  notePreviewOpen?: boolean;
  menuOpen?: boolean;
  onSelect: (tx: Transaction) => void;
  onActionClick: (e: React.MouseEvent<HTMLButtonElement>, tx: Transaction) => void;
  actionAriaLabel?: string;
  actionHasMenu?: boolean;
  onTagClick?: (tag: string) => void;
  onToggleNotePreview?: (rowKey: string) => void;
  onViewReceipt?: (tx: Transaction) => void;
  /** Optional swipe-left Edit handler (enables native-feel swipe tray on mobile/touch). */
  onSwipeEdit?: (tx: Transaction) => void;
  /** Optional swipe-left Delete handler (Pass 4C soft-delete + Undo toast). */
  onSwipeDelete?: (tx: Transaction) => void;
  /** Disables swipe-left reveal (e.g., read-only member rows or Recently Deleted). */
  swipeDisabled?: boolean;
}

const HighlightTokens: React.FC<{text: string; tokens?: string[]}> = React.memo(
  ({text, tokens}) => {
    if (!tokens || tokens.length === 0 || !text) return <>{text}</>;
    const escaped = tokens
      .filter(Boolean)
      .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (escaped.length === 0) return <>{text}</>;
    const re = new RegExp(`(${escaped.join('|')})`, 'gi');
    const parts = text.split(re);
    return (
      <>
        {parts.map((part, idx) =>
          idx % 2 === 1 ? (
            <mark
              key={idx}
              className="rounded bg-[#E6E0FF] dark:bg-[#9B87F5]/30 px-0.5 text-inherit"
            >
              {part}
            </mark>
          ) : (
            <React.Fragment key={idx}>{part}</React.Fragment>
          )
        )}
      </>
    );
  }
);
HighlightTokens.displayName = 'HighlightTokens';

export const TransactionRow: React.FC<TransactionRowProps> = React.memo(
  ({
    tx,
    category,
    account,
    toAccount,
    displayAccountName,
    displayToAccountName,
    displayCategoryName,
    currency,
    fxRates,
    privacyMode,
    density = 'comfortable',
    variant = 'flat',
    hideDate = false,
    togetherSpaceName,
    showMemberAvatar = false,
    actorName = 'You',
    queryTokens,
    selectedTags,
    notePreviewOpen = false,
    menuOpen = false,
    onSelect,
    onActionClick,
    actionAriaLabel,
    actionHasMenu = false,
    onTagClick,
    onToggleNotePreview,
    onViewReceipt,
    onSwipeEdit,
    onSwipeDelete,
    swipeDisabled = false,
  }) => {
    const tone = category ? CATEGORY_COLOR_META[category.color] : CATEGORY_COLOR_META.slate;
    const txCurr = tx.currency ?? currency;
    const isTransfer = tx.type === 'transfer';
    const isReconciliation = isBalanceAdjustmentTransaction(tx);
    const isIncome = tx.type === 'income';
    const isCompact = density === 'compact';
    const isCard = variant === 'card';

    const swipeEnabled = !swipeDisabled && Boolean(onSwipeEdit || onSwipeDelete);
    const rowInstanceId = `${tx.scope ?? 'mine'}_${tx.id}`;
    const [swipeOffset, setSwipeOffset] = useState(0);
    const [isSwiping, setIsSwiping] = useState(false);
    const isSwipeOpen = swipeOffset <= -(SWIPE_ACTION_WIDTH - 4);
    const swipeRef = useRef<{
      active: boolean;
      pointerId: number | null;
      startX: number;
      startY: number;
      startOffset: number;
      lastX: number;
      lastTime: number;
      velocity: number;
      axis: SwipeAxis;
      movedHorizontally: boolean;
    }>({
      active: false,
      pointerId: null,
      startX: 0,
      startY: 0,
      startOffset: 0,
      lastX: 0,
      lastTime: 0,
      velocity: 0,
      axis: 'pending',
      movedHorizontally: false,
    });
    const suppressNextClickRef = useRef(false);

    // Sync with singleton open-row coordinator so only one row stays open across the screen
    useEffect(() => {
      if (!swipeEnabled) return;
      return subscribeOpenSwipeRow((openId) => {
        if (openId !== rowInstanceId) {
          setSwipeOffset(0);
          setIsSwiping(false);
        }
      });
    }, [swipeEnabled, rowInstanceId]);

    // Close open row when scrolling vertically or unmounting
    useEffect(() => {
      if (!swipeEnabled || !isSwipeOpen) return;
      const handleScroll = () => closeAnyOpenSwipeRow();
      window.addEventListener('scroll', handleScroll, {passive: true, capture: true});
      return () => {
        window.removeEventListener('scroll', handleScroll, {capture: true});
      };
    }, [swipeEnabled, isSwipeOpen]);

    const closeRow = useCallback(() => {
      setSwipeOffset(0);
      setIsSwiping(false);
      if (getOpenSwipeRowId() === rowInstanceId) {
        setOpenSwipeRowId(null);
      }
    }, [rowInstanceId]);

    const handleSwipeStart = (clientX: number, clientY: number, pointerId: number | null, target: EventTarget | null) => {
      if (!swipeEnabled) return;
      if (target instanceof HTMLElement && target.closest('[data-no-swipe="true"]')) {
        return;
      }
      const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 0;
      if (isWithinScreenEdgeBuffer(clientX, viewportWidth)) {
        return;
      }
      const currentOpen = getOpenSwipeRowId();
      if (currentOpen && currentOpen !== rowInstanceId) {
        closeAnyOpenSwipeRow();
      }
      const now = performance.now();
      swipeRef.current = {
        active: true,
        pointerId,
        startX: clientX,
        startY: clientY,
        startOffset: swipeOffset,
        lastX: clientX,
        lastTime: now,
        velocity: 0,
        axis: 'pending',
        movedHorizontally: false,
      };
    };

    const handleSwipeMove = (clientX: number, clientY: number) => {
      const state = swipeRef.current;
      if (!state.active) return;
      const dx = clientX - state.startX;
      const dy = clientY - state.startY;
      if (state.axis === 'pending') {
        const nextAxis = resolveSwipeAxis(dx, dy);
        state.axis = nextAxis;
        if (nextAxis === 'vertical') {
          state.active = false;
          setIsSwiping(false);
          if (getOpenSwipeRowId() === rowInstanceId) {
            closeAnyOpenSwipeRow();
          }
          return;
        }
        if (nextAxis === 'horizontal') {
          setIsSwiping(true);
          state.movedHorizontally = true;
        } else {
          return;
        }
      }
      if (state.axis !== 'horizontal') return;
      const now = performance.now();
      const dt = Math.max(1, now - state.lastTime);
      state.velocity = (clientX - state.lastX) / dt;
      state.lastX = clientX;
      state.lastTime = now;
      const nextOffset = clampSwipeOffset(state.startOffset + dx, SWIPE_ACTION_WIDTH);
      setSwipeOffset(nextOffset);
    };

    const handleSwipeEnd = () => {
      const state = swipeRef.current;
      if (!state.active) return;
      state.active = false;
      setIsSwiping(false);
      if (!state.movedHorizontally) return;
      suppressNextClickRef.current = true;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 220);

      const openNow = shouldSnapOpenSwipe({
        offset: swipeOffset,
        velocityPxPerMs: state.velocity,
        wasOpen: state.startOffset <= -(SWIPE_ACTION_WIDTH - 4),
        revealWidth: SWIPE_ACTION_WIDTH,
      });

      if (openNow) {
        hapticTap();
        setSwipeOffset(-SWIPE_ACTION_WIDTH);
        setOpenSwipeRowId(rowInstanceId);
      } else {
        closeRow();
      }
    };

    const handleRowClick = () => {
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        return;
      }
      if (isSwipeOpen) {
        closeRow();
        return;
      }
      if (getOpenSwipeRowId()) {
        closeAnyOpenSwipeRow();
        return;
      }
      onSelect(tx);
    };

    const txFee =
      tx.type === 'expense'
        ? tx.fee && tx.fee > 0
          ? tx.fee
          : 0
        : tx.type === 'transfer' && tx.transferFee && tx.transferFee > 0
          ? tx.transferFee
          : 0;
    const txCashback =
      tx.type === 'expense' && tx.cashback && tx.cashback > 0 ? tx.cashback : 0;

    const txTimeLabel = formatTimeLabel(tx.time, tx.createdAt);
    const exactDateTime = txTimeLabel
      ? `${formatShortDate(tx.date)} · ${txTimeLabel}`
      : formatShortDate(tx.date);
    const displayDateTime = hideDate ? txTimeLabel : exactDateTime;

    const hasNote = Boolean(tx.note && tx.note.trim().length > 0);
    const hasReceipt = Boolean(tx.receiptPath && tx.receiptPath.trim().length > 0);
    const txTags = (tx.tags ?? []).filter(Boolean);
    const mobileTags = txTags.slice(0, 1);
    const mobileOverflowTags = Math.max(0, txTags.length - 1);
    const desktopTags = txTags.slice(0, 2);
    const desktopOverflowTags = Math.max(0, txTags.length - 2);
    const resolvedWallet = displayAccountName ?? tx.accountName ?? '';
    const resolvedToWallet = displayToAccountName ?? tx.toAccountName ?? '';
    const resolvedCategory = displayCategoryName ?? tx.categoryName ?? '';

    const rowContent = (
      <div
        role="button"
        tabIndex={0}
        data-tx-row={tx.id}
        data-unified-tx-row={tx.id}
        data-tx-density={density}
        data-swipe-open={isSwipeOpen ? 'true' : undefined}
        onClick={handleRowClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleRowClick();
          } else if (e.key === 'Escape' && isSwipeOpen) {
            e.preventDefault();
            closeRow();
          }
        }}
        onPointerDown={
          swipeEnabled
            ? (e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                handleSwipeStart(e.clientX, e.clientY, e.pointerId, e.target);
              }
            : undefined
        }
        onPointerMove={
          swipeEnabled
            ? (e) => {
                if (swipeRef.current.pointerId !== e.pointerId) return;
                const prevAxis = swipeRef.current.axis;
                handleSwipeMove(e.clientX, e.clientY);
                if (prevAxis === 'pending' && swipeRef.current.axis === 'horizontal') {
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // ignore if capture is unsupported
                  }
                }
              }
            : undefined
        }
        onPointerUp={
          swipeEnabled
            ? (e) => {
                if (swipeRef.current.pointerId !== e.pointerId) return;
                try {
                  if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                } catch {
                  // ignore
                }
                handleSwipeEnd();
              }
            : undefined
        }
        onPointerCancel={
          swipeEnabled
            ? () => {
                handleSwipeEnd();
              }
            : undefined
        }
        style={
          swipeEnabled && (swipeOffset !== 0 || isSwiping)
            ? {
                transform: `translate3d(${swipeOffset}px, 0, 0)`,
                transition: isSwiping ? 'none' : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
              }
            : undefined
        }
        className={`no-press group relative z-10 w-full rounded-2xl ${
          swipeEnabled ? 'touch-pan-y select-none' : ''
        } ${
          isCard
            ? swipeEnabled
              ? 'bg-white dark:bg-[#18181A] hover:bg-[#FAF9FE] dark:hover:bg-[#232426] active:bg-[#F3F1FA] dark:active:bg-[#232426]'
              : 'bg-white dark:bg-[#18181A] border border-[#15102A]/[0.07] dark:border-white/[0.07] hover:bg-[#FAF9FE] dark:hover:bg-[#232426] active:bg-[#F3F1FA] dark:active:bg-[#232426]'
            : swipeOffset < -0.5 || isSwiping
              ? 'bg-[var(--surface-card)]'
              : 'bg-transparent hover:bg-black/[0.03] dark:hover:bg-white/[0.04] active:bg-black/[0.05] dark:active:bg-white/[0.07]'
        } transition-colors cursor-pointer ${
          isCard
            ? isCompact
              ? 'px-3 py-2'
              : 'px-3 py-2.5'
            : isCompact
              ? 'px-2.5 py-1.5'
              : 'px-2.5 sm:px-3 py-2'
        }`}
      >
        <div className="flex items-center justify-between gap-2.5 min-w-0">
          {/* Left: Merchant/Category Icon + Title/Note + Wallet & #Tags */}
          <div
            className={`flex items-center min-w-0 flex-1 overflow-hidden ${
              isCompact ? 'gap-2' : 'gap-2.5 sm:gap-3'
            }`}
          >
            <div
              data-tx-category-badge
              className={`icon-squircle ${
                isCompact ? 'h-7 w-7 rounded-lg' : 'h-9 w-9 sm:h-10 sm:w-10 rounded-xl'
              } flex shrink-0 items-center justify-center ring-1 ring-inset ring-black/[0.04] dark:ring-white/[0.06] ${
                isReconciliation
                  ? 'bg-[#EFEBFD] dark:bg-[var(--surface-elevated)] text-brand-ink'
                  : isTransfer
                    ? 'bg-cf-pos-soft text-cf-pos'
                    : isIncome
                      ? 'bg-cf-pos-soft text-cf-pos'
                      : `${tone.bg} ${tone.text}`
              }`}
            >
              {isReconciliation ? (
                <Scale className={isCompact ? 'h-3.5 w-3.5' : 'h-4 w-4'} weight="duotone" />
              ) : isTransfer ? (
                <ArrowLeftRight
                  className={isCompact ? 'h-3.5 w-3.5' : 'h-4 w-4'}
                  weight="duotone"
                />
              ) : (
                <CategoryIcon
                  icon={category?.icon ?? 'layers'}
                  className={isCompact ? 'h-3.5 w-3.5' : 'h-4 w-4'}
                />
              )}
            </div>

            {isCompact ? (
              <div className="min-w-0 flex-1 flex items-center gap-1.5 overflow-hidden">
                <p
                  dir="auto"
                  title={tx.merchant}
                  className="truncate min-w-0 shrink-0 max-w-[70%] sm:max-w-[58%] text-[13px] font-medium text-[#111820] dark:text-[#F2F2F3]"
                >
                  <HighlightTokens text={tx.merchant} tokens={queryTokens} />
                </p>
                {(hasNote || hasReceipt) && (
                  <span data-no-swipe="true" className="inline-flex items-center gap-1 shrink-0">
                    {hasNote && (
                      <span
                        title={tx.note}
                        data-tx-note-icon={tx.id}
                        className="inline-flex h-4 w-4 items-center justify-center text-[#738291] dark:text-[#8E8F94]"
                      >
                        <StickyNote className="h-[13px] w-[13px]" />
                      </span>
                    )}
                    {hasReceipt && (
                      <button
                        type="button"
                        aria-label={`View receipt for ${tx.merchant}`}
                        title="View receipt photo"
                        data-tx-receipt-icon={tx.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          triggerHaptic('selection');
                          onViewReceipt?.(tx);
                        }}
                        className="inline-flex h-4 w-4 items-center justify-center rounded text-[#738291] dark:text-[#8E8F94] hover:text-brand-ink transition-colors"
                      >
                        <ImageIcon className="h-[13px] w-[13px]" />
                      </button>
                    )}
                  </span>
                )}
                {isReconciliation && (
                  <span className="shrink-0 rounded bg-accent px-1.5 py-0.5 text-[9px] font-semibold text-brand-ink">
                    Balance Update
                  </span>
                )}
                <span className="hidden sm:inline truncate min-w-0 flex-1 text-[11px] text-[#738291] dark:text-[#8E8F94]">
                  {isTransfer ? (
                    tx.merchant.includes('→') ? (
                      <>· Transfer</>
                    ) : (
                      <>
                        · <HighlightTokens text={resolvedWallet || 'Account'} tokens={queryTokens} />
                        {' → '}
                        <HighlightTokens text={resolvedToWallet || 'Account'} tokens={queryTokens} />
                      </>
                    )
                  ) : (
                    <>
                      {resolvedCategory && (
                        <>
                          · <HighlightTokens text={resolvedCategory} tokens={queryTokens} />
                        </>
                      )}
                      {resolvedWallet && (
                        <>
                          {' · '}
                          <HighlightTokens text={resolvedWallet} tokens={queryTokens} />
                        </>
                      )}
                    </>
                  )}
                </span>
              </div>
            ) : (
              <div className="min-w-0 flex-1 overflow-hidden">
                {/* Title + Note Indicator */}
                <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
                  <p
                    dir="auto"
                    title={tx.merchant}
                    className="truncate min-w-0 text-[13px] sm:text-sm font-semibold text-[#111820] dark:text-[#F2F2F3]"
                  >
                    <HighlightTokens text={tx.merchant} tokens={queryTokens} />
                  </p>

                  {isReconciliation && (
                    <span className="shrink-0 rounded-md bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-brand-ink">
                      Balance Update
                    </span>
                  )}

                  {(hasNote || hasReceipt) && (
                    <span data-no-swipe="true" className="inline-flex items-center gap-1 shrink-0">
                      {hasNote && (
                        <span className="relative inline-flex shrink-0">
                          <Tooltip label={tx.note} disabled={notePreviewOpen} side="top">
                            {onToggleNotePreview ? (
                              <button
                                type="button"
                                aria-label="Preview note"
                                aria-expanded={notePreviewOpen}
                                data-note-trigger={tx.id}
                                data-tx-note-icon={tx.id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  triggerHaptic('selection');
                                  onToggleNotePreview(rowInstanceId);
                                }}
                                className={`flex h-5 w-5 items-center justify-center rounded-md ${
                                  notePreviewOpen
                                    ? 'bg-accent text-brand-ink'
                                    : 'text-[#738291] dark:text-[#8E8F94] hover:bg-[#EFEBFD] hover:text-brand-ink dark:hover:bg-[var(--surface-elevated)]'
                                }`}
                              >
                                <StickyNote className="h-[13px] w-[13px]" />
                              </button>
                            ) : (
                              <span
                                data-tx-note-icon={tx.id}
                                className="inline-flex h-4 w-4 items-center justify-center text-[#738291] dark:text-[#8E8F94]"
                              >
                                <StickyNote className="h-[13px] w-[13px]" />
                              </span>
                            )}
                          </Tooltip>
                        </span>
                      )}

                      {hasReceipt && (
                        <Tooltip label="View receipt photo" side="top">
                          <button
                            type="button"
                            aria-label={`View receipt for ${tx.merchant}`}
                            data-tx-receipt-icon={tx.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              triggerHaptic('selection');
                              onViewReceipt?.(tx);
                            }}
                            className="flex h-5 w-5 items-center justify-center rounded-md text-[#738291] dark:text-[#8E8F94] hover:bg-[#EFEBFD] hover:text-brand-ink dark:hover:bg-[var(--surface-elevated)] transition-colors"
                          >
                            <ImageIcon className="h-[13px] w-[13px]" />
                          </button>
                        </Tooltip>
                      )}
                    </span>
                  )}
                </div>

                {/* Meta Line: Wallet Name (natural width for short names, protected priority for long names) + Compact #Tag Pills */}
                <div className="mt-0.5 flex items-center gap-1.5 min-w-0 overflow-hidden text-[11px] text-[#6E6C7A] dark:text-[#9A9AA3]">
                  <span
                    data-tx-wallet-label
                    title={
                      isTransfer
                        ? `${resolvedWallet || 'Account'} → ${resolvedToWallet || 'Account'}`
                        : resolvedWallet || resolvedCategory || 'Uncategorized'
                    }
                    className="inline-flex flex-initial items-center gap-1 min-w-0 overflow-hidden"
                  >
                    {isTransfer ? (
                      <span className="inline-flex items-center gap-1 min-w-0 overflow-hidden">
                        <AccountLogo
                          name={account?.name ?? (resolvedWallet || 'Account')}
                          institution={account?.institution}
                          preset={account?.preset}
                          accountType={account?.accountType}
                          color={account?.color}
                          size="micro"
                        />
                        <span className="truncate min-w-0">
                          <HighlightTokens
                            text={resolvedWallet || 'Account'}
                            tokens={queryTokens}
                          />
                        </span>
                        <span className="shrink-0 opacity-65" aria-hidden="true">→</span>
                        <AccountLogo
                          name={toAccount?.name ?? (resolvedToWallet || 'Account')}
                          institution={toAccount?.institution}
                          preset={toAccount?.preset}
                          accountType={toAccount?.accountType}
                          color={toAccount?.color}
                          size="micro"
                        />
                        <span className="truncate min-w-0">
                          <HighlightTokens
                            text={resolvedToWallet || 'Account'}
                            tokens={queryTokens}
                          />
                        </span>
                        {tx.scope === 'together' && togetherSpaceName && (
                          <span className="shrink-0 truncate">· {togetherSpaceName}</span>
                        )}
                      </span>
                    ) : (
                      <>
                        {resolvedWallet && (
                          <AccountLogo
                            name={account?.name ?? resolvedWallet}
                            institution={account?.institution}
                            preset={account?.preset}
                            accountType={account?.accountType}
                            color={account?.color}
                            size="micro"
                          />
                        )}
                        <span className="truncate min-w-0">
                          <HighlightTokens
                            text={resolvedWallet || resolvedCategory || 'Uncategorized'}
                            tokens={queryTokens}
                          />
                          {tx.scope === 'together' && togetherSpaceName
                            ? ` · ${togetherSpaceName}`
                            : ''}
                        </span>
                      </>
                    )}
                  </span>

                  {/* Mobile (< sm): max 1 capped tag + +N so short wallets hug tags snugly and long wallets never crush to 0px */}
                  {mobileTags.length > 0 && (
                    <span className="sm:hidden inline-flex items-center gap-1 min-w-0 shrink-0 max-w-[48%] overflow-hidden">
                      {mobileTags.map((tag) =>
                        onTagClick ? (
                          <button
                            key={tag}
                            type="button"
                            data-no-swipe="true"
                            data-tx-tag={tag}
                            onClick={(e) => {
                              e.stopPropagation();
                              onTagClick(tag);
                            }}
                            title={`#${tag}`}
                            className={`min-w-0 max-w-[84px] truncate rounded-md px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                              selectedTags?.includes(tag.toLowerCase())
                                ? 'bg-primary text-primary-foreground'
                                : 'bg-[#F1F0F6] dark:bg-[var(--surface-elevated)] text-brand-ink hover:bg-accent'
                            }`}
                          >
                            #<HighlightTokens text={tag} tokens={queryTokens} />
                          </button>
                        ) : (
                          <span
                            key={tag}
                            data-tx-tag={tag}
                            title={`#${tag}`}
                            className="min-w-0 max-w-[84px] truncate rounded-md bg-[#F1F0F6] dark:bg-[var(--surface-elevated)] px-1.5 py-0.5 text-[10px] font-medium text-brand-ink"
                          >
                            #{tag}
                          </span>
                        )
                      )}
                      {mobileOverflowTags > 0 && (
                        <span className="shrink-0 rounded-md bg-[#F1F0F6] dark:bg-[var(--surface-elevated)] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[#738291] dark:text-[#9A9AA3]">
                          +{mobileOverflowTags}
                        </span>
                      )}
                    </span>
                  )}

                  {/* Tablet/Desktop (>= sm): up to 2 capped tags + +N */}
                  {desktopTags.length > 0 && (
                    <span className="hidden sm:inline-flex items-center gap-1 min-w-0 shrink-0 max-w-[54%] overflow-hidden">
                      {desktopTags.map((tag) =>
                        onTagClick ? (
                          <button
                            key={tag}
                            type="button"
                            data-no-swipe="true"
                            data-tx-tag={tag}
                            onClick={(e) => {
                              e.stopPropagation();
                              onTagClick(tag);
                            }}
                            title={`#${tag}`}
                            className={`min-w-0 max-w-[96px] truncate rounded-md px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                              selectedTags?.includes(tag.toLowerCase())
                                ? 'bg-primary text-primary-foreground'
                                : 'bg-[#F1F0F6] dark:bg-[var(--surface-elevated)] text-brand-ink hover:bg-accent'
                            }`}
                          >
                            #<HighlightTokens text={tag} tokens={queryTokens} />
                          </button>
                        ) : (
                          <span
                            key={tag}
                            data-tx-tag={tag}
                            title={`#${tag}`}
                            className="min-w-0 max-w-[96px] truncate rounded-md bg-[#F1F0F6] dark:bg-[var(--surface-elevated)] px-1.5 py-0.5 text-[10px] font-medium text-brand-ink"
                          >
                            #{tag}
                          </span>
                        )
                      )}
                      {desktopOverflowTags > 0 && (
                        <span className="shrink-0 rounded-md bg-[#F1F0F6] dark:bg-[var(--surface-elevated)] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[#738291] dark:text-[#9A9AA3]">
                          +{desktopOverflowTags}
                        </span>
                      )}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right: Colored Amount + Exact Date & Time Underneath + Cashback Indicator + Quiet ⋮ Action */}
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="text-right">
              <p
                data-tx-amount
                data-tx-type={tx.type}
                className={`${
                  isCompact ? 'text-[13px]' : 'text-[13px] sm:text-sm'
                } font-semibold tabular-nums leading-tight ${
                  isReconciliation
                    ? 'text-[#6E6C7A] dark:text-[#9A9AA3]'
                    : isIncome
                      ? 'text-cf-pos'
                      : 'text-[#1E1D26] dark:text-[#F2F2F3]'
                }`}
              >
                <MoneyText
                  value={`${isIncome ? '+' : isTransfer ? '' : '−'}${formatCurrency(
                    tx.amount,
                    txCurr,
                    {masked: privacyMode}
                  )}`}
                />
              </p>

              {!isCompact && (
                <>
                  {(displayDateTime || showMemberAvatar || (txCurr !== currency && !privacyMode) || txFee > 0) && (
                    <div
                      data-tx-datetime
                      className="mt-0.5 flex items-center justify-end gap-1 text-[10px] tabular-nums text-[#738291] dark:text-[#8E8F94]"
                    >
                      {txCurr !== currency && !privacyMode && (
                        <span
                          className="hidden sm:inline"
                          title={tx.fxRateSource ? `Locked FX (${tx.fxRateSource})` : 'Converted'}
                        >
                          ≈{' '}
                          <MoneyText
                            value={formatCurrency(
                              resolveTransactionBaseAmount(tx, currency, fxRates),
                              currency
                            )}
                          />
                          {displayDateTime || txFee > 0 ? ' ·' : ''}
                        </span>
                      )}
                      {txFee > 0 && (
                        <span className="hidden sm:inline">
                          <MoneyText
                            value={`+${formatCurrency(txFee, txCurr, {masked: privacyMode})}`}
                          />{' '}
                          fee{displayDateTime ? ' ·' : ''}
                        </span>
                      )}
                      {showMemberAvatar && (
                        <span
                          title={actorName}
                          className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-semibold ${getAvatarColorClass(
                            actorName
                          )}`}
                        >
                          {getInitials(actorName)}
                        </span>
                      )}
                      {displayDateTime && <span className="whitespace-nowrap">{displayDateTime}</span>}
                    </div>
                  )}

                  {txCashback > 0 && (
                    <div
                      data-tx-cashback
                      className="mt-0.5 flex items-center justify-end gap-0.5 text-[10px] font-semibold tabular-nums text-cf-pos"
                    >
                      <Gift className="h-2.5 w-2.5 shrink-0" />
                      <MoneyText
                        value={`+${formatCurrency(txCashback, txCurr, {masked: privacyMode})}`}
                      />
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="hidden sm:block pointer-coarse:hidden relative shrink-0" data-no-swipe="true">
              <button
                type="button"
                data-row-menu-btn={tx.id}
                aria-label={actionAriaLabel ?? `Edit ${tx.merchant}`}
                aria-expanded={actionHasMenu ? menuOpen : undefined}
                aria-haspopup={actionHasMenu ? 'menu' : undefined}
                onClick={(e) => {
                  e.stopPropagation();
                  triggerHaptic('selection');
                  onActionClick(e, tx);
                }}
                className={`flex items-center justify-center rounded-lg text-[#738291] dark:text-[#8E8F94] hover:bg-accent hover:text-brand-ink transition-colors ${
                  isCompact ? 'h-6 w-6' : 'h-7 w-7'
                }`}
              >
                <MoreVertical className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Optional tap-to-preview note card */}
        {hasNote && notePreviewOpen && onToggleNotePreview && (
          <div
            data-no-swipe="true"
            data-note-preview={tx.id}
            onClick={(e) => e.stopPropagation()}
            className="mt-2 ml-10 flex items-start justify-between gap-2 rounded-xl border border-brand-ink/15 bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3 py-2 text-xs text-[#4E5D6C] dark:text-[#CBD5E1] select-text [-webkit-user-select:text] [-webkit-touch-callout:default]"
          >
            <p className="leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] min-w-0 flex-1 select-text [-webkit-user-select:text]">
              <HighlightTokens text={tx.note} tokens={queryTokens} />
            </p>
            <button
              type="button"
              aria-label="Close note preview"
              onClick={() => onToggleNotePreview?.(rowInstanceId)}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[#738291] hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    );

    if (!swipeEnabled) {
      return rowContent;
    }

    const showSwipeTray = swipeOffset < -0.5 || isSwiping;

    return (
      <div
        data-swipe-row-wrapper={tx.id}
        className={`relative rounded-2xl ${
          isCard
            ? 'overflow-hidden bg-white dark:bg-[#18181A] border border-[#15102A]/[0.07] dark:border-white/[0.07]'
            : notePreviewOpen
              ? 'overflow-visible'
              : 'overflow-hidden'
        }`}
      >
        {/* Revealed Swipe-Left Action Tray (Edit 64px + Delete 64px = 128px) — hidden while row is closed so zero bleed-through */}
        <div
          aria-hidden={!isSwipeOpen}
          data-swipe-tray={tx.id}
          className={`absolute inset-y-0 right-0 flex w-[128px] items-stretch overflow-hidden rounded-r-2xl ${
            showSwipeTray ? 'opacity-100 visible' : 'opacity-0 invisible pointer-events-none'
          }`}
        >
          <button
            type="button"
            tabIndex={isSwipeOpen ? 0 : -1}
            data-swipe-action-edit={tx.id}
            aria-label={`Edit ${tx.merchant}`}
            onClick={(e) => {
              e.stopPropagation();
              hapticTap();
              closeRow();
              onSwipeEdit?.(tx);
            }}
            className="no-press flex w-[64px] flex-col items-center justify-center gap-0.5 bg-[#EAE6FF] dark:bg-[#2A2640] text-brand-ink hover:bg-[#DDD5FF] dark:hover:bg-[#352F50] transition-colors"
          >
            <Edit3 className="h-4 w-4" />
            <span className="text-[10px] font-semibold">Edit</span>
          </button>
          <button
            type="button"
            tabIndex={isSwipeOpen ? 0 : -1}
            data-swipe-action-delete={tx.id}
            aria-label={`Delete ${tx.merchant}`}
            onClick={(e) => {
              e.stopPropagation();
              closeRow();
              onSwipeDelete?.(tx);
            }}
            className="no-press flex w-[64px] flex-col items-center justify-center gap-0.5 bg-[#DC4C4C] dark:bg-[#C84050] text-white hover:bg-[#C83D3D] dark:hover:bg-[#B53444] transition-colors"
          >
            <Trash2 className="h-4 w-4" />
            <span className="text-[10px] font-semibold">Delete</span>
          </button>
        </div>

        {rowContent}
      </div>
    );
  }
);

TransactionRow.displayName = 'TransactionRow';
