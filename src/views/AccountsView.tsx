import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Archive,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  ChevronDown,
  CreditCard as CreditCardIcon,
  Edit3,
  Eye,
  EyeOff,
  GripVertical,
  LayoutGrid,
  List,
  Lock,
  MoreHorizontal,
  PiggyBank,
  Plus,
  Scale,
  Trash2,
  Users,
  Wallet,
  X,
  Zap,
} from '../components/icons';
import {AccountLogo} from '../components/AccountLogo';
import {AccountModal} from '../components/AccountModal';
import {MoneyText} from '../components/MoneyText';
import {PocketModal} from '../components/PocketModal';
import {SelectDropdown} from '../components/SelectDropdown';
import {SheetModal} from '../components/SheetModal';
import {SpaceDropdown} from '../components/SpaceDropdown';
import {Tooltip} from '../components/Tooltip';
import {useFinance} from '../context/FinanceContext';
import {toast} from 'sonner';
import {
  LIQUIDITY_TIER_META,
  computeAccountReconciliation,
  isAccountLowBalance,
  resolveAccountLiquidityTier,
} from '../lib/financeMetrics';
import {
  formatCurrency,
  formatNumericInput,
  formatShortDate,
  parseNumericInput,
} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import {
  computeWalletsHubTotals,
  reorderAccountList,
} from '../lib/walletStats';
import {
  CATEGORY_COLOR_META,
  type Account,
  type CreditCard,
  type CurrencyCode,
  type NavTab,
  type Pocket,
  type ScopeFilter,
  type Transaction,
} from '../types/finance';

interface AccountsViewProps {
  embedded?: boolean;
  onOpenTransfer?: (preset?: {
    toAccountId?: string;
    amount?: number;
    currency?: CurrencyCode;
  }) => void;
  onNavigate?: (tab: NavTab) => void;
  onOpenWalletDetail?: (accountId: string) => void;
}

const ACCOUNT_TYPE_SHORT_LABEL: Record<string, string> = {
  bank: 'Debit',
  ewallet: 'E-Wallet',
  cash: 'Cash',
  stored_value: 'Stored Value',
  credit: 'Credit',
  investment: 'Investment',
};

export const AccountsView: React.FC<AccountsViewProps> = ({
  embedded = false,
  onOpenTransfer,
  onNavigate,
  onOpenWalletDetail,
}) => {
  const {
    user,
    accounts,
    creditCards,
    pockets,
    transactions,
    currency,
    privacyMode,
    togetherSpace,
    spaceMembers,
    convertToBase,
    archiveAccount,
    deleteAccount,
    reorderAccounts,
    toggleAccountExcludeFromTotal,
    reconcileAccountBalance,
  } = useFinance();
  const [archivedCollapsed, setArchivedCollapsed] = useState(true);

  // Scalable Space + optional Member filter
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('all');
  const [memberFilter, setMemberFilter] = useState<string>('all');
  const [sharedCollapsed, setSharedCollapsed] = useState(false);
  const [privateCollapsed, setPrivateCollapsed] = useState(false);
  const [cardsCollapsed, setCardsCollapsed] = useState(false);
  const [sharedBannerDismissed, setSharedBannerDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('stakd_dismiss_shared_banner_v1') === '1';
    } catch {
      return false;
    }
  });

  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [accountModalMode, setAccountModalMode] = useState<'details' | 'reconcile'>('details');
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);

  const [pocketModalOpen, setPocketModalOpen] = useState(false);
  const [pocketParent, setPocketParent] = useState<Account | null>(null);
  const [editingPocket, setEditingPocket] = useState<Pocket | null>(null);
  const [pocketInitialTab, setPocketInitialTab] = useState<'details' | 'transfer'>('details');

  const [expandedAccountId, setExpandedAccountId] = useState<string | null>(null);
  const [expandedCardId, setExpandedCardId] = useState<string | null>(null);
  const [reorderMode, setReorderMode] = useState(false);
  const [actionAccount, setActionAccount] = useState<Account | null>(null);
  const [deleteTargetAccount, setDeleteTargetAccount] = useState<Account | null>(null);
  const [deletingAccount, setDeletingAccount] = useState(false);

  // Exit reorder mode cleanly on Escape (desktop)
  useEffect(() => {
    if (!reorderMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setReorderMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [reorderMode]);

  // iOS-safe ~420ms press-and-hold -> Quick Actions sheet (cancels cleanly on >8px scroll movement; never swallows 1-tap navigation)
  const longPressTimerRef = useRef<number | null>(null);
  const longPressOriginRef = useRef<{x: number; y: number} | null>(null);
  const suppressLongPressClickRef = useRef(false);
  const suppressResetTimerRef = useRef<number | null>(null);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressOriginRef.current = null;
  };

  useEffect(
    () => () => {
      clearLongPress();
      if (suppressResetTimerRef.current !== null) {
        window.clearTimeout(suppressResetTimerRef.current);
        suppressResetTimerRef.current = null;
      }
    },
    []
  );

  const handleWalletLongPressStart = (e: React.PointerEvent, targetAccount: Account, canOpenActions: boolean) => {
    if (suppressResetTimerRef.current !== null) {
      window.clearTimeout(suppressResetTimerRef.current);
      suppressResetTimerRef.current = null;
    }
    suppressLongPressClickRef.current = false;
    if (reorderMode || !canOpenActions) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const targetEl = e.target as HTMLElement | null;
    if (
      targetEl?.closest(
        '[data-wallet-actions-btn], [data-wallet-move-up], [data-wallet-move-down], [data-wallet-reload-btn], [data-wallet-expanded-drawer]'
      )
    ) {
      return;
    }
    clearLongPress();
    longPressOriginRef.current = {x: e.clientX, y: e.clientY};
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      longPressOriginRef.current = null;
      suppressLongPressClickRef.current = true;
      suppressResetTimerRef.current = window.setTimeout(() => {
        suppressLongPressClickRef.current = false;
        suppressResetTimerRef.current = null;
      }, 450);
      triggerHaptic('selection');
      setActionAccount(targetAccount);
    }, 420);
  };

  const handleWalletLongPressMove = (e: React.PointerEvent) => {
    const origin = longPressOriginRef.current;
    if (!origin) return;
    if (Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > 8) {
      clearLongPress();
    }
  };
  const [layoutMode, setLayoutMode] = useState<'list' | 'cards'>(() => {
    try {
      const saved = window.localStorage.getItem('stakd_accounts_layout_v1');
      if (saved === 'list' || saved === 'cards') return saved;
    } catch {
      // ignore storage errors
    }
    return 'cards';
  });
  const [density, setDensity] = useState<'compact' | 'comfortable'>(() => {
    try {
      const saved = window.localStorage.getItem('stakd_accounts_density_v1');
      if (saved === 'compact' || saved === 'comfortable') return saved;
    } catch {
      // ignore storage errors
    }
    return 'compact';
  });

  const handleSetLayoutMode = (next: 'list' | 'cards') => {
    if (next === layoutMode) return;
    triggerHaptic('selection');
    setLayoutMode(next);
    try {
      window.localStorage.setItem('stakd_accounts_layout_v1', next);
    } catch {
      // ignore storage errors
    }
  };

  const handleSetDensity = (next: 'compact' | 'comfortable') => {
    if (next === density) return;
    triggerHaptic('selection');
    setDensity(next);
    try {
      window.localStorage.setItem('stakd_accounts_density_v1', next);
    } catch {
      // ignore storage errors
    }
  };

  const otherMembers = useMemo(
    () => spaceMembers.filter((m) => !m.isMe),
    [spaceMembers]
  );

  const filteredAccounts = useMemo(() => {
    return accounts.filter((a) => {
      if (a.archived) return false;
      if (scopeFilter === 'mine' && a.scope === 'together') return false;
      if (scopeFilter === 'together' && a.scope !== 'together') return false;
      if (memberFilter !== 'all' && a.ownerId !== memberFilter) return false;
      return true;
    });
  }, [accounts, scopeFilter, memberFilter]);

  const archivedAccounts = useMemo(() => {
    return accounts.filter((a) => {
      if (!a.archived) return false;
      if (scopeFilter === 'mine' && a.scope === 'together') return false;
      if (scopeFilter === 'together' && a.scope !== 'together') return false;
      if (memberFilter !== 'all' && a.ownerId !== memberFilter) return false;
      return true;
    });
  }, [accounts, scopeFilter, memberFilter]);

  const visibleCreditCards = useMemo(() => {
    if (scopeFilter === 'together') return [];
    if (memberFilter !== 'all' && user && memberFilter !== user.uid) return [];
    return creditCards;
  }, [creditCards, scopeFilter, memberFilter, user]);

  const sharedGroupAccounts = useMemo(
    () => filteredAccounts.filter((a) => a.scope === 'together'),
    [filteredAccounts]
  );
  const personalGroupAccounts = useMemo(
    () => filteredAccounts.filter((a) => a.scope !== 'together'),
    [filteredAccounts]
  );

  const totals = useMemo(() => {
    const hubTotals = computeWalletsHubTotals({
      accounts: filteredAccounts,
      pockets,
      creditCards: visibleCreditCards,
      convertToBase,
    });
    const cardUtilization =
      hubTotals.cardLimitBase > 0
        ? Math.round((hubTotals.cardDebtBase / hubTotals.cardLimitBase) * 100)
        : 0;
    return {
      ...hubTotals,
      cardUtilization,
    };
  }, [filteredAccounts, pockets, visibleCreditCards, convertToBase]);

  const handleMoveAccount = (groupList: Account[], index: number, delta: -1 | 1) => {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= groupList.length) return;
    triggerHaptic('selection');
    const reorderedGroup = reorderAccountList(groupList, index, targetIndex);
    const groupIds = new Set(groupList.map((a) => a.id));
    let groupCursor = 0;
    const nextOrderedIds = accounts.map((a) =>
      groupIds.has(a.id) ? reorderedGroup[groupCursor++].id : a.id
    );
    void reorderAccounts(nextOrderedIds);
  };

  const handleConfirmDeleteAccount = async () => {
    if (!deleteTargetAccount || deletingAccount) return;
    setDeletingAccount(true);
    try {
      await deleteAccount(deleteTargetAccount);
      toast.success(`Deleted ${deleteTargetAccount.name}`);
      setDeleteTargetAccount(null);
    } catch {
      toast.error('Could not delete wallet');
    } finally {
      setDeletingAccount(false);
    }
  };

  const [checkInOpen, setCheckInOpen] = useState(false);
  const [checkInAccountId, setCheckInAccountId] = useState<string>('');
  const [checkInActualInput, setCheckInActualInput] = useState('');
  const [checkInNote, setCheckInNote] = useState('');
  const [savingCheckIn, setSavingCheckIn] = useState(false);

  const ownedAccounts = useMemo(
    () =>
      filteredAccounts.filter(
        (a) => !user || a.ownerId === user.uid
      ),
    [filteredAccounts, user]
  );

  const selectedCheckInAccount = useMemo(
    () => ownedAccounts.find((a) => a.id === checkInAccountId) ?? ownedAccounts[0] ?? null,
    [ownedAccounts, checkInAccountId]
  );

  const checkInPocketsTotal = useMemo(() => {
    if (!selectedCheckInAccount) return 0;
    return pockets
      .filter((p) => p.accountId === selectedCheckInAccount.id)
      .reduce((sum, p) => sum + p.balance, 0);
  }, [pockets, selectedCheckInAccount]);

  const parsedCheckInActual = parseNumericInput(checkInActualInput);
  const checkInPreview = useMemo(() => {
    if (!selectedCheckInAccount || !Number.isFinite(parsedCheckInActual)) return null;
    return computeAccountReconciliation({
      spendableBalance: selectedCheckInAccount.balance,
      pocketsTotal: checkInPocketsTotal,
      actualTotal: parsedCheckInActual,
    });
  }, [selectedCheckInAccount, parsedCheckInActual, checkInPocketsTotal]);

  const openCheckBalanceDialog = (preferredAccount?: Account) => {
    const target = preferredAccount ?? ownedAccounts[0];
    if (!target) {
      toast('Add a wallet first to check its balance.');
      return;
    }
    const targetPockets = pockets
      .filter((p) => p.accountId === target.id)
      .reduce((sum, p) => sum + p.balance, 0);
    setCheckInAccountId(target.id);
    setCheckInActualInput(
      formatNumericInput((target.balance + targetPockets).toFixed(2), {allowNegative: true})
    );
    setCheckInNote('');
    setCheckInOpen(true);
  };

  const handleSwitchCheckInAccount = (acc: Account) => {
    const accPocketsSum = pockets
      .filter((p) => p.accountId === acc.id)
      .reduce((sum, p) => sum + p.balance, 0);
    setCheckInAccountId(acc.id);
    setCheckInActualInput(
      formatNumericInput((acc.balance + accPocketsSum).toFixed(2), {allowNegative: true})
    );
    setCheckInNote('');
  };

  const handleSaveCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCheckInAccount || !checkInPreview || savingCheckIn) return;
    if (Math.abs(checkInPreview.delta) < 0.005) return;
    setSavingCheckIn(true);
    try {
      const {delta} = await reconcileAccountBalance(
        selectedCheckInAccount,
        parsedCheckInActual,
        checkInNote.trim() || undefined
      );
      triggerHaptic('success');
      toast.success(
        `Updated ${selectedCheckInAccount.name} (${delta > 0 ? '+' : '−'}${formatCurrency(
          Math.abs(delta),
          selectedCheckInAccount.currency
        )}).`
      );
      setCheckInOpen(false);
    } finally {
      setSavingCheckIn(false);
    }
  };

  const openNewAccount = () => {
    setEditingAccount(null);
    setAccountModalMode('details');
    setAccountModalOpen(true);
  };

  const openEditAccount = (acc: Account) => {
    setEditingAccount(acc);
    setAccountModalMode('details');
    setAccountModalOpen(true);
  };

  const openReconcileAccount = (acc: Account) => {
    setEditingAccount(acc);
    setAccountModalMode('reconcile');
    setAccountModalOpen(true);
  };

  const openNewPocket = (acc: Account) => {
    setPocketParent(acc);
    setEditingPocket(null);
    setPocketInitialTab('details');
    setPocketModalOpen(true);
  };

  const openEditPocket = (acc: Account, pocket: Pocket, tab: 'details' | 'transfer') => {
    setPocketParent(acc);
    setEditingPocket(pocket);
    setPocketInitialTab(tab);
    setPocketModalOpen(true);
  };

  const pocketsByAccount = useMemo(() => {
    const map = new Map<string, Pocket[]>();
    for (const p of pockets) {
      const list = map.get(p.accountId);
      if (list) list.push(p);
      else map.set(p.accountId, [p]);
    }
    return map;
  }, [pockets]);

  const txByAccount = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const t of transactions) {
      if (t.accountId) {
        const list = map.get(t.accountId);
        if (list) list.push(t);
        else map.set(t.accountId, [t]);
      }
      if (t.toAccountId && t.toAccountId !== t.accountId) {
        const list = map.get(t.toAccountId);
        if (list) list.push(t);
        else map.set(t.toAccountId, [t]);
      }
    }
    return map;
  }, [transactions]);

  const getDistinctInstitutionSubtitle = (acc: Account): string | null => {
    const inst = (acc.institution ?? '').trim();
    if (!inst) return null;
    const normName = acc.name.trim().toLowerCase().replace(/\s+/g, ' ');
    const normInst = inst.toLowerCase().replace(/\s+/g, ' ');
    if (normName === normInst || normName.includes(normInst) || normInst.includes(normName)) {
      return null;
    }
    return inst;
  };

  const renderAccountCard = (acc: Account, groupList: Account[], indexInGroup: number) => {
    const isOwner = !user || acc.ownerId === user.uid;
    const distinctInstitution = getDistinctInstitutionSubtitle(acc);
    const accPockets =
      acc.scope !== 'together' ? (pocketsByAccount.get(acc.id) ?? []) : [];
    const pocketsSum = accPockets.reduce((sum, p) => sum + p.balance, 0);
    const allAccTx = txByAccount.get(acc.id) ?? [];
    const accLedger = allAccTx.slice(0, 4);
    const extraTxCount = Math.max(0, allAccTx.length - accLedger.length);
    const isExpanded = expandedAccountId === acc.id;
    const typeAndCurrency = `${ACCOUNT_TYPE_SHORT_LABEL[acc.accountType ?? 'bank'] ?? 'Debit'} · ${acc.currency}`;
    const barAccentHex = CATEGORY_COLOR_META[acc.color]?.bar ?? '#9489D8';
    const handlePrimaryCardTap = () => {
      clearLongPress();
      if (suppressLongPressClickRef.current) {
        suppressLongPressClickRef.current = false;
        return;
      }
      if (reorderMode) return;
      triggerHaptic('selection');
      if (onOpenWalletDetail) {
        onOpenWalletDetail(acc.id);
      } else {
        setExpandedAccountId(isExpanded ? null : acc.id);
      }
    };

    const handleCardSurfaceClick = (e: React.MouseEvent<HTMLDivElement>) => {
      const targetEl = e.target as HTMLElement | null;
      if (
        targetEl?.closest(
          '[data-wallet-actions-btn], [data-wallet-move-up], [data-wallet-move-down], [data-wallet-reload-btn], [data-wallet-expanded-drawer]'
        )
      ) {
        return;
      }
      handlePrimaryCardTap();
    };

    if (layoutMode === 'list' || density === 'compact') {
      const totalWithPockets = acc.balance + pocketsSum;
      const isCardTile = layoutMode === 'cards';
      return (
        <div
          key={`${acc.scope ?? 'mine'}_${acc.id}`}
          data-account-card={acc.id}
          data-account-layout={layoutMode}
          onPointerDown={(e) => handleWalletLongPressStart(e, acc, isOwner)}
          onPointerMove={handleWalletLongPressMove}
          onPointerUp={clearLongPress}
          onPointerCancel={clearLongPress}
          onPointerLeave={clearLongPress}
          onClick={handleCardSurfaceClick}
          className={`surface-card rounded-2xl overflow-hidden transition-colors select-none [-webkit-touch-callout:none] ${
            reorderMode ? '' : 'cursor-pointer'
          } ${
            isCardTile && isExpanded ? 'col-span-2 md:col-span-1' : ''
          } ${acc.excludeFromTotal ? 'opacity-80' : ''}`}
          style={!isCardTile ? {borderLeft: `3px solid ${barAccentHex}`} : undefined}
        >
          {isCardTile ? (
            <div className="p-3 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3.5 min-h-[126px] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[#FAF9FE] dark:[@media(hover:hover)_and_(pointer:fine)]:hover:bg-[#2A2B2E]/70 transition-colors">
              {/* Top Row: On <sm, logo + icons on top line and full-width name below; on >=sm, logo + name + icons side-by-side */}
              <div className="space-y-2 sm:space-y-0 sm:flex sm:items-start sm:justify-between sm:gap-2">
                <div className="flex items-start justify-between gap-2 sm:flex-1 sm:min-w-0">
                  <button
                    type="button"
                    aria-label={`Open ${acc.name} wallet`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePrimaryCardTap();
                    }}
                    className="no-press flex items-start gap-2.5 sm:flex-1 min-w-0 text-left"
                  >
                    <AccountLogo
                      name={acc.name}
                      institution={acc.institution}
                      preset={acc.preset}
                      accountType={acc.accountType}
                      color={acc.color}
                      size="md"
                    />
                    <div className="hidden sm:block min-w-0 flex-1 pt-0.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <h3
                          dir="auto"
                          title={acc.name}
                          className="truncate text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]"
                        >
                          {acc.name}
                        </h3>
                        {isAccountLowBalance(acc) && (
                          <span
                            className="shrink-0 h-1.5 w-1.5 rounded-full bg-[#B87318]"
                            aria-label="Low balance"
                          />
                        )}
                      </div>
                      <p className="text-[11px] text-[#738291] dark:text-[#8E8F94] truncate">
                        {[
                          typeAndCurrency,
                          distinctInstitution,
                          acc.scope === 'together' && togetherSpace ? togetherSpace.name : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-0.5 shrink-0">
                    {reorderMode ? (
                      <>
                        <GripVertical className="h-3.5 w-3.5 text-[#738291] dark:text-[#8E8F94] mr-0.5" />
                        <button
                          type="button"
                          data-wallet-move-up={acc.id}
                          disabled={indexInGroup === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveAccount(groupList, indexInGroup, -1);
                          }}
                          aria-label={`Move ${acc.name} up`}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#4E5D6C] dark:text-[#C5C5CE] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] disabled:opacity-30 transition"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          data-wallet-move-down={acc.id}
                          disabled={indexInGroup === groupList.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveAccount(groupList, indexInGroup, 1);
                          }}
                          aria-label={`Move ${acc.name} down`}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#4E5D6C] dark:text-[#C5C5CE] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] disabled:opacity-30 transition"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : (
                      <>
                        {isAccountLowBalance(acc) ? (
                          <span
                            data-wallet-low-pill={acc.id}
                            className="inline-flex h-5 shrink-0 items-center rounded-md bg-[#FDF4E6] dark:bg-[#312412] px-1.5 text-[10px] font-semibold text-[#B87318] dark:text-[#F0B95B] whitespace-nowrap"
                          >
                            Low
                          </span>
                        ) : acc.accountType === 'stored_value' && isOwner && onOpenTransfer ? (
                          <button
                            type="button"
                            data-wallet-reload-btn={acc.id}
                            aria-label={`Reload ${acc.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenTransfer({toAccountId: acc.id, currency: acc.currency});
                            }}
                            className="inline-flex h-5 shrink-0 items-center rounded-md bg-accent px-1.5 text-[10px] font-semibold text-brand-ink hover:opacity-90 transition-opacity whitespace-nowrap"
                          >
                            Reload
                          </button>
                        ) : null}
                        {isOwner && (
                          <button
                            type="button"
                            data-wallet-actions-btn={acc.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              triggerHaptic('selection');
                              setActionAccount(acc);
                            }}
                            aria-label={`Wallet options for ${acc.name}`}
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#738291] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] hover:text-brand-ink transition"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Full-width name + subtitle on <sm so 2-column mobile cards never chop names */}
                <div className="sm:hidden block w-full text-left min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <h3
                      dir="auto"
                      title={acc.name}
                      className="truncate text-[13px] font-semibold text-[#111820] dark:text-[#F1F5F9]"
                    >
                      {acc.name}
                    </h3>
                    {isAccountLowBalance(acc) && (
                      <span
                        className="shrink-0 h-1.5 w-1.5 rounded-full bg-[#B87318]"
                        aria-label="Low balance"
                      />
                    )}
                  </div>
                  <p className="text-[11px] text-[#738291] dark:text-[#8E8F94] truncate">
                    {[
                      typeAndCurrency,
                      acc.scope === 'together' && togetherSpace ? togetherSpace.name : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </div>

              {/* Bottom Row: Uniform single-row balance + quiet inline metadata pill */}
              <div className="flex items-end justify-between gap-1.5 text-left min-w-0 w-full">
                <div className="min-w-0 flex-1">
                  <p
                    title={formatCurrency(totalWithPockets, acc.currency, {masked: privacyMode})}
                    className="text-[clamp(0.84rem,3.6vw,1.02rem)] sm:text-lg font-semibold tabular-nums tracking-[-0.025em] text-[#1E1D26] dark:text-[#F2F1FA] whitespace-nowrap truncate"
                  >
                    <span className="sm:hidden">
                      <MoneyText
                        value={formatCurrency(totalWithPockets, acc.currency, {
                          compact: Math.abs(totalWithPockets) >= 10_000_000,
                          masked: privacyMode,
                        })}
                      />
                    </span>
                    <span className="hidden sm:inline">
                      <MoneyText
                        value={formatCurrency(totalWithPockets, acc.currency, {masked: privacyMode})}
                      />
                    </span>
                  </p>
                  {acc.currency !== currency && (
                    <p className="text-[10px] tabular-nums text-[#738291] whitespace-nowrap">
                      ≈{' '}
                      <MoneyText
                        value={formatCurrency(convertToBase(totalWithPockets, acc.currency), currency, {
                          compact: true,
                          masked: privacyMode,
                        })}
                      />
                    </p>
                  )}
                </div>
                {(acc.excludeFromTotal || accPockets.length > 0) && (
                  <div className="flex items-center gap-1 shrink-0">
                    {acc.excludeFromTotal && (
                      <span
                        data-wallet-excluded-badge={acc.id}
                        className="inline-flex shrink-0 rounded-md bg-[#F1F0F6] dark:bg-[#232426] px-1.5 py-0.5 text-[10px] font-semibold text-[#64748B] dark:text-[#9A9AA3] whitespace-nowrap"
                      >
                        Excluded
                      </span>
                    )}
                    {accPockets.length > 0 && (
                      <span className="inline-flex shrink-0 rounded-md bg-accent px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-brand-ink whitespace-nowrap">
                        {accPockets.length} {accPockets.length === 1 ? 'pocket' : 'pockets'}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
          <div className="px-3.5 py-2.5 flex items-center justify-between gap-2.5 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[#FAF9FE] dark:[@media(hover:hover)_and_(pointer:fine)]:hover:bg-[#2A2B2E] transition-colors">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handlePrimaryCardTap();
              }}
              className="no-press flex flex-1 items-center gap-3 min-w-0 text-left"
            >
              <AccountLogo
                name={acc.name}
                institution={acc.institution}
                preset={acc.preset}
                accountType={acc.accountType}
                color={acc.color}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h3
                    dir="auto"
                    title={acc.name}
                    className="truncate text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]"
                  >
                    {acc.name}
                  </h3>
                  {acc.excludeFromTotal && (
                    <span
                      data-wallet-excluded-badge={acc.id}
                      className="inline-flex shrink-0 rounded-md bg-[#F1F0F6] dark:bg-[#232426] px-1.5 py-0.5 text-[10px] font-semibold text-[#64748B] dark:text-[#9A9AA3]"
                    >
                      Excluded
                    </span>
                  )}
                  {accPockets.length > 0 && (
                    <span className="hidden sm:inline-flex shrink-0 rounded-md bg-accent px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-brand-ink">
                      {accPockets.length} {accPockets.length === 1 ? 'pocket' : 'pockets'}
                    </span>
                  )}
                  {isAccountLowBalance(acc) && (
                    <span
                      className="shrink-0 h-1.5 w-1.5 rounded-full bg-[#B87318]"
                      aria-label="Low balance"
                    />
                  )}
                </div>
                <div className="flex items-center gap-1.5 min-w-0 text-[11px] text-[#738291] dark:text-[#8E8F94]">
                  <span className="truncate min-w-0">
                    {[
                      typeAndCurrency,
                      distinctInstitution,
                      acc.scope === 'together' && togetherSpace ? togetherSpace.name : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  {accPockets.length > 0 && (
                    <span className="sm:hidden shrink-0 whitespace-nowrap rounded-md bg-accent px-1.5 py-px text-[10px] font-semibold tabular-nums text-brand-ink">
                      {accPockets.length} {accPockets.length === 1 ? 'pocket' : 'pockets'}
                    </span>
                  )}
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="text-sm font-semibold tabular-nums text-[#1E1D26] dark:text-[#F2F1FA]">
                  <MoneyText
                    value={formatCurrency(totalWithPockets, acc.currency, {masked: privacyMode})}
                  />
                </p>
                {acc.currency !== currency && (
                  <p className="text-[10px] tabular-nums text-[#738291]">
                    ≈{' '}
                    <MoneyText
                      value={formatCurrency(convertToBase(totalWithPockets, acc.currency), currency, {
                        compact: true,
                        masked: privacyMode,
                      })}
                    />
                  </p>
                )}
              </div>
            </button>

            {reorderMode ? (
              <div className="flex items-center gap-0.5 shrink-0">
                <GripVertical className="h-3.5 w-3.5 text-[#738291] dark:text-[#8E8F94] mr-0.5" />
                <button
                  type="button"
                  data-wallet-move-up={acc.id}
                  disabled={indexInGroup === 0}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleMoveAccount(groupList, indexInGroup, -1);
                  }}
                  aria-label={`Move ${acc.name} up`}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#C5C5CE] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] disabled:opacity-30 transition"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  data-wallet-move-down={acc.id}
                  disabled={indexInGroup === groupList.length - 1}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleMoveAccount(groupList, indexInGroup, 1);
                  }}
                  aria-label={`Move ${acc.name} down`}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#C5C5CE] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] disabled:opacity-30 transition"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              isOwner && (
                <div className="flex items-center gap-1 shrink-0">
                  {onOpenTransfer && (acc.accountType === 'stored_value' || isAccountLowBalance(acc)) && (
                    <button
                      type="button"
                      data-wallet-reload-btn={acc.id}
                      aria-label={`Reload ${acc.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenTransfer({toAccountId: acc.id, currency: acc.currency});
                      }}
                      className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg bg-accent px-2 text-[11px] font-semibold text-brand-ink hover:opacity-90 transition-opacity whitespace-nowrap"
                    >
                      <ArrowLeftRight className="h-3 w-3" />
                      Reload
                    </button>
                  )}
                  <button
                    type="button"
                    data-wallet-actions-btn={acc.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      triggerHaptic('selection');
                      setActionAccount(acc);
                    }}
                    aria-label={`Wallet options for ${acc.name}`}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[#738291] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] hover:text-brand-ink transition"
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </button>
                </div>
              )
            )}
          </div>
          )}

          {/* Expandable Pockets + Recent Activity Drawer inside Compact Card */}
          {isExpanded && (
            <div
              data-wallet-expanded-drawer={acc.id}
              onClick={(e) => e.stopPropagation()}
              className="border-t border-[#15102A]/[0.06] dark:border-white/[0.06] bg-[#F8F7FC]/85 dark:bg-[var(--surface-input)]/85 px-3.5 py-3 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#738291] dark:text-[#8A99A8] tabular-nums">
                  Available:{' '}
                  <strong className="font-semibold text-[#111820] dark:text-[#F1F5F9]">
                    <MoneyText value={formatCurrency(acc.balance, acc.currency, {masked: privacyMode})} />
                  </strong>
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {isOwner &&
                    onOpenTransfer &&
                    (acc.accountType === 'stored_value' || isAccountLowBalance(acc)) && (
                      <button
                        type="button"
                        aria-label={`Reload ${acc.name}`}
                        onClick={() =>
                          onOpenTransfer({
                            toAccountId: acc.id,
                            currency: acc.currency,
                          })
                        }
                        className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-accent px-2.5 text-[11px] font-semibold text-brand-ink hover:opacity-90 transition"
                      >
                        <ArrowLeftRight className="h-3 w-3" />
                        Reload
                      </button>
                    )}
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => openReconcileAccount(acc)}
                      className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] px-2 text-[11px] font-semibold text-brand-ink"
                    >
                      <Scale className="h-3 w-3" />
                      Set actual balance
                    </button>
                  )}
                  {isOwner && acc.scope !== 'together' && acc.accountType !== 'stored_value' && (
                    <button
                      type="button"
                      onClick={() => openNewPocket(acc)}
                      className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-accent px-2 text-[11px] font-semibold text-brand-ink"
                    >
                      + Pocket
                    </button>
                  )}
                </div>
              </div>

              {accPockets.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#738291]">
                    Savings Pockets ({accPockets.length})
                  </p>
                  {accPockets.map((pocket) => (
                      <div
                        key={pocket.id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-white dark:bg-[var(--surface-card)] px-2.5 py-1.5 text-xs min-w-0"
                      >
                        <span
                          title={pocket.name}
                          className="min-w-0 flex-1 truncate font-medium text-[#111820] dark:text-[#F1F5F9]"
                        >
                          {pocket.name}
                        </span>
                        <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
                          <span className="font-medium tabular-nums text-brand-ink whitespace-nowrap">
                            <MoneyText value={formatCurrency(pocket.balance, acc.currency, {masked: privacyMode})} />
                          </span>
                          {isOwner && (
                            <button
                              type="button"
                              onClick={() => openEditPocket(acc, pocket, 'transfer')}
                              className="rounded-lg bg-[#F1F0F6] dark:bg-[#2A2B2E] px-2 py-0.5 text-[10px] font-semibold text-brand-ink shrink-0"
                            >
                              Move
                            </button>
                          )}
                        </div>
                      </div>
                  ))}
                </div>
              )}

              <div className="space-y-1">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#738291]">
                  Recent Activity ({allAccTx.length})
                </p>
                {accLedger.length === 0 ? (
                  <p className="text-xs text-[#738291]">No recent transactions on this wallet.</p>
                ) : (
                  <>
                    {accLedger.map((tx) => {
                      const isIncomingTransfer = tx.type === 'transfer' && tx.toAccountId === acc.id;
                      const isPositive = tx.type === 'income' || isIncomingTransfer;
                      const displayAmt = isIncomingTransfer && tx.toAmount ? tx.toAmount : tx.amount;
                      const displayCurr =
                        isIncomingTransfer && tx.toCurrency ? tx.toCurrency : tx.currency ?? currency;
                      return (
                        <div
                          key={`${tx.scope ?? 'mine'}_${tx.id}`}
                          className="flex items-center justify-between gap-2 text-xs py-1"
                        >
                          <span className="truncate text-[#111820] dark:text-[#F1F5F9]">
                            {tx.merchant} ·{' '}
                            <span className="text-[#738291]">{formatShortDate(tx.date)}</span>
                          </span>
                          <span
                            className={`shrink-0 font-medium tabular-nums ${
                              isPositive
                                ? 'text-cf-pos'
                                : 'text-[#111820] dark:text-[#F1F5F9]'
                            }`}
                          >
                            <MoneyText
                              value={`${isPositive ? '+' : '−'}${formatCurrency(displayAmt, displayCurr, {masked: privacyMode})}`}
                            />
                          </span>
                        </div>
                      );
                    })}
                    {extraTxCount > 0 && onNavigate && (
                      <button
                        type="button"
                        onClick={() => onNavigate('transactions')}
                        className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-brand-ink hover:underline"
                      >
                        +{extraTxCount} more · See all
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      );
    }

    return (
      <div
        key={`${acc.scope ?? 'mine'}_${acc.id}`}
        data-account-card={acc.id}
        data-account-layout={layoutMode}
        onPointerDown={(e) => handleWalletLongPressStart(e, acc, isOwner)}
        onPointerMove={handleWalletLongPressMove}
        onPointerUp={clearLongPress}
        onPointerCancel={clearLongPress}
        onPointerLeave={clearLongPress}
        onClick={(e) => {
          if (suppressLongPressClickRef.current) {
            suppressLongPressClickRef.current = false;
            return;
          }
          const targetEl = e.target as HTMLElement | null;
          if (targetEl?.closest('button, a, input, [role="button"]')) return;
          handlePrimaryCardTap();
        }}
        className="surface-card rounded-[28px] p-5 flex flex-col justify-between cursor-pointer"
      >
        <div>
          <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center gap-3 min-w-[175px] flex-1">
              <AccountLogo
                name={acc.name}
                institution={acc.institution}
                preset={acc.preset}
                accountType={acc.accountType}
                color={acc.color}
                size="lg"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h3
                    dir="auto"
                    title={acc.name}
                    className="truncate text-base font-semibold text-[#111820] dark:text-[#F1F5F9]"
                  >
                    {acc.name}
                  </h3>
                  {togetherSpace && acc.scope !== 'together' && (
                    <span
                      title={`Private · hidden from ${togetherSpace.name}`}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#15102A]/[0.08] dark:border-white/[0.1] bg-[#F4F3FA] dark:bg-[var(--surface-elevated)] px-2 py-0.5 text-[10px] font-semibold text-[#514E66] dark:text-[#B8B3D2]"
                    >
                      <Lock className="h-2.5 w-2.5" />
                      <span>Private</span>
                    </span>
                  )}
                </div>
                <p
                  title={`${distinctInstitution ?? (acc.accountType === 'stored_value' ? 'Prepaid Card' : acc.currency)} · ${acc.currency}${
                    acc.scope === 'together' && togetherSpace
                      ? ` · ${togetherSpace.name}${!isOwner && acc.ownerName ? ` (${acc.ownerName})` : ''}`
                      : ''
                  }`}
                  className="truncate text-xs text-[#4E5D6C] dark:text-[#9A9AA3]"
                >
                  {[
                    distinctInstitution ??
                      (acc.accountType === 'stored_value' ? 'Prepaid Card' : null),
                    acc.currency,
                    resolveAccountLiquidityTier(acc) !== 'liquid'
                      ? LIQUIDITY_TIER_META[resolveAccountLiquidityTier(acc)].shortLabel
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  {acc.scope === 'together' && togetherSpace && (
                    <span className="text-brand-ink">
                      {' '}
                      · {togetherSpace.name}
                      {!isOwner && acc.ownerName ? ` (${acc.ownerName})` : ''}
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0 ml-auto">
              {isOwner ? (
                <button
                  type="button"
                  data-wallet-actions-btn={acc.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    triggerHaptic('selection');
                    setActionAccount(acc);
                  }}
                  className="flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition"
                  aria-label={`Wallet options for ${acc.name}`}
                >
                  <MoreHorizontal className="h-4 w-4" />
                </button>
              ) : (
                <span
                  className="inline-flex items-center gap-1 text-[11px] text-[#738291] dark:text-[#6E7E8F]"
                  title="View-only (added by another member)"
                >
                  <Lock className="h-3.5 w-3.5" />
                  View only
                </span>
              )}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-end justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[11px] font-medium text-[#738291] dark:text-[#6E7E8F]">
                  Available
                </p>
                {isAccountLowBalance(acc) && (
                  <span
                    title={`Low-balance alert at ${formatCurrency(
                      acc.lowBalanceThreshold ?? 0,
                      acc.currency,
                      {masked: privacyMode}
                    )}`}
                    className="inline-flex items-center gap-1 rounded-full bg-[#FDF4E6] dark:bg-[#312412] px-2 py-0.5 text-[10px] font-semibold text-[#B87318] dark:text-[#F0B95B]"
                  >
                    <Zap className="h-3 w-3" />
                    Low · Reload soon
                  </span>
                )}
              </div>
              <p className="text-2xl font-semibold tracking-[-0.025em] tabular-nums text-[#1E1D26] dark:text-[#F2F1FA]">
                <MoneyText value={formatCurrency(acc.balance, acc.currency, {masked: privacyMode})} />
              </p>
              {acc.currency !== currency && (
                <p className="text-xs tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                  ≈{' '}
                  <MoneyText
                    value={formatCurrency(convertToBase(acc.balance, acc.currency), currency, {
                      masked: privacyMode,
                    })}
                  />
                </p>
              )}
            </div>

            <div className="flex flex-col items-start sm:items-end gap-1.5">
              {pocketsSum > 0 && (
                <div className="text-left sm:text-right">
                  <p className="text-[11px] font-medium text-[#738291] dark:text-[#6E7E8F]">
                    Total w/ Pockets
                  </p>
                  <p className="text-base font-medium tabular-nums text-brand-ink">
                    <MoneyText
                      value={formatCurrency(acc.balance + pocketsSum, acc.currency, {masked: privacyMode})}
                    />
                  </p>
                </div>
              )}
              {isOwner &&
                onOpenTransfer &&
                (acc.accountType === 'stored_value' || isAccountLowBalance(acc)) && (
                  <button
                    type="button"
                    aria-label={`Reload ${acc.name}`}
                    onClick={() =>
                      onOpenTransfer({
                        toAccountId: acc.id,
                        currency: acc.currency,
                      })
                    }
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-brand-ink/25 bg-[#E6E6FA]/75 dark:bg-[#21203B] px-3 text-xs font-semibold text-brand-ink hover:bg-[#DCDCF7] dark:hover:bg-[#2B2A4D] transition whitespace-nowrap"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    <span>Reload</span>
                  </button>
                )}
            </div>
          </div>

          {acc.note && (
            <p className="mt-2 break-words text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">{acc.note}</p>
          )}

          {/* Nested Pockets */}
          {acc.scope !== 'together' && (
            <div className="mt-4 border-t border-[#111820]/[0.06] dark:border-white/[0.06] pt-3.5">
              <div className="flex items-center justify-between mb-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                  <PiggyBank className="h-3.5 w-3.5" />
                  Savings Pockets ({accPockets.length})
                </span>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => openNewPocket(acc)}
                    className="inline-flex min-h-[40px] sm:min-h-[32px] items-center rounded-xl px-2 text-xs font-medium text-brand-ink hover:bg-[#E6E6FA] dark:hover:bg-[#21203B]"
                  >
                    + Add Pocket
                  </button>
                )}
              </div>

              {accPockets.length === 0 ? (
                <p className="text-xs text-[#738291] dark:text-[#6E7E8F]">No pockets inside this account yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {accPockets.map((pocket) => {
                    const pct =
                      pocket.targetAmount > 0
                        ? Math.round((pocket.balance / pocket.targetAmount) * 100)
                        : 0;
                    return (
                      <div
                        key={pocket.id}
                        className="surface-recessed rounded-2xl p-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p
                              dir="auto"
                              title={pocket.name}
                              className="truncate text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]"
                            >
                              {pocket.name}
                            </p>
                            <p className="text-xs tabular-nums text-[#4E5D6C] dark:text-[#9AA8B6]">
                              <MoneyText
                                value={formatCurrency(pocket.balance, acc.currency, {masked: privacyMode})}
                              />
                              {pocket.targetAmount > 0 && (
                                <span>
                                  {' '}
                                  /{' '}
                                  <MoneyText
                                    value={formatCurrency(pocket.targetAmount, acc.currency, {
                                      masked: privacyMode,
                                    })}
                                  />{' '}
                                  ({privacyMode ? '••%' : `${pct}%`})
                                </span>
                              )}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditPocket(acc, pocket, 'transfer')}
                              className="inline-flex min-h-[38px] sm:min-h-[32px] items-center gap-1 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] px-3 sm:px-2.5 text-xs sm:text-[11px] font-medium text-brand-ink hover:bg-[#E6E6FA] dark:hover:bg-[#21203B] transition"
                            >
                              <ArrowLeftRight className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                              Move
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditPocket(acc, pocket, 'details')}
                              className="flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-white dark:hover:bg-[#2A2B2E] transition"
                              aria-label={`Edit ${pocket.name}`}
                            >
                              <Edit3 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                            </button>
                          </div>
                        </div>

                        {pocket.targetAmount > 0 && (
                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#EAE7F5] dark:bg-[var(--surface-elevated)]">
                            <div
                              className="h-full w-full origin-left rounded-full bg-brand-track transition-transform duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)]"
                              style={{transform: `scaleX(${Math.min(100, Math.max(0, pct)) / 100})`}}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Recent Activity (inline in Comfortable mode) */}
        <div className="mt-3.5 border-t border-[#111820]/[0.06] dark:border-white/[0.06] pt-2.5">
          <div className="flex items-center justify-between text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
            <span>Recent Activity ({allAccTx.length})</span>
            {extraTxCount > 0 && onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('transactions')}
                className="text-[11px] font-medium text-brand-ink hover:underline"
              >
                +{extraTxCount} more · See all
              </button>
            )}
          </div>
          <div className="space-y-1.5">
            {accLedger.length === 0 ? (
              <p className="break-words text-xs text-[#738291] dark:text-[#6E7E8F]">
                No activity yet.
              </p>
            ) : (
              accLedger.map((tx) => {
                const isIncomingTransfer = tx.type === 'transfer' && tx.toAccountId === acc.id;
                const isPositive = tx.type === 'income' || isIncomingTransfer;
                const displayAmt = isIncomingTransfer && tx.toAmount ? tx.toAmount : tx.amount;
                const displayCurr =
                  isIncomingTransfer && tx.toCurrency ? tx.toCurrency : tx.currency ?? currency;
                return (
                  <div
                    key={`${tx.scope ?? 'mine'}_${tx.id}`}
                    className="flex items-center justify-between gap-2 text-xs py-0.5"
                  >
                    <div className="min-w-0">
                      <p
                        dir="auto"
                        title={tx.merchant}
                        className="truncate font-medium text-[#111820] dark:text-[#F1F5F9]"
                      >
                        {tx.merchant}
                      </p>
                      <p
                        title={`${formatShortDate(tx.date)} · ${tx.categoryName}`}
                        className="truncate text-[11px] text-[#738291] dark:text-[#6E7E8F]"
                      >
                        {formatShortDate(tx.date)} · {tx.categoryName}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 font-medium tabular-nums ${
                        isPositive
                          ? 'text-cf-pos'
                          : 'text-[#111820] dark:text-[#F1F5F9]'
                      }`}
                    >
                      <MoneyText
                        value={`${isPositive ? '+' : '−'}${formatCurrency(displayAmt, displayCurr, {masked: privacyMode})}`}
                      />
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderCreditCardItem = (card: CreditCard) => {
    const util =
      card.creditLimit > 0 ? Math.round((card.statementBalance / card.creditLimit) * 100) : 0;
    const available = Math.max(0, card.creditLimit - card.statementBalance);
    const cardTx = transactions
      .filter((t) => t.accountId === card.id || t.toAccountId === card.id)
      .slice(0, 5);
    const isExpanded = expandedCardId === card.id;

    if (layoutMode === 'list' || density === 'compact') {
      const isCardTile = layoutMode === 'cards';
      return (
        <div
          key={card.id}
          className="surface-card rounded-2xl overflow-hidden transition-colors"
        >
          {isCardTile ? (
            <div className="p-3 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3.5 min-h-[126px] hover:bg-[#FAF9FE] dark:hover:bg-[#2A2B2E]/70 transition-colors">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    setExpandedCardId(isExpanded ? null : card.id);
                  }}
                  aria-expanded={isExpanded}
                  className="flex flex-1 items-start gap-2.5 min-w-0 text-left"
                >
                  <AccountLogo
                    name={card.name}
                    institution={card.issuer}
                    isCreditCard
                    color="plum"
                    size="md"
                  />
                  <div className="min-w-0 flex-1 pt-0.5">
                    <h3
                      dir="auto"
                      title={card.name}
                      className="truncate text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]"
                    >
                      {card.name}
                    </h3>
                    <p className="text-[11px] text-[#738291] dark:text-[#8A99A8] truncate">
                      {card.issuer || 'Credit Card'} · Due day {card.dueDay}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    setExpandedCardId(isExpanded ? null : card.id);
                  }}
                  aria-label={isExpanded ? `Collapse ${card.name}` : `Expand ${card.name}`}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#738291] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition"
                >
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-150 ${
                      isExpanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setExpandedCardId(isExpanded ? null : card.id);
                }}
                className="flex flex-wrap items-end justify-between gap-x-2 gap-y-1 text-left min-w-0 w-full"
              >
                <div className="min-w-0">
                  <p
                    className={`text-base sm:text-lg font-semibold tabular-nums tracking-[-0.025em] whitespace-nowrap ${
                      card.statementBalance > 0
                        ? 'text-[#C84050] dark:text-[#F87D8A]'
                        : 'text-[#1E1D26] dark:text-[#F2F1FA]'
                    }`}
                  >
                    <MoneyText
                      value={formatCurrency(card.statementBalance, card.currency, {masked: privacyMode})}
                    />
                  </p>
                  <p className="text-[10px] tabular-nums text-[#738291] whitespace-nowrap">
                    Avail{' '}
                    <MoneyText
                      value={formatCurrency(available, card.currency, {compact: true, masked: privacyMode})}
                      muteCents={false}
                    />
                  </p>
                </div>
                <span className="shrink-0 rounded-md bg-[#F2F0FE] dark:bg-[var(--surface-elevated)] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-[#514E66] dark:text-[#A4A4B0] whitespace-nowrap">
                  {privacyMode ? '••%' : `${util}% used`}
                </span>
              </button>
            </div>
          ) : (
          <div className="px-3.5 py-2.5 flex items-center justify-between gap-2.5 hover:bg-[#FAF9FE] dark:hover:bg-[#2A2B2E] transition-colors">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setExpandedCardId(isExpanded ? null : card.id);
              }}
              aria-expanded={isExpanded}
              className="flex flex-1 items-center gap-3 min-w-0 text-left"
            >
              <AccountLogo
                name={card.name}
                institution={card.issuer}
                isCreditCard
                color="plum"
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h3
                    dir="auto"
                    title={card.name}
                    className="truncate text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]"
                  >
                    {card.name}
                  </h3>
                  <span className="shrink-0 rounded-md bg-[#F2F0FE] dark:bg-[var(--surface-elevated)] px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-[#514E66] dark:text-[#A4A4B0]">
                    {privacyMode ? '••%' : `${util}% used`}
                  </span>
                </div>
                <p className="text-[11px] text-[#738291] dark:text-[#8A99A8] truncate">
                  {card.issuer || 'Credit Card'} · Due day {card.dueDay}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p
                  className={`text-sm font-semibold tabular-nums ${
                    card.statementBalance > 0
                      ? 'text-[#C84050] dark:text-[#F87D8A]'
                      : 'text-[#1E1D26] dark:text-[#F2F1FA]'
                  }`}
                >
                  <MoneyText
                    value={formatCurrency(card.statementBalance, card.currency, {masked: privacyMode})}
                  />
                </p>
                <p className="text-[10px] tabular-nums text-[#738291]">
                  Avail <MoneyText value={formatCurrency(available, card.currency, {compact: true, masked: privacyMode})} muteCents={false} />
                </p>
              </div>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-[#738291] transition-transform duration-150 ${
                  isExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>
          )}

          {isExpanded && (
            <div className="border-t border-[#15102A]/[0.06] dark:border-white/[0.06] bg-[#F8F7FC]/85 dark:bg-[var(--surface-input)]/85 px-3.5 py-3 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[#738291] dark:text-[#8A99A8] tabular-nums">
                  Limit:{' '}
                  <strong className="font-semibold text-[#111820] dark:text-[#F1F5F9]">
                    <MoneyText value={formatCurrency(card.creditLimit, card.currency, {masked: privacyMode})} muteCents={false} />
                  </strong>
                </span>
                <div className="flex items-center gap-1.5">
                  {onOpenTransfer && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenTransfer({
                          toAccountId: card.id,
                          amount: card.statementBalance > 0 ? card.statementBalance : undefined,
                          currency: card.currency,
                        })
                      }
                      className="inline-flex min-h-[28px] items-center gap-1 rounded-lg bg-accent px-2.5 text-[11px] font-semibold text-brand-ink"
                    >
                      <ArrowLeftRight className="h-3 w-3" />
                      Pay
                    </button>
                  )}
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate('credit_cards')}
                      className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] px-2 text-[11px] font-medium text-brand-ink"
                    >
                      Manage
                    </button>
                  )}
                </div>
              </div>
              {card.note && (
                <p className="text-[11px] text-[#4E5D6C] dark:text-[#9AA8B6] break-words [overflow-wrap:anywhere]">
                  {card.note}
                </p>
              )}
            </div>
          )}
        </div>
      );
    }

    return (
      <div
        key={card.id}
        className="surface-card surface-interactive rounded-[28px] overflow-hidden flex flex-col justify-between"
      >
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center gap-3 min-w-[175px] flex-1">
              <AccountLogo
                name={card.name}
                institution={card.issuer}
                isCreditCard
                color="plum"
                size="lg"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h3
                    dir="auto"
                    title={card.name}
                    className="truncate text-base font-semibold text-[#111820] dark:text-[#F1F5F9]"
                  >
                    {card.name}
                  </h3>
                  {togetherSpace && (
                    <span
                      title={`Private · hidden from ${togetherSpace.name}`}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#15102A]/[0.08] dark:border-white/[0.1] bg-[#F4F3FA] dark:bg-[var(--surface-elevated)] px-2 py-0.5 text-[10px] font-semibold text-[#514E66] dark:text-[#B8B3D2]"
                    >
                      <Lock className="h-2.5 w-2.5" />
                      <span>Private</span>
                    </span>
                  )}
                </div>
                <p
                  title={`${card.issuer || 'Credit Card'} · ${card.currency} · Due day ${card.dueDay}`}
                  className="truncate text-xs text-[#4E5D6C] dark:text-[#9AA8B6]"
                >
                  {card.issuer || 'Credit Card'} · {card.currency} · Due day {card.dueDay}
                </p>
              </div>
            </div>

            {onNavigate && (
              <Tooltip label="Manage in Credit Cards">
                <button
                  type="button"
                  onClick={() => onNavigate('credit_cards')}
                  aria-label={`Manage ${card.name} in Credit Cards`}
                  className="flex h-11 w-11 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition"
                >
                  <ArrowUpRight className="h-4 w-4" />
                </button>
              </Tooltip>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-[11px] font-medium text-[#738291] dark:text-[#6E7E8F]">
                Statement Due
              </p>
              <p
                className={`text-2xl font-semibold tracking-[-0.02em] tabular-nums ${
                  card.statementBalance > 0
                    ? 'text-[#C84050] dark:text-[#F87D8A]'
                    : 'text-[#111820] dark:text-[#F1F5F9]'
                }`}
              >
                <MoneyText
                  value={formatCurrency(card.statementBalance, card.currency, {masked: privacyMode})}
                />
              </p>
              {card.currency !== currency && (
                <p className="text-xs tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                  ≈{' '}
                  <MoneyText
                    value={formatCurrency(
                      convertToBase(card.statementBalance, card.currency),
                      currency,
                      {masked: privacyMode}
                    )}
                  />
                </p>
              )}
            </div>

            <div className="text-left sm:text-right">
              <p className="text-[11px] font-medium text-[#738291] dark:text-[#6E7E8F]">
                Available Credit
              </p>
              <p className="text-base font-medium tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8]">
                <MoneyText value={formatCurrency(available, card.currency, {masked: privacyMode})} />
              </p>
            </div>
          </div>

          {/* Credit utilization bar */}
          <div className="mt-3.5 space-y-1.5">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EAE7F5] dark:bg-[var(--surface-elevated)]">
              <div
                className={`h-full w-full origin-left rounded-full transition-[transform,background-color] duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
                  util > 70
                    ? 'bg-[#C84050] dark:bg-[#F87D8A]'
                    : util > 30
                      ? 'bg-[#C9851E] dark:bg-[#F0B95B]'
                      : 'bg-[#1F7A5A] dark:bg-[#4ADEA8]'
                }`}
                style={{
                  transform: `scaleX(${Math.min(100, Math.max(util, card.statementBalance > 0 ? 3 : 0)) / 100})`,
                }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#738291] dark:text-[#6E7E8F]">
              <span className="tabular-nums">
                {privacyMode ? '••% utilized' : `${util}% utilized`}
              </span>
              <span className="tabular-nums">
                Limit <MoneyText value={formatCurrency(card.creditLimit, card.currency, {masked: privacyMode})} muteCents={false} />
              </span>
            </div>
          </div>

          {card.note && (
            <p className="mt-2.5 break-words text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">{card.note}</p>
          )}
        </div>

        {/* Footer: recent activity + quick Pay shortcut */}
        <div className="border-t border-[#111820]/[0.06] dark:border-white/[0.06] bg-[#F8F7FC]/70 dark:bg-[var(--surface-input)]/70 px-5 sm:px-6 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setExpandedCardId(isExpanded ? null : card.id)}
              aria-expanded={isExpanded}
              className="flex min-h-[38px] items-center gap-1.5 py-1.5 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9] transition"
            >
              <span>Recent card activity ({cardTx.length})</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-150 ${
                  isExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>

            <div className="flex items-center gap-1.5">
              {onOpenTransfer && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenTransfer({
                      toAccountId: card.id,
                      amount: card.statementBalance > 0 ? card.statementBalance : undefined,
                      currency: card.currency,
                    })
                  }
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-xl px-2.5 text-xs font-medium text-brand-ink hover:bg-[#E6E6FA] dark:hover:bg-[#21203B] transition"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  Pay
                </button>
              )}
            </div>
          </div>

          {isExpanded && (
            <div className="mt-1 pb-1.5 divide-y divide-[#111820]/[0.05] dark:divide-white/[0.05]">
              {cardTx.length === 0 ? (
                <p className="py-2 text-xs text-[#738291] dark:text-[#6E7E8F]">
                  No transactions linked to this card yet. Select it in Quick Entry or Transfer to log charges or payments.
                </p>
              ) : (
                cardTx.map((tx) => {
                  const isPaymentToCard = tx.type === 'transfer' && tx.toAccountId === card.id;
                  const reducesDebt = isPaymentToCard || tx.type === 'income';
                  const displayAmt =
                    isPaymentToCard && tx.toAmount !== undefined ? tx.toAmount : tx.amount;
                  const displayCurr =
                    isPaymentToCard && tx.toCurrency
                      ? tx.toCurrency
                      : tx.currency ?? card.currency;
                  return (
                    <div
                      key={`${tx.scope ?? 'mine'}_${tx.id}`}
                      className="flex items-center justify-between gap-2 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p
                          dir="auto"
                          title={tx.merchant}
                          className="truncate font-medium text-[#111820] dark:text-[#F1F5F9]"
                        >
                          {tx.merchant}
                        </p>
                        <p
                          title={`${formatShortDate(tx.date)} · ${tx.categoryName}`}
                          className="truncate text-[11px] text-[#738291] dark:text-[#6E7E8F]"
                        >
                          {formatShortDate(tx.date)} · {tx.categoryName}
                        </p>
                      </div>
                      <span
                        className={`font-medium tabular-nums shrink-0 ${
                          reducesDebt
                            ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                            : 'text-[#C84050] dark:text-[#F87D8A]'
                        }`}
                      >
                        <MoneyText
                          value={`${reducesDebt ? '−' : '+'}${formatCurrency(displayAmt, displayCurr, {masked: privacyMode})}`}
                        />
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4 sm:space-y-6 pb-6 sm:pb-8">
      <div className="space-y-3">
        {!embedded && (
          <div className="hidden lg:block">
            <h1 className="font-display text-[22px] sm:text-3xl font-bold tracking-tight text-[#111820] dark:text-[#F1F5F9]">
              Accounts
            </h1>
            <p className="mt-1 text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
              Banks, e-wallets, credit cards, shared accounts, and savings pockets
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          {/* Left-aligned scalable Space & Member dropdowns (desktop) + List/Cards + Compact/Comfortable */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="hidden lg:inline-flex">
              <SpaceDropdown
                mode="filter"
                value={scopeFilter}
                onChange={(next) => {
                  setScopeFilter(next);
                  if (next === 'mine') setMemberFilter('all');
                }}
                ariaLabel="Filter accounts by space"
                className="min-h-[38px] rounded-2xl text-xs"
              />
            </div>

            {otherMembers.length > 0 && scopeFilter !== 'mine' && (
              <div className="hidden lg:inline-flex">
                <SelectDropdown
                  variant="toolbar"
                  ariaLabel="Filter accounts by member"
                  value={memberFilter}
                  onChange={setMemberFilter}
                  active={memberFilter !== 'all'}
                  menuMinWidth={180}
                  options={[
                    {value: 'all', label: 'All Members'},
                    ...spaceMembers.map((m) => ({
                      value: m.uid,
                      label: m.isMe ? `${m.name} (You)` : m.name,
                    })),
                  ]}
                  className="min-h-[38px] rounded-2xl text-xs"
                />
              </div>
            )}

            {/* List vs Cards toggle */}
            <div
              role="group"
              aria-label="Accounts layout"
              className="surface-recessed filter-track-compact inline-flex shrink-0 rounded-2xl p-1"
            >
              <button
                type="button"
                data-wallets-layout-list
                onClick={() => handleSetLayoutMode('list')}
                aria-pressed={layoutMode === 'list'}
                className={`no-press inline-flex h-8 items-center gap-1 rounded-xl px-2.5 text-xs font-semibold ${
                  layoutMode === 'list'
                    ? 'seg-pill-active'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                <span>List</span>
              </button>
              <button
                type="button"
                data-wallets-layout-cards
                onClick={() => handleSetLayoutMode('cards')}
                aria-pressed={layoutMode === 'cards'}
                className={`no-press inline-flex h-8 items-center gap-1 rounded-xl px-2.5 text-xs font-semibold ${
                  layoutMode === 'cards'
                    ? 'seg-pill-active'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>Grid</span>
              </button>
            </div>

            {filteredAccounts.length > 1 && !reorderMode && (
              <button
                type="button"
                data-wallets-reorder-btn
                onClick={() => {
                  triggerHaptic('selection');
                  setReorderMode(true);
                }}
                aria-label="Reorder wallets"
                title="Reorder wallets"
                className="surface-card inline-flex h-10 items-center gap-1.5 rounded-2xl px-2.5 sm:px-3 text-xs font-semibold text-[#4E5D6C] dark:text-[#C5C5CE] hover:bg-[#F8F7FC] dark:hover:bg-[#2A2B2E] transition whitespace-nowrap"
              >
                <ArrowUpDown className="h-3.5 w-3.5 text-brand-ink" />
                <span className="hidden sm:inline">Reorder</span>
              </button>
            )}

            {/* Compact vs Comfortable density toggle (desktop) */}
            <div
              role="group"
              aria-label="Accounts density"
              className="hidden lg:inline-flex surface-recessed filter-track-compact shrink-0 rounded-2xl p-1"
            >
              {(
                [
                  {id: 'compact', label: 'Compact'},
                  {id: 'comfortable', label: 'Comfortable'},
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSetDensity(opt.id)}
                  aria-pressed={density === opt.id}
                  className={`no-press inline-flex h-8 items-center rounded-xl px-2.5 text-xs font-semibold whitespace-nowrap ${
                    density === opt.id
                      ? 'seg-pill-active'
                      : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {onOpenTransfer && (
              <button
                type="button"
                onClick={() => onOpenTransfer()}
                className="surface-card inline-flex min-h-[36px] sm:min-h-[38px] items-center justify-center gap-1.5 rounded-xl sm:rounded-2xl px-2.5 sm:px-3 text-xs sm:text-sm font-medium text-[#111820] dark:text-[#F2F2F3] hover:bg-[#F8F7FC] dark:hover:bg-[#2A2B2E] whitespace-nowrap"
              >
                <ArrowLeftRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-brand-ink" />
                <span className="hidden min-[400px]:inline">Transfer</span>
              </button>
            )}
            <button
              type="button"
              onClick={openNewAccount}
              className="btn-primary inline-flex min-h-[36px] sm:min-h-[38px] items-center justify-center gap-1 sm:gap-1.5 rounded-xl sm:rounded-2xl px-2.5 sm:px-3.5 text-xs sm:text-sm font-medium whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span className="sm:hidden">Add</span>
              <span className="hidden sm:inline">Add Account</span>
            </button>
          </div>
        </div>
      </div>

      {/* Sticky Reorder Mode Bar (stays visible while scrolling long wallet lists) */}
      {reorderMode && (
        <div
          role="status"
          data-wallets-reorder-bar
          className="sticky top-[calc(env(safe-area-inset-top,0px)+58px)] lg:top-3 z-20 flex items-center justify-between gap-3 rounded-2xl border border-brand-ink/30 bg-white/95 dark:bg-[var(--surface-elevated)]/95 px-3.5 py-2.5 shadow-sm"
        >
          <div className="flex items-center gap-2 min-w-0">
            <GripVertical className="h-4 w-4 text-brand-ink shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#111820] dark:text-[#F2F2F3] truncate">
                Reordering wallets
              </p>
              <p className="text-[11px] text-[#738291] dark:text-[#8E8F94] truncate">
                Use arrows on each card · Press Done when finished
              </p>
            </div>
          </div>
          <button
            type="button"
            data-wallets-reorder-done-btn
            onClick={() => {
              triggerHaptic('selection');
              setReorderMode(false);
            }}
            className="btn-primary inline-flex min-h-[36px] shrink-0 items-center justify-center rounded-xl px-4 text-xs font-semibold whitespace-nowrap"
          >
            Done
          </button>
        </div>
      )}

      {/* Unboxed Canvas Total + Quiet Inline Breakdown Strip (wallets appear immediately above the fold) */}
      <div data-wallets-unboxed-summary className="px-0.5 py-0.5 space-y-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-[11px] sm:text-xs font-medium text-[#544A86] dark:text-[#9A9AA3]">
            Total Cash ({currency})
          </p>
          <span className="text-[11px] tabular-nums text-[#738291] dark:text-[#8E8F94]">
            {filteredAccounts.length} {filteredAccounts.length === 1 ? 'wallet' : 'wallets'}
          </span>
        </div>
        <p
          title={formatCurrency(totals.combinedBase, currency, {masked: privacyMode})}
          className="money-hero text-[clamp(1.75rem,7.8vw,2.45rem)] sm:text-4xl leading-[1.08] font-semibold tracking-[-0.03em] tabular-nums text-[#111820] dark:text-[#F2F2F3]"
        >
          <MoneyText
            value={formatCurrency(totals.combinedBase, currency, {
              compact: Math.abs(totals.combinedBase) >= 10_000_000,
              masked: privacyMode,
            })}
          />
        </p>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs tabular-nums text-[#5A6978] dark:text-[#9A9AA3]">
          <span>
            Available{' '}
            <strong className="font-semibold text-[#111820] dark:text-[#E5E5EA]">
              <MoneyText
                value={formatCurrency(totals.spendableBase, currency, {
                  compact: Math.abs(totals.spendableBase) >= 1_000_000,
                  masked: privacyMode,
                })}
                muteCents={false}
              />
            </strong>
          </span>
          {(pockets.length > 0 || totals.pocketsBase > 0) && (
            <>
              <span aria-hidden="true" className="opacity-45">·</span>
              <span>
                Pockets{' '}
                <strong className="font-semibold text-brand-ink">
                  <MoneyText
                    value={formatCurrency(totals.pocketsBase, currency, {
                      compact: Math.abs(totals.pocketsBase) >= 1_000_000,
                      masked: privacyMode,
                    })}
                    muteCents={false}
                  />
                </strong>
              </span>
            </>
          )}
          {(visibleCreditCards.length > 0 || totals.cardDebtBase > 0) && (
            <>
              <span aria-hidden="true" className="opacity-45">·</span>
              <span>
                Card debt{' '}
                <strong
                  className={`font-semibold ${
                    totals.cardDebtBase > 0 ? 'text-cf-neg' : 'text-[#111820] dark:text-[#E5E5EA]'
                  }`}
                >
                  <MoneyText
                    value={formatCurrency(totals.cardDebtBase, currency, {
                      compact: Math.abs(totals.cardDebtBase) >= 1_000_000,
                      masked: privacyMode,
                    })}
                    muteCents={false}
                  />
                </strong>
              </span>
            </>
          )}
          {totals.excludedCount > 0 && (
            <>
              <span aria-hidden="true" className="opacity-45">·</span>
              <span className="text-[#738291] dark:text-[#8E8F94]">
                {totals.excludedCount} excluded
              </span>
            </>
          )}
        </div>
      </div>

      {/* Collapsible Account & Credit Card Groups */}
      {filteredAccounts.length === 0 && visibleCreditCards.length === 0 ? (
        <div className="surface-card rounded-[28px] p-10 text-center">
          <div className="icon-squircle mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink">
            <Wallet className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
            No accounts in this view
          </h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
            Add GoTyme, MariBank, GCash, Maya, BPI, or Cash to track balances and savings pockets.
          </p>
          <button
            type="button"
            onClick={openNewAccount}
            className="btn-primary mt-5 inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl px-5 text-sm font-medium transition"
          >
            <Plus className="h-4 w-4" />
            Add First Account
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Shared Space Accounts Group */}
          {togetherSpace && sharedGroupAccounts.length > 0 && (
            <section className="space-y-3">
              <button
                type="button"
                onClick={() => setSharedCollapsed((v) => !v)}
                aria-expanded={!sharedCollapsed}
                className="flex w-full items-center justify-between px-1 text-left"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#738291] dark:text-[#6E7E8F] transition-transform duration-200 ${
                      sharedCollapsed ? '-rotate-90' : ''
                    }`}
                  />
                  <span
                    title={`Shared · ${togetherSpace.name}`}
                    className="truncate text-xs font-semibold uppercase tracking-wider text-brand-ink"
                  >
                    Shared · {togetherSpace.name}
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                    ({sharedGroupAccounts.length})
                  </span>
                </div>
              </button>

              {!sharedCollapsed && (
                <div
                  data-wallets-cards-grid={layoutMode === 'cards' ? 'shared' : undefined}
                  className={`grid items-start ${
                    layoutMode === 'list'
                      ? 'grid-cols-1 gap-2'
                      : sharedGroupAccounts.length === 1
                        ? 'grid-cols-1 md:grid-cols-2 gap-2.5'
                        : density === 'compact'
                          ? 'grid-cols-2 md:grid-cols-2 xl:grid-cols-3 gap-2.5'
                          : 'grid-cols-1 md:grid-cols-2 gap-3.5'
                  }`}
                >
                  {sharedGroupAccounts.map((acc, idx) =>
                    renderAccountCard(acc, sharedGroupAccounts, idx)
                  )}
                </div>
              )}
            </section>
          )}

          {/* Personal / Private Accounts Group */}
          {personalGroupAccounts.length > 0 && (
            <section className="space-y-3">
              <button
                type="button"
                onClick={() => setPrivateCollapsed((v) => !v)}
                aria-expanded={!privateCollapsed}
                className="flex w-full items-center justify-between px-1 text-left"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#738291] dark:text-[#6E7E8F] transition-transform duration-200 ${
                      privateCollapsed ? '-rotate-90' : ''
                    }`}
                  />
                  <span className="shrink-0 text-xs font-semibold uppercase tracking-wider text-[#4E5D6C] dark:text-[#9AA8B6]">
                    My Accounts
                  </span>
                  {togetherSpace && (
                    <span
                      title={`· ${personalGroupAccounts.length} hidden from ${togetherSpace.name}`}
                      className="truncate text-xs tabular-nums text-[#738291] dark:text-[#6E7E8F]"
                    >
                      · {personalGroupAccounts.length} hidden from {togetherSpace.name}
                    </span>
                  )}
                </div>
              </button>

              {!privateCollapsed && (
                <div
                  data-wallets-cards-grid={layoutMode === 'cards' ? 'personal' : undefined}
                  className={`grid items-start ${
                    layoutMode === 'list'
                      ? 'grid-cols-1 gap-2'
                      : personalGroupAccounts.length === 1
                        ? 'grid-cols-1 md:grid-cols-2 gap-2.5'
                        : density === 'compact'
                          ? 'grid-cols-2 md:grid-cols-2 xl:grid-cols-3 gap-2.5'
                          : 'grid-cols-1 md:grid-cols-2 gap-3.5'
                  }`}
                >
                  {personalGroupAccounts.map((acc, idx) =>
                    renderAccountCard(acc, personalGroupAccounts, idx)
                  )}
                </div>
              )}
            </section>
          )}

          {/* Credit Cards Liability Group */}
          {visibleCreditCards.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2 px-1">
                <button
                  type="button"
                  onClick={() => setCardsCollapsed((v) => !v)}
                  aria-expanded={!cardsCollapsed}
                  className="flex min-w-0 items-center gap-2 text-left"
                >
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#738291] dark:text-[#6E7E8F] transition-transform duration-200 ${
                      cardsCollapsed ? '-rotate-90' : ''
                    }`}
                  />
                  <CreditCardIcon className="h-3.5 w-3.5 shrink-0 text-[#738291] dark:text-[#6E7E8F]" />
                  <span className="truncate text-xs font-semibold uppercase tracking-wider text-[#4E5D6C] dark:text-[#9AA8B6]">
                    Credit Cards
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                    ({visibleCreditCards.length})
                  </span>
                </button>

                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('credit_cards')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-brand-ink hover:underline"
                  >
                    Manage cards
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {!cardsCollapsed && (
                <div
                  className={`grid items-start ${
                    layoutMode === 'list'
                      ? 'grid-cols-1 gap-2'
                      : visibleCreditCards.length === 1
                        ? 'grid-cols-1 md:grid-cols-2 gap-2.5'
                        : density === 'compact'
                          ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5'
                          : 'grid-cols-1 md:grid-cols-2 gap-4'
                  }`}
                >
                  {visibleCreditCards.map(renderCreditCardItem)}
                </div>
              )}
            </section>
          )}
          {/* Archived Wallets (Hidden from active pickers & totals; history preserved) */}
          {archivedAccounts.length > 0 && (
            <section className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={() => setArchivedCollapsed((v) => !v)}
                aria-expanded={!archivedCollapsed}
                className="flex w-full items-center justify-between px-1 text-left"
              >
                <div className="flex items-center gap-2">
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#738291] dark:text-[#6E7E8F] transition-transform duration-200 ${
                      archivedCollapsed ? '-rotate-90' : ''
                    }`}
                  />
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#738291] dark:text-[#8A99A8]">
                    Archived Wallets
                  </span>
                  <span className="text-xs tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                    ({archivedAccounts.length})
                  </span>
                </div>
              </button>

              {!archivedCollapsed && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {archivedAccounts.map((acc) => {
                    const isOwner = !user || acc.ownerId === user.uid;
                    return (
                      <div
                        key={`arch_${acc.id}`}
                        className="surface-card rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2.5 opacity-80"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <AccountLogo
                            name={acc.name}
                            institution={acc.institution}
                            preset={acc.preset}
                            accountType={acc.accountType}
                            color={acc.color}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[#111820] dark:text-[#F1F5F9]">
                              {acc.name}
                            </p>
                            <p className="text-[11px] tabular-nums text-[#738291] dark:text-[#8A99A8]">
                              <MoneyText
                                value={formatCurrency(acc.balance, acc.currency, {masked: privacyMode})}
                              />{' '}
                              · Archived
                            </p>
                          </div>
                        </div>
                        {isOwner && (
                          <button
                            type="button"
                            onClick={async () => {
                              await archiveAccount(acc, false);
                              triggerHaptic('success');
                              toast.success(`Restored ${acc.name}`);
                            }}
                            className="shrink-0 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-2.5 py-1.5 text-xs font-medium text-brand-ink hover:bg-accent/60 transition"
                          >
                            Restore
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {!togetherSpace && !sharedBannerDismissed && (
        <div className="rounded-[24px] bg-[#ECE8FF] dark:bg-[var(--surface-card)] border border-[#D7D0FA] dark:border-white/[0.08] p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="icon-squircle flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/85 dark:bg-[var(--surface-elevated)] text-brand-ink">
              <Users className="h-4.5 w-4.5" />
            </span>
            <p className="text-xs text-[#3B2A85] dark:text-[#D5C9FF]">
              Want to share accounts or track group expenses with a partner, family, or trip crew? Create a shared space anytime in{' '}
              <span className="font-semibold">Settings → Shared Spaces</span>.
            </p>
          </div>
          <button
            type="button"
            aria-label="Dismiss shared spaces tip"
            onClick={() => {
              setSharedBannerDismissed(true);
              try {
                window.localStorage.setItem('stakd_dismiss_shared_banner_v1', '1');
              } catch {
                // ignore storage errors
              }
            }}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#5343C0] dark:text-[#B9B2E3] hover:bg-white/60 dark:hover:bg-white/10 transition"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Centered Check / Update Balance Dialog */}
      <SheetModal
        open={checkInOpen}
        onClose={() => setCheckInOpen(false)}
        title="Check balance"
        subtitle="Enter what your bank app currently shows"
        mobileLayout="dialog"
        maxWidthClass="sm:max-w-md"
      >
        {selectedCheckInAccount && (
          <form onSubmit={handleSaveCheckIn} data-check-balance-dialog className="space-y-4">
            {ownedAccounts.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {ownedAccounts.map((acc) => {
                  const active = acc.id === selectedCheckInAccount.id;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => handleSwitchCheckInAccount(acc)}
                      className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition ${
                        active
                          ? 'border-brand-ink bg-accent text-brand-ink'
                          : 'border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] text-[#4E5D6C] dark:text-[#9A9AA3]'
                      }`}
                    >
                      <AccountLogo
                        preset={acc.preset}
                        name={acc.name}
                        institution={acc.institution}
                        accountType={acc.accountType}
                        color={acc.color}
                        size="xs"
                      />
                      <span>{acc.name}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="rounded-2xl surface-recessed p-3.5 space-y-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <AccountLogo
                  preset={selectedCheckInAccount.preset}
                  name={selectedCheckInAccount.name}
                  institution={selectedCheckInAccount.institution}
                  accountType={selectedCheckInAccount.accountType}
                  color={selectedCheckInAccount.color}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#111820] dark:text-[#F2F2F3]">
                    {selectedCheckInAccount.name}
                  </p>
                  <p className="text-[11px] tabular-nums text-[#738291] dark:text-[#9A9AA3]">
                    {checkInPocketsTotal > 0 ? (
                      <>
                        Total in Stakd:{' '}
                        <MoneyText
                          value={formatCurrency(
                            selectedCheckInAccount.balance + checkInPocketsTotal,
                            selectedCheckInAccount.currency,
                            {masked: privacyMode}
                          )}
                        />{' '}
                        (incl. pockets)
                      </>
                    ) : (
                      <>
                        In Stakd:{' '}
                        <MoneyText
                          value={formatCurrency(
                            selectedCheckInAccount.balance,
                            selectedCheckInAccount.currency,
                            {masked: privacyMode}
                          )}
                        />
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#4E5D6C] dark:text-[#9A9AA3] mb-1">
                  Actual balance in your bank ({selectedCheckInAccount.currency})
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={checkInActualInput}
                  onChange={(e) =>
                    setCheckInActualInput(formatNumericInput(e.target.value, {allowNegative: true}))
                  }
                  className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-input)] px-3.5 text-lg font-semibold tabular-nums text-[#111820] dark:text-[#F2F2F3] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                />
              </div>

              {checkInPreview && (
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#4E5D6C] dark:text-[#9A9AA3]">Difference</span>
                  {Math.abs(checkInPreview.delta) < 0.005 ? (
                    <span className="font-medium text-[#738291] dark:text-[#8E8F94]">
                      Already matches
                    </span>
                  ) : (
                    <span
                      className={`font-semibold tabular-nums ${
                        checkInPreview.delta > 0 ? 'text-cf-pos' : 'text-cf-neg'
                      }`}
                    >
                      {checkInPreview.delta > 0 ? '+' : '−'}
                      {formatCurrency(Math.abs(checkInPreview.delta), selectedCheckInAccount.currency)}
                    </span>
                  )}
                </div>
              )}

              <div>
                <input
                  type="text"
                  maxLength={120}
                  value={checkInNote}
                  onChange={(e) => setCheckInNote(e.target.value)}
                  placeholder="Optional note (e.g. interest or fee)"
                  className="w-full min-h-[40px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-input)] px-3.5 text-xs text-[#111820] dark:text-[#F2F2F3] placeholder:text-[#738291] dark:placeholder:text-[#8E8F94] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                />
              </div>

              <p className="text-[11px] text-[#738291] dark:text-[#8E8F94]">
                Saves a quiet adjustment entry that will not change your monthly income, spending, or budgets.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCheckInOpen(false)}
                className="min-h-[40px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] px-4 text-sm font-medium text-[#4E5D6C] dark:text-[#9A9AA3]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  savingCheckIn ||
                  !Number.isFinite(parsedCheckInActual) ||
                  !checkInPreview ||
                  Math.abs(checkInPreview.delta) < 0.005
                }
                className="btn-primary min-h-[40px] rounded-2xl px-5 text-sm font-semibold disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {savingCheckIn ? 'Saving…' : 'Save Balance'}
              </button>
            </div>
          </form>
        )}
      </SheetModal>

      {/* Per-Wallet ... Quick Action Sheet */}
      <SheetModal
        open={Boolean(actionAccount)}
        onClose={() => setActionAccount(null)}
        title={actionAccount?.name ?? 'Wallet options'}
        subtitle={
          actionAccount
            ? `${ACCOUNT_TYPE_SHORT_LABEL[actionAccount.accountType ?? 'bank'] ?? 'Debit'} · ${actionAccount.currency}`
            : undefined
        }
        maxWidthClass="sm:max-w-sm"
      >
        {actionAccount && (
          <div data-wallet-actions-sheet className="space-y-1.5">
            {onOpenTransfer && (actionAccount.accountType === 'stored_value' || isAccountLowBalance(actionAccount)) && (
              <button
                type="button"
                data-wallet-action-reload
                onClick={() => {
                  const target = actionAccount;
                  setActionAccount(null);
                  onOpenTransfer({toAccountId: target.id, currency: target.currency});
                }}
                className="flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-brand-ink hover:bg-accent/50 dark:hover:bg-[#232426] transition"
              >
                <ArrowLeftRight className="h-4 w-4 shrink-0" />
                <span>Reload {actionAccount.name}</span>
              </button>
            )}

            {onOpenTransfer && (
              <button
                type="button"
                data-wallet-action-transfer
                onClick={() => {
                  const target = actionAccount;
                  setActionAccount(null);
                  onOpenTransfer({toAccountId: target.id, currency: target.currency});
                }}
                className="flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-[#111820] dark:text-[#F2F2F3] hover:bg-[#F6F5FA] dark:hover:bg-[#232426] transition"
              >
                <ArrowLeftRight className="h-4 w-4 text-[#738291] shrink-0" />
                <span>Transfer</span>
              </button>
            )}

            <button
              type="button"
              data-wallet-action-reconcile
              onClick={() => {
                const target = actionAccount;
                setActionAccount(null);
                openReconcileAccount(target);
              }}
              className="flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-[#111820] dark:text-[#F2F2F3] hover:bg-[#F6F5FA] dark:hover:bg-[#232426] transition"
            >
              <Scale className="h-4 w-4 text-brand-ink shrink-0" />
              <span>Update Balance</span>
            </button>

            {filteredAccounts.length > 1 && (
              <button
                type="button"
                data-wallet-action-reorder
                onClick={() => {
                  setActionAccount(null);
                  triggerHaptic('selection');
                  setReorderMode(true);
                }}
                className="flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-[#111820] dark:text-[#F2F2F3] hover:bg-[#F6F5FA] dark:hover:bg-[#232426] transition"
              >
                <GripVertical className="h-4 w-4 text-[#738291] shrink-0" />
                <span>Reorder wallets</span>
              </button>
            )}

            <button
              type="button"
              data-wallet-action-toggle-total
              onClick={async () => {
                const target = actionAccount;
                const willExclude = !target.excludeFromTotal;
                setActionAccount(null);
                await toggleAccountExcludeFromTotal(target, willExclude);
                toast.success(
                  willExclude
                    ? `Hidden ${target.name} from wallet total`
                    : `Included ${target.name} in wallet total`
                );
              }}
              className="flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-[#111820] dark:text-[#F2F2F3] hover:bg-[#F6F5FA] dark:hover:bg-[#232426] transition"
            >
              {actionAccount.excludeFromTotal ? (
                <Eye className="h-4 w-4 text-brand-ink shrink-0" />
              ) : (
                <EyeOff className="h-4 w-4 text-[#738291] shrink-0" />
              )}
              <span>
                {actionAccount.excludeFromTotal
                  ? 'Include in wallet total'
                  : 'Hide from wallet total'}
              </span>
            </button>

            <button
              type="button"
              data-wallet-action-archive
              onClick={async () => {
                const target = actionAccount;
                const nextArchived = !target.archived;
                setActionAccount(null);
                await archiveAccount(target, nextArchived);
                if (nextArchived) {
                  toast(`Archived ${target.name}`, {
                    duration: 6000,
                    action: {
                      label: 'Undo',
                      onClick: () => {
                        void archiveAccount({...target, archived: true}, false).then(() => {
                          toast.success(`Restored ${target.name}`);
                        });
                      },
                    },
                  });
                } else {
                  toast.success(`Restored ${target.name}`);
                }
              }}
              className="flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-[#111820] dark:text-[#F2F2F3] hover:bg-[#F6F5FA] dark:hover:bg-[#232426] transition"
            >
              <Archive className="h-4 w-4 text-[#738291] shrink-0" />
              <span>{actionAccount.archived ? 'Unarchive' : 'Archive'}</span>
            </button>

            <button
              type="button"
              data-wallet-action-edit
              onClick={() => {
                const target = actionAccount;
                setActionAccount(null);
                openEditAccount(target);
              }}
              className="flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-[#111820] dark:text-[#F2F2F3] hover:bg-[#F6F5FA] dark:hover:bg-[#232426] transition"
            >
              <Edit3 className="h-4 w-4 text-[#738291] shrink-0" />
              <span>Edit</span>
            </button>

            <button
              type="button"
              data-wallet-action-delete
              onClick={() => {
                const target = actionAccount;
                setActionAccount(null);
                setDeleteTargetAccount(target);
              }}
              className="flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FDF1F2] dark:hover:bg-[#3A1E24]/50 transition"
            >
              <Trash2 className="h-4 w-4 shrink-0" />
              <span>Delete</span>
            </button>
          </div>
        )}
      </SheetModal>

      {/* Centered Delete Wallet Confirmation Dialog */}
      <SheetModal
        open={Boolean(deleteTargetAccount)}
        onClose={() => !deletingAccount && setDeleteTargetAccount(null)}
        title={deleteTargetAccount ? `Delete ${deleteTargetAccount.name}?` : 'Delete wallet'}
        maxWidthClass="sm:max-w-sm"
        mobileLayout="dialog"
      >
        {deleteTargetAccount && (
          <div className="space-y-4">
            <p className="text-xs leading-relaxed text-[#4E5D6C] dark:text-[#9A9AA3]">
              This permanently removes the wallet and any saved payment QR code. Existing transactions remain in your Activity history.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => setDeleteTargetAccount(null)}
                className="min-h-[40px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] px-4 text-xs font-semibold text-[#4E5D6C] dark:text-[#C5C5CE]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => void handleConfirmDeleteAccount()}
                className="min-h-[40px] rounded-xl bg-[#C84050] hover:bg-[#B33545] px-4 text-xs font-semibold text-white disabled:opacity-50"
              >
                {deletingAccount ? 'Deleting…' : 'Delete wallet'}
              </button>
            </div>
          </div>
        )}
      </SheetModal>

      <AccountModal
        open={accountModalOpen}
        editing={editingAccount}
        initialMode={accountModalMode}
        defaultScope="mine"
        onClose={() => setAccountModalOpen(false)}
      />

      <PocketModal
        open={pocketModalOpen}
        parentAccount={pocketParent}
        editing={editingPocket}
        initialTab={pocketInitialTab}
        onClose={() => setPocketModalOpen(false)}
      />
    </div>
  );
};
